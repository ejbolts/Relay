# Server and database: what is slow, what is wasted, what runs out first (category B, round 1)

Base `develop` 6b2d36a1, sample accounts only. No repo file was changed.

**Answer.** On a small server the processor runs out first, long before memory, disk or database locks. One thing stops everybody at once: a workout-file import freezes the whole server until it is done. Unchanged data is already cheap. The cost is that any change to an account makes the next opening read the whole training history again four separate times (a fifth on the Exercises list), and that some actions by *other* people cause the same. The cost follows history length: small for a 43-workout account, 3 s of processor time for a 1,652-workout one.

## How it was measured, and how far to trust it

- `cpu ms` is processor time inside the server and barely depends on the cap. It is the figure to compare before and after. `ms` is what a client waits.
- **uncapped** = one of this machine's reserved cores. **simulated** = quarter of a core and 1 GB (`prodcal` from `measure/server/capped.py`; its cgroup v1 approach works here: 0.75 s of work took 3.23 s). Neither is a measurement of the real Oracle server, which was not contacted. The simulated cap gives 25 ms of work per 100 ms, so anything under 25 ms looks free and anything longer takes about 4 times as long.
- Timings ran through the timing lane; median of 5 with the range, unless noted. Other reviewers kept the machine busy (load 7-24), so single uncapped timings can be 1.5 times too high. Figures marked `~` ran on shared cores.
- "cold" = first read after the account changed (or after a restart). "warm" = same read again without an ETag. "304" = with an ETag.
- The heavy account (1,652 workouts, 27,000 sets) is an extreme sample, not a typical member. Read its figures as "where every regular user is heading".
- Not done: real Oracle hardware, Caddy itself, slow disks, more than 10 openings at once, video and photo processing, push sending.

## Table 1. Reads, sample-heavy (ranked by processor time)

