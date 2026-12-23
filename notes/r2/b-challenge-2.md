# Challenge 2: the browser proposals, from the phone's side

Round 2, category B. I checked changes 1-4 and 10-12 of `b-proposal.md` and wrote none of them. Scripts, logs and pictures are in `/tmp/relay-review/b-ch2/`. `with-corrections.patch` there is the prototype plus four of my corrections, built and run: the stale colour, the picker's scroll, the pause rule and the Start dot. It also holds one trial I dropped: leave out `CachedTabPanel.tsx`. The card header rules and the ring's start size were tried by adding CSS to the running page.

**How far to trust the numbers.** Load was 35-55 all along. Timings ran in the timing lane at 4x, old and new in turn. Everything is Chromium on this machine: no iPhone, Android phone, Safari or real screen reader.

| # | Change | Verdict | In one line |
| --- | --- | --- | --- |
| 1 | Never say empty | **Change** | The flash is really gone. "Failed" can come too late or never, and five more false texts are missing from the plan |
| 2 | Faster taps | **Change** | Keep all commits, but plain CSS instead of classes. One stale colour found. **Ticking a set did not get measurably faster** |
| 3 | Picker | **Keep, two small corrections** | More than twice as fast to open, and nothing is lost |
| 4 | Rings and dots | **Change** | Two dots break with reduced motion, and the phone keeps drawing behind the workout. One rule stops that and saves far more than the change itself |
| 10 | Small photos | **Keep** | Sharp everywhere at 3x. About 29 → 2 KB per photo |
| 11 | Lighter install | **Change** | Don't take the PNG logo out of the offline set |
| 12 | Phone's copy sooner | **Build last, or drop** | No gain shown on its own |

---

## The two biggest claims, repeated

