# A16 Profiles and the Collection stay in one piece: builder's report

Branch `feature/profiles-in-one-piece`, worktree `/home/user/wt/profile-wraps`, head `b64cd022`, base `6b2d36a1` (still the head of develop). Seventeen commits, pushed, no pull request opened, working tree clean. Built on develop; C2's branch was not needed. Notes for whoever does A17: `r3/notes-for-a17.md`.

## After the review (four commits, `4995ec4c` to `b64cd022`)

1. **Menu after a turn with large text.** Fixed: the hook now watches the menu itself too. The unit test fails without it. The reviewer's `turn.mjs` at 100% (once), 125%, 150% and 200% (twice each), with and without reduced motion: 0 bad of 210 turns. My own test: 0 of 320.
2. **Time trained.** The row now wraps by itself, without a media query. Three equal tiles and 147 px wherever every time fits: from 390 px for sample-regular and sample-edge, from 440 px for sample-heavy. Elsewhere Combined takes a line of its own (225 px). At 200% text and 320 px a tile alone on its line may still break a four-digit time.
3. **Profile buttons** are stacked only up to 27rem (432 px at normal text). From 434 px they sit side by side again, name and date whole. Measured from 412 to 470 px at 100%, 125%, 150% and 200% text; I looked at pictures at 100% only.
4. **Lift picker.** Every page button is 44 px wide at 320, 330, 344 and 360 px, on the first, a middle and the last page.
5. **PR text** and known gaps updated.
6. **Pictures** retaken: `profile-own-time-after`, `profile-own-top-after`, and both Head to head sets, now with four lifts chosen.

## What changed

**Top of a profile, your own and a friend's**
- On phones up to 432 px wide the QR code and edit buttons sit one above the other, so your name, username and "Joined December 2026" keep their room beside a worn border.
- With very large text the name gets a row of its own and the three figures go below each other.

**Time trained.** Three equal tiles as before wherever every time fits on one line; where they do not, Combined takes a line of its own. "1790h 32min" and "2051h 12min" are whole from 320 px.

**A friend's "..." menu** moves left as far as it must to stay 12 px inside the screen, also after turning the phone.

**Head to head.** On phones the name is under the photo, on up to two lines, instead of "Ellis Fair...". On wider screens a worn border no longer covers the edge of the name.

**Lifts to compare.** "Mid / Upper Back" and "Barbell" stay whole, and at 320 px the page number no longer lies over the arrow; its buttons are 44 px wide.

**Session cards** (profiles and the Sessions screen). The name stops at two lines while the card is closed; opened, it is shown whole. Date, time and sets move to a second line instead of being cut.

**Weight chart.** The goal's label takes the nearest clear spot beside its line, or the space in front of the line's start. The last date under a chart ends inside the chart.

**Border names.** In the pop-up that lists what you lose by deleting a workout, the numeral stays with its word ("Pound for / Pound II"). The name in the unlock pop-up breaks evenly.

The release bullet "Profiles on phones" sits after "Updates" in `frontend/release.json` and `docs/RELEASE-NOTES.md`. `mobile/PARITY.md` has the new line "Profile layout on phones" and a corrected goal-label line. No other file under `mobile/` changed.

New: `useMenuOnScreen.ts`. `WholeParts.tsx`, its test and its CSS block are the same as in A8's branch; `tileName` is the same as in C6's. Both merge cleanly.

## Left to others, as agreed
The Collection's details, dates, tier row and tile names (C6). The wrapping check still lists them here: 187 and 169 findings, unchanged. **So A16's "Done when" is only met together with C6.** One thing to check there: "Unlocked 21 Dec / 2026" at 320 to 350 px (problem 34). I read C6's diff and saw no fix for that date line; I did not run its branch.

## Layouts compared, in pictures at 320 to 440 px
- **Top card:** buttons one above the other, or on a row below the name. The first was chosen: everything whole and the card is lower.
- **Time tiles:** three with smaller type, or a sum on a line of its own. The second was chosen, as it also holds four-digit hours; since the review only where three do not fit.

## Checks

| Check | Result |
| --- | --- |
| `npm run build` (runs `tsc -b`) at head | pass |
| eslint and prettier on changed frontend files | pass |
| vitest, 19 changed and related files, at `ebdea33d` | 216 passed |
| vitest at head, the six files that the review's fixes touch | 84 passed |
| mobile `npm run typecheck`, and Jest for the four suites around the shared chart module, at `ebdea33d` (no shared file changed since) | pass, 61 tests |
| `git merge-tree` with develop and every other branch of this round | clean |

**Wrapping check**, base and branch on the same day (UTC), 320 to 440 px in tens. Counts are text by size, before and after.

