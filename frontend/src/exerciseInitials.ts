/** Up to two initials, from each word's first letter or digit ("Cycling (Indoor)" is CI). */
export function exerciseInitials(name: string): string {
  return name
    .split(/\s+/)
    .map((word) => word.match(/[\p{L}\p{N}]/u)?.[0] ?? '')
    .join('')
    .slice(0, 2);
}
