# Review of D23, feature/comment-box-below-exercises at fdd21660 (independent reviewer, 25 Dec 08:42 UTC)

Tools and pictures: /tmp/relay-review/review-d23/. Servers 8540 (branch), 8542 (relay-base).

**Verdict: merge.** Nothing required; three optional points.

## Findings
1. optional: the second fix (sharing.css:1529 and 1619: comment column, name breaks) has **no test**: without it feedCardRows and WorkoutComments stay green (14 of 14). One more expectation in feedCardRows.test.ts would hold it.
2. optional: in 200 % text the line "Replying to @Name" now breaks ordinary names inside a word ("@Ave / ry Quill", "@Hay / den") from 320 to 412 px and Hayden at 440 (sharing.css:1619, `overflow-wrap: anywhere` lets the name shrink in that flex row, sharing.css:1696). Base was worse: the row's x lay 41 to 96 px outside the card, 108 to 163 with the longest name. At 100 % nothing changes, at 150 % one name at 320 px. `flex-wrap: wrap` on `.comment-replying` might keep the words whole; not tried.
3. optional: on Home's friend card at 320 px and 200 % text, buttons under a nested reply still pass the card's edge (Delete by 49 px). Not from this change; not compared with base.

## Checked
- Tests real: without trainTogether.css's rule `feedCardRows.test.ts` fails ([3,4,5,6,null] instead of 7); 37 tests in 4 related files pass with it.
- `cards.mjs`: 10 kinds of card, made by rewriting the feed's answer (friend and own alone, 1, 2, 3 and 7 partners, 0, 1 and 3 photos, photo error, cardio only, no exercises, long names, reactions), comments closed and open with an unsent comment: light 100 % and 200 % at 17 sizes (320 to 440 in tens, 466, 669, 690, 1440), dark at 320, 390, 440, 1440: every part in its order, nothing covers, nothing spills, box and Send can be hit. On base: 138 px overlap on all cards with partners and exercises (275 px at 200 %), comments 96 px past the card at 200 % on every card.
- `comments.mjs`, tapped at 390 and 360 (100 %) and 320 (200 %): open, type, expand exercises, send (count goes up), reply, emoji on a comment, edit (360), reaction picker, comment written offline (reached the server later), close, reopen, a friend's profile (not reached at 320), Home's friend card.
- "The released app has this too" is true: v1.4.2 has row 6 for both (trainTogether.css:1383, socialFeed.css:314).
- **The builder's 13 "new" wrapping items, traced (`own.mjs`, `wrap-base/`, `wrap-after/`)**: with the same shared workouts written into both servers, 12 of the 13 places wrap or cut on base at the same widths, too: feed title "Lower body workout" (3 rows), person line (1), own profile's name (3), "Joined December 2026" (2), @name (1), pill with three partners (2). The 13th, the picker's title "React to Hayden Heavy's Lower body workout", has 3 lines at 320 on base as well; from 344 up base has 2 lines, the branch 3, on purpose: `titleLead` from #692 breaks the title after "React to". None is from D23's own commits. wrap-check of the feed, branch against base with equal data: 0 new, 4 fixed (picker titles and the calendar legend, from #692), 1 "at more widths" (feed title at 412; my scripts had added comments there, so the count was wider).
- merge-order --pairs: no conflicting pair, whole order merges. No open branch adds a part to the feed card. Native app untouched and has its own layout: no PARITY line needed.
- Every other sentence of the pull request text I could check holds; the pictures show what they say.

## Not tested
Safari, a real phone, a workout trained together through the app (the builder did that; my partners were database rows or rewritten answers).
