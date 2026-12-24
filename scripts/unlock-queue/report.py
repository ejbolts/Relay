p='/tmp/relay-review/r3/unlock-queue.md'
s=open(p).read()
def r(a,b):
    global s
    assert s.count(a)==1,(s.count(a),a[:80]); s=s.replace(a,b)
r("""them then. No server change; the cached reads are cleared once, as before.
""","""them then. The cached reads are cleared once, as before.
- **The request names its account** (optional `account` in `POST /api/profile/unlocks/seen`). When another account is signed in,
  the server answers `409 unlocks_account_mismatch` and saves nothing. I chose a refusal over a quiet 204 (tips do the same), so
  the phone keeps that account's list for its next check. Older app releases leave the field out; older servers ignore it.
""")
r("""asked for behind the finish popup, once the workout has been sent and its records are
  in, and shown after Done.""","""asked for behind the finish popup, once the refresh that follows the save is in,
  and shown after Done.""")
r("""neither asks nor shows; an answer older than a minute is
  asked for again; coming back to a half-finished celebration re-checks what is still new.
""","""neither asks nor shows.
""")
r("""It now runs on behind the header, so the hard dark band is gone. Reduced motion shows none of it, as before.
""","""It now runs on behind the header, so the hard dark band is gone. On wide screens it sits behind the border and its
  colours run into each other. The words have a soft dark shade and the grade label a dark backing (Mythic in a lighter red).
  Reduced motion shows none of the moving light, as before.

## After the review

1. Contrast of the Mythic text and all grade labels: fixed, see "Contrast".
2. "Open" and then another tab: the wish is dropped. In the app with the profile's code held back: Open, Home, code arrives -> Home
   stays, no Collection; without leaving, it opens.
3. The one-minute rule for answers is gone.
4. The account is named in the request; the browser's own guard is gone.
5. Each untested line now fails a test of its own when removed: the records message waiting for the reward, `initialBorder`,
   `notedBefore`, `keepalive`; also the new `account`, `click` and "Open, then another tab" lines (checked in a copy).
   `rewardsRevision` is deleted: the refresh after a save sets the same value. I did not measure a slow line; earlier runs showed that
   refresh 0.4-2.6 s behind the records reply, which is the most it could gain, normally while the finish popup is still open.
6. The re-check on return is gone, and `useAppInUse` also listens for `click`.
7. 1440 px: the light is centred on the border and the separate blobs have merged.
""")
i=s.index("`api.ts`: only"); j=s.index("## Commands and results")
s=s[:i]+"""`api.ts`: `keepalive: true` and `account` on the existing "seen" request. `profileUnlocks.ts`: additions only; what the native
  app uses is unchanged.
- Server: `backend/app/{accounts,profile_unlocks}.py`, `backend/tests/test_profile_unlocks.py`

"""+s[j:]
i=s.index("| Check | Result |"); j=s.index("The full suites were not run")
s=s[:i]+"""| Check | Result |
| --- | --- |
| `npm run build` (runs `tsc -b`) | passed, at the last commit |
| `npx eslint`, `npx prettier --check` on the touched files | passed |
| `prettier --check mobile/PARITY.md` | fails on its table, as it does on `origin/develop`; my line is not part of it |
| `AppRewards.test.tsx` | 4 passed, at the last commit |
| @@T4@@
| `backend/tests/test_profile_unlocks.py`, `ruff check` | 8 passed; clean |
| The same tests with the seven lines removed, in a copy | 10 failed, as they should |
| 32 more related files | 332 passed on the reviewed commit, not repeated |
| `mobile/`: `npm run typecheck`, `jest awardChecks` | passed on the reviewed commit; the shared module has not changed since |

"""+s[j:]
r("## Measured (same machine","""## Contrast

Lowest value at any point behind the text, over the 36 s after which the light repeats, from pixels. Light and dark are the same.

| | needed | 320x568 | 390x844 | 1440x900 |
| --- | --- | --- | --- | --- |
| MYTHIC, reviewed build | 4.5 | 1.14 | 1.20 | 1.38 |
| MYTHIC, now | 4.5 | 8.50 | 8.55 | 8.46 |
| Requirement line, now (was 2.3-3.5) | 4.5 | 6.07 | 6.69 | 6.21 |
| "Also unlocked", now | 4.5 | 5.58 | 7.08 | 6.32 |
| "1 of 4", now | 4.5 | 5.03 | 6.38 | 5.74 |
| Name, now (large; worst colour of its gradient) | 3 | see note | 3.50 | 3.42 |

Note: at 320 px one of the small white lights that circle the border passes behind the top of the name for a moment, about 2.5% of its
area, as it did before. Other labels, lowest of the three sizes: Common 8.6, Rare 6.7, Epic 5.1, Legendary 10.2, Badge and
Challenge 6.1.

## Measured (same machine""")
r("load average 30-54, browser in the timing lane)","load average 30-54, browser in the timing lane)\n\nTaken on the reviewed commit, except where it says so.")
r("""| settled | 34.6-40.3 | 59.8-60 |
""","""| settled | 34.6-40.3 | 59.8-60 |
| settled, last commit | | @@FPS@@ |
""")
r("- Account switch on one phone: each account kept its own list and its own rewards (see the note under gaps).\n","- Account switch on one phone (reviewed commit): each account kept its own list and its own rewards.\n")
i=s.index("- **Account switch was driven"); j=s.index("- If the device's storage")
s=s[:i]+"- The account named in the request is covered by a backend and a frontend test. I did not repeat the switch in the running app.\n"+s[j:]
r("- Two devices in use within the same minute can both show the same reward.","- Two devices or tabs in use at the same time can both show the same reward.")
i=s.index("`rewards-flow-after-360x780.gif` ("); j=s.index("Scripts and raw output")
s=s[:i]+"""`rewards-flow-after-360x780.gif` (@@GIF@@).
Before and after stills are from the same day (23 December); all "after" ones were taken again on the last commit.
"""+s[j:]
i=s.index("**What changed and why**"); j=s.index("**How it was verified")
s=s[:i]+"""**What changed and why**

Closing the first of several new borders or badges, or closing the app on it, dropped the rest without a word. Now the rest comes back at
the next opening, and closing early says "4 more rewards in your Collection" with Open. Rewards are looked up behind the finish popup, so
they follow Done sooner, and they wait for the records message instead of opening under it. The Mythic background no longer blurs live,
runs smoothly and has no dark band under the header, and its text stays readable while the light turns.

The "seen" request now names its account. The server refuses it (409) when another account is signed in, so a slow request after a switch
cannot mark the wrong account's rewards. The field is optional: older app releases and older servers keep working.

"""+s[j:]
open(p,'w').write(s)
