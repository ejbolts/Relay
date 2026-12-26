import { useConnectionState } from './connectionStatus';

/** Why Share and Resume workout are off while a finished workout waits to be sent. */
export function FinishWaitingNote({ share }: { share: boolean }) {
  // Online it syncs within a moment, so only a lost connection needs explaining.
  if (useConnectionState().phase !== 'offline') return null;
  return (
    <p className="finished-workout-compared">
      You can {share ? 'share or resume' : 'resume'} it once it has synced.
    </p>
  );
}
