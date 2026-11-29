# 01: Pausing and seeking by zero no longer moves the position

**What to build:** While a track is paused, `seekRelative` with a delta of 0 leaves the reported position exactly where it was. Today each call drops about 26 ms (992, 966, 940 ms in a live run), so a paused track drifts backward when the UI repeats the call. Found while testing `keepPlaying` (task 2.3 of the Mixtape polish run).

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] Red first: a Rust test in the engine that pauses mid-track, sends `seekRelative` 0 several times, and asserts the position is unchanged each time (fails today with a drop of about 26 ms per call).
- [ ] Root cause found and fixed in the engine's seek path (likely the position being rebuilt from the ring buffer or the decoder's packet boundary); a relative seek of 0 is a no-op, and other seeks still clamp to [0, duration].
- [ ] The existing seek clamping tests and the `keepPlaying` sidecar test still pass.
- [ ] `cargo test --manifest-path engine/Cargo.toml --workspace` and `cargo clippy --manifest-path engine/Cargo.toml --all-targets -- -D warnings` pass.
