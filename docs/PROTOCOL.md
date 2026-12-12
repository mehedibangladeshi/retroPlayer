# Engine <-> UI protocol

This file is the source of truth for every message exchanged between the Electron app and the engine sidecar. To change the protocol, edit this file first (see "Changing the protocol" at the end).

## Transport

- Newline-delimited JSON (NDJSON) over the sidecar's stdin and stdout.
- Commands go from the UI to the engine on stdin. Events go from the engine to the UI on stdout.
- One JSON object per line. Encoding is UTF-8. Each line ends with `\n`.
- stderr is for logs only. Nothing other than events is written to stdout.

## Envelope

Every message has these fields:

- `"v": 1`: the protocol version. Messages with any other `v` are treated as `bad_message`.
- `"type"`: the message tag, for example `"play"` or `"state"`.

All keys are camelCase. Fields listed below are required unless marked as nullable.

## Commands (UI to engine)

### load

Loads the file at `path`, replacing any current track. The player ends in `Stopped`. The UI then sends `play`.

Fields: `path` (string, absolute path to the audio file).

```json
{"v":1,"type":"load","path":"/home/user/Music/song.flac"}
```

### play

Starts playback, or resumes it from `Paused`. Valid from `Stopped`, `Paused`, and (as an error) `Empty`.

```json
{"v":1,"type":"play"}
```

### pause

Holds the current position. Valid while `Playing`.

```json
{"v":1,"type":"pause"}
```

### stop

Halts playback and resets the position to 0. The player moves to `Stopped`.

```json
{"v":1,"type":"stop"}
```

### unload

Stops playback, releases the loaded track and any album or playlist queue, and returns the player to `Empty`. The engine emits `state` with `status` `"empty"`, `positionMs` 0, `durationMs` null and `trackInfo` null, then `playlist` with `album` null (only if a queue was active), `lyrics` with kind `none` and `path` `""` for a fresh `loadId`, and `artwork` with a null cover (only if one was showing). The order of these events is not guaranteed: clients must treat each independently. Volume, boost, Loop Song and Shuffle are user preferences and are kept. `unload` while `Empty` is a no-op that still emits `state`. It never produces an error. Additive in protocol v1.

```json
{"v":1,"type":"unload"}
```

### seek

Absolute seek. The target is clamped to `[0, durationMs]`.

Fields: `positionMs` (integer, milliseconds).

```json
{"v":1,"type":"seek","positionMs":30000}
```

### seekRelative

Seeks by `deltaMs` from the current position. The result is clamped to `[0, durationMs]`. The UI uses this for the forward and backward buttons (10 seconds per click, repeated while held).

Fields: `deltaMs` (integer, milliseconds, may be negative).

```json
{"v":1,"type":"seekRelative","deltaMs":-10000}
```

### loadSound

Decodes a short UI sound (a key click) into memory under `name`, replacing any sound already loaded under that name. Only the Electron main process sends it, once per sound after the engine starts; the renderer can't. It doesn't touch the audio device or the transport, and emits no event. At most the first 10 seconds of the file are kept.

Fields: `name` (string), `path` (string, absolute path to the audio file).

```json
{"v":1,"type":"loadSound","name":"stop","path":"/opt/app/resources/sounds/stop_button.mp3"}
```

### playSound

Mixes the sound loaded under `name` on top of the music, in any state (also `Empty`, `Stopped` and `Paused`). It never changes the transport and emits no event. Up to 4 sounds can overlap; a fifth is skipped. An unknown `name` is ignored and logged.

Fields: `name` (string), `loop` (boolean, optional; absent or false plays the sound once, true repeats it until `stopSound`). A second looping `playSound` of a sound that is already looping is ignored.

```json
{"v":1,"type":"playSound","name":"stop"}
```

```json
{"v":1,"type":"playSound","name":"motor","loop":true}
```

### stopSound

