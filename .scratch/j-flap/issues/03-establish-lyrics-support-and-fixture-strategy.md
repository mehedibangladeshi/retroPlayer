# 03: Establish lyrics support and fixture strategy

Status: done (verified in code 2026-11-29)

**What to build:** Investigate installed Symphonia 0.6.x sources and document which Lyrics tags, USLT, ©lyr, Vorbis LYRICS, SYLT and embedded LRC forms are supported. Define precedence, timing and offset rules, malformed-input limits and legal tiny fixture provenance before downstream lyrics implementation.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Read-only investigation identifies exact APIs, metadata timing, encoding/language handling and supported versus unavailable mappings.
- [ ] Findings define plain/timed precedence, timestamp/offset rules, malformed-input limits and tiny legal fixture provenance.
- [ ] Findings recommend a bounded implementation and explicitly flag dependency or unsupported SYLT requirements before downstream work.

**Notes:** If the spike requires unsupported requirements or dependency work, return those for approval before implementation proceeds.

Implementation: assign to a codex agent (standard tier); a claude reviewer verifies.
