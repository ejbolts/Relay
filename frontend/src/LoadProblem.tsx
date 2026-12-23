/**
 * A part of the app that could not be loaded, or is taking a while, with a way to ask again.
 * `waiting` says the load is still under way rather than failed; `busy` that it was just asked
 * for again.
 */
export function LoadProblem({
  message,
  onRetry,
  waiting = false,
  busy = false,
}: {
  message: string;
  onRetry: () => void;
  waiting?: boolean;
  busy?: boolean;
}) {
  return (
    <section className="pulse-card load-problem">
      <p className={waiting ? undefined : 'inline-error'} role={waiting ? 'status' : 'alert'}>
        {message}
      </p>
      <button type="button" className="pulse-button secondary" disabled={busy} onClick={onRetry}>
        Try again
      </button>
    </section>
  );
}
