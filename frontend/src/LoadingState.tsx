export function LoadingState({ message = 'Loading your training log…' }: { message?: string }) {
  return (
    <section className="loading-state">
      <span />
      <p>{message}</p>
    </section>
  );
}
