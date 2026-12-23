import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { api } from './api';
import { Icon } from './Icon';
import {
  filterMachines,
  machineDate,
  machineExerciseLabel,
  machineExercises,
  machineLastUsedLabel,
  noMachinesMessage,
  timeSince,
  type MachineExercise,
} from './machineHistory';
import { motionReduced } from './motion';
import { PopupDialog } from './PopupDialog';
import type { MachinePhoto, MachinePhotoUsage } from './types';
import './machineWeights.css';
import './machineExerciseChips.css';

/** The machine History is filtered by, with its exercise for display. */
export type MachineFilter = { photo: MachinePhoto; exerciseName: string };

const SEARCH_THRESHOLD = 6;

/** The saved machines' exercises in one row that scrolls sideways, to narrow the list to one. */
function MachineExerciseChips({
  exercises,
  total,
  chosen,
  onChoose,
}: {
  exercises: MachineExercise[];
  total: number;
  /** Null while every machine is listed. */
  chosen: string | null;
  onChoose: (exerciseId: string | null) => void;
}) {
  const chip = (id: string | null, name: string, count: number) => (
    <button
      key={id ?? 'all'}
      type="button"
      aria-pressed={chosen === id}
      aria-label={machineExerciseLabel(name, count)}
      onClick={(event) => {
        // A chip cut off at the edge comes fully into view.
        event.currentTarget.scrollIntoView?.({
          inline: 'nearest',
          block: 'nearest',
          behavior: motionReduced() ? 'auto' : 'smooth',
        });
        onChoose(chosen === id ? null : id);
      }}
    >
      <span>{name}</span>
      <b className="num">{count}</b>
    </button>
  );
  return (
    <div
      className="progress-machine-chips machine-exercise-chips"
      role="group"
      aria-label="Exercise"
    >
      {chip(null, 'All', total)}
      {exercises.map(({ id, name, count }) => chip(id, name, count))}
    </div>
  );
}

/** Choose one saved machine photo to list only the workouts that pinned it. */
export function MachineFilterPicker({
  today,
  onSelect,
  onClose,
}: {
  today: string;
  onSelect: (filter: MachineFilter) => void;
  onClose: () => void;
}) {
  const [machines, setMachines] = useState<MachinePhotoUsage[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [exerciseId, setExerciseId] = useState<string | null>(null);
  const results = useRef<HTMLDivElement>(null);
  /** How tall the whole list was, kept while an exercise is chosen so the chips don’t move. */
  const [fullHeight, setFullHeight] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    api
      .listAllMachinePhotos()
      .then((items) => {
        if (active) setMachines(items);
      })
      .catch((loadError: unknown) => {
        if (active)
          setError(
            loadError instanceof Error ? loadError.message : 'Could not load your machines.',
          );
      });
    return () => {
      active = false;
    };
  }, []);

  const exercises = machines ? machineExercises(machines) : [];
  const chosen = exercises.find((exercise) => exercise.id === exerciseId);
  const visible = machines ? filterMachines(machines, query, exerciseId) : [];

  const chooseExercise = (id: string | null) => {
    if (results.current) {
      if (exerciseId === null && !query.trim()) setFullHeight(results.current.offsetHeight);
      results.current.scrollTop = 0;
    }
    setExerciseId(id);
  };

  return (
    <PopupDialog
      title="Filter by machine"
      kicker="History"
      className="machine-filter-dialog"
      onClose={onClose}
    >
      <p className="machine-filter-intro">
        Show only workouts where you pinned this machine’s photo, newest first.
      </p>
      {machines && machines.length > SEARCH_THRESHOLD && (
        <label className="machine-filter-search">
          <Icon name="search" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search machines or exercises"
            aria-label="Search machines"
          />
        </label>
      )}
      {machines && exercises.length > 1 && (
        <MachineExerciseChips
          exercises={exercises}
          total={machines.length}
          chosen={exerciseId}
          onChoose={chooseExercise}
        />
      )}
      {error && (
        <p className="machine-filter-message" role="alert">
          {error}
        </p>
      )}
      {!machines && !error && (
        <p className="machine-filter-message" role="status">
          Loading machines…
        </p>
      )}
      {machines && machines.length === 0 && (
        <p className="machine-filter-message">
          No saved machine photos yet. While logging an exercise, open Equipment photo and use Take
          photo or Choose photo to save one.
        </p>
      )}
      {machines && machines.length > 0 && (
        <div
          ref={results}
          className="machine-filter-found"
          style={
            chosen && fullHeight !== null
              ? ({ '--machine-list-height': `${fullHeight}px` } as CSSProperties)
              : undefined
          }
        >
          {visible.length === 0 ? (
            <p className="machine-filter-message">{noMachinesMessage(query, chosen?.name)}</p>
          ) : (
            <ul className="machine-filter-list" aria-label="Saved machines">
              {visible.map((machine) => (
                <li key={machine.id}>
                  <button
                    type="button"
                    onClick={() =>
                      onSelect({ photo: machine, exerciseName: machine.exercise_name })
                    }
                  >
                    <img src={machine.thumbnail_url} alt="" loading="lazy" />
                    <span>
                      <strong>{machine.caption}</strong>
                      <small>{machine.exercise_name}</small>
                      <small className={machine.last_used_date ? '' : 'unused'}>
                        {machineLastUsedLabel(machine.last_used_date, today)}
                      </small>
                    </span>
                    {machine.workout_count > 0 && (
                      <b className="num" aria-label={`${machine.workout_count} workouts`}>
                        {machine.workout_count}×
                      </b>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </PopupDialog>
  );
}

/** Summary of the active machine filter: when it was last used and how often. */
export function MachineFilterBanner({
  filter,
  workoutDates,
  loading,
  error,
  today,
  onChange,
  onClear,
}: {
  filter: MachineFilter;
  /** Newest first; null until the machine's workouts have loaded. */
  workoutDates: string[] | null;
  loading: boolean;
  error: string | null;
  today: string;
  onChange: () => void;
  onClear: () => void;
}) {
  const lastUsed = workoutDates?.[0] ?? null;
  const count = workoutDates?.length ?? 0;
  return (
    <section className="machine-filter-banner pulse-card" aria-label="Machine filter">
      <img src={filter.photo.thumbnail_url} alt={filter.photo.caption} />
      <div className="machine-filter-copy">
        <p className="machine-filter-eyebrow">
          <Icon name="filter" /> Filtered by machine
        </p>
        <h2>{filter.photo.caption}</h2>
        <p>{filter.exerciseName}</p>
        <p className="machine-filter-last" role="status">
          {error
            ? error
            : workoutDates === null || (loading && !lastUsed)
              ? 'Finding your sessions…'
              : lastUsed
                ? `Last used ${machineDate(lastUsed)} · ${timeSince(lastUsed, today)} · ${count} ${count === 1 ? 'workout' : 'workouts'}`
                : 'No saved workouts use this machine yet.'}
        </p>
      </div>
      <div className="machine-filter-actions">
        <button type="button" onClick={onChange}>
          Change
        </button>
        <button type="button" className="machine-filter-clear" onClick={onClear}>
          <Icon name="close" />
          Close
        </button>
      </div>
    </section>
  );
}
