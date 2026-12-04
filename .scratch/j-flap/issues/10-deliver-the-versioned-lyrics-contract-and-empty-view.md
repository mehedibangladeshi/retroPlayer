# 10: Deliver the versioned lyrics contract and empty view

Status: done (verified in code 2026-11-29)

**What to build:** Define and deliver a track-identified plain/timed/none lyrics contract to the album view. Tracks without lyrics show the approved title/artist header and empty message; use `.scratch/j-flap/mockups/v2/option-a-final.html` (#state=lyrics-none) for the empty view.

**Blocked by:** 03 Establish lyrics support and fixture strategy; 04 Replace tabs and open one empty J-Flap

**Status:** ready-for-agent

- [ ] cargo test/node:test, red first: edit docs/PROTOCOL.md first, then Rust protocol.rs and TS protocol.ts together; retain v1 for an additive event with unknown fields tolerated.
- [ ] cargo test: sidecar emits track-keyed none on load; node:test covers fanout, late-window replay, track replacement and stale-result rejection.
- [ ] CDP check: exact no-lyrics text/hint, LYRIC/CASSETTE BOX switching and independent flap state; no new seek permission granted to J-Flap.
- [ ] TDD is followed and the pre-commit hook remains green; record the CDP check in the ticket report.

**Notes:** Start only if ticket 03 confirms feasibility. Keep the lyrics contract additive and J-Flap has no new seek permission here.

Implementation: assign to a codex agent (standard tier); a claude reviewer verifies.
