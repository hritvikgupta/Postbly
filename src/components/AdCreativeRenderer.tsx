import React, { useRef } from 'react';
import { Maximize2, Shield, AlertTriangle, MessageSquareCode, Sliders, FileText, CheckCircle2, Download, Sparkles, RefreshCw } from 'lucide-react';
import { VisualCreative, VideoCreative } from '../types/ad';
import { VideoPlayerCreative } from './VideoPlayerCreative';

interface AdCreativeRendererProps {
  creative: VisualCreative;
  videoCreative?: VideoCreative;
  onExpand?: () => void;
  onGenerateImage?: () => void;
  isGeneratingImage?: boolean;
  className?: string;
  isExpandedView?: boolean;
}

export const AdCreativeRenderer: React.FC<AdCreativeRendererProps> = ({
  creative,
  videoCreative,
  onExpand,
  onGenerateImage,
  isGeneratingImage = false,
  className = '',
  isExpandedView = false,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);

  const renderGenerateImageButton = (positionClass: string) =>
    onGenerateImage ? (
      <button
        onClick={(e) => {
          e.stopPropagation();
          onGenerateImage();
        }}
        disabled={isGeneratingImage}
        className={`${positionClass} flex items-center gap-1 px-2 py-1 rounded-full bg-[#1C1917]/85 text-white text-[9.5px] font-semibold backdrop-blur-sm hover:bg-[#1C1917] shadow transition-all cursor-pointer disabled:opacity-70 z-30`}
        title="Generate an AI image visual for this ad"
      >
        {isGeneratingImage ? (
          <RefreshCw className="w-2.5 h-2.5 animate-spin" />
        ) : (
          <Sparkles className="w-2.5 h-2.5" />
        )}
        <span>{isGeneratingImage ? 'Generating…' : creative.customImageUrl ? 'Regenerate image' : 'Generate image'}</span>
      </button>
    ) : null;

  // If this ad has a video creative
  if (videoCreative) {
    return (
      <VideoPlayerCreative
        video={videoCreative}
        visualCreative={creative}
        aspectRatio={videoCreative.aspectRatio}
        onExpand={onExpand}
        className={className}
      />
    );
  }

  // If user uploaded a custom image
  if (creative.customImageUrl) {
    return (
      <div className={`relative overflow-hidden rounded-xl bg-slate-900 group ${className}`}>
        <img
          src={creative.customImageUrl}
          alt={creative.headline}
          className="w-full h-full object-cover"
          referrerPolicy="no-referrer"
        />
        {renderGenerateImageButton('absolute top-2.5 left-2.5')}
        {onExpand && (
          <button
            onClick={onExpand}
            className="absolute top-2.5 right-2.5 p-1.5 rounded-full bg-white/85 text-slate-800 backdrop-blur-sm opacity-90 hover:opacity-100 hover:bg-white shadow transition-all cursor-pointer"
            title="Expand creative"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    );
  }

  // Color theme mapping
  const themeStyles = {
    crimson: {
      accent: '#DC2626',
      subAccent: '#F43F5E',
      badgeBg: 'bg-rose-50 text-rose-700 border-rose-200',
      badgeNum: 'bg-rose-600 text-white',
      gradientBottom: 'from-rose-900/30 via-rose-600/10 to-transparent',
      centerCircleBg: 'bg-rose-100 border-rose-300 text-rose-600',
      arrowStroke: '#E11D48',
    },
    emerald: {
      accent: '#059669',
      subAccent: '#10B981',
      badgeBg: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      badgeNum: 'bg-emerald-700 text-white',
      gradientBottom: 'from-emerald-900/30 via-emerald-600/10 to-transparent',
      centerCircleBg: 'bg-emerald-100 border-emerald-300 text-emerald-700',
      arrowStroke: '#059669',
    },
    'warm-amber': {
      accent: '#D97706',
      subAccent: '#F59E0B',
      badgeBg: 'bg-amber-50 text-amber-800 border-amber-200',
      badgeNum: 'bg-amber-700 text-white',
      gradientBottom: 'from-amber-900/30 via-amber-600/10 to-transparent',
      centerCircleBg: 'bg-amber-100 border-amber-300 text-amber-700',
      arrowStroke: '#D97706',
    },
    slate: {
      accent: '#0284C7',
      subAccent: '#38BDF8',
      badgeBg: 'bg-sky-50 text-sky-800 border-sky-200',
      badgeNum: 'bg-sky-700 text-white',
      gradientBottom: 'from-sky-900/30 via-sky-600/10 to-transparent',
      centerCircleBg: 'bg-sky-100 border-sky-300 text-sky-700',
      arrowStroke: '#0284C7',
    },
    dark: {
      accent: '#E11D48',
      subAccent: '#FB7185',
      badgeBg: 'bg-slate-800 text-slate-200 border-slate-700',
      badgeNum: 'bg-rose-600 text-white',
      gradientBottom: 'from-slate-950 via-slate-900 to-transparent',
      centerCircleBg: 'bg-slate-800 border-slate-700 text-rose-400',
      arrowStroke: '#FB7185',
    },
    light: {
      accent: '#2563EB',
      subAccent: '#60A5FA',
      badgeBg: 'bg-blue-50 text-blue-700 border-blue-200',
      badgeNum: 'bg-blue-600 text-white',
      gradientBottom: 'from-blue-900/20 via-blue-500/10 to-transparent',
      centerCircleBg: 'bg-blue-50 border-blue-200 text-blue-600',
      arrowStroke: '#2563EB',
    },
  }[creative.bgTheme || 'crimson'];

  const steps = creative.stepsOrFeatures && creative.stepsOrFeatures.length >= 3
    ? creative.stepsOrFeatures
    : [
        { num: '1', label: 'BEFORE RELEASE', detail: 'Assembled agent attacked: 11,204 adversarial cases per run.' },
        { num: '2', label: 'INPUT BOUNDARY', detail: 'Every incoming message scored before the model reads it.' },
        { num: '3', label: 'EVERY ACTION', detail: 'Policies deny, approve, warn, or log at four defined points.' },
        { num: '4', label: 'AFTER CLOSURE', detail: 'Sessions recorded, violations raised per span, recurring intents surfaced.' },
      ];

  const stepIcons = [
    <AlertTriangle key="1" className="w-3 h-3" />,
    <MessageSquareCode key="2" className="w-3 h-3" />,
    <Sliders key="3" className="w-3 h-3" />,
    <FileText key="4" className="w-3 h-3" />,
  ];

  return (
    <div
      ref={containerRef}
      className={`relative w-full overflow-hidden rounded-xl bg-white border border-[#E7E3DA] select-none ${className}`}
      style={{
        background: creative.bgTheme === 'dark'
          ? 'linear-gradient(180deg, #0F172A 0%, #090D16 100%)'
          : 'linear-gradient(180deg, #FFFFFF 0%, #FAFAF8 60%, #F5F1EA 100%)',
      }}
    >
      {/* Top Banner Expand Icon */}
      {onExpand && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            onExpand();
          }}
          className="absolute top-2 right-2 z-20 p-1.5 rounded-full bg-white/90 hover:bg-white text-slate-700 shadow-xs border border-slate-200/60 transition-all cursor-pointer"
          title="Expand creative banner"
        >
          <Maximize2 className="w-3 h-3" />
        </button>
      )}

      {renderGenerateImageButton('absolute top-2 left-2')}

      {/* Creative Header - Compact height */}
      <div className="pt-3 px-3.5 pb-1 text-left relative z-10">
        <h2 className="text-sm sm:text-base font-bold tracking-tight text-slate-900 leading-snug line-clamp-1">
          {creative.headline}
        </h2>
        {creative.subheadline && (
          <p
            className="text-xs sm:text-sm font-bold leading-snug line-clamp-1 mt-0.5"
            style={{ color: themeStyles.accent }}
          >
            {creative.subheadline}
          </p>
        )}
      </div>

      {/* Center Cyclical Policy / Workflow Diagram - Calibrated Height */}
      <div className="relative py-2 px-2 flex items-center justify-center min-h-[190px] max-h-[220px] z-10">
        {/* SVG Curved Arrows Background */}
        <svg
          className="absolute inset-0 w-full h-full pointer-events-none"
          viewBox="0 0 400 220"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <marker
              id={`arrowhead-${creative.bgTheme}`}
              markerWidth="5"
              markerHeight="5"
              refX="4"
              refY="2.5"
              orient="auto"
            >
              <polygon points="0 0, 5 2.5, 0 5" fill={themeStyles.arrowStroke} />
            </marker>
          </defs>

          {/* Curved clockwise path from Top to Right */}
          <path
            d="M 230 45 C 280 45, 305 70, 310 88"
            stroke={themeStyles.arrowStroke}
            strokeWidth="1.5"
            strokeDasharray="4 3"
            markerEnd={`url(#arrowhead-${creative.bgTheme})`}
            opacity="0.8"
          />

          {/* Curved path from Right to Bottom */}
          <path
            d="M 310 135 C 300 155, 275 175, 235 178"
            stroke={themeStyles.arrowStroke}
            strokeWidth="1.5"
            strokeDasharray="4 3"
            markerEnd={`url(#arrowhead-${creative.bgTheme})`}
            opacity="0.8"
          />

          {/* Curved path from Bottom to Left */}
          <path
            d="M 165 178 C 125 175, 100 155, 90 135"
            stroke={themeStyles.arrowStroke}
            strokeWidth="1.5"
            strokeDasharray="4 3"
            markerEnd={`url(#arrowhead-${creative.bgTheme})`}
            opacity="0.8"
          />

          {/* Curved path from Left to Top */}
          <path
            d="M 90 88 C 95 70, 125 45, 165 45"
            stroke={themeStyles.arrowStroke}
            strokeWidth="1.5"
            strokeDasharray="4 3"
            markerEnd={`url(#arrowhead-${creative.bgTheme})`}
            opacity="0.8"
          />
        </svg>

        {/* Center Shield / Policy Emblem */}
        <div
          className="relative z-10 w-10 h-10 rounded-full flex items-center justify-center border-2 shadow-xs transition-transform hover:scale-105 duration-200"
          style={{
            backgroundColor: creative.bgTheme === 'dark' ? '#1E293B' : '#FEF2F2',
            borderColor: themeStyles.accent,
            color: themeStyles.accent,
          }}
        >
          <div className="w-7 h-7 rounded-full flex items-center justify-center bg-rose-500/10">
            <Shield className="w-4 h-4 stroke-[2.2]" style={{ color: themeStyles.accent }} />
          </div>
        </div>

        {/* Card 1: Top (BEFORE RELEASE) */}
        {steps[0] && (
          <div className="absolute top-0.5 left-1/2 -translate-x-1/2 w-[150px] sm:w-[160px] bg-white/95 rounded-md p-1.5 shadow-2xs border border-slate-200/90 text-left z-20">
            <div className="flex items-center gap-1 mb-0.5">
              <span className={`px-1 py-0.1 rounded text-[8px] font-bold tracking-wider ${themeStyles.badgeNum}`}>
                {steps[0].num}
              </span>
              <span className="text-[9px] font-semibold text-slate-700 tracking-wider truncate">
                {steps[0].label}
              </span>
            </div>
            <p className="text-[9px] leading-tight text-slate-600 line-clamp-1">
              {steps[0].detail}
            </p>
          </div>
        )}

        {/* Card 2: Right (INPUT BOUNDARY) */}
        {steps[1] && (
          <div className="absolute top-1/2 -translate-y-1/2 right-0.5 w-[120px] sm:w-[130px] bg-white/95 rounded-md p-1.5 shadow-2xs border border-slate-200/90 text-left z-20">
            <div className="flex items-center gap-1 mb-0.5">
              <span className={`px-1 py-0.1 rounded text-[8px] font-bold tracking-wider ${themeStyles.badgeNum}`}>
                {steps[1].num}
              </span>
              <span className="text-[9px] font-semibold text-slate-700 tracking-wider truncate">
                {steps[1].label}
              </span>
            </div>
            <p className="text-[9px] leading-tight text-slate-600 line-clamp-2">
              {steps[1].detail}
            </p>
          </div>
        )}

        {/* Card 3: Bottom (EVERY ACTION) */}
        {steps[2] && (
          <div className="absolute bottom-0.5 left-1/2 -translate-x-1/2 w-[150px] sm:w-[160px] bg-white/95 rounded-md p-1.5 shadow-2xs border border-slate-200/90 text-left z-20">
            <div className="flex items-center gap-1 mb-0.5">
              <span className={`px-1 py-0.1 rounded text-[8px] font-bold tracking-wider ${themeStyles.badgeNum}`}>
                {steps[2].num}
              </span>
              <span className="text-[9px] font-semibold text-slate-700 tracking-wider truncate">
                {steps[2].label}
              </span>
            </div>
            <p className="text-[9px] leading-tight text-slate-600 line-clamp-1">
              {steps[2].detail}
            </p>
          </div>
        )}

        {/* Card 4: Left (AFTER CLOSURE) */}
        {steps[3] && (
          <div className="absolute top-1/2 -translate-y-1/2 left-0.5 w-[120px] sm:w-[130px] bg-white/95 rounded-md p-1.5 shadow-2xs border border-slate-200/90 text-left z-20">
            <div className="flex items-center gap-1 mb-0.5">
              <span className={`px-1 py-0.1 rounded text-[8px] font-bold tracking-wider ${themeStyles.badgeNum}`}>
                {steps[3].num}
              </span>
              <span className="text-[9px] font-semibold text-slate-700 tracking-wider truncate">
                {steps[3].label}
              </span>
            </div>
            <p className="text-[9px] leading-tight text-slate-600 line-clamp-2">
              {steps[3].detail}
            </p>
          </div>
        )}
      </div>

      {/* Bottom Wave Texture - Slim footer */}
      <div className="relative h-6 w-full overflow-hidden pointer-events-none">
        <svg
          className="absolute bottom-0 left-0 w-full h-full"
          preserveAspectRatio="none"
          viewBox="0 0 600 60"
          fill="none"
        >
          <path
            d="M 0 60 L 0 35 C 100 20, 180 40, 270 25 C 360 10, 480 35, 600 20 L 600 60 Z"
            fill={themeStyles.accent}
            opacity="0.16"
          />
          <path
            d="M 0 60 L 0 45 C 120 35, 240 50, 380 35 C 490 20, 540 30, 600 25 L 600 60 Z"
            fill={themeStyles.subAccent}
            opacity="0.22"
          />
        </svg>
      </div>
    </div>
  );
};
