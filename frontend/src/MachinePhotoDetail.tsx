import { useState } from 'react';
import { photoSrcSet } from './imageCopies';
import { MachinePhotoViewer } from './MachinePhotoViewer';
import type { MachinePhoto } from './types';
import { Icon } from './Icon';

export function MachinePhotoDetail({
  photo,
  onClose,
  onShowHistory,
}: {
  photo: MachinePhoto;
  onClose: () => void;
  /** Filters History to the workouts that pinned this machine. */
  onShowHistory?: () => void;
}) {
  const [imageIndex, setImageIndex] = useState(0);
  const [viewing, setViewing] = useState(false);
  const images = photo.images?.length ? photo.images : [photo];
  const image = images[Math.min(imageIndex, images.length - 1)];

  return (
    <section className="photo-detail panel" aria-label={photo.caption}>
      <div>
        <button
          className="photo-detail-close pulse-button secondary small"
          type="button"
          onClick={onClose}
        >
          Close
        </button>
        <button
          type="button"
          className="photo-detail-view"
          aria-label={`View ${photo.caption} full screen`}
          aria-haspopup="dialog"
          onClick={() => setViewing(true)}
        >
          <img
            key={image.id}
            src={image.full_url}
            srcSet={photoSrcSet(image, { full: true })}
            sizes="(min-width: 44rem) 38rem, calc(100vw - 5rem)"
            width={image.width}
            height={image.height}
            alt={photo.caption}
            decoding="async"
            // The thumbnail the list already loaded shows until the sharper copy arrives.
            style={{
              background: `#050706 url("${image.thumbnail_url}") center / contain no-repeat`,
            }}
          />
        </button>
        {images.length > 1 && (
          <div className="machine-photo-gallery" aria-label="Merged machine photos">
            {images.map((item, index) => (
              <button
                type="button"
                key={item.id}
                aria-label={`View photo ${index + 1} of ${images.length}`}
                aria-pressed={imageIndex === index}
                onClick={() => setImageIndex(index)}
              >
                <img src={item.thumbnail_url} alt="" />
              </button>
            ))}
          </div>
        )}
        <div className="photo-detail-caption">
          <strong>{photo.caption}</strong>
          {onShowHistory && (
            <button
              type="button"
              className="photo-machine-history pulse-button secondary small"
              onClick={onShowHistory}
            >
              <Icon name="filter" />
              All workouts on this machine
            </button>
          )}
        </div>
      </div>
      {viewing && (
        <MachinePhotoViewer machine={photo} startId={image.id} onClose={() => setViewing(false)} />
      )}
    </section>
  );
}