Ends every voice of the sound `name` (a loop or a one-shot still playing). Stopping a sound that is silent is a no-op. It emits no event; an unknown `name` is ignored and logged.

Fields: `name` (string).

```json
{"v":1,"type":"stopSound","name":"motor"}
```

### loadAlbum

Loads a folder as an album. The engine scans the folder (sub-folders are not read) for files with the extensions `flac`, `wav`, `mp3`, `m4a`, `aac`, `ogg` and `oga` (any case). It orders the tracks by disc number, then track number, then file name, and reads their tags and cover art.

On success it emits `playlist` with the album, then loads track `index` and starts playing, so the usual `state` events follow. The UI does not send `play`. With `play` `false` the track is loaded and left in `Stopped`; the Electron main process uses this to restore the last session, then sends `seek` to the saved position.

On failure it emits `error`: `file_not_found` if the folder is missing or cannot be read, `unsupported_format` if it has no playable tracks. Any current album stays unchanged.

Fields: `path` (string, absolute path to the folder), `index` (optional integer, zero-based track to load first, default 0; out of range loads track 0), `play` (optional boolean, default `true`).

```json
{"v":1,"type":"loadAlbum","path":"/music/The Hunna - The Hunna (2022)","index":2,"play":false}
```

### loadPaths

Loads an ordered list of audio files as a playlist (a Mixtape) and then behaves exactly like `loadAlbum`: it emits `playlist`, loads track `index`, and plays unless `play` is `false`. `next`, `previous`, `playIndex`, shuffle, Loop Song and auto-advance work as for an album.

Each entry must be an existing regular file with one of the `loadAlbum` extensions that opens as audio. Other entries (missing, unreadable, a folder, another extension) are skipped: they are left out of the playlist's `tracks` and listed in its `skipped` field, in input order. Duplicate paths are kept as separate tracks. The playlist `album` has `dir` `""` and `title`, `artist`, `year` and `cover` `null`; each track's art is found as for a single file.

On failure it emits `error` and changes nothing (no `playlist`, no state change): `unsupported_format` if no entry is playable or `paths` is empty, `invalid_state` if `paths` has more than 10000 entries.

Fields: `paths` (array of strings, absolute paths to audio files, 1 to 10000 entries), `index` (optional integer, zero-based position in `paths` to load first, default 0; if that entry is skipped the next playable entry after it loads; out of range, or no playable entry after it, loads the first track), `play` (optional boolean, default `true`).

```json
{"v":1,"type":"loadPaths","paths":["/music/a/01 Fugazi.flac","/music/b/03 Bad.mp3"],"index":1,"play":false}
```

`keepPlaying` (optional boolean, default `false`) preserves the loaded decoder when the input entry at `index` (default 0) has exactly the same path as the currently loaded track. In that case only the playlist and its index are replaced, and `playlist` is published; status, position, lyrics and artwork stay untouched, regardless of `play`. There is no decoder restart or `state` event. If the selected input path differs, is skipped, or nothing is loaded, normal loading applies. This also preserves paused or stopped tracks. Duplicate rows remain separate; the selected occurrence becomes the playlist cursor. This is additive in protocol v1.

### scanPaths

Reads an ordered list with the same probing and skipping rules as `loadPaths`, without touching playback or the current playlist. Replies with exactly one `pathsInfo`, including for an empty list or when all entries are skipped. More than 10000 entries produces `error` with `invalid_state` instead, without scanning or changing state.

Fields: `paths` (array of strings, absolute paths, 0 to 10000 entries).

```json
{"v":1,"type":"scanPaths","paths":["/music/a.flac","/music/missing.wav"]}
```

### scanAlbum

Reads an album folder exactly as `loadAlbum` does, but only reports what it found. It never touches playback, the current playlist or the current album. It always answers with exactly one `albumInfo` event and never emits `error`; a folder that is missing, unreadable or has no playable tracks gives `album` `null`.

Fields: `path` (string, absolute path to the folder).

