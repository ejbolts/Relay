# C-rewards: Relay's reward system today

Round 1, investigation only. No repository file was changed. Code is `develop` at `6b2d36a1` (v1.5.0). Backend paths are under `backend/app/`, frontend paths under `frontend/src/`.

**How it was checked.** I drove the built web app at 390x844 on private sample copies (ports 8161-8163) as sample-new, sample-regular, sample-heavy, sample-avery and sample-edge. "Seen" means on screen, "API" means I called the running server, "sim" means I ran the app's own award functions over generated histories, and "code" means I only read it. Pictures are in `/tmp/relay-review/c-rewards/` (`shots/` and `sheet*.png`).

**Limits.**
- The browser is headless and draws in software, so frame rates compare one state with another. They are not phone figures.
- The sample cardio and weigh-ins were saved today for past dates, so sample accounts hold almost no cardio awards. That comes from the seed, not the app.
- Nothing was tested on the native app, and I did not run a two-person session for the friend badges.

## 1. The answer

- **Would a user know it exists?** Only by opening their profile, earning something, or reading down to "Collection" at the end of the weekly review. No guide, tip, setup step or settings search entry mentions borders, badges or the Collection.
- **Would they understand it?** Mostly, once inside. Every requirement is one plain sentence with progress. The gaps are the "2 backdated entries a week" rule, which is never explained, and the 33 borders that wait for the user's sex.
- **Would they feel something?** Yes, at the moment of unlocking. The full-screen popup is the best part of the system. Afterwards Home shows no trace, nothing is worn automatically and friends are not told.

## 2. What exists

| Part | Count | One-time or repeatable | Can it be lost |
| --- | --- | --- | --- |
| Permanent borders | 71 in 26 sets: 14 Common, 21 Rare, 18 Epic, 12 Legendary, 6 Mythic (`profile_borders.py:389-521`) | One-time | Yes, by deleting or editing the training behind it |
| Event borders | 4 a year, all Common (`:556-561`) | A new border each year, such as `christmas-2026` | Same, and it cannot be earned again once the window closes |
| Badges | 13 (`profile_badges.py:149-205`) | One-time | Same |
| Challenges | 2 with 3 tiers, 7 days each (`:122-148`) | Restart until earned | Same |
| Pins | Up to 4 badges on the profile (`:61`) | - | A lost badge is unpinned |
| Worn border | 1, chosen by hand | - | Taken off if the border is lost (`profile_borders.py:1917`) |
| Records (PRs) | Every strength or cardio best | Repeatable | Worked out again from history |
| Daily streak | "N-day streak" on Home and "Streak" on the profile | - | Any day without a workout ends it (`sharing.py:1155-1160`, `tracker.py:4142`) |

A new account sees 73 borders (71 plus Christmas 2026 and New Year 2027) and 19 badge tiers: "0 of 92 collected".

### What training counts

- **Sample and CSV-imported workouts** never count for most awards.
- **Late entries:** something saved more than 2 days after its date is backdated. Only 2 backdated entries a week count (`profile_borders.py:770-799`).
- **Exceptions:** Bench, Squat, Deadlift and Press Clubs, Pound for Pound, Gravity Defier, First Pull-up and Bodyweight Bar read every real set, imported or late (`:1417-1426`). The training-hours borders also read imported and late workouts.
- **Distance and climbing** count on foot only (`:1435-1439`). Cyclists, rowers and swimmers can earn only the Cardiomaniac minutes, Hybrid Athlete and the general consistency awards.
- **Sex:** 33 borders have a men's and a women's target. Without a sex they stay locked. Once saved, only an administrator can change it (API: 409 `sex_locked`).

### Every border

Lines are in `profile_borders.py`. Men's target first, then women's. "Look" is the ring colour, crest and sides (`profileBorderShapes.tsx:1323-1576`).

