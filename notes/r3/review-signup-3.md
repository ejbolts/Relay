# Review 3: two-step Create account (S1), `feature/two-step-sign-up` at 8df97b85

**Verdict: merge after fixes.** One small fix. The 11 earlier fixes hold; nothing leaks and nothing is lost.

## Must fix

1. **A double tap on Continue also presses Create account.** The two buttons sit in the same place (360x780, 390x844, 440x956) and step 2 accepts a submit the moment it opens. The server answers the check in 27 to 45 ms, well inside a double tap.
   - Password already typed (the person went back to change their name): the second tap **creates the account**, with a username they never saw on step 2 and that only an administrator can change. Reproduced with two real touches at 390x844: `registered: ['john.j6u1h']`. The preview on step 1 does show that username.
   - First time through: step 2 opens with a red "Use at least 10 characters." before anything was typed.
   - Not at 320x568, where the second tap lands outside the button. Pressing Return twice should do the same (same handler; not tried).
   - Where: `CreateAccountForm.tsx`, `submit()` only checks `busy || checking`. Fix: ignore a submit for about half a second after `arrive()` opens step 2, with a test.
   - Evidence: `review-signup-3/dbl.mjs`, `dbl2.mjs`, `dbl-390x844.png`, `dbl2.png`. The check's reply was simulated at 40 ms so the busy machine did not hide the timing; the registration was real.

## Optional

2. After a reload on step 2, the extra history entry stays, so one later Back from the sign-in screen does nothing. Harmless. `secondStepHistory.ts` could drop a leftover mark when it loads.
3. In a 568x320 landscape window, going back leaves the focused "Your profile" heading 2 px above the top edge. The fields are visible.
4. At 320 wide, a 32-character name of wide letters makes the "is taken. If that's you, sign in instead." error three lines with one word on the last. The builder's note says two lines at most; correct the note.

## For the pull request

- Add the line `Platforms: web (mobile gap recorded in mobile/PARITY.md)`.
- The recording is a phone-size browser on sample data; say so.

## Tested and fine

- **Sizes:** 320x568, 360x780, 390x844, 440x956, 1440x900, each from empty form to signed in: empty, only spaces, wrong code, short password, taken username, one-tap swap, Back, offline, retry. No sideways scroll. A double tap on Create account sends one registration.
- **Back:** browser Back, Forward, in-page Back, both at once, double tap on the arrow, four quick tab switches, reload, twice while creating, right after signing in. Always the right step, everything kept, no piled-up entries. A friend link's code survives Back and reload. Passes under React strict mode (my own test, 3 rounds).
- **Sign in instead** (account created, reply lost): username and password arrive, focus is on the password, sign-in works. The password was in no storage, IndexedDB, cache, history, address or console; it was sent only to register and login. It is in the field's `value` attribute, as on develop.
- **Names:** 李娜, Arabic, emoji only, "M", "!!!", 80 characters, accents, hidden characters. Each gives a valid username or an empty focused field with the rule.
- **Long usernames:** the full-name line and both buttons stay inside the card, light (short name) and dark (32 wide letters).
- **Keyboard only and announcements** at 1440x900: visible focus throughout; each problem, step and availability is announced once.
- **Tests:** 170 related frontend tests pass. All 90 tests in `test_signup_check.py` and `test_auth.py` pass. I broke five of the new behaviours one at a time and a test failed each time. ESLint, types, Prettier (frontend) and Ruff clean. The served build matches a fresh build of the head.
- **AGENTS.md:** new endpoint only, older servers handled, release bullet in both places, version unchanged, PARITY row and gap, docs updated, no private data, no leftovers. Changed tests follow the new form; none is weakened.

Not tested: a real phone, a real keyboard, a real password manager.

## Images

They match the running app, hold only sample data and no metadata. Those with the error box were retaken after the last commit. The GIF is readable: 360x779, 16.4 s, 2.4 MB, ends on Home.

Suggested, all in `/tmp/relay-review/media/build-signup/`:

1. `signup-create-after-flow-390x844.gif`
2. `signup-create-before-empty-360x780.png` and 3. `signup-create-after-step1-filled-360x780.png`
4. `signup-create-before-username-taken-390x844.png` and 5. `signup-create-after-username-taken-390x844.png`
6. `signup-create-before-wrong-code-440x956.png` and 7. `signup-create-after-wrong-code-440x956.png`
8. `signup-create-after-step2-filled-440x956.png`
9. `signup-create-after-username-taken-meanwhile-390x844.png` (Sign in instead)
