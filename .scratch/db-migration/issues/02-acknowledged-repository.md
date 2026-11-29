# 02: Extract acknowledged persistence repository and harden JSON fallback

**What to build:** Route all durable rack writes, including Mixtape creation, edits, row changes and deletion, through one serial mutation boundary with explicit save success or failure. Preserve editor merge scopes and revision checks while removing duplicate direct writes. Keep JSON usable as the fallback if the packaged database gate fails.

**Blocked by:** 01 Decide storage owner and gate packaged node:sqlite worker

**Status:** ready-for-agent

- [ ] node:test: injected disk failures never publish a successful save or update authoritative in-memory state.
- [ ] node:test: async editor commits preserve unrelated customization and reject stale revisions.
- [ ] node:test: rack and Mixtape mutations, including ordered duplicate rows, use the same acknowledged serial boundary.
- [ ] node:test: checkpoint updates use current state through the serial mutation boundary.
- [ ] CDP check: visible save failures can be retried without interrupting playback.

**Notes:** Keep existing JSON atomic-write behavior and do not claim cross-file crash atomicity without a journal or manifest. TDD starts with failing repository-boundary tests.

Implementation: assign to a codex agent (standard tier); a claude reviewer verifies.
