# Architecture

Cassette Player: Retro is a desktop music player with a cassette-tape UI. Phase 1 is a minimal player: open an audio file, then play, pause, stop, and seek with the buttons. The audio engine is written in Rust and runs as a separate process. The UI is Electron with React and TypeScript.

## Process model

Three kinds of process run while the app is open:

- **Electron main process.** Creates and owns the five windows: the player, the playlist window, the album-art window, the cassette-rack window and the power-deck window. The last four are created at launch and act as satellites of the player, with shared behaviour: frameless, close hides, and bounds saved in `settings.json`. It shows the native file dialog, spawns and supervises the engine sidecar, and forwards every engine event to each live window. It forwards only renderer commands that pass validation, and only from an app window (`app/src/main/ndjson.ts`; see `docs/PROTOCOL.md`). The Album Edit dialog (`#edit`) is a sixth window, opened on demand. It is not a satellite, and its IPC is under Album edit below.
- **Renderer processes.** One per window, each a React UI. They send commands and render the state they receive. They hold no authoritative state.
- **Engine sidecar.** A separate Rust process (`engine-sidecar`). It decodes, processes, and outputs audio. It talks to the main process over stdin and stdout using newline-delimited JSON.

A preload script runs between main and renderer. It exposes a small typed API (`window.retro`) through `contextBridge`. The renderer has `contextIsolation: true`, `sandbox: true` and `nodeIntegration: false`, so it cannot spawn processes or read files. The preload is built as CommonJS (`.cjs`), because sandboxed renderers cannot load ESM preloads.

Because audio lives in the engine process, playback keeps going if the renderer freezes or crashes. The UI can reconnect to the same state when it recovers.

The power deck's controls work through the engine. Volume, Boost, Loop Song and Shuffle are engine state, sent as `options` events. Main saves them in `settings.json` and re-sends them to a fresh engine. The meter and visualizer show the engine's real output levels. The power button quits the app. The volume knob shows a grab cursor. A drag turns it by the angle the pointer travels around its centre (`pointerAngle` and `turnVolume` in `powerMath.ts`), the wheel and arrow keys step it, and a click on the knob or its ring of scale dots points it at the click (`angleVolume`). The BOOST lamp, lower right past the knob's "10", sets Boost, as does the right-click menu.

The main process also owns the windows and their settings. The player window is resizable and keeps the composition's 767:616 aspect ratio. The renderer scales the fixed composition to fit, so the artwork looks the same at any size. The playlist's text is the exception: it keeps a fixed screen size (`PLAYLIST.TEXT_PX`, converted by `textMetrics` in `playlistText.ts`), so a bigger playlist shows more songs, not bigger text. Code-drawn text uses the bundled Liberation Sans (`app/src/renderer/src/fonts.css`), except the playlist's list (Montserrat). The brand texts are baked into the artwork. The playlist title is drawn by code over erased art (`TitleText`, `PLAYLIST.TITLE` in `layout.ts`). No window goes full screen or maximizes. All three are `maximizable: false` and `fullscreenable: false`, and a `maximize` event is undone at once, since Linux ignores `maximizable: false`. Double-clicking does nothing on any window. Only a side window's minimize button rolls it up or down. All three windows are transparent, and each view clips itself to its artwork's corner radius. The playlist window is frameless, with its own artwork chrome, and closing it hides it. Side-window chrome is drawn at a fixed scale (`CHROME_SCALE`, see `docs/WINDOWS.md`), so the title bar, icons and borders keep their size when the window is resized. Every window is user-resizable on its own, and all but the playlist and the cassette rack keep their design aspect ratio (those two are free: width and height change independently, and their art is drawn nine-slice so it grows without distortion; see `docs/WINDOWS.md`). The height limits depend on the work area of the display the window is on (`displayLimits` in `app/src/main/windowSize.ts`) and are re-applied when displays change. The width follows the aspect (`proportional` in the same file; a resize that ends out of proportion, which KWin allows, is corrected). A side window opens at the player's height the first time, then at its saved size, and resizing the player does not resize it. Each side window has exactly one drag region, a childless strip in its top bar left of minimize and close. Nothing else in those views sets `-webkit-app-region`, except the empty body of the album and power windows while the windows are locked, and `app/test/dragRegions.test.ts` enforces that. The player body is the drag region, and its controls are no-drag. The album-art window is frameless and drawn from the artist's layers in `assets/ui/source/album cover deck/`. It is open from launch and shows the current track's cover, or an empty panel when there is none. Closing it hides it until the next launch.

The rules every window must follow are in `docs/WINDOWS.md`.

