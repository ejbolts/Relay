# Review of A6, errors and colours (`653e27d5`)

**Verdict: merge after fixes.** Two required, both small CSS. Used in Chromium with sample data, beside develop. Pictures: `/tmp/relay-review/review-readable/`.

## Must-fix

1. **Last time's numbers now look filled in, in OLED and dark tinted.** "Log body measurements" and "Log weigh-in" show earlier values as placeholders. The shared `::placeholder` rule (`pulse.css:129`) raises them from 4.0 to 8.3:1 (OLED) and 7.9:1 (dark tinted), in bold, though the fields are empty. Keep them near 5:1, as in plain dark, or in normal weight. Pictures: `ph-sizes.png`, `ph-weighin.png`.
2. **Retry touches the exercise list.** Training > Exercises, when trends fail: 0 px between the new button and the list, and 0 px between the filter chips and the words, at 320 to 440. `.exercise-progress-error` needs a margin there. The builder's report does not mention it. Picture: `s5.png`.

## Should-fix

3. **A busy server gets the wrong words on sign-in, sign-up, feed and comments.** `authErrorText` (`authRules.ts:146`) replaces every 5xx reason, so #691's "Relay is busy with another save. Try again in a moment." becomes "Something went wrong on our side (503). Try again." develop hides it too, but the report says server reasons are kept. Let `database_busy` through; that also corrects the app's sign-in.
4. **"Try again." where it cannot help:** 403, 404 and 413 without a reason, such as a photo too large for a proxy. Below 500, keep those words only for 408 and 429 (`requestErrors.ts:13`).
5. **Machine sheet** breaks as "… (500). Try / again." at 360, 375 and 390. Only `.inline-error` got balanced lines. Picture: `s1.png`.
6. **The two new Retry buttons lose focus** (Cardio, Import history): pressed by keyboard while it still fails, focus falls to the page. B1's Try again keeps it.
7. **Share workout:** the error box touches both edges of the dialog. Same on develop, but fixed here for splits.

## Optional

- Two photos at 320 px: the words fill the tile edge to edge. At 200% text, "Try again" is cut off.
- "Could not load this session." and "Could not load the summary." are black, not red (develop too).
- With B1 there are two looks: "Try again", 44 px, below the box, and "Retry", 36 px, inside it.
- Double-tapping Retry above the exercise list opens the first exercise (develop too).

## Tested and fine

- **20 kinds of failure through old and new `api.ts`:** class, name, code, status, `isConnectionFailure` and the finished-workout decision are identical; only words differ. No code compares old text. I did not send queued items.
- **Every Retry the builder had not opened, and six more:** each press asks once and the error goes. A double tap asks twice where the button stays (notifications, measurements, type exercises, block filter).
- **The `buttons.css` rule** catches only Retry-type buttons (all JSX checked).
- **Colours, five looks, six accents, from pixels:** error words at least 5.1, Retry 13.3, block name 5.0, badge 5.2, coming day 5.3 (OLED and dark tinted: week card only).
- **Hierarchy survives;** light tinted is closest (secondary 7.2, muted 5.7). Trained days have a dot, bold number and strong outline, so do not depend on colour. Missed and coming days share an outline and differ by number shade and side of today; in light that shade difference is small.
- **Photos:** sizes kept, also with two; a tap asks again; slow is fine. After an outage over 20 s tiles return by themselves; after a shorter one they need a tap, where develop keeps an empty box.
- **B1 merged and built:** typecheck passes. Home, Training, Exercises and Body with failing requests show both changes correctly in light and dark, and recover. 112 of 112 tests in 8 files pass; Vitest still reports the builder's known `scrollIntoView` error.
- **No text conflicts** with open pull requests or B1. No tests weakened, nothing removed, no `:has`.

## Not tested

Real phones, Safari, screen readers, mobile tests, logger timing, the ringing bell, planned blocks with own colours, the "Normalise weights" Retry (no sample exercise has two machines), the comments Retry.

## Pictures for the pull request

Eight, `-390x844.png`, before and after: `social-feed-comments-error-light`, `training-sessions-coming-days-dark`, `social-feed-photo-missing-light`, `logger-live-superset-light`. None shows a place to be fixed.
