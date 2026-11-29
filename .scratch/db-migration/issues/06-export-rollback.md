# 06: Add current-data export, explicit rollback, and recovery guide

**What to build:** Export current database state to validated legacy-shaped JSON and required assets through hardened atomic writes, preserving Mixtape identities, ordered duplicate entries, covers, and resume state. Then provide an explicit rollback path that switches authority only after export verification. Ensure edits made after migration survive rollback and retain database and backups for recovery. Document the operator recovery steps and the limits of downgrade behavior.

**Blocked by:** 05 Connect rack, settings, and session with atomic checkpoints and clear

**Status:** ready-for-agent

- [ ] node:test: exported records and assets preserve Mixtape identities, duplicate row order, covers and resume under legacy parsers, including post-cutover edits.
- [ ] node:test: disk-full or export failure leaves the active database authority unchanged.
- [ ] node:test: rollback does not dual-write independent stores and can be retried safely.
- [ ] CDP check: recovery workflow exposes a clear success or failure result without changing playback state.

**Notes:** Launching old code against stale pre-cutover JSON loses later edits; rollback must export first. Do not delete backups or orphan assets until retention is decided.

Implementation: assign to a codex agent (standard tier); a claude reviewer verifies.
