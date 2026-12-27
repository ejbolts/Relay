# Relay technical reference

Setup, maintenance and detailed behavior for contributors and administrators. For a plain-language app overview, see the [README](../README.md). Commands below run from the repository root unless stated otherwise.

## Detailed app behavior

Per-exercise partial-set choices are saved in `exercise_partial_set_weeks` (migration `0047_weekly_partial_sets`). `PATCH /api/exercises/{id}/partial-sets` accepts `partial_sets_enabled` and optional `week_start`; dates normalize to the account's week start, default to this week and cannot be in future weeks. Each change carries forward until a later explicit change; the original `exercises.partial_sets_enabled` is retained as the legacy baseline. Responses expose that baseline as `partial_sets_default`, the dated changes as `partial_set_weeks`, and the effective current choice as `partial_sets_enabled`. Weekly totals, contribution details, recommendations and muscle-volume date ranges resolve the choice on each workout date. Backups include the account-owned history. `default_muscle_set_credits` retains the full mapping for help and filter choices; exercise filters use current effective credits, and pagination starts at ten rows. Direct credits and original logged sets are preserved.

A private, multi-user mobile PWA for batching individual gym-set videos, stitching them locally, and uploading one unlisted workout video to YouTube by default. Each person signs in with their own account and a cookie session, and new accounts share their workouts and cardio publicly with sharing members by default; existing accounts retain their visibility choices. The first account created becomes the admin and claims any existing data. The admin console (Settings → Help & about → Admin console) lets the admin disable accounts, see each account's activity and storage, check disk space and the video queue, and switch video uploads (off, admins only, or everyone) and new sign-ups on or off without a restart. Video uploads are admin-only by default.

The app also includes a structured, dark, mobile-first workout tracker: an exercise library, set/reps/weight logging, RPE and rest tracking, per-set notes, a live rest timer, workout history, a colour-coded training heatmap, weekly muscle-set tracking, and per-exercise progression charts. Reusable machine photos can be captured from a phone, captioned, pinned to an exercise in a particular workout, and expanded from History. Workout records and photo metadata live in the local SQLite database independently of the optional video workflow; processed photo files live under `data/machine-photos/`. Machine and workout photos are stored full size (up to 1,800 px), as a 360 px thumbnail and, when larger, as a 1,080 px copy (`?variant=medium`) for feed cards and inline views. Photos stored before the 1,080 px copy existed get it on their first request.

An exercise's **Machine** option is one sheet for its saved machines, in both apps: from the row
under the exercise while logging, from its ⋮ menu, and from its progress. It holds the photos,
each machine's settings, merging and the **Normalise weights** switch. The rules and wording are in
`frontend/src/exerciseMachines.ts`: who sees the option (machine, cable and Smith exercises, and any
with a saved machine), how each machine compares, and what the switch saves. Switching on makes the
most used machine the reference and fills in the suggested match for any machine without one, and
keeps saved matches; **Adjust matches** opens the full Machine weights editor.

**Machine > Merge duplicates** opens a multi-select grid. Merge at least two saved machines from
one exercise, choose the cover and future settings to keep, then confirm the name. Migration
`0045_merged_machine_photos` retains all original image rows and files under one canonical machine.
Merging transfers and deduplicates workout links without altering recorded workout settings;
older draft photo IDs resolve to that canonical machine when saved. Repeated merges flatten
existing groups, and account backups retain the group and every image. Shared group images
follow the owner's existing machine-photo visibility and access checks.

Weekly muscle-set tracking excludes warmups and cardio, reports raw and RPE-aware effective sets for each active muscle group, and shows unrated or lower-effort sets separately. Today's bars compare raw working-set credits with one account-owned weekly goal per muscle, configurable in Settings > Training > Units & weekly goals and defaulting to 10. Primary and secondary muscle credits keep their existing weighting; the goal does not change set counting or workout recommendations.

The [exercise muscle-credit audit](EXERCISE-MUSCLE-CREDITS.md) documents the built-in
direct (1.0) and assisting (0.5) defaults, source references and variant assumptions.
Startup refreshes changed built-in mappings and their account's workout-cache revision;
custom exercises retain their saved contributions.

Strength exercises earn a **Relative strength PR** (`relative_strength`) for a higher estimated 1RM (Epley, 1-30 reps) divided by the bodyweight on that day, from the set's recorded bodyweight or the latest dated check-in. A set with no known bodyweight is compared on its estimated 1RM alone and must beat the best estimated 1RM of every earlier set, earning an **Estimated 1RM PR** (`estimated_1rm`). Exercises with Bodyweight equipment count the bodyweight plus the logged (added) weight as the load, so without a bodyweight only the added weight is compared; a weight left empty there reads as 0. An exercise with the word "assisted" in its name logs help, not load: its sets lift the bodyweight less the help, so less help or more reps can be a record and more help cannot. A set there with no known bodyweight, no logged help or as much help as bodyweight earns none, and on free weights (barbell, dumbbell, EZ bar, kettlebell, Smith machine, trap bar, weight plate) the logged weight stays the load, as on a band-assisted bench press. `body_load` in `backend/app/relative_strength.py` and `loadKind` in `frontend/src/relativeStrength.ts` hold that rule, both checked against `frontend/src/recordRuleCases.json`. The same weight counts the same however it was entered, so the same set logged twice is a tie: an import rounds pounds to grams (185 lb to 83.915 kg) and typing them does not (83.91459 kg). Half pounds are read as typed, a weight that rounds to a quarter kilogram as that (167 lb as 75.75 kg) and anything else to the gram (`typed_weight` on the server, `typedWeight` in the web app). The body weight is read in the same way, and stored weights stay as they are. First attempts establish a baseline. Ties, total session volume, warm-ups, drop sets, incomplete/zero-rep sets and failed sets below their target do not trigger records. Older stored _Weight PR_ (`weight`) and _Volume PR for this weight_ (`reps_at_weight`) records are no longer created; every account's records are rebuilt when a new backend release or migration first starts (`backend/app/derived_data.py`), and a restart of the same release keeps them. 1.5.0 changed that rule: before, help counted as load, an empty weight was skipped and rounded pounds were told apart. So nobody loses a border or badge to the correction or sees its date move, the first start with the present rule stores the awards each account had, with their days, and its old records in every exercise that now comes out differently (account setting `former_records:strength`, with a list for each rule, as Old Rival goes by the time between two records). Awards count those beside the present records (`backend/app/former_records.py`) while the lift is still in its workout; nothing else shows them, and deleting the workout or taking the lift out of it takes them away. Restoring an archive adds the records it holds that the present rule leaves out, so awards also survive a move to another server. The server setting `record_rule_2_since` says that this was done. To go back to an earlier release, restore the database backup from before the update; after an `alembic downgrade` by hand instead, delete the server settings `record_rule_2_since` and `derived_data_fingerprint` before updating again, or awards earned in between can be lost. The exercise page follows the same rule: an assisted lift's best set is the one with the least help, its estimated 1RM and load for bodyweight are of the body less the help (none without a known bodyweight), and its weight chart marks a new low as the record (`lifted_weight` in `backend/app/tracker.py`, `lowerIsBetter` in `frontend/src/progressChart.ts`). A rep range names no weight to try there, since more help is easier (`progressionTarget`). The live logger badges a record set **All time PR**, **Fresh start PR** or **Block PR** by its broadest scope, and the badge opens the set's estimated 1RM, bodyweight and the previous best it beat. A short popup names the record when a set is completed. `GET /api/exercise-history-baselines` returns `strength_best` and `estimate_best` (each the score and the set holding it) for these checks, and keeps `best_weight_kg`, `reps_by_weight` and `best_relative_strength` for older apps.

Training blocks are account-owned JSON in `user_settings.training_blocks`, included in account backups. `/api/training-blocks` supports GET/POST and PUT/DELETE by block ID; blocks are only created by the user. Blocks accept an optional inclusive `planned_end_date` after the start, which never ends the block; the Home card's days left, the finished-block summary and the weekly review's deload line read it. Responses add derived `workout_count` per block, `earlier_workout_count` and `history_start`; these are counted on read and never stored. Starts are unique, cannot be future dates and use the workout's saved calendar date; the next start is the previous block's exclusive end. Progress library/detail requests accept optional `block_id` and reuse the existing charts and machine views. `personal-records?include_blocks=true` adds derived block events using the same eligibility rules as lifetime records, returning `scope`, `block_id` and `block_name`; all-time events win duplicate set/type achievements. Block events are derived from current history so edits, imports and boundary changes do not leave stale records. Condensed exercise history includes `block_bests` for live PR checks while retaining unrestricted previous-set suggestions. Block mutations bump the shared training revision for cross-device refresh. Browsing a block changes only progress views, never the date-based scope used by the workout logger. `GET /api/training-blocks/{id}/summary` returns a block's workout, working-set, volume and PR totals (strength movements only; PRs counted as when browsing the block) next to the last regular block before it, derived on read from the days each block owns up to today. Blocks accept an optional `deload` flag: a deload's summary has no comparison and later blocks compare with the last non-deload block. Older apps omit `deload` when saving a block, so an update that leaves it out keeps the saved value. Once the day after a block's planned end arrives, Home's Training block card shows **Finished** and opens this summary with **Start next block** (name and 8/12-week or open end, starting today) and **Deload week first** (a 7-day deload block starting today). `trainingBlockSuggestion.ts` decides when a block is worth offering, from data the app already holds and with nothing stored. In order: a return after 10 or more days without training, when the return is within the last 14 days; a weight goal whose kind (loss, gain, maintain) differs from the goal before it, created within the last 14 days; no all-time record in the last 21 days after three or more in the 21 days before, with at least four training days in the last 21; and no block at all once four different weeks, counted from the account's week start, hold a workout. A block started in the last 21 days suppresses every reason, and sample workouts never count. The weekly review's **Training block** row (`WeeklyReviewBlock.tsx`) shows the running block's week and, when there is a reason, the reason and **Start a block**, beside this week and last week only. The review says **Deload week.** when at least four of the week's seven days fall between a deload block's start and its planned end (`deloadWeek` in `trainingBlocks.ts`), adding **Lighter on purpose.** when both sets and volume are below the week before (`reviewDeloadText`); a deload running on past that, or without a planned end, says nothing. Its changes against the week before are green for more and grey for less, never red (`reviewDelta` in `weeklyReviewDisplay.ts`), and body weight is green only when it moved towards the goal in force at the week's end, or towards the one the week began with if it was reached that week (`movedTowardsGoal`). Home's empty Training block card waits for the same four trained weeks (`WEEKS_BEFORE_FIRST_BLOCK`).

Sessions of one day are listed in the order they were done: by start time where two have one; a session without a start time keeps the place it was saved in (`created_at`, then ID). `backend/app/workout_order.py` and `frontend/src/workoutOrder.ts` hold the rule, and both suites run it against `workoutOrderCases.json`. A workout logged live but dated another day saves its duration without clock times (`liveWorkoutTimes`), because the clock only says when it was typed in. Queries page in saved order and `in_order` fills each page's places. A read of only some of a day's sessions, such as those with one lift, uses `some_oldest_first`, because the place of a session without a start time depends on the whole day. Records, borders and badges don't use it: they are earned in the order sessions were saved.

Completed workout set history can be imported and exported from **Settings > Data & connections > Import & export** using CSV. Uncompleted planned or suggested rows are excluded, so importing an export cannot turn them into performed sets. Exports write `Date Lifted`, `Exercise`, `Weight (kg)`, `Weight (lb)`, `Reps`, `Bodyweight (kg)`, `Bodyweight (lb)`, `Percentile (%)`, `Warmup`, `Workout ID` and `Workout name`. Imports need a header row and one row per completed set; only `Date Lifted`, `Exercise` and `Reps` are required columns. The others are optional, and a file with neither weight column imports sets without weights and shows a warning. Column names match regardless of case and spacing, and order does not matter. Unrecognized columns are ignored and listed in the review; a known column that appears twice is rejected. `Workout ID` and `Workout name` keep separate sessions on the same date apart. IDs group rows within the file; importing always creates account-owned records with new IDs and never uses a supplied ID to overwrite a workout. Files without Workout ID remain valid, but all rows on one date become one session because they contain no session identity.

Workout exports also include `Exercise kind`, `Duration (seconds)`, `Distance (km)`, `Calories (kcal)`, `Average heart rate (bpm)`, `Speed (km/h)` and `Incline (%)`. Missing measurements stay blank; recorded zeroes remain zeroes. Cardio session totals and averages are separate from individual sets: `Cardio session calories (kcal)`, `Cardio session average heart rate (bpm)`, `Cardio session distance (km)`, `Average speed (km/h)`, `Cardio session incline (%)`, `Average power (W)`, `Average METs` and `Elevation gain (m)`. A stair climber's step rate follows the older columns as `Step rate (spm)` for each set and `Average step rate (spm)` for the session. Session values repeat on each set of that cardio movement and must agree; do not sum these repeated totals. These fields survive reimport, including values recorded only on the cardio session. Session-level measurements require a cardio exercise with at least 60 seconds of completed duration. The same account and inclusive date filters apply to workouts and cardio. Linked cardio is exported through its completed workout sets once; older standalone cardio uses one row with a `cardio:` Workout ID and imports as a cardio-only workout, with the usual duplicate checks, account ownership, limits and import undo. No real workout is created by exporting.

Imports accept UTF-8 comma-separated or semicolon-separated CSV and tab-separated text copied from a spreadsheet, up to 20 MB. Dates must start with `YYYY-MM-DD`; a following time of day, such as `2026-10-17 07:30:00`, is ignored. Numbers accept a decimal point or a decimal comma with one or two decimal places (`82,5`); values with units, such as `80kg`, are rejected. `Warmup` accepts 1/0, true/false, yes/no or y/n. When only `Weight (lb)` or `Bodyweight (lb)` is filled, it is converted to kilograms and one summary warning gives the row count. Choose Strength Level, Hevy or Strong to import the original app export without renaming columns. Negative weights on Strength Level, Hevy and Strong exports are imported as positive assistance weights under separate Assisted exercises (for example, `Pull Ups` at `-44` kg imports as `Assisted Pull-up` at `44` kg, keeping unassisted sets on `Pull-up` and avoiding duplicate `Assisted` prefixes), with a summary warning in the review; Relay CSVs continue to reject negative weights. Strong workout units are explicit; measurement files read their own units. Choose Relay for native workout or bodyweight CSVs, including Gym Logger exports, and template spreadsheets. The in-app CSV guide explains this layout and downloads a template in the person's weight unit.

Relay and Gym Logger bodyweight exports are detected automatically in the same import picker. They require `Date` and `Weight (kg)`, with optional `Body Fat (%)` and `Notes`. The shared review shows check-in totals and skips existing dates, including dates created after preview. Missing entries retain body-fat values and notes. Select **Relay > Export data** to choose completed workout history, bodyweight check-ins or both plus one date range. Both prepares two labelled CSV files before starting either download. The range ends at the latest entry among the selected data types. CSV exports are history transfers, not full account backups.

Choosing a file opens a read-only review of sessions, sets, new exercises, duplicates and warnings. **Cancel** saves nothing. **Save import** revalidates the file and current limits, skips identical existing sessions in your account, and atomically adds the remaining sessions and any missing exercises. Repeated identical sets within a session are retained. Duplicate matching uses the date and completed set content, including supplied cardio metrics, so renaming a workout does not cause a duplicate. To preserve separate same-date sessions with identical sets, include them together with different Workout IDs in one file; importing identical sessions through separate files may skip them as duplicates.

A newer export of the same app adds only what is new, whatever changed in Relay since. Each import keeps what its file became in the account setting `import_memory:<batch id>` (`import_memory.py`): the exercise of every name, and a fingerprint of each session (day, names and sets as the file has them) with its workout. A renamed, merged or hand-matched exercise is therefore found again, and so is a workout that was corrected or moved to another day. A session whose workout was deleted stays out unless `restore_deleted=true`; the review counts these in `workouts_deleted` and offers to add them again. The import that does so also keeps which deleted workout each new one stands for (`replaced`), so the session counts once and a second identical one is still new. Sessions with the same fingerprint are told apart by their names. Undoing an import removes its setting and forgets its workouts, so the file can be imported again; a session it had brought back is deleted again. Exercise names are remembered for each source app; fingerprints count whichever app the file is said to be from.

A session with only its day and sets in common with an imported workout, under an exercise name the account doesn't know, may be that workout (matched by hand or merged before 1.5.0, or renamed in the other app) or a different one with the same numbers. It is never skipped on that ground: it comes back as `similar`, counted in `workouts_similar` and named in a warning, and is added unless `leave_out_similar=true` or the exercise is matched. Batches from before 1.5.0 only know the exercises they created and the workouts they added, so a workout corrected or deleted since can't be told from a new one; a warning counts the sessions to add from before, or up to a day after, the last import of that app. The review lists what is new first, newest first. Test with `backend/tests/test_import_newer_export.py` and `backend/tests/test_import_histories.py`.

Exercise aliases are compared by canonical name and pound-only legacy weights are converted to kilograms. Existing workouts and body-weight check-ins are kept; only missing body-weight dates are added from imported sets. CSV covers these set fields, cardio measurements and session names, rather than notes, photos, videos or a complete account backup.

Reviews, imports and import undos run in a worker thread, one at a time for the whole server and outside the request turns (`ImportLane` in `backend/app/database.py`), so everybody can keep using the app meanwhile and at most one uploaded file is in memory. An import holds the database's write lock until it is finished: other saves, signing in included, wait up to 8 seconds without using a thread, then answer `503` as described under [Project structure](#project-structure). Saves that waited go before the next import. Undoing an import takes a moment, however long the history: its workouts go in two statements, and what belongs to them goes with them through the foreign keys (`ON DELETE CASCADE`). A new table that belongs to a workout needs such a key. The undo keeps an exercise the import created if a split, a workout type's exercises, machine settings, matched weights or the live workout still use it (`saved_exercise_setup` in `backend/app/tracker.py`); a new setting that stores exercise ids belongs in `EXERCISE_SETUP_PREFIXES`. Splits skip an exercise that no longer exists, because undoing an import used to remove those too. Restoring an account archive takes the same turn, so it never runs at the same time as an import. A `POST` or `PUT` that saves nothing belongs in `READ_ONLY_POSTS`, or it waits too. Handlers that write to the database must be plain `def` functions, never `async def`, because a save waiting for the lock on the event loop stops every request. Test with `backend/tests/test_imports_do_not_block.py` and `backend/tests/test_import_mapping_undo.py`.

