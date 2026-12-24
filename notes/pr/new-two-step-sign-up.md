Can be merged on its own, in any order. Planned as S1 in the review's change list (`docs/reviews/2026-12-24-app-review/CHANGES.md` in #678).

## What changed and why

Name and username sat next to each other and read like the same question asked twice, with the difference explained behind "?" buttons. A wrong invite code or a taken username only came up after filling in everything.

**Create account** now has two short steps:

1. **Your profile:** invite code and profile name, with a small preview of how friends will see you.
2. **How you'll sign in:** a username suggested from the name, already checked to be free, and a password.

| What went wrong | Before | Now |
| --- | --- | --- |
| Wrong or old invite code | After all four fields | On **Continue**, before choosing a username or password |
| Username taken | After all four fields, no alternative | About half a second after typing, with a free one to pick in one tap |
| Profile name taken | After all four fields | On **Continue** |
| Phone's Back button | Lost everything typed | Goes back to step 1 with everything kept |
| Account created, but the reply never arrived | "Already registered" | Offers **Sign in instead**, with the username and password filled in |

A normal sign-up takes 5 taps and 43 typed characters instead of 6 taps and 56.

## Pictures

10 pictures are on the `pr-media` branch: open the folder `app-review-2026-12-24/two-step-sign-up`, which shows them with this text.

## How it was checked

- Empty form to signed in at 320, 360, 390, 440 and 1440 px wide, including a wrong code, a taken username, a short password, Back at every moment, offline and double taps. Labels and buttons were measured at every 10 px from 320 to 440.
- Keyboard only, screen reader announcements, dark mode and 200% text.
- Names such as 李娜, emoji only, one letter and 80 characters.
- 90 backend and 171 frontend tests around sign-up pass, about 70 of them new.
- Three independent reviews. The last one found that a double tap on **Continue** could also press **Create account**; that is fixed and tested.

**To try it:** start the server with `GYM_ALLOW_REGISTRATION=true` and `GYM_REGISTRATION_INVITE_CODE` set, open the sign-in screen and choose **Create account**. Try an old code, a username that exists, and the phone's Back button on step 2.

## Risks

- One new public endpoint, `POST /api/auth/signup-check`. It answers about names only with a valid invite code, counts wrong codes towards the limit that sign-in already has (10 in 15 minutes) and never uses up a code. Registering itself is unchanged, so older apps keep working, and the new form still works with an older server.
- Tried in Chromium only, with a simulated on-screen keyboard. Please try step 2 once on a real iPhone and Android phone.

**Left for you:** there is still no email address at sign-up, so a forgotten username or password needs an admin. Registering also still tells somebody with a valid code whether a name is taken, without a limit, as before.

## Android and iOS

_Suggestion, not tested on Android/iOS._ The native app keeps its one-screen form, which still works. Its rules are already shared (`signupRules.ts` and `usernameSuggestion.ts`), so it needs the two screens and the check. The gap is recorded in `mobile/PARITY.md`.

Platforms: web (mobile gap recorded in mobile/PARITY.md)

