Can be merged on its own, in any order. Planned as C3 in the review's change list (`docs/reviews/2026-12-24-app-review/CHANGES.md` in #678).

## What changed and why

When a workout earned several borders or badges, closing the first one threw the others away for good: the app told the server that all of them had been seen as soon as the popup opened.

- **Nothing is lost.** The phone notes each reward as it is shown. Close the app half way and the rest comes back next time.
- **Closing early says so:** "3 more rewards in your Collection", with **Open**, which goes to the first one you have not seen.
- **Rewards come sooner.** They are looked up behind the finish popup, so they follow **Done** in 0.6 to 0.9 seconds instead of 1.3 to 2.5 (single runs on the test machine).
- **They no longer open underneath the records message.**
- **The rarest reward runs smoothly:** 60 frames a second instead of 35 to 40 on the test machine. A blurred, spinning background is now drawn without live blur, the dark band under the header is gone, and the words stay readable while the light turns.

## Pictures

11 pictures are on the `pr-media` branch: open the folder `app-review-2026-12-24/unlock-queue`, which shows them with this text.

The sample account in these pictures uses the women's standard, where Squat Club V is 140 kg (3 plates). For men it is 220 kg (5 plates). This pull request changes neither.

## How it was checked

- 85 frontend and 8 backend tests around rewards pass, most of them new, and they fail without the change.
- In the running app: closing, reloading and ending the page at every step; more than five rewards; finishing offline and reconnecting; two tabs; accounts switched on one phone; storage full or blocked; an older server.
- The popup and message at every width from 320 to 440 px in steps of 10, at 1440 px, in light and dark, and with reduced motion, where nothing spins, as before.
- An independent review tried to lose a reward and to mark one person's reward as seen for somebody else, and could do neither. It asked for seven changes, among them the readable label; all are in.

**To try it:** sign in with an account that has unseen rewards (`sample-edge` in the review's sample data), tap **Next** once and close with X. Or reload instead, and the rest comes back.

## Risks

- The server now hears about shown rewards at the end instead of the start. If that request is lost, the next opening repeats it.
- That request now names its account, as an optional field, and the server refuses it (409) if somebody else is signed in. Older apps and older servers keep working.
- Two devices in use at the same moment can both show the same reward.
- Tried in Chromium only, not in Safari or on a real phone.

## Android and iOS

_Suggestion, not tested on Android/iOS._ The native app still marks everything as seen when its popup opens. The rules it needs are in the shared `profileUnlocks.ts`. Recorded in `mobile/PARITY.md`.

Platforms: web (mobile gap recorded in mobile/PARITY.md)