| Key | Name | Rule | Rarity | Look | Line |
| --- | --- | --- | --- | --- | --- |
| `seven-straight` | Seven Straight | Log a workout, cardio or weigh-in 7 days in a row | Common | Emerald, 7, laurel | 393 |
| `locked-in` | Locked In | 30 days in a row | Rare | Emerald, lock, laurel | 394 |
| `hundred-days` | Hundred Days | 100 days in a row | Epic | Emerald, flame, laurel | 395 |
| `first-steps` | First Steps | 5 workouts | Common | Orange chain, footprints | 400 |
| `regular` | Regular | 50 workouts | Rare | Orange chain, shield | 401 |
| `centurion` | Centurion | 100 workouts | Rare | Orange chain, helmet, plume | 402 |
| `veteran` | Veteran | 250 workouts | Epic | Orange chain, rank, plume | 403 |
| `monday-club` | Never Miss a Monday | Train on 12 Mondays in a row | Rare | Lime, calendar | 405 |
| `dawn-patrol` | Dawn Patrol | Start 25 workouts from 4 am to before 7 am | Rare | Pink, sunrise | 406 |
| `night-shift` | Night Shift | Start 25 workouts from 9 pm to before 4 am | Rare | Indigo, moon | 407 |
| `specialist` | The Specialist | 25 workouts with the same 3 or more exercises | Rare | Blue, repeat arrows | 408 |
| `balanced-build` | Balanced Build | Chest, back, legs, shoulders and arms in one week, 16 times | Rare | Ivory, five studs | 409 |
| `iron-habit` | Iron Habit | 4+ days a week, 16 weeks straight | Epic | Iron, anvil | 411 |
| `iron-legion` | Iron Legion | 5+ days a week, 26 weeks straight | Legendary | Iron, swords | 412 |
| `four-seasons` | Four Seasons | 4+ days a month, 12 months in a row | Epic | Four colours | 413 |
| `whale-lifter` | Whale Lifter | Lift 200 t in total | Rare | Teal waves, whale | 417 |
| `million-kilo` | Million Kilo Club | Lift 1,000 t | Epic | Teal waves, diamond | 418 |
| `on-the-clock` | On the Clock | 25 training hours | Common | Navy clock, hourglass | 423 |
| `hundred-hours` | Hundred Hours | 100 hours | Rare | Navy clock, stopwatch | 424 |
| `clockwork` | Clockwork | 300 hours | Epic | Navy clock, gear | 425 |
| `thousand-hours` | Thousand Hours | 1,000 hours | Legendary | Navy clock, clock face | 426 |
| `bench-club-1..5` | Bench Club I-V | 40/20, 60/30, 100/50, 130/70, 160/90 kg | Common to Mythic | Red, bench | 428-434 |
| `squat-club-1..5` | Squat Club I-V | 60/40, 100/60, 140/85, 180/110, 220/140 kg | Common to Mythic | Blue, rack, hooked wings | 435-441 |
| `deadlift-club-1..5` | Deadlift Club I-V | 100/60, 140/90, 180/120, 220/145, 260/170 kg | Common to Mythic | Black, bent bar, flames from II | 442-448 |
| `press-club-1..5` | Press Club I-V | 30/20, 50/27.5, 65/37.5, 85/47.5, 100/57.5 kg | Common to Mythic | Green, press, arrows | 449-455 |
| `pound-for-pound-1..3` | Pound for Pound I-III | Bench + squat + deadlift within 90 days: 4/3, 5/3.75, 6/4.5 x body weight | Rare, Epic, Legendary | Bronze, scales | 457-463 |
| `gravity-defier-1..5` | Gravity Defier I-V | One set of pull-ups 1/1, 8/3, 15/6, 30/18, 40/25, or dips 5/3, 15/8, 25/15, 45/28, 60/38. Assisted sets excluded | Common to Mythic | Purple, crystals from III | 360, 465-479 |
| `hat-trick` | Hat-trick | Strength PRs on 3 exercises in one workout | Common | Magenta, three stars | 480 |
| `old-rival` | Old Rival | Beat a PR that stood 90 days | Rare | Charcoal, red flames | 481 |
| `record-breaker-1..4` | Record Breaker I-IV | 50, 300, 600, 1,000 strength PRs, one per exercise a workout | Common to Legendary | Gold, trophy | 485-488 |
| `marathon-month` | Marathon Month | 42.2 km on foot in a calendar month | Common | Orange track, laurel | 490 |
| `long-haul-1..4` | Long Haul I-IV | 100, 500, 1,500, 3,500 km on foot | Common to Legendary | Road, footprints | 494-497 |
| `cardiomaniac-1..3` | Cardiomaniac I-III | 150, 360, 720 min of any cardio in one week | Common, Rare, Epic | Rose, heartbeat | 503-505 |
| `pace-5k-1..5` | 5K Pace I-V | Run 5 km in 32:00/36:00, 26:00/30:00, 22:00/25:30, 19:00/22:00, 17:00/19:30 | Common to Mythic | Yellow, shoe, speed streaks | 508-514 |
| `hybrid` | Hybrid Athlete | 3 lifting days + 150 min of cardio in one week, 20 times | Epic | Half iron, half orange | 515 |
| `everest` | Everest | Climb 8,849 m on foot in 45 days | Epic | Blue, mountain | 517 |
| `seven-summits` | Seven Summits | Climb 43,313 m on foot in 180 days | Legendary | Blue, range | 518-520 |
| `new-year-<year>` | New Year | Train on 12 days in January | Common | Navy, firework, year | 557 |
| `winter-<year>` | Winter | 36 days, 1 June to 31 August | Common | Blue, snowflake, year | 558 |
| `halloween-<year>` | Halloween | 13 days in October | Common | Purple, pumpkin, year | 559 |
| `christmas-<year>` | Christmas | 12 days in December | Common | Green, tree, lights, year | 560 |

