import { useEffect, useRef } from 'react';
import { useToast } from './Toast';
import type { UpdateCheckStatus } from './useAppUpdates';

export function AppUpdateCheck({
  available,
  status,
  onCheck,
  inDialog = false,
}: {
  available: boolean;
  status: UpdateCheckStatus;
  onCheck: () => void;
  inDialog?: boolean;
}) {
  const requested = useRef(false);
  const { show } = useToast();

  useEffect(() => {
    if (!requested.current || status === 'idle' || status === 'checking') return;
    requested.current = false;
    if (status === 'error') {
      show({
        message: 'Could not check for updates. Check your connection and try again.',
        variant: 'warning',
      });
    } else {
      show(
        available
          ? inDialog
            ? 'Update available. Close these notes to use the refresh arrow.'
            : 'Update available. Use the refresh arrow above when you are ready.'
          : 'Up to date',
      );
    }
  }, [status, available, show, inDialog]);

  return (
    <button
      type="button"
      className={inDialog ? 'popup-secondary-action' : 'profile-secondary release-settings-action'}
      disabled={status === 'checking'}
      onClick={() => {
        requested.current = true;
        onCheck();
      }}
    >
      {status === 'checking' ? 'Checking for updates…' : 'Check for updates'}
    </button>
  );
}
