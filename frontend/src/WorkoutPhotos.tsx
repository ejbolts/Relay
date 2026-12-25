import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useConnectionState } from './connectionStatus';
import { api } from './api';
import { authErrorMessage } from './authForm';
import { Icon } from './Icon';
import { photoSrcSet } from './imageCopies';
import { InlineConfirmButton } from './InlineConfirmButton';
import { optimisePhoto } from './photoOptimise';
import { PopupDialog } from './PopupDialog';
import { useToast } from './Toast';
import type { WorkoutPhoto } from './types';
import {
  canAddWorkoutPhoto,
  MAX_WORKOUT_PHOTOS,
  missingPhotoLabel,
  PHOTO_TILE_FAILED,
  PHOTO_TILE_FAILED_SHORT,
  PHOTO_TILE_RETRY,
  PHOTO_UNAVAILABLE,
  workoutPhotoLabel,
  workoutPhotoTitle,
} from './workoutPhotoRules';
import { ZoomablePhoto } from './ZoomablePhoto';
import './profilePhotoViewer.css';
import './workoutPhotos.css';

type Layout = 'feed' | 'strip';

/**
 * How wide each photo is drawn, so the browser picks the thumbnail for small tiles and the medium
 * copy for wide ones. On a phone a feed card's photos span the screen less about 3.5rem of
 * margins and padding; the card stops growing at 40rem.
 */
function sizes(layout: Layout, count: number, index: number): string {
  if (layout === 'strip') return '4.5rem';
  if (count === 1) return '(min-width: 44rem) 40rem, calc(100vw - 3.5rem)';
  if (count === 2) return '(min-width: 44rem) 20rem, calc(50vw - 1.75rem)';
  // Three: a large photo two thirds wide beside two small ones.
  return index === 0
    ? '(min-width: 44rem) 27rem, calc(67vw - 2.3rem)'
    : '(min-width: 44rem) 14rem, calc(34vw - 1.2rem)';
}

/**
 * A workout's photos: a collage in the feed, or a row of small tiles in a workout's details.
 * Each opens full screen, where its owner can remove it.
 */
const NO_TILES: ReadonlySet<string> = new Set();

