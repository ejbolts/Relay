# Relay preview

The app's real screens in one folder of static files, with made-up sample data and no server. It is for looking at a set of changes before they are merged. It never leaves this branch: nothing here belongs in a pull request.

- `frontend/` is built as it is. Nothing in it knows about the preview.
- **The stand-in** (`standin/`) runs in the page before the app. It answers every `/api` request there from the sample data, and keeps the changes in the browser.
- **The shell** (`shell/`) is the page around the app: sample account, phone size, light or dark, what to try, start over.

## Build

```sh
(cd frontend && npm ci)     # once
preview/build.sh            # makes preview/dist and checks its size
node preview/check/serve.mjs 8241
```

`http://127.0.0.1:8241/` shows the preview in a sandboxed frame with the content rules of a private artifact. `http://127.0.0.1:8241/x/y/` serves the same files from a sub-path, unframed. Publish everything in `preview/dist`; `index.html` is its first page.

## Put other changes under it

1. Merge the branch. Only `preview/` is added here, so conflicts can only come from the branches themselves.
2. Run `preview/refresh.sh`. It records the sample data from the new server, compares the stand-in with that server for each account, and builds `dist`. `refresh.sh --no-record` keeps the data, for a change in the stand-in alone. The build's type check finds shared modules that moved or changed shape.
3. Where the answers differ, change the stand-in (the table below says where). A new kind of request or change also belongs in `PATHS` of `capture/replay.py` or in `check/changes.mjs`, or nothing compares it.
4. Open the screens that changed. The browser console says `Preview: nothing answers …` for a request the stand-in does not know.

## Sample data

`data/` holds one file per sample member and `world.json` for what they share (friends, reactions, comments, exercise details). `photos/` holds the synthetic pictures.

```sh
preview/capture/run.sh capture.py
```

This starts this checkout's backend inside the script, on a copy of the sample snapshot, with its clock at 18:00 on 23 December 2026. It needs `gcc`, the backend's Python environment (`.venv` at the root, or `RELAY_PYTHON`) and the snapshot folder (`/tmp/relay-sample`, or `PREVIEW_SNAPSHOT`). Never point it at a real installation. The sample splits call their leg days "Upper body", which Home would show beside squats; `capture/server.py` corrects that in the copy.

The preview's own clock starts on the same day, at an hour that makes it 23 December wherever the viewer is, and stops while the page is closed or the device has been asleep for more than half an hour, so a workout in progress is still today's later on. The day is set in `capture/run.sh`, `standin/clock.ts` and the shell's text.

## Check it against the server

```sh
export TZ=UTC
node preview/check/changes.mjs regular /tmp/log.json                     # one of every kind of change, on the stand-in
preview/capture/run.sh replay.py regular /tmp/answers.json /tmp/log.json # the same changes on the real backend
node preview/check/compare.mjs regular /tmp/answers.json /tmp/log.json   # every answer, side by side
```

`compare.mjs` then opens the account again, as a reload does, and checks that the changes give the same answers.

`refresh.sh` runs these three for every account. Give `replay.py` and `compare.mjs` no log to compare the unchanged account. Accounts: `new`, `regular`, `heavy`, `edge`.

Every answer should agree. The comparison leaves out what each side makes for itself (ids, addresses of pictures, the order of splits, which are listed by id) and runs without the sample administrator, who is not in the preview.

The server dates an award when it next reads the account's awards, and the stand-in after every change. The app reads them after every save, so `changes.mjs` does too; without that, backdated changes give other dates.

## When API answers change

| What changed                                       | Update                                                                 |
| -------------------------------------------------- | ---------------------------------------------------------------------- |
| A field added to something an account owns         | Record the data again. New rows copy their fields from it              |
| A new request                                      | `read` or `save` in `standin/api.ts`                                   |
| A request that only the real server can answer     | `NEEDS_SERVER` in `standin/api.ts`, and the list in `shell/index.html` |
| Workouts, exercises, workout types, splits         | `standin/training.ts`, `standin/split.ts`                              |
| The live workout and finishing it                  | `standin/live.ts`                                                      |
| Searching past workouts                            | `standin/search.ts`                                                    |
| Records and progress                               | `standin/records.ts`                                                   |
| Home, calendar, weekly review, muscle sets         | `standin/dashboard.ts`                                                 |
| Cardio, zones                                      | `standin/cardio.ts`                                                    |
| Cardio sessions logged inside a workout            | `standin/entries.ts`                                                   |
| Friends, feed, reactions, comments, notifications  | `standin/social.ts`                                                    |
| Borders and badges                                 | `standin/awards.ts`: the targets and rules are copied there            |
| Sign-in and account creation                       | `standin/auth.ts`                                                      |
| A file of `frontend/public` used by address        | `PUBLIC_FILES` in `vite.config.ts`                                     |
| Where the app keeps its colour mode or saved copies | `THEME_KEY` and `APP_DATABASE` in `standin/install.ts`                |

## What it cannot do

These say so in a notice: imports, exports, backups, adding photos, reading a cardio screenshot, workout video and YouTube, training together, feedback, admin, and changing the password of a sample account or deleting it.

These are different without a notice:

- Friends never do anything new: nobody answers a comment or accepts a request.
- Phone alerts can't be turned on: the switch stays off, with the app's own explanation.
- There is no offline mode and no app update check, as the page may not use a service worker.
- There is only one device, so a workout changed on another one can't be shown.
- Its speed is not the app's. Answers come from the page itself, on the same thread as the screens.
