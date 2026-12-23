/** The place a row dragged by `dy` drops into, staying within the list. */
export function reorderDropIndex(from: number, dy: number, pitch: number, count: number): number {
  if (!(pitch > 0)) return from;
  return Math.min(count - 1, Math.max(0, from + Math.round(dy / pitch)));
}
