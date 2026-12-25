# Review of D24, feature/reorder-handles-on-screen at 83c4e843 (independent reviewer, 25 Dec 08:20 UTC, in progress)

Tools and pictures: /tmp/relay-review/review-d24/. Servers 8541 (branch), 8542 (relay-base).

## So far
- Tests real: without useSheetDismiss.ts's line the finger test fails, without the style sheet both style tests fail.
- `data-reorder-key` exists only in ExerciseReorderSheet.tsx; no open branch touches the sheet, its styles or useSheetDismiss.ts.
- New in 1.5.0: v1.4.2 has no reorder sheet; its live workout menu has Move earlier / Move later (App.tsx:7452). Reorder sheet came with 54d5f22f, 15 Dec.
- **should-fix:** the release note says "in an exercise's menu replaces Move earlier and Move later". The split editor's exercise menu still has exactly those two (RoutineMovementList.tsx:265, 276). Say "During a workout, ...".
- With 30 exercises: title, grab bar, a name, tap beside, Escape, Back all close it, as on base; drags on a handle (slow, flick, off the sheet both ways) keep it open; on base all three downward ones close it.
