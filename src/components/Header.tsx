import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, CalendarDays, ClipboardList, Coins, CheckCircle2, ChevronDown, Globe, LayoutGrid, Loader2, Lock, MessageSquare, Plus, Settings } from 'lucide-react';
import { api, AuthUser, Settings as AppSettings, SocialAccount } from '../lib/appApi';
import { BrandEditor } from './BrandEditor';
import { AccountMenu } from './AccountMenu';

export type View = 'chat' | 'posts' | 'contents' | 'calendar';

interface HeaderProps {
  settings: AppSettings;
  onSaveWebsite: (url: string) => Promise<void>;
  onBrandSaved: () => void;
  /** opens another of the account's brands */
  onSwitchBrand: (slot: number) => Promise<void>;
  /** adds a brand (Max) and opens it, to ask for its website */
  onAddBrand: () => Promise<void>;
}

const VIEWS: Array<{ id: View; label: string; icon: React.ElementType }> = [
  { id: 'chat', label: 'Chat', icon: MessageSquare },
  { id: 'posts', label: 'Posts', icon: LayoutGrid },
  { id: 'contents', label: 'Contents', icon: ClipboardList },
  { id: 'calendar', label: 'Calendar', icon: CalendarDays },
];

// The account's credits, beside the settings menu: the balance, and on hover what each thing costs.
function Credits() {
  const [c, setC] = useState<{ balance: number; prices: { image: number; video: number } } | null>(null);
  useEffect(() => {
    const load = () =>
      api
        .credits()
        .then(setC)
        .catch(() => {});
    load();
    const t = setInterval(load, 10000);
    return () => clearInterval(t);
  }, []);
  if (!c) return null;
  const n = (x: number) => `${x} credit${x === 1 ? '' : 's'}`;
  return (
    <div className="relative group">
      <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#E7E2D8] text-[12.5px] font-medium text-[#1C1917]">
        <Coins className="w-3.5 h-3.5 text-[#B45309]" />
        {c.balance} credits
      </div>
      <div className="absolute right-0 top-full mt-1.5 w-[230px] p-3 rounded-xl bg-white border border-[#E7E2D8] shadow-lg text-[12px] text-[#57534E] space-y-1 hidden group-hover:block z-50">
        <div className="font-semibold text-[#1C1917] pb-1">What things cost</div>
        <div className="flex justify-between"><span>Image post</span><span>{n(c.prices.image)}</span></div>
        <div className="flex justify-between"><span>Carousel</span><span>{n(c.prices.image)} a slide</span></div>
        <div className="flex justify-between"><span>Video</span><span>{n(c.prices.video)}</span></div>
        <div className="text-[11px] text-[#A8A29E] pt-1">Each platform a post is made for counts separately.</div>
      </div>
    </div>
  );
}

