import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Loader2, Plus, Upload, X } from 'lucide-react';
import { api, BrandDetails, BrandFound, BrandUpdate } from '../lib/appApi';
import { ColorPicker, FontPicker, useSiteFontFaces } from './BrandPickers';
import { ProductScreens } from './ProductScreens';

/**
 * The brand the posts are made from — everything the crawl learned about the
 * site — laid out so the user can check it and correct it: the logo (any icon
 * the site has, or an upload), the colours (with every colour the site uses to
 * pick from), the fonts, how the brand describes itself, and the facts the
 * writer may use. Saving changes the profile the next post is made from.
 */

const COLOR_ROLES: Array<{ key: keyof BrandDetails['colors']; label: string; note: string }> = [
  { key: 'primary', label: 'Primary', note: 'highlights, arrows, key shapes' },
  { key: 'secondary', label: 'Secondary', note: 'second accent' },
  { key: 'accent', label: 'Accent', note: 'small details' },
  { key: 'background', label: 'Background', note: 'the slide surface' },
  { key: 'text', label: 'Text', note: 'headlines and body' },
];

const input =
  'w-full rounded-lg border border-[#E7E2D8] bg-white px-2.5 py-1.5 text-[12.5px] text-[#1C1917] focus:outline-none focus:border-[#1C1917]';

