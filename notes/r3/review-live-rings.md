# Review of B4, `feature/lighter-live-rings` (05b47038)

**Verdict: merge.** No code change required. Add one sentence to the PR text first (finding 1).

## Findings

1. **Should-fix, PR text only: reopening a minimised workout starts later on this machine.** Tap on Start to the sheet's first frame, `sample-heavy`, timing lane, medians base -> new in five runs: 86 -> 220, 88 -> 138, 155 -> 256, 87 -> 135, 94 -> 161 ms. The main thread does the same work (75 and 76 ms), so the tap waits. Without the pause rule it is still 241; with the loops off, 116. Likely because the loops are drawn on the processor here; not proven, and not measured on a phone. The report leaves this out. Minimising is no slower.
2. **Optional: `OutlineRipple.tsx` can do without measuring.** `container-type: size` on `.outline-ripple`, and `--ripple-start: tan(atan2(100cqw - 1px, 100cqw + 2 * var(--ripple-reach)))` (same with `cqh`) on its `::before`, gave the same size within 0.007 at four widths in Chromium. It saves the observer and its test, but could not be tried in Safari, so keeping the measured version is reasonable.
3. **Optional: rings stand still while the workout is dragged down and held** (`drag.png`). Home shows but is still inert. On the base they move. They carry on after letting go.
4. **Report wording:** "even on all four sides" is not always so in the phone simulation: up to about 1 px off sideways (week strip at 440, 690 and 1440, calendar at 390 and 440). With a real device scale, tried at 390 and 440, both builds are within about one device pixel.
5. **Older bug, same on the base:** in light mode the tab bar's bell is white on pale blue (`lightMode.css:279` wins over `.ringing`). Worth its own task.

## The claim holds
Own script, ms per 5 s, medians; two runs for heavy, one for regular:

| | browser, base | new | main thread, base | new |
| --- | --- | --- | --- | --- |
| Workout open, heavy | 1,620 / 4,410 | 190 / 100 | 867 / 1,660 | 181 / 74 |
| Workout open, regular | 4,270 | 90 | 1,492 | 53 |
| Home, heavy | 4,750 / 5,000 | 4,260 / 4,370 | 841 / 726 | 178 / 75 |
| Home, regular | 5,250 | 4,430 | 805 | 64 |

With a friend training live the base costs more than reported, so "1,590 to 90" is careful. Home as a whole falls 10 to 16 %.

## Checked and fine
- **Look:** stepped frames of both builds: week ring, calendar and live dot at 320, 344, 360, 390, 440, 690, 1440 px, density 1, 1.5, 2.6 and 3, light, dark, OLED, both Stained looks (not every combination); rest pulse and friend's dots at 390. Same timing, reach and colours; nothing clipped or covering the day. Early on the new band is a full halo where the base shows a thin line with a gap.
- **Reduced motion:** the rest bell has no loop left and keeps its shadow; the other loops I only read in the CSS.
- **Pause rule:** week card (also five fast flips), Edit Home, tabs, notifications, settings, split, profile, open and minimise repeatedly, drag, reload, rotate, simulated freeze and wake, signed out by removing the cookie and in again. Nothing stuck; loops resume where they stopped. They run on behind dialogs, as reported. Profile borders: only with border art put on the page, not a real member's.
- **Rest pulse:** as strong as before. Ticking a set while it rang stopped it; it rang again after that rest, and on the tab bar after minimising.
- **Safari, read only, not run:** `-webkit-mask` with `xor`, then `mask` with `exclude`, as the ring already uses; both survive the build. Without masks the day would be covered, as it already would today.
- **Tests:** 35 pass in four files. With the old `pulse.css` all three `endlessMotion` tests fail; dropping one loop from the pause rule fails one. Lint and formatting clean.
- **Rules:** release bullet accurate; `mobile/PARITY.md` already says the app's ring stays still. No conflict with other feature branches. About +1.6 KB before compression.
- Not tested: a GPU, Safari, Firefox, 200 % text.

## Pictures for the pull request
`/tmp/relay-review/media/live-rings/`, looked at, sample data only: `home-rings-after.gif`, `home-week-ring-before-390x844.png`, `home-week-ring-after-390x844.png`, `workout-rest-done-before-390x844.png`, `workout-rest-done-after-390x844.png`. Skip `home-rings-before.gif`: a focus box around Start in its first frame.

Ports 8291-8292 were taken by another reviewer; I used 8591-8592, both stopped. Evidence: `/tmp/relay-review/rev-live-rings/`.
