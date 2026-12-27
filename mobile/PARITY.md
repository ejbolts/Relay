# Web and mobile parity

What the native app covers compared with the web app, which it will replace. Update this in the same PR whenever a port lands, or a web change opens or closes a gap (see "Web and mobile parity" in [AGENTS.md](../AGENTS.md)).

**Status:** ✅ ported · 🟡 partly ported · ⬜ web only

## Areas

| Area                                          | Status | Not in the app yet                                                                                                  |
| --------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------- |
| Sign-in, account creation and session         | 🟡     | Creating an account in two steps (below)                                                                            |
| Navigation (tab bar, Start menu)              | ✅     |                                                                                                                     |
| Home: cards, saved layouts and layout editing | ✅     |                                                                                                                     |
| Training: Sessions                            | 🟡     | Finished workouts still being sent: Home counts them on both, but only the web lists them in History before the server confirms them |
| Training: Exercises                           | ✅     |                                                                                                                     |
| Training: Cardio in Sessions and Exercises    | ✅     |                                                                                                                     |
| Training blocks                               | ✅     |                                                                                                                     |
| Workout logging                               | 🟡     | Plate calculator (below)                                                                                            |
| Social: Feed                                  | ✅     |                                                                                                                     |
| Social: Friends and notifications             | ✅     |                                                                                                                     |
| Social: Profiles                              | ✅     |                                                                                                                     |
| Profile borders, badges and imported totals   | ✅     | Collections (kept on the device and refreshed in the background), pinned count, pace on timed borders and challenge runs, pins, workout links and loss warnings. Static frames and unlock sheets on mobile. |
| Social: QR invites and sharing choices        | ✅     | Opening friend links from the phone's camera or browser is built; confirm it in a development build (below)         |
| Body                                          | ✅     |                                                                                                                     |
| Settings                                      | ✅     | Phone alerts (remote push) and connecting YouTube in the app are built; confirm them in a development build (below) |
| Guides and tips                               | ✅     |                                                                                                                     |
| Weekly review and What's new                  | 🟡     | The deload line and weight-goal colour (below). Includes the week's borders and badges: earned, and closer to the next tier. |
| Split editor and split library                | ✅     |                                                                                                                     |
| Imports, exports and backups                  | ✅     |                                                                                                                     |
| Admin and video logger                        | ✅     | Connecting YouTube in the app is built; confirm its return in a development build (below)                           |
| Train together                                | ✅     | Opening its links from the camera or browser is built; confirm it in a development build (below)                    |

## App-only

- Native tab bar with Liquid Glass and the live workout in the tab bar's accessory (iOS 26+).
- Offline sign-in with this phone's last account; durable workout draft and finished-workout queue on the device.
- Renaming custom workout types (the web can only add, recolour and remove them).
- Editing a custom exercise's target muscles (the web changes them only to match a merge destination).
- Adding photos from Training's session screen (the web's History card can only view and remove them).
- Shared workout cards and CSVs go through the phone's share sheet, which can also save or copy them.
- Imports pick their file with the phone's document picker, exports and backups go to the share sheet, and the CSV guide is part of the Import screen rather than a separate dialog.
- The weekly review and What's new open as pushed screens rather than popups, and What's new announces the server's release (the web announces the release its own build contains).

## Differences by design

