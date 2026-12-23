import { useEffect, useRef, useState } from 'react';
import { api } from './api';
import { machineRowLabel, machineSettingsLine } from './exerciseMachines';
import { Icon } from './Icon';
import { MachineSheet } from './MachineSheet';
import { useTips } from './Tips';
import type {
  Exercise,
  MachinePhoto,
  MachinePhotoUsage,
  MachineSetting,
  WeightMapping,
} from './types';
import type { WeightUnit } from './weightUnits';

/**
 * The Machine row on an exercise being logged: the machine in use and its settings, opening the
 * exercise's Machine sheet. It also loads the saved machines, and starts on the ones used last.
 */
export function MachineChooser({
  exercise,
  selectedIds,
  settings,
  autoPinLastUsed,
  hidden = false,
  openRequest = 0,
  weightUnit,
  onChange,
  onPhotosLoaded,
  onWeightsSaved,
}: {
  exercise: Exercise;
  selectedIds: string[];
  settings?: MachineSetting[];
  autoPinLastUsed: boolean;
  /** Still loads saved machines and restores the last one used, but draws no row. */
  hidden?: boolean;
  /** Counts up each time the exercise menu asks for the sheet. */
  openRequest?: number;
  weightUnit: WeightUnit;
  /** `chosen` marks a pin the user picked, rather than a restored or automatic one. */
  onChange: (photoIds: string[], settings?: MachineSetting[], chosen?: boolean) => void;
  onPhotosLoaded?: (photos: MachinePhoto[]) => void;
  onWeightsSaved?: (mapping: WeightMapping) => void;
}) {
  const tips = useTips();
  const [photos, setPhotos] = useState<MachinePhotoUsage[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [open, setOpen] = useState(false);
  const autoPinLastUsedRef = useRef(autoPinLastUsed);
  const latest = useRef({ onChange, onPhotosLoaded, selectedIds, settings });

  useEffect(() => {
    latest.current = { onChange, onPhotosLoaded, selectedIds, settings };
  });

  useEffect(() => {
    if (openRequest) setOpen(true);
  }, [openRequest]);

  useEffect(() => {
    let active = true;
    setError(null);
    void Promise.all([
      api.listMachinePhotos(exercise.id),
      autoPinLastUsedRef.current
        ? api.lastUsedMachinePhotos(exercise.id)
        : Promise.resolve([] as MachinePhoto[]),
    ])
      .then(([items, lastUsed]) => {
        if (!active) return;
        setPhotos(items);
        const { selectedIds: chosen, settings: kept, onChange: change } = latest.current;
        // A machine merged since this workout began goes by its new id.
        const canonicalIds = [
          ...new Set(
            chosen.map(
              (id) =>
                items.find(
                  (photo) => photo.id === id || photo.images?.some((image) => image.id === id),
                )?.id ?? id,
            ),
          ),
        ];
        if (canonicalIds.join() !== chosen.join()) change(canonicalIds, kept);
        if (autoPinLastUsedRef.current && chosen.length === 0) {
          change(lastUsed.map((photo) => photo.id));
        }
      })
      .catch((reason) => {
        if (active)
          setError(reason instanceof Error ? reason.message : 'Could not load machine photos.');
      });
    return () => {
      active = false;
    };
  }, [exercise.id, attempt]);

  useEffect(() => {
    if (photos) latest.current.onPhotosLoaded?.(photos);
  }, [photos]);

  // Latest pin first: it supplies the suggested sets, so it sits in front of the stack.
  const pinned = [...selectedIds]
    .reverse()
    .flatMap((id) => photos?.find((photo) => photo.id === id) ?? []);
  const primary = pinned[0];
  const saved = photos?.length ?? 0;
  // The title names the machine; the line under it says only what the name can't.
  const detail = primary
    ? [pinned.length > 1 && `+${pinned.length - 1} more`, machineSettingsLine(settings)]
        .filter(Boolean)
        .join(' · ')
    : saved > 0
      ? `${saved} saved`
      : '';

  return (
    <>
      {!hidden && (
        <div className="machine-photo-picker">
          <button
            type="button"
            className="machine-photo-summary"
            aria-haspopup="dialog"
            aria-label={
              primary
                ? `Machine: ${pinned.map((photo) => photo.caption).join(', ')}`
                : `${machineRowLabel(saved)} for ${exercise.name}`
            }
            onClick={() => {
              tips.learn('machine');
              setOpen(true);
            }}
          >
            {pinned.length > 1 ? (
              <span className="machine-photo-stack" aria-hidden="true">
                {pinned.slice(0, 3).map((photo) => (
                  <img key={photo.id} src={photo.thumbnail_url} alt="" loading="lazy" />
                ))}
              </span>
            ) : primary ? (
              <img src={primary.thumbnail_url} alt="" loading="lazy" />
            ) : (
              <span className="machine-photo-placeholder" aria-hidden="true">
                <Icon name="camera" />
              </span>
            )}
            <span className="machine-photo-summary-copy">
              <strong>{primary?.caption ?? machineRowLabel(saved)}</strong>
              {detail && <small>{detail}</small>}
            </span>
            <span className="machine-photo-chevron" aria-hidden="true">
              <Icon name="chevron-right" />
            </span>
          </button>
        </div>
      )}
      {open && (
        <MachineSheet
          exercise={exercise}
          photos={photos}
          loadError={photos ? null : error}
          onRetry={() => setAttempt((current) => current + 1)}
          onPhotosChange={setPhotos}
          use={{ selectedIds, settings, onChange }}
          weightUnit={weightUnit}
          onWeightsSaved={onWeightsSaved}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
