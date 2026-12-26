# Not built: ideas, and decisions for the owner

## Decisions for the owner

| Question | Recommendation |
| --- | --- |
| **Records follow body weight.** A person who gains weight and lifts their heaviest ever gets no record; one who loses weight gets one for lifting less (76 "records" in a 20-week test with unchanged weights) | Count a record when the estimated one-rep max itself is the best ever **or** the body-weight one is. Nobody loses a record. It touches stored records, the feed and several rewards, so it deserves its own decision |
| **Season targets.** Somebody who trains three times a week finished 3 of 20 seasons in five simulated years, because one missed session is enough to fail. The numbers were set on purpose this month, so they are unchanged | Lower them to what three sessions a week with a two-week holiday can reach: New Year 10, Winter 30, Halloween 10, Christmas 8. Holders keep theirs |
| **A default rest time for new accounts.** The timer is "On" but nothing starts, because the default rest is None, as decided in #425 | 1:30 for new accounts only |
| **Home cards at a third of the width** still cut off their text (Sets per muscle, Check-in, Friends) | Stop these cards at half width. It would change saved layouts, so it is not changed here |
| **An email address at sign-up**, so that a forgotten username or password does not need an admin | Worth it once an email service is chosen; it costs money and needs a privacy note |
| **Registering still tells a person with a valid invite code whether a name is taken, without a limit** (as before) | Limit failed registrations the way the new check is limited |
| **Weigh-ins alone earn Seven Strong, Locked In and Hundred Days**, as they always did: 100 weigh-ins in 200 days make an Epic border without one workout | Count only training for new holders, and keep every border already earned. It is stricter than today, so it is not changed here |
| **Two people sharing one phone.** When another account signs in, a workout still open and not sent yet is discarded, although the question at sign-out says it will be sent later (finished workouts, check-ins, reactions and comments do wait) | Set the open workout aside for its owner, as the finished ones are. The README documents today's behaviour, so it is not changed here |
| **Cardio counts for "Log N workouts".** A cardio-only session counts for these borders, as those from the logger always did; Relay now says "cardio included" beside the number | Keep it. If only lifting should count, decide before 1.5.0 is released: after that, whoever earned a border this way keeps it |
| **What's new has over 100 lines** once everything is merged | Use the shorter text in [`WHATS-NEW-DRAFT.md`](WHATS-NEW-DRAFT.md) after the last merge |
| **Three tests of the native app fail now and then**, on `develop` too (`swapMachine.test.tsx`, `savedWorkouts.test.tsx`, `split.test.tsx`), and can turn Mobile checks red on any pull request | Allow a small change to these tests; this review may not touch the native app |
| **Power Clean, Snatch and Clean and Jerk** in #676 give the forearms and upper back no credit | A small follow-up after #676; it only changes the weekly sets per muscle |

## Good ideas left for later

| Idea | Why not now |
| --- | --- |
| Phone alerts for a planned day, a friend's record or a comment | The best next step for bringing people back when the app is closed, but delivery cannot be verified here |
| Lighter suggested weights after a break or in a deload week | Changes training advice; needs its own rule and care |
| A year in review | Best in December 2027 |
| A timer and seconds for planks and hangs | A new kind of set through the whole app and the native one |
| A vibration when a reward lands | Not offered to web apps on iPhone; needs a real device |
| A weekly goal shared with a friend | New feature with privacy choices |
| Finish and the "···" menu within reach of the thumb | A new layout for the whole workout screen |
| Building a split from templates, with pictures | A new workflow, close to the exercise work in #676 |
| Assisted lifts in the friends' ranking and in volume, where more help still counts as more | Records, the exercise page and suggestions are done; leaving these lifts out of the ranking is the simplest next step |
| Editing watts, METs and climb of a saved cardio session | They can be logged but not edited; needs fields in the editor |
| A release that downloads only the files that changed (530 KB today) | Vite 6 has no setting for it; needs a custom build step or a major upgrade |
| Styles loaded per screen | A first visit downloads every screen's styles (91 KB) before Home, which uses 6% of them. On a poor connection that is about 1.7 s of the 7.2 s until Home (worked out, not measured). It changes the order of the styles everywhere, so it is safest on its own, once these pull requests are merged |
| Import rows written in bulk, so that others' saves never wait | The next step if a refused save is ever seen during an import |
| One accessibility pass: arrow keys in the calendar, a skip link, headings on overlay screens | Best done once navigation has settled |
| A mobile test that fails now and then: `split.test.tsx`, "picks existing exercises only" | On #720 the exercise picker did not open within its 4 seconds, although no mobile code differed from the run before, which passed. The cause is not known; this review does not change the native app or its tests |

## Decided against

| Idea | Why |
| --- | --- |
| Working out all records after an update only when their rules changed (D16) | Built (branch `feature/keep-records-at-release`) and dropped after its review: about 4 s less server start in three of the last nine updates, but a rule change it missed would leave wrong records, and updates also repair records today |
| Redrawing only the ticked exercise (B10) | Built (branch `feature/ticking-one-exercise`) and dropped after measuring: 356,268 calls for a tick before, 319,437 after, and faster in 14 of 18 rounds (about 0.1 s on a slowed phone). A tick changes the counts that the workout and Home show, so the cards are a small part of the work. A new attempt should start with what a tick makes the rest of the app draw |
| Keeping an account's numbers on the server across days and friends' actions | A hidden use of today's date could show old numbers; about a second of server work a day for the longest histories |
| Showing the phone's own copy even sooner | No gain could be measured on its own |
| Popups and toasts that fade out | Every close would take about 0.18 s longer, and a quick next tap would be lost |
| A session that unfolds slowly | It measures the page on every draw, the pattern the performance work removes |
| Hiding the calendar's empty sixth row | Six rows are deliberate, so that the page does not move when you swipe months |
| "− 2.5" and "+ 2.5" buttons in an open set | Built with A3, then removed: the owner finds them unnecessary |
| Points, daily quests, leaderboards | They pay for opening the app, not for training |
| "Earned by 4% of members" | Exposes members on a small server and discourages |
| A manual "I'm ill or away" switch | Streaks pause by themselves, with nothing to find or remember |
| Tiles for seasons you missed | Clutter that works through regret |
| Asking for the strength standard (men's or women's) in the finish popup | A permanent, personal question in a moment of success; the collection explains it instead |