- **Machine:** both open one sheet with an exercise's photos, settings and Normalise weights, from the logger row, the exercise menus and its progress (`frontend/src/exerciseMachines.ts`). Tap a row to tick a machine and its thumbnail to see the photo. A machine's settings, name and delete are behind the row's arrow on the web and its ⋯ menu in the app, where the ticked machine's settings also show in the sheet. Adjust matches opens over the workout on the web; in the app it minimises the workout and opens Machine weights in Training, so editing a saved workout there offers only the switch.
- **Workout logging:** a set is picked up by holding its row (the web drags a dotted handle), and in Reorder exercises an exercise is picked up by holding its row for a moment (the web drags its handle at once). The logger doesn't show the reorder or cardio tips, whose text describes web-only controls. Moving a set still counts as learning to reorder. With partial and assisted reps switched on, the app shows the two counts under every strength set, where the web shows them in the set once it is opened and as a line under it when folded.
- **Social:** a friend's feed card opens their workout's own screen, whose owner row opens their profile at that workout. On the web, the feed card opens the profile directly. An exercise on a feed card opens the same place scrolled to that exercise, outlined; on the web, one of your own exercises opens in History.
- **Undo in the logger (not in the app yet):** on the web, Undo after removing an exercise, swapping one or switching to a type's exercises reverts only that change and keeps sets ticked and exercises added since (`undoMovementChange` in `frontend/src/movementChanges.ts`); the app's Undo puts every exercise back as it was before. While editing a saved workout, the web also asks before it removes an exercise with logged sets and offers Undo; the app removes it at once. In both apps the exercise left of a pair saves on its own, but the app shows it as a superset until the workout is reopened (the web ends the superset at once).
- **Signing out:** both keep what has not reached Relay for the account's next sign-in. The web asks first whenever something waits, comments, check-ins and reactions included, and not while the live workout is safely on Relay; the app asks for any live or finished workout still on the phone, and does not mention the rest. After deleting the account, the web clears everything the device kept of it; the app leaves waiting work and that account's entries on the phone (not in the app yet).
- **Workout sync after a lost answer:** one rule in both (`frontend/src/activeWorkoutSynchronizer.ts`): a device that never heard back about a save sends it along, and the server tells whether it arrived. An installed app from before this release sends no save numbers, so it syncs as it did: a change undone there can still be lost when another device saved in between, until the app is updated. An updated app on an older server asks which version to keep.
- **Full-screen photos:** workout photos and profile pictures zoom with a pinch or a double tap in both (`frontend/src/photoZoom.ts`). Saved machine photos zoom in both too. The web also zooms with Ctrl and the wheel, and the + − 0 keys.
- **Home: Up next and This week (not in the app yet):** the web lists Up next's exercises one per row, with the set beside the name, and gives This week a row per day on a half-width or narrower card. The app keeps Up next's rows of two and the seven days side by side.
- **Social: Profiles:** a calendar day, a head-to-head lift or a friend's machine photo (All workouts on this machine) filters the history and brings it into view with the filter sheet closed, showing the count on the filter button; the web opens its inline filters too. Your own profile also shows your Account UUID with Copy; the web shows yours in Settings. On both, someone else's UUID is copied from the menu on their friend button.
- **Split library:** after Save split on a friend's profile, the toast offers Edit; the web opens the editor at once.
- **Training: Sessions:** a machine's "All workouts on this machine" opens as its own screen; Back closes it, and each workout opens its session.
- **Edit Home:** a card is dragged after a 300 ms hold (the web drags from its grip at once), and on the check-in card the whole weight stepper ignores the hold that opens Edit Home (the web exempts only the field).
- **Videos:** a picked clip's preview is full width and opens on tap, one at a time; the web shows a small inline player for each clip.
- **Training: Exercises:** the list shows more as you scroll instead of the web's per-page setting. The + button opens the phone's action sheet, and Import cardio screenshot opens a second one to choose, take or paste the screenshot. A cardio session's row on its exercise page also offers Open workout.
- **Exercise list rows (not in the app yet):** on the web a name has the row's full width, with the muscle and equipment, the date on its own line, and the number and chart beside those two. The app still puts the number and chart beside the name, so long names and dates can wrap.
- **Cardio screenshots:** Paste screenshot appears beside Choose screenshot and Take photo only when the clipboard holds an image; the web's paste always works.
- **Body:** the check-in sync card shows at the top of Home, Training, Social and Body, not on pushed screens such as Settings, Videos or a profile, and says "saved on this phone" where the web says "saved locally". After a send the server did not answer, both apps space their timed sends out to 15, 30 and then 60 seconds and stop waiting once a read of the history shows the server holds the check-in (`frontend/src/syncBackoff.ts`, `frontend/src/checkInSync.ts`). The web also asks for the history before sending again; the app sends again without asking, because the server treats a repeated save as no change and the save is the smaller request on a phone connection.
- **Videos uploads:** an upload keeps going when you leave Videos; Stop and discard is its own button (the web has Cancel session).
- **Guides:** a setup guide coaches each step in a docked card with a fold grabber, rings the control it's about and scrolls it into view.
- **Phone alerts:** Settings › Notifications registers this phone for remote push. Rest alerts and "Still working out?" for a workout on this phone stay local notifications, and alerts shown by the phone use neutral text without names. Send test alert is app-only.
- **Popups:** a toast stays on screen for the same time in both apps (`toastDuration` in `frontend/src/popupTiming.ts`): an Undo for a deleted set 2.5 seconds, a confirmation 3, a warning, a record or an Undo that is hard to redo 5, and an error 7. The app's toast has one look; the web styles warnings, errors and records differently.
- **Weekly review (not in the app yet):** the web says when the week was a planned deload, shows a weight change in green when it goes towards the goal, and names the link to every record after the Exercises tab (the app says "in Progress"). The rules are shared: the app needs to pass its training blocks and weight goals to `weeklyReview` (`frontend/src/weeklyReview.ts`), then show `reviewDeloadText` and `reviewBodyDelta`. More training is green and less is grey, never red, in both (`reviewDelta`).
- **Today on the calendar and in This week:** today's ring takes the day's workout colours, as on the web, but stays still. The web's ripple repeats without end. Tried in the app, it kept Home from ever going idle: the emulator test driver could no longer read the screen, and the phone would keep redrawing for as long as Home is open.
- **Weekly streak (not in the app yet):** the web's streak on Home and profiles counts weeks (`week_streak`, with its words in `frontend/src/weekStreak.ts`), and, once it starts, lets you miss up to two of the seven weeks before each one. The app still shows `current_streak`, the days in a row that a rest day ends, so the two show different numbers.
- **Training: Filter by machine:** both narrow the saved machines with a sideways row of exercises. On the web the search box and exercises stay in place while the list scrolls; in the app they scroll with the sheet.
- **Christmas border lights:** on the web, the red and gold lights take turns to come on where a border moves (large photos). In the app they are all lit and stay still, like every border there, for the same idle and redraw reasons as today's calendar ring.
- **All-time PR halo ring:** all-time PR badges keep their gold colour with the same bright turquoise outer halo ring as the web, but stay still rather than repeating the outward pulse, for the same idle and redraw reasons as today's calendar ring.
- **Finished workout:** the app sums it up in the workout sheet (Workout complete), with whether it has synced; the web opens one pop-up over Home. The web's also offers View workout, Resume workout, Compare machines and Set rep range, which the app's summary doesn't have yet.
- **Rest timer on iPhone:** in an installed build on iOS 16.4 or later, it also shows as a Live Activity on the Lock Screen, and in the Dynamic Island on iPhones that have one, beside the rest pill and the rest alert.
- **Opening:** the web page draws the Relay logo with a blue light running around its edge until the first screen is ready. The app has its own launch screen.
- **Offline notice:** the app shows the web's offline notice, except over the workout logger, where logging carries on offline and syncs later.
- **Chart zoom:** both apps zoom and pan the exercise progress chart (Block included), the Body trend and a shared profile's body weight with two fingers, show the dates in view in a pill that zooms back out, and zoom out on a double tap. The web also zooms with a trackpad pinch, a sideways scroll and the plus and minus keys. The machine weights preview stays still in both.