| Read | cpu ms cold | uncapped ms cold (range) | simulated ms cold (range) | warm / 304, simulated | SQL | Rows read | KB sent |
| --- | --- | --- | --- | --- | --- | --- | --- |
| snapshot whole history | 3,250 | 3,281 (2,838-6,050) | 15,292 (14,307-15,492) | 14,520 / 7.4 | 47 | 37,501 | 22,198 |
| workouts export.csv | 2,023 | 2,027 (1,944-2,499) | 11,006 (9,698-11,483) | 11,599 / none | 46 | 37,874 | 3,180 |
| border-impact | 952 | 950 (821-999) | 4,110 (3,612-4,515) | 4,401 / none | 49 | 72,356 | 0 |
| profile/unlocks | 702 | 724 (475-1,897) | 1,397 (1,283-6,664) | 5.2 / 6.2 | 20 | 32,053 | 0 |
| snapshot older year | 652 | 663 (501-768) | 3,397 (3,314-3,610) | 3,292 / 6.9 | 17 | 7,503 | 4,399 |
| personal-records | 640 | 647 (544-683) | 2,410 (1,999-2,901) | 12 / 5.7 | 12 | 31,876 | 752 |
| account archive | 629 | 818 (779-941) | 3,250 (3,201-3,311) | 3,289 / 3,111 | 1 | 1 | 20,141 |
| personal-records one lift | 489 | 490 (306-590) | 2,094 (1,400-2,188) | 5.8 / 6.4 | 11 | 30,612 | 48 |
| exercise-history-baselines | 479 | 486 (451-529) | 1,989 (1,811-2,698) | 5.8 / 5.6 | 5 | 27,181 | 211 |
| collection/progress | 458 | 460 (316-513) | 1,581 (1,487-2,297) | 5.4 / 4.4 | 18 | 32,053 | 0 |
| profile/collection | 445 | 460 (325-616) | 2,013 (1,296-2,178) | 6.7 / 5.1 | 18 | 32,053 | 38 |
| progress (library) | 433 | 450 (271-646) | 1,711 (1,181-1,904) | 5.8 / 6.4 | 4 | 27,766 | 14 |
| profile/borders | 378 | 381 (315-673) | 2,288 (1,417-6,899) | 5.9 / 4.9 | 15 | 32,049 | 32 |
| friend lifts | 349 | 354 (283-590) | 1,387 (1,190-2,099) | 5.9 / 5.3 | 11 | 27,938 | 20 |
| calendar whole history | 314 | 316 (188-341) | 994 (904-1,717) | 10 / 6.7 | 10 | 28,767 | 1,067 |
| profile/badges | 281 | 285 (270-494) | 1,596 (1,300-2,182) | 5.2 / 4.5 | 17 | 32,019 | 6 |
| own profile | 151 | 158 (149-379) | 514 (418-1,210) | 6.3 / 6.9 | 25 | 8,027 | 385 |
| progress one lift | 131 | 136 (110-269) | 1,092 (585-1,293) | 7.8 / 5.5 | 13 | 4,279 | 303 |
| workouts/snapshot 3 months | 125 | 127 (94-253) | 412 (392-1,177) | 11 / 5.5 | 11 | 1,837 | 1,036 |
| training-block summary | 90 | 92 (77-258) | 490 (398-1,284) | 492 / none | 12 | 4,118 | 0 |
| dashboard compact | 83 | 84 (69-203) | 308 (221-996) | 6.5 / 6.5 | 31 | 5,048 | 161 |
| sharing/friends | 79 | 81 (63-254) | 211 (208-302) | 11 / 7.6 | 33 | 700 | 185 |
| dashboard | 76 | 78 (71-92) | 302 (298-382) | 5.8 / 5.7 | 31 | 5,048 | 366 |
| lift leaderboard | 61 | 62 (61-98) | 376 (280-1,092) | 5.5 / 6.8 | 10 | 6,291 | 6 |
| calendar older year | 49 | 52 (47-191) | 282 (210-286) | 7.1 / 5.9 | 10 | 6,523 | 221 |
| timeline page 2 | 47 | 48 (39-55) | 204 (192-280) | 5.7 / 5.0 | 21 | 489 | 135 |
| muscle-volume 12 weeks | 45 | 47 (44-315) | 207 (200-809) | 289 / none | 9 | 1,859 | 1 |
| own profile workouts | 44 | 48 (40-51) | 118 (113-195) | 10 / 5.5 | 25 | 988 | 140 |
| cardio | 38 | 40 (37-42) | 111 (106-187) | 6.3 / 3.0 | 5 | 1,011 | 259 |
| sharing/timeline | 37 | 40 (36-45) | 116 (114-200) | 6.5 / 5.5 | 21 | 518 | 142 |
| sharing/feed | 37 | 38 (33-46) | 183 (100-880) | 8.0 / 9.2 | 21 | 233 | 68 |

`border-impact` is the delete warning. `snapshot older year` is a whole year; the web asks for six months at a time (2.1-2.2 MB, ~340 ms of processor time).

Everything else the app calls is at most 35 ms uncapped when cold and 4-10 ms warm. 304s are 2-6 ms uncapped. Even the smallest signed-in read costs 3-5 ms.

**Regular (43 workouts), cold:** nothing above 60 ms uncapped except the account archive (192). Simulated: 100-310 ms for the 15 largest, most others under 100. **Edge (20):** nothing above 47 ms uncapped except the archive (168).

## Table 2. Cost of one opening (all 30 reads, processor time)

| Account | After any change | Unchanged, server copy | Unchanged, 304s only |
| --- | --- | --- | --- |
| Heavy | **3,047 ms**, 322 statements, 3.6 MB of JSON | 137 ms | 70 ms (18 reads that support it) |
| Regular | 437 ms, 325 statements, 1.5 MB | 95 ms | 49 ms |
| Edge | 405 ms, 305 statements, 1.3 MB | 111 ms | 61 ms |

## Table 3. Writes (ms, median and range)

