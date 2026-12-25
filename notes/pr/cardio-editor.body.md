**Merge #702 and #733 first** (#733 brings #695, #724, #727 and what they need). Both are already merged into this branch, so nothing has to be settled by hand; until then its changes show up here too. No server change, no migration. Planned as [A15 in the review's change list](https://github.com/ejbolts/Relay/blob/f697e07dc27440c9584d34b720edc53a51f289fc/docs/reviews/2026-12-24-app-review/CHANGES.md#a15-editing-cardio-shows-cardio).

## What changed and why

Editing a run opened the strength editor: "Reps 0", "BW kg", "Add set", and calories and heart rate only after a tap on the set.

- **A session that is only cardio now opens on time, distance and calories,** followed by heart rate, speed or step rate, incline, effort and the note, all as labelled fields. Date, times and workout notes come below them.
- **Time can be typed as `7:30` or `1:05:00`,** or in minutes as before. A time of 7:30 used to show as 8, and `0:90` is 90 seconds. Text that is no clear time, such as `1:60:00`, stays in its field with a message beside it; Save, Finish and the set's tick wait until it is corrected, emptied or its set deleted, and Back asks before it throws the text away. This applies in a running workout too. If Relay saves an unfinished workout for you, the set keeps the time it had before, and a time that was only suggested is not logged.
- **Correcting the time corrects the session's length,** as long as the two were the same and the session has no start and end time. A length typed by hand stays.
- **Several sets or machines** keep one row per set, with all its measurements in it, and get their totals on top: time, distance, calories. These rows used to run under the effort and the tick.
- **A save that fails brings its message into view.** It stands above the exercises, and Save at the bottom of the page could be a screen away.
- **In the set rows of a running or mixed workout** the time is shown as "1:05:30" too, instead of whole minutes. Its column is wider for that, down to 320 px, and the distance column narrower; effort and tick keep their size.
- **The view-only page of a cardio session** shows time, distance and calories instead of "Reps 0" and "BW kg" as well.
- **A measurement the activity doesn't usually have** gets a field when it holds a value, for example incline on a bike. Before, there was no field to correct it.
- **"Add set" for a single entry** moved to the exercise's ⋮ menu.
- A workout with any strength exercise keeps the strength editor and #733's counts.

The rule, the order of the fields and the time format are in one shared module, `cardioEditor.ts`. It is the same editor and the same save.

## Pictures

"Before" has #733.

| | Before | After |
| --- | --- | --- |
| One session | <img width="250" alt="Before at 390 pixels: date, times, Reps 0, then the set in one cut line" src="https://raw.githubusercontent.com/ejbolts/Relay/df58224832e7d294f15a4ffcfaa271364c963c42/app-review-2026-12-24/cardio-editor/one-session-before-390x844.jpg"> | <img width="250" alt="After at 390 pixels: time, distance, calories, heart rate, speed, incline and effort as fields" src="https://raw.githubusercontent.com/ejbolts/Relay/df58224832e7d294f15a4ffcfaa271364c963c42/app-review-2026-12-24/cardio-editor/one-session-after-390x844.jpg"> |
| Three sets | <img width="250" alt="Before at 390 pixels: only time and distance in each row" src="https://raw.githubusercontent.com/ejbolts/Relay/df58224832e7d294f15a4ffcfaa271364c963c42/app-review-2026-12-24/cardio-editor/three-sets-before-390x844.jpg"> | <img width="250" alt="After at 390 pixels: totals on top and all measurements in each row" src="https://raw.githubusercontent.com/ejbolts/Relay/df58224832e7d294f15a4ffcfaa271364c963c42/app-review-2026-12-24/cardio-editor/three-sets-after-390x844.jpg"> |
| Two machines | <img width="250" alt="Before at 390 pixels: the first machine starts below the middle of the screen" src="https://raw.githubusercontent.com/ejbolts/Relay/df58224832e7d294f15a4ffcfaa271364c963c42/app-review-2026-12-24/cardio-editor/two-machines-before-390x844.jpg"> | <img width="250" alt="After at 390 pixels: totals, then each machine's fields" src="https://raw.githubusercontent.com/ejbolts/Relay/df58224832e7d294f15a4ffcfaa271364c963c42/app-review-2026-12-24/cardio-editor/two-machines-after-390x844.jpg"> |
| Strength and cardio, unchanged | <img width="250" alt="Before at 390 pixels: the strength editor" src="https://raw.githubusercontent.com/ejbolts/Relay/df58224832e7d294f15a4ffcfaa271364c963c42/app-review-2026-12-24/cardio-editor/mixed-before-390x844.jpg"> | <img width="250" alt="After at 390 pixels: the same strength editor" src="https://raw.githubusercontent.com/ejbolts/Relay/df58224832e7d294f15a4ffcfaa271364c963c42/app-review-2026-12-24/cardio-editor/mixed-after-390x844.jpg"> |

<details><summary>The same at 360 and 440 pixels, and dark</summary>

