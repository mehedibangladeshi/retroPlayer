# 06: Decide whether to add an optional lyrics source

**What to build:** Present an owner decision on whether an additional lyrics provider is acceptable after LRCLIB-only v1. Compare its licensing, storage rights, reliability, privacy, and implementation cost, then record the chosen outcome. Implement a provider only in a separately approved follow-up.

**Blocked by:** 05 Cache misses and handle unavailable folders

**Status:** ready-for-agent

- [ ] node:test: if a provider is approved in a follow-up, provider selection preserves LRCLIB matching and local-file precedence.
- [ ] node:test: an unapproved or unavailable provider causes no request and no playback error.
- [ ] CDP check: any future provider toggle is visibly separate from the LRCLIB opt-in.

**Notes:** Lyrics.ovh is the only researched optional candidate and has unresolved licensing and reliability risk. This ticket is a decision record, not authorization to add a source or dependency; no implementation starts before explicit approval.

Implementation: assign to a codex agent (standard tier); a claude reviewer verifies.
