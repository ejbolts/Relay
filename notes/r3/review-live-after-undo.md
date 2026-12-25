# Review: feature/live-workout-after-undo 26b0a791 (base f6bcfb39)
## What it should do / how it could go wrong (written before the builder's notes)
- missing exercise found or made again; every set stays under it; one exercise per name; no request when nothing is missing.
- risks: create sent under another account after sign-out; saved copy taken for the server; alias names (server maps names); retry without `online` event; two tabs; second tab's logger writes old id back; text of offline state; finished queue id/idempotency.
## Findings
