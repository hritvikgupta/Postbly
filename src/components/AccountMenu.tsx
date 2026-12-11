import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Coins, CreditCard, Loader2, LogOut, User, X } from 'lucide-react';
import { api, Account, AuthUser, logout } from '../lib/appApi';

const day = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'long', day: 'numeric' });

// Billing: the plan, the credits left this month, what things take, and the plans. Credits only —
// never what anything costs us.
function Billing({ onClose, onPlanChanged }: { onClose: () => void; onPlanChanged: () => void }) {
  const [a, setA] = useState<Account | null>(null);
  const [error, setError] = useState('');
  const [moving, setMoving] = useState<string | null>(null);
  const load = () =>
    api
      .account()
      .then(setA)
      .catch((e) => setError((e as Error).message));
  useEffect(() => {
    load();
  }, []);

  const move = async (plan: 'pro' | 'max') => {
    setMoving(plan);
    setError('');
    try {
      await api.setPlan(plan);
      await load();
      onPlanChanged();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setMoving(null);
    }
  };

  const used = a ? Math.max(0, a.credits.monthly - a.credits.left) : 0;
  const pct = a ? Math.min(100, Math.round((used / Math.max(1, a.credits.monthly)) * 100)) : 0;

  // on the page itself: the header's backdrop blur would otherwise hold a fixed overlay inside the header
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/30 px-4" onMouseDown={onClose}>
      <div className="w-full max-w-[620px] max-h-[calc(100vh-40px)] overflow-y-auto bg-white rounded-2xl border border-[#E7E2D8] shadow-deck" onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-[#F2EEE5]">
          <div className="text-[15px] font-semibold text-[#1C1917]">Billing</div>
          <button type="button" onClick={onClose} className="p-1 rounded-lg hover:bg-[#EFECE3] cursor-pointer">
            <X className="w-4 h-4 text-[#78716C]" />
          </button>
        </div>
        {!a ? (
          <div className="p-8 flex justify-center text-[13px] text-rose-700">{error || <Loader2 className="w-5 h-5 animate-spin text-[#78716C]" />}</div>
        ) : (
          <div className="p-5 space-y-5">
            {/* this month */}
            <div className="rounded-xl border border-[#E7E2D8] p-4 space-y-3">
              <div className="flex items-baseline justify-between">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#78716C]">Your plan</div>
                  <div className="text-[20px] font-semibold text-[#1C1917]">{a.plan.name}</div>
                </div>
                <div className="text-right">
                  <div className="text-[20px] font-semibold text-[#1C1917] flex items-center gap-1.5 justify-end">
                    <Coins className="w-4 h-4 text-[#B45309]" />
                    {Math.max(0, a.credits.left)}
                    <span className="text-[13px] font-normal text-[#78716C]">of {a.credits.monthly} credits left</span>
                  </div>
                  <div className="text-[12px] text-[#78716C]">Renews {day(a.period.end)}</div>
                </div>
              </div>
              <div className="h-2 rounded-full bg-[#F2EEE5] overflow-hidden">
                <div className={`h-full rounded-full ${a.credits.left <= 0 ? 'bg-rose-500' : 'bg-[#1C1917]'}`} style={{ width: `${pct}%` }} />
              </div>
              {a.credits.available < a.credits.left && (
                <div className="text-[12px] text-[#78716C]">{a.credits.left - a.credits.available} of them are held for videos being made.</div>
              )}
              {a.credits.left <= 0 && <div className="text-[12.5px] text-rose-700">No credits left this month. They come back on {day(a.period.end)}.</div>}
              <div className="text-[12px] text-[#57534E]">
                Brands: {a.brands.used} of {a.brands.included}
              </div>
            </div>

            {/* what things take */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#78716C]">What things take</div>
              <div className="grid grid-cols-2 gap-2 text-[13px]">
                <div className="rounded-xl bg-[#FBF9F5] border border-[#F2EEE5] px-3 py-2 flex justify-between">
                  <span>Image</span>
                  <span className="font-medium">{a.prices.image} credit</span>
                </div>
                <div className="rounded-xl bg-[#FBF9F5] border border-[#F2EEE5] px-3 py-2 flex justify-between">
                  <span>Video</span>
                  <span className="font-medium">{a.prices.video} credits</span>
                </div>
              </div>
              <div className="text-[11.5px] text-[#A8A29E]">A carousel takes one credit a slide. Each platform a post is made for counts separately.</div>
            </div>

            {/* the plans */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#78716C]">Plans</div>
              <div className="grid grid-cols-2 gap-3">
                {a.plans.map((p) => {
                  const current = p.id === a.plan.id;
                  return (
                    <div key={p.id} className={`rounded-xl border p-4 space-y-3 ${current ? 'border-[#1C1917]' : 'border-[#E7E2D8]'}`}>
                      <div className="flex items-baseline justify-between">
                        <div className="text-[15px] font-semibold text-[#1C1917]">{p.name}</div>
                        <div className="text-[13px] text-[#1C1917]">
                          <span className="text-[18px] font-semibold">${p.price}</span>/month
                        </div>
                      </div>
                      <ul className="space-y-1.5 text-[12.5px] text-[#57534E]">
                        <li className="flex items-center gap-1.5">
                          <Check className="w-3.5 h-3.5 text-emerald-600" /> {p.credits} credits a month
                        </li>
                        <li className="flex items-center gap-1.5">
                          <Check className="w-3.5 h-3.5 text-emerald-600" /> up to {p.credits / a.prices.image} images or {p.credits / a.prices.video} videos
                        </li>
                        <li className="flex items-center gap-1.5">
                          <Check className="w-3.5 h-3.5 text-emerald-600" /> {p.brands} brand{p.brands === 1 ? '' : 's'}
                        </li>
                      </ul>
                      <button
                        type="button"
                        disabled={current || !!moving}
                        onClick={() => move(p.id)}
                        className="w-full py-1.5 rounded-xl bg-[#1C1917] text-white text-[12px] font-semibold disabled:bg-[#EFECE3] disabled:text-[#78716C] cursor-pointer disabled:cursor-default flex items-center justify-center gap-1.5"
                      >
                        {moving === p.id && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        {current ? 'Current plan' : `Move to ${p.name}`}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* recent use */}
            {a.recent.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#78716C]">Recent</div>
                <div className="rounded-xl border border-[#F2EEE5] divide-y divide-[#F2EEE5] text-[12.5px]">
                  {a.recent.map((r, i) => (
                    <div key={i} className="flex justify-between px-3 py-1.5">
                      <span className="text-[#57534E]">
                        {r.what} <span className="text-[#A8A29E]">· {day(r.at)}</span>
                      </span>
                      <span className={r.credits < 0 ? 'text-[#1C1917]' : 'text-emerald-700'}>
                        {r.credits > 0 ? '+' : ''}
                        {r.credits}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {error && <div className="text-[12.5px] text-rose-700">{error}</div>}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}

// The account menu at the top right, beside the brand menu: who is signed in, the plan, Billing, Log out.
export function AccountMenu({ user, onPlanChanged }: { user: AuthUser; onPlanChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const signOut = async () => {
    setLeaving(true);
    try {
      await logout();
    } finally {
      // back to the sign-in page, where another Google account can sign in
      window.location.assign('/app');
    }
  };
  const [billing, setBilling] = useState(false);
  const [a, setA] = useState<Account | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) api.account().then(setA).catch(() => {});
  }, [open]);
  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  return (
    <div className="relative" ref={box}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-9 h-9 rounded-full border border-[#E2DDD3] hover:bg-[#EFECE3] transition-colors cursor-pointer flex items-center justify-center"
        aria-label="Account"
      >
        {user.picture ? <img src={user.picture} alt="" referrerPolicy="no-referrer" className="w-full h-full rounded-full object-cover" /> : <User className="w-4 h-4 text-[#1C1917]" />}
      </button>
      {open && (
        <div className="absolute right-0 mt-2 w-[240px] bg-white rounded-2xl border border-[#E7E2D8] shadow-deck z-50 p-1.5">
          <div className="px-3 py-2">
            <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#78716C]">Account</div>
            {user.name && <div className="text-[13px] font-medium text-[#1C1917] pt-0.5 truncate">{user.name}</div>}
            <div className="text-[12px] text-[#78716C] truncate">{user.email}</div>
            {a && (
              <div className="text-[13px] text-[#1C1917] pt-0.5">
                {a.plan.name} plan · {Math.max(0, a.credits.left)} credits left
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              setBilling(true);
            }}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-[13px] text-[#1C1917] hover:bg-[#F5F2EA] cursor-pointer"
          >
            <CreditCard className="w-4 h-4 text-[#78716C]" /> Billing
          </button>
          <div className="my-1 border-t border-[#F2EEE5]" />
          <button
            type="button"
            onClick={signOut}
            disabled={leaving}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-[13px] text-[#1C1917] hover:bg-[#F5F2EA] cursor-pointer disabled:opacity-60"
          >
            {leaving ? <Loader2 className="w-4 h-4 animate-spin text-[#78716C]" /> : <LogOut className="w-4 h-4 text-[#78716C]" />} Log out
          </button>
        </div>
      )}
      {billing && <Billing onClose={() => setBilling(false)} onPlanChanged={onPlanChanged} />}
    </div>
  );
}
