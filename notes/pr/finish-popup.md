**Merge order:** merge #720 (records on assisted and bodyweight lifts) and #724 (missed day) first; both are merged into this branch. No other open pull request conflicts with it.

Part of the app review: {{plan:C4|C4 in the review's change list}}.

## What changed and why

After a workout, the pop-up showed three figures, then grew three times: a suggestion arrived, then a list of records once the server had answered. The records read "All time Relative strength PR · 1.44× BW · at 82.7 kg BW". Without signal there was nothing but the figures.

Now the pop-up opens complete and keeps its height:

- **What got better:** up to three lifts, then "and 2 more". A record says what it beat: "97.5 kg × 12 · beat 95 kg × 12".
- **Heaviest yet** is named as news, with an arrow. Only a record has a trophy.
- **One greeting** at most, in the line over the title: "Your first workout", or "Welcome back" after two weeks.
- **One next step** at most: compare two machines, or set a rep range.
- **Without signal** it says the same. The server's answer only corrects a line where it stands. If older training isn't on the phone, the line says "best since 2 Oct" and has no trophy.
- A record on a lift without a line still gets the usual celebration message.
- If you close the pop-up before the workout has synced, the same records are not announced a second time.

Two things that belong here:

- The phone now compares **normalised machines** as the server does, so the PR badge in a live workout and the saved record agree.
- A training partner's **missed day** shows its date instead of a running "Live 5:02".

What it never does: praise a streak, more help on an assisted lift, or anything on a lighter day. Nothing is said then.

## Before and after

{{BEFORE_AFTER}}

## How it was checked

{{CHECKED}}

**To try it:**

1. Start a workout, log one set heavier than your best on two or three lifts, and finish it.
2. Do the same in flight mode, then switch it off. The pop-up should not move.

## Risks

- **API:** two additions. The exercise list has `machine_factors`, and the read of older bests accepts `normalised=true`. Apps that don't use them get the same answers as before; a test checks this.
- A workout finished just before the update shows its figures without lines, once. Its records come as the usual message.
- The next-reward line (C5, not open yet) belongs in the same one row, after the two suggestions.

## Android and iOS

No mobile source file changes. `mobile/PARITY.md` lists the two gaps.

_Suggestion, not tested on Android/iOS:_ the app's summary can use `finishLines.ts` as it is, since it has no browser code.

Platforms: web (mobile gap recorded in mobile/PARITY.md)
