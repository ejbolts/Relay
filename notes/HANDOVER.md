# Handover (paused 23 Dec, ~22:10 UTC, usage limit)
Agents that can be resumed with SendMessage in the same session: A1 a5104b5e0e2663c17, A2 a81b57a9f7657173f, A4 a8b5d8b458e03a219,
A8 a30a74fcbd9b7d847, A9+A18 a53293f9c64551476, B1 a19658259be38279f, B3 a93b66d51ca35e566, B4 a41acd7faff260527,
B7 builder aa5c68946391bc082 / reviewer af968b932e3a2caa6, B8 builder af3bb97c660a700f5 / reviewer a10089f668ed48d36,
C1 builder a700c7c9946a3a7cc / reviewer ab00bddf3949f1fa0, C2+C6 a1425f70d556b95a9, C3 builder a641f102df562328f / reviewer ae6460e7301ea1ee4, preview a3ad1c61d0aea9c7c.
Resume at most 4 to 6 at a time; run the timing comparisons (A1, A2, B3, B4) FIRST while the machine is quiet.
Next free ports 8295+. After each PR: pr.py <change> <branch> <title>, subscribe, CHANGES.md status.
Then start: A3, B2, B5, B6, A6, A7, A10, A12, C9, C12, A16, A17; after them A5, A11, A13, A14, A15, B9, B10, C4 to C8, C10, C13.

# Rebuilding the machine
scripts/restore.sh on this branch rebuilds everything: packages, /home/user/relay-base (untouched base build for "before"),
one worktree per paused change in /home/user/wt, the preview's folder, these notes in /tmp/relay-review, and the sample data.
Lost with the old machine: the resumable agents above (start fresh ones with BUILDER.md or REVIEWER.md plus the handover note),
screenshots and recordings that are not in a pull request (retake), measurements' raw logs (the reports hold the numbers).
The sample data is made relative to the day it is created. A new set does not match pictures, timings or the wrapping
baseline of 23 December: take "before" again from relay-base on the same new set.

## Pictures in pull requests (24 Dec)
Text sent to GitHub from this machine arrives with image tags and links to github.com / raw.githubusercontent.com turned into plain text (undocumented). Do not disguise them. `pr.py` now posts text without pictures and links, pushes `README.md` with the full text and pictures to `pr-media/app-review-2026-12-24/<change>/`, and `pictures.py check <number> <change>` reads both back as GitHub renders them. Always run that check. In chat, links work.

