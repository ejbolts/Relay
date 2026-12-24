# B11. Reading workouts no longer fails while another device merges exercises

Branch `feature/workout-list-reads-once`, worktree `/home/user/wt/list-reads`, two commits on `origin/develop` 6b2d36a1. Pushed (212dd7f5). No PR opened.

## What changed
A read of workouts takes about ten queries, and each saw the database at its own moment. When another device merged two exercises in between, a workout named an exercise that was gone and the read answered 500.

- New `backend/app/one_moment.py` (32 lines): runs a read so that all its queries see the database as it was at the first one. It is my earlier `BEGIN` patch, plus an end that always comes and a check that nothing was saved.
- Used in the list, the snapshot, one workout, the CSV export, a machine photo's workouts, muscle volume and an exercise's history (`tracker.py`), and in a friend's workouts, feed, timeline and friends list (`sharing.py`). The answers are built as before.
- Second commit: Home, personal records, and the check for lost borders before a delete.
- `user_settings.py`: inside such a read, an account's settings are still loaded in one query. It is a copy of its own, as old as the rest of the answer, and dropped with it. Before, any open transaction made each setting a query of its own (Home: 46 queries instead of 30).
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
| Home (`/dashboard`) | 500 at 3 of 25 places, merge | always answers |
| Personal records | 500 at 1 of 8 places, a workout deleted | always answers |
| Border check before a delete | 500 at 4 of 47 places, merge | always answers |

Develop also gave wrong answers without an error: with a workout saved again in between, the snapshot was a mix of old and new at 5 of 12 places, for example a workout without its exercises. Home mixed two moments at 20 of 25 places when a workout was deleted, but it did not fail. The branch gave none of these.

**Same fault, left out:**
- **An exercise's machine photos and weight mapping, and the list of machine photos:** 1-2 places on merge. No extra queries, a line each; not asked for.
- **Not failing:** archive export (already one moment), exercises, calendar, cardio, routines, training blocks, notifications, comments, reactions, a friend's profile, cardio, lifts and collection. Of these, a friend's profile, cardio, the earlier-history summary and last-used machine photos can mix two moments.
- **Not tested:** `/sharing/lifts/{id}` (answered 404 in my set-up).
- The award pages save while they read, so they must not use this, and do not.

## Proof
- **Forced changes:** on the branch every included read answered 200 with a merge or a deletion before each of its queries (447 tries), and with an edit for the snapshot, one workout and a friend's workouts. The three new ones: a merge, a deletion, an edit and a merge of photos before each query, 504 tries, all answered, none mixed.
- **A save inside such a read:** SQLite would refuse it at once, without waiting, as soon as anybody else had saved. That shows only with two people at once, so the helper fails any read that saved something and undoes it. Tested. If a save is already open when the read starts, the read fails and the open save is left alone. Also tested.
- **Reads that save still save.** I sent 34 reads for each sample account and a new one, 612 in all, with the stored awards deleted first (`reads_save.py`). Both versions stored the same 387 borders and 52 badges, gave the same answers, and every other table was equal (sign-in tokens aside). None of the reads that see one moment saves anything, on either version.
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
- **Cost of an opening** (second commit, one lane run at load 36, 9 rounds, eight reads worked out again; median, fastest in brackets):

| | develop | branch | queries |
| --- | --- | --- | --- |
| Heavy, whole opening | 427 ms (338) | 448 ms (313) | 101, 104 |
| Heavy, Home | 64 ms (56) | 66 ms (58) | 31, 32 |
| Heavy, border check | 851 ms (730) | 868 ms (820) | 49, 49 |
| Regular, whole opening | 181 ms (159) | 188 ms (163) | 100, 103 |
| Regular, Home | 37 ms (34) | 42 ms (37) | 31, 32 |

  Home was 2-5 ms slower in this run, so I measured it alone in one process, 80 rounds in turns: 34.1 against 34.3 ms for regular and 45.9 against 46.0 for heavy. So that was noise. The one extra query reads the settings at the moment of the answer.

## Tests
- `backend/tests/test_one_moment_reads.py`: 21 pass. The merge lands before every query of the list, the snapshot and Home. One new test in `test_user_settings_reads.py`.
- One existing expectation changed there: opening Home reads the settings twice, not once (for the account's revision, then at the moment of the answer). It still fails if each setting becomes a query again.
- Broken on purpose: 19 of 19 changes caught (no `BEGIN`, never ending, no check for saves, taking the write lock, the revision read outside, each read left out, a settings copy kept from before or after the moment).
- Related backend tests: 457 pass on the first commit; 294 in 17 files (Home, records, borders, badges, splits, blocks, sharing) on the second. The second commit merges without conflicts with develop, B5, B6 and #683. Merged with those three and B12, the new tests of all five pass together (105).
- `ruff check`, `ruff format --check`: clean. The full suite was not run (AGENTS.md). No browser check: nothing on a screen changes.

## What a reviewer should attack
- Anything inside `one_moment` that is loaded later, after the read has ended (it would then see a newer moment).
- A read that saves on a path my tests do not reach: it would answer 500.
- The extreme log size on a server with little disk.

## Known gaps
- The three machine-photo reads left out above.
- No release bullet. I still think nobody would notice: the change must land within the few dozen milliseconds in which the server reads Home, and the next try works. Your sentence would also not be right: a deleted workout made Home mix old and new, only a merge of exercises made it fail. If you want one, it can go after "Smoother everywhere", where I found no other branch's bullet: "**Two devices:** Home and your workouts no longer fail to open when another phone merges two exercises at that moment."

## Draft PR text
**What changed and why.** Opening workouts could fail when another device merged two exercises at that very moment: the server read the workouts before the merge and the exercises after it. Reads of whole workouts now see one moment of the database. This covers Home, the workout list, one workout, personal records, the CSV export, muscle volume, an exercise's history, the border check before a delete, and friends' workouts, feed and timeline.

**How it was verified and how to try it.** `python -m pytest backend/tests/test_one_moment_reads.py` lands a merge before every query of the list; without the change it fails. Reading a whole history of about 1,650 workouts and opening Home cost the same as before, and saves are not held up. It cannot be tried by hand, because the moment is milliseconds long.

**Risks.** A read that also saves must not use this; the helper fails such a read so that a test finds it. SQLite's log file can grow more than before while very long reads overlap without pause (33 MB instead of 12 in an extreme run) and is reused afterwards.

**Android and iOS.** Suggestion, not tested on Android/iOS: open History on the phone while merging two exercises on the web.

**No media:** nothing visible changes.

Platforms: both (server only)

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01E9xbzckBUghFQX9mwxBQ5W
