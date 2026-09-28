import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, Layers, Loader2, X } from 'lucide-react';
import { api, LibraryPost, PLATFORMS, Platform, thumbOf } from '../lib/appApi';
import { CARD, Tools } from './PostFeed';

const SOURCE_LABEL: Record<LibraryPost['source'], string> = { chat: 'From chat', plan: 'Daily post', deck: 'Launch deck' };

// Every post ever made — every website, every platform — as a grid, each one
// opening into the preview of how it looks on the platform.
export const LibraryPage: React.FC = () => {
  const [posts, setPosts] = useState<LibraryPost[] | null>(null);
  const [error, setError] = useState('');
  const [brandId, setBrandId] = useState('');
  const [platform, setPlatform] = useState<Platform | ''>('');
  const [open, setOpen] = useState<{ post: LibraryPost; platform: Platform } | null>(null);

  useEffect(() => {
    api
      .library()
      .then((r) => setPosts(r.posts))
      .catch((e) => setError((e as Error).message));
  }, []);

  // one entry per website: a site learned more than once is still one website
  const brands = useMemo(() => {
    const m = new Map<string, LibraryPost['brand']>();
    (posts || []).forEach((p) => {
      if (!m.has(p.brand.domain)) m.set(p.brand.domain, p.brand);
    });
    return [...m.values()];
  }, [posts]);

  const shown = (posts || []).filter((p) => (!brandId || p.brand.domain === brandId) && (!platform || (p.images[platform] || []).length));

  if (error) return <div className="p-10 text-rose-700 text-sm">{error}</div>;
  if (!posts)
    return (
      <div className="h-full flex items-center justify-center">
        <Loader2 className="w-5 h-5 animate-spin text-[#78716C]" />
      </div>
    );

  return (
    <div className="h-full overflow-y-auto">
      <div className="max-w-[1180px] mx-auto px-6 py-6 space-y-5">
        <div className="flex items-end justify-between gap-4 flex-wrap">
          <div>
            <h1 className="font-editorial text-[28px] leading-tight text-[#1C1917] tracking-tight">Posts</h1>
            <p className="text-[13px] text-[#78716C]">
              {shown.length} of {posts.length} posts, across {brands.length} {brands.length === 1 ? 'website' : 'websites'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <label className="relative flex items-center">
              <select
                value={brandId}
                onChange={(e) => setBrandId(e.target.value)}
                className="appearance-none pl-3 pr-8 py-1.5 rounded-xl bg-white border border-[#E7E2D8] text-[12.5px] text-[#1C1917] focus:outline-none cursor-pointer"
              >
                <option value="">All websites</option>
                {brands.map((b) => (
                  <option key={b.domain} value={b.domain}>
                    {b.name} · {b.domain}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 absolute right-2.5 pointer-events-none text-[#78716C]" />
            </label>
            <div className="flex items-center gap-0.5 bg-[#EFECE3] p-1 rounded-xl border border-[#E4DECF]">
              {[{ id: '' as const, label: 'All' }, ...PLATFORMS].map((p) => (
                <button
                  key={p.id || 'all'}
                  type="button"
                  onClick={() => setPlatform(p.id)}
                  className={`px-2.5 py-1 rounded-lg text-[12px] font-medium cursor-pointer ${
                    platform === p.id ? 'bg-white text-[#1C1917] shadow-xs' : 'text-[#78716C] hover:text-[#1C1917]'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {shown.length === 0 ? (
          <p className="text-[13px] text-[#78716C] pt-10 text-center">No posts match.</p>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
            {shown.map((post) => {
              const on = (Object.keys(post.images) as Platform[]).filter((p) => post.images[p]?.length);
              const first = thumbOf(post, platform || on[0]);
              return (
                <button
                  key={post.id}
                  type="button"
                  onClick={() => setOpen({ post, platform: platform || on[0] })}
                  className="text-left bg-white rounded-2xl border border-[#EAE6DE] overflow-hidden hover:border-[#D0C7B6] hover:shadow-deck transition-all cursor-pointer"
                >
                  <div className="relative aspect-[4/5] bg-[#F2EFE8] overflow-hidden">
                    {first && <img src={first} alt="" loading="lazy" className="w-full h-full object-cover object-top" />}
                    {post.slides > 1 && (
                      <span className="absolute top-2 right-2 flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-black/60 text-white text-[10.5px]">
                        <Layers className="w-3 h-3" />
                        {post.slides}
                      </span>
                    )}
                  </div>
                  <div className="p-3 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-[11px] text-[#78716C]">
                      {post.brand.logoUrl && <img src={post.brand.logoUrl} alt="" className="w-4 h-4 rounded object-contain" />}
                      <span className="font-medium text-[#1C1917] truncate">{post.brand.name}</span>
                      <span className="truncate">{post.brand.domain}</span>
                    </div>
                    <div className="text-[12.5px] font-semibold text-[#1C1917] leading-snug line-clamp-2">{post.headlines[0] || post.caption.slice(0, 90)}</div>
                    <div className="flex items-center gap-1 flex-wrap text-[10.5px]">
                      {on.map((p) => (
                        <span key={p} className="px-1.5 py-0.5 rounded bg-[#F5F2EB] text-[#57534E]">
                          {PLATFORMS.find((x) => x.id === p)?.label}
                        </span>
                      ))}
                      <span className="ml-auto text-[#A8A29E]">
                        {SOURCE_LABEL[post.source]} · {new Date(post.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {open && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-start justify-center overflow-y-auto py-10 px-4" onClick={() => setOpen(null)}>
          <div className="w-full max-w-[560px] space-y-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-0.5 bg-white/90 p-1 rounded-xl">
                {PLATFORMS.filter((p) => open.post.images[p.id]?.length).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setOpen({ ...open, platform: p.id })}
                    className={`px-3 py-1 rounded-lg text-[12px] font-medium cursor-pointer ${
                      open.platform === p.id ? 'bg-[#1C1917] text-white' : 'text-[#57534E] hover:text-[#1C1917]'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <button type="button" onClick={() => setOpen(null)} className="w-8 h-8 rounded-full bg-white flex items-center justify-center cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            {(() => {
              const Card = CARD[open.platform];
              const images = open.post.images[open.platform] || [];
              return (
                <div key={`${open.post.id}-${open.platform}`}>
                  <Card post={open.post} brand={open.post.brand} images={images} />
                  <div className="bg-white/95 rounded-xl px-3 pb-2 mt-2">
                    <Tools post={open.post} images={images} />
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
};