| Write | Heavy uncapped | Heavy simulated | Regular uncapped | Regular simulated | SQL |
| --- | --- | --- | --- | --- | --- |
| weigh-in: today | 519 (376-609) | 2,497 (1,788-2,512) | 22 (21-23) | 98 (96-102) | 17 |
| weigh-in: 3 years ago | 417 (8.7-568) | 1,802 (11-2,587) | 25 (9.7-40) | 102 (89-111) | 19 |
| sign-in | 328 (270-358) | 1,107 (1,098-1,200) | 276 (268-381) | 1,191 (1,125-1,203) | 6 |
| workout: edit one from 3 years ago | 206 (169-335) | 915 (784-1,482) | 62 (53-66) | 201 (196-214) | 62 |
| workout: save new (today) | 168 (152-376) | 698 (606-1,386) | 48 (46-51) | 208 (122-276) | 52 |
| workout: edit today's | 162 (153-275) | 722 (710-1,388) | 69 (52-90) | 215 (203-280) | 63 |
| workout: delete one from 3 years ago | 162 (159-396) | 873 (608-1,321) | 34 (34-42) | 109 (107-186) | 44 |
| workout: delete today's | 143 (123-273) | 606 (602-1,287) | 30 (28-38) | 107 (102-196) | 45 |
| **cardio: save, as the app's form sends it (with its exercise)** | 532 (404-641) | 2,826 (2,199-2,905) | 36 (34-44) | not run | 26 |
| **settings: switch kg/lb** | 578 (396-594) | 2,893 (2,107-2,909) | 34 (32-40) | not run | 22 |
| cardio: save without an exercise | 12 (10-17) | 20 (12-90) | 12 (9.6-13) | 13 (9.1-87) | 10 |
| social: delete comment | 12 (10-20) | 13 (9.5-30) | 10 (9.7-18) | 14 (12-85) | 14 |
| social: comment | 12 (11-18) | 14 (9.5-85) | 11 (10-12) | 12 (11-86) | 14 |
| social: react | 12 (9.4-20) | 20 (9.8-86) | 11 (8.1-12) | 14 (11-86) | 13 |
| live: start | 11 (11-11) | 12 (12-12) | 8.8 (8.8-8.8) | 6.5 (6.5-6.5) | 6 |
| split: save | 11 (9.3-13) | 11 (10-84) | 9.6 (8.9-9.8) | 12 (11-84) | 9 |
| settings: preferences | 11 (10-11) | 12 (10-79) | 9.4 (9.1-9.9) | 11 (10-85) | 13 |
| live: tick a set | 8.4 (8.3-9.2) | 11 (8.9-87) | 8.5 (7.3-9.6) | 8.7 (6.0-80) | 6 |
| cardio: delete | 7.9 (6.6-11) | 9.0 (7.8-84) | 8.3 (7.0-9.2) | 10 (8.4-80) | 6 |
| live: discard | 7.6 (7.6-7.6) | 78 (78-78) | 6.2 (6.2-6.2) | 76 (76-76) | 4 |
| settings: tips sync | 7.2 (6.4-8.7) | 10 (7.2-86) | 7.7 (6.2-8.0) | 8.8 (7.5-83) | 5 |
| settings: small setting | 6.5 (5.9-6.8) | 7.0 (5.2-78) | 5.5 (5.5-6.1) | 7.4 (7.1-78) | 4 |
| body sizes: save | 5.2 (4.6-6.5) | 11 (8.2-80) | 6.6 (4.8-7.8) | 8.2 (7.3-79) | 5 |

## Table 4. The same read at three history lengths (uncapped ms, cold; rows read)

