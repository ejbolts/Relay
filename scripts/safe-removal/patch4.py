def patch(p, pairs):
    s=open(p).read()
    for a,b in pairs:
        assert s.count(a)==1,(p,s.count(a),a)
        s=s.replace(a,b)
    open(p,'w').write(s)
patch('movementChanges.ts',[
("""/** The workout's exercises on either side of one change, kept for its Undo. */
""","""/** Longer names are cut here in a toast, so the word after them still fits on a small phone. */
const TOAST_NAME_LENGTH = 36;

/** What the toast says once an exercise is removed. */
export function movementRemovedMessage(name: string): string {
  const characters = Array.from(name);
  if (characters.length <= TOAST_NAME_LENGTH) return `${name} removed`;
  return `${characters.slice(0, TOAST_NAME_LENGTH).join('').trimEnd()}… removed`;
}

/** The workout's exercises on either side of one change, kept for its Undo. */
"""),
])
patch('movementChanges.test.ts',[
("import { removeMovement, undoMovementChange } from './movementChanges';","import { movementRemovedMessage, removeMovement, undoMovementChange } from './movementChanges';"),
("""describe('undoing a removed exercise', () => {
""","""describe('the toast after removing an exercise', () => {
  it('keeps its last word when the name is very long', () => {
    expect(movementRemovedMessage('Back Squat')).toBe('Back Squat removed');
    expect(
      movementRemovedMessage('Single-Arm Half-Kneeling Landmine Press with Rotation and Pause'),
    ).toBe('Single-Arm Half-Kneeling Landmine Pr… removed');
  });
});

describe('undoing a removed exercise', () => {
"""),
])
patch('WorkoutLoggerScreen.tsx',[
("      `${movement.exercise.name} removed`,\n","      movementRemovedMessage(movement.exercise.name),\n"),
("""                onClick={() => {
                  onRemove();
                  closeMovementMenu();
""","""                onClick={() => {
                  // The question that may follow gives focus back to the menu's button.
                  movementMenuRef.current
                    ?.querySelector('summary')
                    ?.focus({ preventScroll: true });
                  onRemove();
                  closeMovementMenu();
"""),
])
patch('appDialogs.css',[
(""".set-entry-confirmation-dialog > .set-entry-warning-preference {
""","""/* With large text, the close button moves above the title instead of squeezing it. */
@media (min-height: 40rem) {
  .remove-exercise-dialog > .popup-dialog-header {
    flex-wrap: wrap-reverse;
    justify-content: flex-end;
  }

  .remove-exercise-dialog .popup-dialog-heading {
    flex-basis: 8rem;
  }
}

.set-entry-confirmation-dialog > .set-entry-warning-preference {
"""),
])
