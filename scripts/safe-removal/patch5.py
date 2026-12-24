def patch(p, pairs):
    s=open(p).read()
    for a,b in pairs:
        assert s.count(a)==1,(p,s.count(a),a)
        s=s.replace(a,b)
    open(p,'w').write(s)
patch('AppExerciseSwap.test.tsx',[
("""import { api } from './api';
""","""import { REMOTE_WORKOUT_APPLIED } from './activeWorkoutEvents';
import { api } from './api';
"""),
("import { readActiveWorkoutDraft, writeActiveWorkoutDraft } from './workoutDraft';\n","""import {
  readActiveWorkoutDraft,
  writeActiveWorkoutDraft,
  type ActiveWorkoutDraft,
} from './workoutDraft';
"""),
("""beforeEach(() => {
  vi.clearAllMocks();
""","""beforeEach(() => {
  // A toast and its Undo close by themselves: here only when a test says so, however slow the run.
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  vi.clearAllMocks();
"""),
("""  container.remove();
  vi.restoreAllMocks();
""","""  container.remove();
  vi.useRealTimers();
  vi.restoreAllMocks();
"""),
("""const ticks = () =>
""","""/**
 * Another phone logs a set on the exercise `key`, and the tap on `target` was already under way:
 * it lands after the edit is stored and before the screen shows it.
 */
async function tapAsAnotherPhoneLogs(key: string, target: HTMLElement) {
  const draft = readActiveWorkoutDraft()!;
  const remote: ActiveWorkoutDraft = {
    ...draft,
    movements: draft.movements.map((item) =>
      item.key === key
        ? {
            ...item,
            sets: item.sets.map((set, index) =>
              index === 0 ? { ...set, weight_kg: 77, completed: true } : set,
            ),
          }
        : item,
    ),
  };
  await act(async () => {
    writeActiveWorkoutDraft(remote);
    window.dispatchEvent(new CustomEvent(REMOTE_WORKOUT_APPLIED, { detail: remote }));
    target.click();
  });
}

const ticks = () =>
"""),
("""  it('removes an exercise with nothing ticked at once, and saves the one left of a pair', async () => {
""","""  it('gives focus back to the exercise’s menu button when it stays', async () => {
    await act(async () => root.render(<App />));
    const menu = container.querySelector<HTMLElement>('.movement-overflow summary')!;
    const openMenu = async () => {
      menu.focus();
      await click(menu);
      removeButton(0).focus();
      await click(removeButton(0));
      expect(document.activeElement?.textContent).toBe('Keep');
    };
    await openMenu();
    await click(button('Keep', question()));
    expect(document.activeElement).toBe(menu);
    await openMenu();
    // Escape, and phone Back.
    await act(async () => question()!.dispatchEvent(new Event('cancel', { cancelable: true })));
    expect(question()).toBeUndefined();
    expect(document.activeElement).toBe(menu);
  });

  it('keeps a set another phone logged at the moment of the tap', async () => {
    addSecondExercise();
    await act(async () => root.render(<App />));
    await click(removeButton(0));
    await tapAsAnotherPhoneLogs('legs', button('Remove', question()));
    expect(cardTitles()).toEqual([legPress.name]);
    expect(ticks()).toEqual([[true, false]]);
    expect(readActiveWorkoutDraft()!.movements[0].sets[0].weight_kg).toBe(77);
    await click(toastButton('Undo')!);
    expect(ticks()).toEqual([
      [true, false, false],
      [true, false],
    ]);
  });

  it('brings back a set logged elsewhere on the removed exercise itself', async () => {
    addSecondExercise();
    await act(async () => root.render(<App />));
    // Nothing was ticked on it here yet, so it goes without a question.
    await tapAsAnotherPhoneLogs('legs', removeButton(1));
    expect(cardTitles()).toEqual([chestPress.name]);
    await click(toastButton('Undo')!);
    expect(ticks()[1]).toEqual([true, false]);
    expect(readActiveWorkoutDraft()!.movements[1].sets[0].weight_kg).toBe(77);
  });

  it('removes an exercise with nothing ticked at once, and saves the one left of a pair', async () => {
"""),
("""  it('uses the active split’s day for the type, and keeps the exercises when told to', async () => {
""","""  it('keeps a set another phone logged at the moment of the switch', async () => {
    await act(async () => root.render(<App />));
    await choose('lower');
    // Logged now, so the pec deck stays although the question said it would go.
    await tapAsAnotherPhoneLogs('deck', button('Switch exercises'));
    expect(cardTitles()).toEqual([chestPress.name, pecDeck.name, legPress.name]);
    expect(readActiveWorkoutDraft()!.movements[1].sets[0]).toMatchObject({
      weight_kg: 77,
      completed: true,
    });
  });

  it('uses the active split’s day for the type, and keeps the exercises when told to', async () => {
"""),
])
patch('Toast.test.tsx',[
("""  it('pauses while busy and disables its buttons', async () => {
""","""  it('waits for the tap when a press on Undo ends in its last moments', async () => {
    const onDismiss = vi.fn();
    const run = vi.fn();
    await render(<Toast {...base({ onDismiss, action: { label: 'Undo', run } })} />);
    await advance(TOAST_MS.standard - 50);
    await act(async () => pointer(button('Undo'), 'pointerdown', 'touch'));
    await advance(120);
    await act(async () => pointer(button('Undo'), 'pointerup', 'touch'));
    // The finger is up; the tap itself follows, late on a busy phone.
    await advance(400);
    expect(onDismiss).not.toHaveBeenCalled();
    await act(async () => button('Undo').click());
    expect(run).toHaveBeenCalledOnce();
    // Without a tap it still closes soon.
    await advance(600);
    expect(onDismiss).toHaveBeenCalledOnce();
  });

  it('pauses while busy and disables its buttons', async () => {
"""),
])
