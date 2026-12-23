import { useEffect, useState, type ReactNode } from 'react';
import { api } from './api';
import {
  NO_MACHINES_NOTE,
  machineMatch,
  machineSettingsLine,
  machineUsageDetail,
  machineUsageLine,
  normaliseSavedNotice,
  normaliseStatus,
  severalMachinesNote,
  switchedNormalise,
} from './exerciseMachines';
import { Icon } from './Icon';
import { InlineConfirmButton } from './InlineConfirmButton';
import { MachinePhotoMergePicker } from './MachinePhotoMergePicker';
import { MachinePhotoViewer } from './MachinePhotoViewer';
import { MachineSettingsEditor } from './MachineSettingsEditor';
import { MachineWeightsDialog } from './MachineWeightsDialog';
import { pinnedAfterMerge } from './machinePhotoMerge';
import { hasLikelyDuplicateMachines } from './machineUsage';
import { optimisePhoto } from './photoOptimise';
import { PopupDialog } from './PopupDialog';
import { invalidateRevisionCache } from './revisionReadCache';
import { useTips } from './Tips';
import { useToast } from './Toast';
import type {
  Exercise,
  ExerciseProgress,
  MachinePhotoUsage,
  MachineSetting,
  WeightMapping,
} from './types';
import { localDate } from './utils';
import type { WeightUnit } from './weightUnits';
import './machineSheet.css';

const PHOTO_TYPES = 'image/jpeg,image/png,image/webp,image/heic,image/heif';
const reasonText = (reason: unknown, fallback: string) =>
  reason instanceof Error ? reason.message : fallback;

/** The machines a live or edited workout's exercise is on. Without it, the sheet only manages them. */
export interface MachineUse {
  selectedIds: string[];
  settings?: MachineSetting[];
  /** `chosen` marks a pin the user picked, rather than one a merge moved. */
  onChange: (photoIds: string[], settings?: MachineSetting[], chosen?: boolean) => void;
}

type View =
  | { kind: 'list' }
  | { kind: 'add'; file: File; previewUrl: string }
  | { kind: 'merge' }
  | { kind: 'machine'; id: string };

/**
 * An exercise's Machine option: its saved machines with their photos and settings, adding and
 * merging them, and normalising their weights. Opened while logging, where a tap chooses the
 * machine, and from the exercise's progress.
 */
