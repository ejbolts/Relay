# Review of B11, "The list of workouts always answers"

Branch `feature/workout-list-reads-once` at 212dd7f5, my own copy. Scripts and output: `/tmp/relay-review/review-reads-undo/`.

## Verdict: merge

No must-fix, no should-fix. I could not make it fail, lose a save or keep an old answer.

## Optional
1. **One comment is out of date:** the docstring of `read_cache.py` says that reads "each see the latest commit". Reads of one moment do not. They are safe because the key is taken before the moment starts.
2. **Same fault, not in the builder's list:** sending a finished workout again after a lost answer (`saved_session()` in `create_workout`). With a merge before each query, 2-4 of 14 places answered 500; develop does the same, and the next try works. `one_moment(db, saved_session)` at the first call would do. The answers to a new and an edited workout never failed.

## Tested and fine
- **Saves inside a moment:** 801 such reads by all 17 sample accounts, and 515 in related tests (416 pass): no write statement inside, no transaction already open before or left open after. In the 801, no query ran after the moment, so nothing is loaded late.
- **Saves just before it:** 120 reads by idle sign-ins and new app releases: all answered, all sign-ins saved.
- **Key and answer:** a new workout, merge, deletion, edit, setting or new name landed before every query of 12 reads (1,206 tries). The same phone then asked again with its label, and a second phone asked while the first still waited. All answered, none mixed, none out of date. The same for 216 reads squeezed in just before and after a commit landed.
- **The same again merged with #690 and #691:** no problem either. The new and changed test files of all four pass together (115).
- **Revision:** in the snapshot it is read inside the moment. The `X-Workout-Revision` header is unchanged and safe: the apps read their data after it.
- **Live server,** 3 writers and 7 readers, 240 s: 1,104 reads, none failed, none missed a confirmed save. Saves took a median of 2.4-3.1 s, on develop 2.8-3.5 s (very busy machine). The log file reached 5.5 MB, on develop 4.8 MB.
- **Hanging up** during 12 long reads: once the server had finished them, the log could be emptied again. Errors end the moment too.
- **Cost,** processor time in the timing lane, three runs each in turns: no difference beyond the noise (Home 42-46 ms, develop 38-47; with a long history 353-376, develop 345-393).
- **The changed test** (settings read twice) is honest: the first read is for the key, the second belongs to the answer.
- **A simpler way?** None with the same guarantee. Inside `conditional_read` it would also catch the award pages, which save.
- `ruff` is clean. No conflict with any other change's branch.

## Not tested
- The extreme log size (33 MB): I only read the builder's run.
- The full suite, a browser, the native app.