| Read | 50 workouts | 500 | 1,652 |
| --- | --- | --- | --- |
| snapshot whole history | 79 ms, 1,242 rows | 1,018 ms, 11,442 rows | 3,281 ms, 37,501 rows |
| border-impact | 64 ms, 2,920 rows | 249 ms, 22,305 rows | 950 ms, 72,356 rows |
| profile/unlocks | 42 ms, 1,336 rows | 111 ms, 9,914 rows | 724 ms, 32,053 rows |
| personal-records | 36 ms, 1,289 rows | 159 ms, 11,890 rows | 647 ms, 31,876 rows |
| exercise-history-baselines | 7.3 ms, 24 rows | 121 ms, 7,363 rows | 486 ms, 27,181 rows |
| profile/collection | 32 ms, 1,334 rows | 108 ms, 9,914 rows | 460 ms, 32,053 rows |
| progress (library) | 18 ms, 853 rows | 110 ms, 8,389 rows | 450 ms, 27,766 rows |
| friend lifts | 32 ms, 2,149 rows | 143 ms, 9,364 rows | 354 ms, 27,938 rows |
| own profile | 22 ms, 323 rows | 63 ms, 2,483 rows | 158 ms, 8,027 rows |
| workouts/snapshot 3 months | 88 ms, 1,242 rows | 125 ms, 1,837 rows | 127 ms, 1,837 rows |
| dashboard | 50 ms, 1,402 rows | 74 ms, 2,749 rows | 78 ms, 5,048 rows |
| cardio | 8.2 ms, 35 rows | 12 ms, 305 rows | 40 ms, 1,011 rows |
| body-measurements | 4.7 ms, 24 rows | 9.0 ms, 193 rows | 17 ms, 634 rows |
| sharing/friends | 59 ms, 700 rows | 65 ms, 700 rows | 81 ms, 700 rows |
| save a weigh-in, today | 26 ms, 1,176 rows | 168 ms, 11,491 rows | 519 ms, 37,883 rows |

## Table 5. Friends (uncapped ms, cold; heavy with copies of its real friends)

| Read | 13 friends | 39 | 91 |
| --- | --- | --- | --- |
| Friends list | 81 ms, 185 KB | 126 ms, 553 KB | 385 ms, **1,287 KB** |
| Lift leaderboard | 62 | 120 | 237 |
| People search (no saved copy) | 25 | 49 | 94 |
| Feed / timeline page | 38 / 40 | 38 / 40 | 48 / 45 |
| Friend's lifts comparison | 354 | 296 | 413 (own history dominates) |

Feed and timeline do not grow with friends. The friends list grows by 14 KB for each friend.

## Table 6. Several people opening at the same moment (`burst.py`, heavy + regular + edge + others)

Home = the reads Home needs to be drawn. Rest = everything else asked for while opening, without the awards and own-profile reads that follow. No request failed in any run.

| Apps | State | Simulated: Home p50 / p95 | Simulated: rest p50 / p95 | Processor | Uncapped: Home p50 / p95, rest p95 |
| --- | --- | --- | --- | --- | --- |
| 1 | first visit | 499 ms / 500 ms | 8.9 s / 8.9 s | 3.35 s | 153 ms / 287 ms, 2.5 s |
| 1 | returning, own data changed | 1.0 s / 1.1 s | 8.3 s / 9.1 s | 3.15 s | 153 ms / 370 ms, 2.2 s |
| 1 | returning, nothing changed | 102 ms / 117 ms | 394 ms / 423 ms | 0.14 s | 54 ms / 58 ms, 144 ms |
| 5 | first visit | 2.2 s / 2.4 s | 18.4 s / 27.3 s | 7.97 s | 608 ms / 697 ms, 5.7 s |
| 5 | returning, own data changed | 2.1 s / 2.4 s | 16.1 s / 25.8 s | 7.7 s | 520 ms / 612 ms, 4.5 s |
| 5 | returning, nothing changed | 735 ms / 917 ms | 2.3 s / 3.2 s | 0.7 s | 190 ms / 287 ms, 614 ms |
| 10 | first visit | 4.6 s / 4.8 s | 37.3 s / 40.4 s | 13.68 s | 1.1 s / 1.3 s, 11.0 s |
| 10 | returning, own data changed | 4.2 s / 4.4 s | 35.4 s / 42.9 s | 13.95 s | 983 ms / 1.3 s, 10.6 s |
| 10 | returning, nothing changed | 1.7 s / 1.9 s | 7.3 s / 7.5 s | 1.73 s | 399 ms / 485 ms, 1.4 s |