Six rounds each on `sample-heavy`, one pass at a time (one of the old build's passes stopped early). Fixed-work check: 720 and 718 ms, so both had the same machine.

| ms until the answer is on screen | Now | Prototype | Felt? |
| --- | --- | --- | --- |
| **Picker opens** | 971 (869-1,466) | **438 (337-538)** | **Yes**, no overlap |
| Letter typed in the picker, until it shows | 360 (312-504) | **124 (112-144)** | **Yes**, no overlap |
| "curl" typed, results settled (`sample-regular`, 3 rounds) | 1,534 (1,466-3,215) | **806 (698-1,137)** | **Yes** |
| Tap a weight | 276 (228-461) | 152 (121-260) | Yes, small overlap |
| Add a set | 370 (314-387) | 240 (148-358) | Probably |
| Picker closes | 890 (791-991) | 598 (535-743) | Yes |
| **Tick a set** | 409 (316-464) | 459 (271-627) | **Not shown** |
| Tick a set, 12 more in turn | 862 (660-1,087) | 749 (314-1,179) | Ranges overlap |

The proposal says tick 564 → 410. I could not repeat that. Don't promise it in the release notes.

**Where a tick's time goes now** (main thread, 7 ticks): 1,078 → 954 ms in all. Restyled elements 5,251 → 864 and style time 310 → 148 ms, as promised. But script still takes about 700 ms: the app redraws itself several times per tick.

---

## 1. Never say empty: change

**Confirmed.** Reopening `sample-regular` 7 times per build: flash 3 of 7 → 0 of 7. Home with figures 2,898 (1,379-4,002) → 2,015 ms (1,666-2,736). Layout shift 0.033 (0-0.289) → 0 (0-0.033).

**What each tab says today** (`sample-regular`, who has 43 workouts):

| State | Home | Training | Body | Social |
| --- | --- | --- | --- | --- |
| Reads fail, nothing saved | False empty | False empty | False empty + raw error | Right: message and button |
| Reads fail, after one normal opening | Right, from the phone's copy | Right | Right | Right |
| Offline, nothing saved | Full screen "Cannot connect", Try again | same | same | same |
| Offline, after one opening | Right | Right | Right | Right |
| **Server never answers, nothing saved** | **Skeleton for the whole 14 s I watched** | same | same | same |

So "with no signal" is too broad. The false texts need two things: nothing saved on the phone, **and** a server that signs you in but fails the reads. That is rare (new phone, new browser). The **flash** is what most people meet.

**Corrections**
1. **Mark each read failed in its own `catch`.** The prototype's place, after `Promise.allSettled` of all five, never comes when one read hangs: the other four then stay "waiting".
2. **Waiting needs an end.** Reads have no time limit (`api.ts` `request`). After 10 s of waiting show "Still loading" with **Try again**, and keep Start reachable. Today has the same fault, but this change makes "waiting" official.
3. **Five false texts missing from the plan:** the blank week strip, "No working sets logged yet this week.", Check-in "Not logged today", the Training calendar without trained days, and "Set up split" offered to someone who has one.
4. **Dashboard alone fails:** Home shows "Log your first session" while Training still lists the workouts. Test each read failing alone, not only all of them.
5. The blinking "Start a block" fix is right. It stays its own commit.

**A truly new account** isn't stuck: its answer is "zero workouts", which counts as known. I only read this, because the sample "new" account already had a split. The builder must check a fresh one.

---

## 2. Faster taps: change

**`:has()`: no classes needed.** The plan sets four classes by hand, and that is where it would break:

| Rule | What the class plan misses | Do this instead |
| --- | --- | --- |
| Card header, `homeLayout.css:51` | 21 places draw that header, one as a plain `div`. In the prototype 11 parts move when a card is stretched, the first by 261 px | `.home-section-content > .pulse-card > .pulse-card-header.pulse-card-header + * { margin-top: auto; }` |
| Same, `:54` | same | `… > .pulse-card-header.pulse-card-header ~ :last-child { margin-bottom: auto; }`. Leave `:47` as it is, and keep both before the `.friends-activity` rule |
| Paged notifications | nothing sets it | Drop `:has(...)` from `FollowNotifications.css:14` and `:17`. They only matter in a flex box, which the kept rule at `:9` makes |
| Tour, `appGuide.css:21` | The import question uses the same class (`ImportHistoryPrompt.tsx:23`) | The one real class: a small shared hook on `body`, used by **both** |
| Edit Home, `homeLayout.css:214` | A key press can show the focus ring without any focus event (`dialogFocus.ts`) | Keep `:has()` here. It only costs when a dialog opens |

Checked: with the two header rules, **0 of 15-21 parts moved** on Home in 8 layouts (two accounts, 390 and 690 px, normal and stretched). Restyled elements per added set 2,801 → 740, the same as with every rule removed. Opening and closing a dialog 8,259 → 5,736.

**One stale screen found, and fixed.** Two phones on one workout: phone B changes the workout type, and phone A's Home keeps the old colour (25 s, until the next set was ticked). Today it follows within seconds. `useLiveMuscleSets.ts`: add `draft.category` and `draft.workoutTypeId` to `countedKey`. With that it follows again. Add this as a test.

**Looked for and not found:** on the same phone the new type's colour is right after minimising; a set ticked on the other phone arrives. **By reading only:** kg/lb, theme, rest timer, train together and the sync conflict don't pass through anything this change remembers. The conflict question still triggers.

**Corrections**
- `activeWorkoutSync.ts`: let the hook hold **only** `conflict`, and stop returning `status` and `error`. The prototype returns them but no longer updates them: a trap for the next person. `AppWorkoutRecovery.test.tsx:466` mocks both and must change too.
- `workoutDraft.ts`: remember the parsed draft for the default storage only; some callers pass their own. Freeze it in development, since about 20 places read it.
- `WorkoutReactionControl.tsx:66` is half the fix: `useHeightAnimation` (`motionHooks.ts:224`) still measures after every draw. Give it a "content changed" key, or skip it while the panel is behind the workout.

---

## 3. Picker: keep, two corrections

| What a person could notice | Result |
| --- | --- |
| When is the **whole** list there? | About the same moment as today: 1,368 (1,210-1,436) against 1,457 ms (1,134-1,637) |
| Blank rows, wrong heights | None. Rows are simply not there yet |
| Scroll bar | Jumps once, list height 1,358 → 8,007 px |
| Fast flick | Can stop at row 16: scripted scrolling reached that end once in 7 tries, for about 0.4 s |
| Headings, focus | Same headings, focus on the same button |
| Find in page, screen reader | For about 1 s only the first 16 rows exist. After that the same |
| Finished screen | Same rows and height |

The gap at 4x is about 1 s, not the 250 ms in the text.

**Corrections**
1. **Typing after scrolling makes the old list jump.** The scroll to the top follows the typed text, the results follow later. For 0.3-0.9 s you see the old list from its top. Use `query` instead of `search` in the effect at `ExercisePicker.tsx:252`. Tried: the old list now stays put until the results come.
2. Draw all rows on the first touch, scroll, key or letter. The plan says so; the prototype doesn't.
3. `RefObject<any>` needs a real type.

Tests: choose, unchoose, favourite, machine, a letter typed in the first moment, and create from a search.

---

## 4. Rings and dots: change

**Broken in the prototype: reduced motion.** Both dots become large solid discs. The new `::before` is a full disc in its resting state, and reduced motion ends the animation there. See `shots/s-fix2.png` (old, prototype, fixed) and `shots/s-dots.png`.
- Fix: `opacity: 0` as the resting state of `.app-tab-start .live-dot::before` and `.presence-dot.workout::before`. Tried on the Start dot: looks like today again. Test with the phone's setting **and** Relay's own.

**"Nothing needs pausing when hidden" is wrong.** It counted the main thread only. All of the browser's processor time, 5 s idle, not slowed, 3 rounds:

| ms per 5 s | Now | Prototype | With one more rule |
| --- | --- | --- | --- |
| Home, ring on screen | 5,000 | 4,630 | - |
| Home, only one of ring and dot running | 4,270-5,050 | 3,320-3,800 | - |
| **Workout open, covering Home** | 5,180 (5,050-5,540) | 4,390 (4,110-4,440) | **420 (400-490)** |

The main thread did drop (700-1,370 → 170-330 ms). But the drawing goes on 60 times a second, also **behind the workout, where nobody sees it, for the whole session**. This machine draws with the processor; a phone uses its graphics chip, so the size will differ there. The endless drawing will not.

**Add to `pulse.css`:**

```css
[inert] .calendar-today-ripple::before,
[inert] .live-dot::before,
[inert] .presence-dot::before { animation-play-state: paused; }
```

Home and the tab bar are already `inert` under the workout. Checked in the build: paused when it opens, running again after minimising. Name only these loops, never `[inert] *`: some closing animations run on inert parts.

**Look, frame by frame**
- 390 px: practically the same.
- **Open foldable (690 px): lopsided.** The ripple starts at the top and bottom, the sides come late. At 320 px it starts already wide. The fixed 0.78 and 0.87 fit one tile size only. Set the start from the measured size: width / (width + 14) and height / (height + 14). Tried at 690: even on all sides (`shots/s-fix.png`).
- The Start dot's ripple starts at 1.4 times the dot. Use `scale(0.36)`, not 0.52.
- Today without a ring: keep `--live-color` when converting it.

**Missed loop:** `rest-done-pulse` (`pulse.css:5048`, `:5059`), the bell after a rest, animates a shadow until you dismiss it, in the middle of a workout. Convert it the same way.

**Say in the PR:** "less work", not "a cooler phone". Nobody measured heat or battery.

---

## 10. Small photos: keep

At 3x every small face I opened fits the 192 px copy: 27 px header, 31-32 px notifications, 38 px rows, 43 px Collection tiles, 52 px feed. Of those, only the notifications ask for the 512 copy today: 29 → 2 KB for that photo.

- Sizes in **`rem`**, so larger text still gets a sharp photo.
- 4.5rem at 3x is 216 px and correctly takes the 512 copy. Leave it.
- I did not open reactions, comments, the lift comparison or the QR code with photos. Check each: they use the same `profile-avatar` class.

## 11. Lighter install: change

- **The logo PNG must stay in the offline set.** `workoutCard.ts:17` fetches it for the share card and refuses anything but PNG. Without it, sharing a card offline stops working.
- **`icon-192.png` too:** the import screen and notifications use it. With `includeManifestIcons: false` it must be added to `globPatterns` by name.
- The 512 px and maskable icons can go. By reading: the phone fetches those itself when you install, and Relay's own screens don't use them. Not tested on a phone.
- The sign-in page can use the WebP logo.

That leaves less than the promised 480 KB: the 81 KB logo stays. Measure the rest again.

## 12. Phone's copy sooner: build last, or drop

- Reading waiting check-ins first and the copy second is safe. I followed the sync: it writes the copy before it clears the queue.
- `ownRecord` must not **create** a key: `currentDeviceKey()` makes one when none exists. Only fetch early when one is there.
- No new jump in my 7 reopenings, but that build also held change 1.
- Measure it alone, 9 rounds each. If the ranges overlap, drop it.

---

## What a slow phone still suffers from

| What | Known figure at 4x | Proposed by anyone? |
| --- | --- | --- |
| **Ticking a set**: the app redraws itself about 6 times, every exercise card each time | 0.4-0.9 s, script about 700 ms | **No.** The cards (`WorkoutLoggerScreen.tsx:2824`) get 21 new values per pass |
| Starting a workout | 721 → 750 ms: no change here either | No |
| Finishing | 1.1-1.5 s (`b-browser`) | Features 4 changes the popup, not the wait |
| Waiting without end on a hanging connection | over 14 s | Correction 2 in change 1 |
| Loops drawing behind the workout | above | Correction in change 4 |

**Tried and dropped:** letting Home behind the workout redraw at low priority. 16 ticks each: 576 → 568 ms. Nothing gained.

**For the next release, not now:** remember the exercise cards. It needs stable handlers across a 4,000-line file that three experience changes are rewriting. After those, it's the one step left that could make ticking faster.

---

## Order with the experience proposal

| File | Order | Why |
| --- | --- | --- |
| `App.tsx` | C3 from `CHANGES.md` (being built) → performance 1 → experience 3 → 13 → the rest of 9 | Loading and Back sit far apart, so build side by side and rebase. 9 redraws the states 1 creates |
| `ExercisePicker.tsx` | **Performance 3 → experience 5's picker part** | 3 moves the whole row into a new component. 5 edits that row. The proposal's "either" would mean doing 5 twice |
| `WorkoutLoggerScreen.tsx` | Experience 1 → 2 and 4 → 18 | No browser change touches it |
| `LiveWorkoutSheet.tsx` | Experience 3 only | My pause rule needs only the `inert` that is already there |
| `pulse.css` | Any | 4 is at `:815` and `:1894-1981`, the others at 1863, 4155, 5224. Look at coming days again after both |
| `homeLayout.css` | C1, performance 2, experience 6: any | Three separate places |
| `FollowNotifications.*` | Performance 2 → experience 5 | Two deletions first |
| `WorkoutReactionControl.tsx` | Performance 2 → experience 12 | 12 must not add the measuring hook back |

**Browser changes themselves:** 4, 3 and 2 side by side now. 1 after C3. Then 10 and 11, then 12 if it earns it.

---

## What I ran and what I did not

- **Ran:** everything in the tables, at 390 px unless said, mostly in the light theme. In my build: `CachedTabPanel` and `ExercisePicker` tests (15 pass).
- **Partly:** the tour, import question and Edit Home with a keyboard were judged from the code. So were find in page and the screen reader, beyond counting what is in the page.
- **Not run:** the full suites, 10 and 11 as built changes, a real sign-up, dark theme for the ring fix, the native app. Anything about phones is a suggestion, not tested on Android or iOS.
