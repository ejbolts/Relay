# Notes for A17 (exercise pages, cardio, Body), from the builder of A8 and A16

Problems in `/tmp/relay-review/r1/a-wrap.md`: 8, 10, 15, 16, 23, 26, 27, 28, 33, 38, 45. Line numbers there are from round 1; search by class name.

**Already done in A16 (`feature/profiles-in-one-piece`), do not redo**
- 38, right side: the last date of every `TrendChart` ends inside the chart (`PulseCharts.tsx`, x-axis ticks). Left: "3,100,000" runs past the left edge, because `PAD.left` is a fixed 40 px in `PulseCharts.tsx` and `SERIES_LEFT` depends on it.
- The goal label over the line (`goalLabelPlacement` in `chartLayout.ts`). The app imports this file: run mobile typecheck and Jest if you touch it.
- `liftComparison.css`: Head to head and the lift picker. 27 (friends' lifts, `.lift-leaderboard li`) is in the same file, further up, and still open.

**Pieces you can reuse**
- `WholeParts.tsx` keeps the parts between " · " whole. Copy it, its test and the `.whole-part` block in `pulse.css` unchanged and to the same place: then A8, A16 and A17 merge cleanly.
- Names: `-webkit-line-clamp: 2` with `overflow-wrap: break-word`. Short headings: `text-wrap: balance`.
- Tiles that take a new row by themselves, without a media query: `display: flex; flex-wrap: wrap`, tiles `flex: 1 1 0; min-width: max-content` (Time trained in `sharing.css`). Equal widths while all fit. At `max-width: 19rem` add `flex-basis: max-content; min-width: 0`, or a lone tile runs past the card at 200% text.

**Traps**
- Media queries here are in rem, so 150% and 200% text trigger the phone rules at larger widths. Test text size with Chromium's `--blink-settings=defaultFontSize=24` or `32`, not with zoom.
- A phone rule must stand after its base rule in the file; several older ones never applied for that reason.
- Old rules in `styles.css` such as `.history-card-summary span` style every span below them. A new span inside a card needs `color: inherit` and `font: inherit`.
- Reduced motion gives every style a 0.01 ms transition, `left`, `width` and `max-width` too. Anything measured on a resize is then a few frames old. Watch sizes with a ResizeObserver, on the element itself and its parents. Never wait a fixed number of frames.
- A media query set too wide makes cards taller where nothing was broken. Measure heights at 390 and 440 px against the base; the review looks for that.
- The weekly review pop-up opens by itself and covers pictures: call `clearDialogs` before each one.
- The wrapping check's `menu` step presses the button by itself. If it lists something only at every second width, it is a real timing fault.
- `cd` in a chain and `&&`-less commits: I once committed a failing test. Run the test before the commit command.

**Neighbours in the same files:** `CardioScreen.tsx` is also changed by A8 and A13, `CardioGoalCard.tsx` by A8, `pulse.css` by A3, A8, A13 and A16, `styles.css` and `lightMode.css` by A3 and A13. Check with `git merge-tree --write-tree HEAD origin/<branch>`.

**Tools:** `/tmp/relay-review/profile-wraps/`: `run.sh <port> <state> screen:account:widths` (wrapping runs), `cmp3.py before:after` (what is new), `lst.py <run>` (grouped list), `sheet.py` (pictures side by side), `goal.mjs` (goal label by width).