One person here is sample-heavy; at 5 and 10 the others have 20-252 workouts. Simulated: 3 runs for 1 and 5 apps, 2 runs for 10.

## Table 7. Start-up, memory, idle

| | Uncapped | Simulated |
| --- | --- | --- |
| Restart until the first answer | 2.8-3.5 s | 11.8-12.7 s |
| The same without compiled app files, as the service runs it | 3.1-3.3 s of processor time | 13.3-13.7 s |
| First start of a new release (all records rebuilt, 17 accounts) | 7.7-8.0 s of processor time | **32-33 s** |
| Migration step before every start (`alembic upgrade head`, nothing to do) | ~2-2.7 s | not measured |
| Memory after start | 139 MB | 139 MB |
| After sample-heavy opened | 177 MB | 178 MB |
| After 200 more requests from 7 accounts | 192 MB (peak 209) | 190 MB (peak 210) |
| After 10 apps opened at once, three rounds | 315 MB | 288 MB |
| After one whole-history read and exports (22 MB answer; no current web screen asks for it) | 342 MB (peak 423) | 329 MB (peak 412) |
| Idle | 60 ms of processor time a minute, 120 with 13 live sockets | 220-260 |

A border or badge changes the weigh-in figures (`lockhold.py`, heavy):

| | Uncapped | Simulated |
| --- | --- | --- |
| Weigh-in, no border worn | 459 ms (337-506) | 2.2 s (1.7-2.3) |
| Weigh-in, border worn | 663 ms (658-792) | **3.3 s** (3.3-3.3) |
| Another member's small save, alone | 6 ms | 5-7 ms |
| The same save sent during heavy's weigh-in | 408-665 ms | **1.5-3.2 s** |
| Another member's read during it | 5 ms | 6-61 ms |

Live sockets (`ws.py`, simulated): one saved workout with 12 friends' windows open costs 45 ms of processor time in all if they read nothing again, 350 ms if they have Home open, and 1,055 ms if they have Social open (reads then take 1.2 s, slowest 2.6 s).

# Findings, by felt impact

"Confirmed" = run and measured. "Read" = seen in the code, not run. All paths are under `backend/app/`.

### 1. Any change to an account makes four whole-history reads run again. Confirmed.
- **What happens.** After a save, a weigh-in or even a small setting, the next opening reads the same sets again in four unconnected reads: records (31,876 rows), history baselines (27,181), new awards (32,053) and the collection (32,053). They are 2,266 of heavy's 3,047 ms (74%). The Exercises list adds a fifth (27,766 rows for a 14 KB answer).
- **Where.** `tracker.py:2609` `personal_records`, `tracker.py:3045` `exercise_history_baselines`, `profile_borders.py:880` `load_border_history`, `tracker.py:4194` `exercise_library_progress`. `read_cache.py:172` keeps one counter per account, so every kind of change clears every kind of read: changing the auto-save minutes clears personal records.
- **Evidence.** Tables 1, 2, 4 and 6. Simulated, one heavy opening after a change takes 8.3 s to finish and unchanged takes 0.4 s. SQLite is 21-30% of the time; the rest is Python going through the sets one by one. Checking the answer against its model a second time costs nothing measurable and turning records into JSON 2 ms (the 3-month snapshot: 37 ms, ~).
- **Who.** Everyone with a few hundred workouts, after nearly every use of the app: 500 workouts already cost 100-160 ms per read uncapped.