export function MachineSheet({
  exercise,
  photos,
  loadError = null,
  onRetry,
  onPhotosChange,
  use,
  weightUnit,
  onWeightsSaved,
  onShowHistory,
  onClose,
}: {
  exercise: Exercise;
  /** Null while they load. */
  photos: MachinePhotoUsage[] | null;
  loadError?: string | null;
  onRetry?: () => void;
  onPhotosChange: (photos: MachinePhotoUsage[]) => void;
  use?: MachineUse;
  weightUnit: WeightUnit;
  /** Normalising changed, so progress and personal records read differently. */
  onWeightsSaved?: (mapping: WeightMapping) => void;
  /** Lists the workouts done on a machine. */
  onShowHistory?: (machine: MachinePhotoUsage) => void;
  onClose: () => void;
}) {
  const { show: showToast } = useToast();
  const tips = useTips();
  const [view, setView] = useState<View>({ kind: 'list' });
  const [viewing, setViewing] = useState<MachinePhotoUsage | null>(null);
  const machines = photos ?? [];
  const weights = useMachineWeights(exercise.id, machines);
  const today = localDate();
  const severalNote = severalMachinesNote(use?.selectedIds.length ?? 0);
  const toList = () => setView({ kind: 'list' });
  const opened = view.kind === 'machine' ? machines.find((item) => item.id === view.id) : undefined;

  useEffect(
    () => () => {
      if (view.kind === 'add') URL.revokeObjectURL(view.previewUrl);
    },
    [view],
  );

  function weightsSaved(mapping: WeightMapping) {
    weights.setMapping(mapping);
    invalidateRevisionCache(`weight-mapping:${exercise.id}`);
    invalidateRevisionCache(`exercise-progress:${exercise.id}:`);
    if (mapping.enabled) tips.learn('normalise');
    onWeightsSaved?.(mapping);
  }

  function toggleUse(id: string) {
    if (!use) return;
    use.onChange(
      use.selectedIds.includes(id)
        ? use.selectedIds.filter((current) => current !== id)
        : [...use.selectedIds, id],
      undefined,
      true,
    );
  }

  async function add(file: File, caption: string, settings: MachineSetting[]) {
    const photo = await api.uploadMachinePhoto(
      exercise.id,
      await optimisePhoto(file),
      caption,
      settings,
    );
    onPhotosChange([
      { ...photo, exercise_name: exercise.name, workout_count: 0, last_used_date: null },
      ...machines,
    ]);
    showToast('Machine saved');
    if (!use) {
      toList();
      return;
    }
    // Back to the set being logged, which is now on the new machine.
    use.onChange([...new Set([...use.selectedIds, photo.id])], settings, true);
    onClose();
  }

  const title =
    view.kind === 'add'
      ? 'New machine'
      : view.kind === 'merge'
        ? 'Merge machines'
        : (opened?.caption ?? 'Machine');

  return (
    <>
      <PopupDialog
        variant="sheet"
        size="tall"
        title={title}
        kicker={exercise.name}
        className="machine-sheet"
        onBack={view.kind === 'list' ? undefined : toList}
        onClose={onClose}
      >
        <div className="machine-sheet-body">
          {view.kind === 'add' ? (
            <NewMachine key={view.previewUrl} view={view} exercise={exercise} onSave={add} />
          ) : view.kind === 'merge' ? (
            <MachinePhotoMergePicker
              exerciseId={exercise.id}
              photos={machines}
              onCancel={toList}
              onMerged={(merged, sourceIds) => {
                tips.learn('mergeMachines');
                onPhotosChange([merged, ...machines.filter(({ id }) => !sourceIds.includes(id))]);
                if (use) {
                  const next = pinnedAfterMerge(use.selectedIds, merged.id, sourceIds);
                  if (next.join() !== use.selectedIds.join()) use.onChange(next, use.settings);
                }
                setView({ kind: 'machine', id: merged.id });
                showToast('Machines merged');
              }}
            />
          ) : opened ? (
            <MachineDetails
              key={opened.id}
              machine={opened}
              onView={() => setViewing(opened)}
              onRenamed={(caption) =>
                onPhotosChange(
                  machines.map((item) => (item.id === opened.id ? { ...item, caption } : item)),
                )
              }
              onSettingsSaved={(settings) => {
                // The machine in use records its new settings with this workout too.
                if (use?.selectedIds.at(-1) === opened.id) use.onChange(use.selectedIds, settings);
              }}
              onShowHistory={
                onShowHistory && opened.workout_count > 0 ? () => onShowHistory(opened) : undefined
              }
              onDeleted={() => {
                onPhotosChange(machines.filter(({ id }) => id !== opened.id));
                if (use?.selectedIds.includes(opened.id)) {
                  use.onChange(
                    use.selectedIds.filter((id) => id !== opened.id),
                    undefined,
                    true,
                  );
                }
                toList();
                showToast('Machine deleted');
              }}
            />
          ) : (
            <>
              {loadError ? (
                <div className="machine-sheet-note" role="alert">
                  {loadError}
                  {onRetry && (
                    <button type="button" className="pulse-button link small" onClick={onRetry}>
                      Retry
                    </button>
                  )}
                </div>
              ) : photos === null ? (
                <p className="machine-sheet-note" role="status">
                  Loading machines…
                </p>
              ) : machines.length === 0 ? (
                <p className="machine-sheet-note">{NO_MACHINES_NOTE}</p>
              ) : (
                <ul
                  className="machine-list"
                  aria-label={use ? 'Machine in this workout' : 'Saved machines'}
                >
                  {machines.map((machine) => (
                    <MachineRow
                      key={machine.id}
                      machine={machine}
                      today={today}
                      chosen={use ? use.selectedIds.includes(machine.id) : null}
                      settings={
                        use?.selectedIds.at(-1) === machine.id
                          ? machineSettingsLine(use.settings)
                          : ''
                      }
                      match={machineMatch(weights.mapping, machine.id, weightUnit)}
                      onChoose={() =>
                        use ? toggleUse(machine.id) : setView({ kind: 'machine', id: machine.id })
                      }
                      onView={() => setViewing(machine)}
                      onDetails={() => setView({ kind: 'machine', id: machine.id })}
                    />
                  ))}
                </ul>
              )}
              {severalNote && <p className="machine-sheet-note">{severalNote}</p>}
              {!loadError && photos !== null && (
                <div className="machine-sheet-add" role="group" aria-label="Add a machine">
                  <PhotoInput camera onPick={(next) => setView({ kind: 'add', ...next })}>
                    <Icon name="camera" /> Take photo
                  </PhotoInput>
                  <PhotoInput onPick={(next) => setView({ kind: 'add', ...next })}>
                    <Icon name="plus" /> Choose photo
                  </PhotoInput>
                </div>
              )}
              {machines.length > 1 && (
                <button
                  type="button"
                  className="machine-sheet-merge text-link"
                  onClick={() => setView({ kind: 'merge' })}
                >
                  {hasLikelyDuplicateMachines(machines.map(({ caption }) => caption))
                    ? 'Saved the same machine twice? Merge them'
                    : 'Merge duplicates'}
                </button>
              )}
              {photos !== null && machines.length > 0 && (
                <NormaliseWeights
                  exercise={exercise}
                  saved={machines.length}
                  weights={weights}
                  weightUnit={weightUnit}
                  onSaved={weightsSaved}
                />
              )}
            </>
          )}
        </div>
      </PopupDialog>
      {viewing && <MachinePhotoViewer machine={viewing} onClose={() => setViewing(null)} />}
    </>
  );
}

