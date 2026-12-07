export function truncate(text: string, max: number): string {
  if (text.length <= max) {
    return text;
  }

  return `${text.slice(0, max - 1)}…`;
}

export function wordCount(text: string): number {
  return text.match(/\S+/g)?.length ?? 0;
}
