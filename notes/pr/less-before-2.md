**Merge #731, #734, #739, #687 and #740 first.** This change moves code that they add or edit, so its branch already contains them (and through them #679, #680, #681, #682, #686, #688, #692, #698, #699, #717, #719, #726, #727 and #732). After them it can be merged at any point. No migration. Planned as {{plan:D22|D22 in the review's change list}}, part 2.

## What changed and why

Relay downloads four files before Home appears. The open pull requests add to them: with all of them merged, 288 KB would arrive before Home, against 273 KB today.

Most of that growth had one cause. Home needs a single small function of a large file, and the build then puts the whole file before Home, with everything that any other screen uses of it. For example, Home needs one short check from the file that compares a workout on two devices. With it came that whole comparison and everything about a gym's machines.

**Each of those small functions now has a small file of its own.** The large file passes it on, so every other screen, the native app and the tests import it from where they always did. Nothing is loaded later than before after a tap, and nothing behaves differently.

These large parts now come right after Home, with the screens that use them:

- comparing a workout on two devices, and everything about machines (the largest part)
- building the finished workout
- the full rest timer
- reordering animations
- editing sets per muscle in the split
- the cardio form, and the cardio trend
- supersets in the logger
- the feed and the friends list (their first read still starts as early as before)
- the sign-in form's rules
- the training block form, and when to suggest a block
- the live view of a training partner

**The page itself is smaller too.** The build keeps a style rule in the page when Home's code could name it. Some lists on Home gave their rows an internal key such as `release-…`, and the build read that as a style name. That kept every style of What's new, the weekly review and the workout comments in the page. The keys now use a colon.

The test from #740 now also names these files, so an import that brings one back fails with the name of the file and of the small one to use instead. It also checks the keys.

## Measurements

Compressed bytes before Home, from the built files:

| | Today | All pull requests, without this change | With it |
| --- | --- | --- | --- |
| Page with its styles | 41,031 | 41,387 | 38,457 |
| First script | 113,764 | 119,204 | 116,465 |
| Home's script | 102,727 | 113,417 | 101,172 |
| Shared script (photos) | 14,858 | 14,190 | 14,166 |
| **Together** | **272,380** | **288,198** | **270,260** (6% less) |

This branch without the other pull requests: 263,976 instead of 282,126 for the ones it contains.

There are still four files before Home. In all there are 125 script files instead of 118.

@@TIMING@@

## How it was verified and how to try it

- **The whole app, before and after:** a script opened every screen, sheet, menu and form as a sample account, 191 states, on the combined app with and without this change. Texts, positions, sizes, colours and fonts are the same. The few differences are a tip or a message that was just coming or going, and the free disk space in the admin console. No script errors.
- **Files that come late:** with every file after Home held back for 1.5 seconds, 79 states of Home, Training, the split, cardio, Social, notifications, blocks and the logger all opened, without script errors.
- **Offline after one visit:** all tabs open. A workout with its rest timer can be logged and finished, and a cardio session is refused with 0 minutes and saved with 30. Same as without this change.
- **Two devices:** after both changed the same sets, the question appears and lists the differences.
- **Rest that runs out** with the workout minimised: the bell and the overtime show in the tab bar.
- **Sign-in:** a wrong password and a missing connection each give their own message.
- **Tests:** @@TESTS@@

**To try it:** open Relay in a private window, sign in and use it as always. Nothing should look or feel different.

No pictures here: every screen looks the same.

## Risks

- An import from the large file in Home's code brings the whole file back before Home. The test then fails and names the small file.
- The screens carry a little more themselves. A workout's file set grows from 187 to 197 KB, Training's from 34 to 42 KB. That is less than what Home saves, and they download right after Home in any case.

## Left out

- **Tips, the live part of training together, planned days and body weight ratios** (about 2 KB): other open pull requests change the same lines. They can follow once those are in.
- **The question before an edit that loses a reward, the training block summary, the weigh-in question and creating a workout from the calendar:** they can be needed right after a tap, also on a slow line, so they stay with Home.
- **Profile border drawings** (10 KB before compression): borders on Home would appear late.

No release note of its own: "Faster opening" already says it.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ no change needed. The native app is installed as a whole. It shares many of these files and imports them from the same places as before. Its typecheck and the related tests pass, and no file of it changed.

Platforms: web