Docking: any window docks to any side (left, right, top, bottom) of any other window, and windows docked to a window follow it, so everything docked to the player, directly or through a chain, moves with it. By default the album-art window docks to the player's left, the playlist to its right, the cassette rack above it and the power deck to the playlist's right. A window dropped within 12 px of another's edge snaps to a 2 px gap from that edge, and its start or end edge aligns with that window's if that is also within 12 px (whichever is closer). When a user resize ends, its moved edges snap to parallel edges within 12 px (`snapResize`), and Windows → Fill Gaps grows free windows into empty space on demand. Dragging a side window tears it off its dock, and windows docked to it come along, unless the windows are locked. Lock Windows (player menu, Windows submenu) makes the attached group move and resize as one (see `docs/WINDOWS.md`, Window lock). Dropping the player near a loose window snaps the player and picks the window up. The docks are kept in memory as a tree rooted at the player (`Dock { to, side, ratio }`, where the ratio is the offset along the shared edge) and are rebuilt from the geometry after every drop and at startup from the saved positions, so a layout survives a restart. A resized window keeps its dock (it is placed 2 px from its anchor again, and windows docked to it follow), and a window manager moving a side window to keep it on screen right after a user change is not read as a drag. After a user resize the player's group is nudged onto the screen. A shaded window stays docked while windows docked below it move up. A detached window saved over the player is docked back to its default side. When a side window is shown, the player's group is nudged onto the screen unless that would push the player onto a loose window. The geometry (snap, inferDocks, layout, subtree, fitGroup) lives in `app/src/main/dock.ts`, a pure module with unit tests in `app/test/dock.test.ts`. Per-OS details: Windows and X11 send move events during a drag, and docked windows follow them live. Pure moves use `setPosition`, because `setBounds` can drift the size at fractional scaling on Windows. macOS sends no move events until a drag ends, so there the player's docked windows become its child windows and the window server carries them. Native Wayland gives apps no window positions, so on a Wayland session with XWayland the app relaunches itself once with `--ozone-platform=x11` (`app/src/main/platform.ts`; an AppImage relaunches its `$APPIMAGE` file). `pnpm dev` passes the flag directly, because a relaunch would end electron-vite. Under X11, KWin leaves a restored window flagged minimized and pins a fixed window's minimum size to its size, so a side window minimized by the OS is re-shown instead of restored, and the shade sets its minimum size while the window is briefly resizable. Move and resize events are matched against every position the app set or left in the last second, so late or two-step X11 events are not read as drags. A docked window is torn off only if it is still away from its dock 50 ms later, because openbox briefly reports (0,0) while reparenting. A side window minimized by macOS is restored with retries, because a restore during the minimize animation can be dropped. `scripts/e2e/dock.mjs` (run by `.github/workflows/dock-e2e.yml` on Linux, Windows and macOS for every push to `dev`, or by hand) checks all of this live, including a real OS pointer drag. The app has one taskbar/Dock icon: side windows skip the taskbar and, on Windows and Linux, are always child windows of the player (owned windows on Windows, transient windows on X11; KWin ignores `skipTaskbar` for XWayland windows), so activating the player from the taskbar raises them with it. On macOS the Dock shows one icon per app, and a Dock click activates the app (`activate` restores and focuses the player). The dock E2E checks the single taskbar/Dock entry and that activating the player brings every window above another app's window on all three OSes, and on Windows and macOS it clicks the real taskbar button or Dock icon. Closing the player saves the other windows' bounds, then closes them. Main keeps `settings.json` in the user-data folder with the player's window state, the playlist window's state (`playlistWindow`), the album-art window's state (`albumWindow`), the cassette-rack window's state (`rackWindow`), the power-deck window's state (`powerWindow`), the last Open folder, a `layoutVersion`, the last `session` (track, album, index, position; `app/src/main/session.ts`) and the playback `options` (volume, Boost, Loop Song, Shuffle; `app/src/main/options.ts`), and the visualizer mode (`visualizerMode`, `bars` or `wave`). The visualizer mode is UI-only, not an engine option. It is read and set over `ui:getVisualizerMode` and `ui:setVisualizerMode`, and it is saved globally, not per album. A file with an older or missing version has its window states dropped once (see `app/src/main/windowSize.ts`). The window lock is saved there as `windowsLocked`. It writes the file atomically, and the renderer never reads or writes it. Session restore: main folds every engine event into the session, saves it on each `state` event, every 5 s of position ticks and on quit, and at startup sends `loadAlbum` with the saved `index` and `play: false` (or `load` for a single file), then `seek`, so the player comes back stopped on the same track and position and Play resumes there. Nothing is saved until the restore has reached that position. A session whose file or folder is gone is dropped silently. `scripts/e2e/session.mjs` checks all of this live (run by hand: it needs an audio device).

```
 Renderer (React)            Electron main               Engine sidecar (Rust)
 ----------------            -------------               ---------------------
 renders state    -- IPC -->  write command  -- stdin -->  stdin reader
 sends commands   <-- IPC --  forward event  <-- stdout --  event writer
                                                              |
                                                              v
                                                    player-core (Player)
                                                    decoder -> DSP -> resample
                                                              -> channel map -> ring buffer
                                                                                    |
                                                                                    v
                                                                          cpal callback -> sound card
```

## Engine crates

The engine is a Cargo workspace in `engine/`.

