# Review of E2 "After a save, never the old numbers" (feature/save-shows-at-once, 5f6d3db3)
In progress, started 09:42 UTC. Own list from the diff, before reading the builder's report:
1. After 20 s the copy from before the save is shown after all (weigh-in, machine settings, exercise): old numbers back?
2. Every confirmed save (also a routine's "use") ages every copy not read since: 20 s instead of 4 s on all other screens.
3. writeOffline's new "newer kept" rule also covers required writes (finished queue): can a write be dropped silently?
4. Deletion noted while Undo shows: app killed then, opened offline: a workout never deleted is missing.
5. Merge: window between setWorkouts and the new refresh, older refresh puts the old name back.
6. An edited workout is now "uncounted": Home's recents, order, double counts; edit from elsewhere after it.
7. Cardio: load() numbering, two quick saves, delete while a read is out.
## Findings so far
- F1 (should-fix, reproduced twice): **a cardio edit still turns back into the old number.** Slow line (8 s), open the app, Training > Exercises > Running, edit a session within 8 s, Save: 51 → 37 at 4.4 s, back to 51 at 9.3 s, right again only at 28.9 s. The read of `/api/cardio` that was under way is taken after the save: `CardioScreen.tsx:401-408` `showSessions` never raises `loadRequestRef`, and `load(true)` starts only after `onDataChange()` (`:411`). The late answer also overwrites the changed copy on the phone. Script: /tmp/relay-review/rev-save/cnat.mjs, cardio.mjs overlap. Fix: raise `loadRequestRef.current` in `showSessions`; test with a read held over the save.
- F2 (should-fix, new here): forms and buttons that wait for the refresh are busy longer. All answers 10 s: Skip on Home disabled 21.1 s (parents 14.5), weight goal dialog on "Saving…" 21.2 s (14.6), "Hidden from exercise lists" + its Undo after 21.3 s (14.6). The builder freed only the cardio forms.
- F3 (should-fix, reproduced): weight goal saved as 73.7 kg, at 21.2 s the header shows the OLD goal 81.3 kg again.
- F4 (lead's b, by code): bodyMeasurementStore.ts:71 `publish` raises `revision`, so an older answer that comes first makes :190 drop the newer one. Same on develop.
- F5 (lead's #722 commit af6dcb50): `askedAt` in api.ts listCachedWorkouts is taken before the revision, the number after it; the two disagree, `writeOffline` refuses the read that asked for the workouts last.
- Lead (a): random run, 200 rounds, answers in any order: `readSaved` copies (exercises, dashboard, routines, records) wrong 69x on the parents, 0x on E2, 70x with E2's guard out. Cured.
- Lead (b): check-ins wrong 112 of 200 on the parents and 116 of 200 on E2: NOT cured, also on screen (F4).
- Lead's #722 commit (F5, must do when merging): E2 alone fails both new tests of af6dcb50. A plain merge (number after the revision, `askedAt` still before it) passes all tests and still keeps the older workouts in 6 of 500 random rounds. With `askedAt` moved to the same place: all tests pass, 0 of 500. Keep both guards: with `askedAt` alone 4 of #722's tests fail (same millisecond).
