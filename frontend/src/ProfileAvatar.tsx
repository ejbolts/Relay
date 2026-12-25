import { useRef, useState } from 'react';
import { avatarSrcSet } from './imageCopies';
import { ProfileBorderArt } from './ProfileBorderArt';
import { hasProfileBorderArt, profileBorderGrade } from './profileBorderShapes';
import { profileInitial } from './profileDisplay';
import { lazyComponent } from './lazyComponent';
import { PopupDialog } from './PopupDialog';
import type { User } from './types';
import './profilePhotoViewer.css';

// Avatars are all over Home; the code that zooms a photo is only for the viewer. Until it is in,
// the viewer shows the photo as it is.
const ZoomablePhoto = lazyComponent(
  () => import('./ZoomablePhoto').then((module) => module.ZoomablePhoto),
  { placeholder: StillPhoto, failed: StillPhoto },
);

function StillPhoto({ src, alt, onError }: { src: string; alt: string; onError: () => void }) {
  return (
    <div className="zoomable-photo">
      <img src={src} alt={alt} draggable={false} onError={onError} />
    </div>
  );
}

export type AvatarUser = Pick<
  User,
  'display_name' | 'username' | 'profile_photo_url' | 'profile_border'
>;

// Avatars drawn larger than a list's: they always use the full 512 px photo.
const LARGE_AVATAR = /\b(unlock-avatar|today-profile-avatar|border-(loss|preview|info)-avatar)\b/;
// Avatars in lists and rails, at most 3.25rem across (see the stylesheets).
const LIST_AVATAR =
  /\b(small|tt-with-face|border-tile-avatar|weekly-review-earned-avatar|profile-button-initial)\b/;

/**
 * How wide the avatar is drawn, so the browser picks the small copy only where it covers it on
 * this screen; none for large avatars. Other avatars, animated profile headers included, are at
 * most 4.5rem across.
 */
function avatarSizes(className: string) {
  if (LARGE_AVATAR.test(className)) return null;
  return LIST_AVATAR.test(className) ? '3.25rem' : '4.5rem';
}

/**
 * The account's photo, or its initial when there is no photo or it cannot load, inside the
 * profile border the account wears.
 */
export function ProfileAvatar({
  user,
  className,
  viewable = false,
  animated = false,
}: {
  user: AvatarUser;
  className: string;
  viewable?: boolean;
  /** Lets the border move. Meant for the few large avatars, not for lists. */
  animated?: boolean;
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const [viewingUrl, setViewingUrl] = useState<string | null>(null);
  const [viewerFailed, setViewerFailed] = useState(false);
  const viewButton = useRef<HTMLButtonElement>(null);
  const url = user.profile_photo_url ?? null;
  const sizes = avatarSizes(className);
  const showPhoto = url !== null && url !== failedUrl;
  const border = hasProfileBorderArt(user.profile_border) ? user.profile_border : null;
  // The art's grade sets how far a frame reaches, so layouts can make room for it.
  const grade = border ? profileBorderGrade(border) : null;
  const classes = [
    className,
    showPhoto && 'has-photo',
    border && 'avatar-bordered',
    grade && `avatar-grade-${grade}`,
  ];
  const avatar = (
    <span className={classes.filter(Boolean).join(' ')} aria-hidden="true">
      {showPhoto ? (
        <img
          src={url}
          srcSet={sizes ? avatarSrcSet(url) : undefined}
          sizes={sizes ?? undefined}
          alt=""
          loading={animated ? undefined : 'lazy'}
          decoding="async"
          onError={() => setFailedUrl(url)}
        />
      ) : (
        profileInitial(user)
      )}
      {border && <ProfileBorderArt border={border} animated={animated} />}
    </span>
  );
  if (!viewable || !showPhoto) return avatar;
  return (
    <>
      <button
        ref={viewButton}
        type="button"
        className="profile-photo-view"
        aria-label={`View ${user.display_name || user.username}'s profile photo`}
        aria-haspopup="dialog"
        onClick={() => {
          setViewerFailed(false);
          setViewingUrl(url);
        }}
      >
        {avatar}
      </button>
      {viewingUrl === url && (
        <PopupDialog
          variant="screen"
          title="Profile photo"
          className="profile-photo-viewer"
          onClose={() => {
            setViewingUrl(null);
            requestAnimationFrame(() => viewButton.current?.focus());
          }}
        >
          <div className="profile-photo-viewer-content">
            {viewerFailed ? (
              <p role="alert">This photo could not be loaded. Close and try again.</p>
            ) : (
              <ZoomablePhoto
                src={url}
                alt={`${user.display_name || user.username}'s profile photo`}
                onError={() => setViewerFailed(true)}
              />
            )}
          </div>
        </PopupDialog>
      )}
    </>
  );
}