/** The Machine option outside a workout, such as on the exercise's progress. */
export function SavedMachineSheet({
  onMachinesChange,
  ...sheet
}: Omit<
  Parameters<typeof MachineSheet>[0],
  'photos' | 'loadError' | 'onRetry' | 'onPhotosChange'
> & {
  /** A machine was added, renamed, merged or deleted. */
  onMachinesChange?: () => void;
}) {
  const [photos, setPhotos] = useState<MachinePhotoUsage[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const exerciseId = sheet.exercise.id;
  useEffect(() => {
    let active = true;
    setError(null);
    api.listMachinePhotos(exerciseId).then(
      (items) => {
        if (active) setPhotos(items);
      },
      (reason: unknown) => {
        if (active) setError(reasonText(reason, 'Could not load machine photos.'));
      },
    );
    return () => {
      active = false;
    };
  }, [exerciseId, attempt]);
  return (
    <MachineSheet
      {...sheet}
      photos={photos}
      loadError={error}
      onRetry={() => setAttempt((current) => current + 1)}
      onPhotosChange={(next) => {
        setPhotos(next);
        onMachinesChange?.();
      }}
    />
  );
}

function MachineRow({
  machine,
  today,
  chosen,
  settings,
  match,
  onChoose,
  onView,
  onDetails,
}: {
  machine: MachinePhotoUsage;
  today: string;
  /** Whether this workout uses it, or null outside a workout. */
  chosen: boolean | null;
  settings: string;
  match: ReturnType<typeof machineMatch>;
  onChoose: () => void;
  onView: () => void;
  onDetails: () => void;
}) {
  const photoCount = machine.images?.length ?? 1;
  return (
    <li className={chosen ? 'machine-row is-chosen' : 'machine-row'} data-machine-id={machine.id}>
      <button
        type="button"
        className="machine-row-photo"
        aria-label={`View ${machine.caption}${photoCount > 1 ? `, ${photoCount} photos` : ''}`}
        aria-haspopup="dialog"
        onClick={onView}
      >
        <img src={machine.thumbnail_url} alt="" loading="lazy" />
        {photoCount > 1 && <span aria-hidden="true">{photoCount}</span>}
      </button>
      <button
        type="button"
        className="machine-row-choose"
        aria-pressed={chosen ?? undefined}
        onClick={onChoose}
      >
        <span>
          <strong>{machine.caption}</strong>
          <small>{machineUsageLine(machine, today)}</small>
          {settings && <small className="machine-row-settings">{settings}</small>}
          {match && (
            <small
              className={match.reference ? 'machine-row-match is-reference' : 'machine-row-match'}
            >
              {match.reference && <span aria-hidden="true">★ </span>}
              {match.text}
            </small>
          )}
        </span>
        {chosen !== null && (
          <span className="machine-row-tick" aria-hidden="true">
            <Icon name="check" />
          </span>
        )}
      </button>
      <button
        type="button"
        className="machine-row-details"
        aria-label={`Settings and options for ${machine.caption}`}
        onClick={onDetails}
      >
        <Icon name="chevron-right" />
      </button>
    </li>
  );
}

function PhotoInput({
  camera = false,
  onPick,
  children,
}: {
  camera?: boolean;
  onPick: (picked: { file: File; previewUrl: string }) => void;
  children: ReactNode;
}) {
  return (
    <label>
      {children}
      <input
        className="sr-only"
        type="file"
        accept={PHOTO_TYPES}
        capture={camera ? 'environment' : undefined}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) onPick({ file, previewUrl: URL.createObjectURL(file) });
        }}
      />
    </label>
  );
}