### 2. Other people's actions clear your saved reads. Confirmed (`invalidate.py`).
- **Everyone is cleared** when any one member changes their display name, puts on a border, or opens or cancels a train-together invite. The next opening of *every* account is a full recalculation (finding 1). Friend requests, blocks, sharing choices and joining a shared workout are in the same list (read, not run): `read_cache.py:91` `SOCIAL_TABLES`.
- **You are cleared** when a friend reacts to your workout or comments on it (reaction confirmed, comment read): `read_cache.py:106-113` `SHARED_REFERENCES` counts it as a change to your training, so your records, baselines and dashboard are worked out again.
- **Everyone's Social reads are cleared** by any write of any member, friend or not, including a settings change or dismissing a notice: `read_cache.py:166` `_activity`, used at `sharing.py:1182` and `:1802`. Own profile, timeline, friends, feed and notifications then cost a viewer 352 ms (heavy) or 222 ms (regular) of processor time instead of about 30.
- **Who.** Grows with the number of active members: the busier the app, the less the saved reads help. Live set ticks, presence and tips do *not* clear anything (checked).

### 3. Importing a workout file freezes the whole server for everyone. Confirmed (`importblock.py`).
- **What happens.** While one member's CSV import runs, nothing else is answered: not other members, not live sockets, not the health check.

| File | Import, uncapped | Import, simulated | Preview |
| --- | --- | --- | --- |
| 3 months of heavy (101 workouts, 1,413 sets) | 0.7 s | 2.8 s | 0.07 / 0.3 s |
| 1 year (297 new workouts) | not run | **7.6 s** | - / 1.9 s |
| 4 years (1,510 new workouts, 2.5 MB) | **7.5 s** | not run; about 30 s by the same ratio (worked out) | 0.9 s / - |

  The slowest health check and the slowest session check of another member were as long as the import itself, to within 60 ms (normally 4-6 ms).
- **Where.** `tracker.py:3624` `import_workout_csv`, `:3567` `preview_workout_csv` and `:1234` `import_body_measurement_csv` are `async def` but parse the file, write it and rebuild the records directly on the event loop. Almost every other database endpoint runs in a worker thread. The import also holds the write lock throughout (`:3637` `BEGIN IMMEDIATE`).
- **Who.** Everyone, whenever someone brings a history from another app, which is what new members do. One run per size.

### 4. Saving a cardio session rebuilds every strength record. Confirmed.
- **What happens.** The app's cardio form sends the session's exercise. That path rebuilds all records of all exercises. 532 ms uncapped, 2.8 s simulated, against 12 ms without an exercise.
- **Where.** `tracker.py:2332` `rebuild_personal_records(db, user.id)` without the list of affected exercises that workout saves pass (`:3353`). The same full rebuild runs when switching kg/lb (`:2171`, 578 ms), and on editing the calories or figures of cardio logged in a workout (`:2394`, `:2487`), renaming an exercise (`:1397`), and deleting or merging machine photos (`:1677`, `:1763`) (read, not timed).
- **Who.** Anyone who logs cardio, in proportion to their *lifting* history.

### 5. A weigh-in replays the whole history and holds the only write lock while it does. Confirmed.
- **What happens.** If anything was trained since the last weigh-in, all sets are replayed even though only later records can change. 519 ms uncapped, 2.5 s simulated; with a border worn or badge pinned, 3.3 s. Nobody else can save during that time.
- **Where.** `tracker.py:1190` `db.flush()` takes the lock before the work; `training_metrics.py:951` replays from `date.min` although `after` is known; `profile_badges.py:631` loads the whole history again for the worn border.
- **Evidence.** Another member's 6 ms save took 1.5-3.2 s when it landed during heavy's weigh-in. SQLite waits up to 8 s, so three or four such saves in a row would start to fail (worked out, not reproduced).
- **Who.** Daily weighers most, and everyone saving at the same moment.

