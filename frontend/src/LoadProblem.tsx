/**
 * A part of the app that could not be loaded, or is taking a while, with a way to ask again.
 * `waiting` says the load is still under way rather than failed; `busy` that it was just asked
 * for again. The button then does nothing but is not disabled, which would lose keyboard focus.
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
      <button
        type="button"
        className="pulse-button secondary"
        aria-disabled={busy}
        aria-busy={busy}
        onClick={busy ? undefined : onRetry}
      >
        Try again
      </button>
    </section>
  );
}
