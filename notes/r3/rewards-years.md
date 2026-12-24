# C6. An Autumn season and seven levels for long-time members

Branch `feature/rewards-for-years`, folder `/home/user/wt/rewards-years`, head **ab86b9a7**, pushed. Stacked on C2 `feature/rewards-allow-rest` (312e8297 merged in, PR #686). No PR opened.

## What changed

| Family | New level | Asks for | Rarity |
| --- | --- | --- | --- |
| Workouts (now six levels) | Old Guard | 500 workouts | Epic |
| | Living Legend | 1,000 workouts | Legendary |
| Tonnes (now four) | Moonshot | 3,000 tonnes, about the weight of a moon rocket | Epic |
| | Iron Lady | 7,300 tonnes, all the iron in the Eiffel Tower | Legendary |
| Seasons (new family, starts with the existing Four Seasons) | Eight Seasons | 24 months of 4+ training days, up to two missed in any twelve | Epic |
| | Twelve Seasons | 36 such months | Legendary |
| | Twenty Seasons | 60 such months | Legendary |
| Events | Autumn (each year) | **24 training days between 1 March and 31 May** | Common |

- **Autumn** starts with 2027 and is listed from 30 January 2027. Autumn 2026 is never offered. The text gives the dates ("Train on 24 days between 1 Mar and 31 May 2027"), so what to do is clear in the
  northern half too, where the name is wrong, as Winter's already is. Summer stays out: it was removed on purpose (commit a0717a38).
- **Art** in the existing system, no new kind of movement. Two to six versions of each were drawn and compared (`/tmp/relay-review/rewards-years/art/o1.png` to `o5.png`):
  Old Guard a castle keep with a white plume, so it does not read as Veteran; Living Legend a star in laurel; Moonshot a rocket with icy sides, so it does not read as Million Kilo Club;
  Iron Lady the Eiffel Tower; the seasons one coloured arc per season trained; Autumn a maple leaf and fallen leaves. Four Seasons gets "I" on its banner and dark lines between its colours.
- **Level buttons** (web, own and friend's Collection, borders and badges): one row across the top of the details, every button at least 44 x 44 (before 35 x 32, wrapping at 330-375 and 370-410). CSS only.
- **Tile names:** the numeral stays with its name ("Bench / Club III"). "Cardiomaniac" is too long for its tile, so it may break as "Cardio-maniac I"; screen readers still hear the whole word.
- Release bullet after "Friends' collections" (both files) and a line in `mobile/PARITY.md` after "Christmas border lights".

## The details scroll with the list (added after ee63a576)

Same for your borders, your badges, a friend's borders and a friend's badges (`CollectionScroll.tsx`).

**Two layouts compared** in `/tmp/relay-review/rewards-years/layouts/compare-*.png` (320 at 100 and 200 %, 360 at 150 %, 390 at 100 %): capped details miss the target in 7 of 9 cases (17 to 42 % of the height for the list) and cut
the picture and text in half. Picked: details scroll away, only the title and the tabs stay. The level row goes with the details, as it belongs to them.

**Choosing a border further down:** its details slide down over the list; the list does not move, so the chosen border stays where the finger was. Moving the list more than 8 px, either way, puts them away. If the new details are taller
or shorter, the scroll is corrected in the same step. Details taller than the room scroll by themselves. A chosen border near the top can lie under its details until the list is moved.

| Seen of the list after a scroll (target 45 % or 3 rows) | 100 % | 150 % | 200 % |
| --- | --- | --- | --- |
| 320x568 | 71 % | 65 % | 51 % |
| 360x780 | 79 % | 74 % | 65 % |
| 390x844 | 81 % | 77 % | 70 % |

Your borders. At ee63a576 it was 7, 41 and 50 % at 100 % text, and nothing or nearly nothing at larger text. Your badges and a friend's two lists: at least 51 % everywhere. In all 36 cases the details were shown and the chosen tile moved by 0 or 1 px,
except twice for badges at 390x844, 100 % (10 and 6 px, where the whole list nearly fits). Text size was simulated by the page's root size. Measured before the last code commit, which only switches off transitions.

- **Keyboard and screen reader:** the order in the page is unchanged (tabs, pins, levels, buttons, list). Tabbing to the next border puts the details away, so the focus is never under them. Checked with real key presses and taps, own and friend's.
- **Larger text, found on the way** (all on the base too): the Badges tab, the details' text and "Wear border" ran off the right edge at 150 %. Now the count goes under its word, the text goes under the picture, and paddings,
  close button (44 px) and pictures keep their size. The fourth pinned place wraps instead of leaving the edge. Unchanged at 100 %.
- **Reduced motion:** no slide. A first version moved the list by 32 px there; fixed (2a763110) and checked again.
- `mobile/PARITY.md`: the app already scrolls its details with the list, but goes back to the top on each choice (read in its code, not run).

## Earned borders are kept

No requirement of an existing border changed here (Four Seasons' new rule belongs to C2). It only becomes level I of a family.

- 160 random accounts written by the base code, read by this branch: **0 lost, 0 dates moved, 0 taken off a photo**. A second read, and one a year later, kept every date.
- The 17 sample accounts, base and mine side by side on fresh servers: 0 lost, 0 moved, same worn border, badges and other borders identical.
- **Dates are the real ones.** Counted from the raw rows, without the app's code, for `sample-heavy`: 500th workout 25 May 2023, 1,000th 15 Dec 2024, 3,000 t 30 Jul 2023, 7,300 t 21 Aug 2025: the same days the app shows.

## Release day

- Only levels reached in the last 30 days pop up; older ones are in the Collection with their date, silently. In the app: `sample-heavy` gets nine borders at once with C2 and C6 and **no** popup.
  `sample-edge` reached Moonshot this week: it comes first, "1 of 5", with Whale Lifter and Million Kilo Club named under it.
- 16 of the 17 sample accounts get the same number of popups as before, `sample-edge` one more (12 instead of 11, shown in five steps).
- So a long-time member learns of older ones only from What's new or the Collection. That is the existing rule; a one-time "you already have these" would be an idea for later.

## Checks

| Check | Result |
| --- | --- |
| pytest, 10 border, badge and collection files (last backend change is before the merge) | 194 passed |
| `ruff check backend`, `ruff format --check backend` | clean |
| Vitest, 12 collection, popup, label and release files, after the merge | 132 passed |
| `npm run build` (with tsc), eslint and prettier on the changed files | clean; `mobile/PARITY.md` fails prettier, as it did before my change |
| mobile typecheck; Jest `collection.test.tsx`, after the merge | clean; 13 passed. It failed once under heavy load earlier (302 s run), then passed twice |
| 23 sizes, 320x568 to 1440x900, `sample-heavy` light (row 8 px lower than now); final build at 320, 344, 360, 390, 440, heavy, regular and new | one row, narrowest button 44, no lone numeral, nothing sideways, no console errors |
| Looked at | light, dark, OLED, Stained light and dark; friend's view; badges; popup |
| Reduced motion | system setting: only the two slow fades every Epic and Legendary border already has, no movement. The app's own setting: none. Compared with Veteran, Iron Legion, Four Seasons and Million Kilo Club on the base |
| After the scrolling change: Vitest, 10 collection and profile files (8 new tests); tsc, eslint, prettier, build | 122 passed; clean |
| After it: wrap check, `collection` only, 6 widths, 4 accounts | 3 "new" (all "Cardio-maniac", on purpose), 9 fixed, 3 at fewer widths |
| Before it: wrap check, `collection` and `friend-profile`, 6 widths, 4 accounts | 9 "new", 12 fixed, 15 at fewer widths (below) |

**Wrap check, the nine rows:** four are "Cardio-maniac" breaking on purpose, instead of sticking 6 px out of its tile with the numeral alone. Four are `sample-edge`'s unfinished-workout question, not part of this change.
One ("2027" under a requirement at 344) is a false alarm: the numeral belongs to a tile scrolled out of view under the details; in the run before, it was another tile at another width. One state was not reached (`sample-edge`, five levels).

**Speed**, timing lane, one pair, C2 / this, median of 12, processor ms: five-year account: unlock check 247 / 252, Collection after it 35 / 35, delete warning 539 / 626 (ranges 450-816 / 436-676 overlap);
three-month account 26 / 27, 10 / 10, 51 / 49. The very first read after the update, measured once: 1,376 / 1,672 on the five-year account, 73 / 68 on the other. No migration.

## Pacing

`/tmp/relay-review/r3/pacing.md`, ready for REWARDS.md. The longest wait shrinks for all eight simulated people (423 to 224 days for the first, 195 to 112 for the runner).
**It stays long for four of them:** one wait of 224 to 264 days in year four or five.

## Known gaps

- The scrolling was checked in Chromium only, with taps, wheel and keys. Safari on an iPhone, with its bounce at the ends, was not run.
- `sample-edge` was checked in the Collection only through the wrap check and the API, as its unfinished workout asks first.
- The Autumn picture is an example: the border was put into the server's answer, as it does not exist before 2027.
- Installed native apps show a new border with name, requirement and progress around a plain photo until they are updated. Seen in the old **web** build with the new server's answer, which draws from the same file. The native app was not run.

## Pictures for the pull request

In `/tmp/relay-review/media/rewards-years/`, sample data only:

1. `emblems-new-beside-existing-light-dark.png` (all new art beside existing, at 88, 56 and 40 px)
2. `collection-workouts-before-390x844.png` and `collection-workouts-after-390x844.png`; after also at `-360x780` and `-440x956`
3. `collection-seasons-after-dark-390x844.png`
4. `collection-iron-lady-after-390x844.png`
5. `popup-moonshot-after-390x844.png`
6. `collection-autumn-example-after-390x844.png` (say that it is an example)
7. `collection-scrolled-before-320x568.png` and `-after-`: the list on the smallest phone
8. `collection-far-choice-before-390x844.png` and `-after-`: a border chosen further down (also dark, 360x780, 440x956, 320x568)
9. `collection-far-choice-text-150-before-360x780.png` and `-after-`; `collection-top-text-150-before-360x780.png` and `-after-`: larger text

46 pictures are new (`collection-scrolled-*`, `collection-far-choice-*`, `collection-top-text-150-*`). "Before" is the base, so it shows Four Seasons where "after" shows Twenty. The earlier ones still match: six were taken again and two of them compared by eye.

## Draft PR text

**What changed and why**
Someone who trains for years ran out of rewards: in a five-year simulation, one person training three times a week waited 423 days for the next. Seven levels now continue three families: Old Guard and Living Legend
(500 and 1,000 workouts), Moonshot and Iron Lady (3,000 and 7,300 tonnes), Eight, Twelve and Twenty Seasons (two, three and five years). An Autumn border runs from 1 March to 31 May each year, first in 2027.
The level buttons sit on one row that fits six at 320 px, each at least 44 x 44, and a level's numeral no longer stands alone under its name.
The details above the list now scroll with it, so the list gets at least half the screen on every phone size and at up to 200% text (before, a long requirement left little or nothing). Choosing a border or badge further down
brings its details down over the list without moving it; scrolling puts them away. With larger text nothing runs off the edge any more.

**Earned borders are kept.** No existing requirement changes. Four Seasons becomes the first level of its family and keeps its holders and dates. People who passed a new level long ago have it with the day they reached it.

**How it was verified and how to try it**
160 random accounts and 17 sample accounts read by the old and the new code: none lost a border or a date. New tests for each level, the dates, the popup and the first Autumn. Open Profile > Collection and tap the workouts border:
six levels, one row. With years of history, Old Guard shows the day of the 500th workout.

**Risks**
The simulated wait still reaches 224 to 264 days once for four of eight people. The new scrolling was checked in Chromium, not on an iPhone. The first read after the update is a little slower on long histories.
Rolling the server back hides the new levels; they come back with the next update.

**Android and iOS**
The app draws the same art from the shared file, so it needs an app update; until then these borders show around a plain photo (recorded in `mobile/PARITY.md`). Not tested on a device.

Platforms: both (the level row, tile names and scrolling are web only; the app has its own, difference recorded in `mobile/PARITY.md`)

## Files and commands

`backend/app/profile_borders.py`, `backend/tests/test_border_long_term.py` (new), `backend/tests/test_profile_borders.py`, `frontend/src/profileBorderShapes.tsx`, `profileBorders.css`, `profileBorderProgress.ts` (`tileName`),
`CollectionScroll.tsx` and its test (new), `CollectionTiers.tsx`, `ProfileBorderPicker.tsx`, `ProfileBadgeCollection.tsx`, `SharedCollectionDialog.tsx`, `profileBadges.css` and two test files, `frontend/release.json`, `docs/RELEASE-NOTES.md`, `mobile/PARITY.md`.

Scripts in `/tmp/relay-review/rewards-years/`: `look.mjs` (sizes and themes), `layouts.mjs` (room and place, 9 cases), `behave.mjs` (taps, keys), `shots.mjs`, `extras.mjs`, `motion.mjs`, `popup.mjs`, `room.mjs`, `badges.mjs`, `api.py` and `api.log`, `dates.py`, `tonnes.py`, `turns.py` and `turns.log`, `holders/`, `sim/`, `wrap/wrap.md`.
Servers stopped. Commands are in `handover-rewards-years.md`.
