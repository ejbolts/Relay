## Recheck of 52b70f86

**Verdict: merge.** Findings 1 to 6 below are fixed (7 stays as it is), nothing new to fix. Finding 9 is answered by the new rule for Eight, Twelve and Twenty Seasons; 8 now concerns Four Seasons only. The review below is about ab86b9a7.

- **Double tap:** 320 tries at 120 to 480 ms in all four lists (own and friend's, borders and badges) at 390x844 and 320x568: 126 second taps landed on the details within 500 ms, none did anything.
  `dbl3.mjs` on today's busy machine only managed gaps of 425 to 1329 ms. The photo opened three times, at 697 ms and more: past the guard, so two separate taps.
- **A deliberate tap** on "Wear border" about 0.6 s after choosing works. It was ignored three times (626 and 647 ms, and 1347 ms while the machine was overloaded), probably because the slide had started late: in a timed run it only came to rest at 643 ms. Not a reason to wait; on a phone that draws at normal speed the slide ends well before 0.5 s (not measured on one).
- **Swipes:** the three cases that were stuck (320x568, 150 %) now put the details away one swipe after their end.
- **The new seasons rule, own tests, all passed:** dates equal a plain count on 25 random histories. The date stays while 24 months are left; with the 24th gone, the warning names the border, it goes, the worn one comes off, and a new day earns it again.
- **Eight and Twelve without Four** (real rows, eight months a year): the tile shows Twelve with dots 2 and 3 filled, I and IV are locked, Four keeps its own streak, Twenty shows 40 / 60, no popups. The weekly review names Twenty next. No other family can have such a gap, so its fix changes nothing there.
- **Four Seasons:** 17 sample accounts, base to now: nothing lost or moved, still worn; every border and date equals ab86b9a7.
- **Nothing broken:** level buttons at least 44 px and "Wear border" on one line at 320, 344, 384, 402 px with 100, 150, 200 %; the list stays put; no console errors. The builder's rollback sentence is now right.
- **Not run again:** speed, keyboard, landscape, desktop, Safari, the native app. No edit that moves a workout to another month was tried.

**Final pictures** (`/tmp/relay-review/media/rewards-years/`): the list at the end of this file, all final. I looked at the "after" ones of 1 to 5 and Iron Lady; the emblem sheet and the popup are older but show nothing that changed. The Autumn example is gone, as asked.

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
