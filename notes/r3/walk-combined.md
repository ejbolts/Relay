# Walk through the combined app (preview 99cf7a05), 25 December 2026

Built and served from `/home/user/wt/walk-combined`; "base" is `/home/user/relay-base`. Phone sizes 360, 390 and 440, one pass at 1440, light and dark, Chromium only. Sample accounts, plus `nora.newlift`, which I created with the invite code.
Pictures: `/tmp/relay-review/walk-combined/`.
A5 (Back), A15 (cardio editor), B10 (ticking) and C4 (new finish popup) are not in this commit. Back at the first entry and the finish popup are therefore not judged.

## Must-fix

**1. Saving "Edit split" leaves you on "Your splits" instead of where you were. Only in the combined app.**
- Steps (sample-heavy, 390 dark): Home > Edit split > one more set > Save. The toast "Split saved." shows over the page "Your splits", which has no tab bar. Home appears only after Back.
- The same from a live workout: ... > Edit split > Save (sample-regular). You land on "Your splits", not in your workout. The workout is still there after Back.
- For about a second the page also shows the wrong plan: "Fri 25 Push, Sat 26 Pull" where it then says "Upper, Rest".
- Seen: heavy 7 of 7 saves, regular 6 of 7. Base: 13 of 13 went back to Home, and 1 of 1 to the workout.
- Pictures: `S2a`, `S2b`, `S2c` (Home), `S2d` (from the workout), `S2e` (base).
- How it happens (measured in the browser): `onEditedActive` in `App.tsx:3672` steps back while the editor is still on screen. The Back handler then finds an open dialog, closes that, and puts the page's history entry back. On base the editor was already gone when that event came.
- Which change: not found. I ran the builds of #702, #723 (with #702 in it), #734 and #737 on their own with sample-heavy: each went back to Home, 3 of 3. So it is the order of events in the combined app, not one of these four alone. The fix does not depend on it: step back only after the editor has closed.

**2. In the Social feed you cannot send a comment on a workout trained together. Base has it too.**
- Steps (sample-regular, 390 light): finish a Train together workout > Social > comment button on that card.
- The exercise row lies over the text box and over Send. A tap on Send hits the exercise. The typed text is half hidden.
- Cause: `trainTogether.css:1338` puts the exercises in row 6 when the card shows a partner's face; the comment box is in row 6 as well (`socialFeed.css:327`).
- Base: same rows. I showed it there by adding the partner's face to a card by hand, not with a real shared workout.
- Pictures: `S3a-combined-feed-comment-trained-together`, `S3b-base-simulated`, `M1-feed-comment-box-under-exercise-regular-390-light`.

## Should-fix

**3. Two different workout counts on one card, and "Log 50 workouts" unlocks at 48. Only in the combined app.**
- Steps (sample-regular): Training > Log cardio, twice, with workouts in between. Open Profile.
- Profile says "Next: Regular 48 / 50 workouts" with "Workouts 47" right under it. Later "Next: Centurion 52 / 100" over "Workouts 50".
- The popup "Regular - Log 50 workouts" came while Training said "48 workouts - 20 cardio logged".
- Three changes together: a session from Log cardio is now saved as a workout (#727), so it counts towards "Log N workouts". The Workouts number leaves cardio out (#733). The reward row puts the two side by side (#736).
- `one-number.md:73` knew that cardio-only workouts count for the borders. Before #727 the Log cardio form did not make one (read in the code, not run on base), so logging cardio now earns borders faster than before.
- Needs a decision: should a Log cardio session count for "Log N workouts"? Taking it away after release would touch the rule that earned borders stay.
- Pictures: `S1-profile-48-vs-47-390x844`, `S1b-regular-50-workouts-popup-390x844`, `S1c-training-48-workouts-390x844`, `S1d-profile-52-vs-50`.

## Small

4. **Undo is lost when you minimise.** Live workout > remove an exercise > minimise within a few seconds. The toast with Undo is gone, also after Resume (#688). `K2a`, `K2b`.
5. **The rest timer disappears** after "Keep this device" in the sync question: 1:08 left before, no bar after (#731 or #719; base not run). `K5a`, `K5b`.
6. **"Push-up - 12 reps at 0 kg"** in the record toast for an empty weight; the row itself shows a dash (#720). `K3`.
7. **"No working sets"** as the title at Finish, although other exercises do have ticked working sets. Only the exercise below it lacks them (#712). `K4`.
8. **"Unfinished workout ... 3 sets logged", then Save stores 12.** Sets typed in but not ticked are ticked on saving; the question counts only the ticked ones. Same on base (sample-edge). `ed0`, `ed1`, `bd1`.
9. **"Is 60 kg intended? ... reference set at 25 kg"** about the app's own suggestion, when a much lighter set follows that is not ticked yet. Same on base for lifts without a split target. With a target it is probably new, because lighter sets now keep their weight (#684). `K1`, `K1b`.
10. **"Discard changes?"** has no sentence in the past-workout editor; for a note and a split it says what will be lost (#702). `K8a`, `K8b`.
11. **Home grows by a line just after sign-in.** Up next first shows without "No previous session of this type yet...", then pushes the page down about 40 px. Base shows it at once (probably #699). `K9a`, `K9b`, `sfc0`, `sfb0`.
12. **Focus goes to the page body** after Undo of a removed exercise (new, #688), after Accept on a friend request, and after sending a comment (base not run for the last two).

## Same on base, not caused by these changes
- Header photo stays an initial after a start without connection, also when the connection is back and you change tabs.
- The offline pill covers part of the header text (`c67`; read from the same style sheet, not measured on base).
- The "Custom" chip in Training > Exercises sits 2 px lower than its neighbours. `K7a`, `K7b`.

## Walked and fine
- **New person:** sign-up, first workout, first records, badge popups one at a time, tips, What's new, weekly review.
- **Regular:** Up next, add, tick, superset, note, swap, rest timer, minimise, resume, finish, repeat, edit a past workout, weigh-in, goal, cardio, missed day. Unsaved questions in the workout, note and split editors.
- **Years of training:** history search, exercise list and page, Profile, Collection, Body lists. Import of a Strong file, undo of that import; the count went back to 1,652.
- **Friends and devices:** reactions, comments on normal cards, friend request, friend profile, Train together twice (log for each other, "finished their workout" toast). Ticks on two devices and offline merge.
- **Connection:** cardio and a workout logged offline arrive once each. Sign-out without connection is refused and says so; nothing was lost.
- **Admin password reset** during a live workout: signed out with "Your workout is saved", temporary password, new password, workout back with its clock.
- **Losing a border by an edit** asks first and names the border.
- Never two popups at once. No weight-step buttons. No console errors, except: 401 before sign-in, 409 when the award check asks, offline requests, and one 404 for a sample workout photo that base has too.

## Not tested
- Safari, a real phone, the installed app starting without connection (the test browser blocks the service worker; I blocked the API instead), 200 % text.
- Export and backup files, plate picker, training blocks, videos, deleting an account, a slow line beyond what the busy machine gave.
- Opening speed: the machine's load was 15 to 34, so times mean nothing.
