# B6. Nothing unchanged is downloaded twice, or worked out twice

Branch `feature/unchanged-stays-on-phone`, worktree `/home/user/wt/unchanged`, one commit on `origin/develop` 6b2d36a1. Pushed (7076c936). No PR opened.

## What changed
Application code only in `backend/app/read_cache.py`.
- A label (`ETag`) now has two halves: `W/"<key>-<fingerprint>"`. The key is what it was: account, address, counters, date, app release, server process. The fingerprint is a hash of the account, the address and the answer itself.
- A current key is confirmed without work, as today. When only the key moved (new day, restart or deploy, app update, a save that changed another screen), the server works the answer out once and compares fingerprints. Same answer: "not modified", nothing sent.
- The newest label of each read is kept apart from its body (1,536 labels, under 600 bytes each, about 0.8 MB). Both apps keep sending the label their copy came with, not the newer one from a "not modified". Without this map every opening would work everything out again once other members had pushed the bodies out.
- Requests for the same answer at the same time wait for the first. They are handed its answer directly, so this also holds for answers too long to keep. If the first one fails, the others each work it out themselves.
- Labels from the previous release match nothing, so the first opening after the deploy downloads everything once.
- Docs (`TECHNICAL-REFERENCE.md` had nothing on labels), `release.json`, `RELEASE-NOTES.md`: one bullet after "Faster opening".

I started from the challenger's patch. Different here: the fingerprint uses the same account and address as the cache slot (parameter order cannot split them), waiting requests get the answer itself, one failure lets all waiters go at once instead of one after the other, and a made-up fingerprint is not repeated back when the right one is known.

## Measurements
Sizes are before compression. Lane runs at load 64-84, one run each; the counts of answers and KB do not depend on load.

**Next opening after the key moved**

| | base | branch |
| --- | --- | --- |
| heavy, next day, 13 reads (date moved in the process) | 13 answers, 1,878 KB | 0 answers, 0 KB |
| heavy, after a restart, 12 reads (small server) | 12 answers, 3,037 KB, 13.3 s | 0 answers, 0 KB, 10.9 s |
| regular, after a restart, 12 reads (small server) | 12 answers, 731 KB, 2.9 s | 0 answers, 0 KB, 3.2 s |

**It saves download, not server work:** that first opening still works everything out once. In real use a little is still sent each day, because the app asks for Home by date and that address is new every day.

**Settled opening** (nothing changed, median of 15, small server)

| | base | branch |
| --- | --- | --- |
| heavy | 60-70 ms processor, 284-291 ms | 60-70 ms processor, 220-287 ms |
| regular | 60 ms, 215-287 ms | 60-70 ms, 287-290 ms |
| heavy, a day later, bodies pushed out (in process) | 143-145 ms | 129-133 ms |

Processor time is counted in steps of 10 ms, so these are equal.

**Three windows at once, heavy** (processor time, median of 5; one window in brackets)

| | base | branch |
| --- | --- | --- |
| Award check | 2,330 ms (470) | 560 ms (400) |
| Personal records | 2,260 ms (700) | 640 ms (660) |
| Earlier-history summary | 4,260 ms (590) | 530 ms (530) |

Peak memory over those runs: 218 MB base, 210 MB branch (heavy); 190 and 189 MB (regular).

## Attacks on the cache
| Attack | Result |
| --- | --- |
| Equal answer of another account, or at another address, 13 reads | always answered in full |
| Sign out, sign in as somebody else on one phone | 401, then everything in full; checked in the browser too |
| Admin resets the password | 401 |
| Friend removed or blocked, with labels that had outlived their key | shows at once: 200 without the friend, 403, 404 |
| New day, restart, app update | same answer confirmed; a changed one is sent |
| A save while another window's older answer is being worked out | the window that asks after the save gets the new answer, and the old one is not kept over it |
| First of four windows fails | it alone gets the error, the others get their answer, nothing stays behind |
| First window closes its connection (real server, 6 rounds) | the other two got the same full answer, no error in the log |
| Memory | bounded, tested |

