# Changes

What this review decided to change, why, and where each change stands. Every entry was proposed by one agent, attacked
by two others and decided by the lead. Findings are in [`FINDINGS.md`](FINDINGS.md), ideas that were not built in
[`BACKLOG.md`](BACKLOG.md), the reward system's design in [`REWARDS.md`](REWARDS.md), and what an outside reviewer found
in the pull requests in [`OUTSIDE-REVIEW.md`](OUTSIDE-REVIEW.md).

Every pull request goes into `develop` for the pending 1.5.0 release and can be merged on its own unless its entry names
another one to merge first.

**Status:** planned, building, in review, pull request open, or not done (with the reason).

## Set by the owner

### S1. A two-step Create account

- **Change:** Ask for the invite code and profile name first, then a suggested username and a password.
- **Why:** Name and username sat side by side and looked like the same question asked twice, with their explanations
  hidden behind "?" buttons.
- **Plan:** A form in two steps with a live preview of how friends will see you, a suggested username that is always
  free and follows today's rules, errors beside their field, and one new limited check on the server
  (`POST /api/auth/signup-check`) that needs a valid invite code and never uses it up.
- **Done when:** A new person can finish both steps at every phone size, with the keyboard open, and every case in the
  owner's list has been tried and captured.
- **Status:** Pull request open: [#677](https://github.com/ejbolts/Relay/pull/677). Three independent reviews.

## A. Experience

### A1. Removing an exercise never loses training

- **Change:** Taking one exercise out of a superset leaves a workout that still saves, and "Remove exercise" can be
  undone.
- **Why:** After removing one of two paired exercises, Finish shows "Workout finished" and then the server refuses the
  workout, every time you try again. Removing an exercise also deletes its logged sets without a question or an undo.
- **Plan:** A superset of one stops being a superset, on the phone and, before anything is compared or stored, in the
  server's checks, which also rescues installed older apps and workouts already waiting. Undo puts back only the removed
  exercise and keeps everything logged since. A question comes first only when sets were ticked.
- **Done when:** The saved workout survives removal from pairs and groups of three, a repeated send after a lost answer,
  and an edit of an old workout, online and offline.
- **Status:** Pull request open: [#688](https://github.com/ejbolts/Relay/pull/688).

### A2. Lighter sets keep their own weight

- **Change:** You did 40, 35, 35 last time: next time shows 40, 35, 35 instead of 40, 40, 40.
- **Why:** Lighter back-off sets came back at the top weight, and ticking a set wrote its numbers over the next one, so a
  plan of 10, 6, 6 reps became 10, 10, 6.
- **Plan:** No percentage. A set takes the target weight only if the same set was at that day's heaviest weight last time,
  otherwise it keeps its own weight and reps. Ticking passes new numbers on only between sets that were suggested the
  same. Shared rule, so both apps gain.
- **Done when:** 14 kinds of session (straight, back-off, ramp, drop set, pounds, one bad day) start as expected, and
  "+2.5 kg on the first of three equal sets" still moves all three.
- **Status:** Pull request open: [#684](https://github.com/ejbolts/Relay/pull/684).

### A3. A set row you can hit

- **Change:** The tick, weight and reps fill the row, done sets look done, and a second tap by accident no longer unticks
  a set or, in a superset, ticks another one.
- **Why:** On a phone the tick was 36 px and the reps box 47 x 36. Ticking opened a line that moved the next rows by up to
  26 px under the thumb, and a double tap unticked the set, 5 times out of 5.
- **Plan:** The layout with the drag handle kept (three were compared). The body-weight line moves under the last set and
  names the set it is about. The plate button moves to the column heads, which keeps "Back Squat" on one line at 360 px.
  Names for screen readers use the number you see.
- **Done when:** Every control is measured at 320 to 440 px, no row moves on a tick, and ticking a set is not slower.
  "− 2.5" and "+ 2.5" buttons were built too and taken out again: the owner finds them unnecessary.
- **Status:** Pull request open: [#695](https://github.com/ejbolts/Relay/pull/695).

### A4. Back closes the open menu first

- **Change:** Back and Escape close the menu that is open. They no longer minimise the whole workout.
- **Why:** With a menu open in a workout, Back put the workout away. Every way was tried and all did it.
- **Plan:** A small list of open layers next to the one for popups. An open set editor is not a layer: sets without a last
  time are open from the start, and Back would close them one by one.
- **Done when:** Each menu closes with Back and with Escape, and a workout still minimises when none is open.
- **Status:** Pull request open: [#685](https://github.com/ejbolts/Relay/pull/685).

### A5. Back goes one place back

- **Change:** From an exercise you return to the list, from a settings page to Settings, and from a tab to Home before the
  app closes. Settings pages carry their own name.
- **Why:** All nine places tried went somewhere else: out of the app from every tab, from an exercise to Sessions, from a
  settings page to Home.
- **Plan:** Tabs are still not replayed, as decided in July. The history remembers where the nearest Home entry lies, so a
  step back never lands on another page, and only one step runs at a time. Leaving Home's edit mode asks when something
  changed.
- **Done when:** The nine places, a reload on each, fast double and triple taps, a popup that opens at that moment and
  browser Forward are scripted before and after.
- **Status:** Pull request open: [#752](https://github.com/ejbolts/Relay/pull/752).

### A6. Errors and colours you can read in both themes

- **Change:** Errors are readable with a real Retry button and plain words, coming days show in the dark calendar, and a
  photo that cannot load says so.
- **Why:** Error text in light mode was nearly black on red (3.3:1), coming days 1.24:1, the block's name 2.5:1, and a
  missing photo was a blank box 408 px high.
- **Plan:** The theme's own colours, one fix per colour. "Something went wrong on our side" only for the server's own
  faults, with the code still shown. A failed photo keeps its size, so nothing moves while you read.
- **Done when:** Every changed colour reaches 4.5:1 in light, dark, OLED and tinted looks with all accents.
- **Status:** Pull request open: [#698](https://github.com/ejbolts/Relay/pull/698).

### A7. An exercise list that reads in one glance

- **Change:** Names and dates stay in one piece in Training's exercise list, and more exercises fit on the screen.
- **Why:** All 10 rows broke their grey line at every phone width ("Dec / 22"), and four names ran over two lines at 390 px.
- **Plan:** Two layouts were compared and a third is tried first: name on the first line with the full width, the grey line
  below, the number and chart beside it.
- **Done when:** No date or number breaks at 320 to 440 px, and rows are no taller than today.
- **Status:** Pull request open: [#694](https://github.com/ejbolts/Relay/pull/694).

### A8. Home, the calendar and training blocks stay in one piece

- **Change:** Dates, units, exercise names and buttons no longer split across lines on Home, in the calendar's legend and
  in the training block dialog. Cards at half width are readable. Tapping the comment button brings the comments into view.
- **Why:** "Wednesday 23 D…", "8 / weeks", a legend with "Pull" alone on its row on five screens, and a half-width card
  that wrote "Up next" as six lines of one letter. Comments opened 130 px below the screen.
- **Plan:** More room first, then rearranging, then shorter words.
- **Done when:** The wrapping check lists these places as fixed, with nothing new, at 320 to 440 px, at full and half card
  width.
- **Status:** Pull request open: [#692](https://github.com/ejbolts/Relay/pull/692).

### A9. Unsaved changes are never dropped without a word

- **Change:** Leaving the split editor with changes asks first, and choosing "Private" says plainly that it is not done yet.
- **Why:** Back, the arrow and "All splits" each lost a whole split; building one takes about 45 taps. "Private" looked
  selected while the profile was still public.
- **Plan:** The question the workout editor already asks, as one shared component. Contents are compared, not taps.
- **Done when:** Every way out is tested with and without changes, and none asks when nothing changed.
- **Status:** Pull request open: [#702](https://github.com/ejbolts/Relay/pull/702).

### A10. Cardio saves without signal

- **Change:** Cardio logged without signal is kept on the phone and sent later, like a workout, and appears at once.
- **Why:** "Failed to fetch", and nothing kept. A lost answer and a second tap also saved the session twice.
- **Plan:** No new queue. A cardio session already is a workout with one exercise, so it uses the finished-workout queue
  and its duplicate protection, with one added optional field for watts, METs and climb.
- **Done when:** Offline, closing the app, reconnecting and sending twice each leave exactly one session with every
  number, and a refused session reopens with nothing missing.
- **Status:** Pull request open: [#727](https://github.com/ejbolts/Relay/pull/727).

### A11. Popups wait their turn

- **Change:** The weekly review opens on Home, never over a workout or under your thumb, and one popup per visit.
- **Why:** It opened over Training, Social, the split editor and a just-opened workout, twice under a tap, and was then
  marked as seen.
- **Plan:** Only on Home, not after a tap on a control, only once scrolling has stopped, and not when the answer about
  "already seen" is late. It can come up again on a new day. The bell always has it. What a person opens themselves always
  opens: today the version badge does nothing once a popup has shown in that visit.
- **Done when:** Tests cover a slow answer, a tab changed while waiting, and a reward and a review due together.
- **Status:** Pull request open: [#734](https://github.com/ejbolts/Relay/pull/734).

### A12. A missed day opens with its plan

- **Change:** Logging Monday's workout on Wednesday offers Monday's exercises, and it is no longer stored as a one-minute
  workout done just now.
- **Why:** An empty "Other workout" opened with a running clock, and Monday's session was saved as 17:08 to 17:09.
- **Plan:** The server already says which type was missed, for both kinds of split. Times are kept only when the workout
  belongs to the day it was started, or just after midnight. "Duration not known" is an added mark in the phone's queue,
  so that no older release throws the entry away.
- **Done when:** Both kinds of split, midnight, an offline finish and an older release's queue are tested.
- **Status:** Pull request open: [#724](https://github.com/ejbolts/Relay/pull/724).

### A13. Body history that belongs to the app

- **Change:** The measurement history gets the app's own colours and spacing, and a weight change is green only when it
  moves towards your goal.
- **Why:** Warm greys and another blue from an older design, and "−1.2 kg" in green for somebody who wants to gain.
- **Plan:** The table moves to its own stylesheet and the old rules go. One shared colour rule for Body, Home and the
  weekly review.
- **Done when:** Compared side by side in both themes at 360 and 390 px, for losing, gaining, keeping and no goal.
- **Status:** Pull request open: [#726](https://github.com/ejbolts/Relay/pull/726).

### A14. Menus that look like one app

- **Change:** The exercise menu, the workout menu and the Body menu share one look, with rows you can hit.
- **Why:** Three different corners, text sizes and spacings for the same thing.
- **Plan:** One small stylesheet. Same items, same order.
- **Done when:** The three menus match in both themes and every row is 44 px high.
- **Status:** Pull request open: [#737](https://github.com/ejbolts/Relay/pull/737).

### A15. Editing cardio shows cardio

- **Change:** Editing a cardio session opens on time, distance and calories instead of "Reps 0", "BW kg" and "Add set".
- **Why:** The strength editor opened for cardio, with calories and heart rate hidden behind a tap.
- **Plan:** The same editor and the same save, with the cardio fields first for a session that is only cardio.
- **Done when:** Every number that could be edited still can, and nothing is lost on saving.
- **Status:** Pull request open: [#750](https://github.com/ejbolts/Relay/pull/750).

### A16. Profiles and the Collection stay in one piece

- **Change:** Names, times and dates stay whole on your own and friends' profiles and in the Collection, and a friend's
  "…" menu opens inside the screen.
- **Why:** "11h / 56min", "Joined December / 2026", border names that leave a lone "III" on the next line, a goal label
  drawn over the chart's line, and "Block" partly off the screen.
- **Plan:** As in A8. The number of a border stays with its name.
- **Done when:** The wrapping check lists these places as fixed, with nothing new, at 320 to 440 px.
- **Status:** Pull request open: [#701](https://github.com/ejbolts/Relay/pull/701).

### A17. Exercise pages, cardio and Body stay in one piece

- **Change:** Sets, dates, goals and chart labels stay whole and apart on the exercise page, the cardio screens and Body.
- **Why:** At 320 px the date was printed on top of the set; "February goal", body weights and dates were cut; "Delete" and
  "Personal records" fell onto a row of their own.
- **Plan:** As in A8.
- **Done when:** The wrapping check lists these places as fixed, with nothing new, at 320 to 440 px.
- **Status:** Pull request open: [#721](https://github.com/ejbolts/Relay/pull/721).

### A18. The split editor and Settings stay in one piece

- **Change:** Every button in the split editor can be reached with any workout type, and labels in Settings stay whole.
- **Why:** A long custom workout type pushed the set buttons and the move buttons off the screen at 320 to 440 px.
- **Plan:** As in A8. The editor's columns may shrink.
- **Done when:** The wrapping check lists these places as fixed, with nothing new, at 320 to 440 px.
- **Status:** Pull request open: [#723](https://github.com/ejbolts/Relay/pull/723).

### A19. Signing out never drops a workout without a word

- **Change:** Signing out while a workout has not reached the server says so first and offers to wait or to stay.
- **Why:** The phone clears the workout on sign-out. When the last save has no answer yet, for example after Undo on a
  weak connection, the check for "not sent yet" says all is well and the only copy is lost.
- **Plan:** The check also counts saves without an answer. The app's existing question is used, nothing new.
- **Done when:** Offline, with a lost answer and after a reload, signing out asks; with everything sent it does not.
- **Status:** Pull request open: [#693](https://github.com/ejbolts/Relay/pull/693).

## B. Performance

Times are medians from the same busy machine, old and new taking turns. "Heavy" is the sample account with seven years of
training, "regular" the one with a year. They show the difference between two versions, not how fast a real phone is.

### B1. The app never says you are empty before it knows

- **Change:** Home no longer flashes "Log your first session" at somebody with years of training. When something cannot be
  loaded, Home, Training and Body say so and offer **Try again**, instead of "0 workouts logged".
- **Why:** On a slow phone the flash came in 9 of 18 reopenings. The app has one "loading" flag, and an empty list means
  both "none" and "not known yet".
- **Plan:** Each read is waiting, shown or failed, decided by a shared rule, and each fails on its own. After ten seconds
  of silence the screen says it is still loading and offers to try again. **Start** always stays within reach. The
  blinking "Start a block" card gets its own one-line fix.
- **Done when:** No flash in 18 reopenings; every read failing alone, all failing, and one that never answers give a true
  sentence on every tab; a new account sees what it sees today.
- **Status:** Pull request open: [#699](https://github.com/ejbolts/Relay/pull/699).

### B2. Quicker answers in a live workout

- **Change:** Adding a set and tapping a weight answer sooner on a slow phone.
- **Why:** Every tap redrew the app four to eight times and restyled thousands of elements; four style rules made the
  browser look at the whole page again.
- **Plan:** Redraw only when what is shown changed, parse the saved draft once, stop measuring on every draw, and replace
  the slow rules with plain ones. No promise about ticking a set: it could not be shown twice (B10).
- **Done when:** Add set and tap a weight are measured again with old and new taking turns, nothing on Home moves in
  eight card layouts, and a workout type changed on another phone still shows.
- **Status:** Pull request open: [#738](https://github.com/ejbolts/Relay/pull/738).

### B3. The exercise picker opens at once

- **Change:** **Add exercise** opens 26 to 41 % sooner, letters appear as you type, a tap no longer picks another
  exercise while the list changes, and its filters, button and rows no longer break.
- **Why:** Opening took about 1 second and each letter 0.36 seconds, the slowest thing in a workout. "Body par",
  "Equipme" and "Add selected / exercises 2" were cut or broken at 360 and 390 px.
- **Plan:** Draw the first rows at once and the rest a moment later, or on the first touch, scroll or letter. The
  finished list is the same.
- **Done when:** Opening and typing are clearly faster with old and new taking turns, with the same rows, headings and
  focus. The first plan said 971 to about 440 ms for opening. Built, on a phone four times slower than the test machine:
  931 to 693 ms and 1,206 to 710 ms for two accounts, and a letter shows after 148 and 144 ms instead of 356 and 468.
  The price: rows further down the list follow later, up to 1.7 instead of 1.1 seconds after opening.
- **Status:** Pull request open: [#689](https://github.com/ejbolts/Relay/pull/689).

### B4. Rings and dots that stop working when nobody looks

- **Change:** Today's ring and the "working out" dots look the same but cost a fraction of the work, and stop completely
  while a workout covers them.
- **Why:** They redrew the page 60 times a second for as long as the app was open, also behind an open workout for the
  whole session: about 5,200 ms of processor time in 5 seconds, 420 with this change.
- **Plan:** Move and fade ready-made shapes instead of redrawing borders and shadows, sized from the real tile. Pause them
  on covered screens. The bell after a rest gets the same treatment.
- **Done when:** Frames look the same side by side at 320, 390 and 690 px, reduced motion stays still, and the time is
  measured again. No claim about heat or battery: nobody measured it.
- **Status:** Pull request open: [#687](https://github.com/ejbolts/Relay/pull/687).

### B5. An import no longer freezes everybody

- **Change:** Other members can keep using Relay while somebody imports a file.
- **Why:** The import ran on the server's only loop: with a year of data on a simulated small server, everybody waited
  10 seconds; with a whole history, 50.
- **Plan:** The import moves to a worker thread like every other request. Because saves then wait for the database
  instead, a save that cannot get its turn answers "busy, try again in a moment" in a form the apps already retry,
  instead of a bare error.
- **Done when:** Home answers in about a second during an import, and a blocked comment or reaction sends itself later.
- **Status:** Pull request open: [#691](https://github.com/ejbolts/Relay/pull/691).

### B6. Nothing unchanged is downloaded twice, or worked out twice

- **Change:** The first opening of a day no longer downloads what the phone already has, and several windows of one
  account asking for the same thing get one answer.
- **Why:** The label that says "unchanged" followed a counter and the date, not the content: 338 KB again every day for
  heavy, 127 KB for regular. Three windows at once cost the server 3.3 seconds instead of 0.45.
- **Plan:** The label also carries a fingerprint of the content, tied to the account and address. The server remembers
  labels apart from the answers themselves; without that, ordinary openings would have become 13 times slower once its
  memory was full, which the debate found. The second asker waits for the first.
- **Done when:** An equal answer for another account or address is never accepted, removing or blocking a friend shows at
  once, and a settled opening costs what it costs today.
- **Status:** Pull request open: [#690](https://github.com/ejbolts/Relay/pull/690).

### B7. Only the exercise that changed is worked out again

- **Change:** Saving or correcting cardio answers much sooner with a long history.
- **Why:** Saving one cardio session rebuilt every record of every exercise: about 0.5 seconds of server work for heavy.
- **Plan:** An exercise's records depend on its own sets alone, which saving a workout already uses. Unit changes,
  imports, weigh-ins and archiving still rebuild everything.
- **Done when:** A test with random histories gives exactly the same records both ways (11,800 comparisons, no
  difference), and a cardio save costs about 20 instead of 500 ms.
- **Status:** Pull request open: [#683](https://github.com/ejbolts/Relay/pull/683).

### B8. A long history is read once for all awards

- **Change:** The collection opens sooner and "Checking awards…" is shorter for people with long histories.
- **Why:** The shared copy of a long history was counted as three times its real size, so it was never kept and loaded
  twice. Checking a deletion loaded whole workouts.
- **Plan:** Count each object once and leave the limit alone. Sum the kilos in the database. Read only what the check
  needs.
- **Done when:** The same people hold the same rewards with the same dates, including somebody exactly on a target;
  collection about 350 to 56 ms.
- **Status:** Pull request open: [#682](https://github.com/ejbolts/Relay/pull/682).

### B9. Small photos for small faces, and a lighter first visit

- **Change:** Friends' photos drawn at the size of a fingertip load a small copy, and a first visit downloads less.
- **Why:** Notifications and comparisons loaded a 512 px photo for a 32 px face: 29 KB instead of 2. Two install icons of
  370 KB sat in the offline set for nothing, and the sign-in logo weighed 81 KB instead of 10.
- **Plan:** Say how big a face is drawn, in units that grow with the text. Keep the logo and icon that offline sharing and
  notifications need.
- **Done when:** Faces are sharp at three times density, animated photos still move, a share card works offline, and the
  bytes are measured.
- **Status:** Pull request open: [#706](https://github.com/ejbolts/Relay/pull/706).

### B10. Ticking a set redraws only its exercise

- **Change:** Ticking a set answers sooner in a workout with many exercises.
- **Why:** It is the most frequent tap in Relay, and each one redrew every exercise card several times: about 0.4 seconds
  on a slowed phone, most of it script.
- **Plan:** Remember finished cards and give them handlers that do not change. Built last, on top of the new set row, and
  only opened if old and new are clearly apart.
- **Done when:** Ticking is measurably faster with old and new taking turns, and no card shows an old value.
- **Status:** Dropped after measuring: a tick needs 10% fewer calls and was faster in 14 of 18 rounds, one short of what was agreed beforehand. That is too little for remembered cards in the live workout, where one mistake would show an old value. See `BACKLOG.md`.

### B11. The list of workouts always answers

- **Change:** Opening the list of workouts no longer fails when another device merges an exercise in the same instant.
- **Why:** The list is read in several queries, each at its own moment. Forced in a test, it failed three times out of
  three. The next try worked, and nothing wrong was stored.
- **Plan:** The two reads behind the list see one moment of the database: about five lines on the server.
- **Done when:** The forced test answers every time, and reading the list costs what it costs today.
- **Status:** Pull request open: [#696](https://github.com/ejbolts/Relay/pull/696).

### B12. Undoing an import takes a moment

- **Change:** Undoing an import deletes its workouts in one go instead of one by one.
- **Why:** Undoing the import of a long history (1,652 workouts) keeps the server busy for 27 seconds of processor time,
  longer than the import itself, and holds up everybody's saves meanwhile.
- **Plan:** Two statements for the whole batch; the tables already remove what belongs to a workout. Friends' feeds are
  told once. Merged after B5.
- **Done when:** The same rows are left in every table as with the old way, on every sample account, in under a second
  of processor time.
- **Status:** Pull request open: [#697](https://github.com/ejbolts/Relay/pull/697).

### B13. Measuring tools that count each download once

- **Change:** The browser used for measurements keeps its cache, as a phone does.
- **Why:** It ignored every certificate error, and Chromium keeps no file from such a connection. A first visit read
  2,438 KB of files instead of 1,712 KB.
- **Plan:** Trust the test certificate's key only. Nothing in the app changes.
- **Done when:** A whole first visit asks for almost no file twice, and the other suites still run.
- **Status:** Pull request open: [#704](https://github.com/ejbolts/Relay/pull/704).

## C. Features and engagement

### C1. A streak that counts weeks

- **Change:** Home's week card and the profile show a streak in weeks. One session keeps a week, and once
  a streak starts, up to two of the seven weeks before each one that counts can be missed.
- **Why:** The daily streak ends on every rest day, so somebody training Monday, Wednesday and Friday never gets past
  one. 3 of 15 sample people who train see a streak today; all 15 would.
- **Plan:** One pure rule on the server, sent as an added field; the old field stays for installed apps. At most two
  weeks off in the eight up to each week that counts, so that training once every third week does not build a streak. No flame, no countdown, no
  "keep it alive".
- **Done when:** A holiday, an illness, a late entry and a Sunday week start all give the expected number, and the card's
  heading no longer wraps at 320 to 440 px.
- **Status:** Pull request open: [#680](https://github.com/ejbolts/Relay/pull/680).

### C2. Rewards that allow rest, illness and travel

- **Change:** Seven Straight, Locked In and Hundred Days count days within a longer window instead of days without a
  miss. Never Miss a Monday, Iron Habit, Iron Legion and Four Seasons allow time off.
- **Why:** They asked for 7, 30 or 100 days in a row, with a daily weigh-in as the way to spare rest days. Nobody in
  eight simulated five-year histories earned the easiest one.
- **Plan:** Only ever make a rule wider, so everyone who holds one keeps it, worn and with its original date, including
  people who have not opened their collection since they earned it. Two names change because they would no longer be
  true: Seven Strong and Monday Club.
- **Done when:** For every changed border a test shows an old holder with a stored date, an old holder without one, and a
  new holder. Nothing is lost or re-dated.
- **Status:** Pull request open: [#686](https://github.com/ejbolts/Relay/pull/686).

### C3. No reward is lost when you close the popup

- **Change:** Closing the first of five unlocked rewards no longer throws the other four away, rewards come up sooner
  after a workout, and the rarest one no longer stutters.
- **Why:** 11 awards in 5 popups: closing the second lost the rest for good. The Mythic popup ran at 30 to 35 frames a
  second because of one blurred, spinning background.
- **Plan:** The phone remembers which rewards were shown and tells the server once, when the popup closes. A message says
  "4 more rewards in your Collection". The background becomes a ready-blurred picture that fades and moves.
- **Done when:** Closing, reloading and finishing at every step keep the rest; the popup runs at about 60 frames a second
  on the same machine.
- **Status:** Pull request open: [#681](https://github.com/ejbolts/Relay/pull/681).

### C4. A finish popup that says what you achieved

- **Change:** The popup names what you lifted and what you beat, greets a first workout or a return after a break, and
  shows the nearest reward when there is nothing else to say.
- **Why:** "All time Relative strength PR · 1.60x BW" has no weight, reps or improvement. The logger already knows the
  records and what they beat before Finish is tapped, yet the popup waits for the server and then grows.
- **Plan:** At most one greeting, three lift lines and one more row. Records come from the phone at once and are corrected
  by the server only where they differ. "102.5 kg x 5 · beat 100 kg x 5". "Heaviest yet" is information, not a record.
- **Done when:** The fullest case is readable at 320 px, nothing jumps when the server answers, and phone and server agree
  in tests, including machine adjustment.
- **Status:** Pull request open: [#741](https://github.com/ejbolts/Relay/pull/741).

### C5. Your next reward, and a kinder first look

- **Change:** Your profile says "25 collected · Next: Regular, 43 / 50 workouts" under your badges. A new person's
  collection opens on First Steps instead of a red "Out of reach". Earned tiers show the next one.
- **Why:** The way in is four empty hexagons, the same for 34 borders as for none, and 33 borders wait silently for a
  setting nobody is asked about.
- **Plan:** One shared rule picks the nearest reward for turning up, never a heavier lift, and only if it is within reach.
  It reads the copy the app already keeps. The strength standard is explained inside the collection.
- **Done when:** New, Regular and Heavy each see something true and useful.
- **Status:** Pull request open: [#736](https://github.com/ejbolts/Relay/pull/736).

### C6. An Autumn season and seven levels for long-time members

- **Change:** A new season from March to May, and levels beyond 250 workouts, 1,000 tonnes and one full year.
- **Why:** In a five-year simulation the wait between rewards reached 423 days, and years four and five brought one.
- **Plan:** The existing art system with five new emblems, on measures that are already worked out.
- **Done when:** The simulation shows the wait shrink, the art holds up at 40 px in light and dark, and six level buttons
  fit on one line at 320 px.
- **Status:** Pull request open: [#705](https://github.com/ejbolts/Relay/pull/705).

### C7. A first workout that counts

- **Change:** Sets you add after a lone warm-up on a new exercise are working sets, a workout with only warm-ups offers to
  count them, and "Add high rep set?" stops asking about exercises you always do for high reps.
- **Why:** A beginner's three sets were all saved as warm-ups: no sets, no volume. Any set over 20 reps asks, every
  workout.
- **Plan:** Small rules in the shared set modules. The choice that a first set is a warm-up stays, because it was made on
  purpose, and so does "no default rest"; the setting now says what None means.
- **Done when:** The beginner run saves its sets, and calf raises ask once instead of every time.
- **Status:** Pull request open: [#712](https://github.com/ejbolts/Relay/pull/712).

### C8. One number, one meaning

- **Change:** Workouts, sets, reps and Zone 2 minutes read the same wherever they appear; a finished block says what it
  counts; the exercise list says "Not in this block" instead of "Not trained".
- **Why:** Home says 1 workout where Training says 3; the same session is 17 sets on Home and 12 on Social; the logger says
  2 sets where the summary says 1, which looks like a lost set; starting a block makes the list claim you never trained.
- **Plan:** Use the existing working-set rule everywhere, name cardio and warm-ups separately, and add a chip that shows
  the list is limited to a block and clears it with one tap.
- **Done when:** One test per pair: same data, same number.
- **Status:** Pull request open: [#733](https://github.com/ejbolts/Relay/pull/733).

### C9. Repeat a past workout

- **Change:** "Repeat workout" on any past session starts it again with the same exercises and your last weights.
- **Why:** The phone app has it and the shared code exists; the web does not.
- **Plan:** One button on the session, the native app's label and rules, no server work.
- **Done when:** Exercises come in the same order with weights filled in and nothing ticked.
- **Status:** Pull request open: [#700](https://github.com/ejbolts/Relay/pull/700).

### C10. A warning before an edit costs you a reward

- **Change:** Correcting a workout in a way that would take away a border or badge asks first, as deleting already does.
- **Why:** Correcting 145 kg to 90 kg took three borders away, one of them Mythic, without a word.
- **Plan:** Ask only when an edit makes something smaller, inside the save the server already does, so ordinary edits cost
  nothing extra.
- **Done when:** The example asks, cancelling leaves the workout exactly as it was, and adding a set or a note is as fast
  as before.
- **Status:** Pull request open: [#713](https://github.com/ejbolts/Relay/pull/713).

### C11. A weekly review that is fair to lighter weeks

- **Change:** Less training is shown in grey, not red, and a planned deload week says it was lighter on purpose.
- **Why:** The review marks "-2 workouts, -37 sets" in red and never looks at a block's deload mark.
- **Plan:** Display rules only.
- **Done when:** Tests cover a lighter week, a deload week and the week after a deload ends.
- **Status:** Pull request open: [#679](https://github.com/ejbolts/Relay/pull/679).

### C12. Search past sessions

- **Change:** Find a past session by its name, an exercise or a word in its notes.
- **Why:** 135 pages of five sessions for a long history, with no search. Notes cannot be found at all.
- **Plan:** One small read on the server (about 30 ms for 1,650 workouts, 60 to 70 ms with thousands of notes), opened from the head of the session list, where
  it takes no height.
- **Done when:** Another person's notes can never appear, `%` and `_` are ordinary characters, and offline says so.
- **Status:** Pull request open: [#703](https://github.com/ejbolts/Relay/pull/703).

### C13. Check-ins that notice typing slips and reached goals

- **Change:** A weigh-in far from your last one asks "Is this right?", and the check-in that reaches your goal says so.
- **Why:** 38.1 kg after 83.3 kg is saved without a word, and reaching a weight goal says "Check-in saved".
- **Plan:** One shared rule each. No confetti, no reward and nothing about speed: body weight never earns anything.
- **Done when:** Tests cover losing, gaining, keeping a range, pounds and a first check-in.
- **Status:** Pull request open: [#717](https://github.com/ejbolts/Relay/pull/717).

## D. Found in a second sweep

After the first 26 pull requests, three fresh investigators looked again: one at speed, one at how data can go wrong, and one
by using everything together as four different members. The faults below were there before this review, except D12.
They were not debated: each one was shown with a failing test or a repeatable script instead.

### D1. The day is yours, not the server's

- **Change:** The app tells the server which day it is where you are, and the server goes by that.
- **Why:** The server uses its own clock. If that runs on UTC, it is still yesterday there until 10:00 in Brisbane: starting a training block "today" is refused, a first workout's rewards come a day late, and the Cardio page shows 0 minutes while Home shows 40.
- **Plan:** One date per request, accepted only within a day of the server's own; older apps keep the server's day.
- **Done when:** The same tests pass with the server's clock at UTC and twelve hours behind, and nothing is slower.
- **Status:** Pull request open: [#716](https://github.com/ejbolts/Relay/pull/716).

### D2. Undoing an import never breaks Home

- **Change:** Undo keeps an exercise that a split still uses.
- **Why:** Import, put one of its exercises in a split, undo the import: Home and Splits fail to load from then on.
- **Plan:** Keep what is in use, and let accounts that already have the fault open again.
- **Done when:** The failing case opens, also for an account broken before the update.
- **Status:** Pull request open: [#707](https://github.com/ejbolts/Relay/pull/707).

### D3. A newer export never doubles workouts

- **Change:** Importing a newer Strong, Hevy or CSV export recognises exercises you renamed, merged or matched by hand.
- **Why:** After a rename or merge, every earlier workout with that exercise is imported a second time (21 instead of 11 in the test).
- **Plan:** Remember what each imported name became.
- **Done when:** Renames, merges and hand-made matches all give no double, and the review says how many were already there.
- **Status:** Pull request open: [#715](https://github.com/ejbolts/Relay/pull/715).

### D4. A workout stays editable after merging exercises

- **Change:** Merging two exercises that were done in the same workout leaves one exercise with all sets.
- **Why:** Today both stay, and any later edit of that workout is refused: "An exercise can only be added once per workout".
- **Plan:** Join them in order with their notes and photos, and heal workouts that already have two.
- **Done when:** Such a workout, old or new, can be edited and saved.
- **Status:** Pull request open: [#718](https://github.com/ejbolts/Relay/pull/718).

### D5. Restoring a backup never shares more than now

- **Change:** A restore keeps your present sharing choices where they are stricter, and says so.
- **Why:** An old backup from a public time makes a private profile public again, body weight included, without a word.
- **Plan:** One rule and one line in the preview.
- **Done when:** No setting that shares something comes back wider than it is.
- **Status:** Pull request open: [#708](https://github.com/ejbolts/Relay/pull/708).

### D6. Cleared cardio numbers stay cleared

- **Change:** Calories or heart rate you empty stay empty everywhere.
- **Why:** Cleared in the workout, they come back on the Cardio tab: 3,000 kcal and 240 bpm in the test.
- **Plan:** Find why the old value is kept and stop it in both directions.
- **Done when:** Workout, session and totals agree after clearing.
- **Status:** Pull request open: [#711](https://github.com/ejbolts/Relay/pull/711).

### D7. You see every comment on your own workouts

- **Change:** A workout's owner sees and can delete every comment on it.
- **Why:** A comment by somebody whose profile you cannot see is hidden from you but not from their friends. You get no notice, and deleting it answers "not found".
- **Plan:** One rule for who sees a comment, written down.
- **Done when:** Tests cover friends, former friends, private and blocked members.
- **Status:** Pull request open: [#710](https://github.com/ejbolts/Relay/pull/710).

### D8. A friend who leaves takes no reward with them

- **Change:** Trained Together and Gym Buddies stay when the other person deletes their account.
- **Why:** Both badges vanish, also from your profile, with their dates.
- **Plan:** Keep the reward and its date, and nothing about the person who left.
- **Done when:** The badge is still pinned after the friend's account is gone, and no trace of them is stored.
- **Status:** Pull request open: [#709](https://github.com/ejbolts/Relay/pull/709).

### D9. Right records on assisted and bodyweight lifts

- **Change:** More help on an assisted machine is never a record. Pull-ups with an empty weight can be one.
- **Why:** Going from 20 to 60 kg of help counts as a new record, while 6, 8 and 12 pull-ups with the weight left empty never do.
- **Plan:** One shared rule for app and server; earned borders and badges stay.
- **Done when:** Both sides give the same records for the same cases, and no sample account loses a reward.
- **Status:** Pull request open: [#720](https://github.com/ejbolts/Relay/pull/720).

### D10. After finishing without signal, Home moves on

- **Change:** Home stops offering the workout you have just done.
- **Why:** Without a connection it still says "Up next" with a Start button for the same workout, and Share and Resume are grey without a reason.
- **Plan:** Use what the phone already knows, and one line for the reason.
- **Done when:** Finished offline, Home shows the day as done.
- **Status:** Pull request open: [#739](https://github.com/ejbolts/Relay/pull/739).

### D11. Finishing touches

- **Change:** Small things that look unfinished: a nearly black line in opened workouts, "· 23 Dec 2026", a tour that names a tab that does not exist, three names for the profile name, no message after pinning a badge, keyboard focus that gets lost or hides under the tab bar, the Cardio metrics dialog with black fields and pale labels in the light theme, and popups whose title and main button are cut off with text at 200%.
- **Why:** Found by using the whole app as four different members.
- **Plan:** Each is a line or two.
- **Done when:** Each is checked in the running app, light and dark.
- **Status:** Pull request open: [#732](https://github.com/ejbolts/Relay/pull/732).

### D12. Closest swaps first

- **Change:** Among equal matches, Swap exercise lists the lift with the fewest other muscles first.
- **Why:** With the 60 new exercises of #676, Clean and Jerk is the second-best swap for a Romanian Deadlift, because extra muscles cost nothing and ties go by name.
- **Plan:** Order only; the match itself stays.
- **Done when:** For the lifts affected, the simple swaps come first.
- **Status:** Pull request open: [#729](https://github.com/ejbolts/Relay/pull/729).

### D13. The exercise list no longer reads a long history set by set

- **Change:** After a saved workout, the server reads only the sets the exercise list shows, instead of every set ever logged. (First called "Long histories are read once, not three times"; that is reached only in part.)
- **Why:** Two thirds of the work of an opening after a change: about 1,600 ms of processor time and 114,000 rows for five years of training. All other changes together hardly helped here.
- **Plan:** First the exercise list (27,761 sets read for a 14 KB answer; about 200 to 60 ms in a prototype). The second step, keeping the answers about old blocks and months, was left out: it would save about 0.6 seconds at most, only for the longest histories, and a mistake would show old records. Personal records and the logger's history summary still read the whole history after a save.
- **Done when:** Every answer equals a freshly worked-out one after every kind of save, and Home appears no later than before.
- **Status:** Pull request open: [#728](https://github.com/ejbolts/Relay/pull/728).

### D14. Nothing unchanged is downloaded again, the workouts included

- **Change:** A weigh-in no longer makes the phone fetch the same workouts again, looking back in the calendar once no longer enlarges every later refresh, and your own profile is fetched only when it changed.
- **Why:** 95 KB of identical workouts after each weigh-in, 293 to 486 KB per refresh after looking back, and 44 of the 57 KB of an opening where nothing changed.
- **Plan:** Three small gaps left by B6 (#690).
- **Done when:** Byte counts before and after for the same journeys, and an edit on another device in an old month still arrives.
- **Status:** Pull request open: [#722](https://github.com/ejbolts/Relay/pull/722).

### D15. A weigh-in on a training day holds nobody up

- **Change:** Only the exercises trained around that weigh-in are worked out again.
- **Why:** It blocks every other save for about half a second on a long history; a prototype took 0.11 s with the same records.
- **Plan:** The same idea as B7 (#683), with the same random-history test.
- **Done when:** Records are identical to a full rebuild over many random histories.
- **Status:** Pull request open: [#725](https://github.com/ejbolts/Relay/pull/725).

### D16. A new release starts without rebuilding everything

- **Change:** Records are rebuilt at the first start only when the rules for records changed.
- **Why:** Every release makes the server work out everybody's records before it answers: 8 s of processor time for 17 sample accounts, and it grows with everyone's history.
- **Plan:** Look at the files that hold the rules, found by following the code's own imports so none can be forgotten.
- **Done when:** A changed rule still rebuilds; a changed text does not.
- **Status:** Dropped after its review: it would have saved about 4 s of server start in three of the last nine updates, and a rule change it missed would leave wrong records without anybody noticing. See `BACKLOG.md`.

### D17. Finishing a workout keeps what the other device logged

- **Change:** A phone that never heard back about a workout's first save asks before it finishes over another device's sets.
- **Why:** The save can arrive while its answer is lost. If another device then logs sets in that workout, finishing on the first phone drops them without a question. Confirmed on the real server.
  Its review found a second way, also in the released app: a phone that logged sets offline loses them when the other phone finished the workout meanwhile.
- **Plan:** Use what #688 adds: the server knows which saves arrived. Finishing sends the version it knows, and a newer one is merged or asked about.
- **Done when:** Every order of start, lost answer, other device's set and finish keeps all sets or asks; an ordinary finish never asks.
- **Status:** Pull request open: [#719](https://github.com/ejbolts/Relay/pull/719).

### D18. A refused save never stops half-way

- **Change:** Restoring a backup, tidying up old safety backups and saving a forgotten workout each finish completely or not at all.
- **Why:** Each saved in two steps. If the server refused the second: records were missing after a restore, a safety backup stayed listed with its files gone, and friends kept seeing a forgotten workout as live.
- **Plan:** One save for each; files are deleted only after it.
- **Done when:** Refusing every step in turn leaves everything as it was, or complete.
- **Status:** Pull request open: [#714](https://github.com/ejbolts/Relay/pull/714).

### D19. The first start on a new device is filled in

- **Change:** A planned workout started for the first time on another phone or browser has its weights and repetitions filled in.
- **Why:** Right after a first workout logged elsewhere, the rows were empty under the line "stay at 185 lb". The second start was right.
- **Plan:** Rows and line read the same history.
- **Done when:** The first start equals the second, online and with a slow server.
- **Status:** Pull request open: [#730](https://github.com/ejbolts/Relay/pull/730).

### D20. Joining Train together never drops an edit

- **Change:** Corrections typed into a saved workout stay when you join somebody's session while they are being saved.
- **Why:** If that save fails, or asks a question, the corrections are gone without a word. The stored workout is safe.
- **Plan:** Joining waits for the answer, or the editor stays open behind it.
- **Done when:** Joining at any moment of a slow, refused or lost save keeps every typed number.
- **Status:** Pull request open: [#735](https://github.com/ejbolts/Relay/pull/735).

### D21. The question about two devices says what each has

- **Change:** When another device has ended a workout, the question lists the sets that only this device has, and says what each answer does.
- **Why:** It says only "In progress" and "Ended", so choosing the other device drops sets nobody mentioned.
- **Plan:** The list that already compares two open workouts also compares with the finished one. Builds on D17.
- **Done when:** With one side ended, every set that would go is named before the choice, readable at every phone size.
- **Status:** Pull request open: [#731](https://github.com/ejbolts/Relay/pull/731).

### D22. All changes together open as fast as before

- **Change:** What Home does not need yet is loaded after Home, not before it.
- **Why:** A first rehearsal with 51 pull requests together: opening Home takes as long as before, but a first visit on a poor connection takes 7.6 s instead of 7.2, because 304 KB instead of 281 arrive before Home. No single pull request shows it.
- **Plan:** The text of "What's new" (8.5 KB more in the first file), the rules for finishing a workout and for logging cardio, and the questions about lost rewards and unusual weigh-ins move into parts that load later. Each fix goes into the pull request it belongs to.
- **Done when:** With everything together, no more arrives before Home than today, give or take 5 KB, and the first visit on a poor connection is no slower.
- **Status:** Pull requests open: [#740](https://github.com/ejbolts/Relay/pull/740) and [#742](https://github.com/ejbolts/Relay/pull/742). With everything together, 270 KB arrive before Home, against 272 KB today and 288 KB without the second one.

### D23. The comment box on a shared workout is not covered

- **Change:** In the feed, the comment box under a workout trained together stands below the exercises, like on every other card.
- **Why:** The two lie on top of each other, so a tap on Send opens an exercise and the comment cannot be sent. The released app has the same layout rule.
- **Plan:** Give the comments a row of their own on cards with a training partner.
- **Done when:** On a real shared workout a comment can be typed and sent at every phone size, with and without photos.
- **Status:** Pull request open: [#744](https://github.com/ejbolts/Relay/pull/744).

### D24. The handles for reordering stay on screen

- **Change:** A long exercise name no longer pushes the handles out of **Reorder exercises**.
- **Why:** One long name makes the whole list wider than the phone, so no exercise can be moved. Dragging a handle two places down also closes the sheet. The sheet is new in 1.5.0, so nobody has met this yet.
- **Plan:** The list keeps to the sheet's width; long names take two lines. A drag that starts on a handle never closes the sheet.
- **Done when:** With the longest names, every handle is on screen and works at 320 to 440 px and in large text.
- **Status:** Pull request open: [#745](https://github.com/ejbolts/Relay/pull/745).

### D25. Loose ends with everything together

- **Change:** Small things that a walk through all changes together brought up: Undo stays after minimising the workout, the rest timer stays after choosing a device, no "0 kg" for an empty weight, and texts that say what is really the case.
- **Why:** Each change was right by itself. Together, Profile can say "48 / 50 workouts" above "Workouts 47", because the reward also counts cardio.
- **Plan:** One small fix per point, with a test each; on top of the changes they belong to.
- **Done when:** Every point is walked again in the app with all changes together and is gone.
- **Status:** Pull request open: [#749](https://github.com/ejbolts/Relay/pull/749).

## E. Found while finishing

These start on a second machine, after the lists above. Each one is a fault that is also in `develop`.

### E1. Two sessions of a lift on one day stay in order

- **Change:** The progress of a lift trained twice on one day lists the two sessions in the order in which they were done.
- **Why:** They are sorted by their random ids, so "latest" can be the morning's session instead of the evening's.
- **Plan:** One rule for the order within a day (start time, then when it was saved), used wherever the server puts sessions of one day in order.
- **Done when:** A test with ids in the wrong order shows the later session as the latest, in the chart, in "last time" and on the exercise's page.
- **Status:** Pull request open: [#746](https://github.com/ejbolts/Relay/pull/746).

### E2. After a save, never the old numbers

- **Change:** On a slow connection the workout list shows what was just saved, not the copy from before it.
- **Why:** When the list takes longer than four seconds, the app shows this phone's saved copy, which is older than the save. The old numbers stay for 5 to 26 seconds, so it looks as if the edit was lost.
- **Plan:** The saved copy gets the change when the server confirms it, or is not used while it is older than the last save.
- **Done when:** On a connection where the list takes 10 seconds, an edit, a delete, a merge and a finished workout all show at once and stay; without a connection the saved copy still opens.
- **Status:** Pull request open: [#754](https://github.com/ejbolts/Relay/pull/754).

### E3. Deleting an account leaves no photo behind

- **Change:** A photo that is still uploading while its account is being deleted is removed too.
- **Why:** The upload writes the file first and its row later. If the account is deleted in between, the file stays on the server without an owner.
- **Plan:** The upload removes its files when the row can no longer be written, for all kinds of photos.
- **Done when:** Tests that delete the account in the middle of each kind of upload find no file left, and a normal upload is unchanged.
- **Status:** Pull request open: [#743](https://github.com/ejbolts/Relay/pull/743).

### E4. Friends' ranking counts assisted lifts the right way

- **Change:** In the friends' ranking of a lift with help from a machine, less help ranks higher.
- **Why:** The ranking sorts by the largest number, and there the number is the help. The person who needs the most help leads.
- **Plan:** The rule that records and the exercise page already use for assisted lifts also orders the ranking and the comparison. Volume and rewards stay as they are.
- **Done when:** Two sample friends with 20 kg and 40 kg of help rank in that order, with words that say it is help, and no other lift's ranking changes.
- **Status:** Pull request open: [#748](https://github.com/ejbolts/Relay/pull/748).

### E5. The training calendar works from a keyboard

- **Change:** Arrow keys move between days, Home and End go to the ends of a week, Page Up and Page Down change the month, and a skip link leads past the menu.
- **Why:** Every day is a stop of its own for the Tab key, about 40 presses to get past the calendar.
- **Plan:** The usual pattern for calendars: one stop for the whole grid. Nothing changes for touch.
- **Done when:** The calendar can be used with a keyboard alone and a screen reader names each day; the pictures at phone sizes are the same as before.
- **Status:** Pull request open: [#747](https://github.com/ejbolts/Relay/pull/747).

### E6. A run after lifting completes the cardio day

- **Change:** Cardio entered by hand after lifting on the same day moves a split on to the next day.
- **Why:** The cardio form saves no start time, and the server counts a session without one first. With Upper, Cardio, Lower, an
  Upper and then a run on the same day leave Up next on Cardio. The released app does this too. Found while fixing #739.
- **Plan:** The server and the app both count a day's sessions in the order they were done (E1's rule). A split that is under way
  never jumps back.
- **Done when:** That example ends on Lower, before and after syncing; in random cases app and server agree, and no split under
  way goes back.
- **Status:** Pull request open: [#751](https://github.com/ejbolts/Relay/pull/751).

### E7. A workout can always be opened again

- **Change:** A live workout stays usable when one of its exercises was removed on another device.
- **Why:** Import, start a workout offline with an imported exercise, undo the import on another device, come back online: the app
  shows "Workout recovery" without a way to finish, swap or discard. The only way on throws the logged sets away. The released
  app has this too. Found while checking #707's fix.
- **Plan:** The exercise comes back under the workout, from what the phone or the server still knows, without a migration. The
  recovery screen always offers a way to keep the sets, and to discard the workout after a question.
- **Done when:** Those steps end in a workout that can be finished with every set, on both devices, online and offline.
- **Status:** Pull request open: [#753](https://github.com/ejbolts/Relay/pull/753).

### E8. A long session no longer fills the memory

- **Change:** Relay frees the workouts and records it no longer needs, however long it stays open.
- **Why:** With five years of training, 12 rounds of finishing a workout and then looking at a lift, cardio, the history, Social
  and Body took memory from 22 to 84 MB; 21 times Hide and Undo took it from 20 to 78. It comes from one place, the exercise
  page. The released app has this too. A first check, which repeated one action at a time, had only seen 0.1 MB a visit.
- **Plan:** Functions of that page are made again at different times and keep each other's old data in an endless chain. They
  are made once instead and look up the newest data when they are used. App only.
- **Done when:** The same rounds level off, a test counts that old data is gone, and Hide acts on the exercise that is open.
- **Status:** Pull request open: [#756](https://github.com/ejbolts/Relay/pull/756).

### E9. A late workout paused past midnight keeps its times

- **Change:** A workout started at 23:00 and paused past midnight saves its start and end time.
- **Why:** After #724 it saves only its duration: the pause moves the worked-out start into the next day.
- **Plan:** Such a workout keeps the start its timer had, and ends its duration after that. Shared rule, tested with it.
- **Done when:** Started at 23:00 with an hour's pause, it reads 23:00 to 23:45 for 45 minutes, in the right order among that day's
  workouts; a workout typed in for another day still saves no times.
- **Status:** Pull request open: [#755](https://github.com/ejbolts/Relay/pull/755), after #724 and #746.

### E10. Raising an earlier set asks before it costs a badge

- **Change:** Relay also asks when a bigger set, more than 30 reps or a run too fast to be true would cost a border or badge.
- **Why:** Found by the outside review of #713: with 60 and then 65 kg in a first session, correcting the 60 to 70 took First PR
  away without a word. The released app does this too.
- **Plan:** The rule that decides whether to look first also counts later sets of the same session. Shared rule, same dialog.
- **Done when:** The example asks before it saves, and random edits against the server's own record rule find no missed loss.
- **Status:** Pull request open: [#757](https://github.com/ejbolts/Relay/pull/757), after #713 and #741.

### E11. The same pounds are never a record over themselves

- **Change:** A set in pounds counts the same whether it was typed or imported, and so does the body weight it is compared with.
- **Why:** Found by the outside review of #720: 167 lb is 75.7499 kg when typed and 75.75 kg when imported, so a repeat was a
  record. Its check found that a restored backup could take away Old Rival with #720 alone.
- **Plan:** Compare such weights as equal and leave the stored ones alone. Whoever earned a reward through such a set keeps it.
- **Done when:** Server and app agree on every half pound to 2,000 lb, a repeat is a tie, and holders keep reward and date.
- **Status:** Pull request open: [#758](https://github.com/ejbolts/Relay/pull/758), after #720. Release #720 only together with it.

### E12. Cardio on its own counts on Home

- **Change:** Home counts cardio saved without a workout, also when there are no workouts at all.
- **Why:** Found by the outside review of #733, and in `develop` too: Home showed "0 workouts" and nothing about cardio
  that Training listed.
- **Plan:** One count for both screens, shown once both answers are in. The weekly review after a week with only cardio, and
  Training's "Your log is empty", came from the same mistake.
- **Done when:** The reviewer's test passes, and Home and Training agree after deleting, undoing, reloading and offline.
- **Status:** Pull request open: [#761](https://github.com/ejbolts/Relay/pull/761), after #760 and #733.

### E13. Tests that failed without a fault in the app

- **Change:** Three native tests wait for what they press ([#759](https://github.com/ejbolts/Relay/pull/759)), and one server test
  works with the FastAPI of 25 December ([#760](https://github.com/ejbolts/Relay/pull/760)). Only tests change.
- **Why:** Each could block any pull request. The server test fails every time, on `develop` too.
- **Status:** Both open. **Merge #760 before everything else.**
