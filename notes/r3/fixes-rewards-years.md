# C6: what to change after the review (lead's decisions, 24 Dec)
Read r3/review-rewards-years.md first. Then:
1. **Must:** a second tap never reaches the sliding details (reviewer's point 1). The details take no taps until they are at rest; with a test. Reproduce with the reviewer's script before and after.
2. **Fix:** details whose height ends in a fraction of a pixel block swiping (point 2).
3. **Rule change for Eight, Twelve and Twenty Seasons:** they count ALL months with four or more training days, ever. A break never sets them back: five years of training may not restart because of an operation or a baby.
   Text in this sense: "Train on 4 or more days in 24 months. Breaks never set it back." Progress "31 / 60 months". Four Seasons keeps C2's rule and text (holders!). Check that the family still reads well when a higher level is
   earned and Four Seasons is not (level buttons, "next level", collection counts), that the unlock date is the end of the day on which the last needed month reached its fourth training day, and that deleting workouts and the delete warning still work.
   Update REWARDS wording in the release bullet, docs and tests. Tell me the new text for REWARDS.md in your report (I edit that file).
4. **Fix:** problem 34 of r1/a-wrap.md: "Unlocked 21 Dec / 2026" breaks at 320 to 350 px in the Collection.
5. **Fix if it is one or two lines of CSS:** "Wear border" on one line at 320 px and at 384 to 402 px with 150 % text; level buttons at least 44 px wide at larger text.
6. **Slide:** animate `transform` instead of `top` if that is simple; otherwise leave it.
7. PR text: say that a server rollback takes off a worn NEW border until the person puts it on again (levels and dates come back). Retake only pictures that changed; leave out `collection-autumn-example-after-*`.
Then update r3/rewards-years.md (final PR text), push, hand back. Ports 8327, 8328.
