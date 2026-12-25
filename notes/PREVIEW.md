## State of the preview, 25 Dec, 03:25 UTC (stopped for the usage limit; go on after 05:20)

**Merged in `tmp/preview` (local, /home/user/wt/preview, head 8880a26c, nothing uncommitted):** develop 6b2d36a1 and every open pull request up to #734, except #678 (documents only, always last).
Final round 3 heads are in: #714 88035e91, #715 58eebc29, #718 19450052, #719 367c73ff, #731 9a908435; also #732 2f6d4685, #733 2697a476, #734 85d1d121. **Not in: #735 (d7593db2) and later ones.**

**Checked**
- `tsc -b`: clean at f88e9ae9 (all of the above, with the earlier heads of #714, #715, #718, #731). On 8880a26c: **not run** (it waited 8 minutes for a place in heavy.sh); `all.sh` runs it first.
  Since f88e9ae9 the web code differs only in `workoutDraft.ts` (one line) and one test file.
- Stand-in against the real server at f88e9ae9, data recorded anew: every answer agrees (new 49 + 168, regular 55 + 179, heavy 55 + 178, edge 55 + 162).
- `preview/dist` is built from f88e9ae9 and the stand-in of bdd537a6: 202 files, 13.6 MB, largest 2.7 MB. **No browser check has run on this build**; the last ones (all fine) were on the build of 01:52 with #729 and #730.

**Left**
1. The tests that #714, #715, #718, #719, #731 to #734 change or lean on. The server part was stopped at about 75 % without a failure, the web part had not started: count it as not run.
2. Record, compare and build again on the final heads (#714, #715, #718 changed server code after the recording).
3. Browser checks on that build, with the tours of regular, edge and heavy and `pictures.mjs`, which have not run yet.

**Next step, one command (merges, types, tests, record and compare, build, browser; each heavy part waits in heavy.sh):**
`/tmp/relay-review/r3/mix/all.sh 714 715 718 719 731 732 733 734 735` (add later numbers). Go on from a later part with `--from tests|refresh|browser`.
Results: `r3/mix/refresh.log`, `r3/mix/browser-*.log`. More in `r3/preview-merges.md`; a copy of the scripts is in `r3/mix-scripts.txt`.

# The interactive preview (owner's spec, section 10, condensed) and the lead's design

Owner's requirements: the **frontend only**, with the backend replaced by **a small stand-in that runs in the browser**
and answers with made-up sample data; never connected to production; stand-in code never enters an improvement PR.
The owner must be able to: open every main screen and use the app normally (log a workout, react to a post, change
settings, earn a badge or border, see the animations); see their changes stay while they click around, with a way to
reset; switch between New, Regular, Heavy and Edge without a password; try the two-step Create account flow with its
errors (a working invite code, a "used" one, a taken username); use it on their own phone; on a computer see it in a
phone-size frame with a switch between the phone sizes. If a part cannot work without the real backend, say so clearly in
the preview instead of failing silently. It judges look, flow and feel: never present its speed as real.

How it is served: a **private claude.ai artifact** (published by the lead from files on disk). Limits of that host:
- Files: index.html plus own files by RELATIVE path; at most 256 files a call, 32 MiB a file, 64 MiB in all; only JPEG, PNG,
  GIF, WebP images (no AVIF/HEIC). No file with hundreds of data: URIs. No iframe srcdoc: an inner page is its own file
  loaded with `<iframe src>`.
- Content security policy: nothing loads from other hosts (treat it as fully self-contained). Remote images fail.
- Sandboxed frame: no service workers, alert/confirm/prompt, window.print, downloads, clipboard reads, camera, Web Share,
  geolocation. localStorage/sessionStorage/IndexedDB work but may throw: use try/catch and work without them.
- history.pushState with paths does not reach the outer address, but the app must keep working inside its frame.
- The host may set data-theme on the outer page root. The inner app keeps its own theme setting.
- The outer page needs `<!DOCTYPE html>`, `<title>`, a viewport meta (no viewport-fit=cover unless safe-area padding is
  used) and right after the title a `<meta name="claude:search" content="...">` of two to four plain sentences (<600 chars).

Design:
- Outer shell `index.html` (hand-written, small, no framework): on a wide window, a phone frame around an iframe
  (`app.html`) with a size switcher (320x568, 344x882, 360x780, 375x667, 390x844, 402x874, 412x915, 440x956, 690x829),
  an account switcher (New, Regular, Heavy, Edge, and Create account), Reset, light/dark/system, and a short "What to try"
  list with the invite codes and usernames. On a phone, the app fills the screen and a small unobtrusive handle opens the
  same controls. It must never cover the app's own bottom bar or the workout bar.
- Inner `app.html`: the app's own production build with relative asset paths, and one extra script that installs the
  stand-in BEFORE the app starts (fetch, XMLHttpRequest, WebSocket, sendBeacon, service worker registration, push).
  The app's source is not changed. If something truly needs a hook, keep it in preview-only files (alias or plugin in a
  separate Vite config).
- Clock: the sample data was made for one day. Shim Date/Intl "now" (not timers) so that the preview starts on the
  capture date and moves forward normally; say so in the shell ("Preview date: 23 December 2026").
- Data: `capture` script runs the real backend on the sample snapshot and records the answers each account needs (all
  opening reads, every tab, history pages, exercise pages, friends' profiles, collection, notifications...) into JSON files
  per account plus the photos and avatars as files; the stand-in loads a base file lazily and rewrites media URLs to the
  relative files. Heavy may be trimmed where nobody would notice, but must still feel like years of training.
- Behaviour: a small in-browser store over the captured answers. Real logic, reusing the app's own shared pure modules in
  `frontend/src` where they exist, for: live workout draft and finish (history, records, dashboard, weekly sets, calendar,
  streak, awards and the unlock popup all move), edit, delete and undo; cardio; check-ins, measurements, goals; reactions,
  comments, follow, notifications read; preferences, Home layout, split, blocks, profile edits, wear border, pin badge;
  sign-in, sign-out, sign-up with checks. Unknown requests: answer with a clear error the app shows, and a one-line notice
  in the shell naming the part that needs the real server; never silence.
- State persists per account in the browser (IndexedDB or localStorage) and Reset clears it.
- Everything lives in one folder `preview/` at the repo root of a local branch, with a README and one build command
  (`npm run` or a script) that makes `preview/dist/`. This branch is never pushed as a pull request.
