# 03: Parse bounded SYLT synchronized lyrics

**What to build:** Add a small bounded parser for raw ID3 SYLT frames so supported MP3 files can expose synchronized embedded lyrics. Validate text encoding, language, timestamp format, content type, and entry boundaries, then convert accepted cues to the existing timed-lyrics representation. Malformed frames must degrade to no embedded timed lyrics.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] cargo test: generated valid SYLT fixtures cover supported encodings and timestamp formats.
- [ ] cargo test: malformed, truncated, oversized, and unsupported frame cases are safely rejected.
- [ ] CDP check: a tagged MP3 displays and follows synchronized cues through the existing lyrics flow.
- [ ] cargo test: parser resource bounds prevent unbounded allocation from hostile frame lengths.

**Notes:** Research prefers this bounded parser over waiting for upstream support. No new dependency is needed; preserve current lyric size limits and TDD order.

Implementation: assign to a codex agent (standard tier); a claude reviewer verifies.
