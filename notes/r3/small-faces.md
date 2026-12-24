# B9 small-faces: report

- Branch `feature/small-photos-small-faces`, worktree `/home/user/wt/small-faces`, pushed. Not stacked on anything.
- `git merge-tree` against every open `feature/*` branch is clean, apart from two old branches that conflict with `develop` itself in `App.tsx`
  (`trash-icon-only-delete`, `workout-save-notes-button`; this change does not touch that file).

## What changed
- **One rule:** `avatarImage(url, rem)` in `frontend/src/imageCopies.ts`. A face says how wide it is drawn, in rem. Without a width it is always the full photo.
  The two lists of class names in `ProfileAvatar.tsx` that guessed the size are gone.
- **Faces and widths (rem):** header button 1.7; notifications 2; friends' week board 2; lists, feed, comments, friends' activity 2.4; friends rail 3.25; comparison
  and "Friends" on an exercise 2.25; lift picker 1.25; reactions 2.5; friend code 2.5; weekly review 1.75; trained-with 1.5; Train together 18 to 42 px;
  profile header 4.5. Full photo, no width: Home profile card, unlock popup, border preview, border details, lost-border popup, and the Collection tiles.
- **Collection tiles** stand under a large preview of the same photo, so they reuse that file instead of asking for a second, small one.
- **Offline set:** `includeManifestIcons: false`, `icon-192.png` added by name. `relay-logo.png` stays (share card).
- **Sign-in logo:** `src/assets/relay-logo.webp`, 10.1 KB (PNG 81.1 KB). Hevy and Strong logos resized to 120 px (41.8 to 7.3 KB), same names.
- Notes: release bullet "Small photos" after "Photos"; technical reference (offline set). No `mobile/` file changed; no PARITY line (the app already picks by size).

## Measured (Chromium's own net log, 390x844 at 3x, base 8354 against 8353, fresh servers)
| | Before | After |
| --- | --- | --- |
| First visit, signed out, everything | 1,854 KB | 1,375 KB |
| First visit, signed in (regular), without account data | 1,849 KB | 1,451 KB |
| Offline set on the wire | 1,703 KB | 1,307 KB |
| Exercise > Friends, faces, heavy | 306 KB (11) | 16 KB (7) |
| Exercise > Friends, faces, regular | 142 KB (5) | 2 KB (1) |
| Notifications, faces, heavy / regular | 29 / 28 KB | 2.4 / 0 KB |
| Social, faces, heavy / regular | 16 / 2 KB | the same |
| Friend code, faces | 16 KB | the same (own photo already on the phone) |

- Fewer files after, because Home had already loaded the same small copies. "Without account data": the local server sends JSON uncompressed; it is equal on both sides.
- **Friend's profile with the comparison: no saving at 3x.** The 72 px header needs the full photo and the comparison reuses it. Regular: 31 KB before, 43 KB after; the
  difference is five friend-list faces of about 2 KB that loaded within the window. The heavy "after" run of this one screen failed (a popup lay on top).

## Checked
- **Said against drawn:** 13 kinds of place on real screens, 11 more kinds measured with the app's stylesheets. All match. No small copy is stretched.
- **Text 1.5 times larger** (browser font 24 px): the rail (234 device px) switches to the full photo; 173 px faces keep the small copy.
- **Sharp at 3x:** `faces-sharp-3x-before-after.png`, looked at enlarged. No difference to the worse.
- **Moving:** Relay has no moving photos: the server stores one still WebP per upload. What moves is the border. It still does: 2 running animations, 23 of 24
  frames differ (`border-still-moves-after.gif`), and the large photo is the full copy.
- **Offline, installed worker, network cut:** share card drawn and exported with the logo; `icon-192.png` 200 from the phone; a notification shown with it.
  `icon-512` and the maskable icon are no longer there offline, as intended.
- **Install:** manifest without errors, no installability errors, three icons answer 200 at the stated sizes.
- Build, `tsc -b`, eslint, prettier: pass. Vitest: 64 of 64 in the six directly changed or closest files; 196 of 201 in the related 18.
  The other 5 (emoji picker in FriendsActivity, WorkoutComments, WorkoutReactionPeople) wait one second for a sheet and fail **the same way on untouched
  `develop`** on this machine at a load of 50. Not seen passing here: let CI decide.
- Mobile: `npm run typecheck` passes; Jest 27 of 27 in the three files that use the photo rule.

## Not checked
- Real phones, Safari, real photos (sample photos are drawings and compress well), other DPRs than 3, a real push while offline. The wrap check was not run: no layout changed.
- 440x956: only sign-in has a pair (a weekly review popup lay over the others on the base).

## Best picture pairs (media/small-faces/)
1. `faces-sharp-3x-before-after.png`  2. `exercise-friends-before|after-390x844.png` (also 360 dark)  3. `social-notifications-before|after-390x844.png` (also 360 dark)
4. `auth-sign-in-before|after-390x844.png` (also 360, 440)  5. `share-card-offline-after-390x844.png` with `share-card-offline-export-after.png`  6. `border-still-moves-after.gif`

## What a reviewer should attack
- A small face that forgets `size`: it loads the full photo (sharp, heavy). TypeScript does not insist, on purpose: open branches re-indent the large ones.
- A stylesheet that draws a face larger than its `size` says. Nothing but the check script ties the two together.
- Collection tiles when the preview is not shown. An update from an old installed version that still holds the old offline set.

## PR text
**Title:** Small photos for small faces, and a lighter first visit

### What changed and why
Notifications and the friends list on an exercise loaded a large photo for a face the size of a fingertip. A first visit also stored two big launcher icons that Relay itself
never shows.
- Every small face now says how large it is drawn, and one shared rule picks the photo that fits. With larger text, the larger photo is used again.
- The sign-in logo is 10 KB instead of 81.
- The two big launcher icons are no longer stored for offline use. The phone fetches them itself when you install Relay.
- The Hevy and Strong logos are stored at the size they are shown.

| Downloaded | Before | After |
| --- | --- | --- |
| First visit, signed out | 1,854 KB | 1,375 KB |
| Friends on an exercise, 5 years of training | 306 KB | 16 KB |
| Friends on an exercise, 3 months | 142 KB | 2 KB |
| Photos in notifications | 29 KB | 2 KB |

Social and a friend's profile download as much as before: Social was already small, and the large photo on a profile needs the large file.

### How it was verified and how to try it
- Measured with the browser's own network log, on sample accounts, at the sharpness of a modern phone (3x).
- Faces compared before and after, enlarged: just as sharp. Moving borders still move.
- With the network cut: a share card is made with the logo, and a notification shows its icon.
- The install check finds no errors and all three icons.
- Five emoji-picker tests time out on the busy review machine, with and without this change. The checks here decide.
- **Try it:** open Training > Exercises > Bench Press and scroll to Friends. Then turn on flight mode and share a workout card.

### Risks
- A new small face that does not say its size loads the large photo: sharp, but heavier.
- Real photos are larger than the sample ones, so the savings will differ.

### Android and iOS
Suggestion, not tested on Android/iOS: install Relay once on each and look at the icon on the home screen. The native app already picks photos by size and is unchanged.

Platforms: web
