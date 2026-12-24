Can be merged on its own, in any order. Planned as B5 in the review's change list (`docs/reviews/2026-12-24-app-review/CHANGES.md` in #678). Server only; nothing on screen changes.

## What changed and why

While somebody imported a file, Relay stood still for everybody: about 10 seconds for a year of training on a small server, 50 for a whole history. The import ran in the one loop that answers all requests.

- **Imports run beside other requests**, one at a time. Everybody else can keep looking and training.
- **A save that cannot be stored meanwhile is refused after 8 seconds** with "busy, try again". The apps already treat that answer as "server not reached", so finished workouts, live workouts, check-ins and reactions stay on the phone and are sent again. Before, such a save hung until the import was over.
- **A refused sign-up leaves nothing behind**, also when sample data is on: the account, its exercises and its sample data are one save, and nothing that can fail comes after it. So the same sign-up can always be sent again.
- **A refused video clip** no longer leaves its file.
- **Restoring an account archive is safe from imports.** An import that started in the middle of a restore could leave the account without its records. The two now take turns.

## Measurements

Simulated small server (a quarter of a processor core, 1 GB), sample account "heavy" importing its history while another member opens Home. One run each on a busy machine, so read them as sizes:

| | A year, before | A year, after | Whole history, before | Whole history, after |
| --- | --- | --- | --- | --- |
| Slowest Home | 8.7 s | 1.0 s | 52.3 s | 1.7 s |
| Median Home | 8.7 s | 0.5 s | 52.3 s | 0.5 s |
| The import itself | 9.2 s | 12.8 s | 53.3 s | 57.2 s |
| A finished workout is stored after | 9.0 s | 13.5 s | 52.6 s | 60.8 s |

Looking at things gets much faster. Saving does not: a save still has to wait for the import, and the import itself takes a little longer.

## How it was checked

- An independent reviewer refused 727 saves at their first write in 16 test files and sent them again. Only video clips left something behind, which is fixed.
- A workout finished during a real import, in web 1.4.2 and in this version, with a reload half way: refused four times, then stored exactly once.
- A second independent reviewer refused a sign-up at every statement, up to and including the last save, with sample data on and off. Every table was unchanged, and the same sign-up then worked. Six sign-ups with the same name at once gave one account and five clear refusals.
- The same workout sent twice at once, a double-tapped import, stopping the server in the middle, two undos at once: always consistent.
- The reviewer's script that lost 99 records in a restore now keeps all 99.
- 28 new tests hold an import half way with signals instead of timing. Nine deliberate faults were all caught.

**To try it:** import a large file in one account. Meanwhile open Home and react to a workout in another.

## Risks

- A sign-up now holds the database for about 35 ms at once (60 ms with sample data on) instead of 10 ms.
- Signing in, signing up and signing out are saves too. During a long import they can answer "busy" after 8 seconds.
- Undoing the import of a whole history holds saves longer than the import did, as before. A follow-up (B12) makes that quick.
- In versions before 1.5.0 a comment must be sent again by hand, and so must a cardio session in every version. The text stays in the form.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ finish a workout while another account imports a file, and check that it appears once.

Platforms: both (server only)


---
🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01E9xbzckBUghFQX9mwxBQ5W
