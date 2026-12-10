import React, { useEffect, useState } from 'react';
import { ArrowRight, Check, Clock, Download, Globe, Lock, Minus, Play, Plus } from 'lucide-react';
import type { PlanInfo } from '../lib/appApi';
import { EXAMPLES, type Example } from './landingExamples';

// Postbly's landing page, at / (the app is at /app). Its design is the "Marginalia" landing page
// (Fraunces + DM Sans, a dark green hero with two moving rows, feature sections of card grids),
// rewritten for Postbly. What it shows is real: the posts and captions are ones Postbly's pipeline made
// from each company's public site (landingExamples.ts), the video is one it made for Redline AI, and
// the brand kit and week come from Redline's own brand panel and content plan.

const SERIF = 'Fraunces, Georgia, serif';
const INK = '#1F1B16';
const CREAM = '#F6F1E7';
const PAPER = '#FBF7EF';
const ACCENT = '#C8492C';
const TEAL = '#2F6F6A';

// ---------- the real posts: Linear, Notion, Figma, Stripe, Vercel and Redline AI ----------

// one row of posts as they appear in a feed, one card per post
type FeedItem = { kind: 'post'; post: Example } | { kind: 'video' };
const FEED: FeedItem[] = (() => {
  const byBrand = new Map<string, Example[]>();
  for (const e of EXAMPLES) byBrand.set(e.brand, [...(byBrand.get(e.brand) || []), e]);
  const lists = [...byBrand.values()];
  const out: FeedItem[] = [];
  // brands taken in turn, so no two neighbours are the same company
  while (lists.some((l) => l.length)) for (const l of lists) if (l.length) out.push({ kind: 'post', post: l.shift()! });
  return out;
})();

// ---------- small pieces ----------

const go = (url = '') => {
  const u = url.trim();
  window.location.href = u ? `/app?url=${encodeURIComponent(u)}` : '/app';
};

function Logo({ light = false }: { light?: boolean }) {
  return (
    <a href="#top" className="flex items-center gap-2.5" style={{ color: light ? PAPER : INK }}>
      <img src="/postbly-icon.svg" alt="" className="w-[34px] h-[34px]" />
      <span style={{ fontFamily: SERIF, fontSize: 26, fontWeight: 700, letterSpacing: '-0.01em' }}>Postbly</span>
    </a>
  );
}

function Kicker({ children, color = TEAL }: { children: React.ReactNode; color?: string }) {
  return <div style={{ fontSize: 14, fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color }}>{children}</div>;
}

function H2({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <h2 className={`m-0 text-[40px] sm:text-[52px] ${className}`} style={{ fontFamily: SERIF, lineHeight: 1.02, fontWeight: 700, letterSpacing: '-0.02em' }}>
      {children}
    </h2>
  );
}

function H3({ children, size = 26 }: { children: React.ReactNode; size?: number }) {
  return <h3 style={{ margin: 0, fontFamily: SERIF, fontSize: size, fontWeight: 600, lineHeight: 1.15 }}>{children}</h3>;
}

function Pill({ href = '/app', children }: { href?: string; children: React.ReactNode }) {
  return (
    <a href={href} className="self-start h-[52px] px-6 rounded-full flex items-center gap-2 font-bold text-[15px]" style={{ background: INK, color: CREAM }}>
      {children}
    </a>
  );
}

// A feature: its words on one side, a 2×2 grid of cards (one tall) on the other.
function Feature(props: { id?: string; bg: string; reverse?: boolean; kicker: string; kickerColor?: string; title: string; text: string; tall?: React.ReactNode; a?: React.ReactNode; b?: React.ReactNode; panel?: React.ReactNode }) {
  return (
    <section id={props.id} style={{ background: props.bg }}>
      <div className={`max-w-[1440px] mx-auto px-5 sm:px-10 lg:px-20 py-20 lg:py-[120px] flex flex-col ${props.reverse ? 'lg:flex-row-reverse' : 'lg:flex-row'} gap-12 lg:gap-20 lg:items-center`}>
        <div className="lg:w-[380px] shrink-0 flex flex-col gap-5">
          <Kicker color={props.kickerColor}>{props.kicker}</Kicker>
          <H2>{props.title}</H2>
          <p className="m-0 text-[18px] leading-[1.55]" style={{ color: '#4A4238' }}>
            {props.text}
          </p>
          <Pill>Start with your website</Pill>
        </div>
        {props.panel ? (
          <div className="flex-1 min-w-0">{props.panel}</div>
        ) : (
          <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 sm:grid-rows-2 gap-5 sm:h-[540px]">
            <div className="sm:row-span-2 min-h-0">{props.tall}</div>
            <div className="min-h-0">{props.a}</div>
            <div className="min-h-0">{props.b}</div>
          </div>
        )}
      </div>
    </section>
  );
}

function Card({ bg, color = INK, className = '', children }: { bg: string; color?: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={`h-full rounded-[28px] p-7 flex flex-col gap-5 box-border ${className}`} style={{ background: bg, color }}>
      {children}
    </div>
  );
}

// ---------- a step of "how it works": its number, what it is, and an example from a real brand ----------