export function WorkoutPhotos({
  photos,
  subject,
  layout = 'feed',
  priority = false,
  onRemove,
}: {
  photos: WorkoutPhoto[];
  /** Whose workout this is, for the photos' accessible names, such as “Alex’s Upper body”. */
  subject: string;
  layout?: Layout;
  /** The first photo on screen: loaded at once and ahead of the rest. */
  priority?: boolean;
  /** Given for your own workout: removes the photo being viewed. */
  onRemove?: (photo: WorkoutPhoto) => Promise<void>;
}) {
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [placeholder, setPlaceholder] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  // Tiles whose image could not load, such as offline before it was ever downloaded. They keep the
  // photo's shape and say so, and load again when tapped or once the connection changes.
  const connected = useConnectionState().phase !== 'offline';
  const [brokenTiles, setBrokenTiles] = useState<{ connected: boolean; ids: ReadonlySet<string> }>(
    () => ({ connected, ids: new Set() }),
  );
  const broken = brokenTiles.connected === connected ? brokenTiles.ids : NO_TILES;
  const [removeError, setRemoveError] = useState<string | null>(null);
  // The copy each tile loaded, shown full screen until the full photo arrives.
  const loaded = useRef(new Map<string, string>());
  // Wait for a deliberate hover or press. Scrolling over the feed should only fetch tiles.
  const warmTimer = useRef<number | undefined>(undefined);
  function cancelWarm() {
    window.clearTimeout(warmTimer.current);
  }
  useEffect(() => cancelWarm, [photos]);

  function warm(photo: WorkoutPhoto) {
    cancelWarm();
    warmTimer.current = window.setTimeout(() => {
      const connection = (
        navigator as Navigator & {
          connection?: { saveData?: boolean; effectiveType?: string };
        }
      ).connection;
      if (
        !navigator.onLine ||
        document.visibilityState === 'hidden' ||
        connection?.saveData ||
        (connection?.effectiveType && connection.effectiveType !== '4g')
      )
        return;
      // Use the viewer's own URL and the browser's normal private cache and revalidation.
      const image = new Image();
      image.fetchPriority = 'low';
      image.src = photo.full_url;
    }, 200);
  }
  function setTileBroken(photo: WorkoutPhoto, isBroken: boolean) {
    setBrokenTiles((current) => {
      const ids = new Set(current.connected === connected ? current.ids : []);
      if (isBroken) ids.add(photo.id);
      else ids.delete(photo.id);
      return { connected, ids };
    });
  }
  const viewing = photos.find((photo) => photo.id === viewingId) ?? null;
  const position = viewing ? photos.indexOf(viewing) : -1;
  if (!photos.length) return null;

  function view(photo: WorkoutPhoto) {
    setViewingId(photo.id);
    setPlaceholder(loaded.current.get(photo.id) ?? photo.thumbnail_url);
  }

  function close() {
    setViewingId(null);
    setRemoveError(null);
  }

  return (
    <>
      <div
        className={`workout-photos workout-photos-${layout}`}
        data-count={Math.min(photos.length, MAX_WORKOUT_PHOTOS)}
        role="group"
        aria-label={`Photos of ${subject}`}
        style={
          layout === 'feed' && photos.length === 1
            ? ({ '--photo-ratio': `${photos[0].width} / ${photos[0].height}` } as CSSProperties)
            : undefined
        }
      >
        {photos.slice(0, MAX_WORKOUT_PHOTOS).map((photo, index) => (
          <button
            type="button"
            key={photo.id}
            aria-label={(broken.has(photo.id) ? missingPhotoLabel : workoutPhotoLabel)(
              index,
              photos.length,
              subject,
            )}
            aria-haspopup="dialog"
            onPointerEnter={() => warm(photo)}
            onPointerLeave={cancelWarm}
            onPointerCancel={cancelWarm}
            onFocus={(event) => {
              if (event.currentTarget.matches(':focus-visible')) warm(photo);
            }}
            onBlur={cancelWarm}
            onClick={() => {
              cancelWarm();
              setFailed(null);
              setTileBroken(photo, false);
              view(photo);
            }}
          >
            {broken.has(photo.id) ? (
              <span className="workout-photo-missing">
                <Icon name="photos" />
                {layout === 'strip' || (photos.length > 2 && index > 0) ? (
                  PHOTO_TILE_FAILED_SHORT
                ) : (
                  <>
                    {PHOTO_TILE_FAILED}
                    <b>{PHOTO_TILE_RETRY}</b>
                  </>
                )}
              </span>
            ) : (
              <img
                src={photo.thumbnail_url}
                srcSet={photoSrcSet(photo)}
                sizes={sizes(layout, photos.length, index)}
                width={photo.width}
                height={photo.height}
                alt=""
                loading={priority && index === 0 ? 'eager' : 'lazy'}
                fetchPriority={priority && index === 0 ? 'high' : undefined}
                decoding="async"
                onLoad={(event) => loaded.current.set(photo.id, event.currentTarget.currentSrc)}
                onError={() => setTileBroken(photo, true)}
              />
            )}
          </button>
        ))}
      </div>
      {viewing && (
        <PopupDialog
          variant="screen"
          title={workoutPhotoTitle(position, photos.length)}
          className="profile-photo-viewer workout-photo-viewer"
          headerActions={
            onRemove && (
              <InlineConfirmButton
                className="workout-photo-remove"
                label="Remove"
                confirmLabel="Confirm remove"
                workingLabel="Removing…"
                onConfirm={async () => {
                  setRemoveError(null);
                  try {
                    await onRemove(viewing);
                    close();
                  } catch (reason) {
                    setRemoveError(authErrorMessage(reason));
                  }
                }}
              />
            )
          }
          onClose={close}
        >
          <div className="profile-photo-viewer-content">
            {failed === viewing.id ? (
              <p role="alert">{PHOTO_UNAVAILABLE}</p>
            ) : (
              <ZoomablePhoto
                key={viewing.id}
                src={viewing.full_url}
                width={viewing.width}
                height={viewing.height}
                alt={`Photo ${position + 1} of ${subject}`}
                // The copy the tile already loaded shows until the full photo arrives.
                style={placeholder ? { backgroundImage: `url("${placeholder}")` } : undefined}
                onError={() => setFailed(viewing.id)}
              />
            )}
            {photos.length > 1 && (
              <div className="workout-photo-steps">
                <button
                  type="button"
                  aria-label="Previous photo"
                  disabled={position === 0}
                  onClick={() => view(photos[position - 1])}
                >
                  <Icon name="chevron-left" />
                </button>
                <button
                  type="button"
                  aria-label="Next photo"
                  disabled={position === photos.length - 1}
                  onClick={() => view(photos[position + 1])}
                >
                  <Icon name="chevron-right" />
                </button>
              </div>
            )}
          </div>
          {removeError && (
            <p className="inline-error workout-photo-error" role="alert">
              {removeError}
            </p>
          )}
        </PopupDialog>
      )}
    </>
  );
}

