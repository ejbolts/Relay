import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { usePanelShown } from './panelShown';
import { whenIdle } from './webPrefetch';
import { Icon } from './Icon';
import { ExerciseEquipmentFilter } from './ExerciseEquipmentFilter';
import { ExerciseCustomFilter } from './ExerciseCustomFilter';
import { ExerciseMuscleHelp } from './ExerciseMuscleHelp';
import { ExerciseAddMenu, type ExerciseAddAction } from './ExerciseAddMenu';
import { isCardioSummary } from './cardioLibrary';
import { exerciseInitials } from './exerciseInitials';
import { formatLastDoneDay } from './exerciseLastDone';
import { PaginationControls } from './PaginationControls';
import { PopupDialog } from './PopupDialog';
import {
  EXERCISE_LIBRARY_SORTS as sorts,
  exerciseLibraryMuscles,
  filterExerciseLibrary,
} from './exerciseLibraryFilter';
import { TrainingBlockDialog } from './lazyScreens';
import type { TrainingBlockDialogStart } from './TrainingBlockDialog';
import { useToast } from './Toast';
import { blockOn } from './trainingBlocks';
import { useTrainingBlocks } from './trainingBlocksContext';
import type { Exercise, ExerciseLibrarySummary } from './types';
import { useWeightUnit } from './trainingPreferencesContext';
import { formatWeightNumber, weightFromKg } from './weightUnits';
import { localDate } from './utils';
import type { ExerciseLibraryState } from './useExerciseLibrary';

const PAGE_SIZES = [5, 10, 20, 50];
const DEFAULT_PAGE_SIZE = 10;
const PAGE_SIZE_KEY = 'relay-exercise-list-page-size';
/** The page size last chosen on this device. */
function savedPageSize(): number {
  try {
    const saved = Number(window.localStorage.getItem(PAGE_SIZE_KEY));
    return PAGE_SIZES.includes(saved) ? saved : DEFAULT_PAGE_SIZE;
  } catch {
    return DEFAULT_PAGE_SIZE;
  }
}
function savePageSize(size: number) {
  try {
    window.localStorage.setItem(PAGE_SIZE_KEY, String(size));
  } catch {
    // The choice still applies until the list is closed.
  }
}
/**
 * Short parts stay whole, so "Mid / Upper Back · Cable" breaks only after its dot. A longer one,
 * such as typed equipment, may break at its spaces, so that it never has to break inside a word.
 */
