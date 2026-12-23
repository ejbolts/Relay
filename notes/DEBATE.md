# Round 2: the debate

The lead decides. Your job is to make the decision good. Spec text (owner's own words, condensed):

> Build what makes Relay clearly better for the people who use it. Every change must have a reason a user would feel.
> Things to look for in performance: "10x" is the ambition, judged on what people feel: opening, switching screens, logging,
> saving, scrolling, on a slow phone with a slow connection and with a long history; many people at once on a small
> server. Honest numbers before/after under the same conditions. Never remove or hide a feature to look faster. The
> loading behaviour must not trade one wait for another. Keep API and database backward compatible, database changes
> safe and reversible. Prefer changes that keep the code simpler or as simple.
> Only changes you would be very confident to merge become PRs. One improvement per PR.

**Proposer** writes the list of changes worth building, ranked by what a person feels x how many people x how often,
minus risk and size. For each: a name; what a user notices; the evidence (from which Round 1 report, with the number);
the plan at code level (files, functions, approach, what stays untouched); how it is measured before/after or judged; the
expected result as an honest range; what can go wrong; size (S/M/L); which other changes touch the same code; and which
Round 1 findings it leaves out and why. READ THE CODE before proposing a plan: a finding is not yet a plan. Check that
each plan truly fits how the code works. Do small experiments where the answer decides a plan (in your own worktree;
throw it away after). Merge findings that share one cause; split changes that a reviewer would want to judge separately.

**Challengers** try to make each proposal fail: is the finding real and felt? Is the plan right in the code, does it miss
a case (offline, other tabs, native app, older clients, account switch, sample accounts, undo, long history)? Is there a
simpler way with the same result? Is the expected gain believable: test the cheapest claim yourself. Does it conflict
with AGENTS.md or docs/FEATURE-DECISIONS.md? Is something more valuable missing? Do not agree without evidence. For each
proposal give a verdict: **keep**, **change** (exactly how) or **drop** (why), with evidence. Name what is missing.

All Round 1 reports are in `/tmp/relay-review/r1/` (a-* experience, b-* performance, c-* features and engagement; some may
still be being written). Read the ones of your own category fully and skim the others: a performance change must not spoil
the experience, a feature must not slow the app down. Reports go to `/tmp/relay-review/r2/<your-name>.md`; your final
message is a summary of at most 500 words plus the path.
