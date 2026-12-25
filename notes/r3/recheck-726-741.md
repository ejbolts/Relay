# Recheck #726 (b0109a85..ff4379ce) and #741 (6b468046..2f7ed48f), 25 Dec 10:05 to 10:35 UTC, done
**#726: merge. #741: merge after one small fix (finding A below; patch recheck-726-741/741-suggestion.patch, only finishLines.ts, add a test with it).**
Typecheck of both heads without my scratch files: 0. Worktrees removed, servers stopped, nothing committed. Scratch tests: recheck-726-741/scratch-726 and scratch-741.
In the app, #726 (only a range 82-84): 90 -> 83.5 next day grey; 84.9 -> 83.9 and 81 -> 82.6 green; Home's 30 days grey.
Worktrees rc-726, rc-741, rc-726-old, rc-741-old (detached; remove at the end). Pictures in /tmp/relay-review/recheck-726-741/.
## 726 so far (10:12)
- Fuzz old vs new vs own oracle (scratch test, not committed): 120,000 random histories with goals as the form saves them (start = middle of the range), 1.83M rows (day/week/month): 17,134 differences, ALL "keep a range/weight", loss, green -> grey, each because of a real fast loss (last step or an earlier check-in). No other kind of change; 0 mismatches with the oracle. Home's 4 week change: same.
- goal-start-only difference: 0 with goals as saved (middle of the range counts as start weight). Theoretical only: very wide range, goal < 3 days old, check-in near its lower end.
- Gain goal, loss goal, from below: no difference at all.
## 741 so far (10:16)
- Fuzz (scratch) 40,000 random resumed workouts, no machine conversion: new workouts identical old/new; unchanged resume 0 lines; 1,057 differences, all where the numbers were before only on a set that didn't count; repeats 4 = same 4 as old rule (null kg typed as 0 kg on body weight).
- Same with machine conversion: 1,196 differences. FINDING A: repeats a said record when a new set with the same numbers stands BEFORE the said one and that one is on a machine that counts more (count is taken in order; key has no machine). Old rule was silent. e.g. first [100x1 @a, 105x1 @b] said 105x1; resume, set 1 -> 105x1: 105x1 said again.
- FINDING B (10:20): same promise broken by body weight: finish 105x5 (record said at 80 kg body weight), weigh in at 79.5, resume, log 105x5 again -> "105 kg x 5 · beat 100 kg x 5" said a second time (old rule: silent). Unit level; to see in the app. Table of all cases: /tmp/relay-review/recheck-726-741/cases-741.txt
- Accepted by design: said set made a warm-up/unticked, finished, made normal again, finished: said again (old: silent for these, but not for remove + log again).
- Fix idea (to try in scratch): remember per numbers the best machine factor said; a set is news only when its numbers weren't said, or it's on a machine that counts more. No counting needed.
- (10:22) Review's own patches 726-1 and 741-1 apply to the new code and pass (24 of 24, 72 of 72). New tests on the OLD source fail: 2 of 25 (726), 6 of 77 (741). Diffs of tests: additions only. 726: 104 related web tests pass, eslint, prettier 0. 741: 142 pass, eslint, prettier, build with tsc 0.
- Server 8570 = my rc-741 build (pid in recheck-726-741/serve-8570.pid; stop it).
- (10:26) In-app 390x844: finish (Row record said), resume, finish unchanged: no line, no toast, server has 1 record. OK.
- Merge: neither branch conflicts with any of the other 69 branches in open-refs.txt.
- Fuzz with set body weights 80/80.5 kg, 25,000 runs: repeats 67 (old rule 5). Fix tried in scratch (zzFixFinish.ts, saved as recheck-726-741/741-suggestion.patch): 8; all 77 finishLines tests + cases pass. With machines 41 -> 27, the rest are heavier machines (really more).
- Native jest features/body + home on rc-726: 125 of 126; home "while it loads, Up next keeps its shape" failed in the busy run, repeating alone and on the old commit.
- (10:27) FINDING B CONFIRMED IN THE APP (rc-741, 390x844): bench 72.5x11 logged and finished ("Record: 72.5 kg x 11 · beat 67.5 kg x 11"); check-in 82.5 kg instead of 83.3; resume, same set again, finish -> the same line again (w2-bw-1-first / -2-same-set-again pngs). The server does count it as a second record (two all_time rows), so it is new on paper; the line is word for word the same.
- 726 OPTIONAL: very wide range, goal set <3 days ago, long gap before: 88.5 (1 Aug) -> 82.3 (20 Oct), range 82-88 set 19 Oct: grey, because safeLoss also reads the goal's start weight, which for a range is its middle (85), not a real weight. With the goal set 1 Sep: green.
- (10:31) Promise check by set identity ("a record line needs a really new set with a record of its own"), 20,000 resumed workouts each: plain lifts 0 broken; machines with conversion 19 broken (old 0, my fix 0); different body weights per set 12 broken (old 0, fix 0). So FINDING A is a real break, FINDING B (same set again, lighter body) is a new record on paper (the live logger and the server both call it a PR).
- Suggested fix: recheck-726-741/741-suggestion.patch (applies to 2f7ed48f, 77 of 77 tests, eslint, prettier).
- 726 in the app: first try measured under the sample's own loss goal; repeating with only the range.
