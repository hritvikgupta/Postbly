import React, { useState } from 'react';
import {
  Edit3,
  ThumbsUp,
  MessageSquare,
  Repeat2,
  Send,
  ChevronLeft,
  ChevronRight,
  Check,
  Globe,
  Film,
  Play,
} from 'lucide-react';
import { AdItem, PlatformType } from '../types/ad';
import { AdCreativeRenderer } from './AdCreativeRenderer';

interface CenterDeckStageProps {
  ads: AdItem[];
  currentIndex: number;
  onSelectIndex: (index: number) => void;
  onEditAd: (ad: AdItem) => void;
  onExpandCreative: (ad: AdItem) => void;
  onGenerateImage: (ad: AdItem) => void;
  generatingImages: Record<string, boolean>;
  activePlatform: PlatformType;
  onSelectPlatform: (platform: PlatformType) => void;
  activeMediaTypeFilter: 'all' | 'graphic' | 'video-16-9' | 'video-9-16';
  onSelectMediaTypeFilter: (filter: 'all' | 'graphic' | 'video-16-9' | 'video-9-16') => void;
}

export const CenterDeckStage: React.FC<CenterDeckStageProps> = ({
  ads,
  currentIndex,
  onSelectIndex,
  onEditAd,
  onExpandCreative,
  onGenerateImage,
  generatingImages,
  activePlatform,
  onSelectPlatform,
  activeMediaTypeFilter,
  onSelectMediaTypeFilter,
}) => {
  const [showFullCopy, setShowFullCopy] = useState(false);
  const [hasLiked, setHasLiked] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const currentAd = ads[currentIndex] || ads[0];

  const handleNext = () => {
    onSelectIndex((currentIndex + 1) % ads.length);
    setShowFullCopy(false);
  };

  const handlePrev = () => {
    onSelectIndex((currentIndex - 1 + ads.length) % ads.length);
    setShowFullCopy(false);
  };

  const handleLike = () => {
    setHasLiked(!hasLiked);
  };

  const handleShare = () => {
    navigator.clipboard.writeText(
      `${currentAd.copy.headline}\n\n${currentAd.copy.primaryText}\n\n${currentAd.copy.hashtags.join(' ')}`
    );
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  if (!currentAd) return null;

  const isVideo = currentAd.mediaType?.startsWith('video') || !!currentAd.videoCreative;
  const isVerticalVideo = currentAd.mediaType === 'video-9-16' || currentAd.videoCreative?.aspectRatio === '9:16';

  return (
    <div className="w-full h-full flex flex-col items-center justify-between p-3 sm:p-4 select-none overflow-hidden max-w-[500px] mx-auto">
      {/* Top Bar: Platform tabs & Carousel Counters */}
      <div className="w-full flex items-center justify-between px-1 gap-2 text-xs text-[#78716C] shrink-0 mb-1">
        {/* Platform tabs */}
        <div className="flex items-center gap-0.5 bg-[#EFECE3] p-1 rounded-xl border border-[#E4DECFA0]">
          {(['linkedin', 'instagram', 'x', 'facebook', 'tiktok'] as PlatformType[]).map((p) => {
            const isActive = currentAd.platform === p;
            return (
              <button
                key={p}
                onClick={() => {
                  const matchedIdx = ads.findIndex((a) => a.platform === p);
                  if (matchedIdx !== -1) {
                    onSelectIndex(matchedIdx);
                  }
                  onSelectPlatform(p);
                }}
                className={`px-2 py-0.5 rounded-lg font-medium capitalize transition-all whitespace-nowrap cursor-pointer text-[11px] ${
                  isActive
                    ? 'bg-white text-[#1C1917] shadow-xs'
                    : 'text-[#78716C] hover:text-[#1C1917]'
                }`}
              >
                {p === 'x' ? 'X' : p}
              </button>
            );
          })}
        </div>

        {/* Carousel Prev/Next Counters */}
        <div className="flex items-center gap-1 bg-[#EFECE3]/80 px-2 py-0.5 rounded-xl border border-[#E4DECFA0]">
          <button
            onClick={handlePrev}
            className="p-0.5 rounded hover:bg-white text-[#78716C] hover:text-[#1C1917] transition-colors cursor-pointer"
            title="Previous Ad (←)"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <span className="font-medium text-[#1C1917] px-1 text-[11px]">
            {currentIndex + 1} / {ads.length}
          </span>
          <button
            onClick={handleNext}
            className="p-0.5 rounded hover:bg-white text-[#78716C] hover:text-[#1C1917] transition-colors cursor-pointer"
            title="Next Ad (→)"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* The Tactile Stack Container (fits cleanly inside the viewport without scroll) */}
      <div className="relative w-full shrink min-h-0 my-auto">
        {/* Underlayer Card 2 */}
        <div className="absolute inset-0 translate-x-2 translate-y-2 bg-[#E7E2D6] rounded-[20px] shadow-deck-under-2 pointer-events-none rotate-[1.5deg] opacity-70" />

        {/* Underlayer Card 1 */}
        <div className="absolute inset-0 translate-x-1 translate-y-1 bg-[#F2EDE2] rounded-[20px] shadow-deck-under-1 pointer-events-none rotate-[0.6deg] opacity-90" />

        {/* Top Active Card */}
        <div className="relative w-full bg-white rounded-[20px] shadow-deck border border-[#EAE6DE] overflow-hidden text-left z-10">
          {/* Card Top Header */}
          <div className="px-3.5 py-2 flex items-start justify-between border-b border-slate-50">
            <div className="flex items-center gap-2.5">
              {/* Avatar */}
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center text-white font-bold text-xs shadow-xs shrink-0 ${
                  currentAd.author.avatarColor || 'bg-blue-600'
                }`}
              >
                {currentAd.author.avatarInitials}
              </div>

              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-slate-900 leading-tight">
                    {currentAd.author.name}
                  </span>
                  {currentAd.author.badge && (
                    <span className="text-[10px] text-slate-500">
                      • {currentAd.author.badge}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1 text-[10px] text-slate-500">
                  <span>{currentAd.engagement.timeAgo}</span>
                  <span>•</span>
                  {isVideo ? (
                    <span className="flex items-center gap-0.5 font-semibold text-rose-600 bg-rose-50 px-1 rounded text-[9px]">
                      <Film className="w-2.5 h-2.5" />
                      {isVerticalVideo ? '9:16 Reel' : '16:9 Video'}
                    </span>
                  ) : (
                    <span className="flex items-center gap-0.5">
                      <Globe className="w-2.5 h-2.5 text-slate-400" />
                      Public Feed
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Edit Button */}
            <button
              onClick={() => onEditAd(currentAd)}
              className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#64748B] hover:bg-[#475569] active:scale-95 text-white text-[11px] font-semibold shadow-xs transition-all cursor-pointer"
            >
              <Edit3 className="w-3 h-3 stroke-[2.2]" />
              <span>Edit</span>
            </button>
          </div>

          {/* Ad Post Body Hook */}
          <div className="px-3.5 py-1.5 text-[11.5px] leading-tight text-slate-800">
            <p className="line-clamp-2">
              {currentAd.copy.hook || currentAd.copy.primaryText}
            </p>
          </div>

          {/* Creative Stage: Graphic Banner OR Animated Video Player */}
          <div className="px-2.5 pb-1">
            <AdCreativeRenderer
              creative={currentAd.visualCreative}
              videoCreative={currentAd.videoCreative}
              onExpand={() => onExpandCreative(currentAd)}
              onGenerateImage={() => onGenerateImage(currentAd)}
              isGeneratingImage={!!generatingImages[currentAd.id]}
            />
          </div>

          {/* Engagement Count Bar */}
          <div className="px-3.5 py-1.5 flex items-center justify-between border-t border-b border-slate-100 text-[10px] text-slate-500">
            <div className="flex items-center gap-1">
              <span className="text-[10px]">👍 ❤️</span>
              <span className="text-slate-600 font-medium">
                {currentAd.engagement.likesCount.toLocaleString()}
              </span>
            </div>

            <div className="text-[10px] text-slate-500">
              <span>{currentAd.engagement.commentsCount} comments</span>
              <span className="mx-1">•</span>
              <span>{currentAd.engagement.sharesCount} reposts</span>
            </div>
          </div>

          {/* Social Action Buttons */}
          <div className="px-2 py-1 flex items-center justify-between text-[11px] text-slate-600 font-semibold">
            <button
              onClick={handleLike}
              className={`flex items-center gap-1 px-2.5 py-1 rounded hover:bg-slate-100 transition-colors cursor-pointer ${
                hasLiked ? 'text-blue-600' : 'text-slate-600'
              }`}
            >
              <ThumbsUp className={`w-3 h-3 ${hasLiked ? 'fill-blue-600' : ''}`} />
              <span>Like</span>
            </button>

            <button
              onClick={() => onEditAd(currentAd)}
              className="flex items-center gap-1 px-2.5 py-1 rounded hover:bg-slate-100 text-slate-600 transition-colors cursor-pointer"
            >
              <MessageSquare className="w-3 h-3" />
              <span>Comment</span>
            </button>

            <button
              onClick={handleShare}
              className="flex items-center gap-1 px-2.5 py-1 rounded hover:bg-slate-100 text-slate-600 transition-colors cursor-pointer"
            >
              <Repeat2 className="w-3 h-3" />
              <span>Repost</span>
            </button>

            <button
              onClick={handleShare}
              className="flex items-center gap-1 px-2.5 py-1 rounded hover:bg-slate-100 text-slate-600 transition-colors cursor-pointer"
            >
              {copiedLink ? <Check className="w-3 h-3 text-emerald-600" /> : <Send className="w-3 h-3" />}
              <span>{copiedLink ? 'Copied' : 'Send'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Media Format Quick Switchers */}
      <div className="mt-1 flex flex-wrap items-center justify-center gap-1.5 text-xs shrink-0">
        <span className="text-[#78716C] text-[11px]">Quick View:</span>
        <button
          onClick={() => {
            const v16 = ads.findIndex((a) => a.mediaType === 'video-16-9');
            if (v16 !== -1) onSelectIndex(v16);
          }}
          className="px-2.5 py-0.5 rounded-lg bg-white border border-[#EAE5DA] text-slate-700 hover:text-black hover:border-slate-400 font-medium text-[11px] transition-colors shadow-2xs flex items-center gap-1 cursor-pointer"
        >
          <Play className="w-2.5 h-2.5 fill-slate-700" />
          <span>16:9 Video</span>
        </button>
        <button
          onClick={() => {
            const v9 = ads.findIndex((a) => a.mediaType === 'video-9-16');
            if (v9 !== -1) onSelectIndex(v9);
          }}
          className="px-2.5 py-0.5 rounded-lg bg-white border border-[#EAE5DA] text-slate-700 hover:text-black hover:border-slate-400 font-medium text-[11px] transition-colors shadow-2xs flex items-center gap-1 cursor-pointer"
        >
          <Film className="w-2.5 h-2.5 text-rose-600" />
          <span>9:16 Reel</span>
        </button>
      </div>
    </div>
  );
};
