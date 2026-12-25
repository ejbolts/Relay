# Second review of E2 (feature/save-shows-at-once, 2593ee2a against a77c64a4 = "parents")
**Verdict: merge after fixes** (S1 and S2). Sample accounts only. Scripts and outputs: /tmp/relay-review/rev-save2/.

## Must fix
- **S1, new with E2: on a slow line a second tap on Skip skips one more day.** skip.mjs, every read 10 s, sample-regular, one run each: Skip on Home, the old day still shows (as on the parents), Skip can be tapped again at 14 s. Server's split step: 2 > 4 > **5** on E2, 2 > 4 > 4 on the parents.
  Cause: savedCopyChange.ts:87-94 puts the new split into Home's saved copy but not its `recommendation`. Home shows the recommendation, and the button works out its move from both (App.tsx:561-571, splitSkip.ts). The comment "Home shows the split's next day from the dashboard" is therefore not right. The same rule runs for "Use this split".
  Way out: take the dashboard part of the rule out (tried: 2 > 4 > 4 again), or keep Skip off while Home shows a copy from before the skip.
- **S2, new with E2: an answer asked for before a save and arriving after it never reaches the saved copy.** Same run: at 28.7 s the parents show the new day's exercises, E2 still the first day's. Test zzCross.test.ts (1st): another device's new exercise is on screen but not in the copy, also not after 3 more reads, because "not modified" never writes the copy. It lasts until a read is answered in full; until then a slow or offline opening shows the older copy. Green on the parents.
  Cause: savedCopyChange.ts:159 stamps the old copy with the time of the save; offlineStore.ts:339-344 then refuses the newer answer.
  Way out: keep the copy's own time in keepSave, and in api.ts:455-457 save the answer with the saves put in (without a label then). Tried (try-fix-s2.patch): test green, Home right at 28.8 s. The workout list (api.ts:695) needs the same, or "keeps a merged exercise in the workouts..." goes red.

## Should fix
- **S3, new with E2: two quick edits of one thing whose answers cross** (zzCross.test.ts, 2nd): screen and copy take the first edit. The next read puts the screen right, the copy keeps the first edit. Changes are kept in the order of the answers, not of the saves. Only in a test; the favourite button blocks a second tap, other screens not checked one by one.
- **Pull request text:** "This covers ... Skip" is not true for what Home shows (old day after 4 s, as before). "The same goes for Home's next training day after a split was edited" leaves out the Splits page: its "Next 7 days" follows the old split too (active.mjs). Starting a new split while saving it leaves the old one as the split in use in the copy (seen in the data, not in the browser).
- **Not guarded by a test:** withSavesSince for "not modified" (api.ts:452) and `at <= now` (savedCopyChange.ts:171): taken out, 157 of 157 green.

## Question 1: every write against the server's next read, field by field (every.mjs, run1-3.mjs)
59 writes compared, 1 more refused (weight mapping, my input). No wrong shape found. No change gave another result when made twice.
| Rule | Differs from the server's list | Can a member see it |
| --- | --- | --- |
| exercises create, rename | place in the list (server: by name) | library sorts itself; the picker would show a new one last (by reading) |
| exercises hide | `hidden` also set on the exercise inside workouts, server never does | no reader found |
| exercises merge | `merged_from_ids` inside workouts | no |
| exercises favourite, partial sets | list right; workouts and splits keep the old value | as on the parents |
| routines new, from-split | place in the list (server: by id) | order of the cards only |
| routines edit, new with schedule, delete | training-split and dashboard stay old | yes, see above |
| workout-types create, change, delete, archive | none | - |
| workout-type-colors, built-in colour | the other of the two copies, the calendar and splits keep the old colour | on a slow line, as on the parents |
| workout-type-exercises | place; emptied type stays as an empty entry | no, empty ones are ignored |
| body-sizes, body-weight-goals (new, edit, off, delete) | none | - |
| cardio edit, calories, metrics, delete | week, goal and period figures; place after a change of date | known; place not checked on screen |
| training-blocks, fresh starts, body fresh starts, home-layout | none | - |
| training- and cardio-preferences | own copy right; the zone 2 goal in the other one stays old | on a slow line, as on the parents |
| training-split, position, use | own copy right; dashboard half new, half old | yes: S1 |
| machine-settings (with and without photo) | none | - |
By reading only: cardio/scan (answer has no id, so nothing happens), profile/.../copy, machine-photos/merge, weight-mapping. No cardio session that belongs to a workout was in the sample, so that path was not run.

## Checked and fine
- Browser, E2 / parents, one run each: server silent after a weigh-in: exercise 4.6 / 4.6 s, split 0.1 / 0.1 s. Cardio edit while the page loads (8 s): new minutes 1.3 s after Save and stay / old until 13.3 s after Save.
- Check-ins, own random rounds: 0 of 200 wrong once the saves have ended (parents 1 in this gentle version). With a save still on its way when the last read is asked, 45 of 200 miss another device's check-in until one more read (parents 53, then 0 on both). So "0 of 200" holds for crossing reads only.
- Parts taken out (157 tests in 9 files), red: keepSave 11, withSavesSince in readCopy 1, in a full answer 1, savedAt comparison 4, copy from the future 1, generation 2, dashboard rule 1, photo exception 1, readAnswered 5.
- Picture at 390: right (59min / 2h 30min).
- required = true (only bodyMeasurementStore.ts:275): lost only if the clock goes back by less than the write takes, by reading.

## Smaller
The dashboard part of the split rule can go (S1). Nothing else stood out.

## Not checked
Goal on a 3 s line and types.mjs in the browser; two tabs, account switch, clock and more than 50 saves (read, and the existing tests, only); pictures at 360 and 440; request counts, bytes, merging.
