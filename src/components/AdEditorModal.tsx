import React, { useState } from 'react';
import { X, Upload, Check, Palette, Sparkles, Sliders } from 'lucide-react';
import { AdItem, VisualCreative } from '../types/ad';

interface AdEditorModalProps {
  ad: AdItem;
  isOpen: boolean;
  onClose: () => void;
  onSave: (updatedAd: AdItem) => void;
}

export const AdEditorModal: React.FC<AdEditorModalProps> = ({
  ad,
  isOpen,
  onClose,
  onSave,
}) => {
  const [headline, setHeadline] = useState(ad.visualCreative.headline);
  const [subheadline, setSubheadline] = useState(ad.visualCreative.subheadline);
  const [primaryText, setPrimaryText] = useState(ad.copy.primaryText);
  const [callToAction, setCallToAction] = useState(ad.copy.callToAction);
  const [authorName, setAuthorName] = useState(ad.author.name);
  const [bgTheme, setBgTheme] = useState<VisualCreative['bgTheme']>(ad.visualCreative.bgTheme || 'crimson');
  const [customImageUrl, setCustomImageUrl] = useState<string>(ad.visualCreative.customImageUrl || '');

  // Step details
  const [steps, setSteps] = useState(
    ad.visualCreative.stepsOrFeatures || [
      { num: '1', label: 'BEFORE RELEASE', detail: 'Assembled agent attacked: 11,204 adversarial cases.' },
      { num: '2', label: 'INPUT BOUNDARY', detail: 'Every incoming message scored before model reads it.' },
      { num: '3', label: 'EVERY ACTION', detail: 'Policies deny, approve, warn, or log.' },
      { num: '4', label: 'AFTER CLOSURE', detail: 'Sessions recorded, violations raised per span.' },
    ]
  );

  if (!isOpen) return null;

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setCustomImageUrl(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleStepChange = (index: number, field: 'label' | 'detail', value: string) => {
    const updated = [...steps];
    updated[index] = { ...updated[index], [field]: value };
    setSteps(updated);
  };

  const handleSave = () => {
    const updatedAd: AdItem = {
      ...ad,
      author: {
        ...ad.author,
        name: authorName,
      },
      copy: {
        ...ad.copy,
        primaryText,
        callToAction,
      },
      visualCreative: {
        ...ad.visualCreative,
        headline,
        subheadline,
        bgTheme,
        stepsOrFeatures: steps,
        customImageUrl: customImageUrl || undefined,
      },
    };
    onSave(updatedAd);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm overflow-y-auto animate-fade-in"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-xl bg-white rounded-2xl p-6 shadow-2xl border border-slate-200 my-8"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-4 mb-4 border-b border-slate-100">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Customize Ad & Visual Creative
            </h3>
            <p className="text-xs text-slate-500">
              Modify copy, design diagram stages, or upload your own creative
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-slate-100 text-slate-500 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Form */}
        <div className="space-y-4 max-h-[70vh] overflow-y-auto pr-1">
          {/* Headline & Subheadline */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Visual Banner Headline
            </label>
            <input
              type="text"
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Subheadline / Highlight Punchline
            </label>
            <input
              type="text"
              value={subheadline}
              onChange={(e) => setSubheadline(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>

          {/* Primary Post Copy */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Post Body / Primary Caption
            </label>
            <textarea
              rows={3}
              value={primaryText}
              onChange={(e) => setPrimaryText(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>

          {/* CTA & Author */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Call to Action (CTA)
              </label>
              <input
                type="text"
                value={callToAction}
                onChange={(e) => setCallToAction(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Brand / Author Name
              </label>
              <input
                type="text"
                value={authorName}
                onChange={(e) => setAuthorName(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>
          </div>

          {/* Color Scheme Picker */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2 flex items-center gap-1.5">
              <Palette className="w-3.5 h-3.5" />
              <span>Color Palette Theme</span>
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'crimson', label: 'Ruby / Crimson', dot: 'bg-rose-600' },
                { id: 'emerald', label: 'Emerald Botanical', dot: 'bg-emerald-600' },
                { id: 'warm-amber', label: 'Warm Amber', dot: 'bg-amber-600' },
                { id: 'slate', label: 'Tech Slate / Cyan', dot: 'bg-sky-600' },
                { id: 'dark', label: 'Obsidian Dark', dot: 'bg-slate-900' },
                { id: 'light', label: 'Clean Cobalt', dot: 'bg-blue-600' },
              ].map((theme) => (
                <button
                  key={theme.id}
                  type="button"
                  onClick={() => setBgTheme(theme.id as any)}
                  className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-medium transition-all ${
                    bgTheme === theme.id
                      ? 'border-slate-900 bg-slate-50 text-slate-900 ring-1 ring-slate-900'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <span className={`w-3 h-3 rounded-full ${theme.dot}`} />
                  <span className="truncate">{theme.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Diagram Stages Editing */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2 flex items-center gap-1.5">
              <Sliders className="w-3.5 h-3.5" />
              <span>Diagram Stages / Feature Nodes (4 Steps)</span>
            </label>
            <div className="space-y-2">
              {steps.map((st, i) => (
                <div key={i} className="p-2.5 rounded-lg border border-slate-200 bg-slate-50/60 flex flex-col gap-1.5">
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded flex items-center justify-center bg-slate-200 text-slate-800 text-[10px] font-bold">
                      {st.num}
                    </span>
                    <input
                      type="text"
                      value={st.label}
                      onChange={(e) => handleStepChange(i, 'label', e.target.value)}
                      placeholder="Stage Title"
                      className="flex-1 px-2 py-1 text-xs font-medium rounded border border-slate-300 bg-white"
                    />
                  </div>
                  <input
                    type="text"
                    value={st.detail}
                    onChange={(e) => handleStepChange(i, 'detail', e.target.value)}
                    placeholder="Brief explanation"
                    className="w-full px-2 py-1 text-xs text-slate-600 rounded border border-slate-300 bg-white"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Custom Image Upload */}
          <div className="pt-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Or Upload Custom Ad Asset Image
            </label>
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-2 px-3 py-2 rounded-lg border border-dashed border-slate-300 hover:border-slate-400 bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer">
                <Upload className="w-4 h-4 text-slate-500" />
                <span>Choose Image (JPG, PNG)</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
              {customImageUrl && (
                <button
                  type="button"
                  onClick={() => setCustomImageUrl('')}
                  className="text-xs text-rose-600 hover:underline"
                >
                  Remove custom image
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg shadow-sm transition-colors"
          >
            <Check className="w-3.5 h-3.5" />
            <span>Apply Changes</span>
          </button>
        </div>
      </div>
    </div>
  );
};
