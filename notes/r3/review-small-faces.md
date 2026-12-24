# B9 small-faces: independent review

Branch `feature/small-photos-small-faces`, head 5d2cbd5c, against untouched 6b2d36a1. No code changed.

## Verdict: merge after fixes (one, about one line plus a test)

### Must-fix
1. **A new profile photo shows as a letter until it is saved, on screens below about 2.7x.** Seen at 2.625x (Pixel phones); by the same rule also iPhones at 2x and computers.
   - Do: Edit profile > photo > choose a picture > Use crop, at 412x915 @2.625. The circle shows "R"; console: `ERR_FILE_NOT_FOUND`. At @3, and once saved, the picture shows.
   - Why: the preview is a `blob:` address, and `smallAvatarUrl` (`imageCopies.ts:65`) adds `?variant=small` to it.
   - **Not caused by this change:** the untouched build does the same. But live 1.4.2 has no small copies, so it would first reach people with 1.5.0, and this branch
     writes the rule and sets `size={4.5}` on exactly that face (`ProfileIdentity.tsx:239`).
   - Fix: in `avatarImage` (`imageCopies.ts:85`), a `blob:` address gives only `src`. Add a test there. Not tried by me; the same address without the parameter loads at 3x.
   - Proof: `review-small-faces/sheet-preview.png` (left 2.625x, right 3x), `preview-before|after-412x915.png`.

### Should-fix (in another branch)
2. `feature/next-reward` (C5, no PR yet) adds a 2.5rem face without `size` (`NextRewardSummary.tsx:21`). It merges cleanly without a warning and
   that face takes the full photo: sharp, and the person's own, so little is lost. C5 should add `size={2.5}`.

### Optional
3. PR text could say the page itself is 9 KB smaller unpacked: start styles for class names that left the code are dropped. Harmless: later screens wait for the full
   stylesheet (`lazyComponent.tsx:73`).

## Does a missing `size` need a guard?
**Not in this PR.** Forgetting it gives a sharp but heavier photo, as an unlisted face did before at 3x. A guard would not catch the worse mistake, a `size` that is too small. Requiring it now would collide with `rewards-for-years` and `next-reward`, which move the large faces. Once both are in,
`size: number | 'full'` is a cheap follow-up.

## Attacked and found fine
- **Blurry faces.** Chromium's choice for all 12 widths at 1, 2, 2.625, 3, 3.5 and 4x with text of 16, 20, 24 and 32 px (288 cases): the small copy is never stretched.
- **On real screens** (heavy account, 412x915 @2.625 and 1440x900 @1): drawn width equals stated width, no blurry face, no console error (reactions had not loaded in the
  2.625x run). No avatar rule in the stylesheets draws larger than its `size`. Large faces and the zoomed photo always use the full file (zoom read in the code).
- **Odd photos:** 900x300 half transparent, 500x1500, 100x140. All square, centred, transparency kept, nothing empty.
- **A photo changed a moment ago:** profile and header show the new one at once; each upload has a new address. Friends' copies are checked with the server on every use.
- **No photo:** the letter, no photo asked for beyond what the untouched build asks.
- **Offline faces:** the same before and after. Friends show letters in both, because the server wants a check each time.
- **Update from the older release** (server swapped under an installed app, same data): it moved over by itself, one offline set of 187 files, both 512 px icons gone, no leftovers.
  Then without a server: Relay opens, `relay-logo.png` and `icon-192.png` answer 200. The share card holds the logo and no face; I only looked at the builder's picture.
- **Sign-in logo four seconds late,** light and dark: heading and form do not move, no layout shift recorded. The new logo looks the same enlarged; edges clean in both.
- **Merge:** clean with every open pull request. Conflicts only with three old branches that already conflict with `develop` (the report misses
  `lock-body-sex-inline-measurements`) and with the review's notes branch, which is never merged.
- **Rules:** no API or mobile change, bullet in both release files, tests not weakened. 37 of 37 pass in four related files.

## Numbers repeated (390x844 @3, heavy account)
| | Report | Mine |
| --- | --- | --- |
| First visit, signed out | 1,854 to 1,375 KB | 1,853.5 to 1,375.1 KB |
| Offline set, added up from the built files | 1,703 to 1,307 KB | 1,703.1 to 1,307.0 KB |
| Friends on an exercise | 306 (11) to 16 KB (7) | 305.7 (11) to 14.6 KB (7) |
| Photos in notifications | 29 to 2.4 KB | 29.4 to 2.4 KB |

The offline set is my own count; the rest repeats the builder's script.

## Not tested
Real phones, Safari, a real push offline, installing, a live Train together session and the border popup on a friend's profile (both only read in the code), an update from
1.4.2 itself (I used `develop`).

## Best pictures (media/small-faces/)
1. `faces-sharp-3x-before-after.png`
2. `exercise-friends-before|after-390x844.png`
3. `social-notifications-before|after-390x844.png`
4. `auth-sign-in-before|after-390x844.png`
5. `share-card-offline-after-390x844.png`
6. New, once fixed: the photo preview at 412x915 before and after. This is the only pair where a person sees a difference.
