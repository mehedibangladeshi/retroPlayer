# 10: Port the reusable player core to mobile

**Status:** future

**What to build:** Integrate the reusable Rust player core into iOS and Android applications while keeping platform UI separate and audio samples out of JavaScript.

**Blocked by:** None (future work)

**Acceptance**
- [ ] Core builds and its state/format behavior is validated on iOS and Android targets.
- [ ] Each platform has a thin native integration that preserves the core's audio-thread constraints.
- [ ] Mobile UI communicates through a defined bridge and does not own authoritative playback state.