Choose kilograms or pounds in **Settings > Training > Units & weekly goals** for weight entry and display across Home, the workout logger, History, Body, Progress and shared profiles. Changing this preference preserves saved weights and active entries. Weights are stored in kilograms; kilograms show up to two decimals and pounds one (`weightDecimals` in `frontend/src/weightUnits.ts`), so 60 kg reads 132.3 lb, and a value left as shown is saved unchanged. Workout CSVs keep both kg and lb columns; bodyweight CSVs continue to use the explicit `Weight (kg)` column regardless of the display preference.

On a fresh workout database, the app seeds five sample sessions across one week so the dashboard, heatmap, history, and progression graphs can be evaluated immediately. Set `GYM_SEED_SAMPLE_DATA=false` before first startup to disable this. Seeded workouts are labelled **Sample**; **Remove samples** in History deletes all of them without affecting real workouts or video sessions, and they will not reappear after a restart.

Long training logs load in windows. At startup the app requests `/api/dashboard?calendar_start=` and `/api/workouts/snapshot?start=` from the first day of the month two months back. After an interactive sign-in, the app mounts beneath the sign-in screen while it plays its exit animation (`AUTH_EXIT_MS`), so these requests overlap the animation. The dashboard's `history` summary (total, first and last workout dates, sample flag) tells the client whether older data exists. Scrolling a calendar past its oldest month, or choosing Show more after revealing the loaded History workouts, fetches the previous six months from `/api/workouts/snapshot?start=&end=` and `/api/calendar?start=&end=`. Streaks and the next-workout rotation still read the whole log on the server. The workout logger's PR badges and previous-set suggestions add `/api/exercise-history-baselines?before=`, a per-exercise summary of everything older than the startup window. Its `latest` session holds every completed set of the exercise in that workout, in order, also when two of the workout's exercises were merged; `latest_working` and `working_sets_before` let the client suggest the same sets as from the loaded workouts. Requests without these parameters still return the full history for clients that have not refreshed.

The exercise list's estimates and trends (`GET /api/progress`) don't read a long history set by set. One statement counts each lift's sessions in the database and returns only the sets of the eight weeks its sparkline covers; `has_estimate_rows` says in SQL which sets have an estimate, so it must change together with `is_pr_eligible`. Assisted lifts are read whole, because their estimates depend on the bodyweight that day. `backend/tests/test_exercise_list_answers.py` compares the answer with one worked out from every set.

Training stays current across signed-in devices with a lightweight account revision check every five seconds while visible, plus checks on focus, returning to the app and reconnecting. Unchanged revisions reuse the current screen; changed revisions refresh the loaded history window, dashboard, body measurements and records, along with open progress, cardio, body-goal and own-profile views. Failed reads, and slow reads answered from the device's saved offline copy, are retried without acknowledging the revision. The retry asks only for the reads still owed at that revision, day and history window, since the server's other answers are still current (`trainingRefreshRetry.ts`). The first retry comes with the next check; after further refreshes in a row that were not fully answered, timed checks wait 15, 30 and then 60 seconds (`syncBackoff.ts`), because asking a slow server for everything again every five seconds keeps it slow. Returning to the app or reconnecting still checks at once. Workout creates and updates return the revision they reached in an `X-Workout-Revision` response header, so the refresh after finishing or editing a workout starts all of its reads at once instead of first asking for the revision; without the header (an older server) the app checks the revision as before. `GET /api/auth/me` and `POST /api/auth/login` report the account's current revision in the same header, so opening the app reads the dashboard, workouts, exercises, check-ins and records straight after the session check, with Social's friends and feed and the exercise trends loading beside them rather than after them. Your own profile, which loads while hidden, waits until those reads have finished. Unsaved logger entries remain separate from refreshed saved history. This synchronizes saved training; it does not transfer an in-progress workout between devices or merge simultaneous edits to the same workout.

Finishing a workout returns to Home immediately; saving an old workout returns to Sessions while the request continues. The saving/updating indicator, routine notifications and workout-completion PR summary leave navigation and scrolling available. Routine notices dismiss themselves after three seconds, completion records after five, and both can be closed earlier. Pop-ups that close by themselves use four times from `POPUP_MS` in `frontend/src/popupTiming.ts`: **quick** (2.5 s) for frequent, easily redone actions such as deleting a set, removing a rest, swapping an exercise, clearing compared lifts and **Back online**; **standard** (3 s) for everyday confirmations, the connection notice's label and the weekly sets shelf; **important** (5 s) for warnings, personal records and undoing what is hard to redo, such as deleting a workout, removing an exercise from one, removing a goal, a friend or a workout type, and **Workout saved**; and **critical** (7 s) for errors. A toast takes its variant's time unless its owner picks one, and a message over 90 characters gets at least the important time. An Undo window lasts as long as its toast. Hovering, pressing or focusing a toast pauses its countdown, and it stays at least a second after that, so a tap on **Undo** in its last moments still counts. Save failures retain the logger entries for retry and preserve a screen the person has moved to.

The browser's Back goes one place back on the web (`frontend/src/appHistory.ts`). Home is the lowest entry of the browser's history, a tab is the entry above it, and screens, an exercise's page, a settings page and Edit Home each add their own. A popup or menu that is open on Home has an entry too, until it closes, because Back would otherwise close the app instead. Choosing Home or another tab, minimising or finishing a workout steps back over the entries above, so Back never returns to a screen that was closed. Each entry records where the nearest Home lies, only one step runs at a time, and a tap during a step is put in order when the step lands. An entry that was stepped over is marked, so browser Forward passes it by. When Back only closes something or asks a question, the app goes forward again to the entry that was left (`stay`). It does not add a new one: browsers pass over every entry of a page that adds one without a tap, so the next Back button press would leave the app. Change the screen through `setTab`, `openPage` and `closePage` in `App.tsx`, never through `window.history`. Test with `npx vitest run src/appHistory.test.ts src/AppBackNavigation.test.tsx`.

The first working path is YouTube mock mode. It accepts a batch, processes it with local ffmpeg, and returns a deterministic mock YouTube URL without any Google credentials.

The heavy training and social reads (`conditional_read` in `backend/app/read_cache.py`) are labelled with an `ETag` that both apps keep beside their saved copy and send back in `If-None-Match`; the server answers `304` with no body while that copy is right. A label has two halves, `W/"<key>-<fingerprint>"`. The key names everything the answer was worked out from: the account and address, counters that move with every committed write affecting the account, the server's date, the app release and the server process. The fingerprint is a hash of the account, the address and the answer itself. A current key is confirmed without working anything out. When only the key moved, such as on a new day, after a deploy or after a save that changed another screen, the server works the answer out once and compares fingerprints, so the same answer is not downloaded again. An app update therefore no longer forces a fresh download: a build that stores its copies in another form must convert the old ones. Recent answers are kept compressed (4 MB) and the newest labels apart from them (1,536, about 0.8 MB or the openings of some 90 accounts), because apps go on sending the label their copy came with: the label must still be recognised after other members' answers pushed the body out. Requests for the same answer at the same time wait for the first one instead of each working it out. Only what is in the answer can move its fingerprint, so the web app asks for its workouts with `include_revision=false`: the account's `revision` moves with every weigh-in, and it already has the one it read beforehand. Releases that keep their copy under the `revision` in the answer ask without that parameter and still get it. A refresh after looking back asks for the same windows the history was loaded in (`loadedHistoryWindows` in `frontend/src/historyWindow.ts`), so older months nobody changed are answered `304`, and joins them into one saved copy. It asks for two windows at a time, newest first (`readWorkoutWindows` in `frontend/src/api.ts`), because the server works as long on an unchanged window as on a new one and other members wait behind it. The member's own profile, its newest sessions and its filters are asked about with a label too; other members' profiles are never kept on the device. A new read showing data the counters ignore must pass it as `variation`. Test with `backend/tests/test_read_cache.py` and `backend/tests/test_unchanged_answers.py`.

Workout types belong to each account. **Settings > Training > Workout types** manages built-in and custom
names/colours; removing a type archives it so saved workouts retain their identity. Custom types
use a separate nullable workout-type association while exercise categories remain unchanged.
Migration `0036_workout_types` adds the catalog and association; run migrations before using
the updated backend. CSV exports include optional `Workout type` and `Workout type color`
columns, and account backups include the catalog. Calendar days expose type metadata for
custom dots and legend controls; the calendar uses seven day columns without weekly set totals.

Each workout type can also hold saved exercises, independent of any split. They are stored as the
`type_exercises:<type id>` account setting (the same movement and planned-set shape as a split day)
and served by `GET /api/workout-type-exercises` and `PUT /api/workout-type-exercises/{type_id}`;
saving an empty list clears it. Exercise merges rewrite these lists like split days. Starting Up
next uses a split day's exercises first, then the type's saved exercises, then the last session of
that type. Choosing a type for a workout with no exercises yet fills in its saved exercises.

Accounts use a username and password; no account email is collected. Usernames are case-insensitive, 3–32 ASCII letters, numbers, dots, underscores or hyphens, and start with a letter or number. The separate profile name is how you appear in the app. You can change it in Profile (only an administrator can change a username), where you can also add, change or remove a profile photo. Photos are cropped to a 512 px square, stored under `data/profile-photos/` with a 192 px copy for small avatars (`?variant=small`, made on first request for older photos), visible according to profile sharing choices, included in account backups and deleted with the account; run migration `0032_profile_photos` before restarting the backend. An admin can reset a forgotten password with `python -m app.manage reset-password --username yourname`.

**Create account** has two steps (`frontend/src/CreateAccountForm.tsx`). **Your profile** asks for the invite code, only on a server that has one, and the profile name, with a preview of how friends will see the person. **How you'll sign in** asks for the username and password. The username starts as one made from the profile name (`frontend/src/usernameSuggestion.ts`): accents come off, symbols and emoji go, words join with dots, and a word that has no plain Latin spelling is left out rather than guessed at. A name that leaves fewer than three characters, such as 李娜, gives no suggestion and the field starts empty. The suggestion follows the profile name until the person edits it. The rules for both steps are in `frontend/src/signupRules.ts`. The second step has a history entry of its own while it shows (`frontend/src/secondStepHistory.ts`), so the browser's or phone's Back returns to the first step with everything kept. When registering finds the username taken, the form also offers **Sign in instead**: the account may be the person's own, created by an attempt whose reply never arrived.

**Continue** and the username field ask `POST /api/auth/signup-check` (public) before the account exists. It takes any of `invite_code`, `display_name` and `username`, and answers `display_name_available`, `username_available` and `username_suggestion`: the username itself when it is free, or its first free variation, such as `sam.sample2`, within the 32-character limit. It reserves nothing and does not use up the invite code; `POST /api/auth/register` still decides, and what it refuses returns the person to that field with everything kept. To keep the check from being used to guess codes or collect usernames:

- it answers about names only after the same conditions as registering: sign-up is open and the invite code is right. A wrong code gets the same `403 invalid_invite_code` whether or not the names that came with it are in use. A name that breaks the rules gets `422` first, whether the code is right or wrong;
- wrong codes count towards the same per-address allowance as registering and signing in (10 failures in 15 minutes, then `429 too_many_attempts`), so the check gives no extra guesses;
- each address gets 60 successful checks in 15 minutes, then `429 too_many_checks`. That never blocks anyone: the form goes on without the check. The form asks when typing pauses, and stops asking once it is refused;
- a disabled account's names count as taken, as they do when registering.

Each account chooses who can see its profile in **Settings > Account & privacy > Profile sharing**: **Private**, **Friends only** (its friends; stored as `followers`) or **Public** (every sharing member; the default for newly created accounts). A new choice waits for its confirm button, with a line above it saying what still applies, and is dropped when the page is left. Existing accounts without stored choices remain private. Only accounts that share can open **Shared profiles**, send friend requests, and accept, decline or remove friends. Workouts, cardio and the profile photo are always part of a shared profile; a friends-only profile shows only its name and photo until the two members are friends. Machine photos (those pinned to shared workouts), body weight (including body weight logged with sets), goals (the active body-weight goal and weekly Zone 2 target) and notes are separate opt-ins. Usernames appear only for public profiles, in friend suggestions and people search results; videos and sample data are never shared. Going private hides the profile from other members and hides other profiles immediately while keeping choices and friendships. The owner can still view their own training profile without enabling sharing; the shared content choices also apply to this preview. Profile retains name and photo editing (the username is shown locked), the calendar, training totals and workouts. Settings holds sharing choices, account UUID, password, sign-out and account deletion. Friend requests always need accepting, including for public profiles. Disabled accounts are hidden and admins have no extra access. Migration `0033_profile_sharing` (release 0.5.3) adds the `profile_sharing` table, which account backups include, and `profile_follows`, which they leave out because follows involve other accounts. Both are deleted with the account. Migration `0037_follow_notifications` adds a per-follow dismissed flag. Migration `0040_friendships` (release 0.10.0) replaces `profile_follows` with `friendships`: one row per pair, stored with the lower account id first, plus the requester, status, dates and a notification flag. An accepted follow in either direction becomes a friendship; pairs with only pending follows keep the earliest request. Friendships are excluded from account snapshots and deleted with either account. The notification bell shows friend requests waiting for you and your requests that were accepted, refreshes immediately through the signed-in WebSocket while connected, on focus and reconnection, and every 30 seconds while visible as a fallback, and lets you accept or decline. Existing friendships are marked seen during upgrade; accepting a request notifies only the requester.

Friend QR codes hold an ordinary app link, `https://gym.example.com/#friend=<account id>`, so any phone camera can open them without the app installed. The account id is used because usernames can change. On load (and on `hashchange` in an open app) the frontend moves the invite into this tab's `sessionStorage` and removes it from the address bar, so it survives a reload, signing in and creating an account. Once signed in, the app sends that member a friend request (the normal `POST /api/sharing/friends/{id}`, which accepts their request if they had already asked) before opening their profile, and shows a toast with **Undo** that cancels the request. Existing friends and sent requests are left unchanged; if sending fails, the profile keeps **Add friend**. Scanning your own code opens your Profile. The invite is used once, and onboarding prompts wait until the member leaves the opened profile. The QR sheet checks the owner's sharing choice: a private profile cannot be found, so it offers the sharing settings instead of a code. No backend change is involved; profile visibility, blocks and request acceptance apply as usual. QR codes are generated in the browser with `uqr`. The sheet's **Scan** tab reads codes with the device camera (`getUserMedia`, back camera preferred) and `jsqr`, which is loaded only when scanning starts. It accepts any `http(s)` link with a `#friend=` hash, ignores other codes and your own, then hands the account id to the same invite flow (`openFriendInvite` and the `relay:friend-invite` window event). The camera stops when a code is read, the tab changes or the sheet closes. In-app scanning exists because an installed web app on iPhone cannot receive links from the system camera: they open in Safari, which has its own sign-in. **Native app note:** if Relay becomes a native app with universal or app links, the system camera can open friend links directly in the app and this scanner may no longer be needed. Keep the `#friend=<account id>` link format so codes already shared keep working.

When upgrading an email-based account database, migration `0030_username_accounts` derives usernames from the old address's part before `@`, replaces unsupported characters with hyphens, and adds numeric suffixes for duplicates. Short or unusable names become `user`. Account IDs, passwords, sessions, preferences and workout ownership are preserved. Run `python -m app.manage list-users` after migration to see the assigned usernames. The account email column is removed; rolling back requires the pre-upgrade database backup and previous app version. Existing backup archives stay unchanged; new account snapshots use manifest format 2 with an owner username.

Lift comparisons use what a member already shares. The **Head to head** card on another member's
profile starts empty: **Choose lifts** opens a searchable list of your strength exercises, with the
member's best beside each one they have logged too, and the lifts you tick are compared, your best
against theirs. The choice is one list per account, stored as the `head_to_head_exercises` account
setting (your exercise ids, in the order added, at most 20), so it shows for every member you
compare with until you change it; a merged exercise is followed to its target. `GET
/api/sharing/profiles/{id}/lifts` returns that choice and every strength exercise you can choose
with both bests, and `PUT /api/sharing/lifts` saves the choice. `GET
/api/sharing/lifts/{exercise_id}` backs the **Friends** card on an exercise's progress page: one of
your exercises, ranked against the friends who have logged it too. Each account owns its own
exercises, so lifts are matched by name, ignoring case and using the import aliases. A member's
best is the completed working set with the highest estimated one-rep max (Epley, one to thirty
reps); warm-ups, missed sets and sample workouts never count. On an assisted lift the logged weight
is help, so the best is the set with the least help, then the most reps, and 0 kg is no help at all
(`lift_rank` in `backend/app/lift_comparison.py`, `leaderOf` in
`frontend/src/liftComparisonDisplay.ts`). Whether it is assisted follows each member's own exercise,
by the rule records use, and a weight lifted ranks above help. Those bests carry `assisted: true`;
the apps then show the help instead of `estimated_1rm`, which stays filled for older apps. The
exercise's own page goes by the same order (`beatsPoint` in `frontend/src/progressChart.ts`). Its
progress points send 0 for an empty weight as well, so `hasProgressValue` takes a 0 as no help only
when the session has a `relative_strength`; without a known bodyweight a 0 stays out of the tile and
the chart.
Each account is compared in its own
normalised machine weights when it normalises that exercise, as its progress chart's **All
machines** view is, and as logged otherwise, so one side can be normalised while the other is not;
normalised figures are marked with ≈. The comparison routes follow profile access: a private or
blocked profile is not found, a friends-only profile needs an accepted friendship, and an account
that shares with nobody gets no friends ranking.

Blocking a member from their profile prevents shared-profile discovery and
access in both directions, including profile and machine photos, workout filters, history,
reactions and recent activity. It removes the friendship or request and reactions between those accounts.
Blocked members remain in the owner's **Blocked** list in **Social > Friends** for unblocking, even
while the owner's profile is private. Unblocking does not recreate friendships. Migration `0039_profile_blocks`
adds this persistent relationship; run `alembic upgrade head` before serving this frontend.
Blocks are excluded from account snapshots because they refer to other accounts, and account
deletion removes blocks in both directions.

**Who sees a comment:** on your own workout you see, are told about and can delete every comment;
everyone else sees only those by members whose profile they can see. A disabled member's comments,
and those of a member blocked by or blocking the workout's owner, are hidden from everyone (and
come back when that ends), so nobody ever sees a comment on your workout that you don't. A reply
shows only with the comments it answers, and a reaction to a comment by a member blocked by or
blocking the workout's owner isn't counted. A comment comes with its author's name; their photo and
border come along only when the viewer can find their profile (`member_cards`). The rule is in one
place, `CommentAudience` in `backend/app/comments.py`, for the discussion, its count, notices and
deletion; `backend/tests/test_comment_visibility.py` covers each kind of member.

