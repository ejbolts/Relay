# #722, finding 722-1: a late answer replaces newer saved workouts

- **Cause:** `listCachedWorkouts` (frontend/src/api.ts) saved whatever answered last. The check "is this read still wanted" ends only the asking for older pieces; an answer that was already on its way was still saved. On develop too.
- **Nearby, same fault:** loading the whole history (`WorkoutBrowser`, no "wanted" check at all), and an older copy that is still being encrypted when the newer one is stored.
- **Change:** reads are numbered as they begin. A copy is stored only if no later read has stored one, checked again right before the write. The caller still gets its answer.
- **Not chosen:** only repeating the `wanted()` check: it misses both nearby cases, and drops the copy when the newer read then fails.
- **Tests:** three orders fail without the change, a fourth guards that an older read without a newer answer is still saved.
- **Left:** `readSaved` (records, check-ins, feed ...) also keeps the last answer to arrive. Only matters offline, and is healed by the next read. E2 stores the time of asking with each copy, which makes it easy to refuse an older one there.
- **Text of #722:** nothing becomes untrue.
