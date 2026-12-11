import { PLATFORM_SPECS } from './platforms';

export function checkCaption(platform: string, caption: string): string[] {
  if (!Object.hasOwn(PLATFORM_SPECS, platform)) {
    return [`Unknown platform "${platform}".`];
  }

  const { maxChars, maxHashtags } = PLATFORM_SPECS[platform];
  const problems: string[] = [];
  if (!caption.trim()) {
    problems.push('Caption is empty.');
  }
  const extraChars = [...caption].length - maxChars;
  if (extraChars > 0) {
    const unit = extraChars === 1 ? 'character' : 'characters';
    problems.push(`Caption exceeds the ${maxChars}-character limit by ${extraChars} ${unit}.`);
  }

  if (maxHashtags !== undefined) {
    const hashtagCount = caption.match(/#[\p{L}\p{M}\p{N}_]+/gu)?.length ?? 0;
    if (hashtagCount > maxHashtags) {
      problems.push(`Caption exceeds the hashtag limit of ${maxHashtags} (found ${hashtagCount}).`);
    }
  }

  return problems;
}
