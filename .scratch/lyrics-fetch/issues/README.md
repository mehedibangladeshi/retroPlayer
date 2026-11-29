# Lyrics fetching tickets

These tickets add opt-in LRCLIB lookup to the existing lyrics path. They build on the sidecar `.lrc`/`.txt` read/write support for pasted lyrics from task 2.2; fetching never touches audio or blocks playback. Follow TDD, keep the pre-commit hook green, and report the test layers run.

| # | Ticket | Type | Depends on |
|---|--------|------|-----------|
| 01 | Establish LRCLIB fetch contract and local precedence | feat | – |
| 02 | Add opt-in setting and privacy explanation | feat | 01 |
| 03 | Match LRCLIB results safely | feat | 01 |
| 04 | Fetch and atomically save validated lyrics | feat | 02, 03 |
| 05 | Cache misses and handle unavailable folders | feat | 04 |
| 06 | Add an optional second lyrics source | decision | 05 |

Suggested order: 01, 02, 03; then 04, 05; 06 only after the owner approves a source and its terms.

Open decisions for the owner:
- Decide whether read-only song folders should keep a userData copy and how the UI identifies that fallback.
- Decide whether to approve any additional provider after LRCLIB v1, including its licensing and storage terms.
- Confirm the project URL used in the requested LRCLIB User-Agent and whether/when an app identifier is needed.
