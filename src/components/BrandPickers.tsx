import React, { useEffect, useMemo, useState } from 'react';
import { Combobox, ComboboxButton, ComboboxInput, ComboboxOption, ComboboxOptions, Popover, PopoverButton, PopoverPanel } from '@headlessui/react';
import { HexColorInput, HexColorPicker } from 'react-colorful';
import { Check, ChevronsUpDown } from 'lucide-react';

/**
 * The font and colour pickers of the brand editor.
 *
 * Fonts: a searchable list where every name is set in its own typeface — the
 * site's fonts first (drawn from the site's own @font-face rules), then common
 * professional faces from Google Fonts — and any name can be typed in.
 * Colours: a swatch that opens a real picker (hue, saturation, hex) with the
 * colours the site uses one click away.
 */

const POPULAR_FONTS = [
  'Inter',
  'Geist',
  'DM Sans',
  'Manrope',
  'Plus Jakarta Sans',
  'Space Grotesk',
  'IBM Plex Sans',
  'Work Sans',
  'Outfit',
  'Sora',
  'Poppins',
  'Montserrat',
  'Roboto',
  'Lato',
  'Source Sans 3',
  'Nunito Sans',
  'Figtree',
  'Onest',
  'Playfair Display',
  'Fraunces',
  'Instrument Serif',
  'Lora',
  'Merriweather',
  'Newsreader',
  'JetBrains Mono',
  'IBM Plex Mono',
];

