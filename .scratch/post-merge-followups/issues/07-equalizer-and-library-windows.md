# 07: Equalizer and library windows

**Status:** future

**What to build:** Implement deferred equalizer DSP and library features with the planned snappable windows, keeping audio processing in the Rust core and UI state engine-driven.

**Blocked by:** None (future work)

**Acceptance**
- [ ] Equalizer processing is inserted into the explicit DSP chain and covered by core tests.
- [ ] Library browsing and window interactions follow the documented multi-window rules.
- [ ] Playback remains stable when these windows are opened, moved, or closed.
