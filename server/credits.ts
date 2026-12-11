import { account, spendCredits } from './account';
import { openVideoJobs } from './video/videoQueue';

/**
 * Credits: what making things costs the account. One credit is one image — priced from measured
 * OpenRouter costs (2026-09-27, LinkedIn, Redline): a single-image post cost $0.18, a 4-slide carousel
 * $0.61 (about $0.15 a slide), a 5-second OpenDesign video $0.03 in model tokens plus its render on our
 * machine. Each post is charged when it is made, for every image it has (slides × platforms); a video
 * when it is delivered. The balance and every charge live in the user's account (server/account.ts).
 */
export const CREDIT_PRICES = {
  /** each image of a post: a single-image post is 1, a 4-slide carousel is 4, on each platform */
  image: 1,
  /** one finished video */
  video: 2,
} as const;

export function creditBalance(userId: string): number {
  return account(userId).credits_left;
}

/** Credits free to spend now: the balance less what the videos still being made will take when they arrive. */
export function creditsAvailable(userId: string): number {
  return creditBalance(userId) - openVideoJobs(userId) * CREDIT_PRICES.video;
}

/** What the agent is told about the account's credits before it makes or plans anything. */
export function creditStatus(userId: string) {
  const a = account(userId);
  const reserved = openVideoJobs(userId) * CREDIT_PRICES.video;
  return {
    plan: a.planInfo.name,
    monthlyCredits: a.planInfo.credits,
    left: a.credits_left - reserved,
    heldForVideosInTheMaking: reserved,
    renews: a.period_end.slice(0, 10),
    prices: { imageOrSlide: CREDIT_PRICES.image, video: CREDIT_PRICES.video },
  };
}

/** Credits a post of this shape costs: one per image, on every platform. */
export function postCredits(images: number, platforms: number): number {
  return CREDIT_PRICES.image * Math.max(1, images) * Math.max(1, platforms);
}

/** Takes credits for something made. Returns the new balance. */
export function charge(userId: string, credits: number, what: string, ref: string): number {
  return spendCredits(userId, credits, what, ref);
}
