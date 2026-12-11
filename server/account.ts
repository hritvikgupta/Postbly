import { db, getSetting, setSetting } from './db';

/**
 * A user's account: its plan, the credits it has left this month, and its brands. Every signed-in user
 * (server/auth.ts) has one. A plan gives a number of credits every month and a number of brands: Pro one
 * brand, Max two. Credits are spent as things are made (server/credits.ts); on the day the month ends the
 * plan's credits are given again, and what was left does not carry over.
 *
 * Before sign-in there was one account per app (the `account` and `account_brands` tables). The first user to
 * sign in takes it over, with its brands, chats, posts and credit history; everyone after starts on Pro.
 */

export type PlanId = 'pro' | 'max';
export type Plan = { id: PlanId; name: string; price: number; credits: number; brands: number };

export const PLANS: Record<PlanId, Plan> = {
  pro: { id: 'pro', name: 'Pro', price: 50, credits: 80, brands: 1 },
  max: { id: 'max', name: 'Max', price: 100, credits: 160, brands: 2 },
};

type AccountRow = { user_id: string; plan: PlanId; credits_left: number; period_start: string; period_end: string; active_slot: number; created_at: string };
export type BrandSlot = { slot: number; website_url: string; brand_id: string | null; status: 'none' | 'learning' | 'ready' | 'error'; error: string; added_at: string };

const now = () => new Date().toISOString();
const monthAfter = (iso: string) => {
  const d = new Date(iso);
  d.setMonth(d.getMonth() + 1);
  return d.toISOString();
};

const LEGACY_CLAIMED = 'legacy_account_claimed_by';

// The first time a user is seen: the account from before sign-in, when nobody has taken it yet; otherwise a
// new Pro account with this month's credits and one empty brand slot.
function create(userId: string): void {
  const legacy = db.prepare('SELECT * FROM account WHERE id = 1').get() as Omit<AccountRow, 'user_id'> | undefined;
  const legacyBrand = getSetting('brand_id');
  if (!getSetting(LEGACY_CLAIMED) && (legacy || legacyBrand)) {
    db.transaction(() => {
      setSetting(LEGACY_CLAIMED, userId);
      if (legacy) {
        db.prepare(
          'INSERT INTO user_accounts (user_id, plan, credits_left, period_start, period_end, active_slot, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
        ).run(userId, legacy.plan, legacy.credits_left, legacy.period_start, legacy.period_end, legacy.active_slot, legacy.created_at);
        db.prepare(
          'INSERT INTO user_brands (user_id, slot, website_url, brand_id, status, error, added_at) SELECT ?, slot, website_url, brand_id, status, error, added_at FROM account_brands'
        ).run(userId);
        db.prepare('UPDATE credit_ledger SET user_id = ? WHERE user_id IS NULL').run(userId);
      } else {
        // older still: one brand kept in the settings
        const start = now();
        db.prepare('INSERT INTO user_accounts (user_id, plan, credits_left, period_start, period_end, active_slot, created_at) VALUES (?, ?, ?, ?, ?, 1, ?)').run(
          userId, 'pro', PLANS.pro.credits, start, monthAfter(start), start
        );
        db.prepare('INSERT INTO user_brands (user_id, slot, website_url, brand_id, status, error, added_at) VALUES (?, 1, ?, ?, ?, ?, ?)').run(
          userId, getSetting('website_url'), legacyBrand, getSetting('brand_status') || 'ready', getSetting('brand_error'), start
        );
        db.prepare('UPDATE sessions SET brand_id = ? WHERE brand_id IS NULL').run(legacyBrand);
      }
    })();
    return;
  }
  const start = now();
  db.transaction(() => {
    db.prepare('INSERT INTO user_accounts (user_id, plan, credits_left, period_start, period_end, active_slot, created_at) VALUES (?, ?, ?, ?, ?, 1, ?)').run(
      userId, 'pro', PLANS.pro.credits, start, monthAfter(start), start
    );
    db.prepare('INSERT INTO user_brands (user_id, slot, added_at) VALUES (?, 1, ?)').run(userId, start);
    db.prepare('INSERT INTO credit_ledger (user_id, at, credits, what, ref, balance) VALUES (?, ?, ?, ?, ?, ?)').run(userId, start, PLANS.pro.credits, 'Pro month', 'renewal', PLANS.pro.credits);
  })();
}

const row = (userId: string) => db.prepare('SELECT * FROM user_accounts WHERE user_id = ?').get(userId) as AccountRow | undefined;

/** The user's account as it is now; a month that has ended is renewed first. */
export function account(userId: string): AccountRow & { planInfo: Plan } {
  let a = row(userId);
  if (!a) {
    create(userId);
    a = row(userId)!;
  }
  while (Date.parse(a.period_end) <= Date.now()) {
    const start = a.period_end;
    const credits = PLANS[a.plan].credits;
    db.prepare('UPDATE user_accounts SET credits_left = ?, period_start = ?, period_end = ? WHERE user_id = ?').run(credits, start, monthAfter(start), userId);
    db.prepare('INSERT INTO credit_ledger (user_id, at, credits, what, ref, balance) VALUES (?, ?, ?, ?, ?, ?)').run(userId, start, credits, `${PLANS[a.plan].name} month`, 'renewal', credits);
    a = row(userId)!;
  }
  return { ...a, planInfo: PLANS[a.plan] };
}

