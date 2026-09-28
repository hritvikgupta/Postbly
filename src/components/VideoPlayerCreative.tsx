import React, { useState, useEffect } from 'react';
import { Play, Pause, Volume2, VolumeX, Maximize2, Music, Sparkles } from 'lucide-react';
import { VideoCreative, VisualCreative } from '../types/ad';

interface VideoPlayerCreativeProps {
  video: VideoCreative;
  visualCreative: VisualCreative;
  aspectRatio?: '16:9' | '9:16';
  onExpand?: () => void;
  className?: string;
}

export const VideoPlayerCreative: React.FC<VideoPlayerCreativeProps> = ({
  video,
  visualCreative,
  aspectRatio = '16:9',
  onExpand,
  className = '',
}) => {
  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);

  const duration = video.durationSeconds || 15;
  const isVertical = aspectRatio === '9:16';

  // Playback timer ticker
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (isPlaying) {
      interval = setInterval(() => {
        setCurrentTime((prev) => {
          if (prev >= duration) {
            return 0; // Loop playback smoothly
          }
          return Number((prev + 0.1).toFixed(1));
        });
      }, 100);
    }
    return () => clearInterval(interval);
  }, [isPlaying, duration]);

  // Find active caption
  const activeCaption = [...video.captions]
    .reverse()
    .find((c) => currentTime >= c.time);

  const themeColors = {
    crimson: {
      bg: 'bg-gradient-to-br from-rose-950 via-neutral-950 to-stone-950',
      accent: '#DC2626',
      badge: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
      glow: 'shadow-rose-900/30',
      wave: '#F43F5E',
    },
    emerald: {
      bg: 'bg-gradient-to-br from-emerald-950 via-slate-950 to-stone-950',
      accent: '#059669',
      badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
      glow: 'shadow-emerald-900/30',
      wave: '#10B981',
    },
    'warm-amber': {
      bg: 'bg-gradient-to-br from-amber-950 via-stone-950 to-neutral-950',
      accent: '#D97706',
      badge: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
      glow: 'shadow-amber-900/30',
      wave: '#F59E0B',
    },
    slate: {
      bg: 'bg-gradient-to-br from-slate-900 via-sky-950 to-slate-950',
      accent: '#0284C7',
      badge: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
      glow: 'shadow-sky-900/30',
      wave: '#38BDF8',
    },
    dark: {
      bg: 'bg-gradient-to-br from-neutral-900 via-stone-950 to-black',
      accent: '#E11D48',
      badge: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
      glow: 'shadow-rose-900/30',
      wave: '#FB7185',
    },
    light: {
      bg: 'bg-gradient-to-br from-slate-900 via-blue-950 to-neutral-950',
      accent: '#2563EB',
      badge: 'bg-blue-500/20 text-blue-300 border-blue-500/40',
      glow: 'shadow-blue-900/30',
      wave: '#60A5FA',
    },
  }[visualCreative.bgTheme || 'crimson'];

  return (
    <div
      className={`relative w-full rounded-xl overflow-hidden shadow-lg border border-slate-800 select-none group text-white ${
        themeColors.bg
      } ${isVertical ? 'aspect-[9/14] max-h-[300px] max-w-[195px] mx-auto' : 'aspect-[16/9] max-h-[260px]'} ${className}`}
      onClick={() => setIsPlaying(!isPlaying)}
    >
      {/* Top Overlay Badge & Duration */}
      <div className="absolute top-2 left-2.5 right-2.5 flex items-center justify-between z-20 pointer-events-auto">
        <div className="flex items-center gap-1.5">
          <span
            className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider border backdrop-blur-md ${themeColors.badge}`}
          >
            {video.badgeTag || (isVertical ? '9:16 REEL' : '16:9 VIDEO')}
          </span>
          <span className="flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-black/50 text-[9px] font-mono backdrop-blur-md text-slate-300">
            <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
            LIVE
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            onClick={(e) => {
              e.stopPropagation();
              setIsMuted(!isMuted);
            }}
            className="p-1 rounded-full bg-black/60 hover:bg-black/80 text-white backdrop-blur-md transition-all cursor-pointer"
            title={isMuted ? 'Unmute' : 'Mute'}
          >
            {isMuted ? <VolumeX className="w-2.5 h-2.5" /> : <Volume2 className="w-2.5 h-2.5" />}
          </button>
          {onExpand && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onExpand();
              }}
              className="p-1 rounded-full bg-black/60 hover:bg-black/80 text-white backdrop-blur-md transition-all cursor-pointer"
              title="Fullscreen / Expand"
            >
              <Maximize2 className="w-2.5 h-2.5" />
            </button>
          )}
        </div>
      </div>

      {/* Main Animated Stage Area */}
      <div className="absolute inset-0 flex flex-col items-center justify-center p-3 text-center">
        {/* Animated Soundwave & Visual Pulses */}
        <div className="flex items-end justify-center gap-1 h-10 mb-2 pointer-events-none">
          {[0.6, 1.2, 0.4, 1.8, 0.9, 1.5, 0.7, 1.1, 0.5, 1.3].map((heightScale, i) => (
            <div
              key={i}
              className="w-1 rounded-full transition-all duration-150"
              style={{
                backgroundColor: themeColors.wave,
                height: isPlaying ? `${Math.max(6, Math.sin(currentTime * 4 + i) * 16 * heightScale + 18)}px` : '6px',
                opacity: isPlaying ? 0.85 : 0.35,
              }}
            />
          ))}
        </div>

        {/* Dynamic Title / Hook */}
        <h3 className="text-xs sm:text-sm font-extrabold tracking-tight px-2 leading-tight drop-shadow max-w-[90%] line-clamp-2">
          {video.title || visualCreative.headline}
        </h3>

        {/* Live Synchronized Closed Captions / Subtitles Pill */}
        <div className="mt-2 max-w-[92%] z-10 transition-all">
          <div className="inline-block bg-black/80 backdrop-blur-md px-2.5 py-1 rounded-md border border-white/20 shadow-md">
            <span className="text-[10px] sm:text-[11px] font-bold tracking-wide text-yellow-300 leading-tight">
              "{activeCaption?.text || video.captions[0]?.text || 'Tap play to view creative walkthrough'}"
            </span>
          </div>
        </div>

        {/* Music Attribution ticker */}
        {video.soundtrackTitle && (
          <div className="absolute bottom-9 left-2.5 flex items-center gap-1 text-[9px] text-slate-400 bg-black/40 px-1.5 py-0.5 rounded backdrop-blur-xs">
            <Music className="w-2.5 h-2.5 text-yellow-400 animate-spin" />
            <span className="truncate max-w-[120px]">{video.soundtrackTitle}</span>
          </div>
        )}
      </div>

      {/* Big Play / Pause Overlay Button when paused */}
      {!isPlaying && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/35 backdrop-blur-[1px] z-25 cursor-pointer">
          <div className="w-10 h-10 rounded-full bg-white/90 text-slate-900 flex items-center justify-center shadow-lg transition-transform hover:scale-110">
            <Play className="w-4 h-4 fill-slate-900 ml-0.5" />
          </div>
        </div>
      )}

      {/* Bottom Timeline Scrubber & Controller */}
      <div
        className="absolute bottom-0 left-0 right-0 p-2 bg-gradient-to-t from-black/90 via-black/50 to-transparent z-20 pointer-events-auto flex flex-col gap-1"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 text-[9px] text-slate-300 font-mono">
          <button
            onClick={() => setIsPlaying(!isPlaying)}
            className="text-white hover:text-yellow-400 transition-colors cursor-pointer"
          >
            {isPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3 fill-current" />}
          </button>

          {/* Progress bar */}
          <div
            className="flex-1 h-1 bg-white/20 rounded-full overflow-hidden cursor-pointer relative"
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const pos = (e.clientX - rect.left) / rect.width;
              setCurrentTime(Number((pos * duration).toFixed(1)));
            }}
          >
            <div
              className="h-full bg-yellow-400 transition-all duration-75"
              style={{ width: `${(currentTime / duration) * 100}%` }}
            />
          </div>

          <span>
            {Math.floor(currentTime)}s / {duration}s
          </span>
        </div>
      </div>
    </div>
  );
};
