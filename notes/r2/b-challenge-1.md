# Challenge 1: the server and network proposals

Round 2, category B. I checked changes 5-11 and 13 of `b-proposal.md` and did not write any of them. I read the browser changes (1-4, 12) but did not test them. Scripts and logs are in `/tmp/relay-review/b-challenger-1/`.

**How far to trust the numbers.** The machine was very busy (load 45-57). Old and new took turns in the timing lane. `cpu` is processor time on the server, median of 5 with the range in brackets. "Small server" is the simulated quarter core with 1 GB.

| # | Change | Verdict | In one line |
| --- | --- | --- | --- |
| 5 | Import doesn't freeze everyone | **Change** | Reads are fixed, but some of other members' saves fail with an error during a long import |
| 6 | Nothing unchanged is downloaded | **Change** | Works, but makes ordinary openings 13-16 times slower on the server once its store is full. Fix built |
| 7 | Only the changed exercise | **Keep** | No difference from a full rebuild in any random check |
| 8 | Awards read history once | **Keep, in a smaller form** | The prototype still loads twice. One changed function fixes that: 350 → 56 ms (long histories only) |
| 9 | Shorter "Checking awards…" | **Keep** | Same answers; saves about 30% |
| 10 | Small photos | **Keep** | Not built or measured by anyone yet |
| 11 | Lighter install | **Keep** | Leave the share card on the PNG |
| 13 | A new day doesn't clear numbers | **Drop** | Its table is wrong for one read, and few would feel the gain |
| New | Work out the same answer once | **Add** | Three windows at once: 3,300 → 450 ms. No risk of old numbers |

**Order for the server:** 7, 9, 6 with "New", 8, 5.

---

## 5. Import: change

The proposal is right that reads stop freezing. It says others' saves "wait (up to 8 s)". In a long import (1,500 days or more here) some of them **fail**; with one year of data they were only slow.

| Small server, one member imports | Import | Another member's slowest save | Saves failed | Slowest Home read |
| --- | --- | --- | --- | --- |
| Now, 1 year | 10.4 s | 10.5 s | 0 of 8 | 10.1 s |
| Prototype, 1 year | 11.6 s | 11.5 s | 0 of 8 | 0.9 s |
| Now, 1,500 days, four devices saving | 50.8 s | 50.7 s | 0 of 8 | 48.1 s |
| Prototype, same | 55.4 s | 13.5 s | **12 of 31** | 3.3 s |
| Now, whole history | 50.3 s | 50.2 s | 0 of 8 | 49.8 s |
| Prototype, whole history | 60.9 s | 13.3 s | **1 of 7** | 1.0 s |

A failed save gets a bare "500 Internal Server Error" after about 8 s waiting for the database's write lock (`BUSY_TIMEOUT_SECONDS`), plus up to 5 s waiting for a turn.

To be fair to the prototype: my test client waits forever. Real apps give up after 10-20 s, so today's freeze also looks like a failure to them, although the server does save it later. The prototype is still better overall.

**What survives a 500 in the web app (read in the code):** finished workouts and check-ins stay on the phone and are sent again. Settings and edits show an error. Reactions and comments show an error too, because only 502, 503 and 504 count as "try later" (`api.ts` `isConnectionFailure`).

**Corrections**
1. Build it as proposed (plain `def`, `file.file.read`).
2. In the same PR, add one handler in `main.py` for `OperationalError` with "database is locked". Answer **503** with `Retry-After` and a plain sentence ("Relay is busy saving something large. Try again in a moment."). Comments and reactions then wait and send themselves. One 503 does not show the offline notice: that needs 20 s and two failures.
3. Don't raise the 8 s limit: each waiting save holds one of the five turns.
4. Say in the PR that saves can still be refused during a very long import.

**Next step if it's seen in practice:** write rows in bulk. Of the time the lock is held, writing rows is about 82% (11.5 of 14.0 s of processor time for the whole history), reading the file 10%, records 7%. Moving the file reading out of the lock is therefore not worth it.

**Tests to add:** a second connection holds the write lock and a save gets 503, not 500; the same save works once it's free; another account can read while an import runs.

---

## 6. Unchanged downloads: change

**The saving is real.** 1,878 KB (uncompressed) → 0 for the 13 opening reads on heavy.

**But the prototype slows down the most common opening.** The label is only compared after the answer is worked out again, unless its body is still in the server's 4 MB store. Web and native keep the label they **sent**, not the new one from a "not changed" answer (`api.ts` `readSaved`, `conditionalReads.ts`). So their label stays old, and every opening after the body is pushed out costs full work. Round 1 found that store already full with 17 accounts.

