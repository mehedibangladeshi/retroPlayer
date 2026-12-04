# 11: Read and display plain tagged lyrics

Status: done (verified in code 2026-11-29)

**What to build:** Extract supported unsynced lyrics tags in Rust for single-file and album playback, then show scrollable lyrics with the approved fade edges in LYRIC. Follow `.scratch/j-flap/mockups/v2/option-a-final.html` (#state=lyrics-plain).

**Blocked by:** 10 Deliver the versioned lyrics contract and empty view

**Status:** ready-for-agent

- [ ] cargo test, red first: tiny USLT, ©lyr and Vorbis LYRICS fixtures prove extraction; missing, malformed, multilingual and oversized tags follow documented rules.
- [ ] cargo test: extraction stays in the pure core and outside the audio callback; metadata failures preserve playback and clear previous lyrics.
- [ ] node:test/CDP check: real fixture reaches sidecar→main→preload→view, preserves line breaks, renders text safely and updates title/artist on track change.
- [ ] TDD is followed and the pre-commit hook remains green; record the CDP check in the ticket report.

**Notes:** Follow ticket 03's support and fixture findings; metadata failures must not interrupt playback.

Implementation: assign to a codex agent (standard tier); a claude reviewer verifies.
