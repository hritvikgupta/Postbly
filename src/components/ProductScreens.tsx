import React, { useEffect, useRef, useState } from 'react';
import { Check, ImagePlus, Loader2, Trash2 } from 'lucide-react';
import { api, ProductScreen } from '../lib/appApi';

/**
 * Screenshots of the brand's own product, for videos.
 *
 * A video is filmed on the product, the way a product demo is, and nothing can
 * log into it for the user — so they upload the screens here. Each one is looked
 * at as it arrives (what screen it is, where its tabs and rows are), named, and
 * used only once the user approves it.
 */
export function ProductScreens({ onContinue, note }: { onContinue?: () => void; note?: string }) {
  const [screens, setScreens] = useState<ProductScreen[] | null>(null);
  const [pending, setPending] = useState<string[]>([]);
  const [error, setError] = useState('');
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api
      .screens()
      .then((r) => setScreens(r.screens))
      .catch((e) => setError((e as Error).message));
  }, []);

  const upload = async (files: FileList) => {
    setError('');
    for (const f of Array.from(files)) {
      setPending((p) => [...p, f.name]);
      try {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(new Error(`Could not read ${f.name}`));
          reader.readAsDataURL(f);
        });
        const { screen } = await api.uploadScreen(dataUrl);
        setScreens((s) => [...(s || []), screen]);
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setPending((p) => p.filter((n) => n !== f.name));
      }
    }
  };

  const patch = async (id: string, change: { label?: string; approved?: boolean }) => {
    setScreens((s) => (s || []).map((x) => (x.id === id ? { ...x, ...change } : x)));
    try {
      await api.updateScreen(id, change);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const remove = async (id: string) => {
    setScreens((s) => (s || []).filter((x) => x.id !== id));
    await api.deleteScreen(id).catch(() => {});
  };

  const approved = (screens || []).filter((s) => s.approved).length;

  return (
    <div className="space-y-2">
      {note && <p className="text-[12px] text-[#57534E] leading-snug">{note}</p>}
      <div className="grid grid-cols-2 gap-2">
        {(screens || []).map((s) => (
          <div key={s.id} className={`rounded-xl border overflow-hidden bg-white ${s.approved ? 'border-[#1C1917]' : 'border-[#E7E2D8]'}`}>
            <a href={s.url} target="_blank" rel="noreferrer" className="block aspect-video bg-[#F7F4EE]">
              <img src={s.url} alt="" className="w-full h-full object-cover object-top" />
            </a>
            <div className="p-1.5 space-y-1">
              <input
                defaultValue={s.label}
                onBlur={(e) => e.target.value.trim() && e.target.value.trim() !== s.label && patch(s.id, { label: e.target.value.trim() })}
                className="w-full rounded-md border border-[#EFECE3] px-1.5 py-0.5 text-[11.5px] font-medium text-[#1C1917] focus:outline-none focus:border-[#1C1917]"
                title="What this screen is called in the product"
              />
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => patch(s.id, { approved: !s.approved })}
                  className={`flex-1 flex items-center justify-center gap-1 rounded-md py-0.5 text-[11px] font-medium cursor-pointer ${
                    s.approved ? 'bg-[#1C1917] text-white' : 'bg-[#F5F2EB] text-[#57534E] hover:text-[#1C1917]'
                  }`}
                >
                  {s.approved && <Check className="w-3 h-3" />}
                  {s.approved ? 'Approved' : 'Approve'}
                </button>
                <button type="button" onClick={() => remove(s.id)} className="p-1 text-[#A8A29E] hover:text-[#DC2626] cursor-pointer" title="Remove">
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
              <div className="text-[10px] text-[#A8A29E]">{s.targets.length} tabs, rows and panels found</div>
            </div>
          </div>
        ))}
        {pending.map((n) => (
          <div key={n} className="rounded-xl border border-dashed border-[#E7E2D8] aspect-video flex flex-col items-center justify-center gap-1 text-[10.5px] text-[#78716C] p-2 text-center">
            <Loader2 className="w-4 h-4 animate-spin text-[#E5A830]" />
            Looking at {n}
          </div>
        ))}
        <button
          type="button"
          onClick={() => file.current?.click()}
          className="rounded-xl border border-dashed border-[#D6D0C4] aspect-video flex flex-col items-center justify-center gap-1 text-[11px] text-[#57534E] hover:border-[#1C1917] hover:text-[#1C1917] cursor-pointer"
        >
          <ImagePlus className="w-4 h-4" />
          Upload screens
        </button>
      </div>
      <input
        ref={file}
        type="file"
        multiple
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) upload(e.target.files);
          e.target.value = '';
        }}
      />
      {error && <p className="text-[11px] text-rose-700">{error}</p>}
      {screens === null && !error && <Loader2 className="w-4 h-4 animate-spin text-[#78716C]" />}
      {onContinue && (
        <button
          type="button"
          onClick={onContinue}
          disabled={!approved || pending.length > 0}
          className="w-full py-1.5 rounded-xl bg-[#1C1917] text-white text-[12px] font-semibold disabled:opacity-40 cursor-pointer disabled:cursor-default"
        >
          {approved ? `Continue with ${approved} approved screen${approved === 1 ? '' : 's'}` : 'Approve at least one screen'}
        </button>
      )}
    </div>
  );
}