A reaction to a workout or comment is any single emoji, chosen from a searchable emoji sheet or
typed into its search from the keyboard. The seven original reactions keep their stored names
(`like`, `love`, `strong`, `fire`, `clap`, `trophy`, `run`) so older releases still show them;
any other emoji is stored as itself, up to 16 code points. The server checks the single-emoji rule
in `backend/app/reactions.py` and the apps share it in `frontend/src/emojiPicker.ts`. The sheet's
catalogue, `frontend/src/emojiCatalog.ts`, is generated from Unicode's `emoji-test.txt` by
`frontend/scripts/generate-emoji-catalog.mjs`. Migration `0067_custom_reactions` replaces the
fixed list check with a length check. The sheet shows five rows that scroll sideways, categories
below them, and above them the emojis the account used last on that device
(`gym-logger-recent-emojis:<account>`), topped up with the original reactions while there are few.

Home's Friends card refreshes its latest-workout feed every 30 seconds while visible, on
focus, when the page becomes visible and on reconnection. Each member contributes one latest
session, sorted by workout date and creation time; reactions do not affect this order.

Live friend activity shows whether each friend is working out, active now or when they were last
active. Each signed-in, open window keeps a WebSocket to `/api/presence/ws`, authenticated by the
session cookie and rejected from other origins, and reports whether it is visible and which
workout this device is doing. A member is online while any of their windows is visible. Online
status lives in memory, so the backend must run as a single process (the provided systemd unit
does); a reverse proxy must pass WebSocket upgrades, which Caddy does by default. The workout in
progress is stored in `live_workouts`, so it stays visible while a phone is locked between sets.
It clears when the logging device finishes or discards the workout, or when the app's inactivity
auto-finish time passes; another device without that workout open cannot clear it. The Friends
and feed responses include each friend's `presence`, Friends lists friends working out first,
then those online, and the feed puts friends working out first. Changes are pushed to friends'
open windows immediately, with the existing 30-second refreshes as a fallback. Only accepted
friends who could see the member on their Friends list receive it. **Online status** and **Live
workouts** in **Settings > Account & privacy > Profile sharing > Live activity** turn each part
off separately; both start on. Migration `0048_live_activity` adds both choices to
`profile_sharing` and creates `live_workouts`, which account backups leave out and account
deletion removes.

The same socket sends a content-free `notifications` invalidation only to the affected account's
open windows after notification mutations commit. These events include requests from non-friends
and do not depend on live-activity sharing choices. Each window fetches its authenticated inbox
snapshot; reading notices invalidates that account's other windows too. Initial connection,
reconnection, focus, visibility and network return refresh the bell. Events arriving during a
fetch are coalesced into a follow-up fetch, and 30-second visible polling remains the fallback.

## Project structure

- `frontend/`: React, TypeScript, Vite and `vite-plugin-pwa`; the default screen is the two-row menu with total and weekly stats.
- `backend/app/`: FastAPI API, SQLite/SQLAlchemy models, streamed multipart storage, in-process processor, and YouTube uploader interface.
- `backend/migrations/`: Alembic initial schema migration.
- `data/` (ignored by Git): SQLite database, reusable machine photos, original uploads, normalized temp files, and stitched outputs.

The database runs in SQLite's write-ahead logging mode (`backend/app/database.py`), so reads are answered while a save is in progress; a save that finds another save under way waits up to 8 seconds for it. A save that waited in vain answers `503` with the code `database_busy` and `Retry-After`, and nothing it was sent is stored, because each save is one transaction. Released apps treat a 503 as a server they could not reach, so finished workouts, live workouts, check-ins and reactions stay on the device and are sent again; anything else shows the message and can be saved again. Use `begin_write_now` for bookkeeping that must not make a request wait, such as when an account was last active. The app switches an existing database over the first time it connects, and the mode stays with the file. While the app runs, `gym-video-logger.db-wal` and `gym-video-logger.db-shm` sit beside the database and are part of it: recent saves may be in the `-wal` file only. Copy the database with `deploy/backup.sh`, `python -m app.manage backup-account` or SQLite's own backup, never by copying the `.db` file alone. Before replacing the database file, stop the app and delete any `-wal` and `-shm` files left beside it, since they belong to the database being replaced. Test with `backend/tests/test_database.py`.

Each query sees what has been saved by the time it runs, so a read made of several queries can mix two moments: a workout can name an exercise that another device has just merged into another one. Home's summary, personal records and the reads that send whole workouts or an exercise's history therefore run in `one_moment` (`backend/app/one_moment.py`): all their queries see the database as it was at the first one, and saves carry on meanwhile. Nothing inside may save. SQLite cannot reuse the `-wal` file while such a read runs, so keep slow work that needs no query outside. Test with `backend/tests/test_one_moment_reads.py`.

Sign-in uses cookie-based sessions with per-user accounts and authorization checks on each request. A sign-in lasts until the person signs out or goes 90 days (`GYM_SESSION_DAYS`) without using the app; each day of use restarts the count. Signing out, changing the password (other devices), disabling an account, or deleting it ends sessions immediately. The native app signs in with `"session": "token"` on `POST /api/auth/login`: the response's `session_token` replaces the cookie, and the app sends it as `Authorization: Bearer <token>` on every request and socket. It is the same revocable server session, so sliding expiry and every sign-out rule apply; `logout-session` ends only that app's session. A bearer header is used on its own (a bad token never falls back to a cookie), and other `Authorization` schemes, such as Basic from a proxy, are ignored.

There is no self-service password recovery. **Forgot password?** on the sign-in form asks the administrators for a temporary password (`POST /api/auth/password-reset-request`, public). It only records `users.password_reset_requested_at` (migration `0061_password_reset_requests`) and never changes the password, so naming someone else's username cannot lock them out. The reply is the same for every username, and one address may send 5 requests in the sign-in throttle's 15-minute window. Administrators see waiting requests in the notifications bell (`GET /api/admin/password-reset-requests`) until they are handled. A new request also sends a phone alert to every other active admin with alerts turned on. The alert goes out after the reply is sent, so reply timing does not reveal the account. Asking again while a request is open sends nothing. Tapping the alert opens `/?admin-account=<id>#admin`; the app removes the query and opens that account. **Review** opens the account in the admin console, where requested accounts are listed first and highlighted. A request ends when an admin resets the password, dismisses it (`DELETE /api/admin/password-reset-requests/{user_id}`), or the person signs in or changes their password. Requests also expire after 7 days, and disabled accounts are never listed. Check who is asking before handing over a temporary password, because anyone can type a username into the form.

