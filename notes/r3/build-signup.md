# Two-step Create account: comparison and captured states

Branch `feature/two-step-sign-up`, compared with `develop` at `6b2d36a1`. Local sample data only (server invite code `RELAY-SAMPLE`), headless Chromium.

## Compared with the current form

One sign-up measured by script on each version at 390x844: profile name "Casey Compare", username `casey.compare`, an 18-character password and a 12-character invite code.

|                                    | Current form | Two steps |
| ---------------------------------- | ------------ | --------- |
| Taps, opening the tab to signed in | 6            | 5         |
| Characters typed                   | 56           | 43        |
| Fields visible at once             | 4            | 2, then 2 |
| Hints                              | Behind "?" buttons | In plain sight |

The 5 taps count on the password field taking focus by itself on step 2. A phone may focus it without opening its keyboard; that would make it 6. Not tested on a real phone.

| Problem | Current form: when the person learns | Two steps: when the person learns |
| --- | --- | --- |
| Wrong or old invite code | After filling in all four fields and submitting | On Continue, before choosing a username or password; says to ask whoever invited them for the current one |
| Profile name taken | After submitting everything, once the code is right | On Continue, with how to change it |
| Username taken | After submitting everything, once the code is right. No alternative offered | Suggested username: swapped for a free one before step 2 opens, and says so. Typed username: about half a second after typing pauses, with a free one to choose in one tap |
| Username breaks the rules | On submit | While typing for letters that are not allowed; on submit for one that is too short |
| Password too short | On submit | On Create account; the rule is always visible. After going back, step 2 still opens on it |
| Two problems at once | One round trip each | Code and name on step 1, username and password on step 2, together where the form can tell |
| Registration closed meanwhile | On submit | On Continue, or on step 2 as soon as a username check finds out |
| Too many wrong codes | On submit | On Continue |
| Offline | On submit | On Continue. On step 2 the check says it could not run and the person can go on; Create account then says the server cannot be reached and keeps everything |
| Username or name taken between the check and the last tap | (not applicable) | Beside the username with a free one, or back on step 1 at the name; everything is kept |
| The account was created but its reply never arrived | "Already taken", without a way on | "@x is taken. If that's you, sign in instead." **Sign in instead** opens Sign in with the username and password filled in |
| Browser or phone Back | Leaves the page; everything typed is lost | On step 2 it returns to step 1 with everything kept. On step 1 it leaves, as before |

## Captured states

Images: `/tmp/relay-review/media/build-signup/signup-create-<before or after>-<state>-<size>.png`.

At 360x780, 390x844 and 440x956:

- `before`: `empty`, `wrong-code`, `username-taken`
- Successful sign-up: `step1-empty`, `step1-filled`, `step2-suggested`, `step2-filled`, `signed-in`
- Wrong or old code: `wrong-code`
- Taken username, then the suggestion: `username-taken`, `username-taken-chosen`
- Edited username: `username-edited`
- Short password: `password-short`
- Going back and changing the name: `back-before-edit-step1`, `back-before-edit-step2`, `back-after-edit-step1`, `back-after-edit-step2`
- Taken profile name: `name-taken`
- No valid suggestion (李娜): `no-suggestion-step1`, `no-suggestion-step2`
- Suggested username already taken: `suggestion-was-taken`
- Long suggested username: `long-username`
- Username taken when registering, with a way to sign in: `username-taken-meanwhile`
- Invite code changed while on step 2: `code-stopped-working`
- Offline: `offline-step1`, `offline-step2`, `offline-step2-submit`

At 390x844: `friend-link` (code filled in from a friend's link), `registration-closed`, `registration-closed-meanwhile`, `check-limit-step2` (429 on the check), `too-many-codes` (429 on wrong codes), `name-taken-meanwhile`, and in dark mode `dark-wrong-code`, `dark-step2`, `dark-username-taken`, `dark-offline`.

200% text at 320x568 and 390x844: `text200-step1`, `text200-step2`.

At 320x568, 344x882, 690x829 and 1440x900: `step1-filled`, `step2-suggested`, `username-taken`.

Simulated keyboard (the viewport cut to about half its height; **not a real keyboard**): `keyboard-<invite, name, name-taken, username, password, username-taken>` at 320x300, 360x400, 375x340, 390x430 and 440x490.

Recording of the whole flow: `signup-create-after-flow-390x844.gif`, from a Chromium screencast of the real app on sample data. Pauses for reading are in real time; typing and waiting for the busy test machine are sped up.

## Measured by script

- Nine states at all 10 sizes and at widths 320 to 440 in steps of 10: no sideways scroll, nothing outside the card, no label or button text on two lines, every target at least 44x44. Hints and errors take at most two lines.
- Suggested and taken usernames of 22, 27 and 32 characters, and of 32 wide letters, at 320, 344, 360, 390, 412, 440, 466, 669, 690 and 1440 wide, in light and dark, at normal and 200% text (dark at 200% with 22 and 32 characters only): nothing past the card, no sideways scroll, Edit 44x44 and clear of the label, availability, field and Back. At normal text the names tried fit the field from 320 wide (22 characters), 344 (27) and 390 (32). A username that does not fit ends in an ellipsis and shows in full below the field, or in the "is taken" error.
- The browser's Back in headless Chromium, not on a phone: returns to step 1 with everything kept, does nothing while the account is being created, and leaves no extra history entry behind.
- Simulated keyboard: the focused field, its label and its hint or error are visible at every size. The main button is visible from the last field of each step at 360x400, 390x430 and 440x490. It is below the fold from the invite code and username fields (the next field comes first; Return moves on), and at 320x300 and 375x340 also from the profile name in some states.
- Keyboard only, from the invite code to signed in, at 1440x900. Focus order, names, descriptions and announcements: `/tmp/relay-review/build-signup/access.txt`.
