## State of the preview, 25 Dec, 07:10 UTC

**`tmp/preview` (local, never pushed, /home/user/wt/preview, head 343cb1e6, nothing uncommitted):** the lead's 99cf7a05 (develop, #676, #677 to #740 except #678) plus four commits in `preview/` only. Nothing published.

**`preview/dist` is built from that head:** 202 files, 13.6 MB, largest `data/heavy.json` 2.7 MB (limits 256 files, 32 MiB, 64 MiB).

**Checked on 99cf7a05**
- Data recorded anew. Stand-in against the real server, every answer agrees: unchanged + changed account new 49 + 168, regular 55 + 179, heavy 55 + 178, edge 55 + 162. New: the changed account opened again gives the same answers (54, 55, 55, 55).
- In Chromium: framed on a desktop, at 390x844 and 360x780, and with storage refused; accounts, sign-up (working, used code, taken name and username, short password), start over, sizes, dark, pause of a night and of days, the parts that need the server, What's new with its pictures (`release.json?head` / `?notes`).
- Workouts finished in all four accounts, and a second one started after it, are there after a reload.
- Tours of all four accounts, no page errors, pictures looked at on contact sheets (not New's settings and guides, which are the same screens). Not reached: what an account's data lacks, some split steps in New, and the finish in Heavy and New (the tour ticked too little to finish; workout.mjs covers both).
- The tours of regular and edge, signup, cardio-log, new-parts, needs, pause and framed (desk, 390) ran BEFORE the last stand-in fix (finished workout and reload); compared with the server again after it, but not toured again.

**Not checked:** Safari / iPhone's engine (WebKit can't be downloaded here), a real phone, the published artifact itself.

**Faults of the app found on the way (not the stand-in)**
1. Reorder exercises, on develop since 54d5f22f: a long exercise name makes the rows wider than the sheet, and all drag handles lie outside the screen (right edge 807 px of 390). Steps: Edge, Resume, three dots of the first exercise, Reorder exercises. Fix, measured in the page (handles at 353 px): `grid-template-columns: minmax(0, 1fr);` in `.exercise-reorder-list` (exerciseReorder.css). Script: `preview/reorder.mjs`.
2. Small: Collection, Borders, Christmas 2026 says "9 days left" although it is unlocked (`borderTimeLabel(preview)` in ProfileBorderPicker.tsx is shown for unlocked borders too). Seen in Regular and Heavy.

**Next step for A5, A15, B10, C4 and part 2 of #740, one command:**
- merge as well: `/tmp/relay-review/r3/mix/all.sh <numbers>` (merge, tsc, tests, record + compare, build, browser)
- merged already by the lead: `/tmp/relay-review/r3/mix/all.sh --from refresh` (about 15 minutes, then browser about 75; `TOURS="edge"` in front of it for fewer tours, `TOURS=" "` for none)
- Results: `r3/mix/refresh.log`, `r3/mix/browser-*.log`; pictures `preview/shots`. Look at every "to look at" line. C4 (finish pop-up) and B10 (ticking) can change the buttons `preview/workout.mjs` and `tour.mjs` press.
- Look by hand: `cd /home/user/wt/preview && node preview/check/serve.mjs 8241` (framed at `/`, bare at `/x/y/`).
More in `r3/preview-merges.md`; a copy of the scripts is in `r3/mix-scripts.txt`.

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

## Final state, 25 Dec 2026, 16:30 UTC
The private artifact 31af1ba5-481b-4348-9a03-8d3563079a9c ("Relay preview") holds every pull request, #676 to #758 (without #678).
Built from tmp/preview fc7fdb63 (local). Its data/ files are from the first upload: recording again gives new random ids, and
changes the owner saved would then point nowhere. For an update, keep the data/ files of the artifact (read_file, or the copy in
/home/user/wt/pv-upload; copy what you upload into the repository folder first) unless the sample data itself changes, and upload only app.js, release.json and what else differs.