function Section({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2 pt-3 border-t border-[#F2EEE5]">
      <div className="flex items-baseline justify-between gap-2">
        <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#78716C]">{title}</div>
        {note && <div className="text-[10.5px] text-[#A8A29E] truncate">{note}</div>}
      </div>
      {children}
    </div>
  );
}

function ListEditor({ items, onChange, placeholder }: { items: string[]; onChange: (v: string[]) => void; placeholder: string }) {
  return (
    <div className="space-y-1.5">
      {items.map((item, i) => (
        <div key={i} className="flex items-start gap-1.5">
          <textarea
            value={item}
            rows={2}
            onChange={(e) => onChange(items.map((x, k) => (k === i ? e.target.value : x)))}
            className={`${input} resize-none leading-snug`}
          />
          <button type="button" onClick={() => onChange(items.filter((_, k) => k !== i))} className="p-1 mt-1 text-[#A8A29E] hover:text-[#DC2626] cursor-pointer" title="Remove">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
      <button type="button" onClick={() => onChange([...items, ''])} className="flex items-center gap-1 text-[11.5px] font-medium text-[#57534E] hover:text-[#1C1917] cursor-pointer">
        <Plus className="w-3.5 h-3.5" /> {placeholder}
      </button>
    </div>
  );
}

export function BrandEditor({ onSaved, footer }: { onSaved: () => void; footer?: HTMLElement | null }) {
  const [saved, setSaved] = useState<BrandDetails | null>(null);
  const [draft, setDraft] = useState<BrandDetails | null>(null);
  const [found, setFound] = useState<BrandFound | null>(null);
  const [logo, setLogo] = useState<{ assetId?: string; dataUrl?: string; preview: string } | null>(null);
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [error, setError] = useState('');
  const file = useRef<HTMLInputElement>(null);
  useSiteFontFaces(found?.fontFaceCss || '');

  useEffect(() => {
    api
      .brand()
      .then((r) => {
        setSaved(r.brand);
        setDraft(r.brand);
        setFound(r.found);
      })
      .catch((e) => setError((e as Error).message));
  }, []);

  if (error && !draft) return <p className="text-[12px] text-rose-700">{error}</p>;
  if (!draft || !saved || !found)
    return (
      <div className="flex justify-center py-6">
        <Loader2 className="w-4 h-4 animate-spin text-[#78716C]" />
      </div>
    );

  const set = <K extends keyof BrandDetails>(k: K, v: BrandDetails[K]) => {
    setDraft({ ...draft, [k]: v });
    setStatus('idle');
  };
  const setColor = (k: keyof BrandDetails['colors'], v: string) => set('colors', { ...draft.colors, [k]: v });
  const changed = JSON.stringify(draft) !== JSON.stringify(saved) || !!logo;

  const save = async () => {
    setStatus('saving');
    setError('');
    const update: BrandUpdate = {
      name: draft.name,
      tagline: draft.tagline,
      industry: draft.industry,
      description: draft.description,
      audience: draft.audience,
      voice: draft.voice,
      colors: draft.colors,
      fonts: draft.fonts,
      products: draft.products,
      valueProps: draft.valueProps,
      proofPoints: draft.proofPoints,
      ...(draft.logoKind ? { logoKind: draft.logoKind } : {}),
      ...(logo?.assetId ? { logoAssetId: logo.assetId } : {}),
      ...(logo?.dataUrl ? { logoDataUrl: logo.dataUrl } : {}),
    };
    try {
      await api.updateBrand(update);
      const r = await api.brand();
      setSaved(r.brand);
      setDraft(r.brand);
      setLogo(null);
      setStatus('saved');
      onSaved();
    } catch (e) {
      setError((e as Error).message);
      setStatus('idle');
    }
  };

  const upload = (f: File) => {
    const reader = new FileReader();
    reader.onload = () => setLogo({ dataUrl: String(reader.result), preview: String(reader.result) });
    reader.readAsDataURL(f);
  };

  const saveBar = (
    <div className="px-4 py-3 bg-white border-t border-[#EAE6DD] flex items-center gap-2">
      {error && <span className="text-[11px] text-rose-700 flex-1 min-w-0 truncate">{error}</span>}
      {!error && status === 'saved' && (
        <span className="text-[11px] text-emerald-700 flex items-center gap-1 flex-1">
          <Check className="w-3.5 h-3.5" /> Saved
        </span>
      )}
      {!error && status !== 'saved' && <span className="flex-1 text-[11px] text-[#A8A29E]">{changed ? 'Unsaved changes' : 'No changes'}</span>}
      {changed && (
        <button
          type="button"
          onClick={() => {
            setDraft(saved);
            setLogo(null);
          }}
          className="px-3 py-1.5 rounded-xl text-[12px] font-medium text-[#57534E] hover:text-[#1C1917] cursor-pointer"
        >
          Undo
        </button>
      )}
      <button
        type="button"
        onClick={save}
        disabled={!changed || status === 'saving'}
        className="px-3.5 py-1.5 rounded-xl bg-[#1C1917] text-white text-[12px] font-semibold disabled:opacity-40 cursor-pointer disabled:cursor-default flex items-center gap-1.5"
      >
        {status === 'saving' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
        Save brand
      </button>
    </div>
  );

  const logoShown = logo?.preview || draft.logoUrl;
  const checker = { backgroundImage: 'repeating-conic-gradient(#EFECE3 0% 25%, #FFFFFF 0% 50%)', backgroundSize: '10px 10px' };

  return (
    <div className="space-y-3">
      <p className="text-[11px] text-[#A8A29E] leading-snug">
        Learned from {found.pages} pages of {found.domain}. Correct anything here; the next post uses it.
      </p>

      <Section title="Logo" note="the image drawn on every slide">
        <div className="flex items-center gap-3">
          <div className="w-14 h-14 rounded-xl border border-[#E7E2D8] flex items-center justify-center overflow-hidden shrink-0" style={checker}>
            {logoShown ? <img src={logoShown} alt="" className="max-w-full max-h-full object-contain" /> : <span className="text-[10px] text-[#A8A29E]">none</span>}
          </div>
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center gap-0.5 bg-[#EFECE3] p-0.5 rounded-lg w-fit">
              {(['mark', 'lockup'] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => set('logoKind', k)}
                  className={`px-2 py-0.5 rounded-md text-[11px] font-medium cursor-pointer ${draft.logoKind === k ? 'bg-white text-[#1C1917] shadow-xs' : 'text-[#78716C]'}`}
                  title={k === 'mark' ? 'A symbol; the name is written beside it' : 'Symbol and name together in one image'}
                >
                  {k === 'mark' ? 'Symbol only' : 'Symbol + name'}
                </button>
              ))}
            </div>
            <button type="button" onClick={() => file.current?.click()} className="flex items-center gap-1 text-[11.5px] font-medium text-[#57534E] hover:text-[#1C1917] cursor-pointer">
              <Upload className="w-3.5 h-3.5" /> Upload a logo
            </button>
            <input
              ref={file}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
            />
          </div>
        </div>
        {found.logos.length > 0 && (
          <div>
            <div className="text-[10.5px] text-[#A8A29E] mb-1">Icons found on the site — click one to use it</div>
            <div className="flex flex-wrap gap-1.5">
              {found.logos.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => setLogo({ assetId: l.id, preview: l.url })}
                  className={`w-11 h-11 rounded-lg border flex items-center justify-center overflow-hidden cursor-pointer ${
                    logo?.assetId === l.id ? 'border-[#1C1917] ring-1 ring-[#1C1917]' : 'border-[#E7E2D8] hover:border-[#A8A29E]'
                  }`}
                  style={checker}
                  title={l.category}
                >
                  <img src={l.url} alt="" className="max-w-full max-h-full object-contain" />
                </button>
              ))}
            </div>
          </div>
        )}
      </Section>

      <Section title="Colours" note="click one to change it">
        <div className="space-y-0.5">
          {COLOR_ROLES.map((r) => (
            <ColorPicker key={r.key} label={r.label} note={r.note} value={draft.colors[r.key]} onChange={(v) => setColor(r.key, v)} siteColors={found.colors} />
          ))}
        </div>
      </Section>

      <Section title="Fonts" note="type to search, or any font name">
        {(['heading', 'body'] as const).map((k) => (
          <div key={k} className="flex items-center gap-2">
            <span className="w-16 text-[12px] text-[#57534E] capitalize">{k}</span>
            <FontPicker value={draft.fonts[k]} onChange={(v) => set('fonts', { ...draft.fonts, [k]: v })} siteFonts={found.fonts} />
          </div>
        ))}
      </Section>

      <Section title="About the brand">
        {(
          [
            ['name', 'Name', 1],
            ['tagline', 'Tagline', 1],
            ['industry', 'Industry', 1],
            ['description', 'What it is', 3],
            ['audience', 'Who it is for', 2],
            ['voice', 'Voice', 2],
          ] as const
        ).map(([k, label, rows]) => (
          <label key={k} className="block space-y-0.5">
            <span className="text-[11px] text-[#78716C]">{label}</span>
            {rows === 1 ? (
              <input value={draft[k]} onChange={(e) => set(k, e.target.value)} className={input} />
            ) : (
              <textarea value={draft[k]} rows={rows} onChange={(e) => set(k, e.target.value)} className={`${input} resize-none leading-snug`} />
            )}
          </label>
        ))}
      </Section>

      <Section title="Products">
        <div className="space-y-2">
          {draft.products.map((p, i) => (
            <div key={i} className="space-y-1 rounded-lg border border-[#F2EEE5] p-1.5">
              <div className="flex items-center gap-1.5">
                <input
                  value={p.name}
                  placeholder="Name"
                  onChange={(e) => set('products', draft.products.map((x, k) => (k === i ? { ...x, name: e.target.value } : x)))}
                  className={`${input} font-medium`}
                />
                <button type="button" onClick={() => set('products', draft.products.filter((_, k) => k !== i))} className="p-1 text-[#A8A29E] hover:text-[#DC2626] cursor-pointer" title="Remove">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <textarea
                value={p.description}
                rows={2}
                placeholder="What it does"
                onChange={(e) => set('products', draft.products.map((x, k) => (k === i ? { ...x, description: e.target.value } : x)))}
                className={`${input} resize-none leading-snug`}
              />
            </div>
          ))}
          <button type="button" onClick={() => set('products', [...draft.products, { name: '', description: '' }])} className="flex items-center gap-1 text-[11.5px] font-medium text-[#57534E] hover:text-[#1C1917] cursor-pointer">
            <Plus className="w-3.5 h-3.5" /> Add a product
          </button>
        </div>
      </Section>

      <Section title="What it does for customers" note="the writer's main points">
        <ListEditor items={draft.valueProps} onChange={(v) => set('valueProps', v)} placeholder="Add a point" />
      </Section>

      <Section title="Proof" note="facts the posts may cite">
        <ListEditor items={draft.proofPoints} onChange={(v) => set('proofPoints', v)} placeholder="Add a fact" />
      </Section>

      <Section title="Product screens" note="screenshots of your product, for videos">
        <ProductScreens />
      </Section>

      {found.images.length > 0 && (
        <Section title="Images from the site" note={`${found.images.length} found`}>
          <div className="grid grid-cols-4 gap-1.5">
            {found.images.map((img) => (
              <a key={img.id} href={img.url} target="_blank" rel="noreferrer" title={`${img.category}${img.description ? ` — ${img.description}` : ''}`}>
                <img src={img.url} alt="" loading="lazy" className="w-full aspect-square object-cover rounded-md border border-[#EFECE3]" />
              </a>
            ))}
          </div>
        </Section>
      )}

      {footer ? createPortal(saveBar, footer) : saveBar}
    </div>
  );
}
