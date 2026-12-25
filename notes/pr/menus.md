**Merge #685, #695, #701 and #726 first** (#726 needs #679, #698, #699 and #717; #699 contains #680). This branch contains their commits, because they change the same menus. No server change and no migration. Planned as {{plan:a14-menus-that-look-like-one-app|A14 in the review's change list}}.

## What changed and why

The menu of an exercise, of the workout and of a check-in on Body had three different corners, text sizes and spacings. They now share one look, from one small stylesheet.

- **Same items, same names, same order.**
- **Every item is at least 44 px high.** Set types were 40, a friend's menu 36, and Body's Delete and Cancel 36.
- **What removes something is red, with a line above it.** Remove exercise has the same bin as Discard workout.
- **Six more menus take the same look:** split editor, set type, exercise page, Add, Export and a friend's profile. They were already close to it. Start keeps its three round buttons.
- **A menu opened low on the screen scrolls into view.** Before, only 3 of the exercise menu's 8 items could be reached there without scrolling by hand.
- **Motion:** a menu fades in and moves 4 px out of its button in 0.14 s, to show where it came from. With reduced motion it appears at once.

I compared two looks: the workout menu's (raised, no lines) and a plain card with a line between all items. The plain card sinks into the page in the dark theme, and its lines run together with the set rows behind it.

## Before and after

| | Before | After |
| --- | --- | --- |
{{TABLE}}

## How it was checked

{{CHECKS}}

**To try it:** start a workout, open an exercise's ⋮ and then the workout's ···. Open the ⋮ of the last exercise with its name low on the screen. On Body, open a check-in's ⋮ and tap Delete.

## Risks

- Looks, and the scroll when a menu opens low. No menu action changed.
- The page keeps room for the tab bar when it scrolls to something. `feature/finishing-touches` adds the same line, so the two merge cleanly.
- With text at 200 % on a 320 px phone the workout menu shows about two items at a time and scrolls, as before.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ nothing to do. The app opens the phone's own action sheet, as noted in `mobile/PARITY.md`.

Platforms: web (difference recorded in mobile/PARITY.md)
