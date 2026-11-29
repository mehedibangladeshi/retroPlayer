# 03: Match LRCLIB results safely

**What to build:** Implement LRCLIB exact lookup followed by a constrained search fallback using track tags and decoded duration. Prefer synced lyrics, then plain lyrics, while requiring title, artist, and duration agreement for search candidates. Reject missing identity, wrong-version timing, malformed responses, and text the bounded lyrics parser rejects.

**Blocked by:** 01 Establish LRCLIB fetch contract and local precedence

**Status:** ready-for-agent

- [ ] node:test: exact lookup uses artist, title, album, and decoded whole-second duration and selects synced lyrics first.
- [ ] node:test: normalized search matching requires title, artist, and duration tolerance and prefers matching album.
- [ ] node:test: absent identity, rejected parser input, and a final timestamp beyond duration tolerance are rejected.
- [ ] node:test: instrumental results produce no lyric file candidate.

**Notes:** Keep normalization and selection pure with fixture-driven HTTP injection. Do not query based on filename. Use LRCLIB only for v1; the optional provider ticket is explicitly later.

Implementation: assign to a codex agent (standard tier); a claude reviewer verifies.
