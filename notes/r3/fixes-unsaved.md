# A9: what to change after the review (lead's decisions)
Read r3/review-unsaved.md. Work in /home/user/wt/unsaved (feature/keep-unsaved-split), then merge that branch into A18 (`git merge --no-edit`).
1. Must: after a failed save of profile sharing read the choices again; no sentence about public/private until that worked; badge right too; test for a cut reply (saved, answer lost), both directions.
2. Forward, Keep, Back, Discard goes where it should (`restoreNavigation` in App.tsx: Forward steps back instead of adding an entry), with a test. If this grows beyond a few lines, tell me: A5 rebuilds this area.
3. Trim the split's name before comparing (`savedContent`), with a test.
4. Optional 5 (a typed but not added "New workout type"): include it if it is one line in the same guard; optional 8 only if trivial.
5. PR text: known gaps are reload, being signed out elsewhere, a tapped phone notification.
Pictures: the reviewer's three pairs. Check only what these touch. Final PR text in r3/unsaved.md.
