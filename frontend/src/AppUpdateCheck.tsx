import { useEffect, useRef } from 'react';
import { Icon } from './Icon';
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
  const checking = status === 'checking';
  const label = checking ? 'Checking for updates…' : 'Check for updates';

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
            ? 'Update available. Close these notes and choose Update.'
            : 'Update available. Use the refresh arrow above when you are ready.'
          : 'Up to date',
      );
    }
  }, [status, available, show, inDialog]);

  return (
    <button
      type="button"
      className={
        inDialog
          ? 'icon-button-pulse release-check-icon'
          : 'profile-secondary release-settings-action'
      }
      aria-label={inDialog ? label : undefined}
      title={inDialog ? label : undefined}
      aria-busy={checking || undefined}
      disabled={checking}
      onClick={() => {
        requested.current = true;
        onCheck();
      }}
    >
      {inDialog ? <Icon name="reset" /> : label}
    </button>
  );
}
