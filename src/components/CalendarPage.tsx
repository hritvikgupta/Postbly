import React, { useEffect, useMemo, useState } from 'react';
import { CalendarClock, ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';
import { api, LibraryPost, Platform, thumbOf } from '../lib/appApi';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

// A month of posts. For now each post sits on the day it was made; scheduling
// posts to go out automatically is the next piece, and this is where it lands.
export const CalendarPage: React.FC = () => {
  const [posts, setPosts] = useState<LibraryPost[] | null>(null);
  const [month, setMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });

  useEffect(() => {
    api
      .library()
      .then((r) => setPosts(r.posts))
      .catch(() => setPosts([]));
  }, []);

  const byDay = useMemo(() => {
    const m = new Map<string, LibraryPost[]>();
    (posts || []).forEach((p) => {
      const k = dayKey(new Date(p.createdAt));
      m.set(k, [...(m.get(k) || []), p]);
    });
    return m;
  }, [posts]);

  // Monday-first grid covering the whole month
  const cells = useMemo(() => {
    const first = new Date(month);
    const offset = (first.getDay() + 6) % 7;
    const start = new Date(first.getFullYear(), first.getMonth(), 1 - offset);
    return Array.from({ length: 42 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
  }, [month]);
  const today = dayKey(new Date());

  return (
    <div className="h-full overflow-y-auto">
      <div className="max-w-[1180px] mx-auto px-6 py-6 space-y-4">
        <div className="flex items-end justify-between">
          <div>
            <h1 className="font-editorial text-[28px] leading-tight text-[#1C1917] tracking-tight">Calendar</h1>
            <p className="text-[13px] text-[#78716C] flex items-center gap-1.5">
              <CalendarClock className="w-3.5 h-3.5" />
              Automatic posting is not set up yet — each post shows on the day it was made.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
              className="w-8 h-8 rounded-lg bg-white border border-[#E7E2D8] flex items-center justify-center cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-[14px] font-semibold text-[#1C1917] w-[140px] text-center">
              {month.toLocaleDateString([], { month: 'long', year: 'numeric' })}
            </span>
            <button
              type="button"
              onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
              className="w-8 h-8 rounded-lg bg-white border border-[#E7E2D8] flex items-center justify-center cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {!posts ? (
          <div className="flex justify-center pt-20">
            <Loader2 className="w-5 h-5 animate-spin text-[#78716C]" />
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-[#EAE6DE] overflow-hidden">
            <div className="grid grid-cols-7 border-b border-[#EAE6DE]">
              {DAYS.map((d) => (
                <div key={d} className="px-2 py-2 text-[11px] font-semibold uppercase tracking-wider text-[#A8A29E]">
                  {d}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7">
              {cells.map((d, i) => {
                const inMonth = d.getMonth() === month.getMonth();
                const list = byDay.get(dayKey(d)) || [];
                return (
                  <div key={i} className={`min-h-[118px] p-1.5 border-b border-r border-[#F2EEE5] ${inMonth ? '' : 'bg-[#FBF9F5]'}`}>
                    <div
                      className={`text-[11.5px] w-6 h-6 flex items-center justify-center rounded-full ${
                        dayKey(d) === today ? 'bg-[#1C1917] text-white font-semibold' : inMonth ? 'text-[#1C1917]' : 'text-[#C9C3B8]'
                      }`}
                    >
                      {d.getDate()}
                    </div>
                    <div className="space-y-1 mt-1">
                      {list.slice(0, 3).map((p) => {
                        const on = (Object.keys(p.images) as Platform[]).filter((k) => p.images[k]?.length);
                        const thumb = thumbOf(p, on[0]);
                        return (
                          <div key={p.id} className="flex items-center gap-1.5 p-1 rounded-lg bg-[#FAF8F3] border border-[#EFECE3]" title={p.headlines[0] || p.caption}>
                            {thumb && <img src={thumb} alt="" loading="lazy" className="w-7 h-7 rounded object-cover shrink-0" />}
                            <div className="min-w-0">
                              <div className="text-[10.5px] font-medium text-[#1C1917] truncate">{p.brand.name}</div>
                              <div className="text-[10px] text-[#78716C] truncate">{on.join(', ')}</div>
                            </div>
                          </div>
                        );
                      })}
                      {list.length > 3 && <div className="text-[10.5px] text-[#78716C] pl-1">+{list.length - 3} more</div>}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
