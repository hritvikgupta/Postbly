import { db, getSetting } from './db';

/**
 * The account: its plan, the credits it has left this month, and its brands. One account per app
 * (Postbly has no sign-in yet). A plan gives a number of credits every month and a number of brands:
 * Pro one brand, Max two. Credits are spent as things are made (server/credits.ts); on the day the
 * month ends the plan's credits are given again, and what was left does not carry over.
 */

export type PlanId = 'pro' | 'max';
export type Plan = { id: PlanId; name: string; price: number; credits: number; brands: number };

export const PLANS: Record<PlanId, Plan> = {
  pro: { id: 'pro', name: 'Pro', price: 50, credits: 80, brands: 1 },
  max: { id: 'max', name: 'Max', price: 100, credits: 160, brands: 2 },
};

type AccountRow = { plan: PlanId; credits_left: number; period_start: string; period_end: string; active_slot: number; created_at: string };
export type BrandSlot = { slot: number; website_url: string; brand_id: string | null; status: 'none' | 'learning' | 'ready' | 'error'; error: string; added_at: string };

const now = () => new Date().toISOString();
const monthAfter = (iso: string) => {
  const d = new Date(iso);
  d.setMonth(d.getMonth() + 1);
  return d.toISOString();
};

// The first time: a Pro account with its month's credits, and the brand already learned (kept in the
// old one-brand settings) as its first brand, with the chats it had.
function create(): AccountRow {
  const start = now();
  const row: AccountRow = { plan: 'pro', credits_left: PLANS.pro.credits, period_start: start, period_end: monthAfter(start), active_slot: 1, created_at: start };
  db.prepare('INSERT INTO account (id, plan, credits_left, period_start, period_end, active_slot, created_at) VALUES (1, @plan, @credits_left, @period_start, @period_end, @active_slot, @created_at)').run(row);
  const brandId = getSetting('brand_id') || null;
  db.prepare('INSERT OR IGNORE INTO account_brands (slot, website_url, brand_id, status, error, added_at) VALUES (1, ?, ?, ?, ?, ?)').run(
    getSetting('website_url'),
    brandId,
    getSetting('brand_status') || (brandId ? 'ready' : 'none'),
    getSetting('brand_error'),
    start
  );
  if (brandId) db.prepare('UPDATE sessions SET brand_id = ? WHERE brand_id IS NULL').run(brandId);
  return row;
}

/** The account as it is now; a month that has ended is renewed first. */
export function account(): AccountRow & { planInfo: Plan } {
  let row = (db.prepare('SELECT * FROM account WHERE id = 1').get() as AccountRow | undefined) ?? create();
  while (Date.parse(row.period_end) <= Date.now()) {
    const start = row.period_end;
    const credits = PLANS[row.plan].credits;
    db.prepare('UPDATE account SET credits_left = ?, period_start = ?, period_end = ? WHERE id = 1').run(credits, start, monthAfter(start));
    db.prepare('INSERT INTO credit_ledger (at, credits, what, ref, balance) VALUES (?, ?, ?, ?, ?)').run(start, credits, `${PLANS[row.plan].name} month`, 'renewal', credits);
    row = db.prepare('SELECT * FROM account WHERE id = 1').get() as AccountRow;
  }
  return { ...row, planInfo: PLANS[row.plan] };
}

/** Moves the account to another plan. Moving up adds the difference in credits for this month; moving down keeps at most the new plan's credits. */
export function setPlan(plan: PlanId): void {
  const cur = account();
  if (cur.plan === plan) return;
  const next = PLANS[plan];
  const left = next.credits > cur.planInfo.credits ? cur.credits_left + (next.credits - cur.planInfo.credits) : Math.min(cur.credits_left, next.credits);
  const slot = cur.active_slot > next.brands ? 1 : cur.active_slot;
  db.prepare('UPDATE account SET plan = ?, credits_left = ?, active_slot = ? WHERE id = 1').run(plan, left, slot);
  db.prepare('INSERT INTO credit_ledger (at, credits, what, ref, balance) VALUES (?, ?, ?, ?, ?)').run(now(), left - cur.credits_left, `moved to ${next.name}`, 'plan', left);
}

/** Takes (or, negative, gives back) credits. Returns the balance after. */
export function spendCredits(credits: number, what: string, ref: string): number {
  const left = account().credits_left - credits;
  db.prepare('UPDATE account SET credits_left = ? WHERE id = 1').run(left);
  db.prepare('INSERT INTO credit_ledger (at, credits, what, ref, balance) VALUES (?, ?, ?, ?, ?)').run(now(), -credits, what, ref, left);
  return left;
}

// ---------- brands ----------

export function brandSlots(): BrandSlot[] {
  account();
  return db.prepare('SELECT * FROM account_brands ORDER BY slot').all() as BrandSlot[];
}

export function activeSlot(): BrandSlot | undefined {
  const { active_slot } = account();
  return brandSlots().find((s) => s.slot === active_slot);
}

export function updateSlot(slot: number, patch: Partial<Pick<BrandSlot, 'website_url' | 'brand_id' | 'status' | 'error'>>): void {
  const cur = brandSlots().find((s) => s.slot === slot);
  if (!cur) return;
  const next = { ...cur, ...patch };
  db.prepare('UPDATE account_brands SET website_url = ?, brand_id = ?, status = ?, error = ? WHERE slot = ?').run(next.website_url, next.brand_id, next.status, next.error, slot);
}

/** Opens one of the account's brands; false when the slot does not exist or the plan does not include it. */
export function switchBrand(slot: number): boolean {
  const { planInfo } = account();
  if (slot > planInfo.brands || !brandSlots().some((s) => s.slot === slot)) return false;
  db.prepare('UPDATE account SET active_slot = ? WHERE id = 1').run(slot);
  return true;
}

/** Adds an empty brand slot (its website is asked for next) and opens it. Errors when the plan has no room. */
export function addBrand(): { slot: number } | { error: string } {
  const { planInfo } = account();
  const slots = brandSlots();
  // an added brand whose website was never given is reused rather than adding another
  const empty = slots.find((s) => s.status === 'none' && !s.brand_id && s.slot <= planInfo.brands);
  if (empty) {
    switchBrand(empty.slot);
    return { slot: empty.slot };
  }
  if (slots.length >= planInfo.brands)
    return { error: `The ${planInfo.name} plan has ${planInfo.brands} brand${planInfo.brands === 1 ? '' : 's'}.${planInfo.id === 'pro' ? ' Max has two.' : ''}` };
  const slot = (slots[slots.length - 1]?.slot ?? 0) + 1;
  db.prepare('INSERT INTO account_brands (slot, added_at) VALUES (?, ?)').run(slot, now());
  switchBrand(slot);
  return { slot };
}