/** Moves the account to another plan. Moving up adds the difference in credits for this month; moving down keeps at most the new plan's credits. */
export function setPlan(userId: string, plan: PlanId): void {
  const cur = account(userId);
  if (cur.plan === plan) return;
  const next = PLANS[plan];
  const left = next.credits > cur.planInfo.credits ? cur.credits_left + (next.credits - cur.planInfo.credits) : Math.min(cur.credits_left, next.credits);
  const slot = cur.active_slot > next.brands ? 1 : cur.active_slot;
  db.prepare('UPDATE user_accounts SET plan = ?, credits_left = ?, active_slot = ? WHERE user_id = ?').run(plan, left, slot, userId);
  db.prepare('INSERT INTO credit_ledger (user_id, at, credits, what, ref, balance) VALUES (?, ?, ?, ?, ?, ?)').run(userId, now(), left - cur.credits_left, `moved to ${next.name}`, 'plan', left);
}

/** Takes (or, negative, gives back) credits. Returns the balance after. */
export function spendCredits(userId: string, credits: number, what: string, ref: string): number {
  const left = account(userId).credits_left - credits;
  db.prepare('UPDATE user_accounts SET credits_left = ? WHERE user_id = ?').run(left, userId);
  db.prepare('INSERT INTO credit_ledger (user_id, at, credits, what, ref, balance) VALUES (?, ?, ?, ?, ?, ?)').run(userId, now(), -credits, what, ref, left);
  return left;
}

/** The user's latest credit entries, newest first. */
export function creditHistory(userId: string, limit = 20): Array<{ at: string; credits: number; what: string }> {
  return db.prepare('SELECT at, credits, what FROM credit_ledger WHERE user_id = ? ORDER BY id DESC LIMIT ?').all(userId, limit) as Array<{ at: string; credits: number; what: string }>;
}

// ---------- brands ----------

export function brandSlots(userId: string): BrandSlot[] {
  account(userId);
  return db.prepare('SELECT slot, website_url, brand_id, status, error, added_at FROM user_brands WHERE user_id = ? ORDER BY slot').all(userId) as BrandSlot[];
}

export function activeSlot(userId: string): BrandSlot | undefined {
  const { active_slot } = account(userId);
  return brandSlots(userId).find((s) => s.slot === active_slot);
}

/** Whether this brand is one of the user's. */
export function ownsBrand(userId: string, brandId: string | null | undefined): boolean {
  return !!brandId && !!db.prepare('SELECT 1 FROM user_brands WHERE user_id = ? AND brand_id = ?').get(userId, brandId);
}

/** The user a brand belongs to, or null. */
export function ownerOfBrand(brandId: string): string | null {
  return (db.prepare('SELECT user_id FROM user_brands WHERE brand_id = ? LIMIT 1').get(brandId) as { user_id: string } | undefined)?.user_id ?? null;
}

export function updateSlot(userId: string, slot: number, patch: Partial<Pick<BrandSlot, 'website_url' | 'brand_id' | 'status' | 'error'>>): void {
  const cur = brandSlots(userId).find((s) => s.slot === slot);
  if (!cur) return;
  const next = { ...cur, ...patch };
  db.prepare('UPDATE user_brands SET website_url = ?, brand_id = ?, status = ?, error = ? WHERE user_id = ? AND slot = ?').run(
    next.website_url, next.brand_id, next.status, next.error, userId, slot
  );
}

/** Opens one of the account's brands; false when the slot does not exist or the plan does not include it. */
export function switchBrand(userId: string, slot: number): boolean {
  const { planInfo } = account(userId);
  if (slot > planInfo.brands || !brandSlots(userId).some((s) => s.slot === slot)) return false;
  db.prepare('UPDATE user_accounts SET active_slot = ? WHERE user_id = ?').run(slot, userId);
  return true;
}

/** Adds an empty brand slot (its website is asked for next) and opens it. Errors when the plan has no room. */
export function addBrand(userId: string): { slot: number } | { error: string } {
  const { planInfo } = account(userId);
  const slots = brandSlots(userId);
  // an added brand whose website was never given is reused rather than adding another
  const empty = slots.find((s) => s.status === 'none' && !s.brand_id && s.slot <= planInfo.brands);
  if (empty) {
    switchBrand(userId, empty.slot);
    return { slot: empty.slot };
  }
  if (slots.length >= planInfo.brands)
    return { error: `The ${planInfo.name} plan has ${planInfo.brands} brand${planInfo.brands === 1 ? '' : 's'}.${planInfo.id === 'pro' ? ' Max has two.' : ''}` };
  const slot = (slots[slots.length - 1]?.slot ?? 0) + 1;
  db.prepare('INSERT INTO user_brands (user_id, slot, added_at) VALUES (?, ?, ?)').run(userId, slot, now());
  switchBrand(userId, slot);
  return { slot };
}