| Heavy, server cpu for 13 reads | Now | Prototype | With my fix |
| --- | --- | --- | --- |
| Next day, first opening | 2,541 | 2,272 | 2,979 |
| Settled | 112 | 132 | 135 |
| Settled, body pushed out | **114** | **1,492** | **141** |
| Pushed out again | **107** | **1,689** | **135** |

The proposal calls the web line that would avoid this "optional". It can't be the fix: installed apps don't change.

**The fix (built, `read_cache-fixed.patch`):** the server remembers the label of each answer separately from its body, and keeps it when a body is dropped or was too large to store. One label takes about 560 bytes, so I capped it at 1,536 (about 0.8 MB). With the 4 MB of bodies and 3 MB of histories, that stays under the 8 MB total an existing test guards. **Add it to that test.** Hash the account, path and query into the content half, but **not** the app's release, so a new release doesn't download everything again.

**The headline is too strong.** "338 → 0 KB next day" came from a script that kept the same addresses. The real web asks for `/api/dashboard?on_date=<today>`, a new address each day, and only sends a label for the same address. So the dashboard (28-29 KB) still downloads on a new day. Say "almost nothing".

**It doesn't save server work.** The first opening of a day still costs 2-3 s of cpu on heavy.

**Tests.** The prototype fails **four** existing tests, not three. The missed one is `test_conditional_baselines.py::test_the_window_is_part_of_the_key`. That one and `test_the_query_and_the_account_are_part_of_the_key` are real guards; both pass with my fix. The other two only look at the store's inner shape and need updating.

**Safety, checked with throwaway tests (7, all pass on my variant):**
- an equal answer for another account, or at another address, is never vouched for;
- removing or blocking a friend shows at once (200/403, then 404);
- a signed-out label gets 401;
- the answer is 304 exactly when the body is the same, over five saves;
- a new release, or a body pushed out, still gives 304 with no work.

Copy them from `/home/user/wt/b-ch1/backend/tests/test_zz_ch1_labels.py`. I did not test through Caddy. The label stays "weak" as today.

---

## 7. Only the changed exercise: keep

I tried to break it with random histories: merged machines, weight conversion between machines, kg and lb, blocks, fresh starts, weigh-ins, bodyweight and assisted lifts, cardio inside strength workouts, deletes, and workouts with identical times.

| Compared with a full rebuild, 450 random histories | Checks | Different |
| --- | --- | --- |
| Records of one exercise | 4,050 | 0 |
| Records of one workout; one exercise in one workout | 3,574 | 0 |
| Narrow rebuild after cardio, strength, workout delete, photo merge, cardio figures | 2,386 | 0 |
| Records without a workout; the delete warning (change 9) | 1,655 | 0 |
| Narrow rebuild after deleting a machine photo (40 more histories) | 102 | 0 |

The photo-delete row is weak evidence: only 1 of those 102 deletions changed a record at all.

**The check can fail:** when I dropped one exercise on purpose, 9 of its 13 comparisons caught it.

| Heavy, cpu | Now | Prototype |
| --- | --- | --- |
| Save a cardio session | 480 (434-531), 607 (559-773) | 27 (22-35), 26 (24-32) |
| One exercise's records | 485 (472-543), 327 (318-419) | 48 (47-79), 48 (47-54) |

Regular: 35 → 19 and 18 → 11.

**Corrections**
- The "not in the prototype" places: cardio figures and photo merge are safe to narrow. For photo delete, first add a test in which the deletion changes a record. Calories don't enter records at all, so that one needs no rebuild.
- Leave full rebuilds for unit switches, weigh-ins, imports and archive, as proposed.
- **Test to add:** a small version of `random_compare.py` with fixed seeds, narrow against full.

---

## 8. Awards read history once: keep, in a smaller form

**The prototype doesn't deliver its headline yet.** It still loads heavy's history twice. The missing piece is how the history is counted. Counting each object once gives 2.87 MB, just under the 3 MB limit. I built only that (`_size` in `profile_history_cache.py`, about 8 lines):

| Heavy, cpu | Now | Prototype | With my `_size` |
| --- | --- | --- | --- |
| Unlocks | 530, 572 | 428, 442 | 371, 390 |
| Then collection | 350, 315 | 271, 298 | **56, 54** |
| Both | 903, 849 | 692, 741 | **427, 432** |

- Two runs each; the "now" and "prototype" columns come from different sessions on the same busy machine.
- **Regular members gain nothing** (48 → 43): they already share one load.
- **The room is thin.** 2.87 of 3 MB for 1,652 workouts, so a somewhat longer history misses again. Sharing equal dates and ids brings it to 1.63 MB but costs about 61 ms per load, a third of the load. Share them while loading, not in a pass afterwards, and only if you want that room.
- Counting this way is also closer to the truth: Python really holds 2.84 MB, and today's count says 4.85.

