import React, { useEffect, useRef, useState } from 'react';
import {
  BarChart2,
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Globe,
  Heart,
  MessageCircle,
  MoreHorizontal,
  Repeat2,
  Send,
  Share,
  ThumbsUp,
} from 'lucide-react';
import { BrandSummary, PLATFORMS, Platform, PostCard } from '../lib/appApi';

interface PostFeedProps {
  posts: PostCard[];
  brand: BrandSummary;
  platform: Platform;
  onSelectPlatform: (p: Platform) => void;
  focusPostId: string | null;
  onFocused?: () => void;
}

const ago = (iso: string) => {
  const s = Math.max(1, Math.round((Date.now() - Date.parse(iso)) / 1000));
  if (s < 60) return 'now';
  if (s < 3600) return `${Math.round(s / 60)}m`;
  if (s < 86400) return `${Math.round(s / 3600)}h`;
  return `${Math.round(s / 86400)}d`;
};

function Avatar({ brand, size = 40, ring = false }: { brand: BrandSummary; size?: number; ring?: boolean }) {
  const inner = brand.logoUrl ? (
    <img src={brand.logoUrl} alt="" className="w-full h-full object-contain bg-white" />
  ) : (
    <span className="text-white font-bold" style={{ fontSize: size * 0.4 }}>
      {brand.name[0]}
    </span>
  );
  return (
    <div
      className={`shrink-0 rounded-full overflow-hidden flex items-center justify-center ${ring ? 'p-[2px] bg-gradient-to-tr from-amber-400 via-rose-500 to-fuchsia-600' : ''}`}
      style={{ width: size, height: size, background: !ring && !brand.logoUrl ? brand.colors.primary : undefined }}
    >
      <div className={`w-full h-full rounded-full overflow-hidden flex items-center justify-center ${ring ? 'border-2 border-white bg-white' : ''}`}>{inner}</div>
    </div>
  );
}

