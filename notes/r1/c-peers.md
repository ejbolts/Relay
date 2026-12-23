# C-peers: how comparable apps handle what Relay is refining

Round 1, investigate only. No repository file was changed. Date of research: 23 December 2026.

## How to read this

- **Fact** = stated by the linked source. **Reading** = my interpretation. **Relay** = checked in the code or on screen, with the place named.
- **Limit on sources.** Direct page fetches were refused by this environment's network rules (tried StatCounter, Duolingo, Lenny's and Hevy). Web sources below were therefore read as **search excerpts, not full pages**. Exceptions read as primary text from GitHub: WebKit source, caniuse data, W3C WCAG 2.5.8, web.dev sign-up guidance, GOV.UK names and passwords patterns, ThumbHash README.
- **Source quality.** Most "what works" numbers come from the company selling the product (Duolingo above all) and are not independently checked. Research papers are marked as such. Forum posts and App Store reviews are anecdotes.
- **Relay on screen.** I ran `develop`'s built app on loopback port 8171 with `sample-regular`, only to look at three foldable sizes (topic 9) and the Start menu. I did not time anything, run tests or complete a workout. The server is stopped.
- Anything about the native app is a **suggestion, not tested on Android/iOS**.
- Learn from approaches only. No artwork, names or branding should be copied.

---

## 1. Sign-up

### Facts

