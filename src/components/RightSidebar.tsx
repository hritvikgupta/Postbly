import React, { useState } from 'react';
import {
  Linkedin,
  Instagram,
  Facebook,
  Twitter,
  Video,
  Plus,
  Edit2,
  Lock,
  Clock,
  Sparkles,
  Calendar,
  CheckCircle2,
  Film,
  HelpCircle,
  ExternalLink,
} from 'lucide-react';
import { AdItem, CampaignSummary, PlatformType } from '../types/ad';

interface RightSidebarProps {
  currentAd: AdItem;
  campaign: CampaignSummary;
  connectedPlatforms: PlatformType[];
  onTogglePlatform: (platform: PlatformType) => void;
  onSelectPlatformTab: (platform: PlatformType) => void;
  onOpenScheduleModal: () => void;
  onOpenHelpModal: () => void;
}

export const RightSidebar: React.FC<RightSidebarProps> = ({
  currentAd,
  campaign,
  connectedPlatforms,
  onTogglePlatform,
  onSelectPlatformTab,
  onOpenScheduleModal,
  onOpenHelpModal,
}) => {
  const [showPlatformDropdown, setShowPlatformDropdown] = useState(false);

  const getPlatformIcon = (platform: PlatformType) => {
    switch (platform) {
      case 'linkedin':
        return (
          <div className="w-8 h-8 rounded-lg bg-[#0A66C2] flex items-center justify-center text-white shrink-0 shadow-xs">
            <Linkedin className="w-4 h-4 fill-white" />
          </div>
        );
      case 'instagram':
        return (
          <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-[#FD1D1D] via-[#E1306C] to-[#833AB4] flex items-center justify-center text-white shrink-0 shadow-xs">
            <Instagram className="w-4 h-4" />
          </div>
        );
      case 'facebook':
        return (
          <div className="w-8 h-8 rounded-lg bg-[#1877F2] flex items-center justify-center text-white shrink-0 shadow-xs">
            <Facebook className="w-4 h-4 fill-white" />
          </div>
        );
      case 'x':
        return (
          <div className="w-8 h-8 rounded-lg bg-black flex items-center justify-center text-white shrink-0 shadow-xs">
            <Twitter className="w-4 h-4" />
          </div>
        );
      case 'tiktok':
        return (
          <div className="w-8 h-8 rounded-lg bg-black flex items-center justify-center text-white shrink-0 shadow-xs">
            <Video className="w-4 h-4 text-[#25F4EE]" />
          </div>
        );
      default:
        return (
          <div className="w-8 h-8 rounded-lg bg-slate-800 flex items-center justify-center text-white shrink-0 shadow-xs">
            <Sparkles className="w-4 h-4" />
          </div>
        );
    }
  };

  const getPlatformName = (platform: PlatformType) => {
    switch (platform) {
      case 'linkedin':
        return 'LinkedIn';
      case 'instagram':
        return 'Instagram';
      case 'facebook':
        return 'Facebook';
      case 'x':
        return 'X (Twitter)';
      case 'tiktok':
        return 'TikTok';
      default:
        return 'Social Ad';
    }
  };

  const remainingPostsCount = Math.max(1, campaign.totalPostsPlanned - 5);

  return (
    <div className="w-full lg:w-[320px] xl:w-[340px] shrink-0 flex flex-col gap-4 text-left lg:sticky lg:top-24">
      {/* SUGGESTED TIME AND PLATFORM Section */}
      <div className="bg-white/80 backdrop-blur-md rounded-2xl border border-[#E7E2D8] p-4 shadow-xs">
        <div className="text-[11px] font-bold tracking-wider text-[#78716C] uppercase mb-2.5 flex items-center justify-between">
          <span>Suggested Platform & Time</span>
          <span className="text-[10px] text-emerald-600 font-semibold bg-emerald-50 px-1.5 py-0.5 rounded">
            Optimized
          </span>
        </div>

        {/* Current Active Platform Card */}
        <div
          onClick={() => onSelectPlatformTab(currentAd.platform)}
          className="w-full p-3 bg-[#FAF8F5] rounded-xl border border-[#E7E2D8] hover:border-[#D0C7B6] shadow-2xs flex items-center justify-between transition-all cursor-pointer group mb-3"
        >
          <div className="flex items-center gap-3">
            {getPlatformIcon(currentAd.platform)}
            <div>
              <div className="text-sm font-semibold text-[#1C1917] group-hover:text-blue-600 transition-colors flex items-center gap-1.5">
                <span>{getPlatformName(currentAd.platform)}</span>
                {currentAd.mediaType && (
                  <span className="text-[10px] font-mono px-1 py-0.5 rounded bg-slate-200 text-slate-700">
                    {currentAd.mediaType === 'video-16-9' ? '16:9' : currentAd.mediaType === 'video-9-16' ? '9:16' : 'Post'}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-[#78716C] mt-0.5">
                <Clock className="w-3 h-3 text-[#A8A29E]" />
                <span>
                  {currentAd.suggestedSchedule.day}, {currentAd.suggestedSchedule.time}
                </span>
              </div>
            </div>
          </div>

          <button
            onClick={(e) => {
              e.stopPropagation();
              onOpenScheduleModal();
            }}
            className="p-1.5 rounded-lg text-[#A8A29E] hover:text-[#1C1917] hover:bg-[#EFECE3] transition-colors cursor-pointer"
            title="Edit scheduled time & channels"
          >
            <Edit2 className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Why this time caption */}
        {currentAd.suggestedSchedule.peakEngagementReason && (
          <p className="text-[11px] text-[#78716C] leading-relaxed mb-3 bg-[#F5F2EB]/60 p-2.5 rounded-lg border border-[#EAE6DE]">
            💡 <strong className="text-slate-700">Peak Window:</strong> {currentAd.suggestedSchedule.peakEngagementReason}
          </p>
        )}

        {/* Add a Platform Dropdown */}
        <div className="relative">
          <button
            onClick={() => setShowPlatformDropdown(!showPlatformDropdown)}
            className="w-full py-2 px-3 rounded-xl border border-dashed border-[#D6CEC0] hover:border-[#1C1917] bg-[#FBF9F5] hover:bg-[#F5F2EB] text-xs font-semibold text-[#57534E] hover:text-[#1C1917] flex items-center justify-center gap-1.5 transition-all cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Connect platform</span>
          </button>

          {showPlatformDropdown && (
            <div className="absolute top-11 left-0 w-full bg-white rounded-xl border border-[#E7E2D8] shadow-lg p-2 z-30 space-y-1">
              {(['linkedin', 'instagram', 'facebook', 'x', 'tiktok'] as PlatformType[]).map((p) => {
                const isConn = connectedPlatforms.includes(p);
                return (
                  <button
                    key={p}
                    onClick={() => {
                      onTogglePlatform(p);
                      setShowPlatformDropdown(false);
                    }}
                    className="w-full p-2 rounded-lg hover:bg-[#F5F2EB] flex items-center justify-between text-xs text-[#1C1917] transition-colors text-left"
                  >
                    <div className="flex items-center gap-2">
                      {getPlatformIcon(p)}
                      <span className="font-medium">{getPlatformName(p)}</span>
                    </div>
                    {isConn ? (
                      <span className="text-[11px] font-semibold text-emerald-600">Active</span>
                    ) : (
                      <span className="text-[11px] text-[#A8A29E]">+ Connect</span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Video & Media Format Quick Specs Box */}
      <div className="bg-white/80 backdrop-blur-md rounded-2xl border border-[#E7E2D8] p-3.5 shadow-xs text-xs text-slate-700">
        <div className="flex items-center gap-1.5 font-bold text-slate-900 text-[11px] uppercase tracking-wider mb-2">
          <Film className="w-3.5 h-3.5 text-blue-600" />
          <span>Supported Video Dimensions</span>
        </div>
        <div className="grid grid-cols-2 gap-2 text-[11px]">
          <div className="p-2 rounded-lg bg-slate-50 border border-slate-200">
            <span className="font-bold text-slate-900 block">16:9 Landscape</span>
            <span className="text-slate-500 text-[10px]">YouTube, X, LinkedIn, FB feed (1920x1080)</span>
          </div>
          <div className="p-2 rounded-lg bg-slate-50 border border-slate-200">
            <span className="font-bold text-slate-900 block">9:16 Vertical</span>
            <span className="text-slate-500 text-[10px]">TikTok, IG Reels, Shorts (1080x1920)</span>
          </div>
        </div>
      </div>

      {/* Yellow Info Box (Exact match to reference design) */}
      <div className="p-3.5 rounded-2xl bg-[#FFFDF5] border border-[#F2E8B8] text-xs text-[#57534E] flex items-start gap-3 shadow-2xs">
        <div className="w-5 h-5 rounded-full bg-[#EAB308] text-white flex items-center justify-center shrink-0 mt-0.5 font-serif font-bold text-xs">
          i
        </div>
        <div className="space-y-1.5 leading-relaxed">
          <p>
            All images, videos, captions, and details can be edited inside the platform. You can upload
            your own footage or custom diagrams.
          </p>
          <div>
            <button
              onClick={onOpenHelpModal}
              className="text-[#B45309] hover:text-[#92400E] font-medium underline underline-offset-2 transition-colors inline-block"
            >
              Read more about what you can do
            </button>
          </div>
        </div>
      </div>

      {/* Help Link & Unlock CTA */}
      <div className="space-y-2">
        <div className="text-left pl-1">
          <button
            onClick={onOpenHelpModal}
            className="text-xs text-[#78716C] hover:text-[#1C1917] underline underline-offset-4 transition-colors"
          >
            Ask us for help
          </button>
        </div>

        {/* Dark Action Button: Unlock 47 posts (Exact match to reference) */}
        <div>
          <button
            onClick={onOpenScheduleModal}
            className="w-full py-3 px-4 rounded-xl bg-[#1C1917] hover:bg-[#292524] active:scale-[0.99] text-white text-sm font-semibold flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer"
          >
            <Lock className="w-4 h-4" />
            <span>Unlock {remainingPostsCount} posts & videos</span>
          </button>

          <p className="text-[11px] text-center text-[#A8A29E] mt-1.5">
            Full 30-day cross-platform content plan, 16:9 & 9:16 videos
          </p>
        </div>
      </div>
    </div>
  );
};
