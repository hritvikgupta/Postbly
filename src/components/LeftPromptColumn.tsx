import React, { useState, useRef, useEffect } from 'react';
import {
  ArrowUp,
  Image as ImageIcon,
  Sparkles,
  RefreshCw,
  User,
  Film,
  RotateCcw,
  Globe,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  SkipForward,
} from 'lucide-react';
import { ChatMessage } from '../types/ad';
import { BrandProfile, ClarifyQuestion } from '../types/brand';

interface SavedBrandSummary {
  id: string;
  url: string;
  brandName: string;
  industry: string;
}

interface LeftPromptColumnProps {
  conversationalSummary: string;
  chatMessages: ChatMessage[];
  isLoading: boolean;
  brandProfile: BrandProfile | null;
  brandStatus: 'idle' | 'extracting' | 'ready' | 'error';
  brandError: string;
  savedBrands: SavedBrandSummary[];
  clarifyQuestions: ClarifyQuestion[];
  onExtractBrand: (url: string) => void;
  onSelectSavedBrand: (id: string) => void;
  onSubmitClarifications: (answers?: Record<string, string>) => void;
  activeMediaTypeFilter: 'all' | 'graphic' | 'video-16-9' | 'video-9-16';
  onSelectMediaTypeFilter: (filter: 'all' | 'graphic' | 'video-16-9' | 'video-9-16') => void;
  onSubmitPrompt: (promptText: string) => void;
  onUploadLogoOrAsset: (file: File) => void;
  onClearHistory: () => void;
}

