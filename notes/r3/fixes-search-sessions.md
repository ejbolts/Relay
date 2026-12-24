# C12: what to change after the review (lead's decisions)
Read r3/review-search-sessions.md. Then, in /home/user/wt/search-sessions, same branch:
1. Forward, then Back, must keep the search (reviewer's point 1), with a test that uses Forward.
2. Deleting the only result on the last page shows the previous page (point 2), with a test.
3. Keep the one-note rule. Correct the technical reference and the PR text to what the code does, and the time: "about 30 ms for 1,650 workouts, 60 to 70 ms with several thousand notes" (I correct CHANGES.md).
4. Typing pause 400 ms instead of 250.
5. Not now: index, paging across devices, reload. Name them in the PR text only if a reader needs them.
Check only what these touch. Merge-tree with all open branches (/tmp/relay-review/merge-check.sh). Update r3/search-sessions.md with the final PR text; push; stop servers; hand back.