// The account's settings live behind the menu at the top right. The website is
// set once at onboarding; this is the only place it can be changed afterwards.
// The account's brands, at the top of the brand menu: one tab each, and "Another brand" when the plan has room.
function BrandTabs({ settings, onSwitchBrand, onAddBrand }: Pick<HeaderProps, 'settings' | 'onSwitchBrand' | 'onAddBrand'>) {
  const [error, setError] = useState('');
  const [waiting, setWaiting] = useState<number | 'add' | null>(null);
  const run = async (key: number | 'add', fn: () => Promise<void>) => {
    setWaiting(key);
    setError('');
    try {
      await fn();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setWaiting(null);
    }
  };
  const room = settings.brands.filter((b) => b.included).length < settings.plan.brands;
  return (
    <div className="space-y-1.5">
      <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#78716C]">Brands</div>
      <div className="flex flex-wrap gap-1.5">
        {settings.brands.map((b) => {
          const on = b.slot === settings.activeSlot;
          return (
            <button
              key={b.slot}
              type="button"
              disabled={on || !b.included || waiting !== null}
              onClick={() => run(b.slot, () => onSwitchBrand(b.slot))}
              title={b.included ? '' : `Your ${settings.plan.name} plan has ${settings.plan.brands} brand${settings.plan.brands === 1 ? '' : 's'}`}
              className={`flex items-center gap-1.5 pl-1.5 pr-2.5 py-1 rounded-lg border text-[12px] cursor-pointer disabled:cursor-default ${
                on ? 'border-[#1C1917] bg-[#1C1917] text-white' : 'border-[#E7E2D8] text-[#1C1917] hover:bg-[#F5F2EA] disabled:opacity-50'
              }`}
            >
              {waiting === b.slot ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : b.logoUrl ? (
                <img src={b.logoUrl} alt="" className="w-4 h-4 rounded object-contain bg-white" />
              ) : !b.included ? (
                <Lock className="w-3.5 h-3.5" />
              ) : (
                <Globe className="w-3.5 h-3.5" />
              )}
              {b.name || 'New brand'}
            </button>
          );
        })}
        <button
          type="button"
          disabled={!room || waiting !== null}
          onClick={() => run('add', onAddBrand)}
          title={room ? '' : settings.plan.id === 'max' ? 'Max has two brands' : 'Two brands come with the Max plan (Billing, in the account menu)'}
          className="flex items-center gap-1 px-2.5 py-1 rounded-lg border border-dashed border-[#D6D0C4] text-[12px] text-[#57534E] hover:bg-[#F5F2EA] cursor-pointer disabled:opacity-50 disabled:cursor-default"
        >
          {waiting === 'add' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : room ? <Plus className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
          Another brand
        </button>
      </div>
      {!room && settings.plan.id === 'pro' && <p className="text-[11px] text-[#A8A29E]">A second brand comes with the Max plan (Billing, in the account menu).</p>}
      {error && <p className="text-[11px] text-rose-700">{error}</p>}
    </div>
  );
}

// The open brand's social accounts: connect each one through Composio's sign-in page, and it posts from there.
const SOCIAL_LOOK: Record<SocialAccount['toolkit'], { mark: string; bg: string; note: string }> = {
  linkedin: { mark: 'in', bg: '#0A66C2', note: 'Your profile, or a company page you admin' },
  twitter: { mark: 'X', bg: '#000000', note: 'Your X account' },
  instagram: { mark: 'IG', bg: 'linear-gradient(45deg,#F58529,#DD2A7B,#8134AF)', note: 'A Business or Creator account' },
  facebook: { mark: 'f', bg: '#1877F2', note: 'A Facebook Page you manage' },
};

function SocialAccounts({ brandId }: { brandId: string }) {
  const [accounts, setAccounts] = useState<SocialAccount[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const load = () =>
    api
      .socialAccounts()
      .then((r) => setAccounts(r.accounts))
      .catch((e) => setError((e as Error).message));
  useEffect(() => {
    setAccounts(null);
    load();
  }, [brandId]);

  const connect = async (toolkit: string) => {
    setBusy(toolkit);
    setError('');
    try {
      // Composio's sign-in page; it sends the person back to /app when they are done
      const { url } = await api.socialConnect(toolkit);
      window.location.href = url;
    } catch (e) {
      setError((e as Error).message);
      setBusy(null);
    }
  };
  const disconnect = async (toolkit: string) => {
    setBusy(toolkit);
    setError('');
    try {
      await api.socialDisconnect(toolkit);
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-1.5">
      <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#78716C]">Social accounts</div>
      {!accounts && !error && (
        <div className="flex items-center gap-1.5 text-[11.5px] text-[#78716C]">
          <Loader2 className="w-3.5 h-3.5 animate-spin" /> Checking your accounts…
        </div>
      )}
      {accounts && (
        <div className="rounded-xl border border-[#E7E2D8] divide-y divide-[#F2EEE5]">
          {accounts.map((a) => {
            const look = SOCIAL_LOOK[a.toolkit];
            return (
              <div key={a.toolkit} className="flex items-center gap-2.5 px-2.5 py-2">
                <span className="w-7 h-7 rounded-lg flex items-center justify-center text-white text-[11px] font-bold shrink-0" style={{ background: look.bg }}>
                  {look.mark}
                </span>
                <div className="flex-1 min-w-0 leading-tight">
                  <div className="text-[12.5px] font-medium text-[#1C1917]">{a.name}</div>
                  <div className="text-[11px] text-[#A8A29E] truncate">
                    {a.connected ? 'Connected' : a.status && a.status !== 'ACTIVE' ? `Not working (${a.status.toLowerCase()}) — connect again` : look.note}
                  </div>
                </div>
                {a.connected ? (
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => disconnect(a.toolkit)}
                    className="flex items-center gap-1 px-2 py-1 rounded-lg text-[11.5px] text-[#78716C] hover:bg-[#F5F2EA] cursor-pointer disabled:opacity-50"
                  >
                    {busy === a.toolkit ? <Loader2 className="w-3 h-3 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />}
                    Disconnect
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => connect(a.toolkit)}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#1C1917] text-white text-[11.5px] font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {busy === a.toolkit && <Loader2 className="w-3 h-3 animate-spin" />}
                    Connect
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
      {error && (
        <p className="flex items-start gap-1.5 text-[11px] text-rose-700">
          <AlertCircle className="w-3.5 h-3.5 mt-px shrink-0" /> {error}
        </p>
      )}
    </div>
  );
}

function SettingsMenu({ settings, onSaveWebsite, onBrandSaved, onSwitchBrand, onAddBrand }: HeaderProps) {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState(settings.websiteUrl);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const [footer, setFooter] = useState<HTMLDivElement | null>(null);

  useEffect(() => setUrl(settings.websiteUrl), [settings.websiteUrl]);
  useEffect(() => {
    const close = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      // the font and colour pickers open in a portal outside the menu; a click there is still inside
      if (target.closest?.('#headlessui-portal-root')) return;
      if (box.current && !box.current.contains(target)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const learning = settings.brandStatus === 'learning';
  const changed = url.trim() && url.trim().replace(/\/$/, '') !== settings.websiteUrl.replace(/\/$/, '');

  return (
    <div className="relative" ref={box}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2 pl-1 pr-2 py-1 rounded-full border border-[#E2DDD3] hover:bg-[#EFECE3] transition-colors cursor-pointer"
      >
        <span className="w-7 h-7 rounded-full bg-[#1C1917] text-white flex items-center justify-center">
          <Settings className="w-3.5 h-3.5" />
        </span>
        <ChevronDown className="w-3.5 h-3.5 text-[#78716C]" />
      </button>
      {open && (
        <div className="absolute right-0 mt-2 w-[440px] max-h-[calc(100vh-80px)] flex flex-col overflow-hidden bg-white rounded-2xl border border-[#E7E2D8] shadow-deck z-50">
          <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3" data-settings-scroll>
          <BrandTabs settings={settings} onSwitchBrand={onSwitchBrand} onAddBrand={onAddBrand} />
          {settings.brand && !learning && (
            <div className="pt-2 border-t border-[#F2EEE5]">
              <SocialAccounts brandId={settings.brand.id} />
            </div>
          )}
          <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#78716C] pt-2 border-t border-[#F2EEE5]">Settings</div>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!changed || learning) return;
              setSaving(true);
              setError('');
              try {
                await onSaveWebsite(url.trim());
              } catch (err) {
                setError((err as Error).message);
              } finally {
                setSaving(false);
              }
            }}
            className="space-y-2"
          >
            <label className="block text-[12px] font-medium text-[#1C1917]">Website</label>
            <div className="flex items-center gap-1.5 rounded-xl border border-[#E7E2D8] px-2.5 py-1.5 focus-within:border-[#1C1917]">
              <Globe className="w-3.5 h-3.5 text-[#78716C] shrink-0" />
              <input
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                disabled={learning}
                placeholder="yourcompany.com"
                className="flex-1 min-w-0 text-[13px] text-[#1C1917] bg-transparent focus:outline-none"
              />
            </div>
            <p className="text-[11px] text-[#A8A29E] leading-snug">Changing it re-learns the brand from the new site. Posts made for the old site stay with it.</p>
            <button
              type="submit"
              disabled={!changed || learning || saving}
              className="w-full py-1.5 rounded-xl bg-[#1C1917] text-white text-[12px] font-semibold disabled:opacity-40 cursor-pointer disabled:cursor-default"
            >
              Save and learn the site
            </button>
          </form>
          <div className="text-[11.5px] border-t border-[#F2EEE5] pt-2.5">
            {learning ? (
              <span className="flex items-center gap-1.5 text-[#78716C]">
                <Loader2 className="w-3.5 h-3.5 animate-spin" /> Reading the site…
              </span>
            ) : settings.brandStatus === 'error' || error ? (
              <span className="flex items-start gap-1.5 text-rose-700">
                <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" /> {error || settings.brandError}
              </span>
            ) : settings.brand ? (
              <span className="flex items-center gap-1.5 text-emerald-700">
                <CheckCircle2 className="w-3.5 h-3.5" /> {settings.brand.name} · {settings.brand.domain}
              </span>
            ) : null}
          </div>
          {settings.brand && !learning && (
            <div className="pt-1">
              <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#78716C] pb-1">Brand</div>
              <BrandEditor key={settings.brand.id} onSaved={onBrandSaved} footer={footer} />
            </div>
          )}
          </div>
          {/* the brand editor's save bar lands here: outside the scrolling part, always in view */}
          <div ref={setFooter} className="shrink-0 empty:hidden" />
        </div>
      )}
    </div>
  );
}

export const Header: React.FC<HeaderProps & { user: AuthUser; view: View; onChangeView: (v: View) => void }> = ({ user, settings, onSaveWebsite, onBrandSaved, onSwitchBrand, onAddBrand, view, onChangeView }) => (
  <header className="w-full border-b border-[#EAE6DD] bg-[#FBF9F5]/90 backdrop-blur-md shrink-0 z-40">
    <div className="relative px-4 sm:px-6 h-14 flex items-center justify-between">
      <nav className="absolute left-1/2 -translate-x-1/2 flex items-center gap-0.5 bg-[#EFECE3] p-1 rounded-xl border border-[#E4DECF]">
        {VIEWS.map((v) => (
          <button
            key={v.id}
            type="button"
            onClick={() => onChangeView(v.id)}
            className={`flex items-center gap-1.5 px-3.5 py-1 rounded-lg text-[12.5px] font-medium transition-all cursor-pointer ${
              view === v.id ? 'bg-white text-[#1C1917] shadow-xs' : 'text-[#78716C] hover:text-[#1C1917]'
            }`}
          >
            <v.icon className="w-3.5 h-3.5" />
            {v.label}
          </button>
        ))}
      </nav>
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2">
          <img src="/postbly-icon.svg" alt="" className="w-7 h-7" />
          <span className="text-2xl tracking-tight text-[#1C1917] font-semibold">Postbly</span>
        </div>
        {settings.brand && (
          <div className="hidden md:flex items-center gap-2 pl-4 ml-1 border-l border-[#EAE6DD] text-xs text-[#78716C]">
            {settings.brand.logoUrl && <img src={settings.brand.logoUrl} alt="" className="w-5 h-5 rounded object-contain" />}
            <span className="font-medium text-[#1C1917]">{settings.brand.name}</span>
            <span>{settings.brand.domain}</span>
          </div>
        )}
      </div>
      <div className="flex items-center gap-2">
        <Credits />
        <SettingsMenu settings={settings} onSaveWebsite={onSaveWebsite} onBrandSaved={onBrandSaved} onSwitchBrand={onSwitchBrand} onAddBrand={onAddBrand} />
        <AccountMenu user={user} onPlanChanged={onBrandSaved} />
      </div>
    </div>
  </header>
);
