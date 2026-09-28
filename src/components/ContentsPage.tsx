import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ClipboardList, ExternalLink, Film, Image as ImageIcon, Layers, Loader2, Sparkles, CheckCircle2 } from 'lucide-react';
import { api, ContentPlan, ContentPlanItem, Platform } from '../lib/appApi';

// the composer platform a planned post is made on (a video is made with Video 16:9)
const composerPlatform = (item: ContentPlanItem): Platform => {
  if (item.kind === 'video') return 'video';
  const p = item.platform.toLowerCase();
  return p.includes('insta') ? 'instagram' : p === 'x' || p.includes('twitter') ? 'twitter' : p.includes('face') ? 'facebook' : 'linkedin';
};

// what the Generate button sends to the main agent: the planned post, named so it reads that day's entry
const generateMessage = (date: string, item: ContentPlanItem) =>
  item.kind === 'video'
    ? `Make the video planned for ${date}: ${item.title}. ${item.story} Open on: ${item.hook}`
    : `Make the ${item.platform} ${item.kind} planned for ${date}: "${item.title}".`;

// The brand's weekly content plans, written by the editor agent (ask it in the chat for a plan). One row per
// day; a row opens to the day's documented plan: what is made for which platform, the story, and why.

const KIND_ICON: Record<ContentPlanItem['kind'], React.ElementType> = { image: ImageIcon, carousel: Layers, video: Film };
const todayKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const dayLabel = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });

const Chip: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span className="px-2 py-0.5 rounded-md bg-[#F4F1EA] border border-[#EAE6DD] text-[11px] text-[#57534E]">{children}</span>
);

const Field: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div>
    <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#A8A29E] mb-0.5">{label}</div>
    <div className="text-[13px] text-[#1C1917] leading-relaxed">{children}</div>
  </div>
);

