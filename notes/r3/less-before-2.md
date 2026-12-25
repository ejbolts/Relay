# D22 part 2. All changes together open as fast as before

## Done / left / next commands (25 Dec, 06:40 UTC)
Branch `feature/less-before-home-2`, pushed. Worktree `/home/user/wt/less-before-2`. Scripts and logs: `L=/tmp/claude-0/s/417721185367/scratchpad/lb2`. PR text: `/tmp/relay-review/pr/less-before-2.md`. Scratch worktree `/home/user/wt/lb2-all` (branch `tmp/lb2-all`, never push).

It is made from #740 with #731 (holds #719, #688), #734 (holds #681, #686, #682, #699, #680, #732, #692), #739 (holds #727, #726, #679, #698, #699, #717) and #687 merged in, because those hold lines I change. **It merges after them.** No other branch was changed, no `mobile/` file, `git config` untouched.

**Done**
- 20 small functions left 20 large files (list below). No new `import()`, no change in what anything does.
- Bytes: table below. tsc 0 (branch and combined tree), eslint, prettier, native typecheck 0.
- Native tests that reach a changed file within two steps: 734 of 734 in 47 files.
- Web tests: see "Tests".
- `$L/conf.sh`: no conflict with any branch in `open-refs.txt`, the four coming ones, #menus-look-alike, #quicker-live-workout, #quick-weigh-in or 99cf7a05.

**Left**: see the hand-back.