## Known gaps

- **Two-step account creation:** web only. The web asks for the invite code and profile name first, checks both (`POST /api/auth/signup-check`), then suggests a username from the name, shows whether it is free and offers a free one when it is not. The app still asks for everything on one screen and learns of a wrong code or a taken name when it registers, which keeps working. The rules are already shared (`frontend/src/signupRules.ts` and `frontend/src/usernameSuggestion.ts`), so the app needs the two steps and the check.
- **Plate calculator:** web only. On the web, a barbell set's plate button opens it: tapping a plate opens a bubble with − and +, a tap anywhere else closes the bubble, and choosing a bar uses its standard weight. Its rules are already shared (`frontend/src/plateLoading.ts`), so the app needs only the screen.
- **Several new borders or badges at once:** the app marks all of them seen as the first sheet opens, so closing it, or closing the app, drops the rest without a word. The web notes each one as it shows, shows the rest at the next opening, and says "4 more rewards in your Collection" when it is closed early. It also asks for them while the finished workout is still on screen. The rules are shared (`withoutUnlocks`, `celebrationUnlocks`, `seenUnlocks` and `moreRewardsLabel` in `frontend/src/profileUnlocks.ts`), so the app needs only the list of shown ones on the phone and the message.

## Known platform gaps

- **Built, but needs a development build to confirm.** Expo Go can't run most of these, and this PC can't build iOS:
  - opening friend links from the camera or browser (universal links and App Links, from `RELAY_APP_LINK_HOSTS` and the server's well-known settings). Android's App Links can't match the `#friend=` fragment, so they match the server's whole root address: on a configured Android phone, any link to Relay's web address opens the app, which then reads the fragment itself. Train-together links (`#train=`) are matched and opened the same way, and joined once signed in;
  - remote push delivery (an EAS project, FCM and APNs credentials, `RELAY_GOOGLE_SERVICES_FILE`), and that an alert sent twice shows once;
  - the rest timer's Live Activity (its Swift has not been compiled here);
  - YouTube sign-in returning to the app. Google returns to the server over HTTPS, and the server then sends the browser to `relay-mobile://youtube-return`. Expo Go can try it only for a Metro host listed in the server's `GYM_YOUTUBE_APP_DEV_RETURN_HOSTS`, and on the Android emulator Chrome didn't follow that redirect from a plain-HTTP test server;
  - the upload wake lock (Expo Go keeps the screen on anyway).

  See `mobile/README.md` ("Native builds") for the variables and steps.

- **Uploads after the OS stops Relay:** an upload stops if the OS suspends or kills the app. The app keeps the batch on the phone (its session and picked clips) and reopens it at the next launch, showing which clips the server has, with Retry failed uploads and Stop and discard; a session already processing is followed. It needs the phone to still hold the picked files. A session started on another device, or before a reinstall, stays on the server where neither app lists it, and the web has no equivalent: a closed tab loses its files.
- **Remote push duplicates and drops:** every alert carries a collapse identifier, so a copy sent twice (a retry Expo had already taken, a phone clock far off, a reminder report that never reached the server, several server processes) should replace the first on the phone instead of showing beside it, though the phone can still sound twice. Confirm the replacing in a development build, on both platforms. A request Expo can't take is retried for about two minutes; alerts waiting on the server are held in memory, so a restart in that time drops them.
- **Expo Go:** Android can't receive remote push, and tapping a background rest alert on Android opens Expo Go's own home screen.
- **Body goal label:** on the web, the Body trend's goal label moves to the other side of the goal line when the trend runs through it (`goalLabelPlacement` with the plotted points). The app does this on a shared profile's body weight only; its Body trend keeps the label by the line's end.
