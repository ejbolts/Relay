/**
 * Stands in for a figure whose data is still on its way, so a count is never shown as 0 and then
 * corrected. Sized like a short number, so the figure replaces it without moving anything.
 */
export function PendingValue({ wide = false }: { wide?: boolean }) {
  return (
    <span className={`pending-value${wide ? ' is-wide' : ''}`}>
      <span className="sr-only">Loading</span>
    </span>
  );
}
