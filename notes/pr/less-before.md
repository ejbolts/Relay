Can be merged on its own, in any order. No migration. Planned as {{plan:D22|D22 in the review's change list}}.

## What changed and why

On a first visit the app downloads about 270 KB before Home appears. On a poor connection every kilobyte costs about a fiftieth of a second. Some of it was not needed for Home at all, and the open pull requests together add 21 KB more.

**These parts now load right after Home, or when they are opened:**

- **The text of What's new.** Home needs only the version, date and title to decide whether to announce a release. The text comes with the popup. This part grows with every release note.
- **The rows of the notifications.** The bell, its number and the popup are there from the start; the rows load right after Home.
- **The full trend chart** of Body, Progress and exercises. The small charts on Home stay.
- **Zooming in the photo viewer.** The photo itself shows at once.
- **The form after a password reset.**

The styles in the page shrink with it, because the build puts there only what the first files use.

A new test follows the imports from the start of the app and fails when one of these files comes back into the opening download.

`PulseCharts.ts` is now only a short list that passes the small charts on, so that open pull requests that import from it still merge cleanly.

## Measurements

Compressed bytes before Home, from the built files:

| | Before | After |
| --- | --- | --- |
| Page with its styles | 41,058 | 38,060 |
| First script | 113,795 | 110,631 |
| Home's script | 102,840 | 94,351 |
| Shared script (photos) | 14,898 | 13,082 |
| **Together** | **272,591** | **256,124** (6% less) |

The number of files before Home stays at four.

All open pull requests up to #732 merged together load 276 KB before Home with this change. Without it, those up to #730 load 293 KB.

Opening Home, develop and this change taking turns, server limited as in production. The test machine was busy, more so in the first round:

| | Before | After |
| --- | --- | --- |
| First visit, poor connection, first round | 7.13 s | 6.80 s |
| First visit, poor connection, second round | 7.40 s | 6.97 s |
| Loaded before Home | 281 KB, 15 requests | 265 KB, 15 requests |

On 4G a first visit took 1.26 and 1.66 s before, 1.46 and 1.66 s after. Single runs of the same build differ by more than that (1.3 to 2.3 s), so these runs show no gain there and don't rule out a small loss. A return visit on a poor connection took 0.28 and 0.66 s before, 0.28 and 0.47 s after. A return visit on 4G was not measured.

## How it was verified and how to try it

- **What's new** in the running app, before and after this change: it opens once with its title, summary, all 35 changes and earlier versions, and not again after a reload. It also opens offline.
- **Version:** every request still carries the app's version (1.5.0). The update check compares against the same number.
- **Slow files:** with the files for the rows held back, the inbox opens on the tap, says "Loading notifications" and then fills.
- Photo zoom, the small charts on Home and the trend chart on Body work, without console errors.
- **Tests:** the build test fails when the text is imported at the start again, and passes with this change. The related tests for the web app pass, as do the typecheck, eslint, prettier and the build. In the native app, the typecheck and the release notes tests pass; no file there changed.

**To try it:** open Relay in a private window and sign in. What's new opens as before. Tap the bell, open a friend's photo and zoom, and open Body.

No pictures: nothing looks different.

## Risks

- If the connection drops right after Home on the very first visit, the inbox shows its frame with a way to try again instead of the rows. After the first visit all files are stored on the device.
- An import of one of these files from Home's code would bring it back into the first download. The new test names the file when that happens.

## What this leaves for later

Several open pull requests bring larger files into the opening download for the sake of one small function. The review's notes list each with its fix; together that is another 6 to 7 KB.

No release note of its own: "Faster opening" already says it.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ no change needed. The native app is installed as a whole, so nothing is downloaded before Home. It shares two of the changed files (`releaseMetadata.ts` and `notificationInbox.ts`), where only types changed and one function was added.

Platforms: web
