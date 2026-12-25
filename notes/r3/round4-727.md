# Round 4, case 7: #727 shows an old exercise after a merge

- **Real.** `keepSentCardioMetrics` kept the whole old `movements` array to keep watts, METs and climb. Merging (and renaming) an exercise changes the workout's exercise but not its revision, so the "same revision" check let the old one through. In the app at 390x844: the card "Garage ride cardio" listed "Garage ride before"; the server had "Cycling", revision 1.
- **Change** (`2edf3011`, pushed): `frontend/src/cardioWorkout.ts`
  - `keepSentCardioMetrics` (the function after `withSentCardioMetrics`): takes the server's movements and adds `cardio_metrics` to the entry with the same `movement.id`. A merge keeps those ids; an edit makes new ones and raises the revision.
  - Brother, same file: `withSentCardioMetrics` matched by place alone. When the first answer was lost and another device edited the session before the repeat, the metrics went to whatever stood there. First condition of its `if` is new: `(saved.revision ?? 1) !== (sent.base_revision ?? 0) + 1`.
- **For feature/save-shows-at-once:** only these two functions changed, in `cardioWorkout.ts`; signatures and `App.tsx` are the same. Its head merges without a conflict.
- **Tests** in `cardioWorkout.test.ts`, "watts, METs and climb beside what the server lists": the review's case (its title is kept), another order, removed and new entries, the same exercise twice, an edit elsewhere, a resumed workout. 3 of 17 fail without the change, 17 pass with it.
- **Same `cardioWorkout.ts` lines in** #733 (an older #727), #739, #741, #742 and the branches `calendar-keyboard`, `editing-cardio-shows-cardio`, `loose-ends-together`, `save-shows-at-once`. All merge without a conflict. Merged only into #739.