/**
 * Your own workout's photos, with a button to add another. `onChange` receives the new list as
 * soon as the server has saved or removed a photo.
 */
export function WorkoutPhotoEditor({
  workoutId,
  photos,
  subject,
  layout = 'strip',
  canAdd = true,
  priority = false,
  onChange,
}: {
  workoutId: string;
  photos: WorkoutPhoto[];
  subject: string;
  layout?: Layout;
  /** The first photo on screen: loaded at once and ahead of the rest. */
  priority?: boolean;
  /** False where photos can be viewed and removed but not added, such as History. */
  canAdd?: boolean;
  onChange: (photos: WorkoutPhoto[]) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();
  const latest = useRef(photos);
  latest.current = photos;

  async function add(file: File) {
    setAdding(true);
    setError(null);
    try {
      const saved = await api.uploadWorkoutPhoto(workoutId, await optimisePhoto(file));
      onChange([...latest.current, saved]);
      toast.show('Photo added');
    } catch (reason) {
      setError(authErrorMessage(reason));
    } finally {
      setAdding(false);
    }
  }

  const full = !canAdd || !canAddWorkoutPhoto(photos);
  if (!canAdd && !photos.length) return null;
  return (
    <div className={`workout-photo-editor workout-photo-editor-${layout}`}>
      <WorkoutPhotos
        photos={photos}
        subject={subject}
        layout={layout}
        priority={priority}
        onRemove={async (photo) => {
          await api.deleteWorkoutPhoto(photo.id);
          onChange(latest.current.filter((item) => item.id !== photo.id));
          toast.show('Photo removed');
        }}
      />
      {!full && (
        <button
          type="button"
          className="workout-photo-add"
          disabled={adding}
          aria-label={layout === 'feed' ? (adding ? 'Adding photo…' : 'Add photo') : undefined}
          onClick={() => input.current?.click()}
        >
          <Icon name="photos" />
          {/* In the feed the button is a bare photo icon beside the workout's other icons. */}
          {layout !== 'feed' && (adding ? 'Adding…' : 'Add photo')}
        </button>
      )}
      {canAdd && (
        <input
          ref={input}
          type="file"
          accept="image/*"
          hidden
          aria-label={`Add a photo to ${subject}`}
          onChange={(event) => {
            const file = event.target.files?.[0];
            // Cleared so choosing the same photo again still counts as a change.
            event.target.value = '';
            if (file) void add(file);
          }}
        />
      )}
      {error && (
        <p className="inline-error workout-photo-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
