import { useState } from 'react';
import { photoSrcSet } from './imageCopies';
import { MachineSettingsEditor } from './MachineSettingsEditor';
import type { MachinePhoto, MachineSetting } from './types';
import { InlineConfirmButton } from './InlineConfirmButton';
import { Icon } from './Icon';
import { useToast } from './Toast';

export function MachinePhotoDetail({
  photo,
  onClose,
  onUpdate,
  onDelete,
  onChooseAnother,
  onShowHistory,
  onSettingsSaved,
}: {
  photo: MachinePhoto;
  onSettingsSaved?: (settings: MachineSetting[]) => void;
  onClose: () => void;
  onUpdate?: (photo: MachinePhoto, caption: string) => Promise<void>;
  onDelete?: (photo: MachinePhoto) => Promise<void>;
  onChooseAnother?: () => void;
  /** Filters History to the workouts that pinned this machine. */
  onShowHistory?: () => void;
}) {
  const [editingSettings, setEditingSettings] = useState(false);
  const { show: showToast } = useToast();
  const [caption, setCaption] = useState(photo.caption);
  const [imageIndex, setImageIndex] = useState(0);
  const images = photo.images?.length ? photo.images : [photo];
  const image = images[Math.min(imageIndex, images.length - 1)];
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function saveCaption() {
    if (!onUpdate || !caption.trim() || caption.trim() === photo.caption) return;
    setSaving(true);
    setError(null);
    try {
      await onUpdate(photo, caption.trim());
      showToast('Machine name saved');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not update the caption.');
    } finally {
      setSaving(false);
    }
  }

  async function removePhoto() {
    if (!onDelete) return;
    setSaving(true);
    setError(null);
    try {
      await onDelete(photo);
    } catch (deleteError) {
      setError(
        deleteError instanceof Error
          ? deleteError.message
          : 'Could not delete the photo. Try again.',
      );
      setSaving(false);
    }
  }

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
          style={{ background: `#050706 url("${image.thumbnail_url}") center / contain no-repeat` }}
        />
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
          {onUpdate ? (
            <input
              value={caption}
              maxLength={160}
              onChange={(event) => setCaption(event.target.value)}
            />
          ) : (
            <strong>{photo.caption}</strong>
          )}
          {onUpdate && (
            <button
              type="button"
              className="pulse-button primary small"
              onClick={() => void saveCaption()}
              disabled={saving}
            >
              Save name
            </button>
          )}
          {onUpdate && (
            <button
              type="button"
              className="pulse-button secondary small"
              aria-label="Edit machine settings"
              onClick={() => setEditingSettings(true)}
            >
              Edit settings
            </button>
          )}
          {onChooseAnother && (
            <button
              type="button"
              className="photo-choose-other pulse-button secondary small"
              onClick={onChooseAnother}
            >
              Switch photo
            </button>
          )}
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
          {onDelete && (
            <InlineConfirmButton
              className="photo-delete pulse-button danger-soft small"
              label={images.length > 1 ? 'Delete machine' : 'Delete'}
              confirmLabel={images.length > 1 ? 'Delete machine and all photos' : 'Delete photo'}
              confirmationMessage={
                images.length > 1
                  ? 'Also removes these photos from saved workouts.'
                  : 'Also removes this photo from saved workouts.'
              }
              onConfirm={removePhoto}
              disabled={saving}
            />
          )}
          {editingSettings && (
            <MachineSettingsEditor
              exerciseId={photo.exercise_id}
              machinePhotoId={photo.id}
              onChange={(settings) => onSettingsSaved?.(settings)}
              onSaved={() => {
                setEditingSettings(false);
                showToast('Machine settings saved');
              }}
              onCancel={() => setEditingSettings(false)}
            />
          )}
          {error && <p role="alert">{error}</p>}
        </div>
      </div>
    </section>
  );
}
