# 04: Fetch and atomically save validated lyrics

**What to build:** Fetch LRCLIB results in Electron main with an eight-second timeout, one retry, bounded response size, HTTPS-only requests, and same-host redirect policy. Send an identifying User-Agent and keep requests sequential with a short delay. Save valid synced lyrics as `.lrc` or plain lyrics as `.txt` atomically beside the song, without replacing user files, then refresh the current track's lyrics.

**Blocked by:** 02 Add opt-in setting and privacy explanation; 03 Match LRCLIB results safely

**Status:** ready-for-agent

- [ ] node:test: injected transport covers timeout, retry, response cap, host redirect rejection, and User-Agent.
- [ ] node:test: writes use UTF-8 without BOM and atomic publication; existing `.lrc` or `.txt` is never overwritten.
- [ ] node:test: network and write failures leave playback usable and return no lyrics error to the audio engine.
- [ ] CDP check: a local stub response appears for the loaded track after a successful fetch.

**Notes:** Network and file operations belong in main. Reuse the existing sidecar support from task 2.2 and keep protocol/types synchronized if refresh needs a new event. Record any newly required dependency before adding it.

Implementation: assign to a codex agent (standard tier); a claude reviewer verifies.
