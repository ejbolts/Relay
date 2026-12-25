# Review of D23, feature/comment-box-below-exercises at fdd21660 (independent reviewer, 25 Dec 08:20 UTC, in progress)

Tools and pictures: /tmp/relay-review/review-d23/. Servers 8540 (branch), 8542 (relay-base).

## So far
- Tests real: without trainTogether.css's rule `feedCardRows.test.ts` fails (6 instead of 7: null); 37 related tests pass with it. The second fix (sharing.css: comment column, name breaks) has **no test**: everything stays green without it.
- 10 kinds of card (alone, own, 1/2/3/7 partners, 0/1/3 photos, photo error, cardio, no exercises, long names, reactions), comments closed and open with an unsent comment: dark 100 % at 4 sizes and light 200 % at 17 sizes fine. On base every card with partners and exercises overlaps by 138 px (275 px at 200 %) and every comment card spills by 96 px at 200 %.
- merge-order --pairs: no conflicting pair, whole order merges.