### Every badge and challenge

Lines are in `profile_badges.py`. Bronze is plain, silver has wings, gold has laurels.

| Name | Rule | Metal | Progress shown | Line |
| --- | --- | --- | --- | --- |
| There and Back I-III | Challenge, 7 days: 3 km in 21:00/24:00, 18:00/20:30, 15:00/17:30 | Bronze, silver, gold shield | Days left only | 98-105, 122-135 |
| The Long Way Up I-III | Challenge, 7 days on foot: 300 m + 10 km, 800 m + 25 km, 2,000 m + 40 km | Bronze, silver, gold shield | Yes | 107-113, 136-148 |
| First PR | First strength or cardio PR | Bronze | No | 149 |
| First Pull-up | One unassisted pull-up or chin-up | Bronze | No | 150 |
| Bodyweight Bar | Bench 1.0x/0.7x body weight | Silver | No | 88-93, 151-157 |
| First 5 km, 10 km, Half Marathon | In one session on foot (21.1 km for the half) | Bronze, silver, gold | Yes | 80, 158-175 |
| Trained Together, x25, x150 | Workouts trained together with any friend | Bronze, silver, gold | Yes | 84, 176-188 |
| Gym Buddies x10, x50, x100 | Together with the same friend | Bronze, silver, gold | Yes | 86, 189-199 |
| One Year Strong | A workout 365+ days after the first, with 50 workouts | Silver | No | 96, 200-205 |

### Where awards show

- **Worn border:** own header button and profile (moves), Social feed at 38 px, the friends row at 52 px, friend profile, head to head. Small avatars do not move.
- **Pins:** own profile and friend profile. **Collection:** own and friends'. A friend sees earned and locked, without progress or upcoming events (`sharing.py:1240-1281`).
- **Weekly review:** earned this week, plus up to 4 rows that moved closer.
- **Progress:** a locked tile has a bar. An **earned border tile shows no bar towards its next tier**, only dots (`ProfileBorderPicker.tsx:409`), while badges show "Next" with progress (`ProfileBadgeCollection.tsx:195`).

## 3. After the season ends (API, with the date moved)

| Date | What the Collection shows |
| --- | --- |
| 31 Dec 2026 | Christmas 2026 open. The last day may be logged until the end of 1 January UTC (`profile_borders.py:753-766`) |
| 1 Jan 2027 | An earned Christmas moves to "Past events" and is kept. **An unearned one disappears.** New Year 2027 is open |
| 1 Feb to 1 May | **No event at all, for three months** |
| 2 May | Winter appears as "Soon" and runs 1 June to 31 August |
| 1 to 30 Sep | Halloween appears as "Soon" on 1 or 2 September. Nothing is open |
| 1 Dec 2027 | Christmas 2027 opens as a new border |

- The total in "x of 92 collected" falls when an unearned event disappears.
- Winter is the southern winter, so northern users train for "Winter" in June to August (documented as deliberate, `:533`).
- Every limited edition is labelled COMMON, the lowest rarity, although it can never be earned again.

## 4. Finding it

- **Home to the Collection: 2 taps** (profile photo, then Collection). Home shows nothing about awards.
- **The profile entry is four empty dashed hexagons and "Collection".** There is no count and no "new" mark. sample-heavy, with 34 borders and 4 badges, looks the same as a new user (`shots/c-profile-heavy-390x844.png`).
- **No teaching:** `appGuideSteps.ts`, `tipDefinitions.ts`, `setupGuideSteps.ts` and `settingsSearchIndex.ts` never mention borders, badges or the Collection. Only release notes do. The weekly review has a "Collection" part near the bottom, below the fold, so a user can meet it after the first week.
- **sample-new's first look, on 23 December,** is Christmas 2026: "0/12 days, Out of reach, Needs 12 more days, 9 left" in red, because the picker opens on the current event (`ProfileBorderPicker.tsx:38`). The first thing a new user reads is that they have failed.

