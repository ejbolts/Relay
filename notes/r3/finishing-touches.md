## STATUS (25 Dec, 01:27 UTC): ready for a reviewer, head `9452a170`
Branch `feature/finishing-touches`, folder `/home/user/wt/finishing-touches`, on develop `6b2d36a1`, with **#692 merged in**. Pushed, clean. No pull request opened. PR text: `/tmp/relay-review/pr/finishing-touches.md`. No servers running.

**Why #692 is in it:** with 53 open pull requests every place in the release list is taken, `note-anchor.py` finds none free. The best place without #692 still met #676. After #692's own line there is no conflict. `merge-order.py --only none --pairs feature/finishing-touches` lists no conflicting pair (54 branches). The PARITY line now follows "Guides".

**Items** (all under `frontend/src`)
1. Large text in popups, with both faults the coordinator added ("Edit split" under Save, x over the title): `popupDialog.css`, `styles.css` (base popup width), `pulse.css` (`.overlay-header-save`), `bodyMeasurementHistory.css` (Lose / Gain / Maintain wrap). The browser's own limit "100% - 6px - 2em" took a fifth of a 320 px phone at 200 %; it is capped now.
2. Cardio metrics: five fixed colours in `styles.css` are theme colours now.
3. Dark line under an exercise in an opened workout: old rule removed from `styles.css`.
4. Notification date on its own line: `FollowNotifications.tsx/.css`.
5. App guide: `appGuideSteps.ts`, same words as the C8 branch.
6. "Profile name": `ProfileIdentity.tsx`, `settingsSearchIndex.ts`, `SharedProfiles.tsx`.
7. Message after pinning or wearing: `useToastOnClose.ts`, `UnlockSpotlight.tsx`.
8. Keyboard focus: `scroll-padding-bottom` in `pulse.css`; `dialogFocus.ts` returns to the menu that opened the popup.

**Measured**
| Popups, 200 % text | Before | After |
| --- | --- | --- |
| 320 px, title under a button | 8 of 8 | 0 |
| 320 px, main button label cut | 4 | 0 |
| 320 px, popup scrolls sideways | 6 | 1 (Notifications, its page numbers) |
| 360 px, "Edit split" under Save | yes | no |

- Eight popups at 390x844 and 100 %: title, buttons, header and footer measure the same as on the base.
- Tab stops under the tab bar (45 presses, 390x844): Home 7, Social 4, Body 4 before, 0 after. Training had 0 before and was not repeated.
- Menu > Swap / Group as superset / Reorder / note > Escape: focus on nothing before, on the menu after.
- "Badge pinned to your profile" (light) and "Border on your profile" (light, dark) seen in the app. The message shows when the popup closes, for 3 seconds; after several, only the last one's.

**Checks**
- tsc, build, Prettier clean; eslint clean on the code (only CSS and notes changed since).
- Web tests: the related files run twice, plus 197 tests of the touched files after the last code change, all pass. Five tests in FriendsActivity, SharedWorkoutHistory, WorkoutComments, WorkoutReactionControl and WorkoutReactionPeople fail here: they wait 1 s for the lazily loaded emoji picker, at a machine load of 45 to 65. With a 30 s wait (temporary file, removed again) all 66 pass. CI must confirm.
- Mobile: typecheck clean, 52 related Jest tests pass. No `mobile/` source file changed. (Run before #692 was merged in; #692 changes only PARITY.md there.)
- Wrapping check, inbox, body, friends: one new place, "commented on" on two lines at 320 px, where the base drew the date over the workout name. Ten Body findings the old baseline did not list at those widths: the base run on the same widths shows no difference, but it did not reach every Body state.
- Console: no errors, except one 404 for sample-edge that the base has too.
- Pictures: `/tmp/relay-review/media/finishing-touches/`, light and dark at 390x844; Notifications also 360x780, 440x956, 1440x900; popups at 200 % at 320, 360, 390.

**For the shared tools:** `wrap-screens.mjs` finds the people search by the placeholder "ccount name", which this branch and A17 change. `input[placeholder*="ame or UUID"]` works with old and new.

**What a reviewer should attack**
- Popups with their own width rule at 200 % (muscle credits, sign-in help, install guide): not changed, not measured.
- Focus scrolling: tap fields near the bottom of each tab, and with the on-screen keyboard open (not tested on a real phone).
- Wear a border, then Next through several, then close with x.
- Notifications at 360 px: rows that shared a line with the date are one line taller. Is that worth it?

**Left out:** "Display name" at sign-up (#677), focus after removing an exercise (#688), sideways scroll of the page numbers in Notifications at 200 % (its own layout).
