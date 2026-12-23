import { useState } from 'react';
import { Icon } from './Icon';
import { PopupDialog } from './PopupDialog';
import type { MachinePhoto } from './types';
import { ZoomablePhoto } from './ZoomablePhoto';
import './workoutPhotos.css';

/** A saved machine's photos full screen, to pinch in on a pin stack or a seat number. */
export function MachinePhotoViewer({
  machine,
  startId,
  onClose,
}: {
  machine: MachinePhoto;
  /** The photo to open on; the cover by default. */
  startId?: string;
  onClose: () => void;
}) {
  const photos = machine.images?.length ? machine.images : [machine];
  const [index, setIndex] = useState(() =>
    Math.max(
      0,
      photos.findIndex((photo) => photo.id === startId),
    ),
  );
  const [failed, setFailed] = useState<string | null>(null);
  const photo = photos[index];
  return (
    <PopupDialog
      variant="screen"
      title={machine.caption}
      className="profile-photo-viewer"
      onClose={onClose}
    >
      <div className="profile-photo-viewer-content">
        {failed === photo.id ? (
          <p role="alert">This photo could not be loaded. Close and try again.</p>
        ) : (
          <ZoomablePhoto
            key={photo.id}
            src={photo.full_url}
            alt={
              photos.length > 1
                ? `${machine.caption}, photo ${index + 1} of ${photos.length}`
                : machine.caption
            }
            onError={() => setFailed(photo.id)}
          />
        )}
        {photos.length > 1 && (
          <div className="workout-photo-steps">
            <button
              type="button"
              aria-label="Previous photo"
              disabled={index === 0}
              onClick={() => setIndex(index - 1)}
            >
              <Icon name="chevron-left" />
            </button>
            <button
              type="button"
              aria-label="Next photo"
              disabled={index === photos.length - 1}
              onClick={() => setIndex(index + 1)}
            >
              <Icon name="chevron-right" />
            </button>
          </div>
        )}
      </div>
    </PopupDialog>
  );
}