**First workouts (API, sample-new):**

| Step | Earned |
| --- | --- |
| First workout, benching 40 kg, sex not set | Nothing |
| Second workout, slightly heavier | First PR and Hat-trick |
| Then sets sex to male | Bench Club I at once, dated to the first workout |

So the first workout is silent, although one missing answer hides an award already earned. Sign-up does not ask for it.

## 5. Pacing (sim)

Starts Monday 4 January 2027. 7% of lifting sessions missed (10% of cardio), two holiday weeks and one ill week a year, steady strength gains, sex set. One run per person, so treat dates as examples.

| Awards held after | 1 week | 1 month | 3 months | 1 year | 3 years | 5 years |
| --- | --- | --- | --- | --- | --- | --- |
| Man, lifts 3x a week | 3 | 9 | 15 | 23 | 34 | 35 |
| Woman, lifts 3x a week | 2 | 5 | 12 | 21 | 31 | 37 |
| Man, lifts 3x and runs 2x | 1 | 7 | 14 | 30 | 49 | 58 |
| Woman, walks 6x a week | 2 | 4 | 8 | 19 | 29 | 38 |

- **The first month is good:** the lifter earns Bench Club I on day 0, First PR and Hat-trick on day 4, First Steps on day 9, Press Club I on day 16, New Year on day 25 and Squat Club I on day 28.
- **Then come deserts.** The man who only lifts waits 116 days in year 1, 294 days in year 2 and **423 days** in years 3 to 4. The woman's longest waits are 310 and 191 days. Adding cardio cuts the longest to 195.
- **Year 3 to year 5 adds one award** for the man who only lifts.
- **Events do not fill the gaps** for a 3x lifter: 12 days in a month needs every session, so both lifters earned 3 of 20 events in five years. The two people training 5 or 6 days a week earned all 20.
- **Rarity does not match difficulty.** Seven Straight is Common, but no one in the sims ever earned it, because all of them rest at least one day a week. Iron Habit is Epic, and the walker earned it on day 108.

## 6. Safety

| Rule | Concern |
| --- | --- |
| Seven Straight, Locked In, Hundred Days | 7, 30 and 100 days with no missed day. No allowance for rest, illness or travel. A weigh-in counts, which spares rest days but rewards **weighing in daily for 100 days** |
| "N-day streak" on Home and the profile | Counts workouts only, so **the day after a rest day it is zero**. Training Monday, Wednesday and Friday never gets past 1, and Home shows the streak only from 2 (`homeStats.ts:55`) |
| Iron Legion | 5+ days for 26 weeks straight, so half a year with no holiday or illness |
| Cardiomaniac III | 12 hours of cardio in one week, with no build-up |
| Everest, Seven Summits, Long Way Up III | Large climbing loads inside a fixed window |
| Gravity Defier V, Night Shift | 40 pull-ups or 60 dips in one set, and 25 late starts |

- **Weight loss earns strength awards (sim).** Lifting the same weights for 20 weeks while going from 90 to 76.7 kg gave **76 "strength PRs"**, with Hat-trick and Record Breaker I. Holding weight gave 0. Lifting 10% more while gaining 13% gave **0**. This is the app's PR definition (estimated 1RM divided by body weight, `docs/TECHNICAL-REFERENCE.md:36`), a product decision that feeds Hat-trick, Old Rival, Record Breaker and First PR. No award targets a body weight directly.
- **What is right:** an earned streak border stays after the streak breaks, and a broken streak reads "Streak ended" with the best run. There is no shaming copy.

## 7. How unlocking feels (seen)

**Order.** Finish, then the Finish popup, then Done, then the full-screen popup about 1.5 s later. The Finish popup lists PRs but never says that a border was earned.

**Look.** A dark full screen with the user's own photo in the frame, and effects that grow with rarity, up to a flash, aurora and confetti for Mythic. Buttons are Wear border or Pin badge, and Next or Done.

| Question | Answer |
| --- | --- |
| Haptics or sound | None. The app's only vibration is the back swipe (`EdgeSwipeBack.tsx:93`) |
| Reduced motion | Respected. Confetti, spin and flash go; two slow fades remain (`shots/c-burst-reduced-0-390x844.png`) |
| Several at once | Rarest first, tiers grouped ("Also unlocked"), at most 5 shown (`profileUnlocks.ts:34`) |
| Closing with X | **Drops the rest for good.** sample-edge had 11 awards in 5 popups. I closed the second, and none came back after a reload. All 11 are marked seen when the first shows (`UnlockSpotlight.tsx:310-316, 347`) |
| Offline | Nothing at the time. The popup came 1.9 s after reconnecting. The Collection opens from the device copy, and wearing a border gives a clear error |
| Offline, on reconnecting | The Finish-time PR toast landed **on top of** the popup, covering its title and X (`sheet8.png`) |
| Friends | Not told: no feed entry or notification. They see a worn border, pins and the Collection |
| Later | No trace on Home, no share button, and no way to replay it |
| More than 30 days old | Never celebrated (`profile_unlocks.py:28`) |

