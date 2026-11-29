# 05: Connect rack, settings, and session with atomic checkpoints and clear

**What to build:** Connect existing persistence behavior to the database repository, committing per-album and global session state consistently. Preserve five-second checkpointing, restore sequencing, option echo gating, ended/loop behavior, ordering, and suppression of saves after clearing the active rack. Bound and coalesce writes, flush on quit, and surface retryable save failures.

**Blocked by:** 04 Import legacy data with verified backup and crash-safe cutover

**Status:** ready-for-agent

- [ ] node:test: restore waits for load/seek completion and ignores initial engine defaults and partial option echoes.
- [ ] node:test: rack clear and applicable session clear commit together; cleared active album is not re-saved before reimport.
- [ ] node:test: checkpoint queue coalesces updates and quit flushes acknowledged state.
- [ ] CDP check: edit, reorder, crop, paused restore, clear while playing, write failure, and worker outage scenarios behave correctly.
- [ ] CDP check: frozen renderer and database worker failure do not block engine control or audio.

**Notes:** Database work stays isolated from engine audio and renderer authority. Report the runtime and platform for every CDP run; preserve current playback semantics.

Implementation: assign to a codex agent (standard tier); a claude reviewer verifies.
