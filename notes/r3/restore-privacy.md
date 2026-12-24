# D5 Restoring a backup never shares more than now (feature/restore-keeps-privacy)

**READY for a second look, head adbca814.** Both must-fixes of `review-restore-privacy.md` are in:
1. The checked choices are always written, so a text such as 'no' in a crafted backup is never read back as on. Tests for text, number, blob, NULL, an unknown
   visibility and a missing column.
2. New preview field `sharing_reduced` (additive) and one sentence when the backup shared less: "You shared less back then, so your profile will share less
   again." When both apply: "What you keep private now stays private. What you kept private back then becomes private again."

**Rule:** after a restore an account shares nothing it did not share just before: each sharing choice ends at the narrower of
today's and the backup's.

## What changed
- `backend/app/account_archive.py`: the restore reads today's choices inside its own transaction (before it deletes anything), puts the
  backup's rows back as before, then stores the narrower of both (`stored_sharing`, `narrower_sharing`, `store_sharing`). No row counts as private.
- Preview: new fields `sharing_kept` (the backup shared something that is kept private now) and `sharing_reduced` (the account will share less than
  now), both additive, default false.
- Web: one line in the confirmation, under the existing warning: "This backup is from when you shared more. What you keep private now stays
  private." (`archiveSharingNote` in the shared `accountArchive.ts`). An older server doesn't send the field: no line.
- Docs: TECHNICAL-REFERENCE (Full backups), PARITY line after "Videos", release bullet after "Animations" (the place before "Small changes"
  conflicts with #A18 and A17; mt.sh below is clean).

## Every other setting in a backup (looked at one by one in ACCOUNT_ROWS and UserSetting keys)
- Live presence and live workout name (`share_online_status`, `share_live_workouts`) are sharing choices: same rule.
- Friendships, requests, blocks, reactions, comments, notices, push devices, live workouts, Train together: not in a backup, untouched. Tests cover
  a friend removed since and a member blocked since.
- Name, photo, password, sex, border, badges: the account row is never restored.
- `user_settings` (units, week start, rest, splits, Home layout, notices seen, auto-save): none shares anything.
- `backup-account` (command line) only writes; there is no other restore.

## Accounts that already have the fault
Not changed automatically, on purpose: after an old restore the profile may be public because the person wants it so, and making it private would take
their friends and Social away without a word. Read-only query for the owner that names who it could be (it also names people
who shared as much before their restore, so run it before this update and ask, don't change; tested on the base server after two restores: it named exactly those two accounts):

    SELECT u.username, s.visibility, s.updated_at AS choices_made, MAX(b.created_at) AS restored
    FROM profile_sharing s JOIN users u ON u.id = s.user_id JOIN account_backups b ON b.user_id = s.user_id
    WHERE b.label LIKE 'Before restore%' AND s.updated_at < b.created_at AND s.visibility <> 'private' GROUP BY u.id;

## Checks (all on 24 Dec, machine under heavy load)
| Check | Result |
| --- | --- |
| `test_archive_sharing.py` (new, 20 cases) | pass; 5 fail when only the new write is switched off; 4 of the 5 crafted "off" cases fail on the reviewed head c6f76604 |
| `test_account_archive.py`, `test_account_backups.py` | pass (the second one before the review's fixes) |
| `AccountArchivePanel.test.tsx` | 13 pass |
| `tsc -b`, eslint, prettier, ruff, `npm run build` | clean (PARITY.md fails prettier on develop too) |
| Running app, sample-regular: public backup, then private, then restore | base: public again; now: stays private, stranger gets 404 before and after |
| Running app, sample-heavy (5 years), same steps | base: public again; now: stays private, stranger gets 404 after. The restore took about 6 minutes at load 55 (my script gave up waiting at 5; result read afterwards) |
| Confirmation at 320, 360, 390, 440, all three sentences | no sideways scroll, wraps in 2 to 3 lines; at 320x568 the new line sits under the fold, the old warning stays in view |
| Conflicts with every open feature branch (`/tmp/relay-review/restore-privacy/mt.sh restore-keeps-privacy`) | none new |

Not checked: the native app (it has no line; it gets the rule from the server), 1440 px, dark mode (existing text colours only).
Pictures: `media/restore-privacy/account-restore-{before,after}-390x844.png`; also after 360x780, 440x956 and before/after 320x568;
`account-restore-less-shared-after-390x844.png` for the new sentence.

## What a reviewer should attack
- Changing the sharing choices on a second device while a restore runs (the choice is read inside the write transaction).
- A backup from an old release (before online status existed: the column comes in as "on"; today's "off" must win).
- A backup that shares *less* than now still wins, as before; the confirmation now says so.

## PR text
Can be merged on its own. Planned as D5 in the review's change list.

### What changed and why
Restoring an old backup also restored who could see your profile. Somebody who had made their profile private since was public again after a restore,
body weight and notes included, and nothing said so.

- **A restore never shares more than you share now.** For each choice (who can see the profile, body weight, measurements, notes, goals, machine photos,
  online status, live workouts) the stricter of today's and the backup's counts.
- **The confirmation says so** when it matters: "This backup is from when you shared more. What you keep private now stays private."
- **It also says when you will share less:** "You shared less back then, so your profile will share less again." That happened before too, without a word.
- Friends, blocks and notifications were never part of a backup and stay as they are.

### How it was checked
- Tests for a stranger, a friend, a former friend, a blocked member and an administrator, for each way of sharing, and for accounts that never chose.
- In the running app with 3 months and 5 years of sample data: before, the profile was public again; now it stays private.

**To try it:** share your profile, download a backup in Settings > Data, make the profile private, then restore the backup.

### Risks
Low. No change to stored data or to the backup file. Older apps are protected too; they only miss the extra lines.
Somebody who restored an old backup before this update may still share more than they think. This is not changed for them, because it can't be told whether
they want it. A read-only check for the server's owner is in the review's notes.

### Android and iOS
_Suggestion, not tested on Android/iOS._ The app gets the same protection from the server; its confirmation doesn't have the extra line yet
(recorded in `mobile/PARITY.md`).

Platforms: both (the line in the confirmation: web, mobile gap recorded in mobile/PARITY.md)
