# Review of A5 (feature/back-one-place, b52b2633) — running notes

Own diff = `git diff <merge of #685 #702 #735> HEAD` (27 files). Servers: 8530 combined with A5, 8531 before A5, 8532 branch alone.

## Findings (as found)
1. MUST-FIX (07:45): the step back made at start-up is missed. Reload with a popup open on Home (or in Edit Home): `show` runs in a
   layout effect and calls `history.go(-1)`; the `popstate` listener is added in a passive effect, later. The app then thinks it is at
   index 1 while the browser is at 0. Next Edit Home + Cancel leaves the app. Script edit1.mjs. (details below)
