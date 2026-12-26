# A shorter "What's new" for 1.5.0

Every pull request of this review brings its own line, so once all are merged, "What's new" has more than 90 of them
(about 15,000 characters; 1.4.0 had 34 lines and 4,000 characters). This is a proposal for the pop-up: 23 lines, 2,998 characters.
The full list stays in [`docs/RELEASE-NOTES.md`](../../RELEASE-NOTES.md), which the pop-up links to.

Not a pull request, because it would conflict with every other one. **How to use it:** after the last merge, put these three
fields into `frontend/release.json` and leave its other fields as they are. A line whose pull request is not merged has to go.

```json
{
  "title": "Faster, with cardio in Training",
  "summary": "Relay opens sooner, your cardio sits beside your lifts, and nothing you log gets lost on a weak signal.",
  "changes": [
    "**Faster opening:** Home appears much sooner, above all on a first visit or a weak signal, and Relay uses less mobile data.",
    "**Smoother everywhere:** Tabs switch at once, and with years of training behind you, saving a workout, the exercise picker and your collection are quicker too.",
    "**Cardio in Training:** Running, cycling and other cardio sit beside your lifts, each with its own page. Sessions shows this week's minutes, with Log cardio beside them.",
    "**New exercises:** 60 more, from step-ups to Olympic lifts, plus eight kinds of cardio and 42 new icons.",
    "**When you finish:** One pop-up says at once what got better and what each record beat, also without signal.",
    "**Repeat and search:** Start any past workout again with your latest sets, and find a session by its name, an exercise or a word in your notes.",
    "**Without signal:** Workouts, cardio and comments wait on your phone and are sent once when you're back online. Home counts them straight away.",
    "**Nothing gets lost:** Undo brings back a removed exercise, and Relay asks before unsaved changes go or when two devices logged different sets.",
    "**Missed days:** Tap a missed day to log it with that day's own exercises.",
    "**Set rows:** Every control is bigger, a second tap by accident no longer unticks a set, and lighter sets start at the weight you did last time.",
    "**Home:** One card switches between this week and your training calendar, a finished workout shows as done, and new accounts start with fewer cards.",
    "**Back:** Back goes to where you came from, and closes an open menu or pop-up first.",
    "**Weekly streak:** On the web, your streak now counts weeks. One workout or cardio session keeps a week. Once a streak starts, you can miss up to two of the seven weeks before each one.",
    "**Time to rest:** Seven borders now leave room for rest days, illness and holidays, and the weekly review no longer paints a lighter week red. You keep every border you have.",
    "**More to earn:** New borders and badges for 500 and 1,000 workouts and for years of training. Your profile shows the next one you'll reach by training as you do now.",
    "**Before you save:** If correcting a workout would cost you a border or badge, Relay shows which and asks first.",
    "**Records:** On assisted lifts, less help is now the better set, and pull-ups without added weight can set a record. You keep every border and badge you have.",
    "**Same numbers everywhere:** Workouts, sets and cardio now match between Home, Training, Social and the logger.",
    "**Charts and photos:** Pinch to zoom into your progress, and open a photo full screen.",
    "**Imports:** A newer export adds only your new workouts, a long import no longer holds up anyone else, and an import can be undone safely.",
    "**Backups and privacy:** Restoring a backup finishes completely or changes nothing, and never shares more of your profile than you share now.",
    "**Sign-up:** Creating an account takes two short steps and checks your invite code first.",
    "**Small phones and large text:** Names, numbers and buttons stay in one piece on Home, Training, Body, profiles and in the split editor."
  ]
}
```