- **`player-core`** (library). Pure Rust, with no Electron, stdio, or UI code. It can be reused later in iOS and Android apps. It contains:
  - `state`: the transport state machine (`Empty -> Stopped -> Playing <-> Paused`) and seek clamping. Pure logic, no I/O.
  - `decode`: opens files and decodes them with `symphonia`.
  - `dsp`: the DSP chain, an explicit list of stages between decoder and output. The chain is empty in Phase 1. An equalizer can be added later as a stage without restructuring the pipeline.
  - `resample`: converts the file's sample rate to the device rate with `rubato`. It passes audio through when the rates are equal.
  - `output`: opens the default output device with `cpal`, reads from the ring buffer in the audio callback, and provides atomics for position. It runs the boost limiter on the music (`limiter.rs`), mixes the key sounds, and applies the volume gain. It also provides the acknowledged clear described below.
  - `levels`: a tap on the post-gain output (mono-mixed, pushed from the callback into a pre-allocated ring). A thread owned by the `Output` runs a hand-written 1024-point FFT about every 30 ms and yields RMS, peak, 16 spectrum bands and a 64-point wave.
  - `sound`: short UI sounds (key clicks, and the tape-motor loop). Each is decoded fully into memory once, then converted to the device's rate and channels on first use. A sound can loop until it is stopped.
  - `player`: ties the parts together. It accepts commands and emits events. Each opened output gets one `player-worker` thread.
  - `album`: `scan_album` reads one folder (not recursively) and its tags and cover art. `track_cover` returns one track's cover for the `artwork` event. `Playlist` is the queue (the current index, advance and play order), with no I/O. Shuffle puts the current track first, then the rest in a shuffled order.
- **`engine-sidecar`** (binary). A thin wrapper. It reads commands from stdin, passes them to `player-core`, and writes events to stdout. It holds the current `Playlist` and advances it when a track ends. `next` and `previous` also run here, and Loop Song reloads the same track when it ends. It holds the volume, Loop Song and Shuffle state, and sends `options` at start and after every change. After each successful load it sends `artwork`, and only when the cover changes. It contains the protocol types and no audio logic. If a command panics inside the player, the sidecar reports `internal`, resets the player, and loads the key sounds again on the new one.

The sidecar binary is built to `engine/target/debug/engine-sidecar` in development. The Electron main process uses that path. The environment variable `RETRO_SIDECAR` overrides it.

## Audio pipeline

Samples are processed in `f32` and never pass through JavaScript.

1. The decoder reads packets from the file and produces interleaved `f32` samples.
2. The DSP chain runs on the samples (no stages in Phase 1).
3. The resampler converts the rate if the file's rate differs from the device's native rate.
4. The channel map adjusts the channel count to the output device.
5. The samples are written into a lock-free single-producer, single-consumer ring buffer (`rtrb`) of 96,000 device frames.
6. The `cpal` output callback reads from the ring buffer and writes to the device. When paused, stopped, or short of data, it writes silence.

### Volume boost

The callback applies Boost to the music it reads from the ring buffer, before the key sounds are mixed and before the knob volume. The look-ahead limiter (`limiter.rs`) keeps boosted peaks under -1 dBFS. It is preallocated, and it is reset when the output buffer is cleared, so a seek, load or stop starts clean. Boost is not a DSP stage, since the stages sit before the ring. See `docs/DECISIONS.md`.

### Seek, stop and load: acknowledged clear

Dropping buffered audio cannot be a plain "clear" flag. Samples refilled after the flag was set can be dropped too, and the frame counter then drifts. So `seek`, `stop` and `load` use an acknowledged clear:

1. The player requests a clear on the output.
2. It waits until the audio callback confirms it has drained the ring.
3. It resets the frame counter to the new position, then refills the ring from the decoder.

This prevents stale audio after a seek and keeps the reported position in step with what is heard.

### Key sounds

The keys' click sounds go through the engine too, never through Web Audio or `<audio>`. The main process sends `loadSound` once per sound after the engine starts (the files are `assets/audio/` in dev and `resources/sounds/` in a packaged build). The renderer sends `playSound` by name when a key is pressed. While a forward or rewind hold runs, it sends `playSound` with `loop: true` for the tape motor, and `stopSound` when the hold ends. The main process sends `stopSound motor` when the player window's renderer closes, crashes or reloads.

A key sound is a `Clip`: an `Arc<[f32]>` already in the device's format. `Output::play_clip`, `Output::loop_clip` and `Output::stop_clip` send a `Cmd` (`Play`, `Loop` or `Stop`) to the audio callback through a second small `rtrb` ring. A loop restarts at 0 when it ends. A second loop of a clip that is already looping is ignored, and a stop ends every voice of that clip. After writing the music (or silence), the callback adds up to 4 voices on top (looping voices count too) and clamps the sum. Sounds play in every state, also while paused, stopped or empty, and they don't move the frame counter, so the position stays exact. The player keeps its own reference to every clip until the stream is gone, so the callback dropping a finished clip never frees memory. Clips are converted to the device format when the output opens, or when a sound is loaded after that, so the first key press does no resampling. A clip replaced by a new `loadSound` is kept in a retired list until the stream is gone.