**Forgot username?** on the sign-in form works the same way for a forgotten username (`POST /api/auth/username-reminder-request`, public, with the `name` on the person's profile). The active account whose display name matches, ignoring case and spacing, gets `users.username_reminder_requested_at` (migration `0064_username_reminder_requests`); nothing else about it changes and the username is never shown to the person asking. The reply is the same whether or not a name matches, and the request has its own 5-per-window allowance per address. Admins see these in the notifications bell (`GET /api/admin/username-reminder-requests`) and get a phone alert that includes the username. In the admin console the account is tagged **Username requested** and listed first, and **Dismiss request** clears it (`DELETE /api/admin/username-reminder-requests/{user_id}`) once the admin has passed the username on. Signing in also clears it; it expires after 7 days like a reset request.

The presence socket sends `{"type":"admin_requests"}` to signed-in administrators after
a password reset or username reminder request opens or clears. No subscription to admin
activity is needed. The event carries no account details or counts. Refresh both admin
request lists on this hint, on reconnect and on resume. Keep a periodic fallback for
time-based expiry, missed events and older servers. The separate `notifications` event
continues to invalidate the member's social inbox. Older clients can ignore the new event.

Display names are unique so that a name identifies one account. Sign-up, `python -m app.manage create-user` and **Edit profile** refuse a name another account already uses, ignoring case and spacing (`409 display_name_taken`); changing only the case or spacing of your own name is allowed. The check is in the application, not a database constraint, because accounts that already shared a name keep it until one of them changes it, and Forgot username flags every active account with that name. People cannot change their own username: **Edit profile** shows it locked and `PATCH /api/profile` answers `409 username_locked` to a different `username` (the unchanged value older apps send is still accepted). An administrator changes it from **Admin console > Accounts > Change username** (`PUT /api/admin/users/{user_id}/username`), including their own; the person's open app shows the new username after it next loads their account.

An administrator resets a forgotten password from **Admin console → Accounts → Reset password** (`POST /api/admin/users/{id}/reset-password`), which signs the person out everywhere, clears any sign-in lockout and returns a one-time temporary password for the admin to pass on. The account is flagged `must_change_password`: its only working endpoints are the sign-in check, sign-out and the password change (`password_change_required` otherwise), and the app shows a choose-a-new-password screen until it is changed. `python -m app.manage reset-password --username <name>` sets a password of the operator's choosing from the server without the forced change.

## Prerequisites

- Python 3.12
- Node.js 22.13+ and npm (CI uses Node.js 22)
- ffmpeg and ffprobe available on `PATH` (or configured with environment variables)

Windows PowerShell (using winget where available):

```powershell
winget install Python.Python.3.12
winget install OpenJS.NodeJS.LTS
winget install Gyan.FFmpeg
```

Linux (Debian/Ubuntu example):

```bash
sudo apt update
sudo apt install python3.12 python3.12-venv nodejs npm ffmpeg
```

Check the video tools before starting:

```powershell
ffmpeg -version
ffprobe -version
```

## First local run (mock YouTube)

Copy the environment template and keep mock mode enabled:

```powershell
Copy-Item .env.example .env
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install -e ".[dev]"
```

```bash
cp .env.example .env
python3.12 -m venv .venv
. .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -e '.[dev]'
```

Initialize or upgrade the SQLite database, build the PWA, then run FastAPI:

```powershell
alembic upgrade head
Set-Location frontend; npm ci; npm run build; Set-Location ..
uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000
```

```bash
alembic upgrade head
(cd frontend && npm ci && npm run build)
uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000
```

Open `http://127.0.0.1:8000`. To create the first (admin) account, either set `GYM_REGISTRATION_INVITE_CODE` in `.env` and sign up in the browser with that code, or run `python -m app.manage create-user --username yourname --display-name "Your Name"` from the repository root. That first account takes ownership of any existing workout data. Other people can sign up only when `GYM_ALLOW_REGISTRATION=true`; `GYM_ALLOW_REGISTRATION` and `GYM_VIDEO_UPLOADS` are starting values that the admin console overrides once changed. For frontend hot reload during development, run `npm run dev` from `frontend/`; Vite proxies `/api` to the local FastAPI server.

On Windows, `./start-app.ps1` builds and starts a local copy. Use `./start-app.ps1 -Dev` to include Vite for frontend development.

Vite forwards HTTP and WebSocket `/api` requests to FastAPI. For access through a private development hostname, set the `GYM_DEV_HOST` environment variable to that hostname before starting Vite; localhost works without it.

The menu has one current dark/blue theme, with three total stats above three weekly/bodyweight-trend stats. The old powerlifting stars menu is retired. Building replaces the previous `frontend/dist` assets. The server revalidates HTML, the service worker, and the manifest; fingerprinted assets may be cached. Release information is checked every minute while visible and online, and when returning or reconnecting. A new release displays a top notification with a refresh arrow; **Settings > What's new > Check for updates** also checks the worker. Replacement workers download in the background and wait, preserving the current cached assets. An update applies by itself only when it is ready within a minute of opening the app (a cold start, or returning after at least five minutes away), before anything is touched, with no unfinished workout draft, focused field, open dialog or save/upload in flight; see [App versions and API compatibility](#app-versions-and-api-compatibility). Otherwise nothing reloads automatically, including when another tab activates an update. The refresh arrow waits for installation and activation, then reloads. An active workout flushes its local draft first; storage failure, an in-flight workout save or editing a previously saved workout blocks the refresh until the work is saved. Release popups describe the loaded version and remember dismissal per account/version in this browser, and on the account through `/api/app-notices` (see [Prompts when the app opens](#prompts-when-the-app-opens)). The Vite development server replaces any installed production worker with a cache-clearing pass-through worker while preserving push support. Workout data, drafts, settings, and push subscriptions are retained. A local workout draft needs the exercise catalogue to reload successfully before it can be restored; failed or incomplete requests preserve the draft for retry.

Choose the pencil on **Today** to customise the Home Screen directly. The cards gently wiggle and show a drag handle at the top right, a width button beside it and a minus button at the top left. Drag a handle to move its card, or focus it and use the keyboard arrow keys; use the width button to expand or shrink a card, minus to hide a card and **Add sections** to restore it; a section added there goes straight after the first card and is scrolled to and outlined once. Sections with display options also show **Customise**; the cardio goal card can track one zone goal or every goal, with a progress bar, ring or list design. **Save layout** stores order, widths, visibility and these options in your account across devices; the highlighted pencil saves too. **Cancel** discards unsaved edits, and **Reset layout** restores the original arrangement and sizing before saving. While editing, the header's other buttons are inactive; leaving Home another way, such as an edge swipe, keeps the draft and editing resumes on return. An active workout's Resume card always stays visible. Card actions pause while editing, and reduced-motion settings disable the wiggle. These preferences use the existing account settings table and need no migration.

Cardio sessions accept optional whole-number calories (kcal), average heart rate, distance, average speed, incline, average indoor-cycling power, elevation gain in metres, and average MET. Prefer active calories from the machine or watch. **Log metrics / Edit metrics** works for both standalone sessions and cardio linked to a workout. Blank means unknown; zero is a recorded value where valid. The Cardio screen compares calories, fat-energy equivalent, average heart rate, distance, average speed, average incline, average MET, and elevation gain across This week, This month, 3 months, 6 months, This year, and All time. Period-average MET is weighted by duration. A session with no MET logged is estimated (`backend/app/cardio_estimates.py`): from speed and grade with the ACSM walking and running equations, from cycling power and body weight, from active calories and the body weight nearest the session date, or otherwise from a typical value for the activity. Elevation gain left blank is calculated from incline and distance. A logged value always replaces its estimate, and the screen marks estimated session values with ≈. The API returns estimates as `estimated_mets` and `estimated_elevation_gain_m` beside the logged `average_mets` and `elevation_gain_m`; period totals still include `met_minutes` for app releases that chart it. Each range except All time is compared with its immediately preceding equivalent period. The week follows the saved week-start preference; month/year are calendar periods to today, and 3/6 months are rolling periods anchored to today. Future sessions are excluded and metric coverage counts make partial data clear.

A session logged in a workout takes its calories and heart rate from the finished sets, so emptying them in the workout empties them on the session and in every total, and clearing them on the session empties the sets (`clear_emptied_cardio_metrics` in `backend/app/tracker.py`). Each exercise is looked at on its own, wherever the save moved it. Two kinds stay on the session until they are cleared there: a number that only the session has, such as an imported session total, and one the saving app did not send for that exercise. When it sent one for some of an exercise's sets only, the other sets keep theirs. Watts, METs and elevation exist only on the session, so a workout save never changes them. Test with `backend/tests/test_cleared_cardio.py`.

The comparison uses 7,700 kcal per kg as a conventional approximation and is explicitly not measured fat loss or a food deficit. It does not estimate calories automatically or infer past entries from duration. See [Hall's discussion of the energy rule and its limitations](https://pubmed.ncbi.nlm.nih.gov/17848938/). Run `alembic upgrade head` and restart the backend before serving a metrics-enabled frontend; normal `start-app.ps1` startup handles the migration and build.

A saved workout that is only cardio opens in the workout editor with its measurements first (`frontend/src/cardioEditor.ts` holds the rule, the field order and the time format; `CardioSetFields.tsx` shows them). An exercise with one logged entry is a plain form whose note is the exercise's note, as the cardio form saves it; **Add set** in its ⋮ menu brings the set rows, and with several sets or exercises the totals stand on top. A measurement the activity doesn't usually have is shown when it has a value. While the workout's length equals its cardio time and it has no start and end time, correcting the time corrects the length; editing the length by hand ends that. A typed time that can't be read (`cardioTimeSeconds` returns `undefined`) changes nothing: the text stays with a message beside it, and saving, ticking the set and finishing go to that field first (`unreadableTime.ts`). An unattended auto-save uses the last time the set had. A workout with any strength exercise keeps the strength editor. Watts, MET and elevation gain stay in **Edit metrics**.

The normal multipart upload is intentionally non-resumable: if a file upload fails, retrying restarts only that file. The client-generated clip ID makes the retry idempotent, while successful clips remain intact.

## YouTube completion alerts

After an upload finishes, YouTube may still need time to create playback versions. The backend polls the video's owner-only `processingDetails` status every 20 seconds and only marks the session complete when YouTube reports success. It sends a Web Push notification to every subscribed phone if YouTube finishes successfully or reports a failure.

On the installed phone PWA, enable **Settings > Notifications > Phone alerts**. The browser asks for notification permission, saves the phone's subscription, and sends a test alert immediately. iPhone notifications require the PWA to be installed from Safari's **Add to Home Screen** flow. The server creates its local VAPID private key at `data/web-push-vapid-private.pem`; this is ignored by Git and must remain private.

The workout logger uses the same subscription for rest-timer alerts. Start a rest timer and tap **Alert** on its compact top bar once; subsequent rest timers notify that phone automatically, including while the PWA is backgrounded or the screen is locked. Extending or skipping the visible timer reschedules or cancels its pending notification. The running rest is kept on the device beside the draft (`relay.live-rest-timer.v1` in `frontend/src/liveRestTimer.ts`, tied to the draft's session), so reloading the app restores the countdown, a paused rest or the finished-rest prompt; the synced draft format is unchanged.

Active workouts are private account-wide drafts at `GET/PUT /api/active-workout`. Both devices
can resume and edit the same workout. The presence socket sends a content-free `active_workout`
invalidation only to that account's authenticated windows; reconnect, focus and a visible
30-second fallback also refresh it. Drafts remain in local storage for offline recovery.
Each device retains its acknowledged base and the server merges independent fields and stable
movement/set keys. Concurrent edits to the same value, or deleting a set another device edited,
require choosing a version in **Workout sync conflict**; both copies remain until that choice. A
save whose answer is lost may still have arrived, so each device notes its saves until one is
answered (`frontend/src/unansweredDraftSaves.ts`) and reads the server before sending the next: a
copy there that is exactly its own save becomes the new base, not another device's edit, and a
change made meanwhile, such as an Undo, goes on top of it. When another device saved after it, the
device cannot tell whether its own save arrived. Each save therefore carries `save` (a `device` id
that is new each time the app starts, and a `number` counting up), the server keeps the last one
applied per device (`recent_saves`), and a device with unanswered saves sends them as `unanswered`:
the server merges from the last of them that arrived, or from the agreed base. The device then sends
`base: null`, so a server from before these fields reports a conflict, and the workout is asked
about instead of losing work; so does the current server when it cannot tell. To keep saves small,
the drafts themselves go along only when the server's revision has moved on since the agreed one,
and the device keeps the last four. Both fields are optional: without them the merge and the answer
are as before. The dialog lists only what differs (per set, exercise and note, in the account's weight unit; see `frontend/src/activeWorkoutSyncDiff.ts`).
Finishing consumes the shared revision in the workout-save transaction. Stale completions remain
in the device's existing recovery queue, and ended drafts cannot be revived by reconnecting.
The additive save fields `active_workout_revision`, `active_workout_session_id` and
`active_workout_unanswered` are transient concurrency guards; older clients retain their existing
save contract. The last one marks a finish without a revision, because no save of that workout was
ever answered: a live copy on the server then means that one did arrive, so the server refuses the
finish as changed elsewhere rather than end a copy another device may have logged more in. The
device reads that copy and, when it is exactly its own save, sends the finish again with its
revision (`finishAfterOwnLostSave`), looking again when the server gives no answer; otherwise the
workout waits for review. A workout started
before the server answered the discard of the one before it waits until that discard is accepted;
one started while a finish is still on its way waits until that workout is saved. The device asks
only when another device changed the discarded workout or started one of its own.

When another device finishes a workout that this one, offline, logged more in, the draft here stays
and the sync asks which version to keep. The web app clears a stored draft by itself only when the
saved workout is that draft as finishing it saves it: the same entered sets, notes, name, order and
supersets, the machine each set was done on with its settings, the date and a type chosen by hand
(`savedWorkoutMatchesOldDraft` in `frontend/src/workoutDraft.ts`; `finishedSet`, `setMachineId` and
`finalizeWorkoutIdentity` make both). What Relay fills in by itself, such as rests, targets,
bodyweight and the duration, doesn't count. **Keep this device** saves it as a workout of its own, so
sets both devices had are then in both workouts. When one device has ended the workout, the question
lists what only one side has and says what each button does (`endedWorkoutQuestion` in
`frontend/src/activeWorkoutSyncDiff.ts`): compared with the saved workout when the app has it by its
`client_session_id`, or by its id when it was opened again, otherwise everything entered in the
version that is still open. Finishing a workout opened again replaces the saved one, so what only
that one has, such as a note or a machine, is listed too. When the other device ended it, the web
first reads the workouts again unless it has the saved one, for some seconds at most
(`useWorkoutSyncQuestion`), and doesn't ask when the saved one is the same. Open the updated app on
each device to participate in live draft sync.

A superset needs two exercises. Removing one of a pair, or two devices each removing a different
exercise of a group of three, can leave one: the logger ends that superset
(`dissolveLoneSupersets` in `frontend/src/workoutSupersets.ts`), and a workout save that still
sends one, as older apps do, stores the exercise on its own instead of refusing the workout.
**Undo** after removing or swapping an exercise reverts only that change and keeps sets ticked and
exercises added since (`undoMovementChange` in `frontend/src/movementChanges.ts`). If the removed
exercise was added again meanwhile, the old one takes its place back; once something is logged on
the new one, that one stays and takes over the sets logged on the old one.

With Phone alerts enabled on a device, the server sends **Still working out?** after 45 minutes
without workout interactions on either device. An open socket, visible window or reconnect does
not reset the timer. Actual input, taps and scrolling in the logger do. It sends once per idle
period to the account's subscribed devices, survives backend restarts, and resets after further
activity. Finishing or discarding cancels it. Offline activity and cancellation reach the server
when that device reconnects, so the server can only act on activity it has received. Migration
`0057_active_workout_sync` creates the private draft, revision tombstone and reminder state;
account deletion removes them and account backups exclude them. Legacy two-hour reminders remain
supported for older clients, and are suppressed for a session using shared activity tracking.

The native app registers an Expo push token instead of a Web Push subscription (migration
`0066_expo_push_tokens`). `POST /api/notifications/expo/tokens` (`token`, optional `platform` and
`local_alerts`) saves or refreshes it for the signed-in account and binds it to that sign-in; the
same limit of 10 devices applies, and a token signed in to another account moves to it.
`DELETE /api/notifications/expo/tokens` removes it, and `POST /api/notifications/expo/tokens/test`
sends a test alert to that phone alone, answering 410 if Expo reports it unregistered and 502 if
Expo refuses it (the account-wide `/api/notifications/push/test` keeps its 204). Alerts go only to
tokens whose sign-in is still current, so signing out of the app (`/api/auth/logout-session`, which
the app retries until the server confirms it), signing out everywhere, a password change,
disabling or deleting the account all stop them. Account-wide alerts (Still working out?,
auto-save, video ready, admin requests and the test alert) reach the app through
`https://exp.host/--/api/v2/push/send`; rest timers and the legacy two-hour reminder stay with the
browser that scheduled them. The app's alerts are sent on background workers with bounded timeouts,
so they never delay Web Push or change when a browser's alert is retried, and an alert retried for
browsers reaches the app once. A request Expo could not take (no connection, a 429 or a server
error) is tried again after 10, 30 and 90 seconds, then given up; work still waiting is held in
memory, so a server restart drops it. Expo delivers at least once, so every message carries a
`collapseId` (and, on Android, the same `tag`): the alert's kind where a later alert should
replace an earlier one, otherwise the alert's own identifier, so a copy that arrives twice shows
once. Still working out? and Workout saved use the identifier the app gives its own reminder
(`relay-workout-inactive`), so the server's copy replaces the phone's own.
Text the phone shows names no workout or person.
Android messages use the app's `relay-alerts` channel. Tokens Expo reports as `DeviceNotRegistered`,
in a ticket or in the receipt checked about 15 minutes later, are removed only while they still
belong to the same account and sign-in; credential errors are logged. `GYM_EXPO_ACCESS_TOKEN` (or
`EXPO_ACCESS_TOKEN`) is optional, for an Expo project with enhanced push security. The app
schedules Still working out? on the phone too, so it lists `inactive-workout` in `local_alerts` and
reports the workout and due time of the reminder it has scheduled with
`PUT /api/notifications/expo/tokens/local-reminder`. The server skips that phone when its own
reminder is for the same workout and due within two minutes of the server's, either way, and sends
its own reminder to a phone at most once per idle spell (`native_reminder_due_ms`), up to 30
minutes after it was due. The app's alerts are sent by workers that start and stop with the app,
from a bounded queue. This avoids duplicate alerts in normal use but can't rule them out: a phone
clock that is far off, a phone whose report hasn't reached the server (offline, or a first
registration not yet reported), more than one server process (the service runs one), or an Expo
request whose outcome is lost before it is recorded can each still give a phone two alerts.
Stopping the server or a full queue can also drop a phone's reminder after its browsers have had
theirs; queued native alerts are not kept across restarts. Tokens are device registrations and are
left out of account backups.
A workout left running can be saved with **Actual duration (minutes)**; the correction stays in
its draft until saved. Inactivity reminders do not finish or discard the workout.

**Settings > Training > Unfinished workouts > Auto-save** is off by default. Then a workout left
running past its cutoff (three hours from the start, and never within 30 minutes of the last
workout activity) waits for **Save workout**, **Resume** or **Discard**. With it on, the chosen
time from 1 to 6 hours replaces the three hours, and the server saves the workout once that
cutoff passes, even when every app window is closed, then sends **Workout saved** to the
account's phones. The setting is the account-owned `workout_auto_save_minutes` user setting at
`GET/PUT /api/workout-auto-save` (`after_minutes`: null for off, or 30 to 720 in 15-minute
steps). Each device keeps a copy so the cutoff is known offline.

The server never re-derives the workout. With each draft revision the logger sends, as the
optional `autoSave` field of `PUT /api/active-workout`, the finished workout that **Save
workout** in the inactive-workout prompt would save. Either way the workout ends at its last
activity (`lastActiveAt`, such as the last set logged), not at the cutoff that noticed it was
left, and the prompt shows that end time; see `inactiveWorkoutEndAt` in
`frontend/src/activeWorkoutTimeout.ts`. The server keeps it
only while it matches the stored draft exactly; any other write, including a merge with another
device's edit or a save from an older release, clears it. The scheduler (every 15 seconds)
saves a due workout through the normal create or resumed-workout replace path, consuming the
shared revision and clearing the workout from friends' live activity in the same transaction.
Its owner is told as soon as it is saved, whatever happens to the next member's workout.
When the logger could not prepare it (nothing logged, sets needing a machine, an unsynced or
offline device), or the save is refused (for example, the resumed workout was edited elsewhere),
the workout keeps waiting for the owner's choice as it does with auto-save off. Migration
`0059_workout_auto_save` adds the prepared copy to `active_workout_sync`.

**Weekly cardio** totals include every cardio session. Personal zone goals count only sessions whose average heart rate falls within that account's inclusive zone range. Configure all five ordered, non-overlapping ranges and one or more zone-specific minute targets with **Edit** on **Training > Sessions > Cardio trend > Weekly zone goals**; the default target is 150 minutes in Zone 2. Until ranges are configured, each session keeps its saved zone label (new sessions default to Zone 2, matching earlier releases), and saving goals alone does not change saved labels. Once ranges exist, missing or out-of-range heart rate receives no zone credit, even when an older client sends a manual zone label. The average estimates a session's zone rather than measuring time spent in it. Cardio from completed workout sets uses their duration-weighted average heart rate. Editing metrics or personal ranges recalculates goal totals, including existing sessions. Goal progress and the short session notification use text.

`GET/PUT /api/cardio-preferences` reads and validates the account-owned `cardio_preferences` JSON setting, which is included in account backups without a schema migration. Saves bump the training revision so other devices refresh. The cardio overview returns `goal_weeks`; Home and shared goals return `cardio_goals`. Shared goals retain existing sharing permissions. Weekly totals and goals follow the saved week-start preference and exclude future entries. A Sunday start means Sunday through Saturday.

Mixed portrait and landscape clips are normalized to a shared 1920x1080, 30 FPS MP4 canvas before stitching. Each clip retains its original aspect ratio: portrait clips are pillarboxed and wide clips are letterboxed where necessary. This avoids distortion and makes the concat step reliable; a single YouTube video cannot safely change its encoded frame dimensions mid-playback.

## Per-account backups

Every backup belongs to one account (`account_backups.user_id`) and holds only that account's data. Backups live in `data/account-backups/<account id>/<backup id>/`, each with a `manifest.json` that lists every file with its size and SHA-256. Run these from the folder that holds the app's `.env`:

```powershell
python -m app.manage backup-account --username yourname [--label "Before trip"]
python -m app.manage list-backups [--username yourname]
python -m app.manage import-legacy-backup --username yourname --source <backup folder>
```

`backup-account` writes a standalone SQLite database containing only that account's rows (with its password hash blanked and no sign-ins, push registrations or server settings), plus its machine photos. Video uploads are not included.

`import-legacy-backup` files a backup taken before accounts existed, such as one made before upgrading to migration `0027`, under the account that claimed that data: the first account. It copies the databases, photos and video files, leaves server secrets, keys and logs behind, and refuses a backup that already contains accounts or one that has already been imported. Deleting an account deletes its backups.

### Full backups in Settings

**Settings > Data & connections > Full backup** lets each person download and restore their own account without an administrator. `GET /api/account-archive` streams a zip of the same snapshot `backup-account` writes (account rows with the password hash blanked, machine and profile photos, and a manifest with each file's size and SHA-256), built in a private work folder under `data/archive-work/` that is deleted once sent.

`POST /api/account-archive/preview` checks an uploaded archive and returns its workout, cardio, check-in, custom exercise and photo totals beside the account's current ones, changing nothing. `POST /api/account-archive/restore` replaces the signed-in account's training data with the archive's. The upload is treated as untrusted: only the expected file names are unpacked, within size and file-count limits, and every file must match the manifest. The database is opened read-only with SQLite's defensive settings and may contain only plain tables and indexes with names this app knows. An archive from an older release is migrated on a private copy in a separate `alembic` process; one from a newer release is refused. Rows are copied as values under the signed-in account; the account itself, sign-ins, video rows and server tables are left alone, and personal records are rebuilt. Every restored row must fall under its table's ownership rule and every reference must point at the account's own rows, so an archive cannot reach another account; one that collides with another account's rows on this server is refused. Photos are re-encoded under new names. Friends' reactions and comments on workouts the archive still contains survive; those on workouts it removes go. The account's limits apply to the archive (admins are exempt).

A restore never makes an account share more than it did just before: each choice in `profile_sharing` ends at the narrower of today's and the archive's (`narrower_sharing`), so a profile made private or friends-only since the backup stays that way. An account without a row counts as private. The narrowed choices are always written, so odd values in a crafted archive are never read back as on. The preview says when the archive shared something that is now kept private (`sharing_kept`) and when the account will share less than now (`sharing_reduced`), and the confirmation then has one line about it. Friendships, blocks, reactions, notices and device registrations are not in an archive and stay as they are. A new sharing column must be a yes or no in `SharingChoices`, which `backend/tests/test_archive_sharing.py` checks.

A restore runs in one transaction after taking a server-side snapshot labelled **Before restore**; the two newest are kept and appear in `list-backups`. Each account runs one archive operation at a time. The app reloads once after a restore so splits, blocks, layout and preferences are read again. A restore also starts a new tip generation, committed with the restored rows: every device adopts the restored tips, so tip changes a device made offline and had not yet synced are lost. Test with `backend/tests/test_account_archive.py`, `backend/tests/test_archive_sharing.py` and `frontend/src/AccountArchivePanel.test.tsx`.

One commit saves everything a restore changes: the rows, the personal records worked out from them, the revision that tells other devices to reload, and the end of safety backups older than the two newest. A restore refused at any step changes nothing. Its safety backup is listed by that same commit too, so failed attempts never push out the copy from before an earlier restore. Replaced photos and old backups lose their files only after the commit.

Other devices can save until the restore holds the write lock. The safety snapshot is therefore made last, after the photos are prepared, and checked again under the lock: if any save reached the database since (`PRAGMA data_version`), the account's rows are compared with the snapshot in every table and column the restore replaces. When they differ, the lock is given back and a new snapshot taken, up to five times. After that the restore is refused (409, `account_changed`) with nothing changed, so a save the server accepted is always in the account or in the **Before restore** snapshot. Other accounts' saves do not count. Comments and reactions are not part of any snapshot.

## Hidden account limits

Limits stop one account from bloating the server. They sit far above real use (a six-year log peaks at 55 sets and 9 exercises in one workout), and people are never told they exist: anything over a limit gets a plain "couldn't be saved" message, and the server log records which limit was hit. The exception is the photo upload size, which people are told ("Photos can be up to 5 MB."). The app also shrinks photos before uploading them (to 1,800 px on the long side, as JPEG), so phone photos fit easily. Adjust them under **Settings → Help & about → Admin console → Server → Account limits**; changes apply immediately.

| Limit                           | Default                        | Applies to                  |
| ------------------------------- | ------------------------------ | --------------------------- |
| Workouts, cardio sessions       | 5,000 each                     | each account, except admins |
| Custom exercises                | 100                            | each account, except admins |
| Machine photos                  | 25                             | each account, except admins |
| Changes per minute              | 60                             | each account, except admins |
| Exercises / sets in one workout | 20 / 100                       | everyone                    |
| Workout / exercise / set note   | 2,000 / 1,000 / 500 characters | everyone                    |
| Photo upload size               | 5 MB (shown to people)         | everyone                    |

CSV imports follow the same limits and save nothing if any is exceeded. A workout saved before a limit was lowered can still be edited, but not grown. A session logged with the web's cardio form is sent as a workout and keeps that form's note length of 2,000 characters.

## User review and follow-up work

The [13 October 2026 user review](reviews/2026-10-13/USER-REVIEW.md) records the
reviewed revision, sample-data evidence, prioritized findings and feature roadmap.
Use [GitHub issue #29](https://github.com/ejbolts/Gym-video-logger/issues/29) as its
tracking index; each P1 finding has a separate issue. Recheck historical findings
against the current code before starting new work.

## Training splits

`GET /api/training-split` returns the signed-in account's saved split or `null`.
`PUT /api/training-split` saves a name, enabled flag, start date and 1–28 ordered steps;
each step has an account-owned `workout_type_id`, or `null` for rest. At least one step
must be a workout. Enabled splits require active types. The JSON is stored in the account's
`training_split` key in `user_settings` and is included in account backups without a schema migration.

Each step is one calendar day. The index is days since the start date modulo cycle length;
logging or skipping sessions does not advance it. Before the start, Home shows the first
scheduled day and its date. `GET /api/dashboard?on_date=YYYY-MM-DD` uses the client's local
calendar date; callers that omit it keep the server-date default. The visible app rechecks
after local midnight even when the training revision has not changed.

Saving a split changes the account's training revision so other devices refresh. Disabled
or absent splits use the existing muscle-frequency recommendations. A type removed after
saving produces an update-split state rather than substituting a different workout. Custom
recommendations carry the account-owned type metadata, and previous-session templates match
the custom type ID as well as the compatibility category.

**Skip.** Home's Up next card shows **Skip** while it shows a split day, unless the split has no other workout day. Skip calls `PUT /api/training-split/position?on_date=YYYY-MM-DD` with the next workout step (rest days are passed over); its Undo toast calls it again with the previous step. A workout-following split waits on a day off and never skips a planned rest, so the server ignores the `rest_saved` older apps send and always reads it as false; those apps skip the next planned rest in their previews when it is set. Each call saves a shift (from a date, the split stands at a step) in the `training_split_shifts` account setting, one per date, together with the start date, schedule and steps it was made for. A split saved with a different start date, schedule or day order ignores its shifts; renaming or editing exercises keeps them. A By date split counts each day from its latest shift on or before it, so missed days before a shift keep their original plan. A workout-following split's replay jumps to a shift's step at the start of its day, which is tomorrow when today's workout is already logged. The read returns the latest `shift`, which `splitStepOnDate` uses for By date previews; older apps ignore it and preview from the start date until they update. The schedule dialog (**Use split** / **Change schedule**) asks only for a start date and saves the split as following logged workouts; existing By date splits keep working until that dialog saves them. The progression field and calendar handling stay in the API for them. Test with `backend/tests/test_training_split_shift.py` and `frontend/src/AppSplitSkip.test.tsx`.

**Skip shows at once**, in both apps, and is saved behind it. `splitPlaceOn` (`splitSkip.ts`) works out where the split stands after the move, and `upNextOnStep` (`upNextToday.ts`) names that day as the server's `split_recommendation` does: `splitPlaceCases.json` checks both, with `backend/tests/test_split_place_cases.py`, so change the rule and its cases on both sides together. The dashboard sends the split's own days as `split_routine_days`, so the next day comes with its exercises; without them (a server before 1.5.0) it starts from its workout type until the server has answered. `createSplitMoves` (`splitMoves.ts`) shows that day over the last dashboard, saves one move at a time, and leaves out those a later tap replaced, which is safe because a move names its step. The answer carries the new `recommendation`, which replaces the one worked out on the device; the rest of the data is then read once, quietly. When a save fails, or without a connection, Home shows the last saved day and says that the skip wasn't saved, and why. A second Skip within half a second counts as a double tap. Nothing is kept to send later. Test with `frontend/src/splitMoves.test.ts`, `splitSkip.test.ts`, `AppSplitSkip.test.tsx` and `mobile/src/features/home/home.test.tsx`.

**Done.** The recommendation is the server's, so it can still name a workout that is already done. `upNextDone.ts` finds that out from what the device knows: Home's card then says **Done today** (or the day it was done) with **Start another workout**, and the Start menu leaves out Up next. A split that follows workouts, or no split, is done by a workout the server has not counted yet, and the card says the next one shows once it has synced. On such a split the day is done only if the server will name another one: `followSplit` in `trainingSplit.ts` counts the waiting workouts as the server's `follow_progress` does, so the other half of today's mixed day leaves the next day to do. `splitFollowCases.json` checks both, with `backend/tests/test_split_follow_cases.py`: change the rule and its cases on both sides together. A By date split's day is done once every planned type is logged on it, until midnight. A workout the server refuses does not count. `FinishWaitingNote.tsx` says in the finish pop-up why Share and Resume workout are off without a connection. Test with `frontend/src/upNextDone.test.ts` and `frontend/src/AppUpNextDone.test.tsx`.

**Several workouts on one day** count in a workout-following split by start time, those without one first, because when they were done is unknown. That order can lead the split past the day's own work: with Upper at 17:00 and a run without a time, Upper, Cardio, Lower goes to Cardio, then round to Upper, and names Cardio again. So when the next day would have the types of a day just done, `_do_day` (`training_split.py`) and `doDay` (`trainingSplit.ts`) try the same workouts in every order. Of the orders that take the split fewer days on, one that doesn't name a day just done comes first, then the shortest. A day with more than four workouts always counts by start time. The order of the lists (`workout_order.py`) isn't used here: by it, a run entered after Upper would send Cardio, Upper, Lower back to Upper. This holds from the day in the `split_any_order_from` server setting. Each server stores it once, at its first start with this rule, as the first day no member is in yet, so no earlier day, split or missed day changes. The split's answer has it as `any_order_from`; while that is missing (an older server, or a dashboard saved before the update), the app counts by start time only.

**Start** (`AppTabBar.tsx`) offers three choices: Cardio, Up next and Empty. Home's default section order (`HOME_SECTIONS`, and `HomeSection` on the server) leads with the next workout, then the profile; a saved layout keeps its own order.

Tapping today (when a split is on) or a later day without a workout, in Home's week strip or the Training calendar, opens `PlannedDaySheet.tsx`. `plannedDay.ts` reads the day's plan from the same split preview the calendar outlines (`splitPreview` now also returns each day's `step`), and the routine day at that step, when its type still matches, supplies the exercises. `splitDayTemplate` in `upNext.ts` builds the template exactly as Up next does: the routine day, then the type's saved exercises, then the last session of the type. Today's plan offers **Start** and **Empty**; a rest day today offers the next training day instead. A later day is read-only with **Start now**, which starts that day's workout today, so no workout is ever dated ahead. A past day the split marks missed (`missed_days`, for both kinds of split) opens the same sheet through `missedDayOn`, with **Log** and **Empty**: the workout is dated that day and starts from that day's exercises, or its type's last session before it. Each missed day names its split `step`, so two days of one type are told apart; a server before 1.5.0 leaves it out, and the app then uses the step only when it is certain. Other past days still ask whether to log a workout on that date. In the calendar's day sheet, a logged workout's row opens its session card (on Training, on its page) and **Edit workout** opens the editor. On Training, types switched off in the calendar legend also leave the session list and its week totals.

A workout logged after its day saves no clock times and no duration (`usesLiveClock` in `workoutResume.ts`): the running clock doesn't count when the workout was started after the day it is dated, except within six hours of that day's midnight. A time the person sets, logged cardio and minutes already saved before a resume still count. Until the person sets a time, no rest counts down there and it can't be paused. Changing the date of a workout the clock was timing to an earlier day therefore drops its minutes; changing it back brings them back. In the queue of finished workouts such an entry holds one minute and `pendingSave.durationUnknown`, because releases before 1.5.0 drop an entry without whole minutes; reading the queue turns it back into no duration.

## Body measurements

`POST /api/body-measurements` saves the check-in for `measurement_date`, replacing that date's values. Sending the values the date already holds changes nothing: the saved check-in is returned without rebuilding personal records or moving the training revision, so a repeated save costs the server nothing and does not make other devices reload. Both apps queue check-ins on the device and send each until the server answers; the queue's rules are shared in `bodyMeasurementQueue.ts`, used by the web's `bodyMeasurementStore.ts` and the app's `bodyCheckInQueue.ts`. A save can reach the server without its answer reaching the device, so on the web a check-in the server already holds stops waiting: whenever the check-in history is read, and before a send that follows an attempt with no answer (`checkInSync.ts`). After attempts in a row with no answer, the web's automatic sends wait 15, 30 and then 60 seconds; a new check-in, **Retry sync**, returning to the app and reconnecting send at once. The app's queue does neither yet (`mobile/PARITY.md`). The server takes any weight up to 500 kg; the web first asks about one that is unlikely beside the check-in nearest to its day (`weighInCheck.ts`, which also decides when a check-in reaches the weight goal, and says nothing when the weight is low, far past the goal or was lost fast). On Home, a later answer from the server fills only a weight or body-fat field that has not been touched since its last save, so saving always stores what is on the screen. A weight change in Body's history, on Home and in the weekly review is green only when it went towards the goal in force that day; one rule decides it, in `bodyMeasurementHistory.ts`. Coming back to a range counts, falling out on its other side does not. A loss that "Goal reached" stays quiet about is never green either: to a low weight, far past the target or a fast one (`safeLoss`). Test with `backend/tests/test_body_measurements.py` and, in `frontend/src`, `bodyMeasurementStore.test.ts`, `weighInCheck.test.ts` and `bodyMeasurementHistory.test.ts`.

`GET /api/body-sizes` returns private dated circumference logs, newest first. `PUT /api/body-sizes` replaces the entry for `measurement_date`; omitted fields clear to null, and at least one finite circumference above 0 and up to 300 cm is required. `DELETE /api/body-sizes/{YYYY-MM-DD}` deletes only the signed-in account's entry. Each date is stored in its own `user_settings` row under `body_sizes:YYYY-MM-DD`, included in existing account backups and deletion. Writes change the training revision so other devices refresh Body. No schema migration is required. The UI converts inches to canonical cm and does not require a bodyweight record. These logs are excluded from shared profiles.

## Rep ranges and progression targets

A planned exercise in a split day (`/api/routines`) or a workout type (`/api/workout-type-exercises`) accepts an optional `rep_range` of `{min, max}` (1–100, `min` no more than `max`); cardio exercises ignore it. It is stored in the same `user_settings` JSON as the plan, so no migration is needed, and it is copied with shared splits and returned with the day's planned exercises on the dashboard. Saves replace the whole plan, so `rep_range` is registered under `routine_movement` in `FIELDS_ADDED_IN`: an older app that omits it keeps the stored range for an exercise in the same position, while an explicit value, including `null`, is always taken.

A workout started from the plan carries each exercise's range in the active draft (`repRange`). The logger shows one target line per exercise from `frontend/src/repProgression.ts`, using double progression on the exercise's last session with working sets (the pinned machine's when it has one; a session cut short to warm-ups is skipped): warm-ups are ignored, the sets at the heaviest weight decide, and once all of them reach `max` the line suggests the next weight (2.5 kg, or 5 lb for pound users); otherwise it says to stay at the weight. When the workout starts, working and drop sets the plan left without a weight are pre-filled as unticked suggestions (`withTargetWeight` in `lastSessionSet.ts`). A set takes the target weight when its matching set last time (the same kind in the same position, or the last of that kind when the plan has more) was at that day's heaviest weight, or when there is none. A lighter one, such as a back-off set, a drop set or a set on the way up to the top one, keeps its own last weight and reps: 40, 35 and 35 kg come back as 40, 35 and 35. Warm-ups and weights the plan set are left alone. Test with `backend/tests/test_rep_ranges.py`, `frontend/src/repProgression.test.ts`, `frontend/src/backOffSets.test.ts` and `frontend/src/AppRepTarget.test.tsx`.

Each suggested strength set in the active draft remembers the weight and reps it started with as `suggested: {weight_kg, reps}`, whether the row came from the plan, the last session, a machine's session or a swap; a set added by hand takes the `suggested` of the set it copies. Logging or correcting a set passes its weight on to the next set, while that one is still an untouched suggestion, only when both were suggested the same weight, and its reps only when those were the same too (`suggestNextSetFromLoggedSet` in `workoutSets.ts`). So 2.5 kg more on the first of three equal sets reaches all three as they are ticked, a back-off set keeps its own numbers, and planned reps of 10, 6 and 6 stay as planned. A set whose suggested weight was emptied, as after a change of machine, takes the first weight entered. A set without `suggested`, from an older release or a resumed workout, takes the logged set's numbers as before. The field syncs with the draft, needs nothing from the server and is never part of the saved workout.

A start fills its rows from the history loaded so far. When the server takes longer than 4 seconds, that is this device's older saved copy, and the newer history arrives while the workout is open. `refillStart` (`frontend/src/startRefill.ts`) then fills the rows again for every exercise the start brought in whose rows nobody has changed, so they agree with the target line above them. An exercise with a changed, added, removed or ticked set, a swapped exercise, one added by hand and a workout restored from its draft keep their rows. While a field of an exercise has the focus, that exercise waits, its rows and its target line alike (`frontend/src/useExerciseInHand.ts`). Both follow together when the focus leaves the exercise and the tap that took it away is over; if something was typed, the rows stay as typed.

### Partial and assisted reps

A set records `partial_reps` and `assisted_reps` (optional whole numbers, 0–10,000) beside `reps`, which stays the set's full reps. Volume, estimated 1RM, personal records, rep targets and weekly set counts read `reps` only, so the extra reps change none of them. Every strength exercise offers the two fields once the account turns on `extra_reps_enabled` in its training preferences (`PUT /api/training-preferences`; omitting the field keeps the saved value). Until an account saves that preference, it reads as on if any of its exercises has the per-exercise `extra_reps_enabled` that 1.4 set with `PATCH /api/exercises/{id}`. That exercise field stays for apps on 1.4 and earlier, which still read and set it per exercise (strength exercises only; cardio is refused with 422); it follows an exercise through a merge and is hidden from friends viewing a shared workout, who still see the reps each set recorded. Turning the preference off keeps saved values, and both apps keep showing the fields on a set that already has some.

The rules live in `frontend/src/extraReps.ts`, shared with the mobile app. Entering either count makes a suggested set this workout's own, as entering reps does, and new or suggested sets never copy last time's counts. A set logged with only partial or assisted reps saves `reps` as 0, so every app, including releases that predate these fields, reads it as a logged set; it counts as a working set with no volume and no record. Both fields are registered under `set` in `FIELDS_ADDED_IN`: an older app's full-replace save keeps the stored values for a set in the same position of the same exercise, while a save that sends a field, including `null`, is always taken. The apps therefore send both fields with every set. The workout CSV carries them in `Partial reps` and `Assisted reps`, written after the older columns; a file without those columns still matches the sets it was exported from. Test with `backend/tests/test_extra_reps.py`, `frontend/src/extraReps.test.ts`, `frontend/src/AppExtraReps.test.tsx` and `mobile/src/features/workout/extraReps.test.tsx`.

## Saved and shared routines

`/api/routines` stores up to 20 account-owned routines, with 1–28 workout/rest days,
planned exercises and sets. Each routine has its own `routine:<uuid>` user-setting row,
so existing account backups and deletion include it without a schema migration. A routine
contains planned fields only; capturing a split omits workout/set notes, body weight,
photos, credentials and incomplete performance. Limits are 200 exercises and 1000 sets
per routine, with 20 exercises per day and 50 sets per exercise.

`/api/routines/profile/{user_id}` lists every saved routine, enabled or not, and uses the
existing profile audience, friendship, block and disabled-account checks; profile sharing
is the only visibility control. An account whose schedule predates the split library also
shows that cycle as `current-split`, without exercises. Copying through that profile
rechecks access, maps exercises and types into the recipient's account, and creates an
independent routine; it never copies workout history or activates a schedule. Deleting a
split does not remove copies already saved by others. `shared` is always `true` in
responses; saves from older apps that still send `false` are accepted and ignored.

`POST /api/routines/{id}/use` accepts a start date and replaces the active split.
The unified **Your splits** page lists all owned copies, including private imports, with
the active plan's week/calendar preview and inline templates. After copying, **View my splits**
navigates to that copy and opens its card. The own profile links to this page from its
consistency header; other profiles show their saved plans. **Edit split** buttons open the active
split's editor directly. The editor's **Use this split** sends `schedule` with the same
create/save request, so a split is saved and activated together; it starts on only when no split
is active, and saving without it leaves the active split alone. Leaving the editor by any way
asks **Discard changes?** first when saving would change something (`splitChanged`), including
when another screen opens by itself, such as a workout that was waiting for Home's figures.
While the split is being saved, a screen that opens by itself waits (`openUninvited` in
`App.tsx`): it opens once the editor has closed, and a save that fails leaves the editor as it
was. A tap on another screen opens it at once. If the save then fails, a message offers the
editor again as it was typed, and a workout that was waiting to start stays away. A waiting
workout treats a saved workout's editor the same way, and also lets a popup open over it be
finished first (`popupsClosed.ts`).
Importing does not activate a split automatically. Templates remain disabled while a saved plan
matches their ordered workout/rest days. Each saved split other than the active one has a delete button.
Recommendations include that day's planned movements; the logger prefills them as
unchecked suggestions. On a rest day the recommendation also carries `next_training_day`, the
cycle's next training day (with its routine day), which **Start > Up next** starts instead; Up
next is hidden when there is none. Editing an active routine updates its schedule while preserving
the start date, unless a schedule change is explicitly included in the same atomic save.
Editing the schedule directly clears its routine link; deleting the
routine keeps the schedule and restores history-based suggestions. Mutations invalidate
the account's training revision. Test with `backend/tests/test_routines.py` and the
frontend `RoutinePanel` and workout recovery tests.

## Renaming and hiding exercises

`PATCH /api/exercises/{id}` accepts an optional `name`, `equipment` (null clears it), `muscle_set_credits` and `hidden`. Only custom exercises can be renamed or have their equipment or muscles changed (`422` otherwise); the app's **Edit** option sends only the name and equipment that changed. a name that matches another of the account's exercises after canonical spelling and case folding is refused with `409`. Workouts, records, photos and routines reference the exercise by ID, so they follow a rename. Any exercise can be hidden. Hidden IDs are stored as a JSON list in the account's `hidden_exercises` setting, so they are per account, included in backups and need no migration; `GET /api/exercises` reports `hidden` on each exercise. The app leaves hidden exercises out of the workout picker, swap alternatives and split exercise search, and shows them in the exercise library only under the **Hidden** pill. History, progress and personal records are unaffected. Both changes bump the training revision. Older app versions ignore the new field and keep listing hidden exercises. Test with `backend/tests/test_exercise_edit.py` and `frontend/src/ExerciseLibrary.test.tsx`.

## Exercise merges

Exercise merges use `POST /api/exercises/{source_id}/merge` with `target_exercise_id`.
Both exercises must belong to the signed-in account, the source must be custom and their
kinds, equipment categories and complete configured muscle-group lists must match.
Muscle matching includes partial credits even when weekly partial counting is disabled;
credit factors and muscle order do not need to match. Equipment spelling aliases follow
the library's categories (for example, DB and Dumbbell). The merge dialog lists exercises
that do not yet match as **Needs changes** and shows the differences; **Change** sends
`PATCH /api/exercises/{id}` with the destination's `equipment` and `muscle_set_credits`,
which only a custom exercise accepts, after which the merge passes the same checks.
Cardio exercises have no muscle credits to change. The transaction transfers
movements, machine photos and saved routine
references, retains the destination's muscle credits and existing defaults, and rebuilds
records against the combined history. Photo-specific presets move with their photos;
an existing destination weight mapping wins because separate reference scales cannot be
combined safely. Account-local `exercise_merge:` settings flatten old IDs to the destination
and are included in account backups. The catalogue's `merged_from_ids` restores old local
drafts; workout/cardio saves and stale routine editors also resolve those IDs. Import undo
keeps destinations referenced by merges.

A merge can bring two entries of one exercise together in a workout, a split day or a workout
type (`backend/app/repeated_exercises.py`). They become one when one entry can hold everything of
both: the sets follow each other at the place of the first and keep their ids, with the notes,
machines and machine settings of both. A superset of only those two ends. Saving a workout does
the same, so a workout that was open during the merge can be saved. Otherwise the two stay, and
the workout saves with both: a set without a machine beside a machine (apps would give it one), a
machine setting with two values, two supersets with other exercises, more than 100 sets, notes over the account's limit for one exercise, planned sets with
different rep ranges, and always cardio. Every cardio entry is a session of its own: climb, the
longest run, pace and zone are per session, so joining two would change records, borders and
badges. A workout that an earlier release left with an exercise twice stays as it is until it is
edited and saved.

Apps save a workout as a whole and don't say which entry is which. `entries_before` compares the
save with the stored workout before replacing it and reads the change that keeps, in this order,
the most entries exactly as they were, the most notes and sets, the old order, and the most single
values. The cardio session moves along with its entry, with its id and the numbers typed on it, and
so do set fields that an older app leaves out. Two readings can be equally likely, such as one of
two runs without notes deleted and the other corrected to be like it.
Test with `backend/tests/test_same_entry.py`, `backend/tests/test_exercise_merge.py`,
`backend/tests/test_repeated_exercises.py`,
`backend/tests/test_merge_keeps_history.py` (generated histories),
`ExerciseMergeDialog.test.tsx` and workout recovery tests.

**A workout whose exercise is gone.** Import undo keeps every exercise of the live draft the
server holds, so only a workout the server hasn't received yet can lose one. Each movement of the
active draft therefore carries `exercise`: its id and the fields of `POST /api/exercises`. It is
optional, the server stores it unread, and it counts only while its id is the movement's
`exerciseId`, as an older release can swap the exercise and leave it behind.
`frontend/src/missingExercises.ts` reads the exercises from the server (never a saved copy), takes
the account's exercise of the same name and kind or creates it, and swaps the id. The server
refuses a taken name with `409`, so repeating it can't make a second one. `WorkoutRecovery.tsx`
runs it for the live workout and offers another exercise or discarding for the rest;
`useFinishedWorkoutQueue.ts` runs it once for a finished workout refused with `422`.

Exercise names map to standard exercises in two tiers. A name that can only mean one standard
exercise, such as Military Press or Barbell Shoulder Press for Overhead Press, belongs in the
server's `EXERCISE_ALIAS_GROUPS` (`backend/app/exercise_aliases.py`): imports, new exercises,
lift comparisons and the strength borders and badges all treat it as that exercise, and the
borders' `LIFT_NAMES` list standard names only. A name that may mean several, such as a plain
Shoulder Press (barbell, dumbbell or machine), is a synonym in
`frontend/src/exerciseNameSynonyms.ts` instead: the merge suggestions and an import's mapping
choices offer the matching standard exercises, and the user decides.

Merge suggestions (`frontend/src/exerciseMergeSuggestions.ts`) score how closely a custom
exercise's name matches each standard exercise, from 0 to 1. Names are compared word by word
after expanding shorthand (DB, RDL, OHP), singular forms, joined words (benchpress) and the
synonyms above; extra words lower the score instead of ruling a match out, and a one-letter
typo still counts. Equipment named in the custom name rules out other variants, its equipment
setting counts as one more word, and a match that shares neither a muscle nor the muscle group
is marked down. A name in a standard exercise's `alternative_names` (the server's
`EXERCISE_ALIAS_GROUPS`) is a certain match. The merge dialog lists matches of 0.6
or more under **Suggested** until a search is typed, and a custom exercise's page shows its
best match of 0.8 or more with a shortcut into the merge. **Not the same** hides that
suggestion on the device (`gym-logger-dismissed-merge-suggestions`). Test with
`exerciseMergeSuggestions.test.ts` and `ExerciseMergeNudge.test.tsx`.

## Searching sessions

The search button at the head of **Training > Sessions** finds past workouts with `GET /api/workout-search?q=…&page=…` (`backend/app/workout_search.py`): the signed-in account's own workouts, newest first, ten to a page. Every word must be in the workout's name and notes together, or in one exercise's name together with one of its notes: its own or that of one of its sets, but not spread over two notes. An exercise is also found by an alternative name that has every word, and an unnamed import is found by its type, the name the app shows for it. Cardio logged outside a workout, and exercise names as they were before a rename, are not searched.

- The names and notes are read and compared in Python, without case or accents, because SQLite's `LIKE` only ignores the case of A to Z. `%`, `_` and `\` are therefore ordinary characters. The read uses the existing indexes and takes about 30 ms of processor time for 1,650 workouts, and 60 to 70 ms with several thousand notes. Fewer than two letters find nothing, and an account can search 120 times a minute. All its queries run in `one_moment`, so a search during an import answers as before or after it.
- `frontend/src/workoutSearch.ts` marks the words, and applies the same rule to the workouts already loaded when the server cannot be reached; the screen then says that only those were searched. Change both rules together.
- A result opens in its week of the session list, with the same cards. A session that is loaded opens at once, also when its week starts before the first loaded day (`loadedDays` in `frontend/src/historyWindow.ts`): the rest of the week is then read, and until it is here the week shows no totals and says why. Opening the editor or an exercise from there puts the search away, and Back to that history entry brings it back with its words (`frontend/src/useSessionSearch.ts`); it is never kept for another account.

Test with `backend/tests/test_workout_search.py`, `frontend/src/workoutSearch.test.ts`, `frontend/src/historyWindow.test.ts`, `frontend/src/SessionSearch.test.tsx`, `frontend/src/useSessionSearch.test.tsx` and `frontend/src/AppSessionSearch.test.tsx`.

## Checks

While developing, run the tests for the behaviour you changed. From the repository root,
after activating the virtual environment:

```powershell
python -m pytest backend/tests/test_workout_types.py -x
ruff check backend/tests/test_workout_types.py
```

pytest imports `app` from the checkout it runs in (`pythonpath` in `pyproject.toml`), so a
virtual environment shared between Git worktrees needs no `PYTHONPATH`. `conftest.py` stops
the run if another checkout's `app` would be imported instead.

From `frontend/`, use a focused watch or a one-off selection:

```sh
npm run test:watch -- src/WeightInput.test.tsx
npm run test:related -- src/weightUnits.ts
npm run test:changed -- origin/main
```

`test:changed` without a reference covers uncommitted changes; with `origin/main` it
covers the feature branch's changes. Related-test selection follows static imports, so
include relevant integration tests yourself when the relationship is indirect. On Windows,
use the actual worktree directory rather than a junction alias if Vite cannot resolve files.

Check formatting/lint for edited files and exercise changed UI behaviour with isolated
sample data. New and changed tests must pass locally before pushing. Leave the full suites
to CI: run one locally only when changing its test infrastructure or configuration, or to
rerun the specific tests behind a CI failure. Do not rerun unrelated passing checks after
every small edit. Documentation-only changes need documentation checks, not application suites.

The GitHub **Checks** workflow selects checks for feature PRs, including
stacked PRs, from the changed files in the exact tested merge commit:

- Plain stylesheets directly under `frontend/src/` get CSS formatting checks and the
  production build, including TypeScript. A padding-only PR skips ESLint and Vitest.
- Changes confined to top-level frontend test files or TypeScript modules with a changed
  same-name test run Vitest against the tested merge's first parent. This runs changed
  tests and suites that import the changed modules. Plain stylesheets can accompany them.
  These PRs also run frontend formatting, lint and the production build.
- Other frontend changes, including removed files, configuration and modules without a
  matching changed test, run the full frontend checks. Changes under `backend/` or to
  `pyproject.toml` or `alembic.ini` run the full backend checks.
- Backend route, schema, model and frontend-serving modules, plus
  `frontend/src/api.ts` and `frontend/src/types.ts`, run both suites. The detector's
  tests guard the route-module mapping when new API routers are added.
- Changes under `mobile/` run only **Mobile checks**: the mobile typecheck, lint and
  Jest tests. Frontend files the mobile app imports, directly or through each other, also
  run them: the detector follows `mobile/`'s relative imports in the tested checkout
  (`mobile_shared_files`), and its tests check that those files import no packages.
- CI, deployment, shared configuration and unknown paths run every suite.
- Changes confined to `docs/`, the README, contributor/agent instructions or license
  files need no application suite on feature PRs.
- PRs into `main`, pushes to `develop` and manual dispatch always run every suite. The
  `develop` run tests the result of each merge, because a PR can pass against an older
  `develop`; a newer merge cancels the run before it. Pushes to `main` run none: the release
  PR has already tested the same tree.

The job names **Frontend checks**, **Backend checks** and **Mobile checks** remain
present. An unaffected job reports success without checking out code, installing
dependencies or running its suite. Detection failure, cancellation or invalid output
fails every job. Labels do not control selection, and the workflow is never suppressed
by path filters. Detection uses a depth-two checkout and a NUL-delimited Git diff,
including both paths of renames, without the file-count limits of API/path filtering.

Test the detector and the actual shell gates without application dependencies:

```sh
python -m unittest discover -s .github/scripts -p 'test_*.py'
ruff format --check .github/scripts
ruff check .github/scripts
```

The workflow caches dependencies and cancels superseded runs. Before merging, require
both check jobs to pass for the current PR revision. An explicit not-needed result is
valid; a pending or failed job is not. Workflow changes do not alter branch protection
or authorise a merge or deployment. The separate **Dependency security** workflow audits installed Python packages and the frontend's npm lockfile daily on `main`, and on PRs that change those dependencies. It is not a required check; see [Security maintenance](SECURITY-MAINTENANCE.md).

CI runs the full verification below. Run it locally only for the exceptions above, from
the repository root:

```powershell
ruff format --check backend .github/scripts
ruff check backend .github/scripts
python -m pytest -n auto --durations=10
Set-Location frontend; npm run format:check; npm run lint; npm run build; npm test
```

Use `ruff format backend` and `npm run format` to apply formatting. Use `npm ci` from
`frontend/` for a clean install of the committed dependency lockfile. After intentionally
changing dependencies or package scripts, update and commit `package-lock.json` with
`npm install --package-lock-only`.

Backend tests ignore the checkout's `.env` and inherited `GYM_` deployment settings.
Each run uses its own short `gym-tests-` directory in the operating system's temporary
directory for SQLite, temporary files, uploads and credentials, outside Git. An explicit
pytest `--basetemp` is still respected. CI runs the suite in parallel with pytest-xdist
(`-n auto`), and each worker process gets its own directory and database, so tests must not
depend on another test's data or order. The schema is created once per process; rows are cleared between tests in
foreign-key order, with real commits and connections retained for scheduler and
concurrent-request tests.

Ordinary API fixtures pre-create accounts with a real cached password hash and a
real server-side session. Tests marked `auth_flow` (including the auth and account
management suites) create their fixture accounts through real registration and login.
Use that marker for tests whose purpose includes those authentication flows; explicit
calls to registration/login and password hashing always use the real implementation.

## Training together

A train-together **session** links two to four friends' live workouts so either phone can log
for either person (`backend/app/train_together.py`, routes under `/api/train-together`). Each
stint in a session is its own attendance row (`train_together_members`), so a rejoin starts a
new one, and an account has at most one open attendance (a partial unique index). A session
ends when fewer than two members remain, after 12 hours, or, while only its creator is in it,
when the creator's last code expires. Finishing or discarding the workout an attendance belongs
to, unfriending or blocking a partner, and deleting or disabling your account all leave the
session. Lapsed sessions and codes are ended lazily, when next read or written, and are recorded
as ending at the time they lapsed. Deleting the account that started a session clears its
`created_by` (the API then sends `null`); the session and everyone else's attendance stay.

**Invites.** `POST /api/train-together/invite` returns a 128-bit random token, stored only as a
hash, valid for five minutes and usable once; a new one cancels the creator's unused code. The
QR code and share link are `<origin>/#train=<token>`. `POST /api/train-together/join` is the
consent: the joiner becomes a member at once, provided they have an accepted friendship with
every current member and no block either way. Profile visibility does not matter for joining.
Admission takes SQLite's write lock first and claims the code with a conditional update, so two
scans of one code, two arrivals for the last place or one account joining two sessions are
decided one at a time; any refusal rolls the claim back. An unknown, used, expired or malformed
code (whatever its length) says only that it has expired.

**Joining over an unfinished edit.** On the web a session opens in place of whatever is on screen.
While the editor of a saved workout holds changes, being saved or not, the join goes through but
the session waits (`trainJoinWaiting` in `App.tsx`): it opens once the edit is saved or discarded,
and a save that fails or asks something shows the editor again. A popup open over the editor, such
as the one for the workout's name or an exercise's note, keeps what is typed there to itself, so
the session waits for it as well (`popupsClosed.ts`).

**Partner writes.** Each member keeps their own live draft (`active_workout_sync`). A partner's
edit, `PUT /api/train-together/members/{user_id}/workout` with `{revision, base, draft}`, runs
the same `change_draft` three-way merge on the owner's row that another of the owner's devices
would. The owner's apps, of any version, receive it through their ordinary draft sync, two
people editing at once merge like two devices, and nothing new is stored inside the draft. A
partner may change only `movements` and the activity times (`updatedAt`, `lastActiveAt`,
`inactiveFinishAt`). Checked against the owner's stored draft, never the caller's base, a
partner may add only the owner's own exercises, may not change which exercise an existing
movement is and may not bring in a machine photo the workout does not already use. Every set
must carry `completed` and `notes`, as the owner's apps require. The server refuses a change
without a `base` or `draft`, with `replace` or `autoSave`, to any other field, or for another
workout session (`422 train_change_not_allowed`). A merge that would leave the same exercise in
the workout twice answers `conflict: true` with the stored copy. A request without an answer may
have arrived, so the app repeats it as it was before it sends anything corrected since. Every read and write checks
again that both accounts are active members of the same session and still friends, including
after the write and before the answer: if access ended meanwhile, the answer is `404` with no
draft. A session read that finds a member the caller is no longer friends with ends the
caller's attendance (`unfriended`) instead of showing them, and names the creator
(`created_by`) only while they are a partner in the session.

**Why a session ended.** For ten minutes after an attendance ends, the read's `ended` says why
(`left`, `finished`, `discarded`, `expired` or `unfriended`) and whose action it was. Blocks and
unfriending stay silent: only the person who acted sees `unfriended`; to everyone else the same
ending reads as `left`, by the person who left, exactly as if they had pressed Leave.

**Auto-save after a partner's edit.** The server saves only the finished workout the owner's
app prepared for exactly the stored revision (`autoSave`), and never builds one itself. A
partner's edit makes a new revision, so the prepared copy is cleared until the owner's app next
syncs an edit of its own. Until then the workout stays in progress rather than saving itself,
and the owner is asked to finish it when they open the app.

**Saved workouts.** Saving a workout from a session's draft (by the app or by auto-save) links it
to the newest attendance with that draft, in the same transaction as the save, never through the
workout's own fields, so the full-replace workout save is unchanged. A repeated finish repairs a
missing link, and a workout saved after its session ended still links. `TrainingWorkoutRead`
carries `trained_with` (the viewer and the members they may see) and `trained_with_count`
(everyone whose attendance overlapped), on every path that returns a workout. Because the list
depends on what the viewer may see, blocking, unblocking, removing a friend, changing profile
visibility, and disabling or deleting an account refresh the workout cache revision of everyone
who has shared a session with that account, in one statement; an account that has never been
in a session refreshes nobody. Restoring an account archive clears links to
workouts the archive does not have, rather than removing the attendance.

**Badges with a friend who left.** Trained Together and Gym Buddies count the attendances of
friends, which go when a friend deletes their account. Just before that, `keep_former_buddies`
(`backend/app/profile_badges.py`) stores on each friend's own account, in the setting
`former_gym_buddies`, one list of their own workouts for each friend who left: these were all with
the same person. That keeps the badges, their days and the count towards the next tier, and says
nothing about who it was. The listed workouts count as those with any other friend, so deleting
one lowers the count and can still take a badge away, with the warning first. A session whose creator, or whoever used
one of its codes, no longer exists counts as trained together too, which brings back Trained
Together badges lost to accounts deleted before 1.5.0. A restore leaves the setting as it is.

**Hooks and the socket.** The draft, save, friendship and account hooks change the session in
the same transaction as the change that causes them, and notify after it commits.
`{"type": "train_together"}`, with no contents, goes to every window of every member (and anyone
just removed) after a join, a leave, the session ending, and any member's draft changing.
Clients refetch `GET /api/train-together`. Older apps ignore the unknown type.

The shared rules, wording and the partner request loop (`PartnerWorkoutSync`, which replays later
edits after a refused one and applies the newest read once its queue settles) are in
`frontend/src/trainTogether.ts`, which the web and the native app both import.

## App versions and API compatibility

Installed apps can keep an old bundle open for days, so the API must keep working with
releases that are already deployed. The rules for changing it are in `AGENTS.md`;
`backend/app/client_versions.py` holds the mechanisms:

- Every API request sends its `frontend/release.json` version in `X-Relay-Version`. Each
  signed-in session stores the latest one, and **Admin > App versions in use** lists the
  releases seen in the last 30 days (sessions not used since the header existed show as
  _Not reported_).
- The web app also sends the date where the device is, in `X-Relay-Day`, and the server counts
  that member's days, weeks and awards from it (see [Whose day it is](#whose-day-it-is)).
- `MIN_WRITE_CLIENT_VERSION` (default `None`) makes the API refuse saves from older or
  unreported releases with `426 client_outdated`. Reads and `/api/auth/*` stay open. The app
  then shows **Update needed to save**, keeps a finished workout or body check-in queued on
  the device without asking for a review, and sends it once refreshed.
- `FIELDS_ADDED_IN` lists fields added to a full-replace save by the release that introduced
  them. When an older release replaces that record, the stored value is kept rather than reset.
  Workout updates (`PUT /api/workouts/{id}`) apply it to workout, exercise and set fields,
  matching exercises by position and exercise and sets by position.
  Home layout saves preserve registered section settings omitted by older apps. Explicit settings
  are accepted for feature previews before the release coordinator assigns their version.
- An account that has never saved its Home order or hidden cards starts with the cards in neither `DEFAULT_HIDDEN_HOME_SECTIONS` (`frontend/src/homeLayout.ts`) nor its server copy, `DEFAULT_HIDDEN_SECTIONS` (`backend/app/home_layout.py`); keep the two in step. While a card is hidden, `homeSectionFolds` shows its headline in a card that is showing: workout and cardio counts in This week, and the weight trend in the check-in.
- **This week** and the training calendar are two views of one Home card (`WeekCard.tsx` in each app, with shared rules in `weekCard.ts`). Its calendar button switches between them, and each device remembers the last one. Both colour their days with `calendarDayLook.ts`: planned or missed split days faintly, and today's ring in the workout type being logged, already logged or planned (it pulses on the web). The calendar was its own `consistency` card before: `mergedCalendarLayout` puts This week in its place for a Home that showed only the calendar, and the server keeps accepting `consistency` for older apps, adding it back hidden when a newer app's layout leaves it out.
- **Weekly streak:** `week_streak` on the dashboard and on a shared profile's `consistency` counts trained weeks (`backend/app/week_streak.py`), in weeks that begin on the account's own first day. One workout or cardio session trains a week; weigh-ins don't. The eight weeks up to any trained week of a streak may hold two without training, in a row or apart, and a third ends it, so a session every third week doesn't build a streak. The current week never ends a streak, and a session logged late mends it. `weeks` is the open streak, `best` the longest and `this_week` whether the current week is trained. `frontend/src/weekStreak.ts` holds the words and counts a finished workout that is still being sent, once a week. The web shows an open streak from two weeks, with a longer earlier one below it above the calendar, the best one there when none is open, and nothing from a server without the field. The rule is behind the streak's **?** on Home's calendar and the own profile. `current_streak`, in days, is unchanged for installed apps and the native app.
- An update downloaded within a minute of opening the app applies by itself when nothing is
  in progress (see [Detailed app behavior](#detailed-app-behavior)), so most devices move to
  a new release the next time they are opened.

### Whose day it is

Weeks, streaks, awards, "today" and "not in the future" go by the day where the member is.
`backend/app/member_day.py` reads it from `X-Relay-Day` for the length of one request, and server
code asks `member_today()`, never `date.today()` (a test checks this; only the check on a device
clock that is set ahead, in `app_notices.py`, compares with the server's own date).

- A date is believed only within a day of the server's date in UTC, which covers every time zone.
  Otherwise (a phone clock that is further out, older releases, the native app) the server's own
  day counts. For those, set the service's `TZ` to where the members are
  (`deploy/env.production.example`); a new Ubuntu server runs on UTC.
- Work outside a request, such as auto-saving a workout, goes by the server's day.
- Another member's profile goes by the reader's day, like the rest of the reader's screen.
- The day is part of every read's ETag and of the cached award history, so an answer worked out for
  one day is never given for another.
- Two devices of one account, or its owner and a friend abroad, can ask in different days. An award
  is therefore taken back only when training up to the latest day anywhere (`latest_day()`) no
  longer earns it, and until then every device shows it as earned.
  Whatever could take one away looks at that day too: the warning before a delete, the check before
  an edit, and stopping a challenge.
- The streak on another member's profile counts their training up to that day, and ends only once
  the day after it is over for both the reader and the server (`earlier_day()`).

## Switching to real YouTube uploads

Configure one Google
**Web application** OAuth client, its registered callback and a persistent private encryption
key path, then enable real uploads and the appropriate account access in the admin console.
Users connect their own channels in Settings or Video logger. Connections use upload and
read-only permissions, with encrypted per-account credentials and single-use, sign-in-bound
PKCE authorization. Apply migration `0034_youtube_connections` before serving this frontend.

The legacy Desktop app command and shared token are not used for personal connections. Existing
video links remain; unfinished older batches must be uploaded again with a connected channel.
Google's current API reference no longer imposes the old blanket private-only restriction for
unverified projects; check Google's OAuth production, testing and verification requirements.

Server-to-YouTube uploads are resumable and default to `unlisted`; phone-to-server transfers
remain non-resumable. Title and description templates can use `{session_name}`, `{workout_date}`,
`{notes}`, and `{chapters}`. Timestamp links are always saved; chapter text is added only when
the timestamps satisfy common YouTube chapter minimums.

## Configuration

See `.env.example` for all supported variables:

- storage/database paths and upload limits
- starting machine-photo upload limit, 5 MB (`GYM_MAX_PHOTO_SIZE_BYTES`); the admin console overrides it
- frontend upload-concurrency hint
- ffmpeg/ffprobe executable paths
- YouTube OAuth paths, privacy, mock mode, title/description templates
- YouTube processing poll interval and Web Push VAPID/contact settings
- cleanup of original uploads and the stitched video after YouTube confirms success
- start/end trimming for each clip before it is stitched (5 seconds each by default)

By default, the original uploads and stitched output are retained while YouTube is processing, then deleted after YouTube confirms the video is ready. Set `GYM_DELETE_ORIGINALS_AFTER_SUCCESS=false` or `GYM_DELETE_OUTPUT_AFTER_SUCCESS=false` to retain either copy. Queued jobs survive a restart, while a job interrupted during ffmpeg or YouTube upload is marked failed with a useful retry message.

Each clip is also trimmed by 5 seconds at its start and end before it is normalized and stitched. Change `GYM_TRIM_START_SECONDS` or `GYM_TRIM_END_SECONDS` to adjust this (set both to `0` to disable it). Clips always retain at least 3 seconds, so very short videos are trimmed proportionally rather than made empty.

## Offline mode

Relay keeps working without a connection once an account has signed in on the device.

- The app downloads as two script files. The first (about 115 KB compressed) holds the sign-in screen, the session check and Home's outline; the signed-in app (`App`, about 410 KB compressed) is a separate file that starts downloading as the page starts (`appLoad.ts`) and shows the moment it arrives. If it cannot be downloaded, **Relay could not finish loading** offers **Try again**, which reloads the page. The offline worker registers only after that download has ended, so its first install does not compete with it or fetch it twice. All stylesheets stay in the first file, imported in one fixed order from `appStyles.ts`: a stylesheet imported only from the signed-in app would load after the others and change which of two equally specific rules wins, so every stylesheet must be listed there (`appStyles.test.ts` fails otherwise).
- The service worker precaches the app shell, Inter font, exercise icons and in-app images, about 1.3 MB in total. That includes the PNG logo that shared workout cards draw and the 192 px icon that notifications show. The 512 px launcher icons are left out: the browser downloads them when it installs the app. Exercise icons are WebP files of roughly 6 KB each. Release videos and release-note media hosted on GitHub stay online-only.
- Account reads are saved on the device as they load: the exercise library, workout types and colours, training and cardio preferences, split, Home layout, dashboard, recent workout history, personal records, body measurements and goals, cardio, training time, progress and machine-photo lists. The saved copy answers when the device reports no connection, the server cannot be reached (including 502-504 proxy errors), or the server has not answered within 4 seconds. A late answer refreshes the copy. A slow answer is not treated as being offline.
- What the server confirms as saved goes into the saved copies too (`changesFromSave` in `frontend/src/savedCopyChange.ts`), and into an answer that was asked for before the save and arrives after it. So a slow or missing connection shows the change, and no read waits longer for the server because of a save. Figures only the server works out (records, exercise progress, weekly totals, the split day Home names) stay in a copy as they were until it answers. A save to something that is read into a saved copy needs a line there. Every copy carries the time its answer was asked for, also after a save was put into it, and one asked for earlier never replaces it (`writeOffline`). Two saves whose answers cross end with the one sent last. Test with `frontend/src/apiAfterSave.test.ts` and `frontend/src/savedCopyChange.test.ts`.
- The connection notice waits until an outage has lasted. A request that gets no answer (no connection, a timeout or a 502-504 proxy error) starts quiet checks of `GET /api/health` after 2, 4 and 8 seconds, then every 8 seconds, and any answer ends them. The notice appears only when nothing has answered for 20 seconds and at least two attempts failed, so short drops on a patchy signal stay silent. A read answered from the saved copy because it was slow runs at most one quiet check every 15 seconds. The notice says **No internet** when the device reports no connection and **Offline** otherwise, then shrinks to an icon after 3 seconds; the icon opens the internet state; when the internet is connected, the server as **Offline** (a proxy answered 502-504, so Relay is not running) or **Unreachable** (nothing answered); the last connection time, finished workouts and check-ins waiting on the device, and **Try now**. Once shown it checks every 10 seconds, and straight away when the device reconnects or the app returns to the foreground. It stays for at least 4 seconds, then shows **Back online** for 2.5 seconds. Checks run only while the signed-in app is open.
- A device that remembers an account opens it at once from its saved copies, before the session check answers. Until the server confirms the same account, every request that changes data is held (`sessionGate.ts`): it is sent once the account is confirmed, and refused if the session has ended or belongs to another account, whose sign-in also wipes the remembered account's data. Reads, signing in and signing out are not held. When the session check fails or takes longer than 4 seconds the account stays open offline and changes are tried as before. A first visit on a device still needs the server. The built page asks who is signed in before the app's script has downloaded, and starts the signed-in app's download if someone is (`startupSession.ts`); the app then uses that answer as its session check. Test with `frontend/src/AuthGateOpening.test.tsx` and `frontend/src/startupSession.test.ts`.
- The Relay logo in `index.html` shows from the moment the page arrives until there is a screen to show, with its styles and a small copy of the logo (`startupLogo.webp`) inside the page, so it needs no other download and opens offline with the saved page. The build moves the stylesheet to the end of the page (`showSplashFirst` in `vite.config.ts`), since in the head it would hold back the first paint. `startupSplash.ts` takes the logo away once a screen other than the loading outline is drawn and adds no wait. Test with `frontend/src/startupSplash.test.tsx` and `frontend/src/startupSplashPage.test.ts`.
- What is only needed after a tap waits until Home is showing: screens, dialogs, the full trend chart and the photo zoom (`lazyScreens.tsx`, `lazyComponent.tsx`). One ordinary import in a file that Home uses brings such a file back into the opening download; `openingDownload.test.ts` fails then. When Home needs one small function of a large file, that function has a small file of its own (such as `finishedSet.ts` beside `workoutFinish.ts`), which the large one passes on. Of `release.json` the first file holds only the version, date and title (`release.json?head`, made in `vite.config.ts`). The text (`release.json?notes`) downloads with What's new and is saved for offline use with the other files.
- After each complete refresh the device records the revision its saved exercises, workouts, records and check-ins were read at, and the day the dashboard was read for (`startup-data-v1`). The app opens with those copies at once, so every tab has its figures without waiting for the network, and treats them as current once the server reports that same revision. When the server is at another revision the copies stay on screen under **Updating your training…** until the opening reads replace them. Those reads run either way, so a change that does not move the revision is picked up as before. A missing copy, copies not all read at one revision, or copies saved by another release wait for the server instead. Test with `frontend/src/apiStartupData.test.ts` and `frontend/src/AppOpeningData.test.tsx`.
- Home, Training and Body never look empty while the app does not know that they are (`homePendingReads.ts`). Each opening read (dashboard, exercises, workouts, check-ins, records) is waiting, shown or failed. An answer always wins: a failure never takes one off the screen, and this device's copy is shown rather than a problem. A figure whose read is waiting is a placeholder, one whose read failed is a dash, and each screen has one card for all the reads it draws from: **Could not load your workouts.** or, once a load has run for 10 seconds, **Still loading your workouts…**, with **Try again**. By then every screen opens with what there is. Training and Body open behind an outline with their own title (`ScreenSkeleton`), and **Cardio this week** stands in its place from the start for an account the dashboard says has cardio, so the calendar under it does not move. Test with `frontend/src/homePendingReads.test.ts` and `frontend/src/AppOpeningData.test.tsx`.
- The settings Home is built from (training blocks, training preferences, the Home layout, workout types and their saved exercises) also show this device's copy until their own read answers (`api.saved`), so Home opens in its final shape: no card appears late and pushes the others down. The copy is display only. The blocks and types still count as loading and the layout cannot be edited until the server has answered, so an older copy is never saved over a newer one. Friends' activity and notification counts are not kept on the device and still arrive from the server. Test with `frontend/src/savedSettingsFirst.test.tsx`.
- Nothing is started or recorded from figures that may be out of date. The revision does not cover the calendar, so the record above also keeps the day the dashboard was read for, and Home's figures count as confirmed only once the server has answered or has confirmed no change since they were saved that same day. Until then a start that follows them (the recommended day, a split day, a routine, cardio) waits under **Getting your latest training…** and then uses the confirmed figures; an empty workout starts at once. A planned workout keeps the sets it opens with, so the start waits for the dashboard and the workouts however slow they are, also while one is tried again. Once a load has run for 10 seconds it waits for no other read. When one of the two fails, it uses what there is. The weekly review and tips wait too. An exercise added or changed while the list is still being read is kept: the older answer is dropped and the refresh is left unacknowledged, so the next check reads the list again.
- Saved copies live in IndexedDB. Each record is gzip-compressed, then AES-GCM encrypted with a non-extractable Web Crypto key stored beside it and bound to the owning account and record name. Sign-out, account changes and confirmed revocation delete the records and the key. Encryption protects copied storage files; the device lock protects an unlocked browser. Origins without Web Crypto (plain HTTP other than localhost) store compressed records without encryption. Passwords are never stored on the device.
- A new session from the web's cardio form goes into the finished-workout queue as a one-exercise workout (`frontend/src/cardioWorkout.ts`), with one client session ID per filled-in form, and is sent as `POST /api/workouts`. The in-progress workout is left alone. Average watts, METs and climb have no place on a set, so the exercise carries an optional `cardio_metrics` of `{average_power_watts, average_mets, elevation_gain_m}`. The server reads it only when it first makes that exercise's cardio session: a later save that omits it, or sends other values, keeps the saved numbers, and it is left out of the comparison that recognises a repeated save. It is registered under `workout_cardio` in `FIELDS_ADDED_IN`. Older releases send the stored payload as it is; one that reopens a refused session for review drops those three numbers. The cardio week, its zone goals, the exercise's page and Home count a waiting session at once (`withWaitingCardio`, `dashboardWithPreviews`); the energy totals follow when the server has it. Editing a saved session still uses `PUT /api/cardio/{id}` and needs a connection. Test with `backend/tests/test_cardio_workout_saves.py`, `frontend/src/cardioWorkout.test.ts` and `frontend/src/cardioQueue.test.tsx`.
- After the server confirms a save, the lists and figures on this device can still be older than it. `useConfirmedSaves` (`frontend/src/confirmedSaves.ts`) therefore notes the workout, as the server answered it and with the watts, METs and climb that were sent, on screen and as one more encrypted copy (`confirmed-saves-v1`) that goes with the others on sign-out. It stays in the list (`keepConfirmedSaves`) and in Home's figures, also while the app opens from its saved copies and when it is opened again without signal. A refresh that started after the save and was answered by the server itself ends the note: its workout list for the list, its dashboard for Home. A deletion is noted in the same way, from the moment it is sent: the workout stays out of the list, the calendar and the counts until the server's answers no longer hold it, and comes back if the server refuses.
- Stored workouts take about 0.9 KB each, and the default exercise library about 3 KB. A year at three workouts a week, with its dashboard and personal records, is roughly 0.2 MB. History beyond the startup window is saved only after it has been opened.
- Finishing a workout stores it on the device before it is sent, in a queue of finished workouts (`gym-video-logger.finished-workouts.v1` in local storage) kept apart from the in-progress workout, so another workout can start straight away, including offline. Each entry keeps its whole draft. The queue sends oldest first, one at a time, retrying with backoff; a workout the server refuses waits for **Review workout** without holding back the others. Each new workout is sent with its client session ID, so a retry cannot create a duplicate. Waiting workouts show in History and Home without routine sync cards, badges or saving notifications, and cannot be edited or deleted until they reach the server. A finished workout an earlier release stored inside the in-progress draft moves into the queue when the app opens. When a session expires or is ended from another device, unsynced finished workouts and the in-progress workout, with the server copy it was last synced against (`relay.active-workout-sync`), are kept for the same account, which `relay.signed-out-account` records; on sign-in the workout syncs through the usual merge or conflict dialog. Signing out on the device keeps them the same way, in both apps (`signOutAndClear` keeps what `hasUnsentChanges` finds; on the web that includes a live workout changed back to the last agreed copy while a save of it has no answer and the server's copy has not been read since, see `savedCopyInDoubt` in `frontend/src/unansweredDraftSaves.ts`). Test with `frontend/src/signOutKeepsWorkout.test.tsx`. A different account signing in discards the in-progress workout but sets the unsynced finished workouts aside (`gym-video-logger.finished-workouts.held.v1`; the newest 20 are kept), where that account never sees or sends them, and they return to the queue when their own account next signs in on the device. Queued body check-ins (`relay-body-measurement-queue`) and reactions (`relay-pending-reactions`) follow the same rule through `frontend/src/heldAccountData.ts`: another account's queue waits under the key with `.held` added, for up to 10 accounts. Waiting comments (`relay.pending-comments.v1`) are stored with their own account, so they stay through all of this and send only from it. Deleting the account removes everything Relay stored for it on this device, those comments, the notes of its unanswered saves and every local-storage entry under its id included (`clearAfterAccountDeletion`); other accounts' entries and the device's own settings stay. New per-account keys must end in `:<account id>` or continue with `:` after it, so that this finds them. `POST /api/auth/logout-session` ends only the calling browser's session (the app removes that browser's push subscription first); `POST /api/auth/logout` ends every session for the account.
- The finished-workout pop-up over Home (`FinishedWorkoutPopup`) is built on the device by `buildFinishSummary` from the payload being queued, so it needs no response from the server. It is kept per account in local storage (`relay:finished-workout:v1:<account>`) for up to 18 hours, so a reload before it is closed shows it again, and cleared for good when it is closed, when **View workout**, **Resume workout** or **Compare machines** leaves it, or when another workout starts. When `finishSummaryIsFor` matches the saved workout, the server's records correct the lines of the open pop-up (see the next points); records that no pop-up of that workout named use the completion toast. Which ones a pop-up named is kept with the waiting workout (`namedRecords` in `PendingWorkoutSave`), so they are not announced again when the app is reopened before the workout has synced. Older releases ignore that field. The weekly review, What's new, tips and border celebrations wait until it closes. While the server refuses its workout, or this release is too old to save it, the pop-up gives way to the review card on Home. **Set rep range** saves with the existing `PUT /api/routines/{id}`.
- Every saved workout has a `revision` that advances with each change to its content. An edit or a resumed workout sends the revision it was loaded from as `base_revision`; `PUT /api/workouts/{id}` checks and advances it in one statement and answers `409 workout_conflict` without saving when the workout has moved on. Editing cardio metrics that rewrite a workout's sets advances it too. The editor then asks whether to keep this device's version (it rereads the latest revision and saves over it) or load the latest and drop the local edits. A resumed workout keeps its base revision in the draft across reloads; a refused queued save shows **Keep my version** and **Discard** instead of replaying. Saves without `base_revision`, from releases before revisions, replace the workout as before. Test with `backend/tests/test_workout_revisions.py` and `frontend/src/AppWorkoutConflict.test.tsx`.
- What the finished-workout pop-up says besides its figures is chosen in `finishLines.ts`, as the logger hands the workout over: one greeting (first workout, or two weeks away), the lifts that got better (three named, the rest counted) and one next step. Nothing is fetched for it any more: before 1.5.0 its records and suggestions waited for the server. The lines come from the same record checks as the logger's PR badges and are kept with the summary as `news`. The server's records are kept as `records` and only correct a line in place (`checkedLifts`), in words that fit the room the line opened with, so the sheet keeps its height; a record on an exercise without a line uses the completion toast. While older training is not on the device, a line says "best since 2 Oct" and has no trophy. **Heaviest yet** is news, not a record. It is said only when no set of the exercise was heavier, also none that earns no record: a warm-up, a drop set or a missed target. For older days the server names that weight as `heaviest_weight_kg` in `GET /api/exercise-history-baselines`; without it, nothing is claimed. **Sets** are the working sets of `workoutSetCounts`, as in the live header; warm-ups and cardio are named below them, and a cardio-only workout counts its cardio instead. The next step is **Compare machines** when an exercise was done on another machine and its `machine_factors` is null, else **Set rep range** when the active split's routine, loaded by the logger, plans the exercise without a range. `frontend/src/finishLineCases.json` holds the cases that `finishLines.test.ts` checks on the phone and `backend/tests/test_finish_lines.py` on the server.
- `GET /api/exercises` lists each exercise's `machine_factors`: every machine's multiplier to the reference machine while its weights are normalised, else null. `GET /api/exercise-history-baselines?normalised=true` compares its bests in those weights and gives each best set's `machine_factor`; without the parameter, weights count as logged, as releases before it and the native app expect. The web's live records use both, so they match the server's on normalised machines.
- Correcting a saved workout can take away a border or badge. When an edit makes something smaller, changes the weight on an assisted lift, removes it or moves it to another time, or grows a set past what counts (more than 30 reps, or faster than 2:30 per km), the edit can cost one. So can more in an exercise that was done again since, as a later record may then no longer be one. So can more ahead of another set of the same session, unless an earlier session on this device set a best to beat and every ticked set has a body weight: without that best, the first set is the one to beat. In these cases (`editCanCostAwards` in `frontend/src/editAwardLoss.ts`), the web saves it with `PUT /api/workouts/{id}?check_awards=true`. The server makes the change in its transaction, compares the stored borders and badges with what the changed history still earns, and if one would go it undoes everything and answers `409 awards_at_stake` with the same `borders` and `badges` as `GET /api/workouts/{id}/border-impact`. The editor lists them and saves again without `check_awards` on **Save anyway**; **Keep editing** leaves the workout as it was. Other edits never ask the server to look, and saves without the parameter (older releases, the native app, resumed workouts from the queue) go through as before. Test with `backend/tests/test_edit_impact.py`, `frontend/src/editAwardLoss.test.ts` and `frontend/src/AppWorkoutConflict.test.tsx`.
- Workout saves use Fetch `keepalive` when their UTF-8 JSON body fits the browser's 64 KiB limit, allowing an in-flight request to continue across normal page closure. Larger bodies and exhausted keepalive budgets fall back to an ordinary request. Hiding/leaving or restoring the page also wakes waiting saves. This is best effort: a force-closed browser, an offline device or a suspended page cannot guarantee delivery or drain the whole queue while closed. Unconfirmed workouts stay on the device and replay with the same session ID when Relay returns; no response is treated as an acknowledgement until the server confirms it. Navigation, body check-ins and another workout can proceed while a finished workout uploads. **Finish** saves straight away when every entered set is ticked (otherwise it asks, showing how many are ticked); the finished-workout pop-up then offers **Resume workout**, which reopens the saved workout, and **Share** (while **Share workout reminder** is on). A new live workout saves its real start time and the end its saved duration reaches (`liveWorkoutTimes` in `frontend/src/workoutResume.ts`), so the server's duration from the times equals the logged duration; resumed workouts and edits keep their own times.
- New borders and badges (`UnlockCelebrations`) are noted on the device as each one shows (`relay:shown-unlocks:v1:<account>` in local storage), and `POST /api/profile/unlocks/seen` is sent once: when the celebration ends or the app is hidden. After a finished workout they are asked for behind its pop-up, once the refresh that follows the save is in, and show when it closes. One request is deliberate, because each one makes the server work that account's cached reads out again. If it never arrives, the next check leaves out what the device has shown and sends it then, so an app closed part way shows only the rest. Closing the celebration early counts the rest as seen and says how many wait in the Collection, as it does for those beyond the five shown in a row. The request names the `account` it is for and the day each unlock was earned (`unlocks`); both are optional, so older app releases, which send only the keys, still work. Late word of a border or badge doesn't hide the same one lost and earned again on another day; training logged again for the same day counts as the same reward. When another account has signed in since, the server refuses it with `409 unlocks_account_mismatch` and saves nothing, and the device keeps the list for that account's next check. A device nobody has touched for a minute asks for nothing and shows nothing. Two devices in use at the same moment can still both show the same reward. Test with `frontend/src/UnlockSpotlight.test.tsx` and `frontend/src/AppRewards.test.tsx`.
- The live workout clock can be corrected from the logger header. The correction is stored in the active draft as `adjustedMs` (time added to the clock, negative when time was taken off) beside the pause fields in `frontend/src/workoutPause.ts`; the session's `startedAt` never moves, so draft identity, inactivity limits and retry keys are unchanged. The live clock, the saved duration and the start time friends see all apply it. A new correction replaces the previous one, and releases that predate the field ignore it. Saved workouts keep their own timing editors.
- A live exercise is marked complete when ticking a set leaves none open, provided it has more than one set and the ticked set was not added with **Add set** in this session. Those added sets are remembered in memory only, so after a reload a hand-added last set completes the exercise too. The weekly sets shelf shows once per exercise through `exerciseSetGains`, which takes the exercise's earlier sets back off the live week so the gain covers all of them. The bodyweight ratio is one line under the exercise's sets, naming the heaviest logged one, or on an assisted lift the least help and the share of the body it lifted (`heaviestSetLine`). The line keeps its place before the first tick, so ticking a set never moves a row. The equipment row is drawn for exercises whose equipment mentions machine, cable or smith, or that have a saved or pinned machine; otherwise it stays mounted but hidden, so saved machines still load and the last-used one is restored, and **Machine** in the exercise menu opens it.
- Every control of a set row is at least 44 px both ways: the row has no gaps, each control fills its column and the row's 48 px height, and the rest between two sets is 44 px high. Sizes there are px rather than rem, and the row's own text stops growing at 22 px, so larger text cannot push the tick off a narrow card. `setTickGuard.ts` ignores a tap in the same place within 500 ms of the tap on a tick, by the events' own times, whatever has scrolled there since: a superset brings its partner under the same thumb. Key presses and screen readers are never held back. Spoken names go by the number a row shows (`setNames`), so the set after a warm-up is "set 1".
- A new strength exercise starts with one warm-up, and **Add set** copies the set above it, except after a warm-up on its own: that set is a working set with the same weight and reps (`workoutSetInsert.ts`), so a first session counts. Cardio starts with a normal set, because its rows show no set type; releases before 1.5.0 saved the first one as a warm-up, which cardio records leave out, and those saved sets stay as they are. Finishing with an exercise logged only as warm-ups asks whether to save them as working sets; only ticked sets of the exercises it names change, and entered sets left unticked are counted in a line of their own (`workingSetCheck.ts`). **Add high rep set?** asks above 20 reps when they are also more than 1.5 times the most reps of a set in this workout or the exercise's last three sessions (`setEntryConfirmation.ts`), so usual high reps are not questioned and 100 typed for 10 still is.
- The logger counts what it has logged as the finish popup, history and the feed do: ticked working sets of strength exercises (`workoutSetCounts.ts`). The live header shows ticked cardio instead while there are no sets. With entered sets left unticked, Finish asks "1 of 17 working sets ticked" and names warm-ups and cardio beneath it, never added in. Everywhere, "workouts" leaves out cardio-only ones and "cardio" is one session per cardio exercise of at least a minute, also inside a workout (sessions older apps saved without a workout come as `cardio_dates_without_workout`, so an account can have cardio and no workouts, and Home shows a cardio count only once both have loaded): Home, Training's heading (`loggedTotals`) and week rows, the weekly review, profiles and blocks. `workout_count`, `recent_workout_count` and `workouts_this_week` keep counting cardio-only workouts for older apps; the `strength_…` field beside each is the one to show. A workout saved offline or waiting for Undo after a delete is already in or out of the totals. Zone minutes show "–" while `zones_set` is false and there are none (`zoneMinutes`). A partner's sets in Train together count as in their own logger (`partnerSetsLabel`). A calendar day names a cardio exercise "Cardio" instead of counting its entries as sets, from the optional `kind` of each calendar exercise; the day's `set_count` still includes them for older apps. While a training block is chosen, the exercise list starts its chips with **This block** or **Past block**, which returns to all time, and an exercise's bests say **In this block**; cardio rows always show all time. A block's totals always run until the next block or today, so when that differs from its planned end the summary shows the days they cover, with "planned to 20 Dec" beside them.
- Sign-in, Social, notifications, sharing, settings changes, imports, exports, video uploads, machine-photo images and older history need a connection.
- The next reward (`frontend/src/nextReward.ts`, shared) is worked out on the device from the kept Collection and the loaded workouts, without a request. It is only ever one for turning up: workouts, hours, tonnes, months trained or an open season, never strength, a time, a distance, or a streak or window that rest can take back. It is the nearest at the account's pace of the last eight weeks, within half a year, and a season only while that pace reaches it with a week off and a quarter of the days to spare, counted from today. With none, the profile shows the count alone. The finish pop-up names one only when it has no lift and no suggestion to show (`shownReward` in `finishLines.ts`), and none while another finished workout waits to be sent: the logger works it out with the pop-up's other lines, so the rule is not part of what loads before Home, and adds the workout to the kept Collection's figures before the pop-up opens. It does so for a workout done today that brought the reward to at least 80% and within about a month.

## Limitations and sensible next steps

- Uploads are not resumable and mobile browsers can suspend a backgrounded PWA.
- Settings and custom exercises cannot be changed offline. A refused finished workout reopens for review only when no other workout is in progress.
- A processing job cannot be cancelled once ffmpeg work begins; cancellation is supported during upload.
- Video processing handles one session at a time.
- Real YouTube uploads need credentials and internet access; mock mode remains ideal for local verification.
- Future milestones could add saved workout templates, richer YouTube processing progress, or carefully designed exercise analysis. AI exercise recognition and rep counting are deliberately out of scope here.

## Muscle set contributions

Home's **Sets per muscle** opens a bottom sheet when a muscle name is tapped. The dashboard's `weekly_sets.muscle_groups[].contributions` carries one entry per source workout movement: workout ID/name/date, movement and exercise IDs, working-set count, credit per set and total credits. These entries are calculated with the same account week boundary, muscle mappings and completed-working-set rules as the chart. Low-RPE working sets remain included in the chart's raw credits; future workouts, warmups, incomplete sets, cardio and failed sets with no completed reps are excluded. No schema migration is needed for these response fields.

The arrows on **Sets per muscle** step back through `weekly_sets_history`: the eight whole weeks before `weekly_sets`, newest first, each in the same shape and with its own contributions. Each earlier week lists the muscles trained in the four weeks up to its last day. The card compares the shown week with the one before it, using an outline bar and a signed change, and keeps one bar scale across every week. The dashboard loads workouts far enough back for these weeks whatever its `calendar_start`. Dashboards cached by earlier releases have no history, so the arrows stay disabled.

Each exercise row shows a right chevron and opens its source workout in the existing History view, focused on that movement. It does not enter the workout editor or replace an active workout. If the local snapshot is missing the source movement, the app refreshes that workout's day before navigating. Removed workouts or changed exercises leave the sheet open with an error. Dashboards cached by older releases without contribution entries show a refresh instruction rather than guessed exercise details.

## Tips

Tips are defined in `frontend/src/tipsState.ts` and kept per account in this browser's local storage (`relay:tips:v1:<account>`). Each has a surface: a **hint** is a dot beside a control, a **nudge** is a floating note, and a **home** tip is an inline card or an entry in Home's bulb.

- Nudges and inline cards share one showing per 24 hours. Hint dots interrupt nothing, so they neither wait for nor spend it. The warm-up tip is a priority tip and skips the wait.
- Showing a tip does not mark it seen. `tipShown` counts each showing in `shows`, and a tip is marked seen when it is opened, acted on or dismissed, or after `TIP_MAX_SHOWS` (3) untouched showings.
- A tip may carry an `action` with a label and a target. `tipActions.ts` sends the target as a `relay:tip-action` window event and the app shell opens it: Machine weights for an exercise, the weight goal form on Maintain, the training block dialog, Home's edit mode, Profile, the split screen or Appearance. A `TipSlot` anchored to the control it describes passes `onAction` to run it in place.
- Home's bulb (`HomeTips.tsx`) lists feature tips only, most useful first, using the `homeBody` wording when a tip has one. **Got it** there records the tip in `homeDone`, which removes it from the bulb without marking it seen, so its in-context hint can still appear.
- Triggers are tied to a moment: Machine weights once one exercise has used two machines (`multiMachineExerciseId`), merging machines only when two saved names look alike (`hasLikelyDuplicateMachines`), and a maintenance range when the latest weigh-in reaches the active loss or gain goal.

## App guide and feedback

New accounts see a guided feature tour before the release announcement. Use **Next**, **Back** or **Skip guide**, then optionally send private feedback from the thank-you screen. Ending or skipping the first tour opens an import step: **Import or export** opens **Settings > Data & connections > Import & export** with a one-page import popup. The same popup opens from **Show guide** directly below the section title. Select the source app, choose its original CSV and review before saving. During onboarding, **Skip for now** shows the release announcement. After choosing to import, the announcement waits until the person leaves Settings. The pending step is remembered per account in the browser, so a reload returns to it; replaying the guide later does not repeat it. Administrators read the latest 100 messages in **Settings > Help & about > Admin console > App feedback**; feedback is associated with the submitting username and deleted with that account. Messages are limited to 2,000 characters, 100 per account and the existing save-rate limit. A client submission ID prevents duplicates when a request is retried.

Open **Settings > Help & about > Feedback & feature requests** to send feedback, report problems or suggest improvements at any time. Messages are stored in the app database with your username and appear for administrators in **Settings > Help & about > Admin console > App feedback**. No email or GitHub issue is created.

Open **Settings > Help & about > App guide > Replay guide** to see the tour again, or **Add to Home Screen > Show steps** for the illustrated installation instructions. Both remain available from the installed app. Settings and the closing screen link to [contribution instructions](../CONTRIBUTING.md). Upgrade existing databases with `alembic upgrade head` for `0031_app_feedback` before serving this frontend.

## Prompts when the app opens

One rule decides everything that opens by itself: `nextLaunchPrompt` in `launchPrompts.ts`, a pure module. `useLaunchPrompt` gives the turns and `screenUse.ts` notes how the screen is being used. In the order they take their turn:

| Popup                                             | Where                    | Held back when                                                                    |
| ------------------------------------------------- | ------------------------ | --------------------------------------------------------------------------------- |
| The first-run tour with its import step           | Home                     |                                                                                   |
| Rewards earned by something done in this visit    | Home                     |                                                                                   |
| **What's new**                                    | Home                     | One has opened in this visit, a control was used, or the account's answer is late |
| The Home Screen guide                             | Home                     | One has opened in this visit, or a control was used                               |
| The weekly review                                 | Home                     | One has opened in this visit, a control was used, or the account's answer is late |
| Rewards that were waiting when the app was opened | Home                     | One has opened in this visit, or a control was used                               |
| Turn on rest alerts?                              | The workout just started | One has opened in this visit, or a control was used since the start               |

- None opens on another screen, while Home loads or is being edited, over a message, sheet or other popup, with a finger on the screen, or before the screen has been left alone for 0.6 seconds (0.25 for rewards just earned). On Home none opens while a workout is in progress. The weekly review also waits while a part of Home could not be loaded, as it is drawn from the same figures. A tap in the first 0.4 seconds after one appears was meant for the screen below, so it does nothing.
- A visit runs from opening the app to closing it, or to coming back to it on another day; the account is then asked again what it has seen. A popup held back keeps its place: the bell lists What's new and the review, and the Collection holds the rewards.
- What a person opens (the version badge, the bell, Settings) does not ask the rule and always opens. The finish pop-up and questions that protect a workout ("Still working out?", a sync conflict) are answers to something already happening and do not wait either. Tips keep their own timing (`tipScheduling.ts`) and also wait for a screen left alone.
- A new popup that opens by itself needs a line in `PROMPT_RULES`, not conditions of its own.

`GET` and `PUT /api/app-notices` hold what an account has already seen, in `user_settings.app_notices`: `release_seen` (the newest release whose What's new was dismissed) and `weekly_review_seen` (the first day of the latest week whose review was shown). A `PUT` may send either field and only ever moves a value forward, so a device on an older release cannot bring a notice back. Because values only move forward, a `PUT` is refused with 422 when its week starts more than two days after the server's date (a device clock set ahead) or its release is newer than the app sending it (`X-Relay-Version`); the app then keeps the notice in this browser only. Saves take the database write lock before reading, so two devices recording at once are merged. The app reads it at sign-in. If the answer is missing after four seconds with Home on screen, or the request fails, What's new and the weekly review stay closed for that visit, because another device may have shown them; the bell lists them. The copy this device saved earlier can stand in for the answer (`saved`), but only for the bell. What's new is skipped when `release_seen` covers the running release, and for an account created on or after the release's date.

## Exercise catalogue upgrades

Default seeding matches each account's exercises by case-insensitive name or the explicit aliases in `exercise_aliases.py`. A matched custom exercise keeps its ID, name, custom flag, favourites, muscle credits and explicit equipment; only blank equipment is filled from a recognised default, and never with Bodyweight once the exercise has logged sets, since that would add body weight to its past records and could take away what they earned. The exception is a custom exercise with exactly a new default's name (ignoring case) and no logged sets, typically made before the catalogue gained that exercise: it becomes the official exercise in place, keeping its ID, favourite, hidden state, routines and photos, while the default name, equipment and muscle credits replace its custom ones. This invalidates cached workout snapshots once. Manual creation and CSV imports recognise the same aliases, preventing a second entry when an older custom name is retained. Unknown or ambiguous names are left alone, and equipment variants retain separate histories. When a later catalogue gives a name an exercise of its own, as Running (Indoor) did for Hevy's Running (Treadmill), add the old home to `EARLIER_STANDARD_NAMES`: rows already imported stay where they are, and importing the same file again still recognises them. The Custom pill combines with search and equipment filters in the library and workout picker.