function Step({ n, color, dark = false, title, text, children }: { n: string; color: string; dark?: boolean; title: string; text: string; children: React.ReactNode }) {
  return (
    <div className="rounded-[28px] p-6 flex flex-col gap-5" style={{ background: color, color: dark ? INK : '#FFFFFF' }}>
      <div className="flex items-center gap-3">
        <span className="w-11 h-11 rounded-full flex items-center justify-center shrink-0" style={{ background: dark ? INK : '#FFFFFF', color: dark ? '#E8B64A' : color, fontFamily: SERIF, fontSize: 22, fontWeight: 700 }}>
          {n}
        </span>
        <span style={{ fontFamily: SERIF, fontSize: 26, fontWeight: 600, lineHeight: 1.1 }}>{title}</span>
      </div>
      <div className="flex-1 rounded-[20px] bg-white p-4 flex flex-col gap-3.5" style={{ color: INK, boxShadow: '0 10px 30px rgba(31,27,22,0.12)' }}>
        {children}
      </div>
      <p className="m-0 text-[15px] leading-[1.55]" style={{ opacity: dark ? 0.85 : 0.92 }}>
        {text}
      </p>
    </div>
  );
}

// ---------- the calendar, as the app's Calendar tab lays it out ----------

// An example month: the posts on this page (every slide, brands taken in turn) laid out across the
// weekdays of September, two on Tuesdays and Thursdays, as a month of planned posts would look.
type CalItem = { post: Example; img: string };
const MONTH: Record<number, CalItem[]> = (() => {
  const lists = EXAMPLES.map((e) => e.images.map((img) => ({ post: e, img })));
  const pool: CalItem[] = [];
  while (lists.some((l) => l.length)) for (const l of lists) if (l.length) pool.push(l.shift()!);
  const out: Record<number, CalItem[]> = {};
  let k = 0;
  for (let day = 1; day <= 30; day++) {
    const wd = new Date(2026, 8, day).getDay(); // 0 Sun … 6 Sat
    const count = wd === 0 || wd === 6 ? (day % 3 === 0 ? 1 : 0) : wd === 2 || wd === 4 ? 2 : 1;
    out[day] = Array.from({ length: count }, () => pool[k++ % pool.length]);
  }
  return out;
})();

