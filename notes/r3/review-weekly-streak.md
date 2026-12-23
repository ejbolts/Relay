# Review of C1, a streak that counts weeks (`feature/weekly-streak`, `dd6882b2`)

**Verdict: merge after fixes.** The rule is right and privacy holds.

## Must fix

1. **One very old date takes Home down.** Save or import (CSV) a workout dated `0001-01-01` on an account whose week starts on Sunday. Home, the own profile and a friend's view of it fail with `OverflowError`; on base all three answer 200.
   - Cause: `backend/app/week_streak.py:27` finds the week start of every logged day, which here falls before year 1.
   - Fix: `(day - this_week).days // 7`. It gave the same answers on 20,000 random histories and handles that date. Add a test.
2. **The release note is untrue.** `frontend/release.json:14` and `docs/RELEASE-NOTES.md:30` say "a week or two off no longer ends it".
   - My `sample-oneweek` account missed three separate weeks in eight. It had a 32-week streak on Sunday and "4-week streak" on Monday, after a single week off.
   - This is the usual way to lose a streak. For made-up people who miss 10% of weeks at random, 0.35 falls a year came after one week off and 0.05 after a third in a row.
   - Suggested: "A streak allows two weeks off in any eight." Correct `mobile/PARITY.md:63` and C1 in `CHANGES.md` too.

## Should fix

3. **Nothing in the app explains a fall.** That person sees "Streak 4 weeks"; the best of 32 is hidden because any open streak replaces it (`frontend/src/weekStreak.ts:24-25`). Someone back from illness sees "Best streak 24 weeks" in week one, then only "Streak 2 weeks". Show the best beside a shorter open streak, with the rule in one sentence nearby.
4. **200% text, 370 to 430 px:** the notes squeeze beside the title, on five lines at 380 px, while 360 px is tidy. In `frontend/src/homeLayout.css:107` use `flex: 1 1 auto`: tried at 320 to 440, tidy at 200% and unchanged at normal size.
5. **Native app:** its What's new shows the server's notes, so it would announce weeks while still showing days. Say "on the web". The `PARITY.md` line belongs under "Known gaps", not "Differences by design".

## Optional

6. A person who only uses Log cardio sees "0 workouts, 9-week streak", then "Streak 9 weeks, Training days 0" over an empty calendar.
7. Nothing reads `weeks_off`. Once shipped it is hard to remove.
8. Profiles use the server's date, so for someone behind it, friends can see a fall hours before Home does.

## Tested and fine

- **Rule:** my own version, written from the words, agreed on 8,000 random histories and on 960 API answers for Home and a friend's profile, including cardio only, sample workouts, future dates and deletion. Import and undo of 40 weeks were right.
- **Accepted reading:** the strict calendar reading differs in 83 of the 8,000.
- **Offline preview, in Chromium:** 2,376 of 2,376 equal the server for workouts in the week the dashboard was read. A dashboard saved last week can be off either way until the server answers.
- **Privacy:** for four sample accounts, profiles, cardio pages, collections and own rewards match base except for the added field, row ids and times. Relay has no hidden sessions or cardio choice, so friends could already work the number out.
- **Compatibility:** old app with new server, new app with old server, and a saved dashboard without the field all work. Mobile typecheck passes.
- **Safety:** one session keeps a week, with no countdown or reminder.
- **Layout:** 320 to 440 in tens, 690 and 1440, with 2, 104 and 1040 weeks, plus 12 in dark mode at four widths: no wrapping or sideways scroll.
- **Rewards:** no border or badge file changed.
- **Mobile Jest failure: not related.** The test failed twice on unmodified base with a cold cache (once a 30 s timeout; I did not capture the other reason) and passed warm. The app stops waiting for Home after 8 s (`mobile/src/data/openingPhase.ts:16`); shortening that on base gives the builder's exact failure.

Not tested: Safari, iOS, Android, screen readers, keyboard only.

## Pictures

In `/tmp/relay-review/media/weekly-streak/`: `features-home-week-heavy-before-360x780.png` and `-after-`; `features-home-calendar-mwf-before-390x844.png` and `-after-`; `features-friend-profile-after-390x844.png`; `features-profile-consistency-ended-after-390x844.png`. Retake the last two if fix 3 changes the tiles.

Evidence: `/tmp/relay-review/review-weekly-streak/` (`pics/`, scripts, logs).