### 6. The award-history cache never works for long histories. Confirmed.
- **What happens.** The cache that lets "new awards" and "collection" share one history refuses anything above 3 MB. Heavy's is 10.9 MB; 252 workouts are 1.7 MB, so it stops at roughly 470 workouts (worked out). Above that both reads load everything again (702 + 445 ms) and also spend 65-75 ms each measuring a history that is then thrown away.
- **Where.** `profile_history_cache.py:28` and `:64-65`.
- **Who.** Members with roughly 470 workouts or more; for shorter histories it works (second read 17-19 ms).

### 7. Deleting a workout first waits for "Checking awards…". Confirmed.
- **What happens.** The confirm button stays disabled until the server has read the history twice: 950 ms uncapped and **4.1 s simulated** for heavy, 0.3 s simulated for regular. The answer is never kept, so opening the dialog twice costs it twice.
- **Where.** `border_impact.py:161` and `:177` (two `load_border_history`), `:90` `records_without` (full objects). In the app: `frontend/src/HistoryWorkoutCard.tsx:361`, `useBorderImpact.ts`.

### 8. Several people at once: the queue is fair to Home, everything else waits long. Confirmed.
- Simulated, five openings with changes: Home 2.1 s, last 5% 2.4 s; the rest 16-26 s; the friends card on Home (`sharing/feed`) typically 14-16 s. Ten: Home 4.2-4.6 s, the rest 35-43 s. No request failed, at most 24 threads.
- The cause is processor time (7.7-14 s of it), not the database. One worker process runs Python on one core at a time, so a second core would not help much (uncapped, 10 apps used 12.8 s of processor time in 12.5 s).
- Two or three windows of the same account asking the same cold read each work it out: 0.7 s of processor time for one window, 1.3 s for two or three (~). `read_cache.py:729-732` has no "someone is already on it". A phone and a desktop open at the same time would both read again after a save (read, not run).

