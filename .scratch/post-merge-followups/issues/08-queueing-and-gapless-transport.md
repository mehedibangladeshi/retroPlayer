# 08: Queueing and gapless transport

**Status:** future

**What to build:** Extend Mixtape playback into multi-album queueing and gapless track transitions while preserving entry identity and current edit semantics.

**Blocked by:** 02 Report stable playlist-entry identity

**Acceptance**
- [ ] Queue order and active occurrence survive edits and restore.
- [ ] Supported consecutive tracks transition without unintended silence or duplicate starts.
- [ ] End, skip, removal, and missing-file cases have deterministic tested behavior.
