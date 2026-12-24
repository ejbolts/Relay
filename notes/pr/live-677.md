Can be merged on its own, in any order. Planned as [S1 in the review's change list](`` https://github.com/ejbolts/Relay/blob/5a3ac721c85f01706f4b7b9de4834ed706b69616/docs/reviews/2026-12-24-app-review/CHANGES.md#s1-a-two-step-create-account ``).

[Signing up in two steps on a phone-size screen, from the invite code to Home](``` https://raw.githubusercontent.com/ejbolts/Relay/05e3d2bee9bf896e3ddb084d0caa5597904a8b6a/app-review-2026-12-24/two-step-sign-up/signup-create-after-flow-390x844.gif) ```

_The whole sign-up in a phone-size browser with sample data. Typing is sped up._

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

| 360 x 780, before | After, step 1 | After, step 2 |
| --- | --- | --- |
| &lt;img width="250" alt="Before: name, username, password and invite code on one screen" src="```` https://raw.githubusercontent.com/ejbolts/Relay/05e3d2bee9bf896e3ddb084d0caa5597904a8b6a/app-review-2026-12-24/two-step-sign-up/signup-create-before-empty-360x780.jpg"&gt; ```` | &lt;img width="250" alt="After: step 1 with invite code, profile name and preview" src="````` https://raw.githubusercontent.com/ejbolts/Relay/05e3d2bee9bf896e3ddb084d0caa5597904a8b6a/app-review-2026-12-24/two-step-sign-up/signup-create-after-step1-filled-360x780.jpg"&gt; ````` | &lt;img width="250" alt="After: step 2 with a suggested, available username" src="`````` https://raw.githubusercontent.com/ejbolts/Relay/05e3d2bee9bf896e3ddb084d0caa5597904a8b6a/app-review-2026-12-24/two-step-sign-up/signup-create-after-step2-suggested-360x780.jpg"&gt; `````` |

| 390 x 844, taken username before | After | Reply lost, account exists |
| --- | --- | --- |
| &lt;img width="250" alt="Before: username already registered" src="``````` https://raw.githubusercontent.com/ejbolts/Relay/05e3d2bee9bf896e3ddb084d0caa5597904a8b6a/app-review-2026-12-24/two-step-sign-up/signup-create-before-username-taken-390x844.jpg"&gt; ``````` | &lt;img width="250" alt="After: username taken, with a free one to use" src="```````` https://raw.githubusercontent.com/ejbolts/Relay/05e3d2bee9bf896e3ddb084d0caa5597904a8b6a/app-review-2026-12-24/two-step-sign-up/signup-create-after-username-taken-390x844.jpg"&gt; ```````` | &lt;img width="250" alt="After: taken username with Sign in instead" src="````````` https://raw.githubusercontent.com/ejbolts/Relay/05e3d2bee9bf896e3ddb084d0caa5597904a8b6a/app-review-2026-12-24/two-step-sign-up/signup-create-after-username-taken-meanwhile-390x844.jpg"&gt; ````````` |

| 440 x 956, wrong code before | After | Step 2 filled |
| --- | --- | --- |
| &lt;img width="250" alt="Before: invite code not accepted, in two places" src="`````````` https://raw.githubusercontent.com/ejbolts/Relay/05e3d2bee9bf896e3ddb084d0caa5597904a8b6a/app-review-2026-12-24/two-step-sign-up/signup-create-before-wrong-code-440x956.jpg"&gt; `````````` | &lt;img width="250" alt="After: invite code error beside its field on step 1" src="``````````` https://raw.githubusercontent.com/ejbolts/Relay/05e3d2bee9bf896e3ddb084d0caa5597904a8b6a/app-review-2026-12-24/two-step-sign-up/signup-create-after-wrong-code-440x956.jpg"&gt; ``````````` | &lt;img width="250" alt="After: step 2 filled in" src="```````````` https://raw.githubusercontent.com/ejbolts/Relay/05e3d2bee9bf896e3ddb084d0caa5597904a8b6a/app-review-2026-12-24/two-step-sign-up/signup-create-after-step2-filled-440x956.jpg"&gt; ```````````` |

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

---

---
_Generated by [Claude Code](https://claude.ai/code)_