**Earned rewards are safe, as far as I could test.** Adding kilos in another order moved the total by at most 0.00000003 kg, even with 20,000 sets. The allowed gap is 0.000001 kg. In 570 made-up histories that end exactly on a target (10 to 2,500 tonnes), nobody lost anything, with or without rounding.

In the random histories, 7 of the first 540 award comparisons differed. I opened two: both were the ninth decimal of the tonnes total (32.241711758 against ...759), as the proposal warned. I then compared kilos separately, and 810 more comparisons showed no other difference.

**Corrections**
1. Round the **total** to a gram in `compute_border_stats`, not each day. That can only round a holder up to the target.
2. Test a holder exactly on 200 and 1,000 tonnes, whose unlock and original date must remain.
3. The prototype also limits exercises to the account's own. Today's query doesn't. Keep today's behaviour, or explain it in the PR.
4. Don't raise the 3 MB limit.

---

## 9. Shorter "Checking awards…": keep

Heavy 928 (921-1,160) → 664 (599-694) and 955 (945-996) → 691 (574-782). Regular 66 → 58. That includes 8. No difference in the random checks. The proposal's 1,244 → 664 is on the generous side: say "about 30% less".

---

## 10 and 11. Sizes: keep

- **10.** The code matches the proposal. Give sizes in `rem`, not `px`, so larger text still gets a sharp photo. The large animated headers must keep the full photo. The 25 KB is still an estimate: measure it.
- **11.** I made the WebP logo: 81 KB → 7-10 KB. `workoutCard.ts` refuses anything but PNG, so leave the share card alone. But the share card's comment says the installed app already has this logo: if the PNG leaves the offline set, sharing a card **offline stops working**. Either keep the PNG in the set (the sign-in still gains) or let the card use the WebP and check an exported card.

---

## 13. A new day doesn't clear your numbers: drop

- **The table is wrong.** It says exercises don't use today's date. They do: `tracker_schemas.py:117` and `training_metrics.py:410` ask for it while the answer is being **written out**, after the main work. I found it by recording every use of today's date through the real addresses.
- **The proposed guard would miss it**, because it only watches the main work. That is exactly the mistake that shows old numbers.
- **What's left is small.** Records and baselines are the clean ones: about 1.1 s for heavy, but 29 ms for regular and 17 ms for edge, once a day.
- After 6, 7 and 8 there is less to gain.

If you still want it: records and baselines only, with a test that asks through the real address and fails on any use of today's date.

---

## New: work out the same answer once

**What a user notices.** After a save, a phone, a tablet and an open browser window all ask for the same numbers. Today each is worked out separately, and they slow each other down.

| Heavy, server cpu | 1 window | 2 at once | 3 at once |
| --- | --- | --- | --- |
| Baselines, now | 430 | 2,120 | **3,300** |
| Baselines, with this | 420 | 430 | **450** |
| Records, now | 470 | 1,080 | 1,530 |
| Records, with this | 490 | 500 | 680 |
| Unlocks, now | 410 | 880 | 1,670 |
| Unlocks, with this | 340 | 290 | 260 |

**How.** About 20 lines in `read_cache.py` (in the same patch as 6): the second asker waits for the first and uses its answer. Same key as today, so it can't show older numbers than the store does. If the first fails, the next one works it out itself (tested).

**Limit.** Answers over 2 MB aren't stored, so waiting askers would work one after another. The builder should hand the finished answer over directly.

**Who.** People with Relay open on more than one device or window. I have no figure for how many that is.

---

## Looked at, not worth a change now

| Idea | Why not |
| --- | --- |
| First start of a release (about 32 s) | Any server file change rebuilds all records. Narrowing the list of files risks old records. I didn't test an alternative |
| Compression | About 30 ms per heavy opening |
| Dashboard asked twice on a first visit | 84 + 78 ms, first visit only |

---

## What I ran and what I did not

- **Ran:** all tables above. On my variant, six read-cache and conditional-read test files (only the two inner-shape tests fail) and my seven throwaway tests.
- **Also run:** the history, conditional-awards, unlocks, collection, borders, border-query and unlock-date test files on my variant: 74 pass.
- **Not run:** the full suites, a real small server, Caddy, phones, the native app, and 10 and 11 as built changes.
- **Different code in one column:** "with my fix" and "with my `_size`" are the prototype plus my changes (`read_cache-fixed.patch`, `history_size.patch`), in `/home/user/wt/b-ch1` (throwaway, not committed). Its two `_base_*.py` files and `test_zz_ch1_labels.py` are test helpers, not part of any change.
