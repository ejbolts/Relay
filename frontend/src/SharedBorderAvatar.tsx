import { useRef, useState } from 'react';
import { PopupDialog } from './PopupDialog';
import { ProfileAvatar, type AvatarUser } from './ProfileAvatar';
import {
  RARITY_BY_GRADE,
  RARITY_LABELS,
  borderUnlockedLabel,
  holdUnits,
} from './profileBorderLabels';
import { profileBorderGrade } from './profileBorderShapes';

/**
 * A member's photo in the border they wear, on their profile. Tapping it opens the border larger
 * with its rarity, its challenge and the day they earned it; the photo there opens full screen.
 */
export function SharedBorderAvatar({
  member,
  name,
  requirement,
  unlockedOn,
}: {
  member: AvatarUser;
  name: string;
  requirement?: string | null;
  unlockedOn?: string | null;
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  // The art's grade follows the border's rarity, so the profile needn't send it.
  const grade = profileBorderGrade(member.profile_border);
  const rarity = grade ? RARITY_BY_GRADE[grade - 1] : null;
  const unlocked = borderUnlockedLabel(unlockedOn);

  return (
    <>
      <button
        ref={trigger}
        type="button"
        className="profile-border-view"
        aria-label={`${name} border`}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <ProfileAvatar className="profile-avatar" size={4.5} user={member} animated />
      </button>
      {open && (
        <PopupDialog
          title={name}
          titleBadge={
            rarity && <span className={`border-rarity ${rarity}`}>{RARITY_LABELS[rarity]}</span>
          }
          className="border-info-dialog"
          onClose={() => {
            setOpen(false);
            requestAnimationFrame(() => trigger.current?.focus());
          }}
        >
          <div className="border-info">
            <ProfileAvatar
              className="profile-avatar border-info-avatar"
              user={member}
              viewable
              animated
            />
            {requirement && <p className="border-info-requirement">{holdUnits(requirement)}</p>}
            {unlocked && <p className="border-info-unlocked">{unlocked}</p>}
          </div>
        </PopupDialog>
      )}
    </>
  );
}