function NewMachine({
  view,
  exercise,
  onSave,
}: {
  view: { file: File; previewUrl: string };
  exercise: Exercise;
  onSave: (file: File, caption: string, settings: MachineSetting[]) => Promise<void>;
}) {
  const [caption, setCaption] = useState('');
  return (
    <section className="machine-details">
      <img className="machine-details-photo" src={view.previewUrl} alt="New machine preview" />
      <label className="machine-details-name">
        Machine name
        <input
          autoFocus
          value={caption}
          maxLength={160}
          placeholder="Such as Cybex leg press"
          onChange={(event) => setCaption(event.target.value)}
        />
      </label>
      <MachineSettingsEditor
        exerciseId={exercise.id}
        initialSettings={[]}
        onChange={() => undefined}
        saveLabel="Save machine"
        onSave={async (settings) => {
          if (!caption.trim()) throw new Error('Enter the machine name before saving the photo.');
          await onSave(view.file, caption.trim(), settings);
          return { settings };
        }}
      />
    </section>
  );
}

function MachineDetails({
  machine,
  onView,
  onRenamed,
  onSettingsSaved,
  onShowHistory,
  onDeleted,
}: {
  machine: MachinePhotoUsage;
  onView: () => void;
  onRenamed: (caption: string) => void;
  onSettingsSaved: (settings: MachineSetting[]) => void;
  onShowHistory?: () => void;
  onDeleted: () => void;
}) {
  const { show: showToast } = useToast();
  const [caption, setCaption] = useState(machine.caption);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const several = (machine.images?.length ?? 1) > 1;

  async function rename() {
    const name = caption.trim();
    if (!name || name === machine.caption) return;
    setSaving(true);
    setError(null);
    try {
      onRenamed((await api.updateMachinePhoto(machine.id, name)).caption);
      showToast('Machine name saved');
    } catch (reason) {
      setError(reasonText(reason, 'Could not save the machine name.'));
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    setSaving(true);
    setError(null);
    try {
      await api.deleteMachinePhoto(machine.id, true);
      onDeleted();
    } catch (reason) {
      setError(reasonText(reason, 'Could not delete the machine. Try again.'));
      setSaving(false);
    }
  }

  return (
    <section className="machine-details">
      <button
        type="button"
        className="machine-details-view"
        aria-label={`View ${machine.caption} full screen`}
        aria-haspopup="dialog"
        onClick={onView}
      >
        <img className="machine-details-photo" src={machine.full_url} alt="" />
        <span aria-hidden="true">
          <Icon name="expand" />
          {several && `${machine.images!.length} photos`}
        </span>
      </button>
      <p className="machine-sheet-note">{machineUsageDetail(machine, localDate())}</p>
      <form
        className="machine-details-name"
        onSubmit={(event) => {
          event.preventDefault();
          void rename();
        }}
      >
        <label>
          Machine name
          <input
            value={caption}
            maxLength={160}
            onChange={(event) => setCaption(event.target.value)}
          />
        </label>
        <button type="submit" className="pulse-button secondary small" disabled={saving}>
          Save name
        </button>
      </form>
      <MachineSettingsEditor
        exerciseId={machine.exercise_id}
        machinePhotoId={machine.id}
        onChange={() => undefined}
        saveLabel="Save settings"
        onSave={async (settings) => {
          const saved = await api
            .saveMachineSettings(machine.exercise_id, settings, machine.id)
            .catch(() => {
              throw new Error('Could not save settings. Try again.');
            });
          onSettingsSaved(saved.settings);
          showToast('Machine settings saved');
          return saved;
        }}
      />
      <div className="machine-details-actions">
        {onShowHistory && (
          <button type="button" className="pulse-button secondary small" onClick={onShowHistory}>
            <Icon name="filter" /> All workouts on this machine
          </button>
        )}
        <InlineConfirmButton
          className="pulse-button danger-soft small"
          label="Delete machine"
          confirmLabel={several ? 'Delete machine and all photos' : 'Delete machine and photo'}
          confirmationMessage={
            several
              ? 'Also removes these photos from saved workouts.'
              : 'Also removes this photo from saved workouts.'
          }
          onConfirm={remove}
          disabled={saving}
        />
      </div>
      {error && (
        <p className="machine-photo-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}

interface MachineWeights {
  mapping: WeightMapping | null;
  progress: ExerciseProgress | null;
  failed: boolean;
  setMapping: (mapping: WeightMapping) => void;
  retry: () => void;
}

/** How the machines compare, and the sessions that matches come from, once two are saved. */
function useMachineWeights(exerciseId: string, machines: MachinePhotoUsage[]): MachineWeights {
  const [loaded, setLoaded] = useState<{
    mapping: WeightMapping;
    progress: ExerciseProgress;
  } | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // Read again after a machine is added, renamed, merged or deleted.
  const saved =
    machines.length > 1 ? machines.map(({ id, caption }) => `${id} ${caption}`).join('\n') : '';
  useEffect(() => {
    if (!saved) {
      setLoaded(null);
      return;
    }
    let cancelled = false;
    setFailed(false);
    void Promise.all([api.getWeightMapping(exerciseId), api.exerciseProgress(exerciseId)]).then(
      ([mapping, progress]) => {
        if (!cancelled && mapping && progress) setLoaded({ mapping, progress });
      },
      () => {
        if (!cancelled) setFailed(true);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [exerciseId, saved, attempt]);
  return {
    mapping: loaded?.mapping ?? null,
    progress: loaded?.progress ?? null,
    failed,
    setMapping: (mapping) => setLoaded((current) => current && { ...current, mapping }),
    retry: () => setAttempt((current) => current + 1),
  };
}

function NormaliseWeights({
  exercise,
  saved,
  weights,
  weightUnit,
  onSaved,
}: {
  exercise: Exercise;
  saved: number;
  weights: MachineWeights;
  weightUnit: WeightUnit;
  onSaved: (mapping: WeightMapping) => void;
}) {
  const { show: showToast } = useToast();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [adjusting, setAdjusting] = useState(false);
  const { mapping, progress, failed } = weights;
  const status = normaliseStatus(mapping, saved);

  async function toggle() {
    if (!mapping || !progress || saving) return;
    setSaving(true);
    setError(null);
    try {
      const next = await api.saveWeightMapping(
        exercise.id,
        switchedNormalise(mapping, progress, localDate(), weightUnit),
      );
      onSaved(next);
      showToast(normaliseSavedNotice(next));
    } catch (reason) {
      setError(reasonText(reason, 'Could not save machine weights.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="machine-normalise" aria-label="Normalise weights">
      <div className="notification-setting-row">
        <div>
          <strong>Normalise weights</strong>
          <small id="machine-normalise-note">{status.note}</small>
        </div>
        <button
          type="button"
          role="switch"
          aria-label="Normalise weights"
          aria-describedby="machine-normalise-note"
          aria-checked={status.on}
          className={status.on ? 'is-on' : ''}
          disabled={!status.ready || !mapping || !progress || saving}
          onClick={() => void toggle()}
        >
          <span />
          {status.on ? 'On' : 'Off'}
        </button>
      </div>
      {status.on && (
        <button
          type="button"
          className="machine-normalise-adjust text-link"
          aria-haspopup="dialog"
          onClick={() => setAdjusting(true)}
        >
          Adjust matches <Icon name="chevron-right" />
        </button>
      )}
      {(error || (failed && status.ready)) && (
        <div className="machine-sheet-note" role="alert">
          {error ?? 'Could not load how these machines compare.'}
          {!error && (
            <button type="button" className="pulse-button link small" onClick={weights.retry}>
              Retry
            </button>
          )}
        </div>
      )}
      {adjusting && mapping && progress && (
        <MachineWeightsDialog
          exerciseId={exercise.id}
          exerciseName={exercise.name}
          mapping={mapping}
          progress={progress}
          weightUnit={weightUnit}
          onClose={() => setAdjusting(false)}
          onSaved={(next) => {
            setAdjusting(false);
            onSaved(next);
            showToast('Machine weights saved');
          }}
        />
      )}
    </section>
  );
}
