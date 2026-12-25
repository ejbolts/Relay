## STATUS: review of D11 finishing touches (9452a170): MERGE AFTER SMALL FIXES (finished 25 Dec 01:55 UTC)
Worktree removed, server stopped. Own scripts /tmp/relay-review/review-touches/, ports 8384-8385.
- Found (code): `sharing.css` 1539-1541 already leaves the tab bar's height under opened comments (from #692); with the new `scroll-padding-bottom` the height counts twice. To be measured.
- Found (synthetic, 320 px, 200 %): the training-block popup's "New block" button may still cover the title. To be measured in the app.
- Fine: 89 popup classes x short/long title x 320/360/390/440/1280, light and dark, computed against #692's build at 100 %: header, title, footer and buttons identical (the 3-button finish sheet differs only in my made-up footer).
- Merge: conflicts with feature/popups-wait-for-home in `UnlockSpotlight.tsx` (import lines only). menus-look-alike carries the same scroll-padding line, merges clean.
- eslint ok; Prettier ok for frontend files.
- MEASURED must-fix: Social, open comments on a card (390x844 and 390x568): thread rests 84 px above the tab bar instead of 16 (page moves 608 instead of 540 px). Cause: `scroll-margin-bottom: calc(tab bar + 1rem)` in sharing.css 1539-1541 (#692) plus the new scroll-padding. Fix: delete that rule; the 1rem rule above it is enough.
- Fields (Friends search, Exercises search, Settings search; 390x844 and 390x430): no movement when the field is visible, 28 px when 28 px was under the bar. No jump.
- 77 related tests pass (toast, popup focus, notifications, unlock popup, settings search).

## Must fix
1. `frontend/src/sharing.css` 1539-1541: delete the `.tracker-app.has-tab-bar :is(.workout-comments, .discussion-comments-button)` rule (measured above). Pictures: review-touches/sh5.png, 3rd and 4th.
2. PR text: "can be merged in any order" is no longer true. `git merge-tree` reports a conflict with feature/popups-wait-for-home (49167ad2) in `UnlockSpotlight.tsx`, imports only: keep `useToastOnClose`, drop `topOverlay`.
## Should fix
3. Training blocks popup, 200 % text: the title breaks into "Tr/ain/ing/blo/ck/s" (320 px, header 329 of 504 px) and "Traini/ng/block/s" (390 px). Fix tried in the app, nothing moves at 100 %: in `trainingBlocks.css`, for `.popup-dialog.training-block-dialog > header:has(.training-block-new)`: `flex-wrap: wrap`; its `.popup-dialog-heading`: `flex: 1 1 7rem`; its `h2`: `overflow-wrap: break-word`. Header then 228 and 184 px, title in whole words.
## Optional
4. "Border on your profile" reads like a label; "Border worn on your profile" is clearer. After wearing a border and pinning a badge in one round only the last is confirmed.
5. `BodyHistoryRowMenu.tsx` (Edit) unmounts its items, so by the code focus is still lost there: focus the summary before `onEdit()`. Not played.
6. Swap sheet, 320 px, 200 %: scrolls 32 px sideways; not compared with the base.
## Played and fine
- Live workout, keyboard: Swap and choosing an exercise, and Reorder with a real move: focus on that exercise's menu. After Remove: nowhere (#688 covers it).
- 200 % at 320 and 390: Swap, Superset, Reorder, Note, Edit split: no title under a button.
- popups-wait: its "more rewards" message waits for a free toast, so the two do not replace each other (by the code).
- back-one-place and menus-look-alike merge clean; `restoreDialogOpener` keeps both changes.
- tsc exit 0. "keeps reacting separate..." (WorkoutReactionPeople) also fails on #692's own code here, so the emoji-picker failures come from load (1 s wait). Ran 2 of the 5 files.
## Not tested
Real phone keyboard, screen reader, sign-out while the reward popup is open (by the code the message would show on the sign-in screen), the toast played in the app (pictures and tests only), the mobile tests.