| Screen | regular | edge |
| --- | --- | --- |
| Own profile | 137 to 18 | 396 to 181 |
| Friend's profile, without the Collection | 264 to 39 | 356 to 80 |
| Sessions, 320, 360, 390 and 440 px | 34 to 34 | 188 to 160 |

Both profiles were run again at head, with the same counts as before the review. Sessions and the Collection were run on `499a8bcd`; the later commits do not touch those two.

What is left with sample-regular: "Pull" alone in the calendar legend (A8 fixes it), "Ellis Fairweather" on two lines at 320 to 340 px (was cut), "Barbell Bench Press" on two lines at 320 to 340 px. With sample-edge it is the very long names, which end in "...". Nothing is listed where the base had nothing.

Not covered by the check: `profile/badge` could not be opened on base or branch, because the samples have no pinned badges.

**The menu.** The check showed that my first two versions still failed after a turn with "reduce motion" on: every style then has a very short transition, and the button reaches its place a few frames late. The final version follows the size of the menu and everything around it. 320 turns in random order between 320 and 844 px, both motion settings, a friend and a pending request: 0 off the screen, 0 misplaced. The review found one more case, with larger text; see above.

**In the running app** (Chromium, sample accounts)
- Own profile and a friend's, regular, edge and heavy, with and without a worn border, 320 to 440 px, 690 and 1440 px: no sideways scroll.
- Dark at 320, 390, 690 and 1440 px (I looked at the first three). Browser text at 150% and 200% at 360 and 412 px.
- Goal label, a rising and a falling goal at 320, 360, 390 and 440 px: clear of the line.
- The delete pop-up with four long border names at 320 to 440 px, with a made-up answer from the server.
- No console errors with sample-regular and sample-heavy (not recorded for sample-edge).

## Known gaps
- Safari, iOS and Android are not tested. No timing was measured.
- Profile pictures with the pinned badges filled were not looked at.
- At 200% text on a phone, the Consistency card's "My splits" still runs past the card, as on the base. Its header belongs to pull request 680.
- With a worn border and 150% text or more on a phone, the two buttons drop to a row under the photo.
- At 200% text on a phone, the lift names in Head to head break letter by letter and "171.5 kg" runs off the card, as on the base (found in the review).
- Friends' requests (problem 35: "Ellis Fa...", "Asked 23 / Dec 2026") are in no entry I was given and are not fixed.
- A very long name takes three or more lines at the top of its own profile, on purpose: that is where the whole name is shown.

## Evidence
`/tmp/relay-review/media/profile-wraps/`: before and after at 360x780, 390x844 and 440x956 for `profile-own-top`, `profile-own-time`, `profile-own-weight`, `profile-friend-head-to-head` and `profile-friend-menu`. All looked at. The after pictures of own-top, own-time and Head to head are from head; own-weight and friend-menu are from `ebdea33d`, and nothing since changes them. For the pull request, before and after: own-top and own-time at 360x780, friend-menu and own-weight at 390x844, Head to head at 390x844.
Scripts and logs: `/tmp/relay-review/profile-wraps/` (`wrap/`, `stress.mjs`, `build.log`).

## Draft of the PR text

**What changed and why.** On phones, profiles broke names, dates and times: "11h / 56min", "Joined December / 2026", a name in pieces beside a worn border, and a friend's menu partly off the screen. These now stay whole. Time trained gives Combined a line of its own where three times do not fit side by side, Head to head puts names under the photos, the menu always opens on the screen, and a weight goal's label no longer lies over the chart's line. A border's numeral stays with its name when you delete a workout. The Collection itself is fixed in "More to earn over the years".

**How it was verified and how to try it.** Related web and app tests, and the wrapping check on the base and the branch the same day, 320 to 440 px: your own profile goes from 137 findings to 18, a friend's from 264 to 39 without the Collection. The menu was tested through 530 turns of the screen, 90 of them with larger text and "reduce motion" on. Open your profile on a 360 px phone with a border on. Then open a friend's profile, tap the menu and turn the phone, once with "reduce motion" on.

**Risks.** Time trained is taller where three times do not fit: 225 px, up from 167 to 181 px. Where they fit it stays at 147 px. Up to 432 px, the two buttons at the top of your profile are one above the other. Session cards on the Sessions screen use the same rules, so a long workout name there stops at two lines until you open it. Two chart rules are shared: the goal label can sit in another place on other charts with a goal, and the last date now ends inside the chart, which also moves it 8 px on the exercise page's 1M chart, where it ran past the edge.

**Android and iOS.** The new goal-label rule is in a shared file, so it reaches the app on a friend's body-weight chart; its tests pass, not looked at on a device. Suggestion, not tested on Android/iOS: give Combined its own line where three times do not fit, and names two lines in Head to head.

**Platforms:** both for the goal label; the rest web (mobile gap recorded in mobile/PARITY.md)