// The slides of one post, one at a time, the way each app pages through them.
function Slides({ images, rounded = '', dotsBelow = false }: { images: string[]; rounded?: string; dotsBelow?: boolean }) {
  const [i, setI] = useState(0);
  const many = images.length > 1;
  return (
    <div>
      <div className={`relative bg-[#F2EFE8] overflow-hidden ${rounded}`}>
        <img src={images[i]} alt={`Slide ${i + 1}`} className="w-full h-auto block" />
        {many && (
          <>
            {i > 0 && (
              <button
                type="button"
                onClick={() => setI(i - 1)}
                className="absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/90 shadow flex items-center justify-center hover:bg-white cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            )}
            {i < images.length - 1 && (
              <button
                type="button"
                onClick={() => setI(i + 1)}
                className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/90 shadow flex items-center justify-center hover:bg-white cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            )}
            <div className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-black/60 text-white text-[11px] font-medium">
              {i + 1}/{images.length}
            </div>
          </>
        )}
      </div>
      {many && dotsBelow && (
        <div className="flex justify-center gap-1 pt-2">
          {images.map((_, k) => (
            <span key={k} className={`w-1.5 h-1.5 rounded-full ${k === i ? 'bg-[#0095F6]' : 'bg-[#C7C7C7]'}`} />
          ))}
        </div>
      )}
    </div>
  );
}

function Caption({ text, clamp, lead }: { text: string; clamp: string; lead?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="text-[14px] leading-[1.45] text-[#191919]">
      <div className={`whitespace-pre-line ${open ? '' : clamp}`}>
        {lead}
        {text}
      </div>
      {!open && text.length > 140 && (
        <button type="button" onClick={() => setOpen(true)} className="text-[#666] hover:text-[#0A66C2] text-[13px] cursor-pointer">
          …see more
        </button>
      )}
    </div>
  );
}

export function Tools({ post, images }: { post: PostCard; images: string[] }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-center gap-1.5 pt-2 text-[11px]">
      <button
        type="button"
        onClick={() => {
          navigator.clipboard.writeText(post.caption);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }}
        className="flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-[#E7E2D8] text-[#57534E] hover:text-[#1C1917] cursor-pointer"
      >
        {copied ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
        {copied ? 'Copied' : 'Copy caption'}
      </button>
      {(images.some((f) => f.endsWith('.mp4')) ? images.filter((f) => f.endsWith('.mp4')) : images).map((src, k) => (
        <a
          key={src}
          href={src}
          download
          className="flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-[#E7E2D8] text-[#57534E] hover:text-[#1C1917]"
          title={src.endsWith('.mp4') ? 'Download the video' : `Download slide ${k + 1}`}
        >
          <Download className="w-3 h-3" />
          {src.endsWith('.mp4') ? 'Video' : images.length > 1 ? k + 1 : 'Image'}
        </a>
      ))}
      {post.why && (
        <span className="ml-auto text-[#A8A29E] truncate max-w-[45%]" title={post.brief || post.why}>
          Why: {post.why}
        </span>
      )}
    </div>
  );
}

function LinkedInCard({ post, brand, images }: { post: PostCard; brand: BrandSummary; images: string[] }) {
  return (
    <div className="bg-white rounded-lg border border-[#E0DFDC] shadow-[0_0_0_1px_rgba(0,0,0,0.02)]">
      <div className="flex items-start gap-2 px-4 pt-3">
        <Avatar brand={brand} size={48} />
        <div className="flex-1 min-w-0">
          <div className="text-[14px] font-semibold text-[#191919] leading-tight">{brand.name}</div>
          <div className="text-[12px] text-[#666] leading-tight">{brand.domain}</div>
          <div className="flex items-center gap-1 text-[12px] text-[#666] leading-tight">
            {ago(post.createdAt)} · <Globe className="w-3 h-3" />
          </div>
        </div>
        <MoreHorizontal className="w-5 h-5 text-[#666]" />
      </div>
      <div className="px-4 pt-2 pb-3">
        <Caption text={post.caption} clamp="line-clamp-3" />
      </div>
      <Slides images={images} />
      <div className="flex items-center justify-around px-2 py-1 border-t border-[#E0DFDC] text-[13px] font-semibold text-[#666]">
        {[
          [ThumbsUp, 'Like'],
          [MessageCircle, 'Comment'],
          [Repeat2, 'Repost'],
          [Send, 'Send'],
        ].map(([Icon, label]) => {
          const I = Icon as React.ElementType;
          return (
            <span key={label as string} className="flex items-center gap-1.5 px-3 py-2.5">
              <I className="w-4 h-4" />
              {label as string}
            </span>
          );
        })}
      </div>
    </div>
  );
}

function InstagramCard({ post, brand, images }: { post: PostCard; brand: BrandSummary; images: string[] }) {
  const handle = brand.domain.replace(/\..*$/, '');
  return (
    <div className="bg-white rounded-lg border border-[#DBDBDB]">
      <div className="flex items-center gap-2.5 px-3 py-2.5">
        <Avatar brand={brand} size={32} ring />
        <div className="flex-1 text-[13.5px] font-semibold text-[#000]">{handle}</div>
        <MoreHorizontal className="w-5 h-5" />
      </div>
      <Slides images={images} dotsBelow />
      <div className="px-3 pt-2 pb-3">
        <div className="flex items-center gap-4 pb-2">
          <Heart className="w-6 h-6" />
          <MessageCircle className="w-6 h-6 -scale-x-100" />
          <Send className="w-6 h-6" />
          <Bookmark className="w-6 h-6 ml-auto" />
        </div>
        <Caption text={post.caption} clamp="line-clamp-2" lead={<span className="font-semibold mr-1.5">{handle}</span>} />
        <div className="pt-1 text-[10.5px] uppercase tracking-wide text-[#737373]">{ago(post.createdAt)}</div>
      </div>
    </div>
  );
}

function XCard({ post, brand, images }: { post: PostCard; brand: BrandSummary; images: string[] }) {
  const handle = brand.domain.replace(/\..*$/, '');
  return (
    <div className="bg-white rounded-2xl border border-[#EFF3F4] px-4 py-3 flex gap-3">
      <Avatar brand={brand} size={40} />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1 text-[15px] leading-tight">
          <span className="font-bold text-[#0F1419] truncate">{brand.name}</span>
          <span className="text-[#536471] truncate">
            @{handle} · {ago(post.createdAt)}
          </span>
        </div>
        <div className="pt-0.5 pb-3 text-[15px] text-[#0F1419]">
          <Caption text={post.caption} clamp="line-clamp-4" />
        </div>
        <Slides images={images} rounded="rounded-2xl border border-[#CFD9DE]" />
        <div className="flex items-center justify-between pt-3 pr-6 text-[#536471]">
          <MessageCircle className="w-[18px] h-[18px]" />
          <Repeat2 className="w-[18px] h-[18px]" />
          <Heart className="w-[18px] h-[18px]" />
          <BarChart2 className="w-[18px] h-[18px]" />
          <Share className="w-[18px] h-[18px]" />
        </div>
      </div>
    </div>
  );
}

function FacebookCard({ post, brand, images }: { post: PostCard; brand: BrandSummary; images: string[] }) {
  return (
    <div className="bg-white rounded-lg border border-[#DADDE1] shadow-[0_1px_2px_rgba(0,0,0,0.1)]">
      <div className="flex items-center gap-2 px-4 pt-3">
        <Avatar brand={brand} size={40} />
        <div className="flex-1 min-w-0">
          <div className="text-[15px] font-semibold text-[#050505] leading-tight">{brand.name}</div>
          <div className="flex items-center gap-1 text-[13px] text-[#65676B] leading-tight">
            {ago(post.createdAt)} · <Globe className="w-3 h-3" />
          </div>
        </div>
        <MoreHorizontal className="w-5 h-5 text-[#65676B]" />
      </div>
      <div className="px-4 pt-2 pb-3 text-[15px]">
        <Caption text={post.caption} clamp="line-clamp-3" />
      </div>
      <Slides images={images} />
      <div className="flex items-center justify-around mx-4 py-1 border-t border-[#CED0D4] text-[15px] font-semibold text-[#65676B]">
        <span className="flex items-center gap-2 py-2">
          <ThumbsUp className="w-5 h-5" /> Like
        </span>
        <span className="flex items-center gap-2 py-2">
          <MessageCircle className="w-5 h-5" /> Comment
        </span>
        <span className="flex items-center gap-2 py-2">
          <Share className="w-5 h-5" /> Share
        </span>
      </div>
    </div>
  );
}

// A 16:9 video, the way a video page shows one: the player, the title, the channel, the description.
function VideoCard({ post, brand, images }: { post: PostCard; brand: BrandSummary; images: string[] }) {
  const src = images.find((f) => f.endsWith('.mp4'));
  const poster = images.find((f) => !f.endsWith('.mp4'));
  return (
    <div className="bg-white rounded-xl border border-[#E5E5E5] overflow-hidden">
      {src ? (
        <div className="bg-black aspect-video">
          <video src={src} poster={poster} controls preload="metadata" className="w-full h-full" />
        </div>
      ) : (
        // a storyboard: the scene images, before the video is animated
        <div className="grid grid-cols-2 gap-1 bg-[#F2F2F2] p-1">
          {images.map((img, k) => (
            <div key={img} className="relative aspect-video bg-white">
              <img src={img} alt={`Scene ${k + 1}`} className="w-full h-full object-contain" />
              <span className="absolute left-1.5 top-1.5 rounded bg-black/60 px-1.5 py-0.5 text-[11px] font-semibold text-white">{k + 1}</span>
            </div>
          ))}
        </div>
      )}
      <div className="p-3 space-y-2">
        <div className="text-[16px] font-semibold text-[#0F0F0F] leading-snug">{post.headlines[0]}</div>
        <div className="flex items-center gap-2.5">
          <Avatar brand={brand} size={36} />
          <div className="min-w-0">
            <div className="text-[14px] font-medium text-[#0F0F0F] truncate">{brand.name}</div>
            <div className="text-[12px] text-[#606060]">{brand.domain} · {ago(post.createdAt)}</div>
          </div>
        </div>
        {post.caption && (
          <div className="rounded-lg bg-[#F2F2F2] px-3 py-2">
            <Caption text={post.caption} clamp="line-clamp-3" />
          </div>
        )}
      </div>
    </div>
  );
}

export const CARD: Record<Platform, React.FC<{ post: PostCard; brand: BrandSummary; images: string[] }>> = {
  linkedin: LinkedInCard,
  instagram: InstagramCard,
  twitter: XCard,
  facebook: FacebookCard,
  video: VideoCard,
};

export const PostFeed: React.FC<PostFeedProps> = ({ posts, brand, platform, onSelectPlatform, focusPostId, onFocused }) => {
  const refs = useRef<Record<string, HTMLDivElement | null>>({});
  const shown = posts.filter((p) => (p.images[platform] || []).length);

  useEffect(() => {
    // scroll to a post once, when it is asked for — not again on every tab change
    const el = focusPostId ? refs.current[focusPostId] : null;
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    onFocused?.();
  }, [focusPostId, platform, onFocused]);

  const Card = CARD[platform];
  return (
    <div className="w-full h-full flex flex-col overflow-hidden">
      <div className="shrink-0 flex items-center justify-center pt-3 pb-2">
        <div className="flex items-center gap-0.5 bg-[#EFECE3] p-1 rounded-xl border border-[#E4DECF]">
          {PLATFORMS.map((p) => {
            const count = posts.filter((x) => (x.images[p.id] || []).length).length;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => onSelectPlatform(p.id)}
                className={`px-3 py-1 rounded-lg text-[12px] font-medium transition-all cursor-pointer ${
                  platform === p.id ? 'bg-white text-[#1C1917] shadow-xs' : 'text-[#78716C] hover:text-[#1C1917]'
                }`}
              >
                {p.label}
                {count > 0 && <span className="ml-1.5 text-[10.5px] text-[#A8A29E]">{count}</span>}
              </button>
            );
          })}
        </div>
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto px-4 pb-8">
        <div className="max-w-[540px] mx-auto space-y-6 pt-2">
          {shown.length === 0 && (
            <div className="text-center pt-24 space-y-1.5">
              <p className="font-editorial text-[20px] text-[#1C1917]">No {PLATFORMS.find((p) => p.id === platform)?.label} posts yet.</p>
              <p className="text-[13px] text-[#78716C]">Ask for one in the chat, and it appears here the way it will look in the feed.</p>
            </div>
          )}
          {shown.map((post) => {
            const images = post.images[platform] || [];
            return (
              <div
                key={post.id}
                ref={(el) => {
                  refs.current[post.id] = el;
                }}
                className={`scroll-mt-4 rounded-xl transition-shadow ${focusPostId === post.id ? 'ring-2 ring-[#E5A830] ring-offset-4 ring-offset-[#FAF8F3]' : ''}`}
              >
                <Card post={post} brand={brand} images={images} />
                <Tools post={post} images={images} />
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