| App or source | What it does |
| --- | --- |
| Hevy | Sign in with email or username plus password, Google or Apple ([help](https://help.hevyapp.com/hc/en-us/articles/34462203494679)). A third-party teardown lists welcome carousel, units, sign-up form, then a "how did you hear" survey ([ScreensDesign](https://screensdesign.com/apps/hevy-workout-tracker-gym-log/?vs=212387)). Invites go by messaging apps, contacts or a copied link ([Hevy](https://www.hevyapp.com/features/content-feed/)). |
| Strava | First and last name both required ([help](https://support.strava.com/en-us/articles/15402135-how-do-i-change-my-display-name-and-profile-bio)). |
| Discord | Said about half of friend requests failed, partly from a missing number tag or wrong capitals. Moved to a unique lowercase username plus a free display name ([blog](https://discord.com/blog/usernames), [help](https://support.discord.com/hc/articles/12620128861463)). |
| Instagram | Web sign-up fills in an available username. It can be changed later ([help](https://help.instagram.com/182492381886913), [Later](https://later.com/blog/instagram-usernames/)). |
| web.dev (primary) | "Don't insist on a username unless (or until) you need one"; let people change it; use `autocomplete="username"` ([web.dev](https://web.dev/articles/sign-up-form-best-practices)). |
| GOV.UK (primary) | One name field fits the widest range of names; `autocomplete="name"`, `spellcheck="false"` ([names](https://design-system.service.gov.uk/patterns/names)). Allow pasting into password fields ([passwords](https://design-system.service.gov.uk/patterns/passwords/)). |

**Evidence.** In a 22-person study, checking a field after leaving it was 7 to 10 seconds faster than checking on every key; for username and password, checking while typing after a short pause worked well ([A List Apart](https://alistapart.com/article/inline-validation-in-web-forms/)). Baymard advises against early errors, clearing an error as soon as it is fixed, and showing a positive state ([Baymard](https://baymard.com/blog/inline-form-validation)). Duolingo reported about 20% more daily users after moving sign-up later ([First Round](https://review.firstround.com/the-tenets-of-a-b-testing-from-duolingos-master-growth-hacker/)).

**Not found:** any controlled study of username suggestions, and any NN/g or Baymard study of a single password field against a repeated one. The "22% more success from inline validation" figure is widely repeated; I could not confirm it.

### What this means for Relay

- Relay: `AuthScreen.tsx` asks Name, Username, Password, then Invite code when needed. Name first matches Discord's split and lets the username be suggested from the name. **Keep the order.**
- Relay: both username and display name must be unique (`accounts.py`, `UsernameTakenError` and `DisplayNameTakenError`), and I saw a clash reported only after submitting. **Reading:** fill in a suggested username from the name, editable, and check it after a short pause.
- A live check tells anyone whether a username exists. The submit already does (409 `username_taken`), so a check adds speed rather than a new leak. **Reading:** rate-limit it, and require a valid invite code first when invites are on.
- Unique display names are unusual here: Discord's are free-form. Relay needs it for Forgot username, so keep it, but say so at the field, because "Another account already uses that name" is surprising for a real name.
- Carry an invite code from a link or QR into the form so it is never typed.

---

## 2. Logging a set quickly

### Facts

| App | Pattern |
| --- | --- |
| Hevy | "Previous" column; tap a value to fill it. A setting picks previous values from any workout or the same routine ([help](https://help.hevyapp.com/hc/en-us/articles/34105442929943-Previous-Workout-Values-Vs-Routine-Values-How-to-Adjust-in-Settings)). Ticking a set starts rest; 15 s adjust, skip, default per exercise ([rest timer](https://www.hevyapp.com/features/workout-rest-timer/)). Separate volumes for timer, tick and live record ([settings](https://www.hevyapp.com/features/workout-settings/)). Sets can be ticked from the lock screen ([help](https://help.hevyapp.com/hc/en-us/articles/35649846517399)). |
| Strong | Tick completes the set, swipe deletes; rest starts at once with separate warm-up and working times ([first workout](https://help.strongapp.io/article/229-my-first-workout), [rest](https://help.strongapp.io/article/231-rest-timer)). One reviewer complains the tick target is small and mis-taps open the editor ([App Store](https://apps.apple.com/za/app/id464254577)). |
| JEFIT | Every set pre-filled from last time ([feature](https://www.jefit.com/features/log-track)). Users asked where the timer had gone after a redesign ([post](https://www.jefit.com/post/99590709/how-does-the-app-timer-or-countdown-work-since-the-new-look-i-can-t-figure-it)). |
| Fitbod | Timer starts on logging, with tone or vibration; tap to edit, saved automatically ([help](https://help.fitbod.me/hc/en-us/articles/360006340194)). |
| Alpha Progression | Recommends weight and reps per set from history, today's sets, targets and the weights you own ([site](https://alphaprogression.com/en)). |
| Boostcamp | Shows last weight, automatic rest, plate calculator ([site](https://boostcamp.app/workout-tracker)). |
| Liftin' | Swipe between exercises; double-tap gesture on the Watch ([App Store](https://apps.apple.com/app/id1445041669)). |

**Evidence.** About 1,300 people observed in 2013: roughly half held the phone one-handed and thumbs made about 75% of interactions; large-phone owners used two hands about 70% of the time ([UXmatters](https://uxmatters.com/mt/archives/2013/02/how-do-users-really-hold-mobile-devices.php)). It is old, and phones have grown. On iOS the keyboard covers the page and `interactive-widget` is unsupported ([WebKit bug](https://bugs.webkit.org/show_bug.cgi?id=259770), [caniuse](https://caniuse.com/mdn-html_elements_meta_name_viewport_interactive-widget)).

### What this means for Relay

- The shared standard is: last values shown, one tap completes the set, rest starts by itself. Relay's README describes previous-session suggestions, rep ranges and rest alerts, so it is at parity on paper. The remaining gains are tap count and target size, which another reviewer should measure.
- The tick is the most-used control in the app. Give it the largest target on the row and space from the weight and reps fields.
- Never move the rest timer behind an icon; JEFIT's users noticed.
- Lock-screen logging is a real gap for a web app. **Suggestion, not tested on Android/iOS:** a native Live Activity or ongoing notification with "mark set done".

---

## 3. Celebration moments

### Facts

- **At the set.** Hevy shows a live record notice when the set is ticked, and it can be turned off ([track workouts](https://www.hevyapp.com/features/track-workouts/), [settings](https://www.hevyapp.com/features/workout-settings/)).
- **At the finish.** Hevy shows the ordinal ("472nd workout"), records, and the weekly streak on the week's first workout, then swipeable share cards ([workout log](https://www.hevyapp.com/features/workout-log/), [calendar and streak](https://help.hevyapp.com/hc/en-us/articles/35380117933207-Track-Your-Workout-Consistency-with-the-Calendar-and-Streak-Features), [share cards](https://www.hevyapp.com/features/shareable/)).
- **Milestones.** Duolingo says a dedicated streak-milestone animation raised new learners still active a week later by 1.7% ([blog](https://blog.duolingo.com/streak-milestone-design-animation/)).
- **Regular reports.** Hevy has a monthly report ([Hevy](https://www.hevyapp.com/features/monthly-report/)). I found no detail on weekly recaps in Garmin, Strava or Apple.

**Year in review, as it stands this December**

| App | Approach |
| --- | --- |
| Hevy | Free; needs 10 workouts; top month, exercises, supporters, longest streak, records ([help](https://help.hevyapp.com/hc/en-us/articles/35700454899991)) |
| Strava | 2025: put behind the subscription, and criticised for it ([road.cc](https://road.cc/content/news/strava-year-sport-now-only-subscribers-317425), [T3](https://www.t3.com/tech/dear-strava-we-have-a-paywall-problem-thats-gone-a-step-too-far)). 2026: adds collectible cards with rarity, a head-to-head with a friend and 20+ share images; needs 3 activities ([9to5Mac](https://9to5mac.com/2026/12/11/strava-revamps-its-annual-fitness-recap-with-new-insights-collectible-cards-more/)) |
| SmartGym | 18 chapters, each shareable, one summary card, refreshes daily to 31 December ([9to5Mac](https://9to5mac.com/2026/12/10/smartgym-8-2-rolls-out-with-a-completely-redesigned-year-in-review/)) |
| Whoop | Year-on-year comparison and a final share card ([Android Authority](https://androidauthority.com/whoop-2026-year-in-review-3744128)) |
| Duolingo | From about 7 December; ends on a learner type and share card ([blog](https://blog.duolingo.com/2026-year-in-review/)) |

**Accessibility.** Motion triggered by interaction should be possible to turn off (WCAG 2.3.3, AAA: [W3C](https://w3.org/WAI/WCAG21/Understanding/animation-from-interactions)). Automatic movement over 5 seconds needs a way to pause it (WCAG 2.2.2, level A: [web.dev](https://web.dev/learn/accessibility/motion)).

### What this means for Relay

- Relay already has the live record toast (`WorkoutLoggerScreen.tsx`, `newPrCelebrations`), a finish summary with changes from last time, share cards, a weekly review, and unlock celebrations with reduced-motion rules (`unlockSpotlight.css`). This is level with or ahead of the lifting apps above.
- **Biggest gap: no year in review** (I searched the web and mobile source for it and found none). Ingredients already exist: records, volume, muscles, friends trained with, borders and badges earned. **Reading:** free, private until shared, a minimum history (Hevy uses 10 workouts), body weight left out of anything shareable by default.
- Timing: competitors launched 7 to 11 December. A rushed one this week would be late; it is a strong candidate for early December 2027. A smaller "your 2026" within the weekly review is possible in early January.
- Cheap addition to the finish summary: the ordinal ("Your 44th workout"). It is always true, never lost, and gives every session one good thing.
- Keep the scale of a celebration tied to rarity, which Relay's five grades do.

---

## 4. Badges, levels and frames

### Facts

| App | Ladder | Progress and display | Can it be lost? |
| --- | --- | --- | --- |
| Garmin | Badge points lead to levels 1 to 10; repeatable badges count up ([blog](https://garmin.com/en-GB/blog/get-more-out-of-garmin-connect-with-new-badges-to-earn)) | Monthly challenges need joining ([blog](https://www.garmin.com/en-US/blog/general/garmin-connect-challenges/)); users ask for the points table ([forum](https://forums.garmin.com/apps-software/mobile-apps-web/f/garmin-connect-web/287826/)) | Not stated |
| Strava | Trophy Case, newest four on the profile ([help](https://support.strava.com/en-us/articles/15402068-the-strava-trophy-case)) | Monthly challenges | Local Legend is a rolling 90 days and can be lost ([DC Rainmaker](https://dcrainmaker.com/2020/06/strava-legends-feature.html)) |
| Nike Run Club | Colour levels at 0, 50, 250, 1,000, 2,500, 5,000 and 15,000 km ([Nike](https://www.nike.com/help/a/nrc-run-level)) | Lifetime distance | No, by my reading, since it is cumulative |
| Zwift | Badges carry XP; some hidden; 100+ levels ([badges](https://zwiftinsider.com/badges/), [levels](https://zwiftinsider.com/points-levels-unlocks/)) | Levels unlock items | Not stated |
| Peloton | Extended to 10 years and 10,000 workouts when members ran out ([PeloBuddy](https://www.pelobuddy.com/streaks-milestones-extended/)) | Achievements tab | Not stated |
| Apple | Monthly challenge set from recent history. Users report targets made unreachable by injury or age ([thread](https://discussions.apple.com/thread/256111936)) | Earned and in progress listed | Not stated |
| Strength Level | Five tiers by body weight and sex ([standards](https://strengthlevel.com/strength-standards/squat-vs-strict-curl/kg)) | Per lift | Not stated |
| Pokemon GO | Bronze to platinum, about ×10 a step, for example 10, 100, 1,000, 10,000 km ([Sportskeeda](https://sportskeeda.com/pokemon/all-pokemon-go-medals-platinum-medals-catch-bonus-and-more)) | Count on each medal | Not stated |
| JEFIT | Redeemable points ([FAQ](https://www.jefit.com/support/faq)) | One reviewer said half their workouts earned none ([App Store](https://apps.apple.com/us/app/workout-tracker-gym-log-exercise-trainer-by-jefit/id449810000)) | Not stated |

- **Rarity.** Steam shows the share of all players; those under 10% glow in the library ([PC Gamer](https://www.pcgamer.com/rare-achievements-glow-in-the-new-steam-library)). PlayStation has four bands by share of players ([Sony](https://rd.playstation.com/document/ps4/game/trophy.html)). Xbox gives rare unlocks their own sound and shows the percentage ([Xbox](https://news.xbox.com/en-us/2016/11/10/xbox-holiday-update/)).
- **Trying on.** Discord lets members preview frames and effects before getting them, and Reduced Motion tones them down ([FAQ](https://support.discord.com/hc/articles/17162747936663), [decorations](https://support.discord.com/hc/articles/13410113109911)).
- **Visibility.** Duolingo says its first badges raised daily users 2.4% ([First Round](https://review.firstround.com/the-tenets-of-a-b-testing-from-duolingos-master-growth-hacker/)), then redesigned them because they were buried in the profile ([blog](https://blog.duolingo.com/achievement-badges/)).
- **Head start (research).** 34% finished a loyalty card that began with two stamps filled, against 19% with an equivalent empty card ([Coglode](https://www.coglode.com/nuggets/endowed-progress-effect), [paper](https://msbfile03.usc.edu/digitalmeasures/jnunes/intellcont/Endowed%20Progress%20Effect-1.pdf)).

### What this means for Relay

- Relay's structure (families, five rarities, dates, pace notes, four pinned badges, a warning before a delete that loses one) compares well. Permanence for earned items is a strength worth stating to users.
- **Do not show "earned by X%" on a small private server.** With 8 accounts, one person is 12.5% and it can point at who has not done something. Relay's rarity labels describe difficulty, which works at any size. "Two of your friends have this" is a friendlier alternative.
- Show the nearest one or two items where people already look (finish summary, weekly review), not only in the collection. The weekly review already names the closest.
- Give credit from existing history, never start at zero. Relay works items out from logged history, so this holds, except that CSV imports do not count (`profile_borders.py`). Say so plainly near an imported history, or a newcomer with years of data will think it is broken.
- Ladders run out for the keenest; Peloton had to extend. Adding a tier is safe under the earned-items rule; raising an old one is not.
- **Minor, from code:** `UnlockSpotlight.tsx` marks the *whole* queue seen as soon as the first celebration is on screen. Closing the app on the first of five means the other four are not celebrated later. They remain in the collection.

---

## 5. Streaks, rest, and harm

### Facts: how streaks work elsewhere

| App | Unit | Slack or repair |
| --- | --- | --- |
| Hevy | **Weeks** with at least one workout | A workout logged into a missed week restores it ([streaks](https://help.hevyapp.com/hc/en-us/articles/34467766576279)); shows rest days neutrally ([calendar](https://help.hevyapp.com/hc/en-us/articles/35380117933207-Track-Your-Workout-Consistency-with-the-Calendar-and-Streak-Features)) |
| Strava | **Weeks**, any activity type | A late upload restores it ([help](https://support.strava.com/en-us/articles/15401580-streaks-on-strava)) |
| Fitbod | **Weeks** meeting your own goal | None ([help](https://help.fitbod.me/hc/en-us/articles/360013245993)) |
| Peloton | **Weeks**, and days | On-platform only ([blog](https://www.onepeloton.com/blog/secret-to-workout-streaks)) |
| Zwift | **Weeks** | Automatic savers, one per 12 weeks, hold two ([Zwift Insider](https://zwiftinsider.com/week-streaks)). One rider ended a 7-week streak on learning savers start at 12 ([blog, anecdote](https://fitisafeministissue.com/2025/12/29/sam-says-goodbye-to-her-zwift-streak-and-makes-plans-for-the-new-year/)) |
| Apple | Days of closed rings | Pause up to 90 days without losing the streak; goals per weekday ([Apple](https://www.apple.com/tn/newsroom/2024/09/watchos-11-is-available-today/), [iMore](https://www.imore.com/health-fitness/apple-watch/how-to-pause-activity-streaks-in-watchos-11)) |
| Oura | Goals | Rest Mode pauses goals, eases back over up to 7 days ([Oura](https://ouraring.com/blog/ouras-new-rest-mode-helps-optimize-your-recovery/)) |
| Gentler Streak | Days | Rest days keep it; sick, injured and holiday status ([App Store](https://apps.apple.com/us/app/gentler-streak-workout-tracker/id1576857102)) |
| Duolingo | Days | Separating the streak from the daily goal gave +3.3% day-14 retention, though fewer met daily goals ([blog](https://blog.duolingo.com/improving-the-streak/)) |

### Facts: research

- **A broken streak lowers the chance of continuing**, more so when people blame themselves and less when it can be repaired (Silverman and Barasch, [abstract](https://udspace.udel.edu/items/42ce576b-8e1f-429a-8541-e29e48dbcfbb)). The author suggests not highlighting broken streaks ([University of Delaware](https://udel.edu/udaily/2024/march/power-of-streaks-motivation-jackie-silverman)).
- **Built-in slack helps:** step goals with "emergency reserves" were met on up to 40% more days (Sharif and Shu, [paper](https://anderson-review.ucla.edu/wp-content/uploads/2021/03/Sharif-Shu_EmergencyReserveFailure_OBHDP2019.pdf)).
- **Rewarding the return works:** across 61,293 gym members, the best of the tested programmes gave a small bonus for coming back after a missed workout, with 27% more visits. Only 8% of programmes had effects that lasted ([Penn](https://penntoday.upenn.edu/news/wharton-study-best-ways-boost-workout-habits), [record](https://authors.library.caltech.edu/records/mys88-cc756)).
- **Training daily is not needed for growth:** at equal weekly volume, frequency made no meaningful difference ([PubMed](https://www.pubmed.gov/30558493/)).
- **Praise-seeking and stress:** in 272 cyclists, seeking praise went with obsessive passion and stress; giving support went with the healthier kind ([Galway](https://universityofgalway.ie/about-us/news-and-events/news-archive/2020/january/study-finds-the-use-of-fitness-apps-associated-with-both-positive-and-negative-wellness-outcomes.html)). A correlation.
- **Disordered eating:** two 2025 reviews (38 and 27 studies) link diet and fitness app use with symptoms, more so for weight and shape motives. No proof of cause ([Flinders](https://news.flinders.edu.au/blog/2025/02/22/fitness-apps-fuelling-disordered-eating/), [PMC](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC12547374/)). In 24 women with self-identified eating disorders, a heavy focus on numbers and some kinds of feedback made symptoms worse ([PMC8485346](https://pmc.ncbi.nlm.nih.gov/articles/PMC8485346)).
- **Not found:** any study tying gamification to overtraining injury. Writing on "streak anxiety" is mostly opinion.

### What this means for Relay

**This is the clearest mismatch I found.**

- Relay: the Home and Consistency streak counts **consecutive calendar days with a workout** (`tracker.py`, about line 4084; `homeStats.ts` prints "N-day streak"; `ConsistencyCard.tsx`; `sharing.py` for shared profiles). A person following a four-day split perfectly sees it reset every rest day, although their split has planned rest days.
- **Reading, main suggestion:** show weeks. Best version: consecutive weeks meeting the split's planned days or the person's own target. Simplest: weeks with at least one workout, as Hevy and Strava do. Change web and mobile together through a shared rule. Keep the existing response field with its meaning and **add** a new one, since older installed apps read it.
- Late logging should restore a week. The Home streak is calculated from workout dates, so it would.
- Add a pause for illness, injury or travel that freezes the count.
- When one ends, say little: "Best: 9 weeks" and a next step. The border page shows a "Streak ended" line; consider "Best" first.
- Mark the comeback: a quiet "Good to have you back" on the first workout after a gap. It has the strongest evidence in this file and costs little.
- **Borders:** Seven Straight, Locked In and Hundred Days count days in a row of workout, cardio **or weigh-in**. That avoids forcing daily training, but a 100-day run can then be kept alive by daily weighing. **Reading:** the wrong nudge for people at risk. Any change must keep every holder, so the safe route is to **widen** what counts (for example a planned rest day), not remove weigh-ins.
- I saw no border or badge for reaching a body-weight goal. **Keep it that way.**

---

## 6. Social

### Facts

- **Strava:** kudos went with more running in a one-year study of clubs, and in most clubs the influence of peers mattered more than kudos ([Running Magazine](https://runningmagazine.ca/?p=91520), [Vox](https://www.voxweb.nl/en/what-kudos-can-do-for-your-motivation-and-sports-pleasure)). An activity can be muted from feeds and still count ([help](https://support.strava.com/en-us/articles/15401718-mute-activity)). Group challenges include a shared goal with no ranking ([help](https://support.strava.com/hc/en-us/articles/360061360791-Group-Challenges)).
- **Hevy:** compares two people over chosen periods, with exercises in common ([help](https://help.hevyapp.com/hc/en-us/articles/38223346135191)); leaderboards only among people you follow ([feature](https://www.hevyapp.com/features/gym-leaderboard/)).
- **Apple:** a 7-day contest scored on each person's own ring percentages, capped at 600 points a day ([support](https://support.apple.com/guide/watch/apd68a69f5c7)).
- **Peloton:** small invite-only teams ([teams](https://www.onepeloton.com/teams)).
- **Duolingo:** a shared streak goes with 22% higher likelihood of a daily lesson (correlation), limited to five friends ([blog](https://blog.duolingo.com/product-lessons-friend-streak/)); pairs share a total over five days ([blog](https://blog.duolingo.com/friends-quests/)).

**Research points both ways**

- Rewarding pairs only when they went together raised gym visits 35%, and the less active partner gained most ([Berkeley](https://newsroom.haas.berkeley.edu/research/friends-with-health-benefits-how-the-buddy-system-pays-off-when-pursuing-goals/)).
- In a trial of about 800 students, social comparison raised class attendance about 90%; support alone did not ([PMC5008041](https://pmc.ncbi.nlm.nih.gov/articles/PMC5008041/)). In STEP UP, only the competition group kept its gain afterwards ([PMC6735420](https://pmc.ncbi.nlm.nih.gov/articles/PMC6735420)).
- Leaderboards can also put some people off ([JMIR](https://www.jmir.org/2026/1/e85823)), including teenagers given trackers ([TechCrunch](https://techcrunch.com/?p=1522458)).

### What this means for Relay

- With a handful of friends a feed goes quiet easily. The best-supported small-group feature is **training together**, which Relay has and rewards with badges. Make it easier to find rather than adding leaderboards.
- One new idea worth weighing: an opt-in **shared weekly goal** for two to five friends ("12 workouts between us this week"), with no ranking and no blame for who fell short.
- Keep comparison opt-in and between friends. Where fairness matters, compare each person with their own target, not absolute kilograms.
- Make giving support quick (one-tap reactions on the feed card). Avoid totals of reactions received as a score.

---

## 7. Empty states, first week, and lapsed users

### Facts

- Empty states should say what is going on, teach a little and offer a direct action, and never say "nothing here" while still loading ([NN/g](https://nngroup.com/articles/empty-state-interface-design)).
- In a 70-person test, people who read app tutorials did no better than those who skipped (91% against 94% success) and were slower ([NN/g](https://www.nngroup.com/articles/mobile-tutorials/)).
- In 389,481 Fitbod users, distinct workout days in the first 28 days best predicted staying; about 10% of beginners were still adherent at 12 months ([Frontiers](https://www.frontiersin.org/journals/sports-and-active-living/articles/10.3389/fspor.2026.1855668/full)). Observational and co-written by the company.
- Across health-app studies a median 70% stopped within 100 days ([PMC11694054](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC11694054/)).
- Gym visits rise at the start of a week, month and year (Dai, Milkman and Riis, [paper](https://faculty.wharton.upenn.edu/wp-content/uploads/2014/06/Dai_Fresh_Start_2014_Mgmt_Sci.pdf)).
- Duolingo says about 5% of daily users are returning after 30+ days ([blog](https://blog.duolingo.com/back-from-the-brink-what-duolingo-learned-about-its-resurrected-users)). A third-party teardown says its reminders stop once ignored for a while ([Growth Dives](https://growth-dives.kit.com/posts/growth-dives-duolingo-s-6-step-reactivation-experience)).

### What this means for Relay

- Relay has a five-screen guided tour, tips and setup guides. The evidence favours help in context over a tour, so keep the tour short and easy to skip. (A first-run welcome and sample-data banner was retired in `FEATURE-DECISIONS.md`; I am not proposing it again.)
- Aim the first week at one thing: a first logged workout, then a second. Every empty screen should have one obvious action leading there.
- For someone returning after two weeks or more: open on the next workout, not a zero streak or a wall of missed days; offer slightly lighter weights if the logic allows; hold back stacked popups (What's new, weekly review, unlocks).
- January is the natural moment for returning users. The existing New Year border (12 days in January) fits, and allows rest.

---

## 8. Performance feel

### Facts

- **Skeletons are not a sure win.** In one 2017 mobile test, a spinner was perceived as shorter than a skeleton ([Viget](https://viget.com/articles/a-bone-to-pick-with-skeleton-screens)); a small study slightly favoured slow, steady skeletons ([UX Collective](https://uxdesign.cc/what-you-should-know-about-skeleton-screens-a820c45a571a)).
- **Responsiveness target:** Interaction to Next Paint of 200 ms or less at the 75th percentile; over 500 ms is poor ([web.dev](https://web.dev/articles/inp)).
- **Linear** feels instant through local data, immediate writes and a queue sent afterwards ([third-party analysis](https://dev.to/0xgosu/why-linear-feels-fast-local-data-small-updates-and-product-discipline-1m53)).
- **Duolingo Android:** on entry-level phones, the share waiting 5+ seconds to open fell from 39% to 8%, and opens that reached the app rose from 91% to 94.7% ([blog](https://blog.duolingo.com/android-app-performance/)).
- **Image placeholders:** ThumbHash stores more detail than BlurHash in similar space, plus the aspect ratio and transparency ([README](https://github.com/evanw/thumbhash)); about 28 bytes an image ([Mux](https://www.mux.com/blog/blurry-image-placeholders-on-the-web)).

### What this means for Relay

- The pattern of the fast apps is to show stored data at once and update quietly. Relay has the parts (offline store, cached tab panels, collection prefetch, finished-workout queue). The gain is likely in applying them everywhere, not in more skeletons.
- Use a skeleton only with nothing stored to show, matched to the final layout so nothing jumps.
- Relay: I found no blurhash or thumbhash use in the web or backend source. A small additive hash on photo responses would stop feed photos popping in. Reserve the photo's height first; that matters more than the blur.
- Test on a slow Android profile, not only a fast laptop.

---

## 9. Phone layout conventions

### Size table: corrections to the brief

All CSS pixels. Real page height is lower than the screen height because of browser bars and safe areas.

| Size | Verdict | What it represents |
| --- | --- | --- |
| 320x568 | Keep | Smallest old iPhone; also stands in for large text and zoom |
| 344x882 | Keep | Narrow foldable cover |
| 360x780 | Keep (core) | Compact Galaxy. 360x800 is more common worldwide (9.19% against 3.03%) and behaves the same |
| 375x667 | Keep | iPhone SE class: the short-height test |
| 390x844 | Keep (core) | iPhone 12 to 14, 16e, 17e |
| 402x874 | Keep | iPhone 16 Pro, 17, 17 Pro, 18 Pro |
| 412x915 | Keep | Large Pixel and Galaxy |
| 440x956 | Keep (core) | iPhone 16, 17 and 18 Pro Max |
| 690x829 | Keep | Unfolded book-style foldable (Pixel 10 Pro Fold reported about 692x717, so also try shorter) |
| **384x832** | **Add** | 6.61% worldwide, 10.6% in Europe: the largest omission by share |
| **393x852** | **Add** | iPhone 14 Pro, 15, 16; also covers Android 393x873 (3.91%) |
| **466x678** | **Add** | iPhone Duo closed: wide and **short** |
| **669x951** | **Add** | iPhone Duo open; also try 951x669 |
| 420x912, 430x932 | Optional | iPhone Air; 15 Pro Max class. Covered by the 320 to 440 width sweep |
| 375x812, 414x896 | Optional | Older iPhones. Covered by the sweep |

Sources: [StatCounter worldwide, Nov 2026](https://gs.statcounter.com/screen-resolution-stats/mobile/worldwide), [Apple iPhone 18 Pro](https://www.apple.com/ca/iphone-18-pro/specs/), [Apple iPhone Duo](https://www.apple.com/iphone-duo/specs/), [Duo sizes, TestMu](https://www.testmuai.com/blog/iphone-screen-sizes/), [Duo sizes, Apple forum](https://developer.apple.com/forums/thread/845505), [Android sizes](https://screensizechecker.com/devices/android-viewport-sizes), [iPhone sizes](https://screensizechecker.com/devices/iphone-viewport-sizes). Point sizes for most iPhones are Apple's pixel figures divided by three (my arithmetic). For the Duo's inner screen that would give 626x890; 669x951 is the figure reported from devices and App Store Connect, so treat it as likely, not certain. The wide Galaxy Z Fold8 cover is a similar short, wide shape ([Engadget](https://engadget.com/2220490/samsung-galaxy-z-fold-8-launch-date-price-new-design/)); I found no published layout size for it.

**Do not trust 414x896 in StatCounter** (12.29% worldwide, 25.7% in Australia). WebKit's fingerprinting protection reports a fixed screen size, and any iPhone wider than 390 comes back as 414x896 when it applies ([source, primary](https://raw.githubusercontent.com/WebKit/WebKit/main/Source/WebKit/WebProcess/WebPage/ios/WebPageIOS.mm)). That this explains the chart is my inference. Relay's source has no `screen.width` or `screen.height`, which is right: use the viewport.

### Seen in Relay at the new foldable sizes

`sample-regular`, Home, Training, Social and Body at 466x678, 669x951 and 951x669: **no sideways overflow** (page width equalled window width in all 12) and no console errors.

- 466x678: works; two full cards and the top of a third show above the tab bar on Home.
- 951x669: content is a centred single column with wide empty margins, and the floating tab bar covers part of the content. Usable, not adapted.
- Seen in passing at **390x844**: "Romanian Deadlift" and "Standing Calf Raise" wrap to two lines in Home's Up next card, because names and numbers share two columns. Not at 466. This is the kind of wrapping the owner dislikes.
- Not checked: live workout, sheets, forms or the keyboard at these sizes.

Screenshots: `/tmp/relay-review/c-peers/sheet-466x678.png`, `sheet-669x951.png`, `sheet-951x669.png`, `sheet-live.png` (the Start menu; the third panel is 390x844).

### Touch targets and text size

| Rule | Size |
| --- | --- |
| WCAG 2.2, 2.5.8 (AA) | 24x24, or spaced so 24 px circles do not overlap; other exceptions apply ([W3C, primary](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html)) |
| WCAG 2.5.5 (AAA) | 44x44 ([W3C](https://www.w3.org/WAI/WCAG22/Understanding/target-size-enhanced)) |
| Apple | 44 pt (secondary sources only) |
| Android | 48x48 dp ([Google](https://support.google.com/accessibility/android/answer/7101858)) |

About a third of 1.5 million iOS users changed their text size ([Q42 data, quoted on dev.to](https://dev.to/sigute/accessible-text-scaling-for-android-1ham)). Wrapping checks at default size only miss these people.

### Haptics on the web

- `navigator.vibrate` works in Chrome and Samsung Internet on Android; not in Safari on iOS or Firefox for Android ([caniuse, primary data](https://caniuse.com/vibration)). It needs an earlier tap, and may do nothing in silent mode ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Vibration_API)).
- On iOS a real tap on an `<input type="checkbox" switch>` gives a native tick. Scripts that triggered it reportedly stopped working in iOS 26.5 ([WebKit bug](https://bugs.webkit.org/show_bug.cgi?id=285120), [report](https://discuss.flarum.org/d/39406/17)). **Do not build on it.**
- Android's advice is "less is more" ([Android](https://developer.android.com/develop/ui/views/haptics/haptics-principles)).

### What this means for Relay

- Add 384x832, 393x852, 466x678 and 669x951 to the review sizes, plus one pass with larger text.
- Aim for 44 px on anything used during a workout, 48 for the set tick, and treat 24 with spacing as the floor elsewhere.
- Web vibration: my search matched only `EdgeSwipeBack.tsx`. A very short pulse on set tick and rest end is a cheap Android extra, never the only signal. The native app already has a haptic vocabulary (`mobile/src/ui/haptics.ts`).

---

## Suggested order, by evidence and effort

1. Weekly streak on Home and profiles (web and mobile, additive field). Strong peer agreement, good research, small to medium work.
2. Comeback message after a gap. Best single result in the research; small.
3. Fix the two-column wrap in Up next at 390; add the four sizes to testing. Small.
4. Username suggestion and availability check. Small to medium; convention rather than proof.
5. Workout ordinal in the finish summary. Very small.
6. Pause for illness or travel. Medium.
7. Year in review for December 2027. Larger; clear gap.
8. Shared weekly goal for small groups. Larger; test the appetite first.

## Gaps

- Not found: Nike Training Club streak or onboarding detail; weekly recaps in Garmin, Strava or Apple; a Strava "welcome back" flow; studies on username suggestions; the Fold8 cover's layout size.
- Gravitus covered only from its [App Store page](https://apps.apple.com/us/app/gravitus-gym-workout-tracker/id965383840) (props, comments, record celebration).
- Company figures were not independently checked. Hevy's and Zwift's rules may have changed since the pages were indexed.
