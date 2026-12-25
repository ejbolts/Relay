# D23 The comment box on a shared workout is not covered

**Done:** built, checked, pushed. `feature/comment-box-below-exercises`, head `fdd21660`, on `feature/finishing-touches` (#732, which contains #692). **Left:** nothing; the lead opens the pull request (`pr/comment-box.md`).

## What changed
- `frontend/src/trainTogether.css`: `.workout-discussion-thread` gets row 7 on a card with partners' faces.
- `frontend/src/sharing.css`: `.workout-comments` keeps its column to the card (`minmax(0, 1fr)`), `.comment-person` may break. Found at 200 % text: sample-edge's name pushed Send off the card, on every card and on base too.
- `frontend/src/feedCardRows.test.ts` (new); release note after "Finishing touches".

## Proof on base (relay-base, port 8510)
Real shared workout through the app: heavy invites (API call the button makes), regular opens the link, both add exercises, tick sets, press Finish. `trained_with` = Hayden Heavy, both cards in the feed. Thread and exercises overlap by 38 px (one exercise) to 138 px (three and "+2 exercises"); the tap on the text box is intercepted by the exercise; with text typed, Send's centre is the exercise name too. Logs: `comment-box/cards-before-390.log`, `cards-before-2.log`, `pics-before.log`.

## After (port 8511)
- `cards.mjs`: real taps, typing, sending on 5 cards at 360, 390, 440: all sent. Final build again: both real cards at 390 and 320 with 200 % text, three photo/partner cards dark at 320 and 440.
- `sweep.mjs`: 18 sizes at 100 %, 13 at 200 %, 4 dark: ok on 5 cards each, with a failed photo upload and 280-letter comments. At 200 % the tool sees 6 px between exercises and thread: that is the list's own negative margin (3 px at 100 %), nothing visible.
- wrap-check `feed` at six widths against the review's baseline: 13 "new", none in the comments or exercises of a card. They are names and dates my shared workouts brought into the data ("Lower body workout", "Joined December 2026", three partners' names in a history pill). The branch does not touch the profile header; I did not trace those further.
- Tests: feedCardRows 2 of 2, red without the fix. With SocialFeed, WorkoutReactionControl, TrainedWithPill, appStyles: 53 pass. WorkoutComments, SharedWorkoutHistory, releaseMetadata, releaseBuild: 23 of 24 under load, the one (emoji sheet not loaded within a second) passed when run alone, 12 of 12.
- Build with typecheck, eslint, prettier: pass. merge-order `--pairs`: no conflict with any open pull request.

## Not proven
- Safari and a real phone. Cards with more than one partner or a photo: the partners were written into the database, not trained.
- Send is 40 px high on every card (before and after); not changed.
- At 320 px "Delete" under your own comment drops to a second line on every card; not changed.