// Each family as its own Google Fonts stylesheet: a family Google does not have
// fails alone instead of taking the rest down with it.
const requested = new Set<string>();
function loadGoogleFont(family: string) {
  if (!family || requested.has(family)) return;
  requested.add(family);
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(family).replace(/%20/g, '+')}:wght@400;600&display=swap`;
  document.head.appendChild(link);
}

// The site's own @font-face rules, added once, so its fonts show as they are.
export function useSiteFontFaces(css: string) {
  useEffect(() => {
    if (!css) return;
    const style = document.createElement('style');
    style.dataset.siteFonts = 'true';
    style.textContent = css;
    document.head.appendChild(style);
    return () => style.remove();
  }, [css]);
}

export function FontPicker({ value, onChange, siteFonts }: { value: string; onChange: (v: string) => void; siteFonts: string[] }) {
  const [query, setQuery] = useState('');
  const groups = useMemo(() => {
    const site = [...new Set(siteFonts)];
    const popular = POPULAR_FONTS.filter((f) => !site.some((s) => s.toLowerCase() === f.toLowerCase()));
    const match = (f: string) => !query || f.toLowerCase().includes(query.toLowerCase());
    return [
      { label: 'On your site', fonts: site.filter(match) },
      { label: 'Popular', fonts: popular.filter(match) },
    ].filter((g) => g.fonts.length);
  }, [siteFonts, query]);
  const exact = [...siteFonts, ...POPULAR_FONTS].some((f) => f.toLowerCase() === query.trim().toLowerCase());

  useEffect(() => loadGoogleFont(value), [value]);

  return (
    <Combobox
      value={value}
      onChange={(v: string | null) => {
        if (v) onChange(v);
        setQuery('');
      }}
      onClose={() => setQuery('')}
    >
      <div className="relative flex-1">
        <ComboboxInput
          displayValue={(v: string) => v}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => [...siteFonts, ...POPULAR_FONTS].forEach(loadGoogleFont)}
          style={{ fontFamily: `"${value}", system-ui` }}
          className="w-full rounded-lg border border-[#E7E2D8] bg-white pl-2.5 pr-8 py-1.5 text-[13px] text-[#1C1917] focus:outline-none focus:border-[#1C1917]"
        />
        <ComboboxButton
          className="absolute inset-y-0 right-0 px-2 flex items-center text-[#A8A29E] cursor-pointer"
          onClick={() => [...siteFonts, ...POPULAR_FONTS].forEach(loadGoogleFont)}
        >
          <ChevronsUpDown className="w-3.5 h-3.5" />
        </ComboboxButton>
      </div>
      <ComboboxOptions
        anchor="bottom start"
        className="z-[60] w-[var(--input-width)] max-h-72 overflow-y-auto rounded-xl border border-[#E7E2D8] bg-white p-1 shadow-deck [--anchor-gap:4px] empty:invisible"
      >
        {query.trim() && !exact && (
          <ComboboxOption value={query.trim()} className="rounded-lg px-2.5 py-1.5 text-[12.5px] text-[#1C1917] cursor-pointer data-[focus]:bg-[#F5F2EB]">
            Use “{query.trim()}”
          </ComboboxOption>
        )}
        {groups.map((g) => (
          <div key={g.label}>
            <div className="px-2.5 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#A8A29E]">{g.label}</div>
            {g.fonts.map((f) => (
              <ComboboxOption
                key={f}
                value={f}
                className="group flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 cursor-pointer data-[focus]:bg-[#F5F2EB]"
              >
                <span className="text-[15px] text-[#1C1917] truncate" style={{ fontFamily: `"${f}", system-ui` }}>
                  {f}
                </span>
                <Check className="w-3.5 h-3.5 text-[#1C1917] invisible group-data-[selected]:visible shrink-0" />
              </ComboboxOption>
            ))}
          </div>
        ))}
      </ComboboxOptions>
    </Combobox>
  );
}

export function ColorPicker({
  label,
  note,
  value,
  onChange,
  siteColors,
}: {
  label: string;
  note: string;
  value: string;
  onChange: (v: string) => void;
  siteColors: Array<{ value: string; roles: string[] }>;
}) {
  return (
    <Popover className="relative">
      <PopoverButton className="w-full flex items-center gap-2.5 px-1.5 py-1 rounded-lg hover:bg-[#FAF8F3] data-[open]:bg-[#F5F2EB] text-left cursor-pointer focus:outline-none">
        <span className="w-7 h-7 rounded-lg border border-black/10 shadow-inner shrink-0" style={{ background: value }} />
        <span className="flex-1 min-w-0">
          <span className="block text-[12px] font-medium text-[#1C1917]">{label}</span>
          <span className="block text-[10.5px] text-[#A8A29E] truncate">{note}</span>
        </span>
        <span className="font-mono text-[11.5px] text-[#57534E] uppercase">{value}</span>
        <ChevronsUpDown className="w-3.5 h-3.5 text-[#A8A29E]" />
      </PopoverButton>
      <PopoverPanel anchor="bottom end" className="z-[60] w-[232px] rounded-xl border border-[#E7E2D8] bg-white p-3 shadow-deck space-y-3 [--anchor-gap:4px]">
        <div className="brand-color-picker">
          <HexColorPicker color={value} onChange={onChange} />
        </div>
        <div className="flex items-center gap-2">
          <span className="w-7 h-7 rounded-lg border border-black/10 shrink-0" style={{ background: value }} />
          <div className="flex items-center flex-1 rounded-lg border border-[#E7E2D8] px-2 focus-within:border-[#1C1917]">
            <span className="text-[12px] text-[#A8A29E] font-mono">#</span>
            <HexColorInput color={value} onChange={onChange} className="w-full py-1 text-[12px] font-mono uppercase text-[#1C1917] focus:outline-none" />
          </div>
        </div>
        {siteColors.length > 0 && (
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#A8A29E] mb-1.5">On your site</div>
            <div className="grid grid-cols-8 gap-1.5">
              {siteColors.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => onChange(c.value)}
                  title={`${c.value} · ${c.roles.join(', ')}`}
                  className={`aspect-square rounded-md border cursor-pointer hover:scale-110 transition-transform ${
                    c.value.toLowerCase() === value.toLowerCase() ? 'border-[#1C1917] ring-1 ring-[#1C1917]' : 'border-black/10'
                  }`}
                  style={{ background: c.value }}
                />
              ))}
            </div>
          </div>
        )}
      </PopoverPanel>
    </Popover>
  );
}
