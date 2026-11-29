# 09: Loudness normalization

**Status:** future

**What to build:** Add deferred ReplayGain/R128 loudness analysis and playback normalization in the Rust DSP path, with clear metadata precedence and safe gain limits.

**Blocked by:** None (future work)

**Acceptance**
- [ ] Supported tags and analysis values have a documented precedence and fallback.
- [ ] Gain is applied in the Rust DSP chain with clipping protection.
- [ ] Tests cover tagged, untagged, invalid, and extreme gain cases.
