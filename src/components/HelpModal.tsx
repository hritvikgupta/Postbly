import React from 'react';
import { X, Sparkles, CheckCircle2, Sliders, Layers, RefreshCw, Upload, HelpCircle } from 'lucide-react';

interface HelpModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const HelpModal: React.FC<HelpModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-lg bg-white rounded-2xl p-6 sm:p-7 shadow-2xl border border-slate-200 text-left"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-[#E5A830]/20 text-[#B45309] flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
            <h3 className="text-base font-bold text-slate-900">
              What You Can Do on Native AI
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-slate-100 text-slate-500 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="py-4 space-y-3.5 text-xs text-slate-600 leading-relaxed">
          <div className="flex items-start gap-3">
            <div className="w-6 h-6 rounded-md bg-slate-100 text-slate-700 flex items-center justify-center shrink-0 mt-0.5">
              <RefreshCw className="w-3.5 h-3.5" />
            </div>
            <div>
              <span className="font-bold text-slate-900 block">Natural Language ChatGPT Prompts:</span>
              Type anything like "Make an ad for a boutique matcha bar" or "Refine for enterprise CTOs with a 20% discount offer". The AI will generate tailored hooks and copy.
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="w-6 h-6 rounded-md bg-slate-100 text-slate-700 flex items-center justify-center shrink-0 mt-0.5">
              <Sliders className="w-3.5 h-3.5" />
            </div>
            <div>
              <span className="font-bold text-slate-900 block">Complete Inline Editing:</span>
              Click the <strong className="text-slate-900">Edit</strong> button on any card to change headlines, body text, colors, diagram stages, or CTA buttons.
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="w-6 h-6 rounded-md bg-slate-100 text-slate-700 flex items-center justify-center shrink-0 mt-0.5">
              <Upload className="w-3.5 h-3.5" />
            </div>
            <div>
              <span className="font-bold text-slate-900 block">Upload Your Own Assets:</span>
              Use the image icon in the prompt bar or in the Edit modal to upload your product photography or logo directly onto the ad preview.
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="w-6 h-6 rounded-md bg-slate-100 text-slate-700 flex items-center justify-center shrink-0 mt-0.5">
              <Layers className="w-3.5 h-3.5" />
            </div>
            <div>
              <span className="font-bold text-slate-900 block">Multi-Platform Adaptation:</span>
              Seamlessly switch between LinkedIn, Instagram, X (Twitter), Facebook, and TikTok formats with custom layout rules and character lengths.
            </div>
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 flex items-center justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors"
          >
            Got it, thanks!
          </button>
        </div>
      </div>
    </div>
  );
};
