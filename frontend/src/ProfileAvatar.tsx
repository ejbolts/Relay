import { useRef, useState } from 'react';
import { avatarImage } from './imageCopies';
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

/**
 * The account's photo, or its initial when there is no photo or it cannot load, inside the
 * profile border the account wears.
 */
export function ProfileAvatar({
  user,
  className,
  size,
  viewable = false,
  animated = false,
}: {
  user: AvatarUser;
  className: string;
  /**
   * How wide the stylesheet draws the avatar, in rem (the widest, where that varies): a small one
   * then loads the small copy of the photo. Left out for the large avatars, and for the tiles
   * beside one, which always use the full photo.
   */
  size?: number;
  viewable?: boolean;
  /** Lets the border move. Meant for the few large avatars, not for lists. */
  animated?: boolean;
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const [viewingUrl, setViewingUrl] = useState<string | null>(null);
  const [viewerFailed, setViewerFailed] = useState(false);
  const viewButton = useRef<HTMLButtonElement>(null);
  const url = user.profile_photo_url ?? null;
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
          {...avatarImage(url, size)}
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
