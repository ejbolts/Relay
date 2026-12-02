import { useId, type RefObject } from 'react';
import { borderImpactWarning, type LostBorder } from './borderImpact';
import { Icon } from './Icon';
import { PopupDialog } from './PopupDialog';
import { ProfileAvatar, type AvatarUser } from './ProfileAvatar';
import { RARITY_LABELS } from './profileBorderLabels';
import { useUserSession } from './userContext';
import './borderLossDialog.css';

// Outside the auth gate there is no account; the borders still show, around an initial.
const NO_USER: AvatarUser = {
  display_name: '',
  username: '',
  profile_photo_url: null,
  profile_border: null,
};

/**
 * Confirms deleting a workout that is holding up borders the account has. Most people know their
 * borders by sight rather than by name, so each is shown around the account's own photo.
 */
export function BorderLossDialog({
  borders,
  returnFocus,
  onCancel,
  onConfirm,
}: {
  /** The borders the delete would take away, in the order the app lists them. */
  borders: LostBorder[];
  /** The control to focus again on closing, when the step this replaced opened from it. */
  returnFocus?: RefObject<HTMLElement | null>;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const user = useUserSession().user ?? NO_USER;
  const messageId = useId();

  return (
    <PopupDialog
      title="Delete this workout?"
      role="alertdialog"
      className="border-loss-dialog"
      describedBy={messageId}
      returnFocus={returnFocus}
      onClose={onCancel}
      actions={
        <>
          <button type="button" className="keep-workout-button" autoFocus onClick={onCancel}>
            Keep workout
          </button>
          <button
            type="button"
            className="popup-primary-action is-danger delete-workout-button"
            onClick={onConfirm}
          >
            Delete workout
          </button>
        </>
      }
    >
      <div className="border-loss-body">
        <p className="border-loss-message" id={messageId}>
          {borderImpactWarning({ borders })}
        </p>
        <ul className="border-loss-grid">
          {borders.map((border) => (
            <li key={border.key} className="border-loss-item">
              <span className="border-loss-art">
                <ProfileAvatar
                  className="profile-avatar border-loss-avatar"
                  user={{ ...user, profile_border: border.key }}
                />
                {border.worn && (
                  <span className="border-loss-worn" aria-hidden="true">
                    <Icon name="check" />
                  </span>
                )}
              </span>
              <span className="border-loss-name">
                {border.name}
                {border.worn && <span className="sr-only">, wearing</span>}
              </span>
              <span className={`border-rarity ${border.rarity}`}>
                {RARITY_LABELS[border.rarity] ?? border.rarity}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </PopupDialog>
  );
}
