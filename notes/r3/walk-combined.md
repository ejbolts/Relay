# Walk through the combined app (preview 99cf7a05), 25 Dec 2026

Own worktree /home/user/wt/walk-combined, servers 8481 (combined) and 8482 (base). Pictures in /tmp/relay-review/walk-combined/.
A5, A15, C4 and B10 are not in this commit.

## Notes while going (raw)
- small: first tick asks "Is 80 kg intended? ... reference set at 30 kg" about the app's own suggestion when a much lighter set follows (A2 #684 + old check). m3.png
- small: minimise right after Remove exercise loses the Undo toast (#688). b12/b13
- small: PR toast "Push-up · 12 reps at 0 kg" (#720 makes empty weight a record). r6
- small: title "No working sets" while two exercises have working sets (#712). b16
- small: focus on BODY after Undo of a removed exercise (#688/#732)
- SHOULD: Profile (and finish popup) "Next: Regular 48 / 50 workouts" directly above "Workouts 47" after one "Log cardio". On base a cardio logged with the form does not count for "Log N workouts" (44 = 44). Causes: #727 (form now saves a workout), #736 (puts the number beside), #733 (counts apart). one-number.md:73 knew that cardio-only workouts count, but not that every Log cardio now does. S1-*.png
- small: rest timer vanishes after "Keep this device" (#731/#719). e13 -> e20
- MUST/SHOULD: Home > Edit split > change > Save lands on "Your splits" (no tab bar) instead of Home. combined 5/5 heavy, 4/5 regular; base 5/5 + 8/8 Home. popstate arrives while the editor dialog is still open -> closeTopOverlay re-adds the entry. App.tsx:3672 onEditedActive -> navigateBack before setEditing(null) is committed. #702/#723/#734
- S2 also from live workout > ... > Edit split > Save (tt3): lands on Your splits; base returns to the workout (tt5).
- Train together, admin reset, import+undo fine. Profile later "Next: Centurion 52 / 100 workouts" over "Workouts 50" (pf2).