- **Several server processes:** a label from one is judged by the other on content, so it cannot confirm something different from what that process would send. That process may itself not know of a friend change made in the other. That limit exists today and Relay runs one process.
- **Time zones:** the server's own date is used, as before; the app's date is part of the address.

## Tests
- New `backend/tests/test_unchanged_answers.py`, 19 pass. "One answer for several windows" is proven by counting how often the answer is worked out: once for three windows, both when they wait for each other and when they queue for a request turn.
- Seeded comparison, 3 seeds: two phones that keep their labels, with random saves, friendships, blocks, days, restarts and full memory. After every step, what each phone shows equals what a server that remembers nothing sends. 22 further seeds, run once and not committed: no difference.
- Broken on purpose: 8 of 8 caught (account or address left out, labels dropped with bodies, no waiting, waiting for an older answer, fingerprint ignored, stale label accepted, unbounded labels).
- `test_read_cache.py`: the tests of the cache's inner shape were adapted; the comparison of labels is now tested over HTTP. The two guards that a label follows its window and account are untouched. The 8 MB memory guard now counts the labels.
- Related backend tests: 165 in 17 files pass. Merged with the import branch (no conflicts), the new tests of both plus the read-cache file pass together: 60. Full suite not run (AGENTS.md).
- Five release-notes Vitest files (29), `ruff check`, `ruff format --check`, prettier: clean.

## Checked in the running app
Web 1.5.0, `sample-regular`, 390x844, reopened after a server restart. On base none of 13 labelled reads was confirmed (708 KB sent). On the branch 11 of 17 and 9 of 10 in two runs; what was sent were pages asked for the first time and the check-ins. Then signed in as `sample-new` in the same browser: nothing confirmed, nothing of the first account shown. The text of Home before and after the restart differed only by a "3" next to the date, the spot of the Home tips button, which does not come from these reads; base differed too. All 12 copies kept through the restart equal what a phone without copies is sent.
Scripts and logs: `/tmp/relay-review/build-unchanged/`.

## What a reviewer should attack
- `conditional_read`: any way to get a 304 for an answer that was not worked out for the current key.
- `ResponseCache.answer`: a waiting request holds its thread and request turn. It never holds more than the same request did before, and there is no time limit on the wait because the first one always finishes or fails.
- A read whose answer depends on something the counters ignore. That was already wrong before; it still is.

## Known gaps
- An account asking for very many different windows can push out others' labels. The cost is one opening worked out again.
- A third window can come in after the first has finished, because only two first-screen reads run at once. An answer over 2 MB is not kept, so it would then be worked out again.
- Native app not run; its label handling was read in code.

## Draft PR text
**What changed and why.** Relay labels its answers so a phone can ask "has this changed?". The label followed a counter and the date, so every first opening of a day, and every one after an update, downloaded everything again. It now also carries a fingerprint of the answer, tied to the account and the address, so the same answer is confirmed instead of sent. Several windows asking for the same thing at once now share one piece of work.

**How it was verified and how to try it.** `python -m pytest backend/tests/test_unchanged_answers.py backend/tests/test_read_cache.py`. For the heaviest sample account, the first opening of a new day went from 1.9 MB (before compression) to nothing for the 13 reads measured, and three windows at once cost the server about as much as one. To try it: open Relay, restart the server, open it again and look at the network list.

**Risks.** Confirming an answer that changed, or that belongs to somebody else, would show old or wrong data. Random comparisons, and tests for other accounts, sign-in on a shared phone and removed or blocked friends guard against that. The first opening of the day still costs the server the same work.

**Android and iOS.** Suggestion, not tested on Android/iOS: open the app on two days in a row and check that Home, records and friends are up to date.

**No media:** nothing visible changes.

Platforms: both (server only)

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01E9xbzckBUghFQX9mwxBQ5W
