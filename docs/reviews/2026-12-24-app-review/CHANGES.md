# Changes

What this review decided to change, why, and where each change stands. Every entry was proposed by one agent, attacked
by two others and decided by the lead. Findings are in [`FINDINGS.md`](FINDINGS.md), ideas that were not built in
[`BACKLOG.md`](BACKLOG.md), and the reward system's design in [`REWARDS.md`](REWARDS.md).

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
- **Status:** In review.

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
- **Status:** Building.

### A2. Lighter sets keep their own weight

- **Change:** You did 40, 35, 35 last time: next time shows 40, 35, 35 instead of 40, 40, 40.
- **Why:** Lighter back-off sets came back at the top weight, and ticking a set wrote its numbers over the next one, so a
  plan of 10, 6, 6 reps became 10, 10, 6.
- **Plan:** No percentage. A set takes the target weight only if the same set was at that day's heaviest weight last time,
  otherwise it keeps its own weight and reps. Ticking passes new numbers on only between sets that were suggested the
  same. Shared rule, so both apps gain.
- **Done when:** 14 kinds of session (straight, back-off, ramp, drop set, pounds, one bad day) start as expected, and
  "+2.5 kg on the first of three equal sets" still moves all three.
- **Status:** Building.

## C. Features and engagement

### C1. A streak that counts weeks

- **Change:** Home's week card and the profile show a streak in weeks. One session keeps a week; one or two empty weeks
  pause it, a third ends it.
- **Why:** The daily streak ends on every rest day, so somebody training Monday, Wednesday and Friday never gets past
  one. 3 of 15 sample people who train see a streak today; all 15 would.
- **Plan:** One pure rule on the server, sent as an added field; the old field stays for installed apps. At most two
  weeks off in any eight, so that training once every third week does not build a streak. No flame, no countdown, no
  "keep it alive".
- **Done when:** A holiday, an illness, a late entry and a Sunday week start all give the expected number, and the card's
  heading no longer wraps at 320 to 440 px.
- **Status:** Building.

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
- **Status:** Planned. After the faster award history (B), which rewrites the same code.

### C3. No reward is lost when you close the popup

- **Change:** Closing the first of five unlocked rewards no longer throws the other four away, rewards come up sooner
  after a workout, and the rarest one no longer stutters.
- **Why:** 11 awards in 5 popups: closing the second lost the rest for good. The Mythic popup ran at 30 to 35 frames a
  second because of one blurred, spinning background.
- **Plan:** The phone remembers which rewards were shown and tells the server once, when the popup closes. A message says
  "4 more rewards in your Collection". The background becomes a ready-blurred picture that fades and moves.
- **Done when:** Closing, reloading and finishing at every step keep the rest; the popup runs at about 60 frames a second
  on the same machine.
- **Status:** Building.

### C4. A finish popup that says what you achieved

- **Change:** The popup names what you lifted and what you beat, greets a first workout or a return after a break, and
  shows the nearest reward when there is nothing else to say.
- **Why:** "All time Relative strength PR · 1.60x BW" has no weight, reps or improvement. The logger already knows the
  records and what they beat before Finish is tapped, yet the popup waits for the server and then grows.
- **Plan:** At most one greeting, three lift lines and one more row. Records come from the phone at once and are corrected
  by the server only where they differ. "102.5 kg x 5 · beat 100 kg x 5". "Heaviest yet" is information, not a record.
- **Done when:** The fullest case is readable at 320 px, nothing jumps when the server answers, and phone and server agree
  in tests, including machine adjustment.
- **Status:** Planned. After the workout-data fixes (A).

### C5. Your next reward, and a kinder first look

- **Change:** Your profile says "25 collected · Next: Regular, 43 / 50 workouts" under your badges. A new person's
  collection opens on First Steps instead of a red "Out of reach". Earned tiers show the next one.
- **Why:** The way in is four empty hexagons, the same for 34 borders as for none, and 33 borders wait silently for a
  setting nobody is asked about.
- **Plan:** One shared rule picks the nearest reward for turning up, never a heavier lift, and only if it is within reach.
  It reads the copy the app already keeps. The strength standard is explained inside the collection.
