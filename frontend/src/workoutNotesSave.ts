/**
 * The live workout's Save notes button, shared by the web and the app.
 *
 * Notes are stored with the live workout as they are typed, so nothing is lost without it. The
 * button confirms the save: it shows while the notes differ from those last saved, and pressing
 * it saves the workout at once and shows a toast.
 */

export const WORKOUT_NOTES_SAVED_MESSAGE = 'Notes saved';

export const WORKOUT_NOTES_SAVE_FAILED_MESSAGE = 'Notes could not be saved. Try again.';

/** True while the notes differ from those last saved, ignoring leading and trailing spaces. */
export function workoutNotesUnsaved(notes: string, savedNotes: string): boolean {
  return notes.trim() !== savedNotes.trim();
}