## Threads

| Thread | Owner | Job |
|---|---|---|
| Stdin reader thread | `engine-sidecar` | Reads NDJSON lines from stdin (raw bytes, 1 MiB cap) and sends each one to the main loop's input channel. Stdin EOF ends it. |
| Sidecar main thread | `engine-sidecar` | Takes one input channel that carries command lines and `Ended` signals. Parses the lines, drives `Player` and the `Playlist`, and turns each `Err` into an `error` event. Bad lines are answered with `bad_message`. |
| Forwarder thread | `engine-sidecar` | One per `Player`. Converts `PlayerEvent` values into protocol events and queues them for the writer. It also sends `Ended` to the main loop's input channel, tagged with the load generation, so the playlist advances only on the current track's end (a stale `Ended` is ignored). |
| Writer thread | `engine-sidecar` | The only code that touches stdout. It writes and flushes one line per event, so lines never interleave. |
| `player-worker` thread | `player-core` | One per opened output. Owns the decoder, the DSP chain (empty in Phase 1), the resampler and the ring buffer producer. It decodes ahead into the ring, emits position events about every 50 ms while playing, and detects end of track once the ring has drained. |
| Levels thread | `player-core` | One per opened output. Reads the level tap and runs the FFT about every 30 ms. It is joined when the output is dropped. |
| cpal audio callback | `cpal` (OS audio thread) | Reads only from the ring buffer and writes to the device. It does not allocate, lock, log, or block. Shared values go through atomics. |

