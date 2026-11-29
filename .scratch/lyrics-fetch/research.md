# Fetching lyrics online into sidecar .lrc / .txt files (research, 2026-11-29)

Verification key: [V] read from a primary page this session; [S] search snippet / third-party only; [U] unverified (page blocked or not found), from general knowledge, do not rely on it.

## Source comparison

| Source | Endpoint | Auth | Synced | Licence / ToS risk | Rate limit | Verdict |
|---|---|---|---|---|---|---|
| LRCLIB | `GET https://lrclib.net/api/get?track_name&artist_name&album_name&duration`, `/api/get/{id}`, `/api/search?q=` or `track_name`/`artist_name`/`album_name` (max 20 results, no paging) [V https://lrclib.net/docs.md] | none | yes (`syncedLyrics` LRC string, `plainLyrics`, `instrumental`, `hasWordSync`) | Docs state no licence/terms for the lyric data; server code is MIT [V https://github.com/tranxuanthang/lrclib]. Community-contributed, copyright of lyrics is unaddressed: low-to-medium risk, lowest of the group | ~45/min/IP anonymous, ~90/min with an identifying User-Agent, higher with `Lrclib-App-Id`; honour `Retry-After` on 429 [V] | Primary |
| Lyrics.ovh | `GET https://api.lyrics.ovh/v1/{artist}/{title}` returning `{lyrics}` [U: apiary docs page returned only a topic list; GitHub repo URL 404] | none | no (plain only) | Scraped provenance, no stated licence; medium-high | undocumented; historically flaky/down for long periods [U] | Fallback for plain only, optional |
| "LiriQo" | Not found. Search returned nothing for that name [V search]. Closest is `lyriq` (PyPI), a client for LRCLIB, so likely a mix-up with it or with LRCLIB | n/a | n/a | n/a | n/a | Does not exist as far as verifiable; ignore |
| LrcApi (HisAtri) | Self-hosted Flask server: `/lyrics`, `/jsonapi`, `/cover`; public trial host `api.lrc.cx`; optional `Authorization` key [V https://github.com/HisAtri/LrcApi] | optional | LRC implied, not confirmed | GPL-3.0 server (do not bundle); data scraped from Kugou plus an aggregate API, so ToS risk is high; README says public lookups are slow and inaccurate | none documented | Do not use (third-party proxy of scraped data; needs a server) |
| NetEase (music.163.com `/api/song/lyric`) | Unofficial, needs song id from a search call first; clients forge headers [S https://best-of-web.builder.io/library/Binaryify/NeteaseCloudMusicApi , https://deepwiki.com/liubili/Netease_obs/5.3-external-apis] | none, but anti-bot headers | yes (LRC) | Unauthorised access, copyright and ToS exposure, may break any time; high | unpublished | Reject |
| QQ Music, Kugou, Megalobiz | Scraping or unofficial endpoints [U, not fetched] | varies | yes | High (scraping, copyrighted lyrics, HTML changes) | unknown | Reject |
| Musixmatch | `track.lyrics.get` / `matcher.lyrics.get`, API key required [U: developer.musixmatch.com blocked for fetch]. Known from memory: free tier returns truncated lyrics, commercial licence needed for display/storage | key | synced via paid "subtitle" endpoints | Storing as files violates the usual terms; a key cannot be shipped safely in a desktop app | quota per key | Reject (licence forbids the use case) |
| Genius | Official API returns song metadata and a page URL only, not lyrics; lyricsgenius scrapes HTML [U: docs.genius.com blocked for fetch; from memory] | token | no | Scraping breaches ToS | per token | Reject |

## Recommended source order

1. Local files first, no network: `<basename>.lrc` > `<basename>.txt` > embedded tags (existing contract in `app/src/shared/lyrics.ts` and the engine; the fetch must write files, never touch audio).
2. LRCLIB `/api/get` (exact signature, duration within +-2 s), synced preferred.
3. LRCLIB `/api/search` as a looser retry (see matching rules).
4. Optional plain-text fallback (Lyrics.ovh) only if the owner accepts the licence risk; default off. Recommendation: ship LRCLIB alone in v1, add the abstraction (`LyricsProvider`) only when a second source is actually approved.

Within LRCLIB results: take `syncedLyrics` if present (write `.lrc`), else `plainLyrics` (write `.txt`), `instrumental: true` means write nothing and negative-cache as "instrumental".

## Matching rules

- Query inputs: artist (first/album artist tag), title, album, duration in whole seconds from the engine's decoded duration (not tag). Send `/api/get` with all four.
- `/api/get` already enforces duration +-2 s. For `/api/search` fallback accept a candidate only if: normalized title equal (casefold, NFKC, strip bracketed "(feat ...)", "(remastered ...)", "- 2011 Remaster", punctuation, collapse spaces), normalized artist equal or contained, and `|duration - candidate.duration| <= 3 s`. Prefer candidates with matching album, then synced over plain. Never accept on title alone.
- If tags are missing artist or title, do not query (do not guess from the file name unless the user opts in).
- Reject synced text whose last timestamp exceeds duration + 5 s (wrong version).
- Run it through the existing bounded LRC parser before writing; do not write what the parser would reject.

## Caching and negative cache

- Positive cache is the sidecar file itself. Never overwrite an existing `.lrc`/`.txt` (user-edited files win).
- Negative cache in a small JSON under userData (keyed by hash of normalized artist+title+album+duration): 404 -> retry after 7 days, then 30 days; network error/5xx/429 -> not cached as a miss, exponential backoff 1 min up to 1 h, honour `Retry-After`. Clear via a "Search again" action.
- Write atomically (temp file in the same dir, rename). If the album folder is read-only, keep a copy in userData and tell the user; do not fail playback.
- Encoding: UTF-8 without BOM; LRC lines as returned.

## User-Agent and etiquette

- Header `User-Agent: CassettePlayerRetro/<version> (<project URL>)` as LRCLIB asks [V]; register for `Lrclib-App-Id` only if volume needs it.
- Sequential requests, 200-500 ms between them, one in flight, a bulk "fetch for whole album" job capped and cancellable. Fetch lazily for the loaded track (and optionally prefetch next), not whole library scans.
- Timeout 8 s, one retry, max body 256 KB, https only, no redirects to other hosts.

## Privacy

- Off by default; explicit opt-in toggle with a plain statement of what is sent. Offline-first stays intact when off.
- Send only artist, title, album, duration. No file paths, file names, tags such as comments, ISRC, MusicBrainz ids, or user id. IP address is inevitably visible to lrclib.net; say so.
- No telemetry, no cookies. Do not use the publish endpoint (would upload user data).

## Failure modes

Offline/DNS failure, 404 (no lyrics yet; LRCLIB may fetch in background and return later [V]), 429, malformed JSON, wrong version (duration drift), instrumental, huge text, non-UTF-8, read-only/permission-denied folder, file appears mid-play (watch or re-check on load), service shutdown (design the provider as swappable, data is also available as a self-hostable MIT server). All must degrade to "no lyrics" silently, never an audio error.

## Fit in the architecture

- Fetch in the Electron main process (renderer has no network or file access per AGENTS.md; sidecar stays offline and pure). Main gets track identity from the engine `state`/trackInfo, calls LRCLIB, validates with the shared parser, writes the sidecar file, then asks the engine to reload lyrics for the same track identity.
- Pure, node:test-able module: normalizer/matcher, response selection, negative-cache logic, LRC sanity check (extend `app/src/shared/lyrics.ts` / `syncedLyrics.ts`); HTTP behind an injected `fetch` so tests use fixtures. CDP check for the opt-in toggle and an end-to-end write against a local stub server.
- The engine currently reads embedded tags only (SYLT unsupported by symphonia 0.6.1, per `.scratch/j-flap/lyrics-spike.md`). Sidecar `.lrc`/`.txt` discovery is a new engine (or main) feature: simplest is main reads the sidecar and feeds the existing lyrics event; precedence `.lrc` > `.txt` > embedded. Needs a protocol/docs change (docs/PROTOCOL.md, Rust and TS types together) if done in the engine, plus a DECISIONS.md entry; a new network use and any dependency need owner approval (AGENTS.md rules 4 and "ask me").
- Open question for the owner: the albums are read-only today (ROADMAP); writing beside the song changes that, so the userData-copy fallback above may be the safer default.

## Not verified

Lyrics.ovh docs and repo, Musixmatch, Genius (fetch blocked), NetEase/QQ/Kugou/Megalobiz (search snippets only), LiriQo (does not appear to exist), LRCLIB `/api/get-cached` (not in the docs fetched), LRCLIB lyric data licence (none stated).
