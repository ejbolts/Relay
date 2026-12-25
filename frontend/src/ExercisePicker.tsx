import {
  startTransition,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { api } from './api';
import { CreateExerciseDialog } from './lazyScreens';
import { exerciseNameFromSearch } from './exerciseCreation';
import { ExerciseEquipmentFilter } from './ExerciseEquipmentFilter';
import { EXERCISE_BODY_PARTS, matchesExerciseFilters } from './exerciseFilters';
import {
  machinesByExercise,
  resolveMachineChoices,
  type ExerciseMachineChoices,
} from './exerciseMachineChoices';
import { ExercisePickerRow } from './ExercisePickerRow';
import { rankExerciseSearchMatches } from './exerciseSearch';
import { motionReduced } from './motion';
import { optimisePhoto } from './photoOptimise';
import { PopupDialog } from './PopupDialog';
import { CATEGORY_LABELS } from './trainingSummary';
import type { Exercise, ExerciseCreateInput, MachinePhotoUsage, WorkoutCategory } from './types';
import { useTapOnShownRow } from './useTapOnShownRow';
import { itemsInSelectionOrder, localDate } from './utils';
import { supersetGroupName } from './workoutSupersets';
import './exercisePicker.css';

const titleCase = exerciseNameFromSearch;

/** Rows drawn first: more than any screen shows, a small part of the whole list. */
const FIRST_ROWS = 16;
/** Lets the first rows reach the screen before the others are drawn. */
const OTHER_ROWS_DELAY_MS = 250;
const NO_MACHINES: MachinePhotoUsage[] = [];

export function ExercisePicker({
  exercises,
  excludedIds,
  recentExerciseIds,
  lastDoneDates,
  onFavoriteChange,
  onCreateExercise,
  singleSelect = false,
  workoutCategory,
  onChoose,
  onCreateSuperset,
  onClose,
}: {
  exercises: Exercise[];
  excludedIds: string[];
  /** The workout's type, which an exercise created from a search starts in. */
  workoutCategory?: WorkoutCategory;
  recentExerciseIds: string[];
  /** Each exercise's latest workout date, shown beside its tags. */
  lastDoneDates?: ReadonlyMap<string, string>;
  onFavoriteChange: (exerciseId: string, isFavorite: boolean) => Promise<void>;
  onCreateExercise: (input: ExerciseCreateInput) => Promise<Exercise>;
  singleSelect?: boolean;
  onChoose: (exercises: Exercise[], machineChoices: ExerciseMachineChoices) => void;
  onCreateSuperset?: (exercises: Exercise[], machineChoices: ExerciseMachineChoices) => void;
  onClose: () => void;
}) {
  const [search, setSearch] = useState('');
  const [today] = useState(localDate);
  const [savedMachines, setSavedMachines] = useState<ReadonlyMap<string, MachinePhotoUsage[]>>(
    () => new Map(),
  );
  // Only choices the user made; selected exercises otherwise preselect their last-used machine.
  const [machineChoices, setMachineChoices] = useState<ExerciseMachineChoices>({});
  const [openMachinesId, setOpenMachinesId] = useState<string | null>(null);
  const [bodyPart, setBodyPart] = useState<WorkoutCategory | 'all'>('all');
  const [customOnly, setCustomOnly] = useState(false);
  const [equipment, setEquipment] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [favoriteSavingIds, setFavoriteSavingIds] = useState<string[]>([]);
  const [createExerciseOpen, setCreateExerciseOpen] = useState(false);
  // Created from a search with no match: named after it, in the workout's type.
  const [createFromSearch, setCreateFromSearch] = useState(false);
  const [pickerError, setPickerError] = useState<string | null>(null);
  const [viewport, setViewport] = useState(() => {
    const visualViewport = window.visualViewport;
    return {
      height: visualViewport?.height ?? window.innerHeight,
      top: visualViewport?.offsetTop ?? 0,
      keyboardVisible: false,
    };
  });
  const listRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  // Read once: asking the browser for the height again on each draw makes it lay out the page.
  const initialViewportHeightRef = useRef(viewport.height);
  const typed = search.trim();
  // The results follow the letters, so a letter shows at once on a slow phone.
  const query = useDeferredValue(typed);
  const sections = useMemo(() => {
    const available = exercises.filter(
      (exercise) =>
        !exercise.hidden &&
        !excludedIds.includes(exercise.id) &&
        matchesExerciseFilters(exercise, bodyPart, equipment, customOnly),
    );
    if (query) {
      return [
        {
          title: 'Search results',
          exercises: rankExerciseSearchMatches(available, query, recentExerciseIds),
        },
      ];
    }
    const favorites = available.filter((exercise) => exercise.is_favorite);
    const recentlyUsed = recentExerciseIds
      .slice(0, 10)
      .map((id) => available.find((exercise) => exercise.id === id))
      .filter((exercise): exercise is Exercise => Boolean(exercise && !exercise.is_favorite));
    const featuredIds = new Set([...favorites, ...recentlyUsed].map((exercise) => exercise.id));
    return [
      { title: 'Favorites', exercises: favorites },
      { title: 'Recently used', exercises: recentlyUsed },
      {
        title: bodyPart === 'all' ? 'All exercises' : `${CATEGORY_LABELS[bodyPart]} exercises`,
        exercises: available.filter((exercise) => !featuredIds.has(exercise.id)),
      },
    ];
  }, [exercises, excludedIds, recentExerciseIds, query, bodyPart, equipment, customOnly]);
  const visibleExerciseCount = sections.reduce(
    (count, section) => count + section.exercises.length,
    0,
  );
  // Drawing the whole list is most of the wait, so opening and each search start with the rows in
  // reach. The others follow by themselves, or at once when the list is touched, scrolled or used
  // with the keyboard. They are drawn in a transition, so a row tapped meanwhile is chosen without
  // waiting for them.
  const [allRowsFor, setAllRowsFor] = useState<string | null>(null);
  const allRowsAskedRef = useRef<string | null>(null);
  const drawAllRows = useCallback(() => {
    if (allRowsAskedRef.current === query) return;
    allRowsAskedRef.current = query;
    startTransition(() => setAllRowsFor(query));
  }, [query]);
  let rowsLeft = allRowsFor === query ? Infinity : FIRST_ROWS;
  const drawnSections = sections.map((section) => {
    const drawn = section.exercises.slice(0, rowsLeft);
    rowsLeft -= drawn.length;
    return { ...section, exercises: drawn };
  });
  const tapOnShownRow = useTapOnShownRow(
    sections.flatMap((section) => section.exercises.map((exercise) => exercise.id)).join(),
  );
  const resolvedMachineChoices = resolveMachineChoices(selectedIds, savedMachines, machineChoices);

  // Every row gets the same handlers each time, so only the rows that changed are drawn again.
  const toggleExercise = useCallback(
    (exerciseId: string, wasSelected: boolean, hasMachines: boolean) => {
      setSelectedIds((current) =>
        current.includes(exerciseId)
          ? current.filter((id) => id !== exerciseId)
          : singleSelect
            ? [exerciseId]
            : [...current, exerciseId],
      );
      if (wasSelected) {
        setMachineChoices((current) => {
          const next = { ...current };
          delete next[exerciseId];
          return next;
        });
        setOpenMachinesId((current) => (current === exerciseId ? null : current));
      } else {
        if (singleSelect) setMachineChoices({});
        if (hasMachines) setOpenMachinesId(exerciseId);
      }
      searchRef.current?.blur();
    },
    [singleSelect],
  );

  /** Records a machine for an exercise, picking the exercise too when it was not selected. */
  const recordMachineChoice = useCallback(
    (exerciseId: string, machineId: string | null, selected: boolean) => {
      setMachineChoices((current) =>
        singleSelect && !selected
          ? { [exerciseId]: machineId }
          : { ...current, [exerciseId]: machineId },
      );
      if (selected) return;
      setSelectedIds((current) =>
        singleSelect
          ? [exerciseId]
          : current.includes(exerciseId)
            ? current
            : [...current, exerciseId],
      );
    },
    [singleSelect],
  );

  const addMachine = useCallback(
    async (exercise: Exercise, file: File, caption: string, selected: boolean) => {
      const upload = await optimisePhoto(file);
      const photo = await api.uploadMachinePhoto(exercise.id, upload, caption);
      setSavedMachines((current) => {
        const next = new Map(current);
        next.set(exercise.id, [
          ...(current.get(exercise.id) ?? []),
          { ...photo, exercise_name: exercise.name, workout_count: 0, last_used_date: null },
        ]);
        return next;
      });
      recordMachineChoice(exercise.id, photo.id, selected);
    },
    [recordMachineChoice],
  );

  const onFavoriteChangeRef = useRef(onFavoriteChange);
  onFavoriteChangeRef.current = onFavoriteChange;
  const toggleFavorite = useCallback(async (exercise: Exercise) => {
    setFavoriteSavingIds((current) => [...current, exercise.id]);
    setPickerError(null);
    try {
      await onFavoriteChangeRef.current(exercise.id, !exercise.is_favorite);
    } catch (error) {
      setPickerError(error instanceof Error ? error.message : 'Could not update this favorite.');
    } finally {
      setFavoriteSavingIds((current) => current.filter((id) => id !== exercise.id));
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(drawAllRows, OTHER_ROWS_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [drawAllRows]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: 0 });
  }, [query, bodyPart, equipment, customOnly]);

  useEffect(() => {
    let active = true;
    api.listAllMachinePhotos().then(
      (machines) => {
        if (active) setSavedMachines(machinesByExercise(machines));
      },
      // Without saved machines the picker still adds exercises; the logger offers machines.
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    // Once the strip has opened, keep the exercise and its machines in view.
    if (!openMachinesId) return;
    const timer = window.setTimeout(
      () => {
        const list = listRef.current;
        const row = [...(list?.querySelectorAll<HTMLElement>('[data-exercise-id]') ?? [])].find(
          (item) => item.dataset.exerciseId === openMachinesId,
        );
        if (!list || !row) return;
        const listBox = list.getBoundingClientRect();
        const rowBox = row.getBoundingClientRect();
        const overflow = Math.min(rowBox.bottom - listBox.bottom, rowBox.top - listBox.top);
        if (overflow > 0) {
          list.scrollTo?.({
            top: list.scrollTop + overflow + 8,
            behavior: motionReduced() ? 'auto' : 'smooth',
          });
        }
      },
      motionReduced() ? 0 : 380,
    );
    return () => window.clearTimeout(timer);
  }, [openMachinesId]);

  useEffect(() => {
    const visualViewport = window.visualViewport;
    const updateViewport = () => {
      const height = visualViewport?.height ?? window.innerHeight;
      const top = visualViewport?.offsetTop ?? 0;
      const keyboardVisible = initialViewportHeightRef.current - height > 100;
      setViewport((current) =>
        current.height === height &&
        current.top === top &&
        current.keyboardVisible === keyboardVisible
          ? current
          : { height, top, keyboardVisible },
      );
    };

    updateViewport();
    visualViewport?.addEventListener('resize', updateViewport);
    visualViewport?.addEventListener('scroll', updateViewport);
    window.addEventListener('resize', updateViewport);
    return () => {
      visualViewport?.removeEventListener('resize', updateViewport);
      visualViewport?.removeEventListener('scroll', updateViewport);
      window.removeEventListener('resize', updateViewport);
    };
  }, []);

  // A tall sheet: most of the screen, or the whole visible area above the keyboard.
  const pickerHeight = viewport.keyboardVisible
    ? Math.max(280, viewport.height - 24)
    : Math.min(704, viewport.height - 32);
  const viewportStyle = {
    '--exercise-picker-viewport-top': `${viewport.top}px`,
    '--exercise-picker-viewport-height': `${viewport.height}px`,
    '--exercise-picker-height': `${pickerHeight}px`,
  } as CSSProperties;

  return (
    <>
      <PopupDialog
        variant="sheet"
        size="tall"
        title={singleSelect ? 'Switch exercise' : 'Select exercise'}
        className={`exercise-picker${viewport.keyboardVisible ? ' keyboard-visible' : ''}`}
        style={viewportStyle}
        onClose={onClose}
      >
        <div className="exercise-search-row">
          <label className="exercise-search-wrap">
            <span aria-hidden="true">⌕</span>
            <input
              ref={searchRef}
              className="exercise-search"
              aria-label="Search exercises"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search…"
            />
          </label>
          <button
            type="button"
            className="create-exercise-trigger"
            aria-label="Create new exercise"
            aria-haspopup="dialog"
            onClick={() => {
              setCreateFromSearch(false);
              setCreateExerciseOpen(true);
            }}
          >
            +
          </button>
        </div>
        <div className="exercise-filter-selects">
          <select
            aria-label="Body part"
            value={bodyPart}
            onChange={(event) => setBodyPart(event.target.value as WorkoutCategory | 'all')}
          >
            <option value="all">Body part</option>
            {EXERCISE_BODY_PARTS.map((category) => (
              <option key={category} value={category}>
                {CATEGORY_LABELS[category]}
              </option>
            ))}
          </select>
          <ExerciseEquipmentFilter
            exercises={exercises}
            value={equipment}
            onChange={setEquipment}
            customOnly={customOnly}
            onCustomOnlyChange={setCustomOnly}
          />
        </div>
        <div
          className="exercise-list"
          ref={listRef}
          onTouchStart={drawAllRows}
          onWheel={drawAllRows}
          onScroll={drawAllRows}
          onKeyDown={drawAllRows}
          {...tapOnShownRow}
        >
          {drawnSections.map(
            (section) =>
              section.exercises.length > 0 && (
                <section className="exercise-list-section" key={section.title}>
                  <h3>{section.title}</h3>
                  {section.exercises.map((exercise) => {
                    const selected = selectedIds.includes(exercise.id);
                    return (
                      <ExercisePickerRow
                        key={exercise.id}
                        exercise={exercise}
                        query={query}
                        today={today}
                        lastDone={lastDoneDates?.get(exercise.id)}
                        selected={selected}
                        machines={savedMachines.get(exercise.id) ?? NO_MACHINES}
                        machinesOpen={openMachinesId === exercise.id}
                        chosenMachineId={
                          selected ? (resolvedMachineChoices[exercise.id] ?? null) : null
                        }
                        savingFavorite={favoriteSavingIds.includes(exercise.id)}
                        onToggle={toggleExercise}
                        onToggleFavorite={toggleFavorite}
                        onShowMachines={setOpenMachinesId}
                        onChooseMachine={recordMachineChoice}
                        onAddMachine={addMachine}
                      />
                    );
                  })}
                </section>
              ),
          )}
          {!visibleExerciseCount && (
            <div className="exercise-picker-empty">
              <p className="muted-empty">No exercises match that search.</p>
              {query && (
                <button
                  type="button"
                  className="exercise-picker-create"
                  aria-haspopup="dialog"
                  onClick={() => {
                    setCreateFromSearch(true);
                    setCreateExerciseOpen(true);
                  }}
                >
                  Create “{titleCase(query)}”
                </button>
              )}
            </div>
          )}
          {pickerError && <p className="inline-error">{pickerError}</p>}
        </div>
        {selectedIds.length > 0 && (
          <div className={`exercise-picker-actions ${singleSelect ? 'single-action' : ''}`}>
            {!singleSelect && (
              <button
                className="create-superset-button"
                type="button"
                disabled={selectedIds.length < 2}
                onClick={() =>
                  onCreateSuperset?.(
                    itemsInSelectionOrder(exercises, selectedIds),
                    resolvedMachineChoices,
                  )
                }
              >
                Add{' '}
                {selectedIds.length > 2
                  ? supersetGroupName(selectedIds.length).toLowerCase()
                  : 'superset'}
              </button>
            )}
            <button
              className="add-selected-button"
              type="button"
              onClick={() =>
                onChoose(itemsInSelectionOrder(exercises, selectedIds), resolvedMachineChoices)
              }
            >
              {singleSelect
                ? 'Swap exercise'
                : `Add ${selectedIds.length} ${selectedIds.length === 1 ? 'exercise' : 'exercises'}`}
            </button>
          </div>
        )}
      </PopupDialog>
      {createExerciseOpen && (
        <CreateExerciseDialog
          exercises={exercises}
          categoryLabels={CATEGORY_LABELS}
          initialName={createFromSearch ? titleCase(typed) : typed}
          initialCategory={
            bodyPart !== 'all' ? bodyPart : createFromSearch ? (workoutCategory ?? '') : ''
          }
          viewportHeight={viewport.height}
          viewportTop={viewport.top}
          onCreate={onCreateExercise}
          onCreated={(exercise) => {
            setCreateExerciseOpen(false);
            setPickerError(null);
            setBodyPart('all');
            setCustomOnly(false);
            setEquipment('');
            setSearch(exercise.name);
            setSelectedIds((current) =>
              singleSelect ? [exercise.id] : [...new Set([...current, exercise.id])],
            );
          }}
          onClose={() => setCreateExerciseOpen(false)}
        />
      )}
    </>
  );
}
