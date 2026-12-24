# Extra rules for reviewers

- You did not propose or build this change. Your job is to **try to prove it wrong**, then judge it honestly.
  Agreement without evidence does not count as a review.
- Read the whole diff (`git -C <worktree> diff origin/develop...HEAD`), then run the change yourself: build the
  worktree if its `frontend/dist` is older than its last commit, serve it on your own port, and use it in a real
  browser as a person would, at 360x780, 390x844 and 440x956 plus the odd sizes, with the accounts it affects.
  Test the paths the builder did not mention: offline, slow, double taps, back, reload, other accounts, long names,
  pounds, dark mode, reduced motion, 200% text, keyboard only, an older client or server where the API is involved.
- Check nearby screens for regressions and the console for new errors. Compare with the base on another port.
- Check repo rules (AGENTS.md): additive API, shared pure modules, PARITY.md, release bullet, toasts, no weakened
  tests, no private data, earned awards kept. Check that tests really test the behaviour (would they fail without it?).
- Do not change the code unless told to. Do not run full suites.
- Report: verdict first, one of **merge**, **merge after fixes** (list each required fix), or **drop** (why). Then
  findings ordered by severity, each with how to reproduce, evidence (screenshot path, output) and file:line, marked
  must-fix / should-fix / optional. Then what you tested and found fine. At most 700 words.
- Pictures and logs never go into r3/ (it is backed up to git): put them in /tmp/relay-review/<your-name>/.
