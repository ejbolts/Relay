Can be merged on its own, in any order. Planned as B9 in the review's change list (`docs/reviews/2026-12-24-app-review/CHANGES.md` in #678).

## What changed and why

Notifications and the friends list on an exercise loaded a large photo for a face the size of a fingertip. A first visit also stored two big launcher icons that Relay itself never shows. And a fault in the pending 1.5.0: on many screens, a profile photo you had just chosen showed only your initial until you saved it.

- **One rule for every small face.** Each says how large it is drawn, and the browser loads the copy that covers it. With larger text it takes the full photo again.
- **The preview of a new profile photo shows the photo.** It exists only on your device, so there is no smaller copy to ask for.
- **A lighter first visit.** The sign-in logo is 10 KB instead of 81, the Hevy and Strong logos have the size they are shown at, and the two big launcher icons are no longer stored for offline use. The phone fetches them itself when you install Relay.

| Downloaded | Before | After |
| --- | --- | --- |
| First visit, signed out | 1,854 KB | 1,375 KB |
| Friends on an exercise, 5 years of training | 306 KB | 16 KB |
| Friends on an exercise, 3 months | 142 KB | 2 KB |
| Photos in notifications | 29 KB | 2 KB |

Social and a friend's profile download as much as before: Social was already small, and the large photo on a profile needs the large file.

## Before and after

**A new profile photo, chosen and not saved yet (412 x 915)**

**The rest should look the same, only lighter.** Faces enlarged, from a screen with 3 pixels per point:

## Pictures

11 pictures are on the `pr-media` branch: open the folder `app-review-2026-12-24/small-faces`, which shows them with this text.

## How it was checked

- Measured with the browser's own network log on sample accounts, at 3 pixels per point. An independent reviewer repeated the measurements and got the same numbers.
- The reviewer tried 288 combinations of face size, screen density and text size: no small copy is ever stretched. Wide, tall, tiny and half-transparent photos look right.
- With the network cut: a share card is made with the logo, and a notification shows its icon.
- Updated from an older install: it moves over by itself. Nothing moves on the sign-in page when the logo arrives late.
- The reviewer found the fault with the preview. It is fixed, with a test that fails without the fix.

**To try it:** open your profile, choose a new photo and look at it before you save. Then open Training > Exercises > Bench Press and scroll to Friends.

## Risks

- A new small face that does not say its size loads the large photo: sharp, but heavier.
- Real photos are larger than the sample ones, so the savings will differ.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ install Relay once on each and look at the icon on the home screen. The native app already picks photos by size and is unchanged.

Platforms: web
