# 01: Establish LRCLIB fetch contract and local precedence

**What to build:** Define how the existing lyrics flow reports a missing local lyric and triggers an opt-in LRCLIB lookup for the loaded track. Preserve the existing sidecar `.lrc`/`.txt` read/write support for pasted lyrics from task 2.2. Resolve local `.lrc`, then `.txt`, then embedded tags before any network result.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] node:test: local `.lrc` wins over `.txt` and embedded lyrics.
- [ ] node:test: local `.txt` wins over embedded lyrics when no `.lrc` exists.
- [ ] node:test: a track with no local or embedded lyrics produces a fetchable missing state without changing playback state.
- [ ] CDP check: loading a track with local lyrics does not initiate a lookup.

**Notes:** Specify additive protocol and shared type changes before implementation if the engine must receive sidecar contents. Main owns network and file access; the sidecar remains offline. Preserve the current contract and document any protocol addition.

Implementation: assign to a codex agent (standard tier); a claude reviewer verifies.