- **Done when:** New, Regular and Heavy each see something true and useful.
- **Status:** Planned. After C2.

### C6. An Autumn season and seven levels for long-time members

- **Change:** A new season from March to May, and levels beyond 250 workouts, 1,000 tonnes and one full year.
- **Why:** In a five-year simulation the wait between rewards reached 423 days, and years four and five brought one.
- **Plan:** The existing art system with five new emblems, on measures that are already worked out.
- **Done when:** The simulation shows the wait shrink, the art holds up at 40 px in light and dark, and six level buttons
  fit on one line at 320 px.
- **Status:** Planned. After C2.

### C7. A first workout that counts

- **Change:** Sets you add after a lone warm-up on a new exercise are working sets, a workout with only warm-ups offers to
  count them, and "Add high rep set?" stops asking about exercises you always do for high reps.
- **Why:** A beginner's three sets were all saved as warm-ups: no sets, no volume. Any set over 20 reps asks, every
  workout.
- **Plan:** Small rules in the shared set modules. The choice that a first set is a warm-up stays, because it was made on
  purpose, and so does "no default rest"; the setting now says what None means.
- **Done when:** The beginner run saves its sets, and calf raises ask once instead of every time.
- **Status:** Planned. After the workout-data fixes (A).

### C8. One number, one meaning

- **Change:** Workouts, sets, reps and Zone 2 minutes read the same wherever they appear; a finished block says what it
  counts; the exercise list says "Not in this block" instead of "Not trained".
- **Why:** Home says 1 workout where Training says 3; the same session is 17 sets on Home and 12 on Social; the logger says
  2 sets where the summary says 1, which looks like a lost set; starting a block makes the list claim you never trained.
- **Plan:** Use the existing working-set rule everywhere, name cardio and warm-ups separately, and add a chip that shows
  the list is limited to a block and clears it with one tap.
- **Done when:** One test per pair: same data, same number.
- **Status:** Planned. After the workout-data fixes (A).

### C9. Repeat a past workout

- **Change:** "Repeat workout" on any past session starts it again with the same exercises and your last weights.
- **Why:** The phone app has it and the shared code exists; the web does not.
- **Plan:** One button on the session, the native app's label and rules, no server work.
- **Done when:** Exercises come in the same order with weights filled in and nothing ticked.
- **Status:** Planned.

### C10. A warning before an edit costs you a reward

- **Change:** Correcting a workout in a way that would take away a border or badge asks first, as deleting already does.
- **Why:** Correcting 145 kg to 90 kg took three borders away, one of them Mythic, without a word.
- **Plan:** Ask only when an edit makes something smaller, inside the save the server already does, so ordinary edits cost
  nothing extra.
- **Done when:** The example asks, cancelling leaves the workout exactly as it was, and adding a set or a note is as fast
  as before.
- **Status:** Planned. After the award work in B and C2.

### C11. A weekly review that is fair to lighter weeks

- **Change:** Less training is shown in grey, not red, and a planned deload week says it was lighter on purpose.
- **Why:** The review marks "-2 workouts, -37 sets" in red and never looks at a block's deload mark.
- **Plan:** Display rules only.
- **Done when:** Tests cover a lighter week, a deload week and the week after a deload ends.
- **Status:** Building.

### C12. Search past sessions

- **Change:** Find a past session by its name, an exercise or a word in its notes.
- **Why:** 135 pages of five sessions for a long history, with no search. Notes cannot be found at all.
- **Plan:** One small read on the server (about 20 ms for 1,650 workouts), opened from the head of the session list, where
  it takes no height.
- **Done when:** Another person's notes can never appear, `%` and `_` are ordinary characters, and offline says so.
- **Status:** Planned.

### C13. Check-ins that notice typing slips and reached goals

- **Change:** A weigh-in far from your last one asks "Is this right?", and the check-in that reaches your goal says so.
- **Why:** 38.1 kg after 83.3 kg is saved without a word, and reaching a weight goal says "Check-in saved".
- **Plan:** One shared rule each. No confetti, no reward and nothing about speed: body weight never earns anything.
- **Done when:** Tests cover losing, gaining, keeping a range, pounds and a first check-in.
- **Status:** Planned.
