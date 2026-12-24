# C5 next-reward: PAUSED at the usage limit, not ready for review yet

Branch `feature/next-reward` at d0353900, pushed, nothing uncommitted. Stacked on #705
(`feature/rewards-for-years`). Worktree `/home/user/wt/next-reward`. Both servers (8365, 8366) are stopped.

## Done
- Profile: "Next: Regular", bar, "43 / 50 workouts … 26 collected" under the badges; opens the Collection there.
  Only the count when no turning-up reward is within 91 days (sample-heavy: "47 collected").
- Collection: a new account opens on First Steps; an earned level shows the next one; the strength standard is
  explained inside, with a link to choose it.
- Finish pop-up: one row, only without a record, only if this workout moved the reward and it is at least 80 % done
  and at most 30 days away. Worked out on the phone from the kept Collection.
- Found on the way, also on the base: a Collection or editor opened before your profile had loaded was closed by the
  load. Fixed with a key in `SharedProfiles.tsx`, with a test.
- Release notes, `mobile/PARITY.md` and the technical reference are written.

## Checked
- `tsc -b`: clean, at d0353900. Prettier: clean. ESLint: no findings.
- 11 test files, 173 tests: passed at d0353900.
- 8 simulated people over 5 years, checked every 14 days: of about 198 rewards named, 191 were earned later.
- Layouts compared on the profile at 18 widths, 320 to 440 px. A (one sentence) breaks into two lines up to 375 px for
  "Million Kilo Club" and up to 410 px for "Living Legend, 948 / 1,000 workouts". B (photo in the border, three rows)
  was chosen. In that comparison B's last row still broke for Regular at 320 and 330 and for Living Legend up to
  360 px. I then hid the chevron below 375 px; **that fix has not been measured again**.
- Finish pop-up row at 320 to 440 px in steps of 10: every row on one line.
- Merge check: clean with develop and 17 of 20 neighbour branches; the other three are under "Conflicts".

## Left, in this order
1. Look at the pictures in `/tmp/relay-review/media/next-reward/`. I have looked at the profile at 390 (light) and 360
   (after), the Collection at 390 and 320 (after) and the first pop-up at 320, 390 and 440. The before, dark and most
   360 and 440 pictures are taken but not looked at.
2. Finish pop-up: with a record the row must be hidden (tested in vitest, not seen in the app; the run was stopped).
   The before pictures are missing. Compare the card with the plain sentence:
   `/tmp/relay-review/next-reward/finish-plain-{390x844,320x568}.png`.
3. Profile row again at 320 to 440 (`compare.mjs`), then `wrap-check.mjs` for `profile,collection,finished` with the
   baseline; the other sizes in BRIEF, 200 % text and 1440x900.
4. Timing through `lock.py`: sample-heavy Home and finish pop-up, old against new. **Not measured at all yet.**
5. Mobile typecheck: `mobile/` imports `finishSummary.ts`, which now imports `nextReward.ts` (one new optional field).
6. PR text in this file, then hand back.

## How to go on
- `/tmp/relay-review/next-reward/restart.sh 8365 /home/user/wt/next-reward` (after) and
  `restart.sh 8366 /home/user/wt/rewards-years` (before). The build in the worktree's `dist` is current.
  A restart also resets the sample data.
- `WEIGHT=90 node finish.mjs 8365 after-record sample-regular`, then `WEIGHT=20 node finish.mjs 8366 before sample-regular`.
- `profile.mjs`, `coll.mjs` and `sess.mjs` in the same folder take the other pictures.

## Conflicts for whoever merges
- #681 `keep-unlocked-rewards` and A11 `popups-wait-for-home`: `ProfileBorderPicker.tsx`, `ProfileIdentity.tsx`,
  `ProfileScreen.tsx`, `SharedProfiles.tsx`; A11 also the technical reference. Seen for #681: take its `place` and
  `{...ownProfile}`, add `workouts` to its `Pick`, keep `key="identity"`, and open the row with
  `place: { tab: 'borders', key: border }`. A11's own conflicts were listed, not read.
- A11 against `UnlockSpotlight.tsx` conflicts with #705 already, without this branch.
- `cardio-without-signal`: only the technical reference; not read.
- For C4: the row is `summary.nextReward` from `finishReward()`; `onSave` has a second argument, `hasRecord`.