| | Before | After |
| --- | --- | --- |
| One session, 360 | <img width="250" alt="Before at 360 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/df58224832e7d294f15a4ffcfaa271364c963c42/app-review-2026-12-24/cardio-editor/one-session-before-360x780.jpg"> | <img width="250" alt="After at 360 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/df58224832e7d294f15a4ffcfaa271364c963c42/app-review-2026-12-24/cardio-editor/one-session-after-360x780.jpg"> |
| One session, 440 | <img width="250" alt="Before at 440 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/df58224832e7d294f15a4ffcfaa271364c963c42/app-review-2026-12-24/cardio-editor/one-session-before-440x956.jpg"> | <img width="250" alt="After at 440 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/df58224832e7d294f15a4ffcfaa271364c963c42/app-review-2026-12-24/cardio-editor/one-session-after-440x956.jpg"> |
| Three sets, 360 | <img width="250" alt="Before at 360 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/df58224832e7d294f15a4ffcfaa271364c963c42/app-review-2026-12-24/cardio-editor/three-sets-before-360x780.jpg"> | <img width="250" alt="After at 360 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/df58224832e7d294f15a4ffcfaa271364c963c42/app-review-2026-12-24/cardio-editor/three-sets-after-360x780.jpg"> |
| Three sets, 440 | <img width="250" alt="Before at 440 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/df58224832e7d294f15a4ffcfaa271364c963c42/app-review-2026-12-24/cardio-editor/three-sets-before-440x956.jpg"> | <img width="250" alt="After at 440 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/df58224832e7d294f15a4ffcfaa271364c963c42/app-review-2026-12-24/cardio-editor/three-sets-after-440x956.jpg"> |
| Dark | | <img width="250" alt="One session in dark at 390 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/df58224832e7d294f15a4ffcfaa271364c963c42/app-review-2026-12-24/cardio-editor/one-session-dark-after-390x844.jpg"> |

</details>

## How it was checked

- **Nothing is lost on saving.** I logged the values of all 1,125 cardio sessions of the sample accounts again as workouts in one sample account, opened and saved each workout in the running app, and compared every value the server returns: no difference. The same for 80 generated workouts with several sets, machines, supersets and odd values, apart from three things the editor did before too: a missing length is filled with the cardio's own time, a length of 0 is saved as unknown (#724), and the server renumbers supersets. In 80 more, one changed field changed only itself and what is worked out from it.
- **A session with a photo and a training partner** kept both, and all 92 values.
- **Watts, METs and climb,** which this editor doesn't show, stay as they were: after saving untouched, after changing the calories and after emptying them.
- **Without signal (#727):** a session still waiting to be sent has no edit button, as before. One the server refused opens through "Review workout" in the live logger with all its values; corrected there, it was saved with watts, METs and climb.
- **Times and failed saves,** in the running app at 320, 344 and 390 px, in this editor and in a running workout: `7:30`, `7.5`, `7,5`, `1:05:00`, `90:00`, `0:90` and `:30` are saved as typed, an empty field as no time; `1:60:00` and `abc` are refused beside the field and the old time stays. A running workout can be finished once the time is corrected, emptied or its set deleted. After a refused heart rate of 300 and a 422 from the server the message was on screen.
- **Tests:** 514 related web tests in 29 files pass with #733 merged in, 38 of them new; after the review's fixes 381 in the 14 most closely related files again, 66 of them for this editor. An independent recheck typed 40 different texts by touch, saved 30 sessions untouched in the app and 1,502 in the shared rules without a difference, and found one more fault, now fixed with three tests: text that can't be read turned a suggested time into a logged one. Typecheck, lint and build. Before those fixes, merged with all other open branches, the typecheck and the editor's tests pass too.
- **Texts:** the wrap check found no new wrapping, cut or overlapping labels and no new small tap area at 320, 344, 360, 390, 412 and 440 px; seven old problems are gone. The time field of the set rows holds "1:05:30" at 320, 344, 360 and 390 px; with 200 % text it is cut there. In the cardio form every measurement is readable at 200 %; at 320 px labels such as "Upload screenshot" take two lines, and the title bar and exercise heading are as crowded as before. Light, dark and 1440 px looked at; no console errors.
- **Load:** before Home, 0.2 kB more script and 3 kB more styles than #733 (0.4 kB compressed); the logger, loaded when opened, is 1.2 kB larger compressed.

**To try it:** in Training, open a run, tap Edit, change the time to 7:30 and save.

## Risks

- **The page is longer,** because every value has a labelled field. At 390 px: one session 961 → 1071, two machines 1265 → 1539, three sets 1173 → 1179 px. The measurements start at the top instead of below the middle.
- A single entry has no tick of its own; the exercise's tick is still there, and a second set brings the rows back.
- Phone number pads have no ":". 7.5 works there and shows as 7:30.
- With 200 % text "1:05:30" doesn't fit its field in a set row of a running or mixed workout.
- In the set rows the distance field is narrower than before, 45 instead of 51 px at 320 px, to make room for the time.
- A refused session is still reviewed in the live logger's rows, not in this form.
- Saving any edited cardio session sets its hidden "intensity" label to "Imported from workout". The server did this before; not changed here.

## Android and iOS

The app still edits cardio in the strength editor's rows. It can take the rule, field order and time format from `cardioEditor.ts`; recorded in `mobile/PARITY.md`. Suggestion, not tested on Android/iOS: a time field with a number pad that offers ":", or separate minutes and seconds.

Platforms: web (mobile gap recorded in mobile/PARITY.md)
