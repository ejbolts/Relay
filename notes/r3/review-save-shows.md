# Review of E2 "After a save, never the old numbers" (feature/save-shows-at-once, 5f6d3db3)
In progress, started 09:42 UTC. Own list from the diff, before reading the builder's report:
1. After 20 s the copy from before the save is shown after all (weigh-in, machine settings, exercise): old numbers back?
2. Every confirmed save (also a routine's "use") ages every copy not read since: 20 s instead of 4 s on all other screens.
3. writeOffline's new "newer kept" rule also covers required writes (finished queue): can a write be dropped silently?
4. Deletion noted while Undo shows: app killed then, opened offline: a workout never deleted is missing.
5. Merge: window between setWorkouts and the new refresh, older refresh puts the old name back.
6. An edited workout is now "uncounted": Home's recents, order, double counts; edit from elsewhere after it.
7. Cardio: load() numbering, two quick saves, delete while a read is out.