function groupAndEquipment(...parts: (string | null)[]) {
  return parts
    .filter((part): part is string => Boolean(part))
    .map((part) => (part.length > 16 ? part : part.replaceAll(' ', '\u00a0')))
    .join('\u00a0· ');
}
/** Lifts chart their estimated 1RM; cardio rows chart minutes. */
function Sparkline({ summary }: { summary: ExerciseLibrarySummary | undefined }) {
  const cardio = isCardioSummary(summary);
  const values = cardio
    ? summary.minutes_trend
    : (summary?.trend.map((p) => p.estimated_1rm) ?? []);
  const change = (cardio ? summary.minutes_change : summary?.change_kg) ?? 0;
  if (values.length < 2) return null;
  const minimum = Math.min(...values),
    span = Math.max(...values) - minimum || 1;
  const points = values
    .map(
      (value, i) => `${2 + (i / (values.length - 1)) * 56},${24 - ((value - minimum) / span) * 20}`,
    )
    .join(' ');
  return (
    <svg
      className={`exercise-list-spark ${change > 0 ? 'up' : change < 0 ? 'down' : ''}`}
      viewBox="0 0 60 28"
      aria-hidden="true"
    >
      <polyline
        points={points}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function ExerciseLibraryList({
  exercises,
  exercisesProblem,
  library,
  onOpen,
  onIntent,
  onCreate,
  addActions,
  onMerge,
}: {
  exercises: Exercise[];
  /** Says that the exercises are missing, while they are; cardio is still listed. */
  exercisesProblem?: ReactNode;
  library: ExerciseLibraryState;
  onOpen: (id: string) => void;
  onIntent?: (id: string) => void;
  onCreate?: () => void;
  /** Turns the + button into a menu of these, instead of creating an exercise. */
  addActions?: ExerciseAddAction[];
  onMerge?: () => void;
}) {
  const weightUnit = useWeightUnit();
  const [query, setQuery] = useState('');
  const [muscle, setMuscle] = useState('All');
  const [equipment, setEquipment] = useState('');
  const [customOnly, setCustomOnly] = useState(false);
  const [hiddenOnly, setHiddenOnly] = useState(false);
  const [sort, setSort] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(savedPageSize);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [blockDialog, setBlockDialog] = useState<TrainingBlockDialogStart | null>(null);
  const toast = useToast();
  const blocks = useTrainingBlocks();
  const currentBlock = blockOn(blocks.config.blocks, localDate());
  const blockScope = blocks.block
    ? blocks.block.id === currentBlock?.id
      ? 'current'
      : blocks.block.id
    : 'all';
  // Summaries cover the chosen block only, so an exercise without one may be trained outside it.
  const untrainedLabel = blocks.block ? 'Not\u00a0in\u00a0this\u00a0block' : 'Not trained';
  const { summaries, loading, error, retry } = library;
  const input = useRef<HTMLInputElement>(null);
  const optionsButton = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const byId = useMemo(
    () => new Map(summaries?.map((item) => [item.exercise_id, item])),
    [summaries],
  );
  // The list stays mounted, hidden, while an exercise is open, and its parent renders again then.
  // Filtering and the rows are kept until their inputs change, so opening an exercise does not
  // rebuild them; the rows' buttons call the latest callbacks through `actions`.
  const muscles = useMemo(() => exerciseLibraryMuscles(exercises), [exercises]);
  const hiddenCount = useMemo(
    () => exercises.filter((exercise) => exercise.hidden).length,
    [exercises],
  );
  const showHidden = hiddenOnly && hiddenCount > 0;
  const list = useMemo(
    () =>
      filterExerciseLibrary(exercises, byId, {
        query,
        muscle,
        equipment,
        customOnly,
        hiddenOnly,
        sort,
      }),
    [exercises, byId, query, muscle, equipment, customOnly, hiddenOnly, sort],
  );
  const totalPages = Math.max(1, Math.ceil(list.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pageItems = useMemo(
    () => list.slice((currentPage - 1) * pageSize, currentPage * pageSize),
    [list, currentPage, pageSize],
  );
  const actions = useRef({ onOpen, onIntent });
  useLayoutEffect(() => {
    actions.current = { onOpen, onIntent };
  }, [onOpen, onIntent]);
  const shown = usePanelShown();
  // Only speculate on the first two trained rows. Searching and paging use explicit intent.
  const first = pageItems[0]?.id;
  const second = pageItems[1]?.id;
  useEffect(() => {
    if (!shown || !onIntent || loading || query || currentPage !== 1) return;
    return whenIdle(() => {
      if (first && byId.has(first)) onIntent(first);
      if (second && byId.has(second)) onIntent(second);
    });
  }, [shown, onIntent, loading, query, currentPage, first, second, byId]);
  const rows = useMemo(
    () =>
      pageItems.map((exercise) => {
        const summary = byId.get(exercise.id),
          cardio = exercise.kind === 'cardio',
          minutes = isCardioSummary(summary) ? summary : null,
          change = minutes ? minutes.minutes_change : summary?.change_kg;
        return (
          <li key={exercise.id}>
            <span className={`exercise-list-icon${cardio ? ' cardio' : ''}`} aria-hidden="true">
              {exerciseInitials(exercise.name)}
            </span>
            <div className="exercise-list-name">
              <button
                type="button"
                className="exercise-list-open"
                data-exercise-id={exercise.id}
                onMouseEnter={() => actions.current.onIntent?.(exercise.id)}
                onPointerDown={() => actions.current.onIntent?.(exercise.id)}
                onFocus={() => actions.current.onIntent?.(exercise.id)}
                onClick={() => actions.current.onOpen(exercise.id)}
              >
                <strong>{exercise.name}</strong>
              </button>
              {!cardio && <ExerciseMuscleHelp exercise={exercise} />}
            </div>
            <Sparkline summary={summary} />
            <small className="exercise-list-meta">
              {groupAndEquipment(
                cardio ? 'Cardio' : exercise.muscle_group,
                exercise.equipment,
                summary || loading || error ? null : untrainedLabel,
              )}
              {summary && <span>{formatLastDoneDay(summary.last_date, localDate())}</span>}
            </small>
            {summary?.latest_estimated_1rm != null && (
              <small className="exercise-list-metric">
                <abbr title="Estimated one-rep max">e1RM</abbr>
              </small>
            )}
            <span className="exercise-list-value">
              <b title={summary?.normalised ? 'In your reference machine’s weights' : undefined}>
                {minutes ? (
                  <>
                    {minutes.last_minutes} <small>min</small>
                  </>
                ) : summary?.latest_estimated_1rm == null ? (
                  '—'
                ) : (
                  <>
                    {summary.normalised && <span aria-hidden="true">≈ </span>}
                    {formatWeightNumber(summary.latest_estimated_1rm, weightUnit, 1)}{' '}
                    <small>{weightUnit}</small>
                  </>
                )}
              </b>
              {change != null && (
                <small className={change > 0 ? 'up' : change < 0 ? 'down' : ''}>
                  {change > 0 ? '+' : change < 0 ? '−' : ''}
                  {minutes
                    ? `${Math.abs(change)} min`
                    : `${Number(weightFromKg(Math.abs(change), weightUnit).toFixed(1))} ${weightUnit}`}
                </small>
              )}
            </span>
          </li>
        );
      }),
    [pageItems, byId, loading, error, untrainedLabel, weightUnit],
  );
  return (
    <section className="exercise-list-library" aria-label="Exercise library">
      <div className="exercise-list-toolbar">
        <label className="exercise-list-search">
          <Icon name="search" />
          <input
            ref={input}
            type="search"
            aria-label="Search exercises"
            placeholder="Search exercises"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setPage(1);
            }}
          />
          {query && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => {
                setQuery('');
                setPage(1);
                input.current?.focus();
              }}
            >
              <Icon name="close" />
            </button>
          )}
        </label>
        <button
          ref={optionsButton}
          type="button"
          className="exercise-list-options"
          // A chosen block is announced by its chip below, so the dot adds no words for it.
          aria-label={
            equipment ? 'Exercise list options, equipment filtered' : 'Exercise list options'
          }
          aria-haspopup="dialog"
          aria-expanded={optionsOpen}
          data-active={equipment || blocks.block ? '' : undefined}
          onClick={() => setOptionsOpen(true)}
        >
          <Icon name="filter" />
        </button>
        {addActions ? (
          <ExerciseAddMenu actions={addActions} />
        ) : (
          onCreate && (
            <button
              type="button"
              className="exercise-library-add"
              aria-label="Add exercise"
              title="Add exercise"
              aria-haspopup="dialog"
              onClick={onCreate}
            >
              <Icon name="plus" />
            </button>
          )
        )}
      </div>
      <div className="exercise-library-filter-row">
        <ExerciseCustomFilter
          active={customOnly}
          onChange={(value) => {
            setCustomOnly(value);
            setPage(1);
          }}
        />
        {hiddenCount > 0 && (
          <button
            type="button"
            className="exercise-custom-filter"
            aria-label={`Hidden exercises, ${hiddenCount}`}
            aria-pressed={showHidden}
            onClick={() => {
              setHiddenOnly(!showHidden);
              setPage(1);
            }}
          >
            Hidden
          </button>
        )}
        <div className="exercise-muscle-filters" role="group" aria-label="Muscle group">
          {blocks.block && (
            <button
              type="button"
              aria-label={`Showing ${blocks.block.name} only. Show all time.`}
              aria-pressed="true"
              disabled={blocks.loading}
              onClick={(event) => {
                // The chip goes away, so its place in the row passes to the next one.
                (event.currentTarget.nextElementSibling as HTMLElement | null)?.focus({
                  preventScroll: true,
                });
                blocks.select('all');
              }}
            >
              {blockScope === 'current' ? 'This block' : 'Past block'}
            </button>
          )}
          {['All', ...muscles].map((name) => (
            <button
              type="button"
              key={name}
              aria-pressed={muscle === name}
              onClick={() => {
                setMuscle((current) => (current === name ? 'All' : name));
                setPage(1);
              }}
            >
              {name}
            </button>
          ))}
        </div>
      </div>
      {optionsOpen && (
        <PopupDialog title="Exercise list" onClose={() => setOptionsOpen(false)}>
          {blocks.config.blocks.length > 0 && (
            <label className="exercise-page-size">
              Training block
              <select
                aria-label="Training block"
                value={blockScope}
                disabled={blocks.loading}
                onChange={(event) => blocks.select(event.target.value)}
              >
                <option value="all">All time</option>
                {[...blocks.config.blocks].reverse().map((item) => (
                  <option key={item.id} value={item.id === currentBlock?.id ? 'current' : item.id}>
                    {item.id === currentBlock?.id ? `${item.name} (current)` : item.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="exercise-page-size">
            Equipment
            <ExerciseEquipmentFilter
              exercises={exercises}
              value={equipment}
              onChange={(value) => {
                setEquipment(value);
                setPage(1);
              }}
              allLabel="All equipment"
            />
          </label>
          <label className="exercise-page-size">
            Sort by
            <select
              aria-label="Sort exercises"
              value={sort}
              onChange={(event) => {
                setSort(Number(event.target.value));
                setPage(1);
              }}
            >
              {sorts.map((name, index) => (
                <option key={name} value={index}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label className="exercise-page-size">
            Per page
            <select
              aria-label="Exercises per page"
              value={pageSize}
              onChange={(event) => {
                setPageSize(Number(event.target.value));
                savePageSize(Number(event.target.value));
                setPage(1);
              }}
            >
              {PAGE_SIZES.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </label>
          {blocks.error && (
            <p className="exercise-list-options-error" role="alert">
              {blocks.error}{' '}
              <button type="button" className="pulse-button link small" onClick={blocks.retry}>
                Retry
              </button>
            </p>
          )}
          <div className="exercise-list-options-actions">
            <button
              type="button"
              className="pulse-button secondary"
              disabled={blocks.loading || !!blocks.error}
              onClick={() => {
                setOptionsOpen(false);
                setBlockDialog(blocks.config.blocks.length ? 'blocks' : 'new');
              }}
            >
              {blocks.config.blocks.length ? 'Training blocks' : 'Start a block'}
            </button>
            {onMerge && (
              <button
                type="button"
                className="pulse-button secondary"
                onClick={() => {
                  setOptionsOpen(false);
                  onMerge();
                }}
              >
                Merge exercises
              </button>
            )}
          </div>
        </PopupDialog>
      )}
      {blockDialog && (
        <TrainingBlockDialog
          start={blockDialog}
          onClose={() => {
            setBlockDialog(null);
            requestAnimationFrame(() => optionsButton.current?.focus());
          }}
          onNotice={toast.show}
        />
      )}
      {exercisesProblem}
      {loading && summaries === null && !exercisesProblem && (
        <p className="exercise-list-status" role="status">
          Loading trends…
        </p>
      )}
      {error && !exercisesProblem && (
        <div className="exercise-progress-error" role="alert">
          Could not load exercise trends.{' '}
          <button type="button" className="pulse-button link small" onClick={retry}>
            Retry
          </button>
        </div>
      )}
      {!list.length && !exercisesProblem && (
        <p className="exercise-list-status" role="status">
          {exercises.length ? 'No exercises match your search and filters.' : 'No exercises yet.'}
        </p>
      )}
      <ul className="exercise-list-rows" ref={listRef}>
        {rows}
      </ul>
      <PaginationControls
        currentPage={currentPage}
        totalPages={totalPages}
        label="exercises"
        onPageChange={setPage}
        scrollTarget={listRef}
      />
    </section>
  );
}
