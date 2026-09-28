import React, { useState } from 'react';
import { AlertCircle, ArrowLeft, ArrowRight, Globe, Loader2 } from 'lucide-react';
import { Settings } from '../lib/appApi';

// First run: the one question the app needs before anything else — whose site.
// An added brand (Max) comes here too, for its own website; `back` returns to a brand the account already has.
export const Onboarding: React.FC<{ settings: Settings; onSubmit: (url: string) => Promise<void>; back?: { name: string; go: () => void } }> = ({ settings, onSubmit, back }) => {
  // a website typed on the landing page arrives as ?url=
  const [url, setUrl] = useState(settings.websiteUrl || new URLSearchParams(window.location.search).get('url') || '');
  const [error, setError] = useState('');
  const learning = settings.brandStatus === 'learning';

  return (
    <div className="h-screen w-screen flex items-center justify-center bg-[#FBF9F5] px-4">
      <div className="w-full max-w-[460px] space-y-6">
        <div className="flex items-center gap-2">
          <img src="/postbly-icon.svg" alt="" className="w-9 h-9" />
          <span className="font-brand-serif text-3xl tracking-tight text-[#1C1917] font-semibold">Postbly</span>
        </div>
        <div className="space-y-2">
          {back && !learning && (
            <button type="button" onClick={back.go} className="flex items-center gap-1 text-[12.5px] text-[#78716C] hover:text-[#1C1917] cursor-pointer">
              <ArrowLeft className="w-3.5 h-3.5" /> Back to {back.name}
            </button>
          )}
          <h1 className="font-editorial text-[30px] leading-tight text-[#1C1917] tracking-tight">{back ? "What's your other brand's website?" : "What's your website?"}</h1>
          <p className="text-[14px] text-[#57534E] leading-relaxed">
            I read every page of it — what you sell, who it's for, your colours, your logo, your product screenshots — and write your posts from that.
          </p>
        </div>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!url.trim() || learning) return;
            setError('');
            try {
              await onSubmit(url.trim());
            } catch (err) {
              setError((err as Error).message);
            }
          }}
          className="flex items-center gap-2 bg-white rounded-2xl border border-[#E7E2D8] p-2 pl-3.5 shadow-sm focus-within:border-[#1C1917]"
        >
          <Globe className="w-4 h-4 text-[#78716C] shrink-0" />
          <input
            autoFocus
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            disabled={learning}
            placeholder="yourcompany.com"
            className="flex-1 min-w-0 text-[15px] text-[#1C1917] bg-transparent focus:outline-none"
          />
          <button
            type="submit"
            disabled={!url.trim() || learning}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1C1917] text-white text-[13px] font-semibold disabled:opacity-40 cursor-pointer disabled:cursor-default"
          >
            {learning ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
            {learning ? 'Reading' : 'Start'}
          </button>
        </form>
        {learning && (
          <p className="text-[13px] text-[#78716C] flex items-center gap-2">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            Reading your site: every page, its images, colours and logo. This takes a minute or two.
          </p>
        )}
        {(error || settings.brandStatus === 'error') && (
          <p className="text-[13px] text-rose-700 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            {error || settings.brandError}
          </p>
        )}
      </div>
    </div>
  );
};
