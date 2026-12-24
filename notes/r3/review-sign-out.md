# Review A19: signing out keeps the workout (`6e1eda98`, on #688)

**Verdict: merge after fixes.** The question itself works. Deleting an account can now delete another account's waiting work.

## Must-fix
**1. A's delete can wipe account B's unsent work** (`sessionCleanup.ts`, `clearAfterAccountDeletion`). The builder's report says this cannot happen. `endsSession` checks for another account only when the answer arrives. The function then waits up to 4 s for push to be released, and only then clears whatever is on the device.
- **Seen in the app:** A deletes, the socket ends the session first, B signs in during that wait. B's finished workout, waiting on this phone, is gone for good. On #688 the same steps keep it, so this change introduces it. Push release was made slow with a stub (`del-slowpush-B.log`, `del-base-slowpush-B.log`).
- **Seen in a unit test:** B signs in and B's session ends before A's answer arrives. The answer is accepted, and B's live workout and comment are deleted (`tests/zzLate.test.ts`).
- **Same cause:** close or reload the page during the wait and nothing of the deleted account is cleared. Its workout, comment and 3 keys stay, with "Your workout is saved." (`del-slowpush-reload.log`).
- **Fix:** pass the deleted account's id from `AuthGate`, clear before releasing push, and leave shared data alone when the device's account is another one. See `suggested-fix.diff`; `AuthGate.tsx:320` must also pass the id. Add both cases as tests. Rare, but permanent.

## Should-fix
**2. Two open tabs can still lose the live workout** (`clearUserDeviceData`). It removes the signed-in account before it writes the signed-out one. A second tab ending at the same moment sees neither, and discards the workout.
- **Not new:** session ended from another device, two tabs, one unsent set: lost in 3 of 10 rounds on #688 and 5 of 10 here, mostly while saying "Your workout is saved."
- **Also on Sign out:** a set logged in tab 2 while tab 1 signs out was lost in both runs here.
- **Fix:** move `rememberSignedOutAccount` above the `removeItem`. With that, 12 of 12 were kept. It belongs under this title.

**3. Correct the texts.** Remove "so its data cannot be cleared". Add to the limits: if the answer to a delete is lost, everything of that account stays, with "Your workout is saved." (`del-lost.log`).

## Optional
- **The mark with two tabs:** another tab's older read can set `copyRead`, so the question is skipped. In a simulation losing half of all answers, up to 105 of 1,500 two-tab runs had such a moment. Name it as a limit.
- **Simpler:** put the `endsSession` exception inside `checkAccount` and drop `checkAnswer`; three call sites then stay as they were. Not tried.

## Tested and fine
- **Main flow, 360x780** (builder's script, my server): lost answer + Undo, reload and offline all ask; Cancel keeps everything; signing back in restores exercise, sets and superset; with everything sent, no question.
- **One tab, simulated:** 1,500 random runs of the real sync. Never silent while the server's copy differed, unless a save was handled late.
- **Save on its way at sign-out**, handled before or after it: asks, one copy, no conflict dialog.
- **Sign-out answer held back:** nobody signed in: clean sign-in screen (#688 leaves the false message). A or B signed in meanwhile: refused, their data untouched.
- **Delete refused or offline:** nothing cleared. Delete with a second tab open: nothing left, B's comment stays.
- **Only a comment waiting:** asks, stays, sends once.
- **Ids:** compared whole; no prefix mix-up.
- **Tests:** none weakened. Four deliberate breaks each failed at least one.

A late sign-out answer also clears the session cookie, so B is signed out again; B's workout stayed. That comes from the server's answer; not confirmed on #688.

## Not tested
Real push subscriptions, Safari or a real phone, the mobile checks, full suites. The id part of the suggested fix ran in unit tests only; clearing first and the new order also ran in the app.

## Pictures
Use `media/sign-out/`: after at 360x780, 390x844, 440x956 and dark 390x844; clean. "Before" is only the sign-in screen, so caption it, and shrink it (2.7 MB).

Scripts, logs and tests: `/tmp/relay-review/review-sign-out/`.
