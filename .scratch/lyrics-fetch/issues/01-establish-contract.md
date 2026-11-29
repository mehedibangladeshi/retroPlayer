# 01: Establish LRCLIB fetch contract and local precedence

**What to build:** Connect the existing local sidecar `.lrc`/`.txt` precedence and editor to a readable missing-lyrics state and opt-in network lookup. Resolve local `.lrc`, then `.txt`, then embedded tags before any network result; preserve the editor and sidecar behavior, and make fetch initiation, loading, failure, and result states explicit without changing playback.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] node:test: local `.lrc` wins over `.txt` and embedded lyrics.
- [ ] node:test: local `.txt` wins over embedded lyrics when no `.lrc` exists.
- [ ] node:test: no local or embedded lyrics produces a clear missing state; lookup is opt-in and does not change playback state.
- [ ] CDP check: existing local lyric reading/editing still works, local lyrics do not trigger lookup, and missing state exposes network/loading/error/result flow only when enabled.

**Notes:** Specify additive protocol and shared type changes before implementation if the engine must receive sidecar contents. Main owns network and file access; the sidecar remains offline. Preserve the current contract and document any protocol addition.

Implementation: assign to a codex agent (standard tier); a claude reviewer verifies.