export const LeftPromptColumn: React.FC<LeftPromptColumnProps> = ({
  conversationalSummary,
  chatMessages,
  isLoading,
  brandProfile,
  brandStatus,
  brandError,
  savedBrands,
  clarifyQuestions,
  onExtractBrand,
  onSelectSavedBrand,
  onSubmitClarifications,
  activeMediaTypeFilter,
  onSelectMediaTypeFilter,
  onSubmitPrompt,
  onUploadLogoOrAsset,
  onClearHistory,
}) => {
  const [promptInput, setPromptInput] = useState('');
  const [brandUrlInput, setBrandUrlInput] = useState('');
  const [clarifyAnswers, setClarifyAnswers] = useState<Record<string, string>>({});
  const fileInputRef = useRef<HTMLInputElement>(null);
  const chatBottomRef = useRef<HTMLDivElement>(null);

  // Auto-scroll inside chat message container when messages change
  useEffect(() => {
    if (chatMessages.length > 0) {
      chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatMessages, isLoading]);

  const samplePrompts = [
    'Create an Instagram ad campaign for a specialty matcha cafe in Brooklyn',
    'Generate high-converting B2B SaaS LinkedIn ads for an AI cybersecurity tool',
    'Generate a 16:9 widescreen video ad for B2B tech platforms',
    'Make a 9:16 viral TikTok / Instagram Reel with catchy hooks',
    'Make the tone punchier and emphasize 20% discount offer',
  ];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!promptInput.trim() || isLoading) return;
    const text = promptInput;
    setPromptInput('');
    onSubmitPrompt(text);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadLogoOrAsset(file);
    }
  };

  const hasStartedChat = chatMessages.length > 0;

  return (
    <aside className="w-full h-full flex flex-col justify-between text-left bg-[#FBF9F5] p-3.5 sm:p-4.5 select-text overflow-hidden">
      {/* Upper Content: Editorial Headline + Format Selector + Chat (internal scroll only if chat overflows) */}
      <div className="flex-1 flex flex-col min-h-0 space-y-3 overflow-hidden">
        {/* Brand connection bar */}
        <div className="shrink-0 space-y-1.5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!brandUrlInput.trim() || brandStatus === 'extracting') return;
              onExtractBrand(brandUrlInput.trim());
            }}
            className="flex items-center gap-1.5 bg-white rounded-xl border border-[#E7E2D8] px-2.5 py-1.5 shadow-2xs focus-within:border-[#1C1917] transition-all"
          >
            <Globe className="w-3.5 h-3.5 text-[#78716C] shrink-0" />
            <input
              value={brandUrlInput}
              onChange={(e) => setBrandUrlInput(e.target.value)}
              placeholder={brandProfile ? `Connected: ${brandProfile.brandName}` : 'yourbrand.com — add your website'}
              disabled={brandStatus === 'extracting'}
              className="flex-1 min-w-0 text-xs text-[#1C1917] placeholder-[#A8A29E] bg-transparent focus:outline-none"
            />
            <button
              type="submit"
              disabled={!brandUrlInput.trim() || brandStatus === 'extracting'}
              className={`px-2 py-1 rounded-lg text-[10px] font-semibold whitespace-nowrap transition-all ${
                brandUrlInput.trim() && brandStatus !== 'extracting'
                  ? 'bg-[#1C1917] text-white hover:bg-[#38332F] cursor-pointer'
                  : 'bg-[#F5F2EB] text-[#A8A29E] cursor-default'
              }`}
            >
              {brandStatus === 'extracting' ? (
                <RefreshCw className="w-3 h-3 animate-spin" />
              ) : (
                'Learn brand'
              )}
            </button>
          </form>

          {brandStatus === 'ready' && brandProfile && (
            <div className="flex items-center gap-1.5 text-[10.5px] text-emerald-700">
              <CheckCircle2 className="w-3 h-3 shrink-0" />
              <span className="truncate">
                {brandProfile.brandName} · {brandProfile.archetype} · {brandProfile.colors.primary}
              </span>
            </div>
          )}
          {brandStatus === 'error' && (
            <div className="flex items-center gap-1.5 text-[10.5px] text-rose-700">
              <AlertCircle className="w-3 h-3 shrink-0" />
              <span className="truncate">{brandError}</span>
            </div>
          )}
          {!brandProfile && savedBrands.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {savedBrands.slice(0, 3).map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => onSelectSavedBrand(b.id)}
                  className="text-[10px] px-2 py-0.5 rounded-full bg-[#EFECE3] hover:bg-[#E4DEC0] text-[#57534E] transition-colors cursor-pointer truncate max-w-[140px]"
                  title={b.url}
                >
                  {b.brandName}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Editorial Lead Paragraph matching reference */}
        <div className="space-y-2.5 shrink-0">
          <p className="font-editorial text-lg sm:text-[19px] leading-snug text-[#1C1917] tracking-tight">
            {conversationalSummary ||
              'Based on your industry and audience, we have created a content plan with 50+ posts spread across your connected platforms. Here is a preview of the first posts:'}
          </p>

          {/* Quick Format Filter Pill Selector */}
          <div className="pt-0.5 flex items-center justify-between">
            <div className="flex items-center gap-0.5 bg-[#EFECE3] p-1 rounded-xl text-[10.5px] font-medium w-full">
              <button
                type="button"
                onClick={() => onSelectMediaTypeFilter('all')}
                className={`flex-1 py-1 px-1.5 rounded-lg text-center transition-all cursor-pointer ${
                  activeMediaTypeFilter === 'all'
                    ? 'bg-white text-[#1C1917] shadow-2xs font-semibold'
                    : 'text-[#78716C] hover:text-[#1C1917]'
                }`}
              >
                All Ads
              </button>
              <button
                type="button"
                onClick={() => onSelectMediaTypeFilter('graphic')}
                className={`flex-1 py-1 px-1.5 rounded-lg text-center transition-all cursor-pointer ${
                  activeMediaTypeFilter === 'graphic'
                    ? 'bg-white text-[#1C1917] shadow-2xs font-semibold'
                    : 'text-[#78716C] hover:text-[#1C1917]'
                }`}
              >
                Graphics
              </button>
              <button
                type="button"
                onClick={() => onSelectMediaTypeFilter('video-16-9')}
                className={`flex-1 py-1 px-1.5 rounded-lg text-center transition-all cursor-pointer flex items-center justify-center gap-1 ${
                  activeMediaTypeFilter === 'video-16-9'
                    ? 'bg-white text-[#1C1917] shadow-2xs font-semibold'
                    : 'text-[#78716C] hover:text-[#1C1917]'
                }`}
                title="16:9 Landscape Video Format"
              >
                <Film className="w-2.5 h-2.5 text-blue-600" />
                <span>16:9 Video</span>
              </button>
              <button
                type="button"
                onClick={() => onSelectMediaTypeFilter('video-9-16')}
                className={`flex-1 py-1 px-1.5 rounded-lg text-center transition-all cursor-pointer flex items-center justify-center gap-1 ${
                  activeMediaTypeFilter === 'video-9-16'
                    ? 'bg-white text-[#1C1917] shadow-2xs font-semibold'
                    : 'text-[#78716C] hover:text-[#1C1917]'
                }`}
                title="9:16 Vertical Video / Reel Format"
              >
                <Film className="w-2.5 h-2.5 text-rose-600" />
                <span>9:16 Reel</span>
              </button>
            </div>
          </div>
        </div>

        {/* Dynamic Chat Messages Stream (Scrolls smoothly inside its allocated box when active) */}
        {hasStartedChat ? (
          <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-3 pt-3 border-t border-[#EAE6DD] scrollbar-thin">
            <div className="flex items-center justify-between text-xs text-[#78716C] pb-0.5">
              <span className="font-semibold uppercase tracking-wider text-[10px] text-slate-500">
                Conversation Thread
              </span>
              <button
                type="button"
                onClick={onClearHistory}
                className="text-[11px] text-[#A8A29E] hover:text-[#DC2626] transition-colors flex items-center gap-1 cursor-pointer"
                title="Reset conversation"
              >
                <RotateCcw className="w-2.5 h-2.5" />
                <span>Clear</span>
              </button>
            </div>

            {chatMessages.map((msg) => {
              const isAI = msg.role === 'assistant';
              return (
                <div
                  key={msg.id}
                  className={`flex gap-2.5 text-left text-xs ${
                    isAI ? 'items-start' : 'items-start flex-row-reverse'
                  }`}
                >
                  <div
                    className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 shadow-2xs text-xs font-bold ${
                      isAI ? 'bg-[#1C1917] text-amber-300' : 'bg-[#0A66C2] text-white'
                    }`}
                  >
                    {isAI ? <Sparkles className="w-3.5 h-3.5" /> : <User className="w-3.5 h-3.5" />}
                  </div>

                  <div
                    className={`p-3 rounded-2xl max-w-[86%] leading-relaxed ${
                      isAI
                        ? 'bg-white border border-[#EAE6DE] text-[#292524] rounded-tl-xs shadow-2xs'
                        : 'bg-[#1C1917] text-white rounded-tr-xs shadow-2xs'
                    }`}
                  >
                    <div className="whitespace-pre-line">{msg.text}</div>
                    <div
                      className={`flex items-center justify-between text-[10px] mt-1.5 pt-1 border-t ${
                        isAI ? 'border-[#EAE6DE]/60 text-[#A8A29E]' : 'border-white/10 text-stone-400'
                      }`}
                    >
                      <span>{msg.timestamp}</span>
                      {msg.adCountGenerated ? (
                        <span className="text-emerald-700 font-semibold bg-emerald-50 px-1 rounded">
                          +{msg.adCountGenerated} ads generated
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>
              );
            })}

            {isLoading && (
              <div className="flex gap-2.5 items-start text-xs">
                <div className="w-7 h-7 rounded-full bg-[#1C1917] text-amber-300 flex items-center justify-center shrink-0 animate-pulse">
                  <Sparkles className="w-3.5 h-3.5" />
                </div>
                <div className="p-3 rounded-2xl rounded-tl-xs bg-white border border-[#EAE6DE] text-[#57534E] flex items-center gap-2 shadow-2xs">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#F59E0B]" />
                  <span>Formulating multi-platform hooks, creatives & copy...</span>
                </div>
              </div>
            )}

            <div ref={chatBottomRef} />
          </div>
        ) : (
          /* Suggested Quick Prompts in Rest Position */
          <div className="shrink-0 space-y-2 pt-2">
            <div className="flex items-center justify-between text-xs text-[#78716C]">
              <span className="font-medium text-[11px]">Try typing or click a prompt:</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {samplePrompts.map((sp, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setPromptInput(sp)}
                  className="text-left text-xs px-2.5 py-1.5 rounded-lg bg-white border border-[#EAE5DA] text-[#57534E] hover:text-[#1C1917] hover:border-[#D0C7B6] hover:bg-[#FAF8F3] transition-all line-clamp-1 shadow-2xs cursor-pointer"
                >
                  {sp}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Clarification gate: questions before generation */}
      {clarifyQuestions.length > 0 && (
        <div className="pt-3 shrink-0">
          <div className="bg-white rounded-2xl border border-[#E5A830]/50 shadow-sm p-3.5 space-y-3">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#1C1917]">
              <HelpCircle className="w-3.5 h-3.5 text-[#E5A830]" />
              Before I create — anything to include?
            </div>
            {clarifyQuestions.map((q) => (
              <div key={q.id} className="space-y-1.5">
                <p className="text-[11.5px] leading-snug text-[#292524]">{q.question}</p>
                <p className="text-[10px] text-[#A8A29E] leading-snug">{q.why}</p>
                <div className="flex flex-wrap gap-1">
                  {q.suggestions.map((s, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setClarifyAnswers((prev) => ({ ...prev, [q.question]: s }))}
                      className={`text-[10px] px-2 py-0.5 rounded-full border transition-all cursor-pointer truncate max-w-full ${
                        clarifyAnswers[q.question] === s
                          ? 'bg-[#1C1917] text-white border-[#1C1917]'
                          : 'bg-[#FAF8F3] border-[#EAE5DA] text-[#57534E] hover:border-[#D0C7B6]'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
                <input
                  value={clarifyAnswers[q.question] || ''}
                  onChange={(e) => setClarifyAnswers((prev) => ({ ...prev, [q.question]: e.target.value }))}
                  placeholder="Or type your own answer..."
                  className="w-full text-[11px] px-2 py-1 rounded-lg border border-[#EAE5DA] focus:outline-none focus:border-[#1C1917] text-[#1C1917] placeholder-[#A8A29E]"
                />
              </div>
            ))}
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => onSubmitClarifications(clarifyAnswers)}
                disabled={isLoading}
                className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-xl bg-[#1C1917] text-white text-[11px] font-semibold hover:bg-[#38332F] transition-all cursor-pointer disabled:opacity-50"
              >
                <Sparkles className="w-3 h-3" />
                Create with these answers
              </button>
              <button
                type="button"
                onClick={() => onSubmitClarifications(undefined)}
                disabled={isLoading}
                className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#F5F2EB] text-[#57534E] text-[11px] font-medium hover:bg-[#EAE5DA] transition-all cursor-pointer disabled:opacity-50"
              >
                <SkipForward className="w-3 h-3" />
                Skip
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FIXED-SIZE FULL-WIDTH BOTTOM TEXT BOX (Right below the content, matching reference image) */}
      <div className="pt-3 shrink-0">
        <form
          onSubmit={handleSubmit}
          className="relative bg-white rounded-2xl border border-[#E7E2D8] shadow-sm hover:border-[#D6CEC0] focus-within:border-[#1C1917] focus-within:ring-1 focus-within:ring-[#1C1917] transition-all p-3.5 pb-2.5 flex flex-col min-h-[135px]"
        >
          <textarea
            value={promptInput}
            onChange={(e) => setPromptInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask anything about your posts..."
            disabled={isLoading}
            rows={3}
            className="w-full resize-none text-sm text-[#1C1917] placeholder-[#A8A29E] bg-transparent focus:outline-none leading-relaxed"
          />

          {/* Bottom Bar inside Input Box */}
          <div className="flex items-center justify-between pt-2 border-t border-[#F5F2EB]/80 mt-auto">
            {/* Attachment Button & Quick Video Presets */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="p-1.5 rounded-lg text-[#78716C] hover:text-[#1C1917] hover:bg-[#F5F2EB] transition-colors cursor-pointer"
                title="Attach logo or reference image"
              >
                <ImageIcon className="w-4 h-4" />
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
              />

              <button
                type="button"
                onClick={() => setPromptInput('Create a 16:9 widescreen video ad for ')}
                className="text-[10px] px-2 py-0.5 rounded bg-[#F5F2EB] hover:bg-[#EAE5DA] text-slate-700 transition-colors font-medium cursor-pointer"
              >
                + 16:9 Video
              </button>
              <button
                type="button"
                onClick={() => setPromptInput('Create a 9:16 vertical viral TikTok reel for ')}
                className="text-[10px] px-2 py-0.5 rounded bg-[#F5F2EB] hover:bg-[#EAE5DA] text-slate-700 transition-colors font-medium cursor-pointer"
              >
                + 9:16 Reel
              </button>
            </div>

            {/* Submit Arrow Button */}
            <button
              type="submit"
              disabled={!promptInput.trim() || isLoading}
              className={`w-8 h-8 rounded-lg flex items-center justify-center transition-all ${
                promptInput.trim() && !isLoading
                  ? 'bg-[#1C1917] text-white hover:bg-[#38332F] shadow-sm cursor-pointer'
                  : 'bg-[#78716C] text-[#F5F2EB] opacity-90 cursor-default'
              }`}
              title="Generate / Ask"
            >
              {isLoading ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ArrowUp className="w-4 h-4 stroke-[2.5]" />
              )}
            </button>
          </div>
        </form>

        {isLoading && (
          <div className="mt-2 flex items-center gap-2 text-xs text-[#78716C] animate-pulse">
            <Sparkles className="w-3.5 h-3.5 text-[#E5A830]" />
            <span>Formulating multi-platform hooks, creatives & copy...</span>
          </div>
        )}
      </div>
    </aside>
  );
};
