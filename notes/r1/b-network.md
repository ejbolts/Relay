# Network: what travels, why, and how long people wait (category B, round 1)

Base `develop` 6b2d36a1 (pending 1.5.0), sample accounts only. Nothing in the repo was changed.

## How it was measured, and how far to trust it

- Script: `/tmp/relay-review/b-network/journeys.mjs` (`--port --account --link 4g|poor --only <groups>`; JSON line per journey, `--detail` for every request). Phone 390×844 at 3×. The link is `measure/web/edge.mjs`: HTTPS + HTTP/2, `4g` 9 Mbps/170 ms, `poor` 400 kbps/400 ms, gzip level 5 (Caddy's default level) and ready-made Brotli.
- **Bytes and request counts are solid** (cold open repeated 7 times per account: 2,158-2,170 KB heavy, 1,980-1,985 KB regular).
- **Times**: only "timing lane" figures ran alone on reserved cores (one run each, two for the cold 4G opening, heavy account only, because the lane was shared with other reviewers). Times marked `~` were taken on busy shared cores: treat them as indicative. On `poor` the link itself is the limit, so those are more dependable.
- Sample photos are synthetic and compress unusually well. **Real photos will be larger**, so every photo figure below is a low estimate.
- Safari/iOS was not run. Chromium only.
- **Harness fault found:** `measure/web/phone.mjs` and `open.mjs` ignore certificate errors. Chromium then keeps nothing in its HTTP cache, so files look downloaded twice. Same run on sample-heavy: 355 requests / 2,913 KB with ignored errors, 234 / 2,158 KB with the certificate trusted. Any earlier "bytes on opening" figure from those scripts is too high.

## Table 1. Journeys (requests / KB on the wire)

| Journey | Heavy | Regular | Notes |
| --- | --- | --- | --- |
| Cold open, everything | 234 / 2,158 | 235 / 1,982 | Heavy: API 365, JS+CSS+font 734, pictures 98, offline worker 962 |
| Cold open, asked for before Home is filled | 29 / 447 (timing lane) | ~90 / ~627 | |
| Reopen, nothing changed | 44 / 42 | 40 / 27 | 20-24 answers are 304. Heavy's very first reopening after signing in was 225-271 KB; reason not found |
| **Reopen on the next day, nothing changed** | **45 / 259** | **41 / 100** | see finding 1 |
| Reopen after a release (regular, one-attribute change) | not run | 136 / 675 | worker 94 / 574 |
| Sign-in screen / signing in | not run | 198 / 1,832, then 43 / 229 | worker 184 / 1,331 while signed out |
| Training, first | 3 / 21-23 | 2 / 2 | `/api/cardio` is 21.4 KB |
| Social, first | 21 / 113-122 | 16 / 81 | 13 small avatars, 2 feed photos ~30 KB each, friend profiles ahead of time |
| Body, first | 4 / 18-21 | 3 / 18 | all of it is friends' profiles still being fetched ahead |
| Any tab, second | 0-6 / 0-37 | 1-4 / 0-18 | friend profiles again |
| **Exercise, first** | **14 / 309** | **8 / 144** | 306 / 142 KB is friends' photos |
| Same exercise again | 0 | 0 | good |
| Own profile, first / second | 38 / 31 KB | not clean / 19 KB | never kept |
| Collection, each time | 5 KB | 5 KB | never answers 304 |
| Friend profile, first / the same friend again | 52 / 41 KB | 49 / 41 KB | |
| Settings | 0.4 KB / 0 | 0.4 KB / 0.1 | good |
| Workout photos, grid / full screen | 7-10 KB / 218-222 KB | 7-11 / 195-207 | |
| **Weigh-in** | **15 / 326** | **14-17 / 116-121** | |
| Reaction | 15 / 105 | 7-20 / 22-110 | |
| Start workout / add exercise | 5 / 13-19 KB | 3-6 / 14 KB | |
| Log one set | 2-3 / 1.5-2 down, 4.5 up | 2-3 / 1.4-4 | |
| **Finish workout** | **28 / 334** | **22 / 128** | |
| Idle 5 minutes, screen on | 6 / 14 | 6 / 14 | 5 of the 6 are `release.json` |
| In the background 1 or 10 minutes | 0 | 0 | socket closed after a minute, good |
| Back after 1 or 10 minutes | 14-15 / 3.5-6 | 14 / 3.5 | good |

## Table 2. Times

| What | 4G | Poor link |
| --- | --- | --- |
| Cold open: first paint / app / Home filled (heavy, timing lane) | 0.62 / 1.18 / **1.44 s** (repeat: visible at 1.50 against 1.51) | 1.74 / 6.88 / **7.31 s** |
| Cold open: last byte (heavy, timing lane) | 21 s | **70 s** |
| Reopen: Home filled, from the device's copy (heavy, timing lane) | 0.46 s | 0.38-0.47 s |
| Reopen: when the refresh ends, changed / unchanged (heavy, timing lane) | 5.1 / 3.7 s | 8.7 / 4.5 s |
| Sign-in form / with its logo | ~2.0 / ~2.2 s | ~7.3 / ~10.8 s |
| Exercise: last friend photo in | 1.0 s (heavy, timing lane) | **~8.5 s** |
| Workout photo, full screen, sharp | ~0.6 s | **~5.0 s** |
| Weigh-in: until traffic stops | 3.9 s (heavy, timing lane) | **~15.6 s** |
| Finish: until traffic stops | ~18 s (server was busy) | ~14 s |

What blocks Home on a cold open is a chain, each link one round trip: document → entry script 114 KB + `/api/auth/me` → app script 103 KB, asked for only after `auth/me` answers → the short dashboard. The full stylesheet and the font are correctly left until after Home.

## Table 3. Pictures (390 px wide, 3×; "covers" = picture pixels ÷ pixels needed)

| Place | Drawn (CSS px) | File used at 3× | At 2× | Covers at 3× | Verdict |
| --- | --- | --- | --- | --- | --- |
| Sign-in logo | 72 | `relay-logo.png` 288 px, **81.1 KB** PNG | same | 1.33 | Far too heavy for its size; confirmed |
| Header, friends rail, feed avatars | 27-52 | 192 px WebP, 2-3 KB | same | 1.2+ | Good |
| **Exercise > Friends, head to head** | 36 | **512 px, 26-30 KB each** | 192 px, 2 KB | 4.7 | Oversized at 3× |
| **Notifications** | 32 | **512 px, ~29 KB each** | 192 px | 5.3 | Oversized at 3× |
| Friend code (QR) | 40 | 512 px, 28 KB | 192 px | 4.3 | Oversized at 3× |
| Profile header | 72 | 512 px, 27-29 KB | 192 px | 2.4 | Reasonable |
| Collection preview / tiles | 84 / 43 | 512 px, one file reused | 512 / 192 | 2.0 / 4 | Fine (one download) |
| Exercise icons | 30 | 256 px WebP, 4-8 KB | same | 2.8 | Fine |
| Feed photo, 3:4 portrait | 332 × 352 | medium 810×1080, ~30 KB | same | **0.81** | Slightly soft at 3×, sharp at 2× |
| Workout photo grid | 72 × 96 | thumbnail 270×360, 3-4 KB | same | 1.25 | Good |
| Workout photo, full screen | 358 wide | full 1350×1800, 195-222 KB | full | 1.26 | Right at 3×; at 2× the medium copy would cover it until zoomed |
| Machine photo thumbnails | 52-60 | 360×270, 5-7 KB | same | 1.5+ | Good; no `width`/`height`, box is sized by CSS |
| Machine photo, full screen | 358 wide | 1600×1200, 137 KB | same | 1.49 | Fine |
| What's new, 3 screenshots | 147-308 wide | 780×1688 PNG, **240 + 210 + 227 KB** | same | 0.84-1.77 | Heavy PNGs; no size set |
| Import logos | 40 | Hevy 546 px 21.9 KB, Strong 435 px 19.8 KB, Relay `icon-192.png` 37.7 KB, Strength Level **67 px** 1.4 KB | same | 4.6 / 3.6 / 1.6 / **0.56** | Three oversized, Strength Level blurry |

Cache headers: own photos are kept a year and never re-asked. Friends' photos are `private, no-cache`, so each is re-checked once per opening (0 KB, one round trip). Missing photos (sample-edge) show an empty grey box of the right size, with no icon or words, and still open; missing profile photos show the initial.

Copies made on the server: a medium copy that does not exist yet took ~411 ms median, ~500 ms at most (665 ms for a noisy test photo); a small avatar ~34 ms; both 0.05 ms afterwards. Two at a time (`backend/app/photo_variants.py:39`). It happens once per old or restored photo, so few people will meet it.

## Table 4. Largest answers for sample-heavy

| Answer | Raw KB | Wire KB | Remark |
| --- | --- | --- | --- |
| Personal records (blocks + fresh start) | 770 | 98-103 | 59 KB without the block and fresh-start lists |
| Workouts snapshot | 1,065 | 93-97 | compact form: 765 / 76. Mobile asks for it, the web does not |
| Dashboard, full | 367-375 | 28-29 | 58% is per-workout detail behind earlier weeks' muscle sets |
| Cardio | 265 | 21.4 | 40% of the raw size is empty fields |
| Body measurements | 118 | 20.7 | ids and created-at times are 45% |
| Friends | 189 | 18.2 | **90% never used**, finding 7 |
| Exercise history baselines | 216 | 17.3 | `reps_by_weight` and `best_relative_strength` (26%) are read by neither app: 13.1 KB without |
| Own shared profile + its workouts | 395 + 143 | 16.2 + 13.9 | 1,653 days of calendar for one visible month |

---

# Findings, by how much people feel them

## 1. Almost everything saved on the phone is thrown away and downloaded again, though it is identical
**Confirmed.** The web app keeps its opening data and asks "has this changed?". The server's answer depends on a counter, not on the content (`backend/app/read_cache.py:592-617`). The counter moves for things that do not change the data:

| What happened | Answers marked new (of 7) | Answers whose content changed |
| --- | --- | --- |
| The server's date moved to the next day | 7 | 0 |
| **Another person on the server changed their display name** | 7 | 0 |
| A friend reacted to one of my workouts | 7 | 0 |
| I saved Home's layout with no visible change (first time) | 7 | 0 |
| I weighed in | 7 | 3 (snapshot, dashboard, measurements) |

Also in the key, read in code but not run: every server restart or deploy (`PROCESS`) and every new app release (client version). Test: `/tmp/relay-review/b-network/etags.py`, `etags2.py`.
- **Cost:** someone who opens Relay once a day gets the full download every time: 259 KB instead of 42 (heavy), 100 instead of 28 (regular).
- **After a save**, the app re-reads every opening list whatever was saved (`frontend/src/App.tsx:1294-1390`, caller 1494): weigh-in 326 KB heavy / ~118 KB regular, finish 334 / 128 KB. On `poor`, a weigh-in keeps the link busy ~15.6 s. 123 KB of the heavy weigh-in was byte-identical to what the phone had (records, exercises, baselines, blocks).
- Not felt directly: Home shows the device's copy at once. Felt as slow pictures and screens opened right after a save, mobile data, battery and server work.
- **Who:** everyone; grows with training history.

## 2. Reopening sometimes tells an experienced lifter "Log your first session"
**Confirmed symptom, cause not established.** In 4 of 16 reopenings of sample-heavy (1,650 workouts) Home showed "Ready when you are / Start a workout / Log your first session to get a suggested next workout", "No working sets logged yet this week" and an uncoloured week, for 0.8-1.7 s. Then the real cards replaced it and pushed the page down 64 px (layout shift 0.26-0.33). These runs were on busy cores over a throttled connection; the same shift (0.33) also appeared in one clean timing-lane run, where no screenshot was taken.
- Screenshots: `/tmp/relay-review/b-network/look/claim-3.jpg`, `claim2-3.jpg`. Script: `claim.mjs`.
- Text: `frontend/src/TodayScreen.tsx:517` and `:591`, drawn while the dashboard is missing but Home is no longer "loading". Suspect area (a guess): `frontend/src/App.tsx:1616-1633` ends loading without checking that a dashboard is there, and 1300 sets it at lower priority. In the one failing run I traced, the saved dashboard was on the device and was read and decrypted before Home was drawn.
- **Who:** seen on the account with the long history only. It did not appear in about 10 reopenings of sample-regular. Slower phones are probably hit more often (a guess).

## 3. Opening an exercise downloads friends' full profile photos to draw them at 36 px
**Confirmed.** 11 photos, 306 KB of the 309 KB (heavy); 5 photos, 142 KB (regular). ~8.5 s on `poor`. At 2× the same screen uses 2 KB copies.
- Why: `frontend/src/ProfileAvatar.tsx:20-34` assumes 4.5rem for any avatar not on its short list. 72 px × 3 = 216, just over the 192 px copy, so 3× phones take the 512 px file. Drawn sizes: 36 px `liftComparison.css:36,289`, 20 px `:560`, 32 px `FollowNotifications.css:38`. Same for notifications and the friend code.
- The screen also jumps as it fills: layout shift 0.139 on this opening in every heavy run (cause not traced).
- **Who:** 3× phones (most iPhones, many Android phones) with friends who train the same lift.

## 4. First install spends another ~1 MB, one small file at a time
**Confirmed.** After Home is ready the offline worker fetches 69 more files / 962 KB, strictly one after another: 21 s on 4G, 70 s on `poor`. If the app is closed first, offline use should not be ready yet (follows from how offline workers install; not tested).
- **408 KB of it is three launcher icons** (`icon-512.png` 247, `icon-maskable-512.png` 124, `icon-192.png` 38). The two 512 px files, 370 KB, are shown nowhere inside the app. They come last. Added automatically by the build plugin (`frontend/vite.config.ts:122-137`, manifest 146-166). All PNGs together are ~540 KB, a third of the 1.70 MB offline set.
- On the sign-in screen the worker starts while the visitor is still waiting: 1.33 MB in 184 files over ~44 s on 4G and ~100 s on `poor`, some still running after signing in.
- `docs/TECHNICAL-REFERENCE.md:788` says "about 1.8 MB": right for the wire (1.70 MB); 3.92 MB on disk.

## 5. Any release makes every phone download 530 KB of code again
**Confirmed.** Changing one attribute in `EmptyState.tsx`, or only the version number, renames 91 of 112 script files (529,603 bytes); styles, font and icons keep their names. A returning phone fetched 94 files / 574 KB one at a time over ~20 s. Rebuilding unchanged code gives identical names.
- Why: files name each other by content hash, so one change ripples through the shared files (cause inferred from the build output).
- **Who:** everyone, at every release, including silent patches. `release.json`, the icons and the font are not re-downloaded by the worker.

## 6. The "What's new" pop-up loads 677 KB of PNG screenshots, and text jumps as they arrive
**Confirmed.** Three 780×1688 PNGs from GitHub, drawn at 147-308 px. No size is reserved (`frontend/src/ReleaseAnnouncement.tsx:114-121`), and the content grew from 6,080 to 6,977 px as they loaded. By arithmetic, about 14 s on `poor`. It arrives together with finding 5, at each person's first opening after a release. Two of the three are marked to load only when scrolled near, but all three loaded at once.

## 7. The friends list sends every friend's whole last workout; both apps use only its id
**Confirmed.** `/api/sharing/friends`: 189 KB raw / 18.2 KB on the wire. The only uses of `latest.workout` in `frontend/src` and `mobile/src` are its `id` (`profilePrefetch.ts:19`, `friendConnections.ts:174`, mobile `socialQueries.ts:515,572`). With only the id it is 7 KB / 1.7 KB. It is read on opening, after each reaction, when a friend trains, and every 5 minutes on Social. A reaction re-reads it and the feed: 31.7 KB for one emoji.

## 8. Profiles are downloaded again on every visit, and friends' profiles without being asked for
**Confirmed.** Own profile: 31 KB (heavy) each time, because it is left out of the cache (`frontend/src/SharedProfiles.tsx:1319`) and its answers are `no-store`. A friend's profile already fetched ahead is fetched again on opening, and its workouts wait for that answer (`SharedProfiles.tsx:1443-1468`). Social warms five friends (~18 KB each), and this carries on after moving to Body: all of Body's 18 KB is friends' profiles (`profilePrefetch.ts:8`, `sharedProfileCache.ts:157`).
- Felt: little on 4G, since the copy shows first. On `poor` it competes with what the person opened.

## 9. The web still asks for the long form of the workout list
**Confirmed.** `compact=1` cuts the snapshot from 97 to 76 KB on the wire and 1,065 to 765 KB to unpack. The helper is in `frontend/src/compactSnapshot.ts`, but only `mobile/` imports it; the web calls the long form at `frontend/src/api.ts:586` and `:834`. Sent again after every save.

## 10. Offline, every friend's picture disappears, and one error is unreadable
**Confirmed.** Social was loaded, then reopened offline: names and workouts stayed, but all friends' avatars became initials, although downloaded seconds earlier (`no-cache` at `backend/app/sharing.py:1521,1571,1613`, and no picture rules in the offline worker). Own photos and exercise icons stayed.
- Opening a friend's profile offline shows its error as dark grey on near-black in the light theme (`frontend/src/styles.css:4809`). Screenshots: `look/offline-social.png`, `look/offline-friend.png`.

## 11. Small but constant
- **Release check every minute** while the screen is on, in full each time: 2.8 KB, about 170 KB an hour in a workout (`frontend/src/releaseAnnouncements.ts:57,89`). Sent `no-store`, so it cannot answer 304. Confirmed.
- **Each logged set is sent, then read straight back.** The server tells every window of the account, including the one that sent it (`backend/app/active_workouts.py:408`, `presence.py:280-287`), and the web answers with a read (`frontend/src/presence.ts:251`, `activeWorkoutSync.ts:180`). ~0.7 KB and one round trip per set. Confirmed.
- **Read twice on each opening:** training blocks (`TrainingBlocksProvider.tsx:51`), body-weight goals (`HomeInsightCards.tsx:89` and `bodyScreenData.ts`), and the dashboard, short then full (16 + 29 KB; first opening only, and it makes Home faster). Confirmed.

## 12. Sign-in logo
**Confirmed.** 81 KB PNG for a 72 px square, about a sixth of what the sign-in screen needs. Never kept without re-asking (`no-cache`), and fetched a second time by the offline worker. On `poor` the form is usable at ~7.3 s and the logo appears at ~10.8 s. `frontend/src/AuthBrand.tsx:41`.

# Compression and caching through Caddy (from `deploy/Caddyfile` and Caddy 2.11.9 source; no live server touched)

- `encode zstd gzip`: Chrome gets zstd, Safari gzip, for JSON, text and scripts over 512 bytes. The app's own Brotli copies pass through untouched. Photos are correctly not compressed.
- 304 answers work: weak labels are left alone; strong ones get a suffix that Caddy removes again when the phone sends it back.
- No cache header is added, so the app's own headers decide: named files one year, everything else re-checked.
- Which Caddy version production runs is unknown.

# Fonts, styles, HTML

- `index.html`: 250 KB raw, 41.1 KB Brotli, 55.1 KB gzip. 1,913 of its 1,925 Home rules (230 KB raw) are sent again in the full stylesheet (687 KB raw, 90.8 KB Brotli, 123 KB gzip). A deliberate trade for a fast first paint.
- Font: one 48 KB file, `font-display: swap`, arrives after Home is filled. With the font blocked, Home's layout matched by eye. No wasted preloads seen.

# Already good

- First paint 0.62 s and Home filled 1.44 s on a cold 4G opening; 0.46 s from the device's copy when reopening, even on the poor link.
- Reopening an exercise, Settings or a tab costs almost nothing. The background is silent, and coming back costs ~4 KB.
- Named files are kept for a year; own photos are never re-asked.
- Feed, grid and rail pictures use the right small copies, load late, and reserve their space.
- Set logging sends little and does not wait for the network.

# Not done

- Regular account in the timing lane, and repeat runs there; finish, tabs and photos in the timing lane; heavy sign-in and heavy after-release openings.
- iOS Safari, real photos, a real Caddy, and the real phone apps. The mobile code was read only for finding 7 and 9.
- Regular "own profile, first" was disturbed by another test and is left out.
