# What the review found

Round 1, on `develop` at `6b2d36a1` (pending 1.5.0) with made-up accounts only: **regular** (43 to 51 workouts),
**heavy** (1,652 workouts), **new** and **edge** (long names, pounds, missing pictures, a workout in progress).
What was done about each finding is in [`CHANGES.md`](CHANGES.md). Times marked *simulated* ran on a quarter of a
processor core and 1 GB to imitate a very small server; they compare before with after and do not predict production.

## A. Experience and look

**In short:** Relay reads as one well-made app from 320 to 1440 px wide, in dark and light, and logging a planned workout
is quick. It lets people down in five places: a few ways to lose or block training data, Back that goes somewhere
unexpected, error states that say the account is empty, small targets in the set row, and text that breaks badly on
narrow phones.

| Finding | Evidence |
| --- | --- |
| **Removing one exercise of a superset stops the workout from saving.** Finish says "Workout finished", then the server refuses it, and Review leads back to the same error | Seen; the only way out is a menu nothing mentions |
| **Leaving the split editor drops every change without asking**; "Remove exercise" deletes logged sets with no undo | Seen |
| Lighter back-off sets are forgotten: 40/35/35 kg comes back as 40/40/40 | Seen on the next planned day |
| A failed load says "0 workouts logged" and "Your log is empty" to somebody with 43 workouts, with no Retry | Forced server errors; only Social handles this well |
| Back skips a level (exercise to Sessions, settings page to Home), reopens a minimised workout, and minimises the workout instead of closing its menu | Seen in Chromium |
| A second tap on a set's tick unticks it, and the row moves up under the finger | 5 of 5 tries |
| Set row targets are small: tick drawn 36x36, rest time 62x26, exercise name 94x20, workout time 63x14 | Measured |
| Error boxes are near-black in the light theme (3.3:1 or worse, about 34 uses); coming days in the dark calendar are nearly invisible (1.24:1); block names fail on their bar in light | Measured |
| The weekly review can open over another tab or a workout that was just started; prompts stack | Seen under heavy load |
| Cardio saved offline fails with "Failed to fetch", while everything else waits and sends itself; editing cardio opens the strength editor | Seen |
| Choosing "Private" looks done but is not until another button is pressed | Seen |
| Expanding a session on Training makes the list jump; centred dialogs, full-screen editors and toasts have an entrance but no exit | Watched frame by frame |
| Screen readers hear "Complete set 2" for the row shown as 1, without the exercise's name | Accessibility tree |
| The calendar keeps a blank sixth row on four screens; at 375x667 no session is visible on Training | Seen |
| Body's history table, the logger's two menus, Log cardio and Videos still have an older look | Seen |

**The owner's leads:** the cut-off goal label on Body, the "Goal" label over the chart line and exercise names on three or
four lines are all confirmed. A forgotten username or password does go through an admin, because sign-up asks for no
email; adding one needs an email service, so it is a decision for the owner.

**Leave alone, already good:** set entry and the rest bar, finger-following sheets, live workouts that survive reloads and
going offline, undo toasts, Social's loading and empty states, complete reduced-motion support, focus handling in dialogs.

### Text and buttons that break on a phone

A script opened 399 screen states as four sample accounts, resized them through phone widths from 320 to 440 px and
measured every line and box: 1,015 raw findings, 49 real problems. The tool is in [`tools/`](tools/README.md), and
builders run it on each screen they change. Not covered: the video logger, admin, sign-in dialogs, landscape, and a full
run with 200% text or in dark mode.

| Most seen | Widths | Fixed in |
| --- | --- | --- |
| Exercise list: names on two to four lines, "Dec / 22" | All, 320 to 466 | A7 |
| Workout header "Romanian / Deadlift", "WEIGHT / (KG)", "Workout / type" | 320 to 412 | A3 |
| Home: Up next names, the date, friends' activity line, one-letter lines in half-width cards | 320 to 430 | A8 |
| Calendar legend leaves one type alone on a row, on five screens | 344 to 400 | A8 |
| Training block dialog "8 / weeks", "No set / date" | 320 to 412 | A8 |
| Exercise picker filters "Body par", "Equipme" | 320 to 360 | B3 |
| Profile: "11h / 56min", "Joined December / 2026", own name | 320 to 380 | A16 |
| A friend's "…" menu opens past the edge of the screen, hiding "Block" | 320 to 466 | A16 |
| Collection titles with a lone "I" or "III"; tier V alone on a row | Most | A16, C6 |
| Body "February goal" cut; a goal label drawn over the line | 320 to 390 | A17, A16 |
| Exercise page: a date on top of the set, "at 83.3 kg BW · Tue 2…" | 320 to 360 | A17 |
| Split editor pushed off the screen by a long workout type | 320 to 440 | A18 |

