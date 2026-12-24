# Fourth wave: fixes from the second sweep (24 Dec, from 10:45 UTC)

Read first: WAVE3.md (its general rules all hold), BRIEF.md, BUILDER.md, /home/user/Relay/AGENTS.md, and the finding itself: s2/reliable.md (F1 to F10, proofs in s2/reliable/tests/) or s2/member.md (M1 to M12).
Entries: section D of docs/reviews/2026-12-24-app-review/CHANGES.md.

- These are faults in the live app. Start from the failing test, write it as a proper test in the repository, fix the cause at the root, and look for the same mistake elsewhere (say what you looked at). Keep the change small.
- **Accounts that already have the fault** must be healed too (by reading tolerantly or by a safe, reversible migration tested on the Heavy sample), not only new cases.
- Old app versions keep working with the new server, and the new app with the old server (AGENTS.md). Rules that both apps need go into a shared pure module.
- Nobody loses an earned border or badge (AGENTS.md): if a record rule changes, show with a test and on all sample accounts what happens to records, borders and badges.
- One pull request per change. Several changes by one builder: one after the other, each on its own branch with its own report r3/<folder>.md, handed back one by one with a SendMessage to "main" ("D2 ready: branch, head"), so a review can start while you go on.
- Release bullet: one short line per change in release.json and RELEASE-NOTES.md, directly before the bullet that starts with "**Small changes" (A17 puts its own after it); only what a member would notice. If two of these touch the same place, merge-tree tells you: move yours.
- Text a member sees: short, plain, calm. Pictures only where something visible changes (before and after at 390x844, light; 360 and 440 if the layout changed).
- PARITY.md: one line if the native app has the same fault in its own code. Server fixes reach both: `Platforms: both`.

| Change | Branch | Folder | Stacked on | Ports |
| --- | --- | --- | --- | --- |
| D1 The day is the member's | feature/members-own-day | own-day | – | 8367, 8368 |
| D2 Undoing an import never breaks Home (F8, M12) | feature/undo-keeps-splits | undo-splits | B12 origin/feature/quick-import-undo | 8369, 8370 |
| D3 A newer export never doubles workouts (F10) | feature/reimport-knows-exercises | reimport | D2 | 8369, 8370 |
| D4 A workout stays editable after merging exercises (F5) | feature/merge-stays-editable | merge-editable | – | 8369, 8370 |
| D5 Restoring a backup never shares more (F3) | feature/restore-keeps-privacy | restore-privacy | – | 8379, 8380 |
| D6 Cleared cardio numbers stay cleared (F2) | feature/cleared-cardio-stays | cleared-cardio | – | 8379, 8380 |
| D7 You see every comment on your workouts (F7) | feature/own-comments-visible | own-comments | – | 8379, 8380 |
| D8 A friend who leaves takes no reward with them (F6) | feature/kept-buddy-badges | buddy-badges | C6 origin/feature/rewards-for-years | 8387, 8388 |
| D9 Records on assisted and bodyweight lifts (F4, F9) | feature/records-assisted-bodyweight | records-assisted | – | 8387, 8388 |
| D10 After finishing without signal, Home moves on (M4) | feature/offline-up-next | offline-next | – | 8389, 8390 |
| D11 Finishing touches (M5 to M11) | feature/finishing-touches | finishing-touches | see notes | 8389, 8390 |
| D12 Closest swaps first (M1) | feature/closest-swaps-first | closest-swaps | – | 8389, 8390 |

## Notes per change
- **D1.** Idea: the app sends its own local date with every request (a header such as `X-Relay-Day`, from the one place that adds `X-Relay-Version`). The server keeps it per request (ContextVar) if it is a real date within one day of its own UTC date,
  otherwise it uses its own date, as now for older apps and the native app (record that in PARITY.md; mobile code may not change). One small module with `today()` that every `date.today()` in a request goes through; background work keeps the server's day.
  Look hard at: caches keyed by the day (read_cache.py), ETags, awards given "until yesterday", friends in other time zones, week starts, New Year, and daylight saving. CORS and the offline worker must let the header through. The test clock: run the server with TZ=UTC and TZ=Etc/GMT+12.
  No slower requests. You may instead choose another design if it is simpler and as safe: say why.
- **D2.** Accounts already broken must open again. Deleting an exercise elsewhere (delete, merge) must not leave a split pointing at nothing either. M12: the undo confirmation says so if a reward would go (`border_impact.py` does this for a single delete) if that is cheap; otherwise one plain sentence.
- **D3.** Names, renames, merges and matches chosen by hand are remembered (ImportBatch.exercises already holds ids and names). A workout that was deleted on purpose must not come back without being asked for. Say in the review screen how many were already there.
- **D4.** Decide what merging two exercises of one workout should give (their sets together in one exercise, in order, notes and photos kept) and heal workouts that already have two. Also split days, repeats and drafts. Undo if there is one today.
- **D5.** Restoring keeps today's sharing choices if they are stricter, and the preview says so in one line. Check every other setting in a backup for the same surprise (friends, live presence, notifications).
- **D6.** Both directions: cleared on the workout, cleared on the cardio session; imported values; older apps.
- **D7.** The owner of a workout sees, is told about and can delete every comment on it, whoever wrote it; blocked people stay hidden as now. Think about privacy both ways and write the rule in one sentence in the reference. #699/#691 touch neighbours: merge-tree.
- **D8.** The rule in AGENTS.md is about requirement changes, but losing a pinned badge because a friend left is the same disappointment. Keep what was earned with its date; no data about the person who left may stay (only a count or the unlock itself).
- **D9.** First write down in the report what changes for existing records, borders and badges on every sample account, then build. More help is never a record; less help is one. An empty weight on a bodyweight lift counts like 0 typed. Client (`workoutPr.ts`) and server must agree: shared cases in both tests.
  The backlog's open question ("records follow body weight") stays the owner's: do not change that rule.
- **D10.** Smallest honest version: if a waiting workout was started from today's split day, Home shows it as done instead of offering Start. One line says why Share and Resume are grey.
- **D11.** Focus under the tab bar, focus after swap/superset/delete, the dark line, "· 23 Dec 2026", "Find" in the tour, one name for the profile name everywhere (choose the word members meet most), a toast after pinning. S1 (#677) uses "Profile name": if that is the word to change, stack on it. A8 (#692) and A6 (#698) touch neighbours.
- **D12.** Only the order among equal matches changes. Test with today's library; try it with #676's library in a temporary merge.

## Speed (from s2/speed.md; prototype code in s2/speed/app2, finished code needs tests)
| Change | Branch | Folder | Stacked on | Ports |
| --- | --- | --- | --- | --- |
| D13 Long histories read once (findings 2, then 1) | feature/long-history-reads | long-history | B8 origin/feature/faster-awards if it touches the same code, else none | 8367, 8368 (after D1) |
| D14 Workouts not downloaded again (findings 3, 4, 6) | feature/no-repeat-downloads | no-repeat | B6 (#690) | 8379, 8380 (after D5-D7) |
| D15 Weigh-in on a training day (finding 5) | feature/quick-weigh-in-records | weigh-in-records | B7 origin/feature/narrow-record-rebuilds | 8387, 8388 (after D9, D8) |
| D16 Release start without a rebuild (finding 7) | feature/release-start | release-start | – | 8387, 8388 |
- **D13.** Build finding 2 alone first and hand it back as its own pull request if finding 1 turns out risky. Home got slower (0.5 to 1.1 s) in the prototype's rough run: find out why first. "Same as fresh" test for every kind of save.
- **D16.** Only if the set of files can be found by the code itself; otherwise write why not and leave it in the backlog.
