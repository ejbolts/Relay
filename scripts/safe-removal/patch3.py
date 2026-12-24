def patch(p, pairs):
    s=open(p).read()
    for a,b in pairs:
        assert s.count(a)==1,(p,s.count(a),a)
        s=s.replace(a,b)
    open(p,'w').write(s)

patch('movementChanges.test.ts',[
("""    expect(undo(before)).toEqual(before);
    // Added again from the picker, as a new row.
    const again = [...after, row('curl', 0, { key: 'new-row' })];
    expect(undo(again)).toEqual(again);
  });
});
""","""    expect(undo(before)).toEqual(before);
  });

  it('takes the place of the same exercise added again, unless something was logged on that', () => {
    const again = [...after, row('curl', 0, { key: 'new-row' })];
    expect(undo(again)).toEqual(before);
    expect(undo(tick(again, 'row-press', 0))).toEqual(tick(before, 'row-press', 0));

    // Logged on since: that one stays where it is and takes over what was logged before.
    const next = undo(tick(again, 'new-row', 0));
    expect(ids(next)).toEqual(['squat', 'press', 'row', 'curl']);
    expect(next.at(-1)!.key).toBe('new-row');
    expect(next.at(-1)!.sets.map((item) => [item.key, item.completed])).toEqual([
      ['curl-0', true],
      ['curl-1', true],
      ['curl-0', true],
      ['curl-1', false],
      ['curl-2', false],
    ]);
  });

  it('keeps the machine each set was logged on when both rows become one', () => {
    const machine = (id: string, done: number, key: string) => {
      const item = row('curl', done, { key, machinePhotoIds: [id], notes: `On ${id}` });
      return { ...item, sets: item.sets.map((one) => ({ ...one, machine_photo_id: id })) };
    };
    const old = [row('squat'), machine('old', 2, 'row-curl')];
    const change = { before: old, after: removeMovement(old, 'row-curl') };
    const [, curl] = undoMovementChange([...change.after, machine('new', 1, 'again')], change);
    expect(curl).toMatchObject({ key: 'again', notes: 'On new', machinePhotoIds: ['new', 'old'] });
    expect(curl.sets.map((item) => item.machine_photo_id)).toEqual([
      'old',
      'old',
      'new',
      'new',
      'new',
    ]);
  });

  it('keeps its logged sets when another exercise was swapped to it since', () => {
    const swapped = after.map((movement) =>
      movement.key === 'row-row' ? { ...movement, exercise: exercise('curl') } : movement,
    );
    const next = undo(swapped);
    expect(ids(next)).toEqual(['squat', 'press', 'curl']);
    expect(next[2].sets.map((item) => item.key)).toEqual([
      'curl-0',
      'curl-1',
      'row-0',
      'row-1',
      'row-2',
    ]);
  });
});
"""),
("""  it('leaves the replacement when the exercise was added again since', () => {
    const after = swap(exercise('leg-press'));
    const again = [...after, row('squat', 0, { key: 'new-row' })];
    expect(undoMovementChange(again, { before, after })).toEqual(again);
  });
""","""  it('takes the place of the same exercise added again, unless something was logged on that', () => {
    const after = swap(exercise('leg-press'));
    const again = [...after, row('squat', 0, { key: 'new-row' })];
    expect(undoMovementChange(again, { before, after })).toEqual(before);
    // Both hold logged sets, so both stay.
    const logged = tick(again, 'new-row', 0);
    expect(undoMovementChange(logged, { before, after })).toEqual(logged);
  });
"""),
])

patch('Toast.tsx',[
("""    const timer = window.setTimeout(settleOnce, Math.max(0, durationMs - state.used));
""","""    // After a pause it stays a moment longer: a press ends before its tap arrives.
    const least = state.used > 0 ? MS_AFTER_PAUSE : 0;
    const timer = window.setTimeout(settleOnce, Math.max(least, durationMs - state.used));
"""),
])

patch('WorkoutLoggerScreen.tsx',[
("""    const drafts = templateMovements(typeSwap.swap.added);
    const next = applyWorkoutTypeSwap(movements, typeSwap.swap, drafts);
    showChangeToast(typeSwap.doneMessage, { before: movements, after: next });
    setMovements(next);
""","""    const drafts = templateMovements(typeSwap.swap.added);
    const before = latestMovements.current;
    const after = applyWorkoutTypeSwap(before, typeSwap.swap, drafts);
    showChangeToast(typeSwap.doneMessage, { before, after });
    setMovements(after);
"""),
("""  const [movements, setMovements] = useState<DraftMovement[]>(() =>
""","""  const [movements, showMovements] = useState<DraftMovement[]>(() =>
"""),
("""  const latestMovements = useRef(movements);
  useEffect(() => {
    latestMovements.current = movements;
  }, [movements]);
""","""  // The exercises as they are now. What is drawn can be a moment older, when another device's
  // edit or a suggestion has just arrived, so a tap works from these.
  const latestMovements = useRef(movements);
  const setMovements = useCallback((change: SetStateAction<DraftMovement[]>) => {
    const next = typeof change === 'function' ? change(latestMovements.current) : change;
    latestMovements.current = next;
    showMovements(next);
  }, []);
"""),
("""    const next = swapMovementExercise(
      movements,
      movementKey,
""","""    const before = latestMovements.current;
    const after = swapMovementExercise(
      before,
      movementKey,
"""),
("""    if (next === movements) return;
    tips.learn('swap');
    showChangeToast(`Swapped to ${replacement.name}`, { before: movements, after: next });
    setMovements(next);
""","""    if (after === before) return;
    tips.learn('swap');
    showChangeToast(`Swapped to ${replacement.name}`, { before, after });
    setMovements(after);
"""),
("""    const next = removeMovement(movements, movement.key);
""","""    const before = latestMovements.current;
    const after = removeMovement(before, movement.key);
"""),
("""      { before: movements, after: next },
      // A whole""","""      { before, after },
      // A whole"""),
("""      'important',
    );
    setMovements(next);
""","""      'important',
    );
    setMovements(after);
"""),
("""import type { PointerEvent as ReactPointerEvent, ReactNode, RefObject } from 'react';
""","""import type {
  PointerEvent as ReactPointerEvent,
  ReactNode,
  RefObject,
  SetStateAction,
} from 'react';
"""),
])