**Why it happens:** fixed columns beside a name take the room first; long-word breaking is switched on for names; numbers,
units and dates are joined by an ordinary space; three or four equal tiles are kept at every width.

## B. Performance

**In short:** opening Relay is already quick (Home in about 1.4 s on a first 4G visit, 0.5 s when returning). What is
slow is everything after the first screen for people with a long history, the live workout on a slow phone, and one
action that stops the server for everybody.

### What people feel, strongest first

| Finding | Evidence |
| --- | --- |
| Every set ticked redraws the whole app 4 to 8 times, including Home hidden behind the workout | About 0.3 to 0.4 s a tick, 0.75 to 0.9 s to open the exercise picker, 1.1 to 1.5 s to finish (processor slowed 4x) |
| Three small looping animations (the ring on today, the presence dot, "working out") keep a slow phone half busy while nobody touches it | 2.6 s of work in every 5 s on Home and Training, 3.4 s in a live workout; under 0.2 s with them paused |
| After any change, the next opening reads the whole training history again four or five separate times | Heavy: 3.0 s of processor time instead of 0.14 s when nothing changed; 8.3 s simulated. Regular: 0.44 s |
| Importing a workout file stops the server for every member until it is done | 0.7 s for 3 months of workouts, 7.5 s for four years; 7.6 s simulated for one year |
| Other people's actions throw away your saved answers | One member changing their display name or border makes everyone's next opening a full recalculation |
| Saving cardio rebuilds every strength record; a weigh-in replays the whole history while nobody else can save | Heavy: 0.53 s against 0.012 s; weigh-in 0.52 s, 2.5 to 3.3 s simulated |
| Unchanged data is downloaded again, because the "has this changed?" answer follows a counter and not the content | 259 KB instead of 42 KB on the next day's first opening (heavy) |
| Home sometimes tells somebody with 1,650 workouts to "Log your first session" for about a second | 4 of 16 reopenings on a busy machine |
| An exercise page downloads friends' photos at 512 px to draw them at 36 px | 306 of 309 KB on phones with density 3; about 8.5 s on a poor link |
| Four style rules make every small change restyle every visible element | 3,053 elements restyled for one added set, 52 without the rules |
| Deleting a workout waits for "Checking awards…" | 0.95 s heavy, 4.1 s simulated |
| A first visit downloads two launcher icons the app never shows | 370 KB of 962 KB fetched in the background |

### What runs out first

Processor time, long before memory (140 MB at start, 190 to 315 MB in use), disk or database locks. A quarter of a
core gives about 34 openings a minute after a change for regular members, or 5 for somebody with years of history.

### What holds up from the recent performance work

Repeat reads (4 to 12 ms), unchanged answers (2 to 6 ms), Home's place in the queue, saving a workout (0.05 s regular,
0.17 s heavy), skipping the rebuild on restart, cheap live connections and quiet background use all hold. Sharing one
award history between reads does **not** hold above roughly 470 workouts, because its store refuses histories over 3 MB.

### Leads from the owner

- **All tabs stay loaded at once:** yes, on purpose. Hidden tabs cost nothing in style, layout or paint.
- **One script and one stylesheet:** the code *is* split by screen (112 script files). The main stylesheet is one file of
  687 KB (91 KB on the wire), of which Home uses 6%.
- **Sign-in logo:** confirmed, an 81 KB PNG for a 72 px square. Import logos and avatars drawn small are oversized too.

### Result: develop against all pull requests together (25 December)

Production builds of `develop` (6b2d36a1) and of everything combined, taking turns on a quiet machine with the Heavy account
(about 1,650 workouts). Browser figures: a 390 x 844 phone with the processor slowed 4x, medians of three rounds. Server
figures: uncapped, medians of five or six.

