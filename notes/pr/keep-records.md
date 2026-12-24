**Merge #720, #683 and the `feature/quick-weigh-in` pull request first.** This branch contains the commits of all three. No migration. Planned as {{plan:D16|D16 in the review's change list}}.

## What changed and why

After an update, the server works out every member's records again before it answers anyone. It did that after any change to the server code, even a corrected text. With 17 sample accounts that takes about 4 seconds, and it grows with everyone's history.

Now it does that only when the code that works out the records changed, or when a migration names one of the tables that code uses. The server finds that code itself, by starting at the function that rebuilds the records and following every name it uses. Nobody has to keep a list, so nobody can forget to add to it. Comments and layout do not count.

Nothing on screen changes, so there are no pictures and no line in the release notes.

## Measurements

Processor time to check or rebuild the records at the start of the server, with the 17 sample accounts. Three rounds, old and new taking turns on the same busy test machine.

| Start | Before | After |
| --- | --- | --- |
| New release, record rules unchanged | 4.1 to 4.3 s | 0.4 to 0.6 s |
| New release, record rules changed | 6.8 s | 6.3 s |
| Restart of the same release (one round before, three after) | 0.3 s | 0.4 to 0.5 s |

Reading the code adds 0.1 to 0.2 s to every start, also to a plain restart. It is not in the table.

**How often it helps:** of the nine updates from 1.0.0 to 1.4.2, three would have skipped the rebuild (1.2.0, 1.3.1 and 1.4.2). The other six changed the record code or its tables and would still rebuild. The first start with this change also rebuilds once.

## How it was checked

- **Changed rules:** twelve changes in nine files, from a limit on repetitions to a list of swimming distances, each lead to a rebuild.
- **Other changes:** a text, a comment, a setting, a new name for an unrelated table and similar changes do not.
- **Nothing forgotten:** a test runs the real rebuild on three random accounts and notes every function of the server that is called. All of them are in the code that was found, except two parts that only watch saves to clear caches and tell friends.
- **Migrations:** one that names a table in use leads to a rebuild, one for another table does not.
- Breaking the new check on purpose in eight ways makes a test fail each time. The tests for records, weigh-ins, cardio zones and starting the server pass too.

**To try it:** start the server, change a text in `backend/app/tracker.py` and start it again: the log does not say "Rebuilt derived data for every account". Change `reps > 30` in `backend/app/relative_strength.py`, and it does.

## Risks

- **A wrong record stays longer.** Until now every update also repaired records that had gone wrong for another reason. Now that happens only when the rules change. This matters most together with `feature/quick-weigh-in`, which works out fewer exercises after a weigh-in. To repair by hand, delete the server setting `derived_data_fingerprint` and restart.
- Code called in a way that names do not show would be missed. The test that follows the real work is there to catch that, as far as its random accounts reach.
- As before, a new version of a library does not count as a changed rule in itself.

**Not changed:** a member who wears a border still waits 200 to 300 ms more when saving a weigh-in, because Relay checks in the same step whether the border and badges are still earned. They can depend on body weight, on records and on the days of weigh-ins, and checking later would let friends see an award that is no longer earned. There was no simple safe way to shorten it.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ nothing to do. The native app uses the same server.

Platforms: both (server only)

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01E9xbzckBUghFQX9mwxBQ5W
