# 01: Verify window lock on Windows and macOS CI

**What to build:** Extend the existing dock end-to-end coverage to exercise window lock scenarios on Windows and macOS CI. Cover grouped dragging, resize-at-end, startup restore clearing the lock, and J-Flap folding, then fix regressions the runners reveal. Keep real-device-only behavior clearly identified.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] node:test: pure window-lock geometry cases cover group drag and resize behavior.
- [ ] CDP check: lock scenarios run in the Windows CI job and produce recorded results.
- [ ] CDP check: lock scenarios run in the macOS CI job and produce recorded results.
- [ ] CDP check: startup restore clears the lock and J-Flap folds as expected on supported runners.

**Notes:** Research identifies Windows/macOS e2e verification as the primary gap. CI runner results do not substitute for any real-hardware behavior that the platform cannot reproduce.

Implementation: assign to a codex agent (standard tier); a claude reviewer verifies.
