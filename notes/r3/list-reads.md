# B11. Reading workouts no longer fails while another device merges exercises

Branch `feature/workout-list-reads-once`, worktree `/home/user/wt/list-reads`, one commit on `origin/develop` 6b2d36a1. Pushed (4bf89ae6). No PR opened.

## What changed
A read of workouts takes about ten queries, and each saw the database at its own moment. When another device merged two exercises in between, a workout named an exercise that was gone and the read answered 500.

- New `backend/app/one_moment.py` (32 lines): runs a read so that all its queries see the database as it was at the first one. It is my earlier `BEGIN` patch, plus an end that always comes and a check that nothing was saved.
- Used in the list, the snapshot, one workout, the CSV export, a machine photo's workouts, muscle volume and an exercise's history (`tracker.py`), and in a friend's workouts, feed, timeline and friends list (`sharing.py`). The answers are built as before.
- One paragraph in `TECHNICAL-REFERENCE.md`.

## Which reads failed, and which are included
`build-list-reads/sweep.py` lands another device's change before every single query of a read, on sample data.

| Read | develop | branch |
| --- | --- | --- |
| `/workouts`, `/workouts/snapshot`, `/workouts/{id}`, `/workouts/export.csv` | 500 at 2-4 places, merge | always answers |
| `/muscle-volume`, a machine photo's workouts | 500, merge | always answers |
| `/progress/{exercise}` (its history) | 500 at 2 places, a workout deleted | always answers |
| A friend's workouts | 500 on merge, delete and edit | always answers |
| Friends' feed, timeline, friends list | 500 at 3-4 places, merge | always answers |

Develop also gave wrong answers without an error: with a workout saved again in between, the snapshot was a mix of old and new at 5 of 12 places, for example a workout without its exercises. The branch gave none of these.

**Same fault, left out:**
- **Home** (`/dashboard`): 500 at 3 places on merge. Inside one moment the settings are read one by one, so it goes from 30 to 46 queries. It needs a small change in `user_settings.py` first. This is the one worth doing next: every opening reads it.
- **Personal records:** 500 at 1 place, a workout deleted. One query more; cheap.
- **What deleting a workout costs in borders** (`/workouts/{id}/border-impact`): 4 places. It works the awards out twice, so the moment would be long.
- **An exercise's machine photos and weight mapping, and the list of machine photos:** 1-2 places on merge. No extra queries, a line each; outside the group you named.
- **Not failing:** archive export (already one moment), exercises, calendar, cardio, routines, training blocks, notifications, comments, reactions, a friend's profile, cardio, lifts and collection. Of these, a friend's profile, cardio, the earlier-history summary and last-used machine photos can mix two moments.
- **Not tested:** `/sharing/lifts/{id}` (answered 404 in my set-up).
- The award pages save while they read, so they must not use this.

## Proof
- **Forced changes:** on the branch every included read answered 200 with a merge or a deletion before each of its queries (447 tries), and with an edit for the snapshot, one workout and a friend's workouts.
- **A save inside such a read:** SQLite would refuse it at once, without waiting, as soon as anybody else had saved. That shows only with two people at once, so the helper fails any read that saved something and undoes it. Tested. If a save is already open when the read starts, the read fails and the open save is left alone. Also tested.
- **Saves are not held up.** Three phones reading the whole heavy list without pause while another member saves, 12 s: 153 saves on develop, 138 on the branch, median 13 ms on both, slowest 1.2 and 1.9 s.
- **The log file.** In that run at most 3.4 and 4.1 MB. SQLite cannot reuse the log while such a read runs. In an extreme run (80 KB saved 20 times a second, reads of 10 s overlapping without pause) it reached 32.6 MB, on develop 12.0 MB. It then stopped growing and its content was folded back; the file keeps its size until the app stops. A slow phone does not lengthen the read.
- **Cost** (sample-heavy, one lane run at load 61, 10 rounds, median, fastest in brackets):

| | develop | branch | queries |
| --- | --- | --- | --- |
| Whole list | 3,072 ms (2,583) | 3,346 ms (2,525) | 46, 46 |
| Whole snapshot | 3,429 ms (3,097) | 3,344 ms (3,084) | 47, 48 |
| Compact snapshot | 3,204 ms (2,507) | 3,466 ms (2,436) | 47, 48 |
| Three months | 85 ms (70) | 77 ms (70) | 11, 12 |

  The medians differ both ways and the fastest are equal, so I see no difference at this load. Same number of bytes.

## Tests
- `backend/tests/test_one_moment_reads.py`: 17 pass. The merge lands before every query of the list and the snapshot.
- Broken on purpose: 12 of 12 changes caught (no `BEGIN`, never ending, no check for saves, taking the write lock, the revision read outside, each read left out).
- Related backend tests: 457 pass. Merged with B5 (after its review), B6 and #683 without conflicts, the new tests of all four pass together (77).
- `ruff check`, `ruff format --check`: clean. The full suite was not run (AGENTS.md). No browser check: nothing on a screen changes.

## What a reviewer should attack
- Anything inside `one_moment` that is loaded later, after the read has ended (it would then see a newer moment).
- A read that saves on a path my tests do not reach: it would answer 500.
- The extreme log size on a server with little disk.

## Known gaps
- The reads left out above, Home first.
- No release bullet. Hardly anybody met this, and the sentence would sit exactly where B5's bullet goes. If you want one: "**Reading workouts:** Opening workouts no longer fails when another device merges two exercises at that moment."

## Draft PR text
**What changed and why.** Opening workouts could fail when another device merged two exercises at that very moment: the server read the workouts before the merge and the exercises after it. Reads of whole workouts now see one moment of the database. This covers the workout list, one workout, the CSV export, muscle volume, an exercise's history, and friends' workouts, feed and timeline.

**How it was verified and how to try it.** `python -m pytest backend/tests/test_one_moment_reads.py` lands a merge before every query of the list; without the change it fails. Reading a whole history of about 1,650 workouts costs the same as before, and saves are not held up. It cannot be tried by hand, because the moment is milliseconds long.

**Risks.** A read that also saves must not use this; the helper fails such a read so that a test finds it. SQLite's log file can grow more than before while very long reads overlap without pause (33 MB instead of 12 in an extreme run) and is reused afterwards. Home has the same fault and is not changed here.

**Android and iOS.** Suggestion, not tested on Android/iOS: open History on the phone while merging two exercises on the web.

**No media:** nothing visible changes.

Platforms: both (server only)

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01E9xbzckBUghFQX9mwxBQ5W
