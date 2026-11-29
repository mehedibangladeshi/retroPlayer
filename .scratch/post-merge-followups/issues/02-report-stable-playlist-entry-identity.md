# 02: Report stable playlist-entry identity

**What to build:** Give each Mixtape row occurrence a stable identity independent of its file path, and preserve it across edits, playback selection, persistence, and restore.

**Blocked by:** None (can start immediately)

**Acceptance**
- [ ] Duplicate paths have distinct stable entry identities.
- [ ] Reorder, remove, active playback, and restart restore target the intended occurrence.
- [ ] Tests cover duplicate occurrences and edits around the currently playing row.
