# Review of C6, rewards for years (`feature/rewards-for-years`, ab86b9a7)

**Verdict: merge after fixes:** finding 1 (must), 2 and 3 (should). The awards, numbers, dates and art held up.
Reviewed 312e8297...ab86b9a7, run whole against the base, Chromium only.

## Findings

1. **Must-fix: a double tap can change the border you wear.** Scroll the list and tap a tile in its upper third twice, 250 ms apart: the details slide under the finger and take the second tap.
   390x844, four places tried: Balanced Build replaced the worn Old Guard, Iron Lady opened the profile photo full screen, two did nothing. On the base the tile stays under the finger.
   Fix: details take no taps until they are at rest (about 400 ms), with a test. `CollectionScroll.tsx` `choose`; script `dbl.mjs`.
2. **Should-fix: tall details can stop passing swipes on.** At 320x568 with 150 % text (Squat Club, Hundred Days, workouts), swiping up on details at their end never moves the list or puts them away. 5K Pace, and 175 and 200 %, work.
   Cause: the content is 449.125 px high and Chrome keeps the fraction; a whole-pixel height cured it. Way out today: swipe down. `inner4.mjs`, `inner5.mjs`.
3. **Should-fix, PR text:** after a rollback the new levels come back with the next update, but a worn one does not: the old server clears it (tried with Living Legend). Earlier new borders have the same limit, so only say it.
4. **Optional:** level buttons are at least 44 px wide only at normal text: 40 px at 150 % and 36 px at 200 % (320 px, six levels). Use `min(0.5rem, 8px)` for the row's sides, or correct the claim.
5. **Optional:** "Wear border" takes two lines at 320 px (base too) and at 384-402 px with 150 % text.
6. **Optional:** the slide animates `top`. At a quarter of the processor speed the longest frame after a far choice was 217 and 250 ms, base 167 and 233. `translate` would avoid layout.
7. **Optional:** at 320x568 the focused tile is fully under its details after Enter, until Tab.
8. **C2, wording:** "two missed in any twelve" is checked for twelve months ending in a trained month, so three can fall in one twelve. Generous and apparently deliberate, but hard to narrow after release.
9. **For the owner:** a third month off in twelve (operation, baby) restarts Twenty Seasons, even after 59 months. Rest days, two-week holidays and short illness are safe.

## Tested and fine

- **Nothing lost:** 17 sample accounts read by base, C6, base, C6: no border or badge lost, no date moved, Four Seasons still worn as level I. No sample account has pins; C6 doesn't touch them (code).
- **Release day:** 10 accounts by API: one more popup for `sample-edge` (Moonshot), none for `sample-heavy`. No feed posts (code). I did not click through the popup.
- **Numbers, own tests:** 499/500 workouts; the delete warning; Autumn's listing and edges into 2028; seasons against a plain count on 400 random histories (as in 8). Time zones and a large import: not run; no new code there.
- **Interface:** own at 320, 360, 390, 440 with 100, 150, 200 % text; friend's in dark at 320, 360, 390; level row at 18 widths: one row, nothing sideways, no lone numeral, the list stays put. Landscape 844x390: list 227 px (base 20). Desktop, reduced motion, keyboard, Escape: fine.
- **Speed** (timing lane, three rounds, C2 / C6, median processor ms): five-year account 235, 225, 213 / 240, 238, 205; first read 1851, 1779, 1192 / 1563, 1432, 1506; three-month account equal. Scrolling as on the base.
- **Art:** feed, friends row, profile, tiles, light and dark: reads well. Closest at 40 px: Four and Eight Seasons, Moonshot and Million Kilo. Acceptable.
- **Rules:** release bullet, PARITY, additive API, no weakened test. Three test files: 35 passed.
- **Not run:** Safari, the native app, older clients (code only: plain photo, sixth level shows "6").

## Pictures (`/tmp/relay-review/media/rewards-years/`)

Three compared with today's build: they match.

1. `collection-workouts-before-390x844.png` / `-after-`
2. `collection-seasons-before-dark-390x844.png` / `-after-dark-`
3. `collection-scrolled-before-320x568.png` / `-after-` (retake if 5 is done)
4. `collection-far-choice-before-390x844.png` / `-after-`
5. `collection-top-text-150-before-360x780.png` / `-after-`
6. `emblems-new-beside-existing-light-dark.png`, `collection-iron-lady-after-390x844.png`, `popup-moonshot-after-390x844.png`

**Retake or leave out:** `collection-autumn-example-after-*` shows an earned Autumn 2027 beside "Christmas 2026, 8d", which can't happen.

Scripts and screenshots: `/tmp/relay-review/review-rewards-years/`. Servers stopped.