function MonthCalendar() {
  const first = new Date(2026, 8, 1);
  const offset = (first.getDay() + 6) % 7;
  const cells = Array.from({ length: 35 }, (_, i) => new Date(2026, 8, 1 - offset + i));
  return (
    <div className="bg-white rounded-[24px] overflow-hidden" style={{ border: '1px solid #D5E3DD', boxShadow: '0 20px 50px rgba(31,27,22,0.10)' }}>
      <div className="flex items-center justify-between px-5 py-4" style={{ borderBottom: '1px solid #EAE6DE' }}>
        <div className="flex flex-col leading-tight">
          <span style={{ fontFamily: SERIF, fontSize: 22, fontWeight: 600 }}>September 2026</span>
          <span className="text-[12px]" style={{ color: '#78716C' }}>
            An example month, filled with the posts on this page
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          {['M15 18l-6-6 6-6', 'M9 18l6-6-6-6'].map((d) => (
            <span key={d} className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ border: '1px solid #E7E2D8' }}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d={d} />
              </svg>
            </span>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-7" style={{ borderBottom: '1px solid #EAE6DE' }}>
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
          <div key={d} className="px-2 py-2 text-[11px] font-semibold uppercase tracking-wider" style={{ color: '#A8A29E' }}>
            {d}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {cells.map((d, i) => {
          const inMonth = d.getMonth() === 8;
          const list = inMonth ? MONTH[d.getDate()] || [] : [];
          const today = inMonth && d.getDate() === 27;
          return (
            <div key={i} className="min-h-[96px] p-1.5" style={{ borderRight: '1px solid #F2EEE5', borderBottom: '1px solid #F2EEE5', background: inMonth ? '#FFFFFF' : '#FBF9F5' }}>
              <div
                className="text-[11.5px] w-6 h-6 flex items-center justify-center rounded-full"
                style={today ? { background: INK, color: '#FFFFFF', fontWeight: 600 } : { color: inMonth ? INK : '#C9C3B8' }}
              >
                {d.getDate()}
              </div>
              <div className="flex flex-col gap-1 mt-1">
                {list.slice(0, 2).map(({ post, img }, j) => (
                  <div key={j} className="flex items-center gap-1.5 p-1 rounded-lg min-w-0" style={{ background: '#FAF8F3', border: '1px solid #EFECE3' }} title={post.headline}>
                    <img src={img} alt="" className="w-7 h-7 rounded object-cover shrink-0" />
                    <div className="min-w-0 leading-tight">
                      <div className="text-[10.5px] font-medium truncate">{post.brand}</div>
                      <div className="text-[10px] truncate" style={{ color: '#78716C' }}>
                        {post.format === 'carousel' ? 'carousel' : 'image'}
                      </div>
                    </div>
                  </div>
                ))}
                {list.length > 2 && (
                  <div className="text-[10.5px] pl-1" style={{ color: '#78716C' }}>
                    +{list.length - 2} more
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ---------- a finished post, ready to go out (Vercel's carousel, as the pipeline made it) ----------

function ReadyToPost() {
  const post = EXAMPLES.find((e) => e.brand === 'Vercel' && e.format === 'carousel')!;
  return (
    <div className="bg-white rounded-[28px] p-6 sm:p-7 flex flex-col gap-6" style={{ boxShadow: '0 20px 50px rgba(31,27,22,0.10)' }}>
      <div className="flex items-center gap-3">
        <img src={post.logo} alt="" className="w-11 h-11 rounded-full object-contain bg-white p-1.5" style={{ border: '1px solid #EEE' }} />
        <div className="flex flex-col leading-tight flex-1 min-w-0">
          <span className="font-bold text-[16px]">{post.brand}</span>
          <span className="text-[13px]" style={{ color: '#6B6258' }}>
            LinkedIn carousel · {post.images.length} slides · 4:5
          </span>
        </div>
        <LinkedInMark />
      </div>

      {/* every slide, each downloadable */}
      <div className="grid grid-cols-3 gap-3">
        {post.images.map((img, i) => (
          <div key={img} className="relative">
            <img src={img} alt={`${post.brand} slide ${i + 1}`} className="w-full aspect-[4/5] object-cover rounded-xl block" style={{ border: '1px solid #EEE' }} />
            <span className="absolute bottom-2 right-2 w-8 h-8 rounded-full flex items-center justify-center text-white" style={{ background: 'rgba(31,27,22,0.8)' }}>
              <Download className="w-4 h-4" />
            </span>
            <span className="absolute bottom-2.5 left-2 text-[11px] font-bold px-2 py-0.5 rounded-full text-white" style={{ background: 'rgba(31,27,22,0.7)' }}>
              {i + 1}/{post.images.length}
            </span>
          </div>
        ))}
      </div>

      {/* the caption, ready to paste */}
      <div className="rounded-2xl p-4 flex flex-col gap-3" style={{ background: CREAM }}>
        <div className="flex items-center justify-between">
          <span className="text-[12px] font-bold uppercase tracking-[0.12em]" style={{ color: TEAL }}>
            Caption
          </span>
          <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12.5px] font-bold text-white" style={{ background: INK }}>
            <Check className="w-3.5 h-3.5" /> Copy caption
          </span>
        </div>
        <p className="m-0 text-[14.5px] leading-[1.55]" style={{ color: '#3A342C' }}>
          {post.caption}
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1" style={{ borderTop: '1px solid #EFE7DA' }}>
        <div className="flex flex-wrap gap-2 pt-3">
          {['LinkedIn 4:5', 'Instagram 4:5', 'X 16:9', 'Facebook 1:1'].map((t) => (
            <span key={t} className="px-3 py-1 rounded-full text-[12px]" style={{ background: '#F7F4EE', color: '#4A4238' }}>
              {t}
            </span>
          ))}
        </div>
        <span className="flex items-center gap-1.5 pt-3 text-[12.5px] font-bold" style={{ color: '#8A6410' }}>
          <Lock className="w-3.5 h-3.5" /> Scheduled posting: coming next
        </span>
      </div>
    </div>
  );
}

// ---------- the feed row ----------

function LinkedInMark() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
      <rect width="24" height="24" rx="4" fill="#0A66C2" />
      <path d="M6.9 9.6h2.5V18H6.9zM8.15 5.5a1.45 1.45 0 1 1 0 2.9 1.45 1.45 0 0 1 0-2.9zM11 9.6h2.4v1.15h.04c.33-.63 1.15-1.3 2.37-1.3 2.54 0 3 1.67 3 3.84V18h-2.5v-4.1c0-.98-.02-2.24-1.36-2.24-1.37 0-1.58 1.07-1.58 2.17V18H11z" fill="#fff" />
    </svg>
  );
}

// A post's images: one, or a carousel that turns its slides by itself, as a viewer would swipe through them.
function Slides({ post }: { post: Example }) {
  const [k, setK] = useState(0);
  const n = post.images.length;
  useEffect(() => {
    if (n < 2) return;
    const t = setInterval(() => setK((x) => (x + 1) % n), 2600);
    return () => clearInterval(t);
  }, [n]);
  return (
    <div className="relative w-full aspect-[4/5] overflow-hidden">
      <div className="absolute inset-0 flex transition-transform duration-500 ease-out" style={{ transform: `translateX(-${k * 100}%)` }}>
        {post.images.map((img, i) => (
          <img key={img} src={img} alt={`${post.brand}: ${post.headline}${n > 1 ? ` (slide ${i + 1} of ${n})` : ''}`} className="w-full h-full shrink-0 object-cover block" />
        ))}
      </div>
      {n > 1 && (
        <>
          <span className="absolute top-2.5 right-2.5 text-[12px] font-bold px-2 py-0.5 rounded-full text-white" style={{ background: 'rgba(0,0,0,0.55)' }}>
            {k + 1}/{n}
          </span>
          <div className="absolute bottom-2.5 left-0 right-0 flex justify-center gap-1.5">
            {post.images.map((_, i) => (
              <span key={i} className="w-1.5 h-1.5 rounded-full" style={{ background: i === k ? '#0A66C2' : 'rgba(0,0,0,0.25)' }} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

// a post as it looks in a LinkedIn feed: frosted card, the brand, the start of the caption, the image, the actions
function FeedCard({ item }: { item: FeedItem }) {
  const glass: React.CSSProperties = {
    background: 'rgba(251,247,239,0.78)',
    backdropFilter: 'blur(14px)',
    WebkitBackdropFilter: 'blur(14px)',
    border: '1.5px solid rgba(255,255,255,0.55)',
    boxShadow: '0 24px 50px rgba(0,0,0,0.32)',
    color: INK,
  };
  const video = item.kind === 'video';
  const name = video ? 'Redline AI' : item.post.brand;
  const caption = video ? 'Your agent is the new attack surface.' : item.post.caption;
  return (
    <div className={`${video ? 'w-[620px]' : 'w-[360px]'} shrink-0 rounded-[22px] overflow-hidden flex flex-col`} style={glass}>
      <div className="flex items-center gap-2.5 px-4 pt-3.5 pb-1.5">
        <LinkedInMark />
        <span className="font-bold text-[17px] flex-1 truncate">{name}</span>
      </div>
      <p className="m-0 mx-4 mb-3 text-[14.5px] leading-[1.45] overflow-hidden" style={{ color: '#3A342C', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>
        {caption}
      </p>
      {video ? (
        <video src="/landing/redline-video.mp4" poster="/landing/redline-video-poster.jpg" autoPlay muted loop playsInline className="w-full aspect-video object-cover bg-white" />
      ) : (
        <Slides post={item.post} />
      )}
      <div className="flex justify-around px-4 py-3 text-[14px]" style={{ color: '#6B6258' }}>
        {[
          ['M7 10v12M15 5.9 14 10h5.8a2 2 0 0 1 1.9 2.6l-2.3 7A2 2 0 0 1 17.5 21H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h2.8a2 2 0 0 0 1.8-1.1L12 2a3.1 3.1 0 0 1 3 3.9Z', 'Like'],
          ['M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z', 'Comment'],
          ['m22 2-7 20-4-9-9-4ZM22 2 11 13', 'Share'],
        ].map(([d, label]) => (
          <span key={label} className="flex items-center gap-1.5">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d={d} />
            </svg>
            {label}
          </span>
        ))}
      </div>
    </div>
  );
}

// ---------- questions ----------

// the prices, credits and timings are those of server/account.ts, server/credits.ts and server/chatAgent.ts
const FAQS: { q: string; a: string }[] = [
  {
    q: 'How does Postbly learn my brand?',
    a: 'Add your website. Postbly reads it and builds your brand from it: colours, fonts, logo, products and voice. You can correct anything you like.',
  },
  {
    q: 'How do weekly content plans work?',
    a: 'Ask for a plan. Postbly researches your field’s last seven days, picks one storyline, and gives every day its own post, hook and format. Every post lands on your calendar, and you press Generate on each one.',
  },
  {
    q: 'What kinds of posts can it make?',
    a: 'Stories, diagrams, product screenshots, carousels of 3 to 6 slides, and videos. A video is made in the background and arrives in your chat in about 5 to 10 minutes once it starts.',
  },
  {
    q: 'Which platforms does it support?',
    a: 'LinkedIn, Instagram, X and Facebook. Scheduling posts to go out on their own is coming next.',
  },
  {
    q: 'How do I get a post out?',
    a: 'Download the post, or each slide of a carousel, and copy its caption, which comes with hashtags. Then post it on your platform.',
  },
  {
    q: 'What do the plans cost, and how do credits work?',
    a: 'Pro is $50 a month with 80 credits and 1 brand. Max is $100 a month with 160 credits and 2 brands. Each image or carousel slide costs 1 credit on each platform, and a video costs 2 credits. Unused credits do not carry over to the next month.',
  },
];

// an accordion: at most one answer is open
function Faq() {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <section id="faq" style={{ background: CREAM }}>
      <div className="max-w-[1440px] mx-auto px-5 sm:px-10 lg:px-20 py-20 lg:py-[120px] flex flex-col gap-12">
        <div className="flex flex-col gap-4 max-w-[640px]">
          <Kicker>FAQ</Kicker>
          <H2>Questions about Postbly</H2>
        </div>
        <div className="flex flex-col gap-3 max-w-[920px]">
          {FAQS.map(({ q, a }, i) => (
            <div key={q} className="rounded-[28px] bg-white">
              <H3 size={22}>
                <button
                  type="button"
                  id={`faq-q-${i}`}
                  aria-expanded={open === i}
                  aria-controls={`faq-a-${i}`}
                  onClick={() => setOpen(open === i ? null : i)}
                  className="w-full min-h-[44px] px-6 py-5 rounded-[28px] flex items-center justify-between gap-4 text-left cursor-pointer focus-visible:outline-[3px] focus-visible:-outline-offset-[3px] focus-visible:outline-[#2F6F6A]"
                >
                  <span className="min-w-0">{q}</span>
                  {open === i ? (
                    <Minus className="w-5 h-5 shrink-0" style={{ color: TEAL }} aria-hidden="true" />
                  ) : (
                    <Plus className="w-5 h-5 shrink-0" style={{ color: TEAL }} aria-hidden="true" />
                  )}
                </button>
              </H3>
              <p id={`faq-a-${i}`} hidden={open !== i} className="m-0 px-6 pb-6 text-[18px] leading-[1.55]" style={{ color: '#4A4238' }}>
                {a}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

// ---------- pricing ----------

function Pricing() {
  const [data, setData] = useState<{ plans: PlanInfo[]; prices: { image: number; video: number } } | null>(null);
  useEffect(() => {
    fetch('/api/app/plans')
      .then((r) => r.json())
      .then(setData)
      .catch(() => {});
  }, []);
  return (
    <section id="pricing" style={{ background: '#FFFFFF' }}>
      <div className="max-w-[1440px] mx-auto px-5 sm:px-10 lg:px-20 py-20 lg:py-[120px] flex flex-col gap-12">
        <div className="flex flex-col gap-4 max-w-[640px]">
          <Kicker color={ACCENT}>Pricing</Kicker>
          <H2>Simple plans, counted in credits</H2>
          <p className="m-0 text-[18px] leading-[1.55]" style={{ color: '#4A4238' }}>
            {data ? `An image is ${data.prices.image} credit and a video is ${data.prices.video}. A carousel takes one credit a slide.` : ' '}
          </p>
        </div>
        <div className="grid md:grid-cols-2 gap-6 max-w-[920px]">
          {(data?.plans || []).map((p) => {
            const dark = p.id === 'max';
            return (
              <div key={p.id} className="rounded-[28px] p-8 flex flex-col gap-6" style={dark ? { background: INK, color: CREAM } : { background: CREAM, color: INK }}>
                <div className="flex items-center justify-between">
                  <H3 size={28}>{p.name}</H3>
                  {dark && (
                    <span className="px-3 py-1.5 rounded-full text-[13px] font-bold" style={{ background: '#E8B64A', color: INK }}>
                      Two brands
                    </span>
                  )}
                </div>
                <div className="flex items-baseline gap-1.5">
                  <span style={{ fontFamily: SERIF, fontSize: 60, fontWeight: 700, lineHeight: 1 }}>${p.price}</span>
                  <span style={{ opacity: 0.7 }}>/month</span>
                </div>
                <ul className="m-0 p-0 list-none flex flex-col gap-3 text-[16px] flex-1">
                  {[`${p.credits} credits every month`, `Up to ${p.credits / data!.prices.image} images or ${p.credits / data!.prices.video} videos`, `${p.brands} brand${p.brands === 1 ? '' : 's'}`, 'Weekly content plans', 'LinkedIn, Instagram, X and Facebook'].map((t) => (
                    <li key={t} className="flex gap-2.5 items-start">
                      <Check className="w-5 h-5 shrink-0" style={{ color: dark ? '#E8B64A' : TEAL }} /> {t}
                    </li>
                  ))}
                </ul>
                <a href="/app" className="h-[52px] rounded-full flex items-center justify-center font-bold text-[15px]" style={dark ? { background: CREAM, color: INK } : { background: INK, color: CREAM }}>
                  Start with {p.name}
                </a>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

// ---------- the page ----------

export function Landing() {
  const [url, setUrl] = useState('');
  useEffect(() => {
    document.title = 'Postbly: a week of posts, made from your website';
  }, []);

  return (
    <div id="top" className="min-h-screen overflow-x-hidden" style={{ background: CREAM, color: INK, fontFamily: "'DM Sans', system-ui, sans-serif" }}>
      {/* DARK HERO + CAROUSEL */}
      <div className="relative overflow-hidden" style={{ background: '#1C3D31', color: PAPER }}>
        <svg className="absolute left-1/2 -translate-x-1/2 top-0" width="1440" height="1626" viewBox="0 0 1440 1626" aria-hidden="true">
          <path d="M-120 760 C60 420 380 230 720 -40 C640 380 330 640 -120 760 Z" fill="#214A3B" />
          <path d="M860 -60 C1030 170 1260 190 1520 60 L1520 700 C1280 600 1000 380 860 -60 Z" fill="#214A3B" />
          <circle cx="1085" cy="470" r="290" fill="#25503F" />
          <path d="M-80 1626 C200 1300 600 1250 900 1400 C1100 1500 1300 1480 1520 1360 L1520 1626 Z" fill="#193729" />
        </svg>

        {/* NAV */}
        <header className="relative z-[3] max-w-[1440px] mx-auto h-[88px] px-5 sm:px-10 lg:px-20 flex items-center justify-between">
          <Logo light />
          <nav className="hidden md:flex gap-10 text-[16px] font-medium">
            {[
              ['How it works', '#how'],
              ['Your week', '#week'],
              ['Video', '#video'],
              ['Pricing', '#pricing'],
            ].map(([label, href]) => (
              <a key={href} href={href} style={{ color: PAPER }} className="hover:opacity-80">
                {label}
              </a>
            ))}
          </nav>
          <a href="/app" className="h-12 px-6 rounded-full flex items-center font-bold text-[15px]" style={{ background: PAPER, color: '#1C3D31' }}>
            Open Postbly
          </a>
        </header>

        {/* HERO */}
        <section className="relative z-[2] max-w-[1440px] mx-auto px-5 sm:px-10 lg:px-20 pt-10 pb-16 lg:h-[700px] lg:py-0 flex items-center">
          <div className="w-full lg:w-[640px] flex flex-col gap-[30px] relative z-[2]">
            <div className="self-start px-4 py-2 rounded-full text-[14px] font-medium flex gap-2 items-center" style={{ background: 'rgba(251,247,239,0.1)', border: '1px solid rgba(251,247,239,0.25)' }}>
              <span className="w-2 h-2 rounded-full" style={{ background: '#E8B64A' }} />
              For LinkedIn, Instagram, X and Facebook
            </div>
            <h1 className="m-0 text-[52px] sm:text-[72px] lg:text-[84px]" style={{ fontFamily: SERIF, lineHeight: 0.98, fontWeight: 700, letterSpacing: '-0.03em' }}>
              Posts, carousels and videos from your website
            </h1>
            <p className="m-0 text-[19px] sm:text-[21px] leading-[1.5] max-w-[540px]" style={{ color: '#CFE0D8' }}>
              Postbly reads your site, builds your brand, plans the week around what’s happening in your field, and makes the posts, carousels and videos.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                go(url);
              }}
              className="flex flex-col sm:flex-row gap-3 max-w-[580px]"
            >
              <label className="flex-1 h-[58px] rounded-full flex items-center gap-2.5 px-5" style={{ background: 'rgba(251,247,239,0.12)', border: '2px solid rgba(251,247,239,0.35)' }}>
                <Globe className="w-[18px] h-[18px] shrink-0" style={{ color: '#CFE0D8' }} />
                <input
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="yourcompany.com"
                  aria-label="Your website"
                  className="flex-1 min-w-0 bg-transparent text-[16px] focus:outline-none placeholder:text-[#9FBFB2]"
                  style={{ color: PAPER }}
                />
              </label>
              <button type="submit" className="h-[58px] px-[30px] rounded-full flex items-center justify-center gap-2.5 font-bold text-[16px] text-white cursor-pointer" style={{ background: ACCENT }}>
                Create my first post <ArrowRight className="w-[18px] h-[18px]" />
              </button>
            </form>
          </div>

          {/* three real posts, fanned */}
          <div className="hidden lg:block absolute right-[70px] bottom-10 w-[600px] h-[560px] z-[1]" aria-hidden="true">
            <img src="/landing/brands/notion-story-1.jpg" alt="" className="absolute left-0 top-[70px] w-[300px] rounded-[14px]" style={{ transform: 'rotate(-8deg)', boxShadow: '0 30px 60px rgba(0,0,0,0.35)' }} />
            <img src="/landing/brands/vercel-story-1.jpg" alt="" className="absolute right-0 top-[70px] w-[300px] rounded-[14px]" style={{ transform: 'rotate(8deg)', boxShadow: '0 30px 60px rgba(0,0,0,0.35)' }} />
            <img src="/landing/brands/stripe-story-1.jpg" alt="" className="absolute left-1/2 -translate-x-1/2 top-0 w-[330px] rounded-[14px]" style={{ boxShadow: '0 36px 70px rgba(0,0,0,0.4)' }} />
          </div>
        </section>

        {/* FEED: real posts, as they look on LinkedIn, and a video */}
        <section aria-label="Posts Postbly made" className="relative z-[2] pt-2.5 pb-[110px] flex flex-col gap-7 overflow-hidden">
          <div className="mg-track flex gap-7 w-max items-end" style={{ animation: 'mg-left 110s linear infinite' }}>
            {[...FEED, ...FEED].map((item, i) => (
              <FeedCard key={i} item={item} />
            ))}
          </div>
          <p className="m-0 px-5 text-center text-[13px]" style={{ color: '#9FBFB2' }}>
            Example posts Postbly made from each company’s public website. These companies are not Postbly customers.
          </p>
        </section>
      </div>

      {/* HOW IT WORKS: three steps */}
      <section id="how" style={{ background: CREAM }}>
        <div className="max-w-[1440px] mx-auto px-5 sm:px-10 lg:px-20 py-20 lg:py-[120px] flex flex-col gap-12">
          <div className="flex flex-col sm:flex-row justify-between sm:items-end gap-4">
            <H2>Three steps to a full week</H2>
            <a href="/app" className="font-bold text-[16px] flex gap-2 items-center">
              Start now <ArrowRight className="w-[18px] h-[18px]" />
            </a>
          </div>
          <div className="grid lg:grid-cols-3 gap-6">
            <Step n="1" color={TEAL} title="Create your brand" text="Add your website. Postbly reads every page and builds your brand from it: colours, fonts, logo, products and voice. Correct anything you like.">
              {/* the brand Postbly learned from stripe.com */}
              <div className="flex items-center gap-3">
                <img src="/landing/brands/stripe-logo.png" alt="" className="w-10 h-10 rounded-lg object-contain bg-white p-1" style={{ border: '1px solid #EEE' }} />
                <div className="flex flex-col leading-tight min-w-0">
                  <span className="font-bold text-[15px]">Stripe</span>
                  <span className="text-[12px] truncate" style={{ color: '#6B6258' }}>
                    Financial infrastructure to grow your revenue.
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-4 gap-2">
                {[
                  ['Primary', '#635BFF'],
                  ['Secondary', '#0A2540'],
                  ['Accent', '#533AFD'],
                  ['Text', '#425466'],
                ].map(([name, hex]) => (
                  <div key={name} className="flex flex-col gap-1">
                    <span className="h-10 rounded-lg" style={{ background: hex }} />
                    <span className="text-[10.5px] font-semibold">{name}</span>
                    <span className="text-[10px] font-mono" style={{ color: '#6B6258' }}>
                      {hex}
                    </span>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {['Payments', 'Checkout', 'Billing', 'Connect'].map((t) => (
                  <span key={t} className="px-2.5 py-1 rounded-full text-[11.5px] font-medium" style={{ background: '#F1EEFF', color: '#3B34B8' }}>
                    {t}
                  </span>
                ))}
              </div>
              <div className="text-[12px] leading-snug" style={{ color: '#6B6258' }}>
                <span className="font-bold" style={{ color: INK }}>
                  Voice:
                </span>{' '}
                technical precision, authority and clarity.
              </div>
            </Step>

            <Step n="2" color="#E8B64A" dark title="Generate your week" text="Ask for a plan. You get one storyline built on this week’s news in your field and a post for every day, each in a different format. Press Generate on each.">
              {/* Redline AI's week, as its plan has it */}
              <div className="flex items-center justify-between">
                <span className="font-bold text-[14px]">Redline AI · this week</span>
                <span className="text-[11px] px-2 py-0.5 rounded-full" style={{ background: '#FBF1D9', color: '#8A6410' }}>
                  5 posts
                </span>
              </div>
              <div className="flex flex-col gap-2">
                {[
                  ['Mon', 'Test the harness, not just the model', 'Image', true],
                  ['Tue', 'Agent claims vs machine evidence', 'Image', false],
                  ['Wed', 'Four points to place runtime policy', 'Image', false],
                  ['Thu', 'Why the evidence layer matters', 'Carousel', false],
                  ['Fri', 'A repeatable test for an assembled agent', 'Carousel', false],
                ].map(([d, t, k, first]) => (
                  <div key={d as string} className="flex items-center gap-2.5 rounded-xl px-3 py-2" style={{ background: first ? '#FBF1D9' : '#F7F4EE' }}>
                    <span className="w-8 text-[12px] font-bold" style={{ color: '#8A6410' }}>
                      {d}
                    </span>
                    <span className="flex-1 min-w-0 truncate text-[12.5px]">{t}</span>
                    <span className="text-[10.5px] shrink-0" style={{ color: '#6B6258' }}>
                      {k}
                    </span>
                    {first && (
                      <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-full shrink-0 text-white" style={{ background: INK }}>
                        Generate
                      </span>
                    )}
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {['#MCP', '#AISecurity', '#AgenticAI'].map((t) => (
                  <span key={t} className="text-[11.5px] font-bold" style={{ color: '#0A66C2' }}>
                    {t}
                  </span>
                ))}
              </div>
            </Step>

            <Step n="3" color={ACCENT} title="Post" text="Download each post and copy its caption, sized for LinkedIn, Instagram, X or Facebook. Scheduling straight to each platform is coming next.">
              {/* a finished Stripe post, ready to go */}
              <div className="flex gap-3">
                <img src="/landing/brands/stripe-story-1.jpg" alt="A finished Stripe post" className="w-[104px] rounded-lg object-cover shrink-0" style={{ aspectRatio: '4 / 5', border: '1px solid #EEE' }} />
                <div className="flex flex-col gap-2 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <LinkedInMark />
                    <span className="font-bold text-[13px]">Stripe</span>
                  </div>
                  <p className="m-0 text-[12px] leading-[1.45] overflow-hidden" style={{ color: '#3A342C', display: '-webkit-box', WebkitLineClamp: 5, WebkitBoxOrient: 'vertical' }}>
                    Most payment drop-off does not happen because a buyer walked away. It happens silently at the bank level, when card networks decline legitimate charges.
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <span className="h-9 rounded-full flex items-center justify-center gap-1.5 text-[12.5px] font-bold text-white" style={{ background: INK }}>
                  <Download className="w-3.5 h-3.5" /> Download
                </span>
                <span className="h-9 rounded-full flex items-center justify-center gap-1.5 text-[12.5px] font-bold" style={{ border: `1.5px solid ${INK}` }}>
                  <Check className="w-3.5 h-3.5" /> Copy caption
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {['LinkedIn 4:5', 'Instagram 4:5', 'X 16:9', 'Facebook 1:1'].map((t) => (
                  <span key={t} className="px-2.5 py-1 rounded-full text-[11px]" style={{ background: '#F7F4EE', color: '#4A4238' }}>
                    {t}
                  </span>
                ))}
              </div>
            </Step>
          </div>
        </div>
      </section>

      {/* FEATURE 1: YOUR BRAND */}
      <Feature
        id="brand"
        bg="#FFFFFF"
        kicker="Your brand"
        title="A brand kit, read from your site"
        text="Postbly learns your colours, fonts, logo and voice from your website, and every post and video is drawn with them. Change any of it and the next post follows."
        tall={
          <Card bg="#F2C9B8">
            <H3 size={28}>Your brand kit</H3>
            <div className="flex-1 rounded-[20px] bg-white p-5 flex flex-col gap-4" style={{ boxShadow: '0 10px 30px rgba(31,27,22,0.10)' }}>
              <div className="flex items-center gap-3">
                <img src="/landing/redline-logo.png" alt="" className="w-10 h-10 object-contain" />
                <div className="flex flex-col">
                  <span className="font-bold text-[17px]">Redline AI</span>
                  <span className="text-[13px]" style={{ color: '#6B6258' }}>
                    tryredlineai.co
                  </span>
                </div>
              </div>
              <div className="flex flex-col gap-2.5">
                {[
                  ['Primary', '#E11D48'],
                  ['Secondary', '#16161A'],
                  ['Accent', '#EF4E68'],
                  ['Text', '#2B2B30'],
                ].map(([name, hex]) => (
                  <div key={name} className="flex items-center gap-3">
                    <span className="w-8 h-8 rounded-lg" style={{ background: hex }} />
                    <span className="font-semibold text-[14px] flex-1">{name}</span>
                    <span className="text-[13px] font-mono" style={{ color: '#6B6258' }}>
                      {hex}
                    </span>
                  </div>
                ))}
              </div>
              <div className="mt-auto pt-3 flex items-baseline gap-3" style={{ borderTop: '1px solid #EFE7DA' }}>
                <span className="text-[34px] font-bold leading-none">Aa</span>
                <span className="text-[13px]" style={{ color: '#6B6258' }}>
                  Google Sans Flex · headings and body
                </span>
              </div>
            </div>
          </Card>
        }
        a={
          <Card bg={CREAM} className="justify-between">
            <H3>Facts from your pages</H3>
            <p className="m-0 text-[15px] leading-[1.5]" style={{ color: '#4A4238' }}>
              Every post is checked against your site before it’s drawn. No invented customers, numbers or features.
            </p>
          </Card>
        }
        b={
          <Card bg={TEAL} color={CREAM} className="justify-between">
            <H3>Every format</H3>
            <div className="flex flex-wrap gap-2">
              {['Story', 'Diagram', 'Product screenshot', 'Carousel, 3–6 slides'].map((t) => (
                <span key={t} className="px-3 py-1.5 rounded-full text-[13px]" style={{ background: 'rgba(246,241,231,0.16)' }}>
                  {t}
                </span>
              ))}
            </div>
          </Card>
        }
      />

      {/* FEATURE 2: THE WEEK, on the calendar */}
      <Feature
        id="week"
        bg="#E4EEEA"
        reverse
        kicker="Your week"
        title="A whole week, planned around this week’s news"
        text="Ask for a plan and Postbly researches your field’s last seven days, picks one storyline, and gives every day its own post, hook and format. Every post lands on your calendar."
        panel={<MonthCalendar />}
      />

      {/* FEATURE 3: VIDEO */}
      <Feature
        id="video"
        bg="#FFFFFF"
        kicker="Video"
        kickerColor={ACCENT}
        title="SaaS videos, in your brand"
        text="Ask for a video and it’s made in the background: motion, type and your logo, in your colours. Keep working; it lands in your chat in about 5 to 10 minutes."
        panel={
          <Card bg="#B9A7E0">
            <H3 size={28}>Made for Redline AI</H3>
            <div className="rounded-[20px] bg-white overflow-hidden" style={{ boxShadow: '0 10px 30px rgba(31,27,22,0.12)' }}>
              <video src="/landing/redline-video.mp4" poster="/landing/redline-video-poster.jpg" autoPlay muted loop playsInline className="w-full aspect-video object-cover block" />
            </div>
            <span className="text-[14px]">16:9, for LinkedIn, X and your site.</span>
          </Card>
        }
      />

      {/* FEATURE 4: READY TO POST */}
      <Feature
        id="post"
        bg="#E4EEEA"
        reverse
        kicker="Ready to post"
        title="Every post, ready to go out"
        text="Each post comes with every slide sized for its platform and a caption with its hashtags. Download, copy, post. Scheduling posts to go out on their own is coming next."
        panel={<ReadyToPost />}
      />

      <Faq />

      <Pricing />

      {/* CTA */}
      <section className="relative overflow-hidden text-center" style={{ background: TEAL, color: CREAM }}>
        <svg className="absolute -left-[60px] -top-[50px]" width="220" height="220" viewBox="0 0 200 200" aria-hidden="true">
          <circle cx="100" cy="100" r="100" fill="#3C7F79" />
        </svg>
        <svg className="absolute -right-20 -bottom-[120px]" width="300" height="300" viewBox="0 0 200 200" aria-hidden="true">
          <circle cx="100" cy="100" r="100" fill="#E8B64A" />
        </svg>
        <div className="relative max-w-[1440px] mx-auto px-5 sm:px-10 lg:px-20 py-20 lg:py-[120px] flex flex-col items-center gap-8">
          <Kicker color={CREAM}>Start with your website</Kicker>
          <div className="text-[40px] sm:text-[60px] max-w-[980px]" style={{ fontFamily: SERIF, lineHeight: 1.08, fontWeight: 600 }}>
            Give Postbly your site. Get back a week of posts in your brand.
          </div>
          <div className="flex flex-col sm:flex-row gap-3">
            <a href="/app" className="h-14 px-7 rounded-full flex items-center justify-center font-bold text-[16px]" style={{ background: CREAM, color: INK }}>
              Make my week
            </a>
            <a href="#pricing" className="h-14 px-7 rounded-full flex items-center justify-center font-bold text-[16px] box-border" style={{ border: `2px solid ${CREAM}`, color: CREAM }}>
              See pricing
            </a>
          </div>
        </div>
      </section>

      {/* FOOTER */}
      <footer style={{ background: INK, color: '#D9D1C4' }}>
        <div className="max-w-[1440px] mx-auto px-5 sm:px-10 lg:px-20 pt-20 pb-12 flex flex-col gap-14">
          <div className="flex flex-col md:flex-row justify-between gap-10">
            <div className="flex flex-col gap-4 max-w-[320px]">
              <Logo light />
              <p className="m-0 text-[15px] leading-[1.55]">Posts, carousels and videos, made from your website.</p>
            </div>
            <div className="flex gap-20 text-[15px]">
              <div className="flex flex-col gap-3">
                <span className="font-bold" style={{ color: CREAM }}>
                  Product
                </span>
                {[
                  ['How it works', '#how'],
                  ['Your week', '#week'],
                  ['Video', '#video'],
                  ['Ready to post', '#post'],
                ].map(([l, h]) => (
                  <a key={h} href={h} style={{ color: '#D9D1C4' }}>
                    {l}
                  </a>
                ))}
              </div>
              <div className="flex flex-col gap-3">
                <span className="font-bold" style={{ color: CREAM }}>
                  Postbly
                </span>
                <a href="#pricing" style={{ color: '#D9D1C4' }}>
                  Pricing
                </a>
                <a href="/app" style={{ color: '#D9D1C4' }}>
                  Open Postbly
                </a>
              </div>
            </div>
          </div>
          <div className="pt-6 text-[14px]" style={{ borderTop: '1px solid #3A342C' }}>
            © {new Date().getFullYear()} Postbly
          </div>
        </div>
      </footer>
    </div>
  );
}
