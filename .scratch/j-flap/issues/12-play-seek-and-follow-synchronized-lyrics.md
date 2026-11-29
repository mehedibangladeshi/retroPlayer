# 12: Play, seek and follow synchronized lyrics

Status: done (verified in code 2026-11-29)

**What to build:** Use embedded LRC—and SYLT where confirmed by the spike—to highlight timed lines, follow the current line, seek by clicking a line and recover follow after manual scrolling. Follow `.scratch/j-flap/mockups/v2/option-a-final.html` (#state=lyrics-synced) for highlight, fade and follow behavior.

**Blocked by:** 11 Read and display plain tagged lyrics

**Status:** ready-for-agent

- [ ] cargo test, red first: timestamp fractions, multiple timestamps, offsets, duplicate/out-of-order times and malformed lines follow spike rules; tiny timed fixture crosses the protocol.
- [ ] node:test, red first: engine position selects current/past lines, including before-first, pause, backwards seek and track reset; user scroll suspends follow, programmatic scroll does not.
- [ ] CDP check: current line centres, past lines dim, Follow resumes, keyboard scrolling suspends follow; line click uses authorized seek and waits for engine position.
- [ ] TDD is followed and the pre-commit hook remains green; record the CDP check in the ticket report.

**Notes:** Implement SYLT only if ticket 03 confirms support; request approval if the spike requires unsupported-format work. Preserve the protocol's authorized seek boundary.

Implementation: assign to a codex agent (standard tier); a claude reviewer verifies.
