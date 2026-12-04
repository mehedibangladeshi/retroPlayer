# 03: The non-blocking regular-file open on Windows and macOS is covered and tested

**What to build:** The engine opens every audio path through one helper that opens without blocking and then requires a regular file on the opened handle. On Linux, Android and the Apple/BSD systems the open uses a hard-coded non-blocking flag. Where no flag is known (Windows, and a few Linux architectures) it falls back to a metadata check before the open, which a swapped-in special file can still beat. Make that fallback safe or at least proven on Windows and macOS.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] Decide per OS what a non-blocking open needs (Windows: open with the right flags and reject non-disk file types by handle; macOS: confirm the BSD flag value is right), and record it in the decision log.
- [ ] Red first: a test of the helper that runs on every OS in CI (regular file ok, directory and missing file rejected with distinct errors); the FIFO test stays unix-only.
- [ ] The CI workflow runs the engine tests on Windows and macOS (or the existing dock-e2e matrix is extended to run them), and they pass.
- [ ] The `shortcut:` comment on the fallback is removed or updated to state what remains.
