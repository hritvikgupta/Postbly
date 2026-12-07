export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')
    .replace(/^-|-$/g, '');
}

export function uniqueSlug(text: string, taken: string[]): string {
  const base = slugify(text);
  const takenSlugs = new Set(taken);
  let candidate = base;

  for (let suffix = 2; takenSlugs.has(candidate); suffix += 1) {
    candidate = `${base}-${suffix}`;
  }

  return candidate;
}