## Usage limits (24 Dec, asked for by the user)
Read them with list_events (this session, kinds ["rate_limit_event"]): `unifiedWindows.five_hour` and `.seven_day` with `utilization` and `resetsAt`. Log in /tmp/relay-review/usage.log. An hourly scheduled task ("Relay review: usage check and resume", minute 23) wakes this session, also after a reset. Stop safely when the pace would reach 95%; otherwise use what is there. Delete the scheduled task when the review is done.
QUEUE after the reset (24 Dec 03:41): reviews of B5 (imports) and B1 (no-false-empty, contains #680); A4 recheck running
A6 also takes two light-mode faults seen on develop: the red error box is drawn dark in the light theme; the tab bar's ringing bell is white on pale blue (`lightMode.css:279` wins over `.ringing`).
C11/#679 or a later change: the weekly review popup can open although it is marked as seen today when answers are slow (seen by B1's builder on develop; check first).
Paused at 03:46 because of the 5-hour limit, resume after 04:20: C6 builder a1425f70d556b95a9 (rewards-years), B6 builder a421edc1e712f11db (unchanged).
03:50: B6 finished as well (feature/unchanged-stays-on-phone 7076c936, r3/unchanged.md); review queue: B5, B6 (privacy: another person's answer must never be reused), B1. Its builder a421edc1e712f11db is free: next B11 (build-imports/one-read.diff).
A16 also: in the Collection the details above the border list do not scroll; from 150 % text (or 320x568) the list is mostly out of reach, on develop too (r3/review-rest-rewards.md).
24 Dec 04:05: open and checked: #684 (A2), #685 (A4), #686 (C2, after #682). C6 builder must merge feature/rewards-allow-rest (312e8297) into feature/rewards-for-years: both C2 review fixes are already in it; `holdUnits` now lives in profileBorderLabels.ts.
04:14: A1 second look by a3e028b33a09c7c85 running (c22f7dec)
04:25: running: A1 second look, A3, A8, B3, B4, B5 review, C6, B11, A9 (then A18), and new: B6 review, B1 review, A6 builder (wt/readable, 8321-22), C9 builder (wt/repeat, 8323-24). Next free ports 8325+. Next builders: A7 then C12; A10; C13 then A13; A12 after B1's review; B2 after A3.
agents: B5 review ae9839f51918db444, B6 review a358fd7138cbc9094, B1 review ac7c1ccceaf935777, A6 a436515825d1049e3, C9 a83c80d91d95ed5e4, A9/A18 a53293f9c64551476, C6 a1425f70d556b95a9, B11 a421edc1e712f11db, A1 review a3e028b33a09c7c85
04:30: A8 review started (ports 8325-26).
04:40: #687 (B4) open. A7 builder started (wt/exercise-list, 8327-28), then C12.
B6: before its PR, move its TECHNICAL-REFERENCE paragraph so it does not conflict with A1 (#688?)
04:45: #688 (A1) open. A19 (sign-out) by a5104b5e0e2663c17.
A11 also: the weekly review popup opens although seen today when answers are slow: frontend/src/appNotices.ts:45 gives up after 4 s and treats 'unknown' as 'not seen'; App.tsx:2640 does not wait for the notices either (r3/review-no-false-empty.md).
05:16: B1 fixes by a19658259be38279f, A8 fixes by a30a74fcbd9b7d847, B3 second look by ae06cf78e5a1115fb. Usage pace 34 %/h: at about 88-90 % of the 5-hour window have everybody commit, write handover and stop; resume after 09:20 UTC.
05:22: B5 fixes by a421edc1e712f11db, then B11.
05:30: #689 (B3) open. B6: lead fixes tests in wt/unchanged (uncommitted until green), then PR. C6: a1425f70d556b95a9 makes Collection details scroll (takes that point off A16).
05:35: #690 (B6) open.
06:02: #691 (B5) open. B11 gets Home, then B12 (cheaper undo) by a421edc1e712f11db.
06:07: A19 review started (ports 8329-30).
06:14: B1 fixed and checked by lead (bddc6c9d); pr/no-false-empty.md ready, replace #A6NUMBER, title 'Say what could not be loaded instead of looking empty'.
06:17: A3 built (aa2ce80d), review started (ports 8331-32). Notes for A15/B10/C7/C8 in r3/set-rows.md.
06:25: C9 built (c60223db), builder adds supersets, then review. Follow-up candidate: reloading before the server answered a NEW workout can show a false "Workout sync conflict" (on base too; /tmp/relay-review/repeat-workout/lost-answer.mjs). #688 (A1) may fix it already: check there first.
06:22: A7 built (4df92243), review (ports 8335-36). C12 started by a03a9c89c5cb57353. patch-pr.sh changes a sentence of an open PR safely. #688 also fixes the false sync conflict.
06:31: A6 built (653e27d5), review (ports 8337-38).
06:48: #692 (A8) open.
06:48: A16 then A17 by a30a74fcbd9b7d847.
06:55: #692 frontend check red: old race in CardioScreen.tsx:149 (scrollIntoView in jsdom, on develop too); fix '?.(' pushed to #692. If another PR shows the same error, port the same line. B11 (212dd7f5) and B12 (a061f19e) need reviewers.
07:03: A19 fix by me 86f7e8cb pushed, app check running on 8333 (del.mjs slowpush-B), then PR (media/sign-out). A7 review: merge after fixes; I do the 3 fixes myself in wt/exercise-list.
07:11: C6 built (ab86b9a7), reviewer to start after 09:20 (report r3/rewards-years.md, PR after #686).
07:13: #693 (A19) open, after #688. C9 built (00b8d8ba), reviewer started (8341-42).
07:18: A6 review: fixes with builder a436515825d1049e3. A7: my 3 fixes uncommitted in wt/exercise-list (tests ok, January ok, checks on 8334).
07:20: #694 (A7) open.
07:33: A9 built (5c6ad0d5, r3/unsaved.md), reviewer after 09:20. A18 continued by a53293f9c64551476. #692-#694 green.
07:52: A3 review fixes by me (wt/set-rows, place guard etc.), app check on 8333 then PR; A6 fixed aef41afb -> read diff, PR, then B1's PR; C9 fixes with builder a83c80d91d95ed5e4 (review r3/review-repeat.md).
08:00: #695 (A3) open.
08:04: USER (08:0x): 'Remove the plus and minus 2.5kg on the live logging screen. That's completely unnecessary' -> removed from A3/#695 (code, tests, notes, docs). Never bring back weight step buttons in any change (C8 too).
08:09: #695 updated without step buttons. Next PRs: B11 (r3/list-reads.md), B12 after #691 (r3/import-undo.md), A6 (r3/readable.md, aef41afb), B1 after A6, C9 (09a54547, r3/repeat.md). Reviews to start after 09:20: C6, A9, C12.
08:09: #696 (B11), #697 (B12, after #691) open.
08:13: #698 (A6), # (B1, after #680) open. Next: C9 PR.
08:15: #699 (B1), #700 (C9) open. 24 PRs open incl. docs.
08:16: C6 reviewer started (ports 8343-44, r3/review-rewards-years.md). After 09:20 start reviewers for A9 (8345-46) and C12 (8347-48) + new builders.
08:17: WAVE3.md written: table of branches/folders/ports for all remaining changes. Launch at 09:20.
08:33: A16 built (feature/profiles-in-one-piece f3b116ba, wt/profile-wraps, r3/profile-wraps.md, media/profile-wraps/). Review 09:23 (ports 8367-68; attack useMenuOnScreen.ts). A17 builder (same agent) starts 09:23; give it also problem 35 (friend requests "Ellis Fa…", "Asked 23 / Dec 2026"). C6 fixes: "Unlocked 21 Dec / 2026" at 320-350 px (problem 34).
#680 follow-up (optional): "My splits" in the Consistency card at 200 % text runs past the card (base too).
08:34: A16 reviewer started (8367-68, r3/review-profile-wraps.md)
08:46: C6 reviewed: fixes in r3/fixes-rewards-years.md (one must: double tap changes the worn border; my rule change: Eight+ Seasons count all months ever). Send to C6 builder a1425f70d556b95a9 at 09:23. Then a short recheck (same reviewer a16b45ebda489f502), then PR (after #686), then REWARDS.md lines 47-70 and 137, then C5.
08:51: C6 builder on fixes (8327-28); reviewers A9 (8345-46, r3/review-unsaved.md) and C12 (8347-48, r3/review-search-sessions.md) started. So the ports in WAVE3 for C13/A13 become 8371-72 and for A12/C4 8373-74.
08:58: A16 reviewed (must: menu hook; should: time tiles); fixes sent to its builder. A17 goes to a NEW agent after 09:23 (notes in r3/notes-for-a17.md if written).
09:08: C12 reviewed; fixes in r3/fixes-search-sessions.md -> send to builder a03a9c89c5cb57353 at 09:23.
09:14: A9 reviewed; fixes in r3/fixes-unsaved.md sent to its builder (also on A18).
09:19: C6 fixes done (52b70f86), my diff check ok; recheck by its reviewer, then PR after #686. Target ~8-9 agents (≈20 %/h fills one 5-h window exactly). First group at 09:20: C6 recheck, C12 fixes, A10, A12, A11, C7, C10, B9, C13, A17 + running A16 fixes, A9 fixes/A18. Second group as slots free: A5 (after A9), C5 (after C6), B2, A14, then the stacked followers C4, A15, C8, A13, B10.
09:22: WAVE RUNNING (internal ids): A10 ac7ef98b71801cd0e (8349-50), A12 a1193291394cc701d (8373-74; then C4), A11 ab4262ea2a46bf76b (8351-52), C7 a5a763f9e84184602 (8355-56; then C8), C10 a970fe995875e255f (8359-60), B9 ae66016da8a676896 (8353-54), C13 ab49df958c8a2a979 (8371-72; then A13), A17 ac954a75986b19f68 (8375-76); C6 recheck a16b45ebda489f502 (8343-44); C12 fixes a03a9c89c5cb57353; A9 fixes + A18 a53293f9c64551476.
Next: A16 PR (all fixes verified), text from r3/profile-wraps.md.
09:21: #701 (A16) open.
09:32: measuring tool fix in wt/measure-bytes (feature/measure-real-bytes, uncommitted; test run mb.sh -> mb.log); then PR (tooling only, no version bump). C6 PR text ready: pr/rewards-years.md (waits for recheck; after #686). A16 = #701.
10:06: EVERYTHING STOPPED at 09:33 (most likely C10's agent killed its shell's parent = the claude process; reported by it; rule added to WAVE3.md), machine booted again 10:02. Disk intact. lanes.py + memwatch.sh (memwatch.log/.pid) started again. Uncommitted work saved in wip/. Resuming all 11 agents. To do by me: smoke test measure-bytes (tabs, flaky) -> commit -> PR.
10:20: #702 (A9) open. Second sweep running: speed a280bd5e8c955e895 (first reviews measure-bytes; PR text pr/measure-bytes.md ready), reliable ae86bea1305050bfa, member a35fb64814056848f; brief SWEEP2.md, reports s2/. Combined build = wt/preview f4609a76 (#676 + all open PRs). C3/C2/C9 got tiny commits so that all open PRs merge without conflicts. In-progress branches with conflicts to fix at hand-back: C6 & C10 x C3 (UnlockSpotlight.test import: merge origin/feature/rewards-allow-rest again), A11 (merge origin/feature/keep-unlocked-rewards again), A17 x #698 bodyScreen.css, C13 x #688 appDialogs.css, C10 x #701 PARITY.
10:3x: #703 (C12) open; A5 building (a8f3d51023389999e).
10:3x: #704 = measuring tools. #703 needed its route file in select_checks.py.
10:35: #705 (C6) open; C5 started.
10:48: second sweep: member done (s2/member.md), reliable has F1-F10 (s2/reliable.md), speed running. New section D in CHANGES.md, table WAVE4.md. #692 needs a fix for enlarged text (M3). Release text: write a short draft of the 1.5.0 notes at the end (M2).
10:55: started: C5 a5aec8aeea05d9113; D2-D4 a20e054eedb33122c (8369-70); D5,D7,D6 a87c8d4afe98645b0 (8379-80); D1 aa5f7902c2afad8c9 (8367-68). member sweep a35fb64814056848f done. Running now 16. Load ~50: start nothing until some end. Then: D8+D9 (after reliable's report; profile_badges), D10-D12, B2, A14, A15, C4, C8, A13, B10; #692 fix for 115 % text (M3).
10:58: B9 built (5d2cbd5c), in review (8391-92). reliable sweep done.
10:59: D9+D8 a87042b40223eec4a (8387-88); B9 reviewer aa52881d681bb980b. I fix M3 on #692 (wt/home-wraps).
11:10: A18 built (7125ef1b), in review (8283-84). C4's release bullet must go elsewhere: after 'Rest days' conflicts with A17, after 'Imported training' is A18's.
11:18: #692 fixed (e6668791, one row at large text). usage 57 %.
11:25: OWNER sent an outside review of #684, #695, #700, #703 (codex/findings.md): FIRST PRIORITY. #700 -> a83c80d91d95ed5e4, #703 -> a03a9c89c5cb57353, #684 -> me.
11:24: D2 built (c9046cd2), in review (8393-94). #684 fix: tests+fix in wt/back-off, tsc running, then commit+push+PR text.
11:28: #684 fix pushed (5285018d), PR text updated; tsc result pending.
11:52: B9 reviewed (merge after fix): blob: preview fixed by me; NEXT: build, picture 412x915@2.625 with review-small-faces/pick.mjs, PR text from r3/small-faces.md, pr.py. #703 fixed (b7e0fd54, CI green), report pending. C10's report nearly done.
11:55: C7 built (a8039ec5) -> needs reviewer (after the limit), then C8 by a5a763f9e84184602. D2 reviewed: merge after 2 fixes, I do them (wt/undo-splits): wording + reconcile_profile_awards in undo_import_batch.
11:58: speed sweep done: D13-D16 planned (WAVE4.md, CHANGES.md). D2 fixes in progress by me.
12:01: D5 ready (c6f76604, r3/restore-privacy.md) -> needs reviewer; D7 stacked on it. For the owner: accounts already widened by an old restore are not changed; read-only query in the report.
12:08: D2 fixed (pushed), PR text next. B9: preview picture running, pr/small-faces.md written; then pr.py small-faces.
12:10: OWNER sent ROUND 2 of the outside review (highest priority): #688 lost sets, #693 leftover check-ins, #691 registration retry, #703 and #700 read races. Full text: codex/round2.md; patches in codex/round2/. Others: stop and save.
12:12: round 2 of the outside review handed out: #688+#693 to A1's builder, #691+#697 to B5's builder, #700 and #703 (now stacked on #696, one_moment) to theirs. All other builders told to save and pause (88 %).
C10 finished (08e83caf, r3/edit-warning.md): needs reviewer; the D1 line is in its report. It found: list shows old numbers 5-26 s after a save on a slow line (also on base; related to A10's keepConfirmedSaves).
12:14: B9 = #706 open. D2 PR text ready but its dialog pictures show the old sentence: retake first.
12:16: D5 (c6f76604) needs reviewer; D7 (61999dca) left: before pictures + PR text; D6 (9b003f1a) WIP, clean-up may wipe imported totals; D1 (fde50f59) nine test files + trial merges left. All pushed, notes in r3/.
09:33 stop: cause was most likely C10's builder killing the parent (claude) process, not memory.
12:20 PAUSED STATE (all pushed; how to go on is at the top of each r3 report; resume the same builder):
- D3 4ab7ae49 READY FOR REVIEW (first merge ffc31e70 from D2, rerun two test files). D4 e1ecce61 WIP (merge-editable.md).
- C10 08e83caf READY FOR REVIEW. D5 c6f76604 READY FOR REVIEW. C7 a8039ec5 READY FOR REVIEW.
- A18 review paused, leaning "merge after fixes" (review-split-wraps.md): browser page crash once on sample-edge must be cleared up; 125 % text at 320 px.
- A10 37cf4d62: left related mobile tests, wider backend tests, pictures, wrap check, PR text. Its App.tsx fix (confirmed workouts vanished 17 s) needs careful review.
- A5 1ab95d56: one AppWorkoutRecovery test fails (cause unknown), typecheck, browser Back, pictures.
- A11 a18ef6d7: two app cases, time from Done to reward, tests, pictures.
- C5 d0353900: timing, 320-370 px row, pictures, PR text.
- C13 2ccdd3e6: run weigh-in/final.sh, two pictures. DECISION for me: Home check-in field is replaced by a late server answer while typing (base too; a test wants it) -> a typed number must never be replaced: fix it, change that test with reason.
- D1 fde50f59: nine test files, trial merges with C10 and B5. D6 9b003f1a WIP, D7 61999dca pictures + text.
- Still running at 12:20: A1 builder (#688/#693), B5 builder (#691/#697), #700, #703, A12, A17, D9.
12:23: A12 paused 5943b4b4 (409 from an older app to prove first; missed-day.md). D8 cb464b70 READY FOR REVIEW (stacked on C6, buddy-badges.md). D9 paused d56db755 WIP (records-assisted.md).
12:28 SAFE STOP (owner reminded, 92 %). #706 (B9) and #707 (D2, after #697) open, both need CI watched; #707 not subscribed yet.
Round 2: #703 fixed 7e43b291+15730ba7, #700 fixed ab877d49 (both now after #696; I read both diffs, right). #688/#693 and #691/#697 in progress when stopped.
NEXT after reset, in this order: (1) resume builders of #688/#693 and #691/#697; (2) fresh independent reviewers for the round-2 fixes, #688 first, and for #700's 581 lines; (3) PR texts of #700/#703 (+"Merge #696 first"), #688, #693, #691, #697, #684 done; (4) joint test #684+#695+#696+#700+#703 (search old workout, repeat, log its sets) in wt/preview; (5) check GitHub checks; (6) ONE report to the owner for round 1 + 2 per PR; (7) reviewers for C7, C10, D3, D5, D8; (8) resume paused builders.
12:33 HAND-BACKS: #703 done 15730ba7 (left: merge check, three test files, checks). #700 done ab877d49 (left: checks, app drive with repeat-workout/codex/way.mjs in wt/repeat-tmp, NO automatic test of search->repeat path: add one). #691 28ce496c WIP: one commit at the end; left: test_imports_do_not_block, test_auth, test_tracker full, manage.py tests, look for other early commits, then merge into #697 and undo-keeps-splits (#707). A17 paused 8ad8baed (page-wraps.md). Only #688/#693's builder was still writing.
12:38 ALL STOPPED. #688: only the failing test is pushed (3c06f086), so its Frontend checks are RED ON PURPOSE; cause + design + next commands in r3/safe-removal.md "round 2". #693 item 2 not started.
Before building #688's fix, weigh a simpler form with the builder: server remembers the last saves it applied (id + revision) and returns them with the draft; the phone picks the base itself; the server refuses a late or repeated save. Migration: D3 already adds 0076_import_memory -> agree on numbers/down_revision, no two heads.
Resume first: a5104b5e0e2663c17 (#688 then #693), a421edc1e712f11db (#691 -> #697 -> #707).
12:25: owner said one agent may use the last 6 %: #688's builder (a5104b5e0e2663c17) resumed alone, then #693. Migration 0076 = #688; D3's import_memory must become 0077 on top of it. CI green: #706, #700 (ab877d49), #691 (28ce496c). Owner keeps the full reset for later (expires 25 Dec 07:59 UTC).
12:47: #688 9ac9cdaa Mobile checks failed on split.test.tsx 'picks existing exercises only' (4 s wait for a sheet, passed on a23ffbd4; only a web test file differs): one re-run allowed, started by background job.
12:56: #688 fixed 9ac9cdaa, #693 fixed aaa4493b, both green. All five round-2 cases fixed + green. PR text sentences: r3/safe-removal.md, r3/sign-out.md, repeat.md, search-sessions.md, imports.md. Open: independent reviews (#688/#693 first), #691 -> #697 -> #707, joint test, PR texts, final report. Not covered in #688: two tabs of one browser share the list of unanswered saves.
13:0x: #691 merged into #697 (94f51a69) and #707 (ab45f90a), five test files each, see above; checks pending. Reviewer of #688 ad5a939fb464797bd running -> r3/review-round2-688.md
13:05: #697 checks: frontend+mobile green, backend running. #707 ab45f90a Frontend red by a race that is on develop too: CardioScreen.test.tsx has no scrollIntoView stub (CardioScreen.tsx:149 calls it in a frame) -> one re-run started by a background job. TO DO in A10 (cardio-without-signal): add the stub in CardioScreen.test.tsx as other test files do, say why in the commit.
13:2x: REVIEW of #688: MERGE AFTER FIXES. Must fix: discarded workout comes back on one phone (fix-discard.diff, reviewOther.test.ts in /tmp/relay-review/review-688/). Should: 2-5 (fixes.diff), notes r3/review-round2-688.md. Then into #693.
13:25: 98 %. #688's builder rounding off: 862f674d..0e456196 pushed (discard, sign-out, tabs, forgotten save); left: save size, final long run, merge into #693, checks. #707 ab45f90a, #697 94f51a69 green. NEXT at 14:23: resume it first, then the reviewer ad5a939fb464797bd for a short second look, plus fresh reviewers for #700, #703, #691; joint test; then the paused builders.
13:30 ALL STOPPED at 98 %. #688 head a96ffea8 (save size WIP; left: pytest, lint, wider tests, real API, checks, then into #693). New finding D17: a phone that never got the answer to a workout's FIRST save can finish it and silently drop sets another device logged in it (older than this round; own change, stacked on #688). Add D17 to CHANGES.md.
14:32 RESUMED, new window until 19:20 UTC. Running: a5104b (#688, #693, D17), a2ac2cd38deeffbbc (review #691/#697/#707 -> review-round2-691.md), a96c3387fe11ad905 (review #700/#703 + joint test -> review-round2-700-703.md), ad9fe (A18 review), reviewers C7, C10, D5+D8, builders C13 ab49, D7/D6 a87c, D3/D4 a20e, A10 ac7e. Waiting: A12 a119, A11 ab42, A17 ac95, A5 a8f3, C5 a5ae, D1 aa5f, D9 a870; second look #688 by ad5a939fb464797bd. New rules in WAVE5.md.
14:3x: D7 61999dca in review (a7e55, after D5+D8). D6: clean-up dropped, tests running.
14:47: #688 c13d11c0 green; second look by ad5a939 running.
14:5x: D5 + D8 reviewed: merge after fixes, sent to a87c (D5) and a870 (D8, then D9).
15:0x: review of #691/#697/#707 done: merge, no must-fix. a421 closes finding A on #691 (then into #697, #707), then D18 no-half-saves.
15:1x: C7 reviewed: merge after 3 fixes -> a5a763f9e84184602, then C8.
15:1x: D5 fixed adbca814, second look by a7e55; D7 head 7dd25cc2.
15:1x: D5 = PR (see next line)
D5 = #708 open.
15:2x: D8 fixed 6066a0f7, second look by a7e55.
15:2x: C10 reviewed: 2 must-fixes + gap -> a970fe995875e255f.
15:15: #693 c5660342 green, contains #688 c13d11c0: yes
15:20: #688 second look: MERGE at c13d11c0 (no must-fix; gap 1-3 -> D17). #693 c5660342 green, contains it. D8 = #709 (after #705). D7: 2 must-fixes, a87c on it. a7e55 and ad5a finished.
15:27: #688 text updated (round 2, risks). #708 Frontend red only from the CardioScreen scrollIntoView race (4,293 tests passed); one re-run starts by itself when the run ends (NOT a second one). #697 red on the older head, a421 pushed 7ea05743, running.
15:3x: #691/#697 red on older heads: own test expected a gap between two saves in sign-up; there is none any more. Test adapted (0794def1), new heads running.
#708 re-run started (the only one).
15:3x: #693 done, evidence in r3/sign-out.md; D17 first version 7f00ddbe.
15:3x: A18 reviewed: merge after fixes (overlapping remove/arrow) -> a53293f9c64551476. Slots: a5104 D17, a96c joint, ab49 C13, a87c D7/D6, a20e D3, ac7e A10, a870 D9, a421 D18, a5a7 C7, a970 C10, a532 A18.
15:35: PR texts of #691, #700, #703 prepared in pr/*.md + .body.md; post when green/reviewed (fix-pr-text.sh).
15:45: #691 0794def1 green, diff read by me (answer built before the commit; failing live notice only logged), text posted. #697 green. No conflicts between #691/#693/#707/#708/#709 and any open PR. #707 backend check still running.
15:48: a421 job 1 done (two new tests, both fail on 28ce496c); D18 built on feature/no-half-saves, checks running.
15:50: joint review: F2 must-fix (#700 quadratic for warm-up-only exercise), F1 (wait not visible in modal), F3 -> a83c80d91d95ed5e4 (8411-12). Joint test patch 703-search-repeat.test.patch belongs on #703 after merging #684+#700. Order: #684 before #700.
15:55: D7 a4978db6 second look + D6 e2b7278a first review -> a7e55. a87c idle (free for a new build). Order D5 -> D7 -> D6.
16:00: resumed D1 (aa5f) and A17 (ac95). PR text for D7 ready: pr/own-comments.md, open after a7e55's second look.
16:05: D3 58e5e292 (no migration any more; on #707) -> new reviewer (8401-02), r3/review-reimport.md. a20e on D4.
15:32 (clock): C13 4c8ca20e -> new reviewer (8413-14), r3/review-weigh-in.md. ab49 idle, next A13.
15:36: D4 a3db7e70 -> new reviewer (8415-16), r3/review-merge-editable.md (question: repair at start or only on edit?). a20e idle -> next D15/D16. #703 and D4: two shared release lines, keep both.
15:38: D7 = #710 (after #708).
15:43: D9 56bb05c4 -> new reviewer (8417-18), r3/review-records-assisted.md. a870 idle. Owner's/backlog: assisted lifts in suggestions, rankings, charts.
15:47: JOINT TEST PASSED. Verdicts: #684 merge, #695 merge, #700 after F2 (a83c on it), #703 merge last. Order #696, #684, #695, #700, #703. D19 first-start-filled -> a03a9 (8419-20); then #703 gets #684+#700 merged in + joint test patch.
Stop-safely moved to 17:12 UTC (pace 33%/h).
15:49: a421 pushed a test + comment change so #691 fits D18: #691 916735cc, #697 74c3233a, #707 8c64bf03, all green; no app code changed. #700 has 8a15de87 (F1-F3), backend running.
15:52: D18 f2730e0c -> a2ac reviews (r3/review-no-half-saves.md). #710 green. a421 idle.
15:54: C10 fixed e54f1087 -> second look a44138. a970 idle.
15:57: C7 fixed daee38b7 -> second look acf7. C8 on feature/one-number-one-meaning (stacked on C7) by a5a7. C10 PR text ready: pr/edit-warning.md.
15:59: C13 reviewed: must-fix (low weight announced) + double tap -> ab49; then A13 (stack on C13 + #679).
16:06: C7 passed second look (daee38b7: merge). Conflict with #684 in workoutSets.ts resolved by me in wt/first-workout (merge not committed until tests pass) -> then PR 'Merge #684 and #695 first' (pr/first-workout.md).
16:10: D6 = #711 (after #708, #710). D11 also gets: Cardio metrics dialog dark fields in light theme. D6+D4: ship both (merged cardio exercises doubled at rebuild). Machine at load 95: start nothing new.
16:13: C7 = #712 (after #684, #695; 2c692b5f has #684 merged by me, 353 tests). #700 final bfc7533c green, waiting for a83c's hand-back, then tell a03a9 (#703).
16:20: D4 reviewed: must-fix x3, repair at start dropped (decision) -> a20e. D3 reviewer still running.
16:22: D3 reviewed: merge after fixes -> a421 takes over (a20e has D4). #711 green.
16:26: D17 059dbbd4 -> ad5a reviews (8423-24). a5104 idle.
16:32: STATUS.md entry written. #693's fix (d777347a) read by me: correct. 
16:36: C10 = #713 (after #686, #696). D20 (join during save) added, not started. #712 green.
16:40: D1 fde50f59 done, to be reviewed by a44138 (ports 8425-26). Merge notes: C10/#713 replace_workout must become member_today() (own-day test fails until then); B5 #691/unchanged-stays-on-phone one line in test helper (r3/own-day.md).
16:46: D18 reviewed: H1+H2 -> a421 (then back to D3). a2ac idle, D1 with a44138.
16:55: #700 bfc7533c final, text posted. a03a9 does #703 (merge #684+#700+joint test), then D19. a83c idle.
17:02: OUTSIDE-REVIEW.md drafted in docs folder (NOT committed; @@703@@ placeholder to be filled when a03a9 reports).
17:10(16:46 real): D9 reviewed: 3 must-fix -> a870 (8387-88). D4 told of the #683 combination. Stop moved to 17:26 UTC. #713, #712 green; #703 head 51b8be9d green, joint test pending (a03a9).
16:56: #703 head 3eacc0f2 (joint test in, backend CI running; text prepared, not posted). D3 ff77991f -> aadd recheck; D18 d76daa4a -> a2ac recheck. a421 idle. D19 01651041 (contains #684), a03a9 finishing. Shared popup header at 320/200% cuts title + Save button -> D11.
16:58: D14 -> a421 (feature/unchanged-never-again on #690, 8401-02)
17:06: #703 posted; OUTSIDE-REVIEW.md committed. User's full report: deliver in chat now (short table + file).
17:10: D1 reviewed: 3 small fixes -> aa5f (maybe stack on #713). User got the full outside-review report in chat at 16:54.
17:14: A17 58205c27 -> ad9fe reviews (8427-28), text in r3/page-wraps.md; #709 release.json conflict only.
17:18(17:01 real): D17 reviewed: 3 must-fix -> a5104. OLD fault (develop too): phone A logs offline, phone B finishes, A reconnects => A's extra sets gone (savedWorkoutMatchesOldDraft). Put into #688's Risks; tell user.
17:06: #688 text + OUTSIDE-REVIEW + D17 entry name the second old loss. Stop at 17:16.
17:08: D19 01651041 done (r3/first-start.md, pr/first-start.md; after #684). REVIEW AFTER 19:20 (idle reviewer a7e55dd36d6e416a0 or acf7e82aeb0a52743; ports 8429-30). Then a03a9 free: B2 (after #695, 8357-58).
17:14 SAFE STOP announced to a532 (A18), ac7e (A10), ab49 (A13), a2ac (D18 recheck), a5a7 (C8), a870 (D9), a421 (D14), aa5f (D1), ad9fe (A17 review), a5104 (D17), stop by 17:26.
AFTER 19:20: second looks: D4 0f751d61 -> a21b36ca393fcb445; C13 2d2b41b0 -> its reviewer (see r3/review-weigh-in.md; id in HANDOVER above, else a6caabeb3b5da1bea); D19 01651041 -> a7e55dd36d6e416a0. D3: S1/S2/S4 fixed by me in wt/reimport (uncommitted until tests pass; log scratchpad/d3.log), then PR (text in r3/reimport.md, after #691,#697,#707).
Merge-notes: D4 x #703: two release lines (keep both).
17:20 stopped so far: a5104 D17 c1653dc7 (three must-fixes coded with tests; left: sequences through App rule, second tab, mobile jest, docs) | ab49 A13 c79d56a9 (choose layout A/B) | aa5f D1 2b4a2f1e READY: stacked on #713, PR text in r3/own-day.md, recheck of the 3 fixes by a44138 after 19:20 (short), then PR | a532 A18 c8e9af5a (one number open: wrap check reports nothing for "add exercise"; then recheck by ad9fe) | a421 D14 e20c243c (opening 37->7 KB, weigh-in 141->41, after look-back 371->90; left: old-month edit in browser, backend tests, PR text) | ad9fe A17 review paused, two should-fixes known (Log cardio extra row -> second column min 10.25rem; "All time PR" mixed rows 385-410) -> builder ac954a75986b19f68 can start on those.
Idle builders: a83c (free), a03a9 (free -> B2), a20e (free), ac95 (A17 fixes).
Merge note: D9 records-assisted adds date.today() in derived_data.py:85 -> member_today() with D1.
17:20 real: ALL AGENTS STOPPED. D18 = #714 (after #691; note moved to after "Collection", merges clean). D3 a head pushed (S1,S2,S4 fixed by me, field moved so #676 merges; retake the "similar" pictures (text changed: "match that exercise."), then PR from r3/reimport.md text) -> a421.
D9 7aaeb499 -> second look by a1b5825964c5eae21 (also: with #714 `keep_former_records` must run right after its `rebuild_personal_records`: stack D9 on #714 or note; "back to the release before and forward again" fails in reviewer's attack file: judge).
A10 a54af907 READY for review (keepConfirmedSaves in App.tsx first; reviewer acf7e82aeb0a52743; conflicts App.tsx #699 + popups-wait, CardioScreen #698: keep both -> maybe stack/merge #698,#699).
C8 ce8eb2f0: pictures to retake, AppWorkoutRecovery, 6 conflicts -> a5a7.
note-anchor.py <worktree> "<bullet start>" [branches..] finds a place for a release note that merges with every open PR.
17:21 real: 85 % used, machine quiet: short second looks D1 -> a44138, D4 -> a21b36.
17:33: pr/own-day.md + body ready; open after a44138's OK: pr.py own-day feature/members-own-day 'Today is your own day, wherever you train'
17:24: D3 = #715 (after #691,#697,#707). D1 text ready; waiting a44138 (D1) and a21b36 (D4).
17:26: D1 = #716 (after #713). Waiting only for a21b36 (D4). D9 must use member_today() in derived_data.py:85 when merged with #716. aa5f free -> D13 after 19:20 (stack on #716 where needed).
17:28: D4 second look: one small fix -> a20e (then PR text pr/merge-editable.md). C13 2d2b41b0 second look -> a6caabeb. 87 %.
17:33: C13 = #717 (217a4eef, any order; WATER_RATIO 0.025 + test). A13 builds on it. Loose, for BACKLOG/owner: Home shows every weight loss in green whatever the goal. Running: a20e (D4 last fix + PR text).
17:37: D4 fixed at 8384bc13, PR text ready (pr/merge-editable.md, title idea 'Workouts stay editable after merging exercises'); a21b36 runs its scripts on the last fix; if merge -> pr.py merge-editable feature/merge-stays-editable. Then full stop until 19:20 UTC.
17:47 UTC FULL STOP until 19:20 UTC. Opened since the last list: D3 #715, D1 #716, C13 #717, D4 #718 (8384bc13, any order). All green except #718 (checks running).
  pr.py now escapes quotes in picture descriptions. No agent is running.
  Resume order at 19:23: D17 (a5104) first; then reviews A10, D19; second looks D9, A18; A17 fixes (ac954); D14 (a421); C8; A13; A12; A11; A5; C5; new: D20, D15, D16, D10-12, D13 (aa5f, stack on #716), B2, A14, A15.
  For the final list to the owner: Home shows every weight loss in green whatever the goal.
18:26: machine slept 17:45-18:19 while idle and booted again; disk intact; lanes.py + memwatch.sh restarted. D17's builder a5104 runs alone until 19:05.
18:41: D17 done 0387affd; second look ad5a939 running (alone). Then pr.py finish-keeps feature/finish-keeps-other-device; pictures in media/finish-keeps.
19:01: D17 second look: merge after one fix (isSavedDraft vs. converted payload) -> a5104; then D21 (new, stacked on D17: question says what differs). 92 %.
19:24 UTC RESUMED after the reset. Running: ad5a (D17 last fix), a5104 (D21), acf7 (review A10), a7e55 (review D19), a1b58 (second look D9), a53293 (A18), ac954 (A17 fixes), a421 (D14), a5a76 (C8), ab49d (A13), a1193 (A12), a8f3d (A5). Next free slots: ab426 (A11), a5aec (C5), then new: D20, D15, D16, D10+D12, D13 (aa5f), B2 (a03a), A14, A15, C4 (after A12), B10 (after B2).
19:50: D14 b57f048e ready -> review a96c. Load 62: start nothing new until it drops. Next builder job for a421: D16 or D15.
19:58: A18 c8e9af5a -> second look ad9fe. D11 -> a53293 (finishing-touches from develop, 8389/90). wrap-screens fix in docs tools.
20:06: D17 = #719 (after #688). ad5a free. D21 also holds the question until the list is back.
20:08: D9 second look: merge -> a8704 does logger fix + merges #714,#716 in + PR text. a1b58 free, ad5a free.
20:15: started an integration agent (merge-order.py + merge all open PRs into tmp/preview; notes r3/preview-merges.md). Load 70, usage 21 %.
20:16: #719 green. C8 a80a8ebd ready -> review a6caa. a5a76 free (builder).
20:27: A10 review: must-fix (badge lost through unrounded distance) -> ac7e, also merges #698/#699 in. Reviewer acf7 free (second look later).
20:35: A17 f6398399 -> ad9fe after A18. New builders: aa5f D13 (read-once, 8391/2), a421 D15 (quick-weigh-in on #683, 8393/4; then D16 after D9's PR), ac954 A15 (cardio-editor on #695, 8395/6).
  Next when slots free: a5a76 D10+D12; a5104 D20 after D21; a03a B2 (then B10); a970 A14; ab426 A11; a5aec C5; C4 after A12.
20:41: A18 second look: merge after two small fixes (volume bars one scale; bullet vs #718) -> a53293, then I open. ad9fe on A17.
20:45: C8 review: merge after fixes (3 must, 5 should) -> a5a76. a6caa free (second look).
20:49: D9 final head 7c331bc5 (contains #714,#716,#695) -> a1b58 last comparison, then pr.py records-assisted. a8704 free. LEFT for later: Home's 'Up next' shows the set with the MOST help when repeating (one line in trainingSummary.ts, after #700/#703) -> put into D10.
20:53: D14 review: merge after S1 (two pieces at a time) -> a421, then I open (pr/unchanged-again.md). a96c free.
21:22 D19 review: merge after one must-fix (late answer into the focused field) -> a03a, then B2. a7e55 free.
21:24 applying 690.patch / 700.patch (tests only) from the merge rehearsal to #690 and #700; then push both
21:25 A18 a712eefd: I rejected the three-column Weekly volume (bars tiny); a53293 puts back two columns, then hand-back -> PR.
21:31 pushed test-only edits: #690 cc1ef5bb (rerun of its test file running: scratchpad/t690.log), #700 (test_exercise_merge passes)
21:35 A12 c4075ecb -> review aadd. A13 5126e230 -> review a7e55; ab49 merges #698/#699 in. QUIET-MACHINE JOBS for after the stop: A12's tick bench (531 vs 274 ms under load), D13/D15 timings, final measurements.
21:46 D9 = #720 (after #695,#714,#716; contains all). a1b58, a8704 free. D16 (a421) may start after D15 (stack on #720).
21:50 A17=#721 (any order). D14=#722 (after #690). D15 3c8b82ce -> review a1b58. D16 -> a421 on #720+D15. #714 f6519ed1 doc sentence. ad9fe idle.
21:53 D13 709dd060 done (step 2 left out); aa5f stacks it on #720, then review. #720 red: race in CardioScreen.test (scrollIntoView stub missing; on develop too), I fix the test in wt/records-assisted
21:58 #720 now 5af75e6d (cardio test race fixed)
22:00 A18=#723 (after #702). #722 green. A13: must-fix (range overshoot)+4 -> ab49, then a7e55 second look. D11 ab3dc2d3 a53293 continues.
22:04 A12: 2 fixes -> a1193, then PR from pr/missed-day.md (speed settled). #720 mobile check failed by chance (split.test.tsx:402 picker sheet, 4 s): ONE re-run allowed when backend finishes; note for owner (mobile test, not ours).
22:14 D13 7508f299 on #720 -> review ad5a9. BACKLOG: mobile test note.
22:18 all 47 PRs green (#720 after one re-run). SAFE STOP begun.
22:28 SAFE STOP hand-backs (details at the top of each r3 report):
- D16 a5b8b0e5 done -> needs reviewer; D15's PR text must stop naming "a new release" as a repair. pr/keep-records.md
- D15 3c8b82ce: merge after one small fix (lock + re-read in save_body_measurement, 2 tests; review-weigh/fix-tested.diff) -> a421
- A10 6b71cb4d: left server tests, wrap, native tests, pictures -> ac7ef; then second look acf7e
- A15 ad3fb284: left typecheck/build, save proof, wraps, pictures (CardioScreen unhandled error = the race fixed on #720) -> ac954
- D21 ab76c940: left build+look, both answers, tsc/eslint -> a5104
- C8 fbb6603f: left rerun 8 test files, small texts -> a5a76; then second look a6caa
- A5: left Back from split editor (fault or script?), rebuild, cases -> a8f3d
- Preview tmp/preview 363a95bc holds all open PRs except #678 -> aab63: test, stand-in for #703/#713
- Test misfit #701 x #713: r3/merge-edits/713.patch; conflicts #677x#722, #721x#723: 722.patch, 723.patch
NOTE fix-pr-text.sh needs the RENDERED pr/<change>.body.md (pr.py --dry first), not pr/<change>.md
22:23 pushed: #713 (space in test), #722 3d53ea01, #723 9a825a27 (moved lines); merged into tmp/preview
22:21 D13 review interim: values equal, order differs only when workouts share created_at (open: can imports?) -> ad5a9 after reset
22:28 A12 = #724 (any order). Resting until 00:20 except three: a421 (D15 fix), a7e55 (A13 second look c693e643), ac7ef (A10 checks). 
  D19 b204efca: left quick browser checks -> a03a, then acf/a7e55 second look. B2 84cec05a unfinished -> a03a. D11 136b6a96 -> a53293. C4: a1193 (incl. partner's "Live 5:02" on a missed day, TrainTogetherPartnerView.tsx:482).
  /tmp/relay-review: lanes.py 6474, memwatch 6476 keep running.
22:28 FOUND: #676 x #720 merge clean but crash together (carries_bodyweight import). Fix in wt/records-assisted (uncommitted until scratchpad/pair.log is green), then into tmp/preview, D13, D16.
22:36 pushed: #720 d3250786 (import kept for #676), #716 0061fca7 (test allows a right 304). D15=#725 (after #683, contains lock fix). A13=#726 (after #679,#698,#699,#717). a421, a7e55 idle. D16 now 15e1f9a7 (contains D15's fix, but not yet #720 d3250786).
  In tmp/preview still to merge: #716, #720, #725, #726. LESSON: after new PRs always run the FULL merge-order.py (ruff names) and #676's tests on the mix.
22:35 #720 now 7d83d215 (import inside the list; the own-line version conflicted with repeated_exercises). preview has 720,725,726 merged, still NOT #716 0061fca7? check. merge-order-50 rerunning.
22:40 A10 second look running (acf7), head has moved note only. #724, #726 green. 88% at 22:38.
A10 head now contains #726 (merged; both lines kept in App.tsx) -> PR text: merge #698, #699, #726 first
22:46 #725 green. D16 839dc7cd and D13 00864e8c have newest #720 merged (reviewers: use these heads). Conflicts of waiting branches with open PRs: D13,D16,D19,D21,A5 none; C8: #726,#724,#699,#702?(exercise-list-one-glance); A15: #724,#715,#711; D11: #724,#722; C5: #720,#714,#693,#681; A11: ten (see merge list).
22:57 #727 = A10 (after #726). D16 in review (a95c). tmp/preview: merge #727 next.
23:03 D16 DROPPED (review: not worth it), CHANGES/BACKLOG/#725 text updated. D21 builder woken for the last short job.
23:24 D13 reviewer (ad5a) woken for its LEFT list; #727 green, all 51 green.
23:28 D21 finished building (59ce5ed4 -> 1bfe24d4), needs a reviewer after the reset
23:31 final speed rehearsal running: r3/final-speed.sh -> r3/final-speed-1.{state,jsonl} (before=develop, after=tmp/preview 663eb5db)
23:40 #728 = D13 (after #720). preview: merge #728 after the speed run.
built 663eb5db 23:29:42
done 23:50:56
23:52 final speed rehearsal: opening unchanged; first visit on poor link +0.45 s because 23 KB more before Home (281->304 KB): index.js +10.3 KB, index.html +1.2, rest in Home's chunks. Finding out which modules (scratchpad/maps.sh). -> new change D22
23:55 D22 planned (CHANGES.md). Tools r3/size/: maps.sh builds both with source maps, mods.mjs lists growth per module; first result r3/size/first.txt.
  Raw growth before Home: index.js +35 KB (appUpdates.ts release text 8.5, workoutFinish 5.3, activeWorkoutSynchronizer 2.8, unansweredDraftSaves 2.5, relativeStrength 2.4, pendingCommentQueue 2.2 ...), App.js +30 KB (cardioWorkout 4.8, App 4.1, cardioForm 2.1, editAwardLoss 1.8, WeighIn* ...).
AFTER THE RESET (00:20): resume in this order: D21 review (fresh) | C8 a5a7 | D19 a03a | A5 a8f3 | A15 ac95 | D11 a532 | preview aab6 ; then C4, A14, D10+D12, D20, B2, B10, A11, C5, D22 last.
23:54 D21 reviewer started (fresh, rv-question). 
00:03 D21 review: MERGE AFTER SMALL FIXES (r3/review-question-differs.md); send all 6 + wording + ask at once if loaded to a5104b5e0e2663c17
00:05 D21 builder on its corrections.
00:26 RESET. Woke C8 a5a7, D19 a03a (then B2), A5 a8f3, A15 ac95, D11 a532, preview aab6; D21 a510 running. Next: C4, A14, D10+D12, D20, B10, A11, C5.
00:33 also started: C4 a119 (wt finish-popup), A11 ab42, C5 a5ae, D12+D10 (new), D20 (new), A14 (new). Not started: B10 (after B2), D22 (last).
00:50 port mix-up 8396: A15's before server was touched by D20's script; both told. D20 uses 8496.
00:53 D12 built, in review (rv-swaps).
00:56 D19 second look (a7e5). B2 being built (a03a), has #688 in it. note-anchor for D12 rerunning in background, then commit+push.
01:06 NO free release-note slots left: new bullets go right after a contained PR's bullet. D12 now contains #694, head be9c09b4. note-anchor.py fixed.
01:12 #729 = D12 (after #694). Owner note: #676 Olympic lifts lack Forearms + Mid/Upper Back credit.
01:21 D21 second look (a49d). D22 part 1 started (wt less-before, ports 8397-98).
01:30 #730 = D19 (after #684).
01:18 #729 green, #730 checks running. (Times just above were guessed too late; real clock from here.)
lanes 31117
memwatch 31119
01:23 MACHINE REBOOTED at 01:18:30; agents resumed by themselves, files fine; lanes.py/memwatch.sh restarted (pids above).
01:27 D11 in review (rv-touches, 8384-85). #730 green, 54 PRs.
01:44 #731 = D21 (after #719).
01:51 C8 second look (a6ca, 8380-83).
01:53 #731 green. D11: my two CSS fixes building/measuring (task bsp2rkw1v, port 8384 mine).
02:00 A11 in review (rv-popups, 8386-88).
02:04 #732 = D11 (after #692).
02:05 B2 in review (rv-quick, 8371-73). B10 being built by B2's builder (feature/ticking-one-exercise).
02:11 D20 in review (rv-joining, 8374-76). #732 green. Second-sweep idea from D20: a failed edit you left is dropped by Start on Home / opening another editor (startWorkout, editWorkout), not run.
02:11 B10 clicked in A5's 8361 by mistake; A5 told. Port rule in WAVE6.
02:20 A14 in review (rv-menus, 8377-79).
02:23 USER ROUND 3 (codex/round3, ROUND3.md): 4 builders started: #714 (1), #719+#731 (2,5; 8441-42), #718 (3), #715 (4). After each: quick independent look, push checks, fix-pr-text, answer the user like rounds 1/2 (tests, commits, risks). C8: tests 16 pass, tsc running, then commit + PR one-number.
02:28 C8 head 2697a476 (tsc/test running, task brdm5iugl) -> then PR. A15 and C4 told to merge it in.
02:32 #733 = C8 (after #694,#712,#724,#727). #732: #681 merged in, test prop removed, tsc running (bdfacknnf) -> commit, push, PR text 'Merge #681 and #692 first'. C5 in review (rv-next, 8380-82).
02:38 #732 now contains #681 (2f6d4685). A11: touch fix + #732 merged (85d1d121+), tests/tsc b79q6e14f -> push, PR popups-wait 'Popups wait for a quiet moment on Home'.
02:42 SECOND REBOOT 02:41 (load 62-65, 4.3 GB free). heavy.sh (4 slots) introduced, all told. lanes/memwatch pids: 21844 21845 
02:45 #734 = A11 (after #681,#686,#699,#732).
02:47 #718 7704380c mobile check failed: split.test.tsx:402 (4 s wait) third time by chance (#688,#720,#718); newer head 62443acb gets its own run. OWNER NOTE: that wait is too short for GitHub's machine (mobile test, not ours).
02:51 usage 70% at 02:50, 33%/h: PLAN stop order at ~88%: B10, D22, preview, D10, A15 first; keep round-3 + reviews to the end. #719 367c73ff + #731 9ddca74a pushed and green (builder not back yet); #714 3050fff1, #715 d8a6a8b3, #718 62443acb pushed. Tool fixes wrap-screens.mjs uncommitted in /home/user/Relay, test run bs7ynfqt1 (server 8491).
02:57 #734 green. #714 3050fff1 Frontend red by the CardioScreen race -> a5adc97f ports #692's line.
03:12 #735 = D20 (after #713; conflicts with A5: hand merge rv-joining/merge-back-one-place.patch, AppHistory.back ignored while the link's step back is pending). A14 2c86698e (double-tap guard in menuInView.ts, light surface, home bar) + C5 5a7eeceb (week off rule) being tested, then PR texts. #714 88035e91 green.
03:21:13: C5 opened as #736 (next-reward, parity note moved: no conflicts). D22 part 1 built at 3308d2e8 (checks left are in r3/less-before.md). A14: second tap in the menu now also counted from a late menu; repeat double2.mjs on 8364.
03:22:09: D10 read by lead: sound. Next: fresh reviewer for D10 (after reset), then PR (pr/home-moves-on.md).
03:22:59: C4 paused at f7fb8d38 (pushed). Next: merge #736 (conflicts in 5 files; 4 rules in r3/finish-popup.md), tests, pictures, {{CHECKED}}.
03:24:07: A5 paused at c5671d0f (pushed). Next: merge #735, make AppHistory.back() work while the app's own step is pending, then review.
03:26:46: B10 paused at e57f893a (pushed), notes r3/ticking-one.md; next: the tick count decides open or drop. sample-heavy on 8361 was changed by it 02:08-02:13 (A5's checks on heavy in that time).
## 03:31 UTC state (stopping for the 5-hour limit, resume after 05:20 UTC)
- Round 3 DONE and reported: #714 88035e91, #715 58eebc29, #718 19450052, #719 367c73ff, #731 9a908435, all green, texts updated, OUTSIDE-REVIEW.md round 3 pushed.
- C5 = #736; its first Frontend check was red (a type error in nextReward.test.ts, my mistake: I had not read "tsc 2"), fixed in 1c0e603b.
- A15 paused at 2e6cd4c9, next steps r3/cardio-editor.md. Preview paused at 8880a26c, next: r3/mix/all.sh 714 715 718 719 731 732 733 734 735 736.
- MUST DO: two pairs turn a web test red when both are merged: #720 x #727 (r3/merge-edits/727-test.patch), #698 x #722 (r3/merge-edits/722-test.patch). Put each into the later pull request in a form that passes alone too.
- MUST DO: tools/wrap-screens.mjs `--text 200` draws about 400 %: check and fix, then recheck 200 % claims.
- A14: menus 5f8cb420 local (not pushed), double2.mjs walk running; push + PR only if no second tap removes anything.
- Then: reviews for D10, D22, A5, C4, A15; B2's review result; B10 tick count.
03:37 UTC: A14 = #737, B2 = #738 (new-day fix + test added). #714 mutations 11/11 caught, #715 7/7 caught. D10's two checks passed. No agents running. Next: the two test pairs (#720 x #727, #698 x #722), reviews of D10 and D22, then A5, C4, A15, B10, preview.
03:42 UTC: preview d6ae2f83 = every open PR up to #738 (no conflicts); tsc, build and merge guards run on it, results in tasks/bvjzldkl4.output and r3/mix/types.log. #736 green. Test pairs #720x#727 and #698x#722 fixed (60afce37, a8f63bca). wrap-check --text fixed. Next: tests around the newest PRs on the preview (r3/mix/tests.sh 714 715 718 719 731 732 733 734 735 736 737 738), then the preview tours.
- Loose: release.json and RELEASE-NOTES.md list the 1.5.0 bullets in different order (from #700 on): settle with the shortened What's new draft.
03:45 UTC: all open PRs checked: see all-prs.txt; #722 #727 #736 #737 #738 green.
04:00 UTC: combined tests around #714-#738 on d6ae2f83: one failure, test in #702 leaned on What's new lying over Settings (gone with #734); fixed in #702 (pushed). D10: reviewer's 2 faults fixed (upNextToday.ts, start_date) uncommitted in wt/home-offline, tests running.
04:01 UTC: D10 fix pushed (656eb426bcbd6489d314b4fe903a62e5e9be973c), 725 related tests + tsc OK; asked reviewer for a re-check of the fix only.
04:10 UTC: D10 opened as #739 (8ab21bc3), in preview (f24659de), 235 tests there + tsc OK. D22: reviewer finishing; should-fix: notices marked read while rows still loading (NotificationsBell.tsx).
04:19 UTC: D22 head 5ff76fa8 (rows back in), pushed, merged in preview 99cf7a05; measured poor first 7.19->6.94 s (4 each), 4G first 1.34/1.33 (6 each), bytes 272,591->260,049. PR text pr/less-before.md has {{ALL}} {{NPOOR}} {{PB}} {{PA}} to fill; then open. Snapshot for measure/web: serve.sh <port> <wt> /tmp/relay-heavy.
04:21 UTC: D22 part 1 opened as #740 (5ff76fa8). All 64 PRs + #676 in preview 99cf7a05: tsc 0, build OK. Bytes before Home, everything merged: 304,745 without #740, 288,411 with; develop 272,591. "Done when" of D22 (+-5 KB) NOT reached: part 2 (list in r3/less-before.md) after the reset, now with #736/#737/#738/#739 on top; look again with before.mjs what is new.
Stopped here for the 5-hour limit; resume 05:20 UTC with C4, A5, A15, B10, preview, D22 part 2. No servers running except lanes.py/memwatch.
04:21 UTC: C4 builder resumed (stop by 05:05). STATUS.md entry 04:25 pushed.
05:01 UTC: C4 done at 621b064b (#736 merged in), needs a fresh independent reviewer after 05:20, then open. #740 and #739 green; all 64 PRs clear to merge. After the reset start together: C4 reviewer, A5, A15, B10 builders, preview agent, D22 part 2.
05:24 UTC, after the reset: running: C4 reviewer (r3/review-finish-popup.md), A5 builder (07:15), A15 builder (06:45), B10 builder (07:00, open or drop), preview agent (07:30), D22 part 2 builder (branch feature/less-before-home-2, r3/less-before-2.md, 07:30), tester of the combined app (r3/walk-combined.md, 07:15).
Loose items (owner / end), known: see the summary list in the lead's notes: first-time machine shows as "A saved machine"; "Up next" shows an assisted lift's set with MOST help; volume and friends' ranking count assisted help as weight; C8: cardio card keeps a deleted workout until Undo has passed; a friend's calendar announces a run as "1 workout, 1 set"; list shows old numbers 5-26 s after a save on a slow line; at 200 % text friend/Add menus can end under the tab bar; #739's offline line in the finish pop-up goes away when the connection returns (39 px lower).
05:37 UTC: B10 dropped (r3/ticking-one.md), backlog + status pushed.
06:07 UTC: C4 review back: merge after small fixes (r3/review-finish-popup.md); builder fixing, due 06:50.
06:24 UTC: walk finding: combined app, Home > Edit split > Save lands on "Your splits" (race popstate vs dialog close). A5's appHistory.arrived cures it by design; asked A5 builder to prove it with a red test + browser. Finding "Next 48/50 workouts" above "Workouts 47" (#727/#733/#736): decide after the walk's report (count rule: cardio-only workouts).
06:56 UTC: owner wants a second session on another VM. Brief: SECOND-MACHINE.md (notes branch), section E in CHANGES.md (E1-E5) is ITS list; it also reviews A15, D22-2, A5, C4 when I send them (send_message to its session id, which it sends first). Setup tested in /tmp/second-test (delete after). Until it has reported in, I start reviewers here as before.
06:56 UTC: A15 built, 1a4c00c0; review offered to the second machine, start it here if no message by 07:30.
07:06 UTC: C4 fixes in, 2f715a19; merging #693 into it, then reviewer rechecks the delta.
07:09 UTC: walk (r3/walk-combined.md) and preview agents done. Preview tmp/preview 343cb1e6, dist built. New: D23 comment box, D24 reorder handles (one builder), D25 loose ends (second builder). Edit split > Save is A5's. Decision: cardio keeps counting for "Log N workouts" (cardio-only workouts from the logger always did); say "cardio included" beside the number; name it as an owner's choice.
07:09 UTC: running: A5 builder, D22-2 builder, C4 reviewer (2nd look), D23/D24 builder, D25 builder. A15 review: second machine or here from 07:30.
07:10 UTC: setup for the second machine proven end to end (restore.sh, serve, sign-in, relay-heavy); /tmp/second-test removed.
07:12 UTC: A5 built b52b2633 (cures Edit split: 10/10 vs 0/10); reviewer started (ports 8530-8539, due 08:40).
07:16 UTC: SECOND MACHINE IS UP: session_01E9xbzb9pEeMXiruaH5hW1y. It does A15's review and E1-E5. I send it D22-2 for review when built. Answer via mcp__claude-code-remote__send_message.
07:24 UTC: D22-2 built 9c21bf21 (merge after #740,#731,#734,#739,#687); review sent to second machine.
07:41 UTC: C4 -> #741 (8c5154c0), after #693,#720,#733,#736. Subscribed. Next: merge into preview with A5 etc.
07:50 UTC: #741 CI red: CardioScreen test (old #727 in branch vs #720). Merged current #727 -> 6b468046, 35/35, tsc 0, pushed.
07:51 UTC: D22-2 -> #742 (9c21bf21) on the second machine's verdict. Owner's list: mobile swapMachine.test.tsx:88 lacks toastShowing (one line). A15 so far: merge after fixes (failed save not visible at the bottom; '0:90' parsed; 1:05:30 cut at 320/344).
07:52 UTC: owner brings in GPT Astra (prompt written by the second machine): outside review of uncovered PRs (#739,#722,#727,#738,#735,#702,#741,...), and E4 on #728. Its findings come to me.
07:55 UTC: A15 verdict: merge after fixes, 4 should-fix; its builder fixes (due 08:50). Then open without a third review if small.
07:57 UTC: D23 fdd21660 (after #732), D24 83c4e843 (after #723) built; one reviewer for both (8540-8549, due 08:45).
07:59 UTC: A5 review: merge after fixes (listener in layout effect; stay() vs Chromium skip). Builder fixing, due 09:15; same reviewer (a483…) then rechecks.
08:00 UTC: full reset applied 07:58; 5h window until 12:50Z.
08:01 UTC: GPT Astra pushes findings to feature/outside-review-round-4 (one file per PR + patches): LOOK THERE at every hourly check. E4 (feature/ranking-assisted-lifts, liftRanking.ts, liftComparisonDisplay.ts, liftWeightDisplay.ts, LiftComparison.tsx, lift_comparison.py) is Astra's.
08:02 UTC: #742 green (9c21bf21). #741 waits for backend checks. tests.sh 741 742 running in the background (r3/mix/run-741-742.log).
08:02 UTC: #741 green too (6b468046), clean. All of #676-#742 green.
08:10 UTC: E4 is back with the second machine (builder started). Astra only reviews (feature/outside-review-round-4).
08:13 UTC: OUTSIDE REVIEW ROUND 4 (owner's zip, codex/round4/, how-to codex/ROUND4.md): 8 cases. Here: #711+#725 (8550-54), #702+#735 (8555-59), #727+#739 (8560-64), due ~09:20. Second machine: #707, #730. After each: independent recheck, PR text, CI, OUTSIDE-REVIEW.md section, report to the owner per PR: commit, regression result, risks. The owner must NOT merge these eight until fixed (told).
08:14 UTC: second machine reproduced #707 + #730; fixes arrive on feature/undo-keeps-splits-fix and feature/first-start-filled-fix (I bring them in with merge --ff-only, push nothing else to those two PR branches).
08:19 UTC: #730 case 3 now goes to GPT Astra (feature/first-start-filled-fix, findings/730-fix.md on feature/outside-review-round-4); second machine checks it, then I bring in that commit with --ff-only. #707 stays with the second machine.
08:20 UTC: who fixes what for Astra: notes/ASTRA.md on feature/app-review-second-machine-notes; unmarked findings are mine.
08:23 UTC: lanes.py + memwatch.sh had died at the 05:23 reboot; restarted, pids: lanes 30822, memwatch 30824. Usage 11%/1%.
08:27 UTC: E3 = #743 (second machine opened + watches). TO DO: preview-merge.sh 743 once tests.sh 741 742 has ended (it uses the preview tree).
08:31 UTC: tests.sh 741 742 was cut off by its 30-min background limit after 16 of 18 web groups: types clean, all pass but AppExerciseSwap (30 s own limit, load 40+). NOT run: last 2 web groups, merge guards. All of it runs again after round 4's fixes are merged; start it with timeout 7200000. #743 merged into preview.
08:38 UTC: Astra findings (branch feature/outside-review-round-4): 726-1 + 741-1 → Astra fixes on "<branch>-fix", second machine checks; 722-1 → second machine on #722's -fix. #730 fix f3d6040c NOT ready (touch). Nothing found: #705 #706 #709 #738.
08:46 UTC: D23 = #744 (fdd21660), D24 = #745; both subscribed, in preview. ALWAYS try PARITY.md lines against open-refs before pushing.
08:54 UTC: #744, #745 green. D25 built (11d3bcc7, contains #741 #742 #731 #732 #702), reviewer started (8565-69, due 09:50). Before opening: merge new heads of #702 #727 #739 #741 #742.
09:04 UTC: round 4: #711 3859843b + #725 79bf82b4 built, green; recheck running (8550-54, due 09:50). PR texts to publish after: cleared-cardio, quick-weigh-in. Brothers for the end list: new workout tracker.py:3314 404 + Retry sync brings a deleted one back; cardio 500s; goals 500s.
09:10 UTC: #702 088f8fe9 RED (AppWorkoutRecovery: own tap on Settings during a split save must open at once). Builder told: own taps go at once with a recoverable draft, only automatic navigation waits. Due ~09:50.
09:14 UTC: round 4: #727 2edf3011 + #739 7ee8ee2d built, green; recheck running (8560-64, due 10:00). Publish texts cardio-offline, home-moves-on after it. E1 must contain #739 and use oldestFirst in upNextDone (told second machine); E1 also cures "form cardio after Upper never completes the Cardio day".
09:15 UTC: E6 added (second machine, feature/split-counts-day-in-order, on E1+#739). E1 leaves split order alone.
09:21 UTC: A15 fixed (77004a8c), recheck running (8570-74, due 10:05); then open it: merge heads of #733/#727 first.
09:24 UTC: freed disk (stale serve copies, code copies of finished reviews, worktrees walk-combined and lb2-all).
09:24 UTC: E7 added (second machine, on #707). #707 fix waits for one more commit. If #730 has nothing new from Astra by 10:15 the second machine finishes it.
09:35 UTC: open-refs.txt lacked #737 + #738 (added). A15 conflicts with both (import line WorkoutLoggerScreen.tsx:117; release note line): settle before opening. E1 = #746, in preview (73d4f519). #724 text: Dawn Patrol/Night Shift sentence. End list: workout from 23:00 paused past midnight saves no clock times (notes/patches/paused-past-midnight.patch on second machine's branch).
09:44 UTC: D25 review: merge after fixes; builder fixing, due 10:20. Then I check point 1 myself and open.
09:54 UTC: round 4 DONE + rechecked: #711 3859843b, #725 79bf82b4, #727 2edf3011, #739 a48be051 (my dedupe fix), #722 af6dcb50 (their fix + mine); texts published. OPEN: #702/#735 (builder), #707 (second machine), #730 (Astra/second machine), #726-1, #741-1 (Astra). CI of #722/#739 pending.
09:56 UTC: #702 6c68124a + #735 c5b9b1f4 built, green; recheck running (8555-59, due 10:35). A5's builder told to merge both and hand back by 10:30. Usage 58%, stop new work at 88%.
09:59 UTC: OUTSIDE-REVIEW.md has a round 4 section (update 702/735/707/730 when done). #739's checks: git fetch hung on GitHub, one re-run used (run 51766153638).
10:18 UTC: D25 = #749 opened (ea69da6c). #726 ff4379ce, #741 2f7ed48f (my fixes for Astra 726-1/741-1; check running, due 10:50). A15: my fixes + #702 merged, uncommitted merge in /home/user/wt/cardio-editor; then browser check (recheck-cardio-editor/live.mjs suggest, leave.mjs), text ready, open.
10:19 UTC: #707 = bcb4531b pushed + text; #715 merge of it local in wt/reimport (tests running). #747 E5, #748 E4 registered. Texts of #726, #741 published.
10:30 UTC: A15 = #750 (f93f3887). #715 has #707's fix merged (9217e237). A5 b6fd10dc: final recheck by its former reviewer, due 11:00 (open: summary missing once after Back with a slow save); then open (text ready pr/back-one-place.md).
10:31 UTC: combined tests running (mix/tests-1035.out). #707, #749 green.
10:50 UTC: #702 3ef1c4bc (message stays, large text), #741 bc6c32ad (lighter machine), #707 f6bcfb39 (test holds with #718): pushed, NOT yet in the preview; merge 702 741 707 747 when mix/tests-1035 is done, then rerun AppMissedDay + test_exercise_goes_during_save.
10:51 UTC: rechecks done: #702, #735, #726, #741 all pass (fixes 3ef1c4bc, bc6c32ad pushed). Without A5 the combination leaves the split library open after "Edit split, Save" (preview 9/10); with A5 0/10, so A5 must be in the release. OUTSIDE-REVIEW.md round 4 complete except #730. #702 #715 #750 green; #741 #707 running. AppMissedDay fails in the preview only because #747's head 41d86b61 is not merged there yet.
10:54 UTC: #730 = 35916bb3 (second machine's fix, checked by me: reviewer's test red before/green now), text updated, CI running. Preview has 702 707 730 741 747 (98ec08df), tsc 0. Wide test run 10:35: only the two known (merge test, AppMissedDay) failed.
10:58 UTC: A5 = #752 (eb65ad8a).
10:59 UTC: E6 #751: the server stores split_any_order_from (server_settings) at first start; for the preview set it to an early date. E2 being fixed (askedAt after askRevision()), E7 building on #707 f6bcfb39, app only.
11:09 UTC: #752 4d58e0bb: test-only fix (sheet's slide inside act took 20 s); app 0.44 s. Combined tests of 11:03 all pass, 0 conflicts. Preview refresh running (all-1100.out).
11:13 UTC: preview stand-in brought up to E1/E6/#740s wording/baselines (4 gaps); compare new/regular/edge all agree. Refresh + tours restarted: r3/mix/all-1115.out (task bszpmqh6v). After it: clear #702-#752 for merging if tours and #752's checks are clean (number order tested, 0 conflicts, #678 last). Round 4 report SENT to the user 11:10.
11:23 UTC: 83 %. All 77 PRs green. Stand-in agrees for all four accounts; tours running (all-1115.out). Next: publish the preview once tours are clean (guide first), then clear #702-#752.
11:23 UTC: preview/dist checked for publishing (202 files, 14 MB, title/search/viewport present, no private hosts). guide(pages, intent other) read: plain page, publish_files with files list from dist, title 'Relay preview', icon 'dumbbell', no slug (first time).
12:06 UTC: PREVIEW PUBLISHED, private: slug 31af1ba5-481b-4348-9a03-8d3563079a9c, version 1798200404-149e, url https://claude.ai/artifact/78qnz2n1ZgxaLh6beensAK, 202 files, from dist without #753/#754. Published from the copy /home/user/Relay/.pv (excluded from git). Next time: copy dist to .pv, publish only the files that changed (cmp), base_version = live one.
All planned changes have PRs (#676-#754). #753/#754 merged into the preview tree (tsc 0), combined tests: r3/mix/tests-1205.out. Merge order by number: 0 conflicts. wrap-screens.mjs selectors fixed.
12:14 UTC: #727 41 test-only commit (cardioQueue: fetch lists exercises, for #753). Combined tests with #753/#754 otherwise all pass. After #727's checks: everything clear. Next: all.sh --from refresh 753 754 727, then final-speed.sh when quiet.
13:11 UTC: limit reset (1 %). Preview updated with #753/#754 (app.js, release.json only; the old data files stay, so saved changes keep their ids). Slip: "mv serve.log /dev/null" replaced /dev/null for seconds; restored with mknod (char 1:3, 666). Next: final speed (r3/final-speed.sh), owner list, final summary.
13:46 UTC: memory report in (r3/memory.md: level, one leak). Second machine builds E8 (exercise-page-memory), E9 (paused-past-midnight, after #724) (E10 dropped: already in #749). Then: preview once more, final summary.
13:48 UTC: FINAL SPEED (r3/final-speed-2.jsonl): together tabs 47.9 -> 42.3 fps, worst frame 150 -> 183, long tasks 371 -> 479; server open 5-10-15 % slower. Not acceptable: bisecting the preview's first-parent merges.
14:19 UTC: the slower tabs/server in final-speed-2 were noise: repeats (r3/bisect/*.jsonl) level; each server read alone 533 -> 557 ms after a change, 166 = 166 unchanged (exercises +68 from #676, baselines +20 ms for the same-day order, progress halved). OPENING AND TABS ARE LEVEL, not faster: say so. Running: r3/feel/run.sh (task bo97qn0ze; browser benchmark of round 1, develop/all in turns, servers 8381/8382 pids in r3/feel/s*.pid), then: python3 r3/feel/table.py; then: cd r3/feel && python3 lock.py python3 actions.py 6 (server actions). Then stop the two servers, write PERFORMANCE part + final summary.
14:20 UTC: E9 = #755 open + green (after #724, #746). Merge into the preview after feel/run.sh.
15:09 UTC: performance result written (FINDINGS.md, 'Result: develop against all'). Servers 8381/8382 stopped. Left: E8 PR, merge #755 + E8 into preview (all.sh 755 756), update artifact app.js/release.json, merge order, final summary, clean-up.
15:15 UTC: links checked: 626 pictures present on pr-media, 114 links 200. Texts of #719 #733 #743 #751 #753 completed. AppExerciseSwap alone: 25/25. Waiting for E8.
15:22 UTC: E8 = #756 (any order; leak 22 -> 84 MB, not 0.1 MB a visit; user must be told). Merged into preview 7bb57da6. Running: tests-1520, build, then r3/memory/run.sh (develop vs all, 12 mixed rounds), then all.sh --from refresh 755 756 with TOURS='regular edge', then artifact.
15:32 UTC: second machine FINISHED (its notes branch may go; it suggested a task to the user for the two native tests). Memory together: 25 -> 37 MB. Running all.sh --from refresh 755 756 (all-1535.out), then .pv -> artifact, final summary, clean-up.
16:30 UTC: DONE. 81 PRs open, green, mergeable (#676-#756). Artifact updated. All servers and helpers stopped, scheduled task deleted, final summary sent. Left only: PR events (keep green while the user merges), comments on the artifact, and, once everything is merged and the user agrees, deleting feature/app-review-working-notes and feature/app-review-second-machine-notes.
26 Dec 01:20 UTC: Astra's last 15 reviews are on feature/outside-review-round-4 (10df7ec9). Open: #713 (raising an earlier set in the same session loses First PR without asking) and #720 (167 lb typed 75.7499 vs imported 75.75 = new record). Both also on develop. Second machine builds both as own PRs against develop, merge after #713/#720, before #678. When it reports: CHANGES.md + OUTSIDE-REVIEW.md, merge-order.py, preview merge + artifact update (keep data files, /home/user/wt/pv-upload). User asked nothing new; merge question still unanswered.
26 Dec 02:25 UTC: #757 573af759 + #758 a27faccf open, green, merged into tmp/preview fc7fdb63; docs done (E10, E11, Round 5). all.sh running (all-757.out); then compare data with /home/user/wt/pv-upload, copy app.js, check, update artifact (base version 1798216155-deef), stop server 8241.
26 Dec 02:25 UTC: artifact updated (version 1798251755-3d7b, app.js + standin.js). 83 PRs open, all green. #757 needs #713+#741. all.sh tours (regular, edge) still running; then stop 8241 by pid. User lets Astra review more PRs and holds merging.
26 Dec 03:17 UTC: second machine takes the three shaky native tests (split, swapMachine, savedWorkouts) on its own branch from develop, says the user asked it. Leave them alone; when its number comes: merge order, BACKLOG row (done), CHANGES/STATUS.
26 Dec 04:40 UTC: Astra follow-up, split by the user. FIRST machine: #681 (c87a7d28 + test commit, local, unpushed), #680 (147679e0), #686 (c126471e), #705 (57f89392, merges 686), #749 (6eb3ca63, release note words), all local/unpushed until two reviewers report. SECOND machine: #733 (and three native tests). Merge order with LOCAL=1: 0 conflicts. Merged in tmp/preview (eb2db929). Then: push, PR texts, OUTSIDE-REVIEW Round 6, CHANGES, WHATS-NEW-DRAFT/REWARDS words, whole-combination test when #733 is in, preview (data texts replaced in place, keep ids; standin.js mark-seen by day).
26 Dec 03:39 UTC: second machine builds #733's fix as its own PR (feature/cardio-only-home, after #733) and the native tests as feature/steady-mobile-tests (0dcfae9c, in review). Add both to prs.txt/open-refs, merge, test all together.
26 Dec: final words 'Once you start, you can miss up to two of the seven before each one.' 680 38c01359, 686 a9fee6b7 (+1 css line .border-info), 705 6bb1970d, 749 031c6a2b local; 681 daddf809 pushed. #759 = native tests (second machine, edff492e). Merge order 0 conflicts incl. 759.
26 Dec 04:20 UTC: FastAPI 0.168.5 (new on GitHub; local .venv has 0.168.4) builds a route on its first request. test_workout_reminders::test_sunday_week_is_shared... replaces app.tracker.date before that and fails when it is the first in its worker to ask /api/dashboard. Same on develop. feature/members-own-day already changes the test (member_today). Failing by chance until that is merged: re-run the failed job. /fa holds 0.168.5 for PYTHONPATH.
26 Dec 04:25 UTC: #760 (feature/tests-with-newer-fastapi 32fc2874) fixes the test for FastAPI 0.168.5, merge FIRST. Pushed heads: 681 7486da53, 680 2201fc87, 686 140ff71d, 705 2ca28d63, 749 031c6a2b, 716 5096b4bb. Reviewers said merge for 681 and the words. Waiting: second machine's cardio PR (on #733). Then: docs Round 6 in #678 (drafted, uncommitted in /home/user/Relay), combined test in tmp/preview, preview data words in place, artifact, final report.
26 Dec 04:12: full server suite on tmp/preview 202d0964 with FastAPI 0.168.5: see scratchpad/all/backend.log. Next: full web + native suites, then cardio PR.
26 Dec 04:25 UTC: tmp/preview a8a6ade4 (had missed two test-only commits of #751/#752; now every head except #678 is in). Full server suite 2666 passed (202d0964, FastAPI 0.168.5); full web 5997 passed + 5 in AppBackNavigation that pass since #752's last commit is in (28/28). Native suite running. AFTER the cardio PR: merge by number in a fresh worktree and compare with tmp/preview, near tests, record/compare/build, browser, artifact.
26 Dec 04:32 UTC: #761 feature/cardio-only-home 58029dc4 (second machine; checks running). Real by-number merge of all 86 (760 first, 678 last): no conflict, /home/user/wt/bis detached b31e73d1 (script r5/integrate.sh, list r5/open.txt); tmp/preview + #761 = the same tree outside preview/ and docs/reviews. Native suite 1321 passed. Full web suite running on wt/bis. Next: refresh.sh in tmp/preview (compare, build), browser.sh, words in pv-upload/data (done), upload assets/app.js etc, artifact base 1798251755-3d7b.
26 Dec 04:56 UTC: #761 green 58029dc4; Round 6 in OUTSIDE-REVIEW.md complete, CHANGES.md E12 (#761) and E13 (#759, #760), STATUS.md entry, #678 head d4c3a39f green. On wt/bis b31e73d1: web 6,010 passed, tsc/eslint/prettier 0, Astra's 733-1.patch passes; full server run (task brrl3nzzi) then native run (bmzh6d3s1) going. tmp/preview 98311323 has everything but #678's docs. Artifact updated: live version 1798260932-2bc1 (base for the next upload), pv-upload = the live files. Leftover folder /home/user/Relay/.pv (ignored in .git/info/exclude; removal needs the user). Left: read both runs, fill the server number in STATUS.md, final message.
26 Dec 05:10 UTC: FINISHED. On wt/bis b31e73d1: server 2,668, web 6,010, native 1,321 passed, types/lint/format clean. STATUS.md has the numbers. Nothing merged or deployed. Waiting for Astra's check and the owner's merge.
27 Dec 07:20 UTC: the owner said "ok im happy, merge them all in that order" -> merging all 86 into develop (NOT a deploy). m/merged.txt = merged so far, m/merge2.sh = resumable script (log m/merge2.log, heads m/heads-now.txt, expected trees m/trees.txt). GitHub calls PRs with several merge bases dirty; the script merges develop into those branches, checks the tree, waits for checks. After the last: compare develop's tree with aa1bb182, watch the Checks run on develop.
Skip question (owner, 27 Dec): skip waits for PUT position, then a full refreshData (13 reads), then shows the change: 0.9 s on 4G, 1.1-1.4 s heavy, 4.1 s poor line, 0.3-0.6 s fast (skip/skip.mjs). Plan offered: move Up next locally at once (upNextToday.ts already builds a day; splitSkipMove knows the target), save in the background, no full reload; server answers with the new recommendation. Not built, waiting for the owner.
27 Dec 08:52 UTC: ALL 86 MERGED into develop, head 44ebefb3, tree aa1bb182 = the tested one. main untouched (50ee4198), nothing deployed. Waiting for the Checks run on develop. #712 shares #713's merge commit. Open question to the owner: build the instant skip?

## 27 Dec, instant skip (user: "Build instant skip")
- PR 762 into develop, branch feature/stoic-hamilton-f897y8, head e2f0481f. Not merged: needs the user's word.
- Server: split_routine_days on the dashboard, recommendation in the answer of PUT training-split/position. Shared: upNextToday.ts, splitSkip.ts (splitPlaceOn), splitMoves.ts (queue), splitPlaceCases.json. Web: useSplitMoves.ts. Native: homeData.ts useSplitMoves, queries.ts showSplitPlace.
- Checked in the running web app with /tmp/relay-review/instant/check.mjs (20 checks); media in pr-media/instant-skip.
- Not done on purpose: keeping an offline skip to send later.
- PR 762: all GitHub checks passed 27 Dec 10:19 UTC on e2f0481f; waiting for the user's word to merge.
- 28 Dec: user said "Merge instant skip". PR 762 merged into develop as b788dc97 (same tree as tested). Remote branch auto-deleted. main untouched (50ee4198), nothing deployed. Full checks on develop: run 52407356422.
