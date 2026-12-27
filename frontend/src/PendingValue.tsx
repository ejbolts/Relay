/**
 * Stands in for a figure whose data is still on its way, so a count is never shown as 0 and then
 * corrected. Sized like a short number, so the figure replaces it without moving anything. Once
 * its read has `failed` there is nothing to wait for, and the figure is a dash.
 */
export function PendingValue({
  wide = false,
  failed = false,
}: {
  wide?: boolean;
  failed?: boolean;
}) {
  if (failed) return <>–</>;
  return (
    <span className={`pending-value${wide ? ' is-wide' : ''}`}>
      <span className="sr-only">Loading</span>
    </span>
  );
}
