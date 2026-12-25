Can be merged on its own, in any order. No migration. Planned as [D22 in the review's change list](https://github.com/ejbolts/Relay/blob/5c871b25ae9b916de7ba8dafc262cfe76bf95815/docs/reviews/2026-12-24-app-review/CHANGES.md#d22-all-changes-together-open-as-fast-as-before).

## What changed and why

On a first visit the app downloads about 270 KB before Home appears. On a poor connection every kilobyte costs about a fiftieth of a second. Some of it was not needed for Home at all, and the open pull requests together add more.

**These parts now load right after Home, or when they are opened:**

- **The text of What's new.** Home needs only the version, date and title to decide whether to announce a release. The text comes with the popup. This part grows with every release note.
- **The full trend chart** of Body, Progress and exercises. The small charts on Home stay.
- **Zooming in the photo viewer.** The photo itself shows at once.
- **The form after a password reset.**

The styles in the page shrink with it, because the build puts there only what the first files use.

A new test follows the imports from the start of the app and fails when one of these files comes back into the opening download.

**Tried and taken back out:** loading the rows of the notifications later. It saved 4 KB, but on a very slow first visit the inbox said "Loading notifications…" for five seconds longer.

`PulseCharts.ts` is now only a short list that passes the small charts on, so that open pull requests that import from it still merge cleanly.

## Measurements

Compressed bytes before Home, from the built files:

| | Before | After |
| --- | --- | --- |
| Page with its styles | 41,058 | 40,336 |
| First script | 113,795 | 110,755 |
| Home's script | 102,840 | 95,883 |
| Shared script (photos) | 14,898 | 13,075 |
| **Together** | **272,591** | **260,049** (5% less) |

The number of files before Home stays at four. With all open pull requests merged together, 288 KB arrives before Home instead of 305 KB. That is still more than the 273 KB of today.

Opening Home on a first visit, develop and this change in changing order, on a machine that was otherwise quiet:

| | Before | After |
| --- | --- | --- |
| Poor connection (400 kbit/s), 4 visits each | 7.19 s | 6.94 s |
| 4G, 6 visits each | 1.34 s | 1.33 s |

**On 4G this change makes no measurable difference**, on a first visit or a return visit (495 and 520 ms, less than single visits differ). It helps on poor connections, and it keeps the opening download from growing with every release. The return visits were measured on the version that also loaded the notification rows later.

## How it was verified and how to try it

- **What's new** in the running app: it opens once with its title, summary, all 35 changes and earlier versions, and not again after a reload. It also opens offline and from the bell, and the keyboard focus returns to the bell afterwards.
- **Version:** every request still carries the app's version (1.5.0). The update check compares against the same number.
- **A file that comes late or not at all:** the photo stays in its place and zooms once the file is in; the trend chart says that it could not load; What's new offers a reload; the password form offers another try, and saving a new password works.
- **After an update:** with the server on another build and the old files gone, the saved app still opens the notes and zooms a photo.
- **Pictures** at 360 pixels in light and 440 in dark: What's new and Body are identical to before.
- **Tests:** the build test fails when the text is imported at the start again, and passes with this change. 230 related web tests in 28 files pass, as do the typecheck, eslint, prettier and the build. In the native app, the typecheck and the release notes tests pass; no file there changed.

**To try it:** open Relay in a private window and sign in. What's new opens as before. Open a friend's photo and zoom, and open Body.

No pictures here: finished screens look the same.

## Risks

- After an admin has reset a password, the new form shows a grey outline for a moment while it loads. Before, it was there at once.
- If the connection drops right after Home on the very first visit, these parts can't open until it is back. Soon after, the app has stored all files on the device.
- An import of one of these files from Home's code would bring it back into the first download. The new test names the file when that happens.

## What this leaves for later

Several open pull requests bring larger files into the opening download for the sake of one small function. The review's notes list each with its fix; together that is about 6 to 7 KB (an estimate).

No release note of its own: "Faster opening" already says it.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ no change needed. The native app is installed as a whole, so nothing is downloaded before Home. It shares two of the changed files (`releaseMetadata.ts` and `notificationInbox.ts`), where only types changed and one function was added.

Platforms: web
