import type { WorkoutImportOptions } from './types';

/** The form fields sent with the file, leaving out mappings back to the automatic match. */
export function importFormFields(options: WorkoutImportOptions): Record<string, string> {
  return Object.fromEntries(
    Object.entries(options).map(([key, value]) => [
      key,
      key === 'exercise_mappings'
        ? JSON.stringify(
            Object.fromEntries(
              Object.entries(value as Record<string, string>).filter(([, id]) => id),
            ),
          )
        : (value as string),
    ]),
  );
}