The control side (`Player`, on the caller's thread) changes the transport state and waits for the worker's reply when the result matters (load, seek, stop). It never holds the shared lock while waiting for the worker.

The audio callback is the only real-time thread. Anything that could block (file I/O, decoding, logging, locks) stays on the other threads.

## Data flow

### One command: the user clicks play

1. The renderer calls `window.retro.send({ v: 1, type: "play" })`.
2. The preload forwards it on the `engine:command` IPC channel.
3. The main process writes one JSON line to the sidecar's stdin.
4. The sidecar's main thread parses the line and calls `Player::play()`.
5. The player calls `Transport.play()`, which moves the state to `Playing`, and tells the output to start.
6. The player builds a `State` snapshot and sends it through the forwarder thread to the writer thread.
7. The writer thread writes one JSON line to stdout.
8. The main process reads the line, parses it, and forwards it on the `engine:event` channel.
9. The renderer updates its store from the event. The reels start to rotate because the status is now `playing`.

### One event: a position tick

1. The `player-worker` thread reads the output's frame counter.
2. It sends `Position { positionMs }` to the forwarder about every 50 ms while playing.
3. The writer thread writes `{"v":1,"type":"position",...}` to stdout.
4. Main forwards it to the renderer, which updates the displayed time. Between events the renderer may smooth the displayed position, but it keeps no separate clock.
5. While Playing, the sidecar sends the latest levels with the same tick, as a `levels` event (about 20 Hz). The meter and visualizer read it. Levels are not sent while paused or stopped.

### Album import and auto-advance

1. A renderer sends `loadAlbum {path}`. The path comes from the folder dialog or a folder drop.
2. Main validates the command and writes it to the sidecar.
3. The sidecar scans the folder with `scan_album`. On error it sends `error` and leaves the playlist as it was.
4. On success it sends `playlist {album}`, selects track 1, then loads and plays it.
5. Main caches the `playlist` event, shows the playlist window, and sends the event to each window.
6. When a track ends, the forwarder sends `Ended`. The sidecar advances the `Playlist` and plays the next track. The advance is guarded, so a stale `Ended` cannot skip a track the user just picked. After the last track the player stops.

The current track is not an event. Each window matches `state.trackInfo.path` against the album's track paths to mark the current row.

### Artwork

1. After every successful track load (single file, album, `playIndex`, or auto-advance), the sidecar picks the cover of the current track: its embedded picture, else a folder image, else the album cover, else none. A failed load counts as none.
2. It sends an `artwork` event only when that cover differs from the last one sent. An album with one shared cover is therefore sent once.
3. Main caches the event and sends it to each window. The album-art window shows the cover, or an empty panel when `cover` is `null`.

### Rack history

1. When main gets a `playlist` event from a load, it records the album in the rack. Dropping a folder on the rack walks its nested album folders in sorted order and sends `scanAlbum {path}` sequentially, waiting for each `albumInfo` reply, so playback is not touched. Symlink roots are refused; three consecutive scan timeouts stop the import.
2. `rackStore.ts` makes the spine: it crops the cover's centre strip with `nativeImage`, and picks the colours and text.
3. `rack.ts` holds the pure state (sort mode, order, `lastUsed`); `rackStore.ts` persists it through the atomic `writeRack` helper. Durable editor saves throw before publishing; image cleanup runs only after successful persistence.
4. The rack window gets the list through the `rack:get` and `rack:changed` channels. Its actions (`rack:play`, `rack:add`, `rack:reorder`, `rack:menu`) are validated in `rackIpc.ts`.
5. `Clear cassette rack…` is in the rack's right-click menu, on a spine or on the empty shelf. It is disabled when the rack is empty. A native confirm (Cancel is the default) says it removes all N cassettes and their saved progress, and that music files are not deleted. Clear All first clears the atomic `mixtapes.json` store, then empties `rack.json`, which holds every per-album resume point, and drops the global `session` in `settings.json`. The clear sends no engine command, so playback continues. While the album that was playing at clear time stays loaded, no session or resume is saved for it. Loading or re-importing any album resets that, and a re-imported album starts fresh.
6. Rack entries gain two optional fields. `design` is the cassette design: one of the 8 basic ones (`black`, `blue`, `cream`, `grey`, `pastel-green`, `red`, `white`, `yellow`; only these are picked at random for a new album) or one of the 16 custom ones (`BASIC_DESIGNS` and `CUSTOM_DESIGNS` in `app/src/shared/cassettes.ts`; pick-only in Album Edit). `custom` holds `cover`, `spineOffset` (0 to 1), `spineColor`, `ink`, `text` and `spineStyle`. The per-album `spineStyle` has optional `bold`, `italic`, `underline`, `align` (`start`, `center`, `end`), `size` (`small`, `medium`, `large`), `border` and `css` fields. The border width is thin, medium or thick; its colour can be explicit or Auto, which uses black for light font colour and white for dark font colour. `parseSpineStyle` validates it on save and when `rack.json` loads; old files without it load unchanged. `rackView` sends it to the renderer as `Spine.style`.
7. A design is picked at random the first time an album is recorded in the rack. The spine is rebuilt with the customisation on every load.
8. A custom cover replaces the folder cover in the album window. Main's `AlbumArtwork` cache selects the override for
   playlist and artwork events and replays it to new/reloaded windows, including after engine restarts and album edits.
   The deck draws the now-playing album's design. A single file, or an empty deck, shows the original cassette.

### Mixtapes

`mixtapes.json` stores stable `mixtape:` ids, names, ordered paths (including missing files and duplicates), and optional cover references. Main reconciles these with rack spines at startup. Playing a Mixtape sends `loadPaths`; main overlays its saved identity, rows and cover on the engine playlist. Folder compilations remain ordinary albums. Mixtape edits are persisted atomically and only the playlist window can remove or reorder rows. `keepPlaying` retains the loaded decoder when the selected path is unchanged; its playlist-only reply must retain main's engine-reported track path so the source album's J-Flap remains targeted. Lyrics and J-Flap pages follow the playing track's source album; Mixtape title and cover belong to the Mixtape. Empty or entirely missing lists cannot replay the retained old engine playlist. Session and rack resume resolve original input indices before skipped paths, preserving duplicate occurrences where available. Read-only previews use bounded `scanPaths` metadata scans without changing playback.

### Album edit

The Album Edit window is described in `docs/WINDOWS.md`. Its IPC is split by sender, and main checks it in `app/src/main/albumEdit.ts`.
1. `edit:open` is accepted from app windows, and it opens the dialog on one album. Main may provide a validated initial
   section (`cover`, `colours`, `title` or `cassette`) in `AlbumEditState`; the renderer cannot choose it.
2. `edit:get`, `edit:pickCover`, `edit:save` and `edit:close` are accepted only from the edit window. `album:setCover`
   is accepted only from app windows; main targets the now-playing album and accepts an optional `true` argument to clear its custom cover.
   The app-window IPC (`fromAppWindow`) does not accept the edit window's sender.
3. `edit:changed` is pushed by main to the windows.
4. The cover is picked in a native dialog in main (jpg, jpeg, png or webp, at most 50 MB). Main decodes it with `nativeImage`, scales it to at most 1000 px on its longest side, and holds it in memory under a random token.
5. On `edit:save`, main writes the cover to `userData/covers/<first 32 hex of sha256>.jpg`. The renderer never sends a file path or a cover file name.
6. Reset changes the form only: it clears spine colour, ink, text, position and style, drops a newly picked cover, previews the folder's default cover, and keeps the design. Cancel discards the form; Save after Reset removes the saved custom cover unless a new cover was picked afterward. Saving without Reset or a new cover token keeps an existing saved cover.
7. The title field accepts whitelisted markup: `b`, `i`, `u`, `span` with inline style, and `br`. `parseTitleMarkup` sanitizes inline CSS and parses the title into data nodes; the renderer maps those nodes to React elements. It does not use raw HTML. `plainTitle` supplies text for non-visual uses such as name colour, default-title comparison and accessibility labels. A title equal to the default is stored without a text override. Explicit blank or markup-only titles are rejected with `Title cannot be blank.` `AlbumCustom.text` stores the raw title string, up to 200 characters. Previously saved `spineStyle.css` remains honoured but is no longer editable in the dialog.
8. Align and Size use custom dropdowns, and the cassette design picker shows four designs per page with wheel and Left/Right navigation. Align Top starts just below the rack's edit icon. Spine colour is selected explicitly as Cover or Solid colour; font colour is Auto or Custom. The preview uses the rack spine structure and shared colour helpers (`nameColor`, `inkFor`, `hexRgb`). For a cover image with Auto font colour, preview ink is an approximation.
9. `album:setCover` uses the same main-side native image picker and `applyAlbumEdit` persistence as Album Edit. Main decodes and resizes the image, names it from the first 32 hex characters of its SHA-256, and merges only the cover into the latest rack entry. If Album Edit is open for that album, main sends `edit:cover {dir, cover}` to update its displayed saved cover; unsaved form fields remain unchanged. The image is decoded before its pixel dimensions are checked in the shared picker; hardening this pre-existing path remains a follow-up.

10. Album Edit saves replace only `cover`, `spineOffset`, `spineColor`, `ink`, `text` and `spineStyle`, plus the cassette design and derived spine. Omitted owned fields clear their previous values; other customization is merged from the current rack entry, never from the dialog's snapshot. Main revalidates the edit target, rack membership and cover token after the asynchronous album scan, before writing. Independent editors can therefore save their own fields without Album Edit overwriting them.

## Supervision and errors

## Supervision and errors

- Errors are events. The engine reports them as `error` messages and never panics on bad files, missing devices, or bad input.
- If the sidecar exits unexpectedly, the main process restarts it with backoff, from 0.5 s up to 8 s. The backoff resets after the sidecar has been up for 10 s. The main process also sends the renderer an `error` with code `engine_crashed`. This is the only code the main process emits.
- The main process caches the last `state`, `playlist` and `artwork` events, and re-sends them when a window reloads. If the engine goes down while a cover is cached, main clears it and sends `artwork` with `cover` `null`, so the album-art window shows an empty panel.
- When a fresh engine sends its first `options` event (at startup and after a sidecar restart), main re-sends the saved volume, Boost, Loop Song and Shuffle. The echoes of those commands are not saved.
- On quit, the main process ends the sidecar's stdin and then kills the process.
- Protocol details are in `docs/PROTOCOL.md`.

## Renderer and future windows

The renderer holds no authoritative state. Its store is an external store that is filled only from engine events. Each window is a self-contained React view that reads from that store and sends commands. The player, playlist and album-art windows therefore show the same state from the same events.

The renderer's pieces:

- Hooks: `useEngine` (store and commands), `useDisplayPosition` (smooths the displayed position between `position` events, with no separate clock), `useSeekHold` (repeats seeks while a button is held), `useKeyboard`, `useFileDrop` and `useLocked` (the window lock, from `window:locked`).
- Views: `CassettePlayer` (the default view), `PlaylistView` (opened with the URL hash `#playlist`, in the playlist window), `AlbumView` (`#album`, in the album-art window), `RackView` (`#rack`, in the cassette-rack window; its frame and empty shelf for now), `PowerView` (`#power`, in the power-deck window; its controls work, with code-drawn placeholders for states that have no art, see `docs/ASSETS_TODO.md` item 21) and `DebugPlayer` (a plain view, opened with the URL hash `#debug`).
- Reels: rotate with `requestAnimationFrame`, writing CSS transforms. They ease to a stop when playback stops or pauses.

## Phase 1 status

Phase 1 features are built. The automated checks pass, and the renderer-freeze test passed: a 3 s busy loop in the renderer advanced the engine position by about 3.3 s. Still open: the manual check that a FLAC, a WAV and an MP3 each play correctly (only WAV was exercised automatically), Unsigned test bundles are built by `pnpm package` (host OS) and the `package` CI workflow (all three OSes). A packaged app runs the release sidecar from its resources folder; dev runs `engine/target/debug/engine-sidecar`. See `docs/ROADMAP.md` for the checklist.

### Empty J-Flap (ticket 04)

The album view draws its Cassette Box / J-Flap / Lyric plates in code with bundled Montserrat; the old album-buttons layer is excluded. Cover/lyric selection is local presentation state, independent of flap visibility. Main's `flapSession` owns the loaded album target, rack eligibility, open state and a revision guarding transient entry drafts. Retargeting, rack removal and folding invalidate those drafts. Opening the flap never records a rack entry.

`#jflap` uses the shared secure satellite lifecycle, shade controls, parenting and programmatic bounds helpers. Its settings key is null: startup/reset fold it, and neither bounds nor visibility are persisted or exposed in the Windows menu. Ordinary windows alone participate in docking inference and group sizing; `deriveFlap` applies the explicit flush album-right attachment afterward, using `flapBounds` to cap one square add page by the full three-page fit. Album hide/close/shade folds it; app minimize/restore temporarily hides it without discarding the session. Closing/Escape/folding returns focus to the album tab. The typed `jflap:*` preload API limits toggling to the album and entry requests to the flap's own main frame. Image/text entry drafts are placeholders for tickets 05 and 07; this ticket does not save pages or implement editors.

### J-Flap text pages (ticket 05)

`AlbumCustom.pages` in `rack.json` holds up to three ordered `{ type: 'text', title?, description? }` pages. Main's `parseAlbumCustom` validates persisted pages, trims values, discards invalid/empty pages and caps the count. The shared text parser bounds title/description at 60/1200 characters; live saves reject invalid input instead of truncating it. React renders plain text, never HTML.

The typed `saveJFlapText({ dir, revision, index, page })` preload method invokes `jflap:saveText`. Main authorizes the J-Flap sender and verifies the open session, current target, rack membership, revision and index before replacing only `custom.pages` against current rack state. Empty values remove that page and compact later pages; absent pages clear the field. Each successful save invalidates old replies and broadcasts pages with the transient session. Album Edit preserves this field through its existing scoped save. Folding, removal and retargeting discard drafts; startup stays folded while saved pages survive. The single-square selector is transitional until ticket 06 implements the unfolding spread.

### J-Flap unfolding spread (ticket 06)

The renderer nests three 794-square hinges with 792px offsets, matching the reference's 90°/−172°/+172° closed angles. Opening uses 500ms folds staggered by 300ms; closing reverses the stagger. Hidden faces are inert immediately. The saved pages appear together; the last page's right arrow reveals one optional add page, whose left arrow folds it back. There is no selected-page state or numbered selector.

Main owns transient `reveal` alongside the session and validates `jflap:reveal` against the flap sender, current revision and available page slot. Saves, retargeting and folding clear reveal. Shared geometry reserves scale for three pages, while native width includes only the visible pages and shared borders. Width transitions run for 600ms through `resizeFixed`, restarting from actual bounds when interrupted. Album/display geometry changes replace any obsolete transition; owner hide/shade cancels it. Explicit folds publish the closed state before hiding after the reverse hinges, and reopening cancels that hide. The renderer reports its media-query preference via sender-checked `jflap:motion`; reduced motion removes stagger, shortens CSS folds and makes native sizing/hiding immediate. Chrome stays fixed while page scale follows content height rather than the animated width.

### J-Flap image pages (ticket 07)

`jflap:pickImage` accepts `{dir, revision, index}` from the J-Flap main frame only. Main owns the native dialog, extension/50 MiB/10000-pixel checks and nativeImage decoding. It returns `{token, dataUrl, size, crop}` for a full bounded-source preview with source-pixel crop metadata; cancel/stale picks return null. `jflap:saveImage` accepts `{dir, revision, index, token, crop?}` (crop editing is described below). Main revalidates target/rack membership and pending scope, writes hashed JPEGs under `userData/jflap`, then atomically replaces rack.json before publishing pages and advancing the session. Disk errors reject and retain the pending crop. Customization, design and resume fields outside the page remain current.

An image page stores `{type:'image', image, source, crop:{x,y,width,height}}`; image/source must match `/^[a-f0-9]{32}\.jpg$/`. The full editable source is bounded to 2000 pixels on its longest side, crop coordinates refer to that source, and the displayed square JPEG is at most 1000 pixels per side. Main adds a display-only JPEG data URL to image pages sent over IPC, or null for missing files, which the renderer handles with Replace image/Clear. Crop positioning/zoom controls remain ticket 08.

When nativeImage cannot decode a picked WebP, main returns `{token, webp}` with the file bytes instead of a preview. The renderer uses createImageBitmap, rejects dimensions above 10000 pixels per side, and draws the full composition to a canvas bounded to 2000 pixels before converting to JPEG. `jflap:decodeImage` accepts only `{dir, revision, index, token, jpeg}` from the J-Flap main frame. Its separate pending decode token is invalidated by another pick or session discard; it cannot be used to save. Main validates scope, byte type, 50 MiB limit and JPEG signature, decodes with nativeImage, checks dimensions again, and runs the same bounded-source/centre-crop pipeline before issuing a save token. Renderer-supplied bytes are never written directly. JPG/PNG continue through nativeImage only; there is no new dependency. The CDP check imports and saves WebP through the actual UI, including restart and missing-file recovery.

### J-Flap crop editing (ticket 08)

Image previews now contain the bounded full source: `{token, dataUrl, size, crop}`, with crop in source pixels. `jflap:editImage` accepts the same `{dir, revision, index}` scope as the picker, authorizes the J-Flap sender and opens the saved source/crop without a native picker. Renderer paths and saved bytes are never accepted. `jflap:saveImage` additionally accepts an optional `crop`; main rejects non-finite, non-square or out-of-range geometry, rounds to source pixels and renders from its pending source with nativeImage. Omitting crop retains the original centre-crop save behavior. Source bytes and their hash remain unchanged by re-cropping, and the existing durable-write/session-token rules still apply.

`shared/jFlapCrop.ts` owns cover-fit geometry, 1–4× centre-preserving zoom, clamped pan and pixel rounding. The inline editor follows the mockup's 520px stage and inset 440px crop, with a shaded surround and thirds grid. Captured pointer movement is divided by the rendered stage scale; pointer cancellation/lost capture ends the gesture. A non-passive wheel listener, slider and zoom buttons share the geometry; Reset restores centre cover-fit. Choosing another image replaces only the pending draft, native picker cancellation retains it, and Cancel/Escape discard it without modifying the saved page or folding the flap. Save renders precisely the rounded crop shown in the preview.

### J-Flap album accent (ticket 09)

`AlbumCustom.accent` is an optional validated lowercase `#rrggbb` explicit choice in `rack.json`. Absence means automatic: main samples the effective cover (including Album Edit overrides and track artwork), using a cached 96×96 nativeImage bitmap converted from premultiplied BGRA to RGBA. The pure `shared/jFlapAccent.ts` module samples every fourth pixel, quantizes to 3 bits/channel, ranks by population × (.25 + saturation), penalizes very dark/light buckets, separates raw RGB candidates by more than 70, and tones up to five swatches to saturation .45–.8 and lightness .58–.7. Numeric bucket keys resolve ties. Transparent and achromatic samples are excluded; a missing/unusable cover yields `#42c3e6`.

`jflap:get` / `jflap:changed` include `accent`, `coverSwatches` and `accentAutomatic` for both album and flap renderers; the same accent supplies page borders and all active-tab underlines. The typed `saveJFlapAccent({dir, revision, colour})` invokes `jflap:saveAccent`, restricted to the J-Flap main frame, open eligible session and current album/revision. `colour` is a six-digit hex colour, or null to return to automatic. Main atomically persists just this field before publishing, preserving pages, cover, spine customization, design and resume. An accent save does not invalidate page editor drafts. Album Edit preserves accent through its existing field-scoped save. The palette follows the supplied mockup's cover swatches, eight presets and custom colour, with an automatic reset action; outside click dismisses it, and Escape dismisses it and returns focus to its button without folding the flap. Folding, shading and retargeting discard the popover.

### Synchronized tagged lyrics (ticket 12)

`player_core::lyrics::read_lyrics` classifies bounded normalized tag candidates as plain or embedded LRC. Timed candidates precede plain candidates, then keep ticket 11's scope/description/language/revision/order ranking. The bounded integer parser applies global offsets once, stable-sorts cues, merges distinct equal-time text and retains blank instrumental cues. The sidecar maps the pure core enum to the existing v1 timed payload after successful load; no new IPC or real-time work is introduced. SYLT remains unsupported per the spike. Exact syntax, fallback and resource bounds are in PROTOCOL.md.

The album's `SyncedLyrics` view mounts per path/loadId, selects the last cue at or before `useEngine().positionMs`, and recomputes on both state and position events. It has no clock or optimistic seek state. The pure node-tested `syncedLyrics.ts` module contains current-line/follow rules and the same bounded LRC subset for a plain-tag payload from an older sidecar. Current sidecars deliver already-resolved timed cues without reparsing or reapplying offsets. Plain text with no usable timing keeps its original presentation.

Current text is enlarged, past text dimmed, and the scroll region retains the reference's fade edges and padding. Following scrolls the active cue to centre and respects reduced motion; ResizeObserver recentres after geometry changes. Wheel, touch, scrollbar pointer and scroll keys suspend follow and reveal the Follow pill. Scroll events themselves never suspend follow, so programmatic centring cannot disable it. Follow or a line click resumes centring. Line clicks send the cue's effective timestamp through the existing album command path and await an engine event. The engine may acknowledge a packet-boundary position before the requested cue, especially while paused; selection follows that actual position until playback advances. The J-Flap still cannot send engine commands.

### Album lyrics editing (task 2.2)

The Album renderer holds a disposable lyrics draft, keyed by track path/load ID. Typed preload methods `pickLyricsFile()` and `saveLyrics(text)` invoke `lyrics:pick` / `lyrics:save`, authorized only for the Album window's main frame. Main chooses the current song from cached engine state, derives its basename plus `.lrc` (existing `parseLrc` detects timing) or `.txt`, and never accepts a destination path from the renderer. The picker uses `pickerDir` for the current song folder, filters `.lrc`/`.txt`, and returns bounded UTF-8 text without writing it. Save strips BOM, validates text and the 256 KiB limit, writes an exclusive temporary file in the song folder, syncs, then renames atomically; cleanup also runs on failure. Canonical target symlinks are rejected. Read-only errors stay in the editor with the draft intact.

Main's sidecar wrapper asynchronously merges `.lrc` > `.txt` > embedded tags into the existing lyrics event and cache. Revision and path/load-ID guards discard stale reads and prevent completed saves from publishing into a different load. Successful saves immediately publish to all windows and replay after renderer reloads; future song loads reread the files. Audio tags, Rust protocol and real-time audio threads are unchanged. Saving plain text while an `.lrc` exists reports an error rather than silently creating a lower-priority file; editing timed lyrics prefills timestamped lines. The existing childless Lock drag layer is preserved and lyrics controls/textarea opt out of dragging.
