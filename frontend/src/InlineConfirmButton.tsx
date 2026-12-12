import { useId, useState, type Ref } from 'react';

/**
 * A destructive button that asks again in place. `className` styles the first button only; the
 * confirm step always looks the same: the danger fill beside a secondary Cancel.
 */
export function InlineConfirmButton({
  label,
  confirmLabel = 'Confirm delete',
  workingLabel = 'Deleting…',
  confirmationMessage,
  className,
  size = 'small',
  disabled = false,
  onConfirm,
  onRetry,
  onConfirmingChange,
  confirming: confirmingProp,
  buttonRef,
}: {
  label: string;
  confirmLabel?: string;
  workingLabel?: string;
  confirmationMessage?: string;
  className?: string;
  /** Size of the confirm and Cancel buttons: small in rows and cards, default in forms. */
  size?: 'small' | 'default';
  disabled?: boolean;
  onConfirm: () => void | Promise<void>;
  onRetry?: () => void;
  /** Told when the confirm step opens and closes, to read what it should say. */
  onConfirmingChange?: (confirming: boolean) => void;
  /**
   * Whether the confirm step shows, when the parent decides, for instance to confirm in a popup
   * instead. The parent then follows `onConfirmingChange`.
   */
  confirming?: boolean;
  /** The first button, the one the confirm step opens from. */
  buttonRef?: Ref<HTMLButtonElement>;
}) {
  const [ownConfirming, setConfirmingState] = useState(false);
  const confirming = confirmingProp ?? ownConfirming;
  function setConfirming(next: boolean) {
    setConfirmingState(next);
    onConfirmingChange?.(next);
  }
  const [working, setWorking] = useState(false);
  const messageId = useId();
  const sizeClass = size === 'small' ? ' small' : '';

  if (!confirming) {
    return (
      <button
        ref={buttonRef}
        type="button"
        className={className}
        disabled={disabled}
        onClick={() => setConfirming(true)}
      >
        {label}
      </button>
    );
  }

  return (
    <span
      className="inline-confirmation"
      role="group"
      aria-label={`${label} confirmation`}
      aria-describedby={confirmationMessage ? messageId : undefined}
    >
      {confirmationMessage && (
        <small className="inline-confirmation-message" id={messageId}>
          {confirmationMessage}
        </small>
      )}
      <button
        type="button"
        className={`pulse-button danger${sizeClass}`}
        disabled={disabled || working}
        onClick={() => {
          if (onRetry) {
            onRetry();
            return;
          }
          setWorking(true);
          void Promise.resolve()
            .then(onConfirm)
            .catch(() => undefined)
            .finally(() => {
              setWorking(false);
              setConfirming(false);
            });
        }}
      >
        {working ? workingLabel : confirmLabel}
      </button>
      <button
        type="button"
        className={`pulse-button${sizeClass}`}
        disabled={working}
        onClick={() => setConfirming(false)}
      >
        Cancel
      </button>
    </span>
  );
}