```json
{"v":1,"type":"scanAlbum","path":"/music/The Hunna - The Hunna (2022)"}
```

### playIndex

Loads and plays track `index` of the current album. `index` is zero-based. If there is no album, or `index` is out of range, the engine emits `error` with code `invalid_state`.

Fields: `index` (integer, zero-based position in the album's `tracks`).

```json
{"v":1,"type":"playIndex","index":2}
```

### setSoundVolume

Sets the linear gain for key sounds, including sounds already playing or looping. The engine clamps `volume` to `[0, 1]`. The default is `1` (full level), and `0` mutes key sounds. The setting is kept across track changes and `unload`. This command does not open the audio device or emit an event on success. Additive in protocol v1.

Fields: `volume` (finite number, 0 to 1).

```json
{"v":1,"type":"setSoundVolume","volume":0.5}
```

### setVolume

Sets the music volume. The engine clamps `volume` to `[0, 1]`. It maps the knob position to gain: `0` mutes music; any other value gives `10^(2*(volume-1))`, so the low end is -40 dB and `1` is 0 dB. The engine applies this gain before mixing in key sounds at their own level. Default `1`.

Fields: `volume` (number, knob position 0 to 1).

```json
{"v":1,"type":"setVolume","volume":0.6}
```

### setBoost

Extra gain for quiet tracks, in dB: `0` (off), up to `12`. The engine clamps `boostDb` to `[0, 12]` (NaN becomes `0`). Boosted music passes a look-ahead peak limiter (ceiling -1 dBFS). Key sounds are not boosted. At `0` the music is bit-identical (delayed 1.5 ms). Default `0`. Answered with an `options` event.

Fields: `boostDb` (number, dB, 0 to 12).

```json
{"v":1,"type":"setBoost","boostDb":6.0}
```

### setLoop

Loop Song. When on, a track that ends replays from the start instead of advancing to the next track. Manual `next` and `previous` are unaffected. Default off.

Fields: `on` (boolean).

```json
{"v":1,"type":"setLoop","on":true}
```

### setShuffle

Shuffle. When on, the play order becomes the current track first, then the remaining album tracks in random order. When off, the play order is the album order. `loadAlbum` with shuffle on reshuffles starting from the chosen index. Default off.

Fields: `on` (boolean).

```json
{"v":1,"type":"setShuffle","on":false}
```

### next

Goes to the next track in play order and plays it, like `playIndex`. Does nothing at the end of the play order, or when no album is loaded.

```json
{"v":1,"type":"next"}
```

### previous

Goes to the previous track in play order and plays it. On the first track of the play order, it restarts that track (seeks to 0). The UI decides "restart if more than 3 s in" before it sends `previous`; the engine does not check the position.

```json
{"v":1,"type":"previous"}
```

## Events (engine to UI)

### state

Full snapshot of the player. Sent on startup and after every state transition.

Fields:
- `status`: one of `"empty"`, `"stopped"`, `"playing"`, `"paused"`.
- `positionMs`: integer, milliseconds. Always 0 while `Empty`.
- `durationMs`: integer, milliseconds, or `null` when unknown or no track is loaded.
- `trackInfo`: object or `null` (`null` while `Empty`).

`trackInfo` fields: `title` (string, display title), `path` (string), `codec` (string, short codec name such as `FLAC`), `sampleRate` (integer, Hz), `channels` (integer).

```json
{"v":1,"type":"state","status":"playing","positionMs":12340,"durationMs":185000,"trackInfo":{"title":"song","path":"/home/user/Music/song.flac","codec":"FLAC","sampleRate":44100,"channels":2}}
```

### position

Playback position. Sent about 20 times per second (roughly every 50 ms) while `Playing`. Not sent in other states.

Fields: `positionMs` (integer, milliseconds). `underruns` (integer): how many output callbacks since the engine process started had to fill missing audio with silence while `Playing`, plus device xruns reported by the audio backend. Cumulative, starts at 0, never reset by load or seek. It is in every `position` event; a rising value means audible dropouts. The ring draining at the natural end of a track is not counted. Additive field, so the protocol version stays 1.

```json
{"v":1,"type":"position","positionMs":12360,"underruns":0}
```

### ended

Sent when the track reaches its end. It is followed by a `state` event with `status` `"stopped"` and `positionMs` 0.

```json
{"v":1,"type":"ended"}
```

When a track ends and an album is active, the engine emits `ended`, then loads and plays the next track (its `state` and `position` events follow). After the last track of an album, or a single file (with Loop Song off), the engine plays the `stop` sound and stays `stopped`, as above.

### error

Reports a failure. Errors are events, never crashes. The engine keeps running after sending one.

Fields: `code` (one of the error codes below), `message` (string, human-readable, may be shown in the UI).

```json
{"v":1,"type":"error","code":"file_not_found","message":"File not found: /home/user/Music/missing.mp3"}
```

### albumInfo

The answer to `scanAlbum`. It changes no player state.

Fields: `path` (string, the command's `path`, echoed verbatim) and `album` (an album object as in `playlist`, or `null` if the scan failed).

```json
{"v":1,"type":"albumInfo","path":"/music/Album","album":null}
```

### pathsInfo

The read-only answer to `scanPaths`. `paths` echoes the command's input verbatim, including duplicates and skipped entries. `tracks` contains the playable entries in input order, including duplicates, with the same `path`, `title`, `artist`, `trackNo` and `durationMs` fields as `playlist` tracks. The path lets callers merge metadata by input path. `skipped` is an optional array of rejected input paths, in input order, omitted when empty. No playlist, lyrics, artwork or state event is emitted by a scan. This is additive in protocol v1.

```json
{"v":1,"type":"pathsInfo","paths":["/music/a.flac","/music/missing.wav"],"tracks":[{"path":"/music/a.flac","title":"a","artist":null,"trackNo":null,"durationMs":1000}],"skipped":["/music/missing.wav"]}
```

### playlist

Carries the current album. It is sent after a successful `loadAlbum` or `loadPaths`. It is also sent with `album` `null` when a single-file `load` replaces an active album. The Electron main process forwards it to every window and re-sends the latest one to a window that (re)loads.

Fields: `album` (object or `null`):
- `dir` (string, absolute folder path), `title` (string or `null`), `artist` (string or `null`), `year` (string or `null`).
- `cover` (string or `null`): a `data:` URL of the cover art (`data:<mime>;base64,...`), or `null` when no art was found or it is larger than 8 MiB.
- `tracks` (array, in play order). Each track has `path` (string, absolute), `title` (string), `artist` (string or `null`), `trackNo` (integer or `null`) and `durationMs` (integer or `null`).

`skipped` (optional array of strings): the `loadPaths` entries that could not be played, in input order. It is present only when non-empty, so the UI can show a message such as "2 files could not be played". Additive field, so the protocol version stays 1.

There is no "current track" field. The current track is the one whose `path` equals `state.trackInfo.path`.

```json
{"v":1,"type":"playlist","album":{"dir":"/music/Album","title":"The Hunna","artist":"The Hunna","year":"2022","cover":null,"tracks":[{"path":"/music/Album/01 Fugazi.flac","title":"Fugazi","artist":"The Hunna","trackNo":1,"durationMs":201000}]}}
```

```json
{"v":1,"type":"playlist","album":null}
```

```json
{"v":1,"type":"playlist","album":{"dir":"","title":null,"artist":null,"year":null,"cover":null,"tracks":[{"path":"/music/a/01 Fugazi.flac","title":"Fugazi","artist":"The Hunna","trackNo":1,"durationMs":201000}]},"skipped":["/music/b/missing.mp3"]}
```

### artwork

Carries the cover art of the current track. It is sent right after every successful track load (single `load`, `loadAlbum`, `playIndex`, auto-advance), before playback starts, and only when the art differs from the last one sent. The art is the file's embedded picture, else a folder image next to it, else the active album's cover, else `null`. A failed load counts as no art. The engine sends nothing at startup. The Electron main process caches the latest `artwork`, re-sends it to a window that (re)loads, and sends `null` if the engine restarts. The album-art window always exists: it shows the cover, or an empty panel when `cover` is `null`.

Fields: `cover` (string or `null`, always present): a `data:` URL (`data:<mime>;base64,...`), or `null` when there is no art.

```json
{"v":1,"type":"artwork","cover":"data:image/jpeg;base64,/9j/4AAQ"}
```

```json
{"v":1,"type":"artwork","cover":null}
```

### options

Carries the engine's playback options. It is emitted once when the engine starts, and after every `setVolume`, `setBoost`, `setLoop` and `setShuffle`. The engine owns these values. The Electron main process saves them in `settings.json` and sends them back as commands at startup and after a sidecar restart.

Fields: `volume` (number, 0 to 1), `boostDb` (number, dB, 0 to 12), `loop` (boolean), `shuffle` (boolean).

```json
{"v":1,"type":"options","volume":0.6,"boostDb":0.0,"loop":false,"shuffle":true}
```

### levels

Analysis of the real output, after volume is applied. It is sent with each `position` tick while `Playing` (about 20 Hz). Audio samples never reach the UI; only these numbers do. The UI fades the display to zero when no `levels` event has arrived for 150 ms.

Fields:
- `rms` (number, 0 to 1): overall RMS level.
- `peak` (number, 0 to 1): peak level.
- `bands` (array of 16 numbers, each 0 to 1): level of 16 log-spaced bands from 40 Hz to 16 kHz, dB-scaled.
- `wave` (array of 64 numbers, each -1 to 1): a downsampled mono waveform.

```json
{"v":1,"type":"levels","rms":0.42,"peak":0.81,"bands":[0.12,0.2,0.35,0.5,0.62,0.7,0.66,0.58,0.49,0.41,0.33,0.27,0.22,0.16,0.09,0.04],"wave":[0.0,0.12,0.25,0.37,0.48,0.58,0.67,0.74,0.8,0.85,0.88,0.9,0.91,0.9,0.88,0.85,0.8,0.74,0.67,0.58,0.48,0.37,0.25,0.12,0.0,-0.12,-0.25,-0.37,-0.48,-0.58,-0.67,-0.74,-0.8,-0.85,-0.88,-0.9,-0.91,-0.9,-0.88,-0.85,-0.8,-0.74,-0.67,-0.58,-0.48,-0.37,-0.25,-0.12,0.0,0.12,0.25,0.37,0.48,0.58,0.67,0.74,0.8,0.85,0.88,0.9,0.91,0.9,0.88,0.85]}
```

## Error codes

| Code | Meaning |
|---|---|
| `unsupported_format` | The file cannot be opened as a supported audio format. |
| `file_not_found` | The path given to `load` does not exist or cannot be read. |
| `no_output_device` | No audio output device is available. |
| `decode_error` | The file was recognized but decoding failed. |
| `invalid_state` | The command is not valid in the current state, for example `play` while `Empty`. |
| `bad_message` | A line is not valid JSON, has an unknown `type`, has missing or wrong fields, or has a `v` other than 1. |
| `internal` | An unexpected engine failure. |
| `engine_crashed` | The sidecar process exited unexpectedly. Emitted only by the Electron main process, never by the engine. |

## State machine

```
Empty --load--> Stopped --play--> Playing <--pause/play--> Paused
                   ^                 |                       |
                   |----stop---------+-----------stop--------+
```

- `Empty` to `Stopped`: `load` succeeds.
- `Stopped` or `Paused` to `Playing`: `play`.
- `Playing` to `Paused`: `pause`.
- `Playing` or `Paused` to `Stopped`: `stop`, which also resets the position to 0.
- Any state to `Stopped`: `load` replaces the track.
- `Playing` to `Stopped`: the track ends (`ended`, then `state` with `stopped`).

## Behaviour rules

- The engine emits a `state` event with `status` `"empty"` on startup.
- The engine emits a `state` event after every transition.
- `seek` and `seekRelative` clamp the target to `[0, durationMs]`. When `durationMs` is `null`, only the lower bound applies.
- `stop` resets `positionMs` to 0.
- `play` while `Empty` produces an `error` with code `invalid_state`.
- An unknown, malformed, or wrong-version line is logged to stderr and answered with an `error` with code `bad_message`. The engine never exits because of bad input.
- `pause` while `Empty` or `Stopped` produces an `error` with code `invalid_state`.
- `play` while `Playing` is a no-op. The engine re-emits `state`.
- `unload` from any state goes to `Empty` (position 0, no duration, no track info), clearing the queue; options are kept.
- `stop` while `Empty` is a no-op. The engine emits `state` with `status` `"empty"`, and the player stays empty.
- `seek` and `seekRelative` while `Empty` are ignored, and produce no event.
- After `ended`, or after an asynchronous `error`, `play` starts from position 0. A `seek` made after `ended` is kept, and the next `play` starts from that position.
- A seek lands on the nearest packet boundary at or before the target, so the position can be slightly earlier than requested. The `state` event after a seek carries the actual position.
- `positionMs` and `deltaMs` accept any JSON number. The engine rounds to the nearest integer, halves away from zero. A negative `positionMs` is treated as 0. The Electron main process also rounds before sending.
- A line that is not valid UTF-8, is longer than 1 MiB, is not JSON, has an unknown `type`, or has a `v` other than 1 is answered with `error` and code `bad_message`. The engine keeps running.
- If the engine panics while handling a command, it emits `error` with code `internal` and a message starting with `engine panic:`. It then resets the player, loads the key sounds again on the fresh player, and emits a fresh `state` (empty).
- The audio device is opened on the first `load` or `playSound`. With no device, `load` fails with `no_output_device` and playback state is unchanged. Track-identified lyrics metadata is still published before the error.
- `loadSound` and `playSound` never produce events, including `error`: a missing file, an unknown name or no audio device is logged to stderr only, so a key sound can't put an error message in front of the user. A sound that can't play is skipped.
- The Electron main process forwards a renderer command only if it passes validation: `load` needs a path with a supported audio extension (`flac`, `wav`, `mp3`, `m4a`, `aac`, `ogg`, `oga`, any case), and `playSound` needs a known sound name. `loadSound` is sent by main only. `setVolume`, `setSoundVolume` and `setBoost` need a finite number, and `setLoop` and `setShuffle` need a boolean `on`. Main logs a dropped command and sends no reply.

## Changing the protocol

1. Update this file first. Describe the message, its fields, and its behaviour, and add one JSON example per message.
2. Update the Rust types in `engine/crates/engine-sidecar`.
3. Update the TypeScript types in `app/src/shared/protocol.ts`.
4. Bump `"v"` on any breaking change (removing or renaming a field or tag, or changing its meaning).

The Rust tests parse every ```` ```json ```` example in this file and round-trip it through the Rust types. Each example must be exactly one single-line JSON object.

### `lyrics` (additive v1)

Track-identified optional lyrics, delivered through the ordinary event fanout and cached for late windows.
`path` is the loaded audio path; `loadId` is a positive, monotonically increasing safe integer for each
load attempt in this sidecar process, including same-path reloads and automatic album transitions.
A new process resets this identity space and main clears its cache. Before loading, emit `none` to
establish the new identity and clear previous lyrics, even if loading fails. Subsequent extraction
results must match both fields; older generations and results without a matching reset are ignored.
State events remain authoritative for playback; display lyrics only when their path matches trackInfo.path.
Unknown fields are ignored, as for other v1 events. No commands or seek permissions are added.

`lyrics` is a tagged union: `{kind:"none"}`, `{kind:"plain",text:string}`, or
`{kind:"timed",cues:[{positionMs:integer,text:string}]}`. Timed positions are absolute effective
milliseconds, sorted ascending; text is literal Unicode, never HTML. Extraction and timed rendering
are delivered separately. Local USLT/ULT, MP4 ©lyr and FLAC/Ogg Vorbis LYRICS/UNSYNCEDLYRICS
produce plain text or embedded-LRC timed cues. SYLT/SLT remains unsupported.
LRC accepts leading adjacent `[m:ss]` / `[m:ss.f]` / `[m:ss.ff]` / `[m:ss.fff]`
markers (1–4 minute digits, seconds 00–59), at most 16 per line. A malformed leading
marker discards that entire line. Last valid standalone `[offset:+N]`/`[offset:N]`/
`[offset:-N]` within ±600000 ms applies globally: effectiveMs=max(0,time+offset).
Discard cues beyond 24 hours; retain cues beyond track duration. Stable-sort and join
distinct equal-time texts with LF, discarding blanks at a time with nonblank text.
Blank cues clear highlighting; at least one nonblank cue is required, otherwise retain
normalized original plain text. Untimed prose/metadata is ignored in timed candidates;
word markers are literal. Timed candidates precede plain candidates before the existing
scope/description/language/revision/order rank. Reject candidates exceeding 4096 expanded
cues or 256 KiB expanded/joined UTF-8; retain ticket 11 input and scan bounds.
Current cue is the last effective time <= engine position, none before the first.
Album line clicks use ordinary seek (including engine duration clamping), never predict
position and grant no J-Flap command authority. Manual wheel/touch/scrollbar/keyboard
scrolling suspends centring until Follow or line-click; programmatic centring does not.
Late-window replay sends the matching none identity immediately before a cached non-none result.

```json
{"v":1,"type":"lyrics","path":"/home/user/Music/song.flac","loadId":1,"lyrics":{"kind":"none"}}
```
```json
{"v":1,"type":"lyrics","path":"/home/user/Music/song.flac","loadId":1,"lyrics":{"kind":"plain","text":"Copper spool test one"}}
```
```json
{"v":1,"type":"lyrics","path":"/home/user/Music/song.flac","loadId":1,"lyrics":{"kind":"timed","cues":[{"positionMs":1000,"text":"Copper spool test one"}]}}
```

Plain-tag selection and limits (ticket 11): the pure core probes only the loaded local file on the
sidecar's non-real-time load thread, after the audio load attempt, even if output cannot open. It walks up to 64 metadata
revisions, inspecting up to 4096 selected-track/media tags. Standard lyrics strings are used once;
raw aliases are accepted only without a standard mapping and only for string values. Never scan
comments, external files, or other audio tracks for lyrics. Select at most 32 usable candidates,
with at most 1 MiB aggregate decoded UTF-8 bytes. Reject each candidate over 64 KiB, 2048 logical
lines, or 4096 UTF-8 bytes per normalized line; skip it and consider subsequent candidates within
the scan budget. Output is never silently truncated.

Normalize CRLF/CR to LF, remove one leading BOM, NULs and remaining C0 controls except LF/TAB;
reject whitespace-only results and preserve other Unicode, whitespace and stanza breaks. Within
plain candidates prefer selected-track scope, then empty/missing USLT description, then absent/XXX/und
language, then other language codes lexically (lowercased), then newest revision, then original tag
order. Do not merge translations or prefer English/OS locale. MP4/Vorbis have no per-lyrics language.
Symphonia's lossy Unicode replacements are preserved. A missing/rejected optional tag leaves the
load's none in place; optional extraction failure cannot interrupt successfully loaded audio.
These limits apply after Symphonia probing and do **not** bound its metadata allocations (see the
lyrics spike). The plain view uses literal React text, keyboard/manual scrolling and masked fade
edges; it has no clock, highlighting or line-seek behavior.
