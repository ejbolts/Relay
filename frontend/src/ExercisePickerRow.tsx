import { memo } from 'react';
import { ExerciseIcon } from './ExerciseIcon';
import { formatLastDone } from './exerciseLastDone';
import { lastUsedMachineId, toggledMachineChoice } from './exerciseMachineChoices';
import { ExerciseMachineStrip } from './ExerciseMachineStrip';
import { ExerciseMuscleHelp } from './ExerciseMuscleHelp';
import { FuzzyHighlightedText } from './FuzzyHighlightedText';
import { Icon } from './Icon';
import type { Exercise, MachinePhotoUsage } from './types';

/**
 * One exercise in the picker. The list is long, so a row is drawn again only when something it
 * shows has changed: everything it needs is a prop, and the picker keeps the handlers the same.
 */
export const ExercisePickerRow = memo(function ExercisePickerRow({
  exercise,
  query,
  today,
  lastDone,
  selected,
  machines,
  machinesOpen: machinesRequested,
  chosenMachineId,
  savingFavorite,
  onToggle,
  onToggleFavorite,
  onShowMachines,
  onChooseMachine,
  onAddMachine,
}: {
  exercise: Exercise;
  /** The search whose letters are marked in the name. */
  query: string;
  today: string;
  /** The exercise's latest workout date. */
  lastDone?: string;
  selected: boolean;
  machines: MachinePhotoUsage[];
  machinesOpen: boolean;
  /** The machine picked for a selected exercise, or null for the baseline exercise. */
  chosenMachineId: string | null;
  savingFavorite: boolean;
  onToggle: (exerciseId: string, wasSelected: boolean, hasMachines: boolean) => void;
  onToggleFavorite: (exercise: Exercise) => Promise<void>;
  onShowMachines: (exerciseId: string | null) => void;
  onChooseMachine: (exerciseId: string, machineId: string | null, selected: boolean) => void;
  onAddMachine: (
    exercise: Exercise,
    file: File,
    caption: string,
    selected: boolean,
  ) => Promise<void>;
}) {
  const hasMachines = machines.length > 0;
  const machinesOpen = hasMachines && machinesRequested;
  const chosenMachine = machines.find((machine) => machine.id === chosenMachineId);
  const machinePanelId = `exercise-machines-${exercise.id}`;
  return (
    <div
      className={`exercise-option ${selected ? 'selected' : ''} ${hasMachines ? 'has-machines' : ''} ${machinesOpen ? 'machines-open' : ''}`}
      data-exercise-id={exercise.id}
    >
      <button
        type="button"
        className="exercise-option-select"
        aria-pressed={selected}
        onClick={() => onToggle(exercise.id, selected, hasMachines)}
      >
        <span className="exercise-option-icon">
          <ExerciseIcon exercise={exercise} />
          {selected && (
            <b className="exercise-option-selected" aria-hidden="true">
              ✓
            </b>
          )}
        </span>
        <span className="exercise-option-copy">
          <strong>
            <FuzzyHighlightedText value={exercise.name} query={query} />
          </strong>
          {exercise.is_custom && <small className="custom-exercise-label">Custom</small>}
          <small className="exercise-option-tags">
            <em>{exercise.muscle_group}</em>
            {exercise.equipment && <em>{exercise.equipment}</em>}
            {lastDone && (
              <em className="exercise-option-last-done">
                <Icon name="calendar" />
                <span className="sr-only">Last done </span>
                {formatLastDone(lastDone, today)}
              </em>
            )}
          </small>
          {selected && hasMachines && (
            <small className="exercise-option-machine">
              {chosenMachine?.caption ?? 'Baseline exercise'}
            </small>
          )}
        </span>
      </button>
      <ExerciseMuscleHelp exercise={exercise} />
      {hasMachines && (
        <button
          type="button"
          className="exercise-machine-toggle"
          aria-label={`${machinesOpen ? 'Hide' : 'Show'} machines for ${exercise.name}`}
          aria-expanded={machinesOpen}
          aria-controls={machinePanelId}
          onClick={() => onShowMachines(machinesOpen ? null : exercise.id)}
        >
          <Icon name="chevron-down" />
        </button>
      )}
      <button
        type="button"
        className={`exercise-favorite-button ${exercise.is_favorite ? 'active' : ''}`}
        aria-label={`${exercise.is_favorite ? 'Remove' : 'Add'} ${exercise.name} ${exercise.is_favorite ? 'from' : 'to'} favorites`}
        aria-pressed={exercise.is_favorite}
        disabled={savingFavorite}
        onClick={() => void onToggleFavorite(exercise)}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M6 3h12v18l-6-4-6 4V3Z" />
        </svg>
      </button>
      {hasMachines && (
        <div className="exercise-machine-accordion" id={machinePanelId} inert={!machinesOpen}>
          <div className="exercise-machine-clip">
            <ExerciseMachineStrip
              exercise={exercise}
              machines={machines}
              chosenId={chosenMachineId}
              lastUsedId={lastUsedMachineId(machines)}
              // Tapping the chosen machine again returns to the baseline exercise.
              onToggle={(machineId) =>
                onChooseMachine(
                  exercise.id,
                  toggledMachineChoice(chosenMachineId, machineId),
                  selected,
                )
              }
              onAddMachine={(file, caption) => onAddMachine(exercise, file, caption, selected)}
            />
          </div>
        </div>
      )}
    </div>
  );
});
