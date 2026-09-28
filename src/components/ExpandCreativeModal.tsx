import React from 'react';
import { X, Download, Copy, Check } from 'lucide-react';
import { AdCreativeRenderer } from './AdCreativeRenderer';
import { VisualCreative, AdItem } from '../types/ad';

interface ExpandCreativeModalProps {
  ad: AdItem;
  isOpen: boolean;
  onClose: () => void;
}

export const ExpandCreativeModal: React.FC<ExpandCreativeModalProps> = ({
  ad,
  isOpen,
  onClose,
}) => {
  const [copied, setCopied] = React.useState(false);

  if (!isOpen) return null;

  const handleCopyHeadline = () => {
    navigator.clipboard.writeText(`${ad.visualCreative.headline}\n${ad.visualCreative.subheadline}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-2xl bg-white rounded-2xl p-6 shadow-2xl border border-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Top Bar */}
        <div className="flex items-center justify-between pb-4 mb-4 border-b border-slate-100">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Creative Banner Preview · {ad.platform.toUpperCase()}
            </h3>
            <p className="text-xs text-slate-500">
              High-resolution asset for paid social campaigns
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-slate-100 text-slate-500 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Big Creative Banner */}
        <div className="py-2">
          <AdCreativeRenderer
            creative={ad.visualCreative}
            videoCreative={ad.videoCreative}
            isExpandedView={true}
          />
        </div>

        {/* Modal Footer Controls */}
        <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="text-slate-600">
            <span>Aspect Ratio: </span>
            <span className="font-semibold text-slate-900">{ad.visualCreative.aspectRatio || '4:5'}</span>
            <span className="mx-2">·</span>
            <span>Theme: </span>
            <span className="font-semibold text-slate-900 capitalize">{ad.visualCreative.bgTheme}</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleCopyHeadline}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied' : 'Copy Headline'}</span>
            </button>
            <button
              onClick={() => {
                alert('Exporting creative asset package (SVG & high-res PNG)...');
              }}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-900 text-white hover:bg-slate-800 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download High-Res</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
