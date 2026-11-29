# 02: Remove the unused chunked album-scan queue left after the dev merge

**What to build:** The recursive import now scans albums one at a time through the walker, so the older chunked scan queue added on `dev` is no longer called by the rack import. Delete it and its test so the codebase has one import path.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] Confirm by search that nothing outside its own test calls the queue (the rack import in the main process no longer imports it).
- [ ] Remove the function and its test; keep any other exports in the same file and their tests unchanged.
- [ ] `pnpm typecheck`, `pnpm lint`, `pnpm test` pass; the import behaviour (sorted, one scan per reply) is unchanged.