| What a person does | Before | After | |
| --- | --- | --- | --- |
| Save a weigh-in (server) | 580 ms | 12 to 19 ms | 30 to 50x |
| Save cardio (server) | 586 ms | 29 ms | 20x |
| Leave a workout open: share of the time the phone is busy | 71% | 3% | 21x |
| Leave Home or Training open | 48%, 57% | 2%, 2% | 26 to 30x |
| Open the Collection right after a change (server) | 332 ms | 61 ms | 5x |
| Progress of all exercises after a change (server) | 422 ms | 82 ms | 5x |
| Type a letter in the exercise picker | 416 ms | 116 ms | 3.6x |
| Open a set's weight | 362 ms | 142 ms | 2.5x |
| Open the exercise picker | 1,077 ms | 463 ms | 2.3x |
| Add a set | 403 ms | 195 ms | 2.1x |
| Tap Finish | 688 ms | 390 ms | 1.8x |
| Tick a set | 410 ms | 299 ms | 1.4x |
| Start, resume, confirm the finish | 836, 661, 1,175 ms | 702, 463, 844 ms | 1.2 to 1.4x |
| Look for new rewards; the check before a delete (server) | 372, 1,227 ms | 290, 809 ms | 1.3 to 1.5x |
| Switch tabs | 190 to 272 ms | 194 to 227 ms | about the same |
| First visit until Home: 4G, poor connection | 1.6 s, 7.2 s | 1.6 s, 7.4 s | the same |
| Open Relay again | 0.4 s | 0.4 s | the same, with 8 KB instead of 57 KB on 4G |
| Everything the server answers for one opening after a change | 533 ms | 557 ms | 5% slower |

- **10 times** was reached for saving cardio and weigh-ins, for a phone left alone with Relay open, and for undoing a long
  import (24.5 s to 0.5 s, measured in #697). A live workout is about twice as quick. Opening the app is not quicker.
- **While somebody imports a file,** Home for everybody else took up to 8.7 s and now takes up to 1.0 s (a year of training
  on a simulated small server, measured in #691).
- **Memory in a long session:** 12 rounds of finishing a workout and then looking at a lift, cardio, the history, Social and
  Body took Relay from 22 to 84 MB. With all pull requests, #756 among them, it goes from 25 to 37 MB and levels off.
- **What limits it now:** a first visit is the size of the code and styles on the line. In a live workout it is how much of the
  app is drawn again for each tap. On the server it is one small processor that works a long history out again after each
  change.
- **Not covered:** a real phone, Safari, the production server.

## C. Features, badges and borders

**In short:** very little is missing. The rewards are well drawn and the unlock moment is the best part of the app, but
people rarely find them, a new person's first look says they have failed, and long-time members wait up to 14 months
between awards.

| Finding | Evidence |
| --- | --- |
| Nothing leads to the collection: four empty hexagons on the profile, no count, no tip, no guide | Two taps from Home, but a member with 34 borders sees the same entry as a new one |
| A new person's first view is "0/12 days, Out of reach" in red | The picker opens on the current event, which cannot be finished any more |
| 33 of 73 borders silently wait for the "sex" setting, which sign-up never asks | A first workout that earns Bench Club I says nothing |
| Closing the unlock popup throws the remaining awards away for good | 11 awards in 5 popups: closing the second lost the rest |
| Editing a workout or deleting a weigh-in removes awards without a warning; deleting a workout warns well | Correcting 145 kg to 90 kg removed three borders |
| The daily streak ends on every rest day, and three borders need 7, 30 and 100 days without one | Training Monday, Wednesday and Friday never gets past a one-day streak |
| Long waits for experienced people | 9 awards after a month, 23 after a year, 35 after five; the longest wait is 423 days; no event from 1 February to 1 May |
| The finish popup undersells the workout | "All time Relative strength PR · 1.60x BW", no weight, reps or improvement; earned awards are not mentioned |
| Silent moments: first workout, weight goal reached, cardio goal met, coming back after a break | Seen in the app |
| A finished training block counts workouts from after its end | 3 workouts dated 21 to 23 December in a block that ended on the 20th |
| The first set of a new exercise is a warm-up and "Add set" copies it, so a beginner's workout saves as empty | Three sets logged, none counted |
| No "Repeat workout" on the web (the phone app has it), and past sessions and notes cannot be searched | Code and app |

**The owner's lead, two workout counts:** Home counts workouts without cardio-only sessions, chosen on purpose in an
earlier change; the Training header was left on the old rule. Both say "workouts". The same happens with sets (Home's
friends card counts warm-ups, Social does not) and Zone 2 minutes.

**What other apps do** (public pages, December 2026): weekly rather than daily streaks, a pause or repair for illness and
travel, celebrating comebacks, no rewards on body weight, progress shown where people already look, and training together
more than leaderboards.
