import type { CsvImportResult, ImportUndoResult } from './types';

function plural(value: number, word: string) {
  return `${value} ${value === 1 ? word : `${word}s`}`;
}

/** The confirmation after an import saves. */
export function importSavedMessage(result: CsvImportResult): string {
  const bodyweightCount = result.body_measurements_created + result.body_measurements_updated;
  if (
    !result.sets_imported &&
    !result.workouts_created &&
    !result.workouts_skipped &&
    bodyweightCount
  )
    return `Imported ${plural(bodyweightCount, 'body-weight check-in')}.`;
  return `Imported ${plural(result.sets_imported, 'set')} across ${plural(result.workouts_created, 'workout')}${
    result.exercises_created ? ` and added ${plural(result.exercises_created, 'exercise')}` : ''
  }${bodyweightCount ? `; added ${plural(bodyweightCount, 'body-weight check-in')}` : ''}${
    result.workouts_skipped
      ? `; skipped ${plural(result.workouts_skipped, 'identical session')}`
      : ''
  }.`;
}

/** The confirmation after an import is undone. */
export function importUndoneMessage(result: ImportUndoResult): string {
  return `Import undone: removed ${plural(result.workouts_removed, 'session')} and ${plural(result.body_measurements_removed, 'check-in')}.${
    result.body_measurements_preserved
      ? ` Kept ${plural(result.body_measurements_preserved, 'edited check-in')}.`
      : ''
  }`;
}