const ItemCard: React.FC<{ item: ContentPlanItem; onGenerate?: () => void; onOpenPost?: (id: string) => void }> = ({ item, onGenerate, onOpenPost }) => {
  const Icon = KIND_ICON[item.kind] || ImageIcon;
  return (
    <div className="rounded-xl border border-[#EAE6DD] bg-[#FDFCFA] p-4 space-y-3">
      <div className="flex items-start gap-3">
        <div className="w-8 h-8 rounded-lg bg-white border border-[#EAE6DD] flex items-center justify-center shrink-0">
          <Icon className="w-4 h-4 text-[#57534E]" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[14px] font-semibold text-[#1C1917]">{item.title}</div>
          <div className="flex flex-wrap gap-1.5 mt-1">
            <Chip>{item.platform}</Chip>
            <Chip>{item.kind}</Chip>
            <Chip>{item.format}</Chip>
            <Chip>{item.framework}</Chip>
            {item.time && <Chip>{item.time}</Chip>}
          </div>
        </div>
        {item.postId ? (
          <div className="shrink-0 flex items-center gap-2">
            <span className="flex items-center gap-1 text-[12px] font-medium text-[#15803D]">
              <CheckCircle2 className="w-3.5 h-3.5" /> Made
            </span>
            {onOpenPost && (
              <button
                type="button"
                onClick={() => onOpenPost(item.postId!)}
                className="px-3 py-1.5 rounded-lg bg-white border border-[#E7E2D8] text-[12.5px] font-medium text-[#1C1917] hover:bg-[#FBF9F5] cursor-pointer"
              >
                View post
              </button>
            )}
          </div>
        ) : onGenerate && (
          <button
            type="button"
            onClick={onGenerate}
            className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1C1917] text-white text-[12.5px] font-medium hover:bg-[#38332F] cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" /> Generate
          </button>
        )}
      </div>
      <Field label="Hook">
        <span className="whitespace-pre-line font-medium">{item.hook}</span>
      </Field>
      <Field label="Story">{item.story}</Field>
      <Field label="Why">{item.why}</Field>
      {(item.keywords.length > 0 || item.hashtags.length > 0) && (
        <Field label="Keywords & hashtags">
          <div className="flex flex-wrap gap-1.5">
            {item.keywords.map((k) => (
              <Chip key={`k-${k}`}>{k}</Chip>
            ))}
            {item.hashtags.map((h) => (
              <span key={`h-${h}`} className="text-[12px] text-[#B4232C]">
                {h.startsWith('#') ? h : `#${h}`}
              </span>
            ))}
          </div>
        </Field>
      )}
      {item.sources.length > 0 && (
        <Field label="Sources">
          <div className="space-y-0.5">
            {item.sources.map((s) => (
              <a key={s} href={s} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-[12px] text-[#57534E] hover:text-[#1C1917] truncate">
                <ExternalLink className="w-3 h-3 shrink-0" /> <span className="truncate">{s}</span>
              </a>
            ))}
          </div>
        </Field>
      )}
    </div>
  );
};

export const ContentsPage: React.FC<{ onGenerate?: (text: string, platform: Platform) => void; onOpenPost?: (id: string) => void }> = ({ onGenerate, onOpenPost }) => {
  const [plans, setPlans] = useState<ContentPlan[] | null>(null);
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState<string | null>(todayKey());
  const [showWeek, setShowWeek] = useState(false);

  useEffect(() => {
    let opened = false;
    const load = () =>
      api
        .contentPlans()
        .then((r) => {
          setPlans(r.plans);
          // open on this week the first time (a plan for the coming seven days spans two weeks)
          if (!opened) {
            opened = true;
            const monday = new Date();
            monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
            const key = `${monday.getFullYear()}-${String(monday.getMonth() + 1).padStart(2, '0')}-${String(monday.getDate()).padStart(2, '0')}`;
            const at = r.plans.findIndex((p) => p.weekStart === key);
            if (at >= 0) setIndex(at);
          }
        })
        .catch(() => setPlans([]));
    load();
    // a plan the agent is writing in the chat appears here when it is saved
    const t = setInterval(load, 10000);
    return () => clearInterval(t);
  }, []);

  const plan = plans?.[index] || null;
  const days = useMemo(() => [...(plan?.days || [])].sort((a, b) => a.date.localeCompare(b.date)), [plan]);

  return (
    <div className="h-full overflow-y-auto">
      <div className="max-w-[1180px] mx-auto px-6 py-6 space-y-4">
        <div className="flex items-end justify-between">
          <div>
            <h1 className="font-editorial text-[28px] leading-tight text-[#1C1917] tracking-tight">Contents</h1>
            <p className="text-[13px] text-[#78716C] flex items-center gap-1.5">
              <ClipboardList className="w-3.5 h-3.5" />
              The week's content plan. Ask the agent in the chat for a plan.
            </p>
          </div>
          {plans && plans.length > 0 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={index >= plans.length - 1}
                onClick={() => setIndex(index + 1)}
                className="w-8 h-8 rounded-lg bg-white border border-[#E7E2D8] flex items-center justify-center cursor-pointer disabled:opacity-40 disabled:cursor-default"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-[14px] font-semibold text-[#1C1917] w-[170px] text-center">Week of {plan && dayLabel(plan.weekStart)}</span>
              <button
                type="button"
                disabled={index === 0}
                onClick={() => setIndex(index - 1)}
                className="w-8 h-8 rounded-lg bg-white border border-[#E7E2D8] flex items-center justify-center cursor-pointer disabled:opacity-40 disabled:cursor-default"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {!plans ? (
          <div className="flex justify-center pt-20">
            <Loader2 className="w-5 h-5 animate-spin text-[#78716C]" />
          </div>
        ) : !plan ? (
          <div className="bg-white rounded-2xl border border-[#EAE6DE] p-10 text-center text-[13.5px] text-[#78716C]">
            No content plan yet. Ask the agent in the chat, for example: “Make me a content plan for this week.”
          </div>
        ) : (
          <>
            <div className="bg-white rounded-2xl border border-[#EAE6DE] p-5 space-y-3">
              <Field label="This week's storyline">
                <span className="text-[15px] font-semibold">{plan.storyline}</span>
              </Field>
              <Field label="Why">{plan.why}</Field>
              <button
                type="button"
                onClick={() => setShowWeek(!showWeek)}
                className="flex items-center gap-1 text-[12px] font-medium text-[#57534E] hover:text-[#1C1917] cursor-pointer"
              >
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showWeek ? 'rotate-180' : ''}`} />
                Pillars, research, keywords & hashtags
              </button>
              {showWeek && (
                <div className="space-y-3 pt-1">
                  <Field label="Pillars">
                    <div className="flex flex-wrap gap-1.5">
                      {plan.pillars.map((p) => (
                        <Chip key={p}>{p}</Chip>
                      ))}
                    </div>
                  </Field>
                  <Field label="This week's stories">
                    <div className="space-y-1.5">
                      {plan.research.map((r) => (
                        <div key={r.url} className="text-[12.5px]">
                          <a href={r.url} target="_blank" rel="noreferrer" className="font-medium text-[#1C1917] hover:underline">
                            {r.title}
                          </a>{' '}
                          <span className="text-[#A8A29E]">· {r.date}</span>
                          <div className="text-[#78716C]">{r.angle}</div>
                        </div>
                      ))}
                    </div>
                  </Field>
                  <Field label="Research coverage">{plan.researchNote}</Field>
                  <Field label="Keywords & hashtags by platform">
                    <div className="space-y-1">
                      {Object.keys({ ...plan.keywords, ...plan.hashtags }).map((p) => (
                        <div key={p} className="text-[12.5px]">
                          <span className="font-semibold capitalize">{p}:</span> {(plan.keywords[p] || []).join(', ')}{' '}
                          <span className="text-[#B4232C]">{(plan.hashtags[p] || []).map((h) => (h.startsWith('#') ? h : `#${h}`)).join(' ')}</span>
                        </div>
                      ))}
                    </div>
                  </Field>
                  <Field label="Where they came from">{plan.hashtagNote}</Field>
                </div>
              )}
            </div>

            <div className="bg-white rounded-2xl border border-[#EAE6DE] overflow-hidden divide-y divide-[#F2EEE5]">
              {days.map((d) => {
                const isOpen = open === d.date;
                const isToday = d.date === todayKey();
                return (
                  <div key={d.date}>
                    <button
                      type="button"
                      onClick={() => setOpen(isOpen ? null : d.date)}
                      className={`w-full flex items-center gap-4 px-5 py-3.5 text-left cursor-pointer hover:bg-[#FBF9F5] ${isOpen ? 'bg-[#FBF9F5]' : ''}`}
                    >
                      <div className={`w-[112px] shrink-0 text-[13px] font-semibold ${isToday ? 'text-[#B4232C]' : 'text-[#1C1917]'}`}>
                        {dayLabel(d.date)}
                        {isToday && <div className="text-[10.5px] font-medium uppercase tracking-wider">Today</div>}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-[13.5px] text-[#1C1917] truncate">{d.theme}</div>
                        <div className="text-[12px] text-[#78716C] truncate">
                          {d.items.map((i) => `${i.postId ? '✓ made · ' : ''}${i.kind} · ${i.platform} · ${i.title}`).join('   |   ')}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {d.items.map((i, k) => {
                          const Icon = KIND_ICON[i.kind] || ImageIcon;
                          return <Icon key={k} className="w-4 h-4 text-[#78716C]" />;
                        })}
                        <ChevronDown className={`w-4 h-4 text-[#A8A29E] transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                      </div>
                    </button>
                    {isOpen && (
                      <div className="px-5 pb-5 pt-1 space-y-3 bg-[#FBF9F5]">
                        {d.items.map((i, k) => (
                          <ItemCard key={k} item={i} onOpenPost={onOpenPost} onGenerate={onGenerate ? () => onGenerate(generateMessage(d.date, i), composerPlatform(i)) : undefined} />
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
