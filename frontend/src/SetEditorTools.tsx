import { useState, type ReactNode } from 'react';
import { Icon } from './Icon';
import { weightStep, type WeightStepsPlace } from './weightSteps';
import { formatWeight, type WeightUnit } from './weightUnits';
import './setEditorTools.css';

/**
 * The line of actions in an open set: weight steps, its rest and Delete. It mounts when the set
 * opens and goes when the set folds, so what it decides on mounting holds until then.
 */
export function SetEditorTools({
  setName,
  weightKg,
  unit,
  stepsPlace: openingPlace,
  onWeightChange,
  rest,
  onDelete,
}: {
  /** What the set is called, such as "set 2" or "warm-up". */
  setName: string;
  weightKg: number | null;
  unit: WeightUnit;
  /** Read once, as the set opens. */
  stepsPlace: WeightStepsPlace;
  onWeightChange: (weightKg: number) => void;
  /** The rest menu; left out for cardio. */
  rest: ReactNode;
  onDelete: () => void;
}) {
  const [stepsPlace] = useState(openingPlace);
  const [openedWithKg] = useState(weightKg);

  const stepButton = (direction: 1 | -1) => {
    const step = weightStep(weightKg, direction, unit, openedWithKg);
    return (
      <button
        type="button"
        className="set-weight-step"
        // Says where it leads, so a press is heard as well as seen.
        aria-label={[
          `${direction > 0 ? 'Add' : 'Take off'} ${step.amount} ${unit}`,
          step.weightKg !== null && `to ${formatWeight(step.weightKg, unit)}`,
          setName,
        ]
          .filter(Boolean)
          .join(', ')}
        disabled={step.weightKg === null}
        // Keeps the weight field focused, so the phone's keyboard doesn't close and open again.
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => {
          if (step.weightKg !== null) onWeightChange(step.weightKg);
        }}
      >
        {direction > 0 ? '+' : '−'} {step.amount}
      </button>
    );
  };
  const steps = stepsPlace !== 'none' && (
    <div className="set-weight-steps">
      {stepButton(-1)}
      {stepButton(1)}
    </div>
  );

  return (
    <>
      {stepsPlace === 'own-line' && steps}
      <div className="set-editor-tools">
        {stepsPlace === 'instead-of-rest'
          ? steps
          : rest && (
              <label className="set-editor-rest">
                Rest after
                {rest}
              </label>
            )}
        <button
          type="button"
          className="set-editor-delete"
          aria-label={`Delete ${setName}`}
          onClick={onDelete}
        >
          <Icon name="trash" />
          Delete
        </button>
      </div>
    </>
  );
}
