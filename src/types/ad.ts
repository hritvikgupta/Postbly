export type PlatformType = 'linkedin' | 'instagram' | 'facebook' | 'x' | 'tiktok' | 'google' | 'youtube';

export type CreativeStyle = 'infographic' | 'bold-editorial' | 'product-spotlight' | 'stat-breakdown' | 'quote-card' | 'video-demo' | 'motion-reel';

export type MediaType = 'graphic' | 'video-16-9' | 'video-9-16';

export interface VideoCreative {
  durationSeconds: number;
  aspectRatio: '16:9' | '9:16';
  thumbnailUrl?: string;
  videoUrl?: string;
  badgeTag: string;
  title: string;
  captions: Array<{ time: number; text: string }>;
  soundtrackTitle?: string;
  keyMoments?: Array<{ time: string; title: string }>;
}

export interface AuthorInfo {
  name: string;
  handle: string;
  avatarInitials: string;
  roleOrTagline: string;
  badge?: string;
  avatarColor?: string;
  avatarImage?: string;
}

export interface AdCopy {
  headline: string;
  primaryText: string;
  hook: string;
  body: string;
  callToAction: string;
  hashtags: string[];
  destinationUrl?: string;
}

export interface CreativeStep {
  num: string;
  label: string;
  detail: string;
}

export interface VisualCreative {
  style: CreativeStyle;
  headline: string;
  subheadline: string;
  badgeText: string;
  stepsOrFeatures?: CreativeStep[];
  primaryColor: string;
  accentColor: string;
  bgTheme: 'dark' | 'light' | 'crimson' | 'emerald' | 'warm-amber' | 'slate';
  aspectRatio: '1:1' | '4:5' | '16:9' | '9:16';
  imagePrompt?: string;
  customImageUrl?: string;
}

export interface EngagementStats {
  likesCount: number;
  commentsCount: number;
  sharesCount: number;
  timeAgo: string;
}

export interface SuggestedSchedule {
  day: string;
  time: string;
  peakEngagementReason: string;
}

export interface AdItem {
  id: string;
  platform: PlatformType;
  format: 'feed' | 'story' | 'carousel' | 'sponsored' | 'reel' | 'video';
  mediaType?: MediaType;
  author: AuthorInfo;
  copy: AdCopy;
  visualCreative: VisualCreative;
  videoCreative?: VideoCreative;
  engagement: EngagementStats;
  suggestedSchedule: SuggestedSchedule;
}

export interface CampaignSummary {
  brandName: string;
  industry: string;
  targetAudience: string;
  primaryOffer: string;
  recommendedSchedule: string;
  platforms: string[];
  totalPostsPlanned: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  adCountGenerated?: number;
}

export type ClarifyAnswerDraft = Record<string, string>;