### 9. Older history is large and never kept. Confirmed.
- Scrolling back in History asks for six months at a time: 2.1-2.2 MB, ~340 ms of processor time. Answers over 2 MB are never stored (`read_cache.py:124`), so the same step costs the same every time without an ETag. The web does not ask for the smaller form that the phone app uses (#617): 1.5 MB instead of 2.2 (`frontend/src/api.ts:834`, `:586`).
- Memory follows: one whole-history answer (22 MB) lifted the server from 190 to 412 MB at peak, and it kept 329 MB afterwards. Two at once would need about 630 MB (worked out). No current web screen asks for it. The account archive (20 MB) and the CSV export, run afterwards, did not raise the peak.

### 10. The friends list grows with every friend. Confirmed.
- 14 KB a friend; 91 friends are 1.3 MB and 385 ms. `sharing.py:2178` `friends_data` sends each friend's whole latest workout and all training dates (`:2134`). It is read on every opening and cleared by finding 2.
- People search and suggestions scan all accounts and are not kept: 25 → 94 ms from 17 to 95 accounts (`sharing.py:744` lists sample workouts across all users, inside `workout_stats` `:603`). Small today.

### 11. A new release is down for about half a minute on the small server. Confirmed for the app, not for the migration step.
- First start rebuilds every account's records before answering: 32-33 s simulated for 17 accounts, growing with total history. An ordinary restart is 11-13 s, nearly all of it imports. `derived_data.py` counts any backend file change as a rule change.
- Imports: `googleapiclient` (YouTube) is loaded at every start whether or not it is set up: 20 MB and ~0.2 s. The service forbids compiled files (`deploy/gym-logger.service:23`), which costs about 0.3 s of processor time a start, 1.3 s simulated.

### 12. Smaller waste. Confirmed unless marked.
- One lift's records replay all 22,222 sets and then keep one lift: 490 ms for 48 KB (`tracker.py:2609`), on opening an exercise.
- Not kept at all, worked out every time: training-block summary (92 ms), muscle volume (47), one lift's chart data repeats its work for "machines" (`tracker.py:4363`, 136 ms, 303 KB).
- Own profile sends all cardio, all weigh-ins and the calendar for all time (385 KB for heavy), and the web asks for it again in full on every opening.
- First visit reads the dashboard twice (short, then full): 84 + 78 ms.
- A saved workout is 52-63 statements; three per exercise are look-ups one at a time. Cheap at present.
- The 4 MB store for finished answers is already full with these 17 accounts (4.26 MB). With more members the oldest are dropped; ETags still work, so the effect is small.
- Each connection has SQLite's default 2 MB page cache. A larger one made the biggest set read 5-35% faster in a rough test (~, noisy). Not a cause.
- Signing in costs ~270 ms of processor time on purpose (password protection). Leave it.

# What runs out first as members grow

| Resource | Now | Verdict |
| --- | --- | --- |
| Processor | 0.44 s for a regular member's opening after a change, 3.0 s for heavy, 0.05-0.14 s unchanged | **First.** A quarter core gives 15 s a minute: about 34 regular or 5 heavy openings after a change |
| Write lock | Held 0.2 s (workout) to 0.7 s (weigh-in) for heavy and seconds during an import, 4-5 times that simulated | Second, through findings 3, 4 and 5 |
| Memory | 140 MB at start, 190-315 in use; caches are bounded | Fine, except whole-history answers |
| Database file | 27 MB for 3,562 workouts | Fine |
| Idle work, sockets | Under 0.3 s a minute | Fine |

# Do the merged performance pull requests hold on this data?

| Claim | Here |
| --- | --- |
| #574-#578: repeat reads are cheap | **Holds.** 304s 2-6 ms, kept answers 4-12 ms |
| #675: Home ready, one person, 0.29 s | Heavy: 0.50 s first visit, 1.0 s after a change, 0.10 s unchanged (quarter core; their cap may differ) |
| #675: five at once, slowest 5% 1.5 s, no failures | No failures: **holds**, also at 10. Time: 2.4 s with changes, 0.9 s unchanged |
| #675, #587: saving a workout 0.15 s | 0.17 s uncapped and 0.70 s simulated for heavy; 0.05 / 0.21 s for regular |
| #586: weigh-in 8 ms when nothing was trained since | Holds for that case (8.7 ms uncapped, 11 simulated). The usual case, trained since the last weigh-in, is 519 ms uncapped |
| #627: awards share one history | **Does not hold** above roughly 470 workouts (finding 6) |
| #583: restart skips the rebuild | Holds: 2.7-3.0 s instead of 7.7-8.0 s of processor time |
| #584: screenshot reading outside the server | Holds: onnxruntime, rapidocr and numpy are not loaded |
| #590, #651: cheap sockets and idle | Hold (table 7 and the socket line) |
| #617: compact snapshots | The web does not use them |

They say they left open: working baselines out in SQL (#575), weigh-in CSV import still rebuilding everything (#586), settings read one by one for keyed values (#581), and every backend change rebuilding all records at the next start (#583). All four are still so in the code. #675's own table was measured before the last merge and not repeated.

# Already good, leave alone

- Apart from the sample-workout lookup in finding 10, no hot read scans a large table without an index; the cost is the amount of history, not missing indexes. Adding indexes would not help the top findings.
- Live ticks (8 ms), reactions, comments, split and settings saves (5-12 ms).
- Home's place in the queue (#668), no failed request at 10 openings.
- Feed and timeline stay flat with more friends and longer histories.
- Compressing a full heavy opening costs about 30 ms (measured with Python's gzip level 5, not with Caddy).

# Repeat it

- `/tmp/relay-review/b-server/bench.py --root <checkout> --cap none|prodcal --account sample-heavy --runs 5 --label before > before.jsonl` (about 3 minutes uncapped; `--port N` for a server that is already running; `--only regex`). `table.py a.jsonl b.jsonl` prints tables. **Compare `cpu_ms`.**
- Same folder: `burst.py` (openings together), `lockhold.py` (write lock), `ws.py` (sockets), `startup.py`, `memory.py`, `importblock.py` (does an import stop everyone), `invalidate.py` (who clears whom), `make_scaled.py` (50/500 workouts, more friends).