### Losing an award

- **Deleting a workout warns well.** A full screen shows each border at stake and marks the worn one, then a toast offers Undo (`sheet7.png`). A failed check never counts as permission.
- **Editing a workout gives no warning (API and code).** Correcting 145 kg to 90 kg took away three borders, one Mythic. The save reply says nothing.
- **Deleting a weigh-in gives no warning (API and code).** Removing one weigh-in took Seven Straight away and took it off the profile. Only the two workout delete paths ask for the impact (`HistoryWorkoutCard.tsx`, `WorkoutLoggerScreen.tsx:2761`).

## 8. Quality of the look

Every border and badge was drawn at 24, 40, 72 and 120 px at density 2 and 3, light and dark (`shots/c-art-*.png`, `small.png`, `small-dark.png`). Winter and Halloween were seen at preview size only.

- **Crisp at every size.** They are vectors with no filters, 38 to 130 shapes each.
- **One family.** Same ring, crest and banner, and each tier is visibly grander: silver edge, then gold sun, wings, then a pastel crown.
- **At 72 and 120 px** all are distinct.
- **At 38-40 px** colour separates the sets, but tiers I and II of a set look the same, and the numeral cannot be read.
- **At 24 px** only colour and spikes survive. On Dark, the navy and black sets (On the Clock, Night Shift, Deadlift I, Long Haul I) nearly vanish.
- **Close pairs when small:** Seven Straight and Press Club (green), Marathon Month and First Steps (orange), On the Clock and Night Shift (blue).
- **Mythic sheen:** a pale bar about 6% of the ring long circles the frame. On still avatars it stays put at the upper right as a small grey smudge (`z6.png`). My art sheets draw it at the lower right, which is a fault of the sheets.
- **Mythic popup:** the aurora stops at the header, leaving a hard dark band across the top (`z1.png`).

### Wrapping and layout at 390 px (seen)

- "Deadlift Club I" and "Cardiomaniac I" leave a lone "I" on the second line.
- The tier buttons I to V do not fit, so **V sits alone on a second row** (`sheet9.png`).
- Pound for Pound and Four Seasons sit alone on a row.
- With a grand border worn, the name breaks as "Hayden / Heavy" and "Joined December / 2026" (`sheet6.png`). Without one, both fit on one line.
- In head to head, the friend's frame covers the end of their name ("Hayden He...").
- The "9d" and "Soon" chips cover the crest of the event borders.
- "Border updated" covers the Collection's title and X while it shows.

### Frames (software drawing, one run each)

| Screen | Frames a second |
| --- | --- |
| Popup, Common and Epic (settled) | 60 |
| **Popup, Mythic (settled)** | **30-35** |
| Same, with the aurora held still or hidden | 60 |
| Profile, no border worn | 54-58 |
| Profile, Common to Mythic worn | 52-58, so no clear cost |
| Profile with the processor slowed 4x: no border, Mythic | 45, 22 |
| **Collection open and idle** | **34-36** |
| Same, border animation off | 32 |
| Same, all animation off | 60 |
| Same, backdrop blur off | 52 |

- **The Mythic popup's cost is one effect:** an endless spin and hue shift on an aurora with a 60 px blur (`unlockSpotlight.css:430-441`). It runs until the popup closes.
- **The Collection's cost is not the borders.** With border animation off, the only thing still moving was the ripple on today's calendar ring on the profile behind (`calendar-today-ring-ripple`). The 6 px backdrop blur has to be redrawn for each of its frames. Any popup over a screen with that ring is likely to pay the same, which I did not test.
- **Opening the Collection** took 0.8 to 1.4 s on sample-heavy and 0.1 to 0.8 s on sample-regular when opened soon after launch, on shared cores. After the background read finishes, 0.1 s.

## 9. Not checked

- Phone hardware, haptics, VoiceOver and TalkBack.
- Real friend sessions, so the Trained Together popups are unseen.
- Users ahead of the server's time zone. The code uses the server's date, so their award could wait until the server's midnight (code only).
