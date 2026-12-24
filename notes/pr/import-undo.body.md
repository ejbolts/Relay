**Merge #691 first.** This branch contains its commits. Server only. Planned as [B12 in the review's change list](https://github.com/ejbolts/Relay/blob/2b5597e15d62be5412617f20ffafdbb00ec71751/docs/reviews/2026-12-24-app-review/CHANGES.md#b12-undoing-an-import-takes-a-moment).

## What changed and why

Undoing the import of a long history deleted every workout and every set one by one, and everybody else's saves waited meanwhile. The database now deletes them in two steps, and its foreign keys remove what belongs to each workout.

## Measurements

A member undoes an import of 2,029 workouts on a running server while another member keeps saving (one run each):

| | With #691 only | With this change |
| --- | --- | --- |
| The undo | 24.5 s | 0.5 s |
| Slowest save by the other member | 8.0 s | 0.5 s |
| Saves refused | 2 of 5 | 0 of 3 |

## How it was checked

- An independent reviewer found nothing to fix. They compared the old and the new undo on random data of their own: 88 undos with 1,572 workouts and 180 files, some after restoring a backup. Every table, every file and every answer was equal.
- The builder's own comparison: 43 undos with 4,762 workouts and 672 files, with photos, comments, supersets and awards.
- An error at seven different points left all rows and files as they were, and nobody was told.
- The same undo twice at once: one succeeds, the other says there is nothing left.
- 165 related server tests, four of them new, and ruff.

**To try it:** import a long history, open Settings > Data > Import history and undo it. Save something from another account meanwhile.

## Risks

The undo now relies on the database's foreign keys. A test fails if they are switched off, or if a new table is not covered.

No pictures: nothing visible changes except the time it takes.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ the native app gets this from the server without an update. To check, undo an import on the web and see that the workouts disappear on the phone.

Platforms: both (server only)
