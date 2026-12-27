import { useState, type ComponentProps } from 'react';
import { selectInputValue } from './selectInputValue';
import { useWeightUnit } from './trainingPreferencesContext';
import { weightInputKg, weightInputValue, type WeightUnit } from './weightUnits';

/** The parent owns canonical kg; only the focused input owns a temporary display string. */
export function WeightInput({
  weightKg,
  onWeightChange,
  selectOnFocus = false,
  ...props
}: Omit<ComponentProps<'input'>, 'value' | 'onChange'> & {
  weightKg: number | null;
  onWeightChange: (kg: number | null) => void;
  selectOnFocus?: boolean;
}) {
  const unit = useWeightUnit();
  const [draft, setDraft] = useState<{ value: string; unit: WeightUnit; kg: number | null } | null>(
    null,
  );
  // A new value from the parent shows immediately, even while focused: a form that holds an unsaved
  // entry must keep it itself, as Home's check-in does. The temporary string belongs only to the
  // canonical value it produced and must never overwrite a newer value.
  const currentDraft = draft?.unit === unit && draft.kg === weightKg ? draft : null;
  return (
    <input
      {...props}
      type="text"
      inputMode="decimal"
      value={currentDraft ? currentDraft.value : weightInputValue(weightKg, unit)}
      onFocus={(event) => {
        setDraft({ value: event.currentTarget.value, unit, kg: weightKg });
        if (selectOnFocus && weightKg !== null) selectInputValue(event.currentTarget);
        props.onFocus?.(event);
      }}
      onClick={(event) => {
        if (selectOnFocus && weightKg !== null) selectInputValue(event.currentTarget);
        props.onClick?.(event);
      }}
      onChange={(event) => {
        const value = event.target.value.replace(',', '.');
        if (!/^\d*(?:\.\d*)?$/.test(value)) return;
        const kg = weightInputKg(value, unit, weightKg);
        setDraft({ value, unit, kg });
        if (kg !== weightKg) onWeightChange(kg);
      }}
      onBlur={(event) => {
        if (currentDraft) {
          const kg = weightInputKg(currentDraft.value, unit, weightKg);
          if (kg !== weightKg) onWeightChange(kg);
        }
        setDraft(null);
        props.onBlur?.(event);
      }}
    />
  );
}
