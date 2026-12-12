//! engine-sidecar: NDJSON over stdin (commands) / stdout (events) around `Player`.
//!
//! Threading model:
//! - input thread: reads stdin lines (raw bytes, length-capped) and sends each line, bad
//!   input reason, or EOF to the main thread over one mpsc channel (`Input`).
//! - main thread: `recv()`s that channel, parses commands, drives the `Player` (it stays
//!   single-owner here), turns every `Err` into an `error` event, and owns the album
//!   playlist, including auto-advance when the forwarder reports `Input::Ended`.
//! - forwarder thread (one per Player): converts `PlayerEvent`s to wire events and also
//!   posts `Input::Ended` into the main channel so the main thread can advance.
//! - writer thread: the only code that touches stdout; it drains one mpsc channel,
//!   writing and flushing one line per event so lines never interleave.
//!
//! Only a real EOF or IO error on stdin ends the loop: the player is dropped, the writer
//! is told to quit after flushing everything queued, and the process exits 0.
//! Bad input (invalid UTF-8, over-long lines, bad JSON) never exits. stderr is logs only.

mod protocol;

use std::collections::HashMap;
use std::io::{self, BufRead, Write};
use std::panic::{AssertUnwindSafe, catch_unwind};
use std::path::{Path, PathBuf};
use std::sync::mpsc::{self, Sender};
use std::thread;
use std::time::{SystemTime, UNIX_EPOCH};

use player_core::{Cover, Decoder, ErrorCode, Playlist, Player, PlayerError, PlayerEvent, Status, scan_album, scan_paths, track_cover};
use protocol::{Command, Event, WireAlbum, WireErrorCode, cover_url, parse_command};

const MAX_LINE_BYTES: usize = 1024 * 1024;

enum Out {
    Event(Event),
    Quit,
}

#[derive(Debug, PartialEq, Eq)]
enum Read {
    Eof,
    Line,
    TooLong,
}

/// Read one line into `buf` (without the newline). Lines over `cap` bytes are
/// skipped up to the next `\\n` and reported as `TooLong`. Only a zero-byte read
/// is `Eof`; a final line lacking a newline is still returned as a line.
fn read_line_capped<R: BufRead>(r: &mut R, buf: &mut Vec<u8>, cap: usize) -> io::Result<Read> {
    buf.clear();
    let (mut seen, mut too_long) = (false, false);
    loop {
        let chunk = match r.fill_buf() {
            Ok(c) => c,
            Err(e) if e.kind() == io::ErrorKind::Interrupted => continue,
            Err(e) => return Err(e),
        };
        if chunk.is_empty() {
            return Ok(if !seen {
                Read::Eof
            } else if too_long {
                Read::TooLong
            } else {
                Read::Line
            });
        }
        seen = true;
        let nl = chunk.iter().position(|&b| b == b'\n');
        let take = nl.unwrap_or(chunk.len());
        if !too_long {
            buf.extend_from_slice(&chunk[..take]);
            if buf.len() > cap {
                too_long = true;
                buf.clear();
            }
        }
        r.consume(take + usize::from(nl.is_some()));
        if nl.is_some() {
            return Ok(if too_long { Read::TooLong } else { Read::Line });
        }
    }
}

fn log_bad_line(reason: &str, line: &str) {
    let snippet: String = line.chars().take(200).collect();
    eprintln!("engine-sidecar: bad message ({reason}): {snippet}");
}

/// Everything the main thread reacts to.
enum Input {
    Line(String),
    /// Unusable input (too long, invalid UTF-8); the reason goes out as `bad_message`.
    Bad(String),
    Eof,
    /// The player finished a track (may be stale; see `on_ended`).
    /// Carries the generation of the track that ended.
    Ended(u64),
    /// A `position` tick went out; time to send `levels`.
    Tick,
}

fn spawn_reader(tx: Sender<Input>) {
    thread::spawn(move || {
        let stdin = io::stdin();
        let mut stdin = stdin.lock();
        let mut buf = Vec::new();
        loop {
            let msg = match read_line_capped(&mut stdin, &mut buf, MAX_LINE_BYTES) {
                Ok(Read::Eof) | Err(_) => Input::Eof,
                Ok(Read::TooLong) => {
                    eprintln!("engine-sidecar: line too long, skipped");
                    Input::Bad("line too long".into())
                }
                Ok(Read::Line) => match std::str::from_utf8(&buf) {
                    Ok(l) if l.trim().is_empty() => continue,
                    Ok(l) => Input::Line(l.to_owned()),
                    Err(_) => {
                        eprintln!("engine-sidecar: bad message (invalid UTF-8)");
                        Input::Bad("line is not valid UTF-8".into())
                    }
                },
            };
            let eof = matches!(msg, Input::Eof);
            if tx.send(msg).is_err() || eof {
                break;
            }
        }
    });
}

fn spawn_forwarder(events: mpsc::Receiver<PlayerEvent>, tx: Sender<Out>, input: Sender<Input>) {
    thread::spawn(move || {
        for ev in events {
            // Levels live on the main thread's Player, so ticks are relayed there.
            let follow = match ev {
                PlayerEvent::Ended { generation } => Some(Input::Ended(generation)),
                PlayerEvent::Position { .. } => Some(Input::Tick),
                _ => None,
            };
            if tx.send(Out::Event(ev.into())).is_err() {
                break;
            }
            if let Some(i) = follow {
                let _ = input.send(i);
            }
        }
    });
}

/// Send `artwork` only when the cover differs from the last one sent.
fn publish_art(art: &mut Option<Cover>, cover: Option<Cover>, send: &dyn Fn(Event)) {
    if *art != cover {
        send(Event::Artwork { cover: cover.as_ref().map(cover_url) });
        *art = cover;
    }
}

/// Shared by loads and unloads so lyric identities never repeat.
fn next_load_id() -> u64 {
    static LOAD_ID: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);
    LOAD_ID.fetch_add(1, std::sync::atomic::Ordering::Relaxed) + 1
}

/// Load a track, then publish its art (file's own, else the album's) before playing.
/// A failed load counts as no art.
fn load_track(
    player: &mut Player,
    path: &Path,
    album_cover: Option<&Cover>,
    art: &mut Option<Cover>,
    send: &dyn Fn(Event),
    play: bool,
    opened: Option<Decoder>,
) -> Result<(), PlayerError> {
    // All track-loading paths (single file, album navigation and repeat) share this reset.
    // Separate from Player's audio generation: failed loads also invalidate lyric work.
    let load_id = next_load_id();
    send(Event::Lyrics { path: path.to_string_lossy().into_owned(), load_id, lyrics: protocol::WireLyrics::None });
    let r = match opened {
        Some(d) => player.load_decoder(d),
        None => player.load(path),
    };
    let cover = if r.is_ok() { track_cover(path).or_else(|| album_cover.cloned()) } else { None };
    publish_art(art, cover, send);
    start_and_probe(
        || {
            r?;
            if play { player.play() } else { Ok(()) }
        },
        || {
            // Optional probing runs after starting audio, never on the decoder/output callback.
            // Tags do not require output hardware; publish them before propagating load errors.
            let lyrics = catch_unwind(AssertUnwindSafe(|| player_core::lyrics::read_lyrics(path)));
            match lyrics {
                Ok(Some(lyrics)) => {
                    let lyrics = match lyrics {
                        player_core::lyrics::Lyrics::Plain(text) => protocol::WireLyrics::Plain { text },
                        player_core::lyrics::Lyrics::Timed(cues) => protocol::WireLyrics::Timed { cues: cues.into_iter().map(|c| protocol::WireLyricCue { position_ms: c.position_ms, text: c.text }).collect() },
                    };
                    send(Event::Lyrics { path: path.to_string_lossy().into_owned(), load_id, lyrics });
                },
                Err(_) => eprintln!("engine-sidecar: optional lyrics metadata failed"),
                Ok(None) => {}
            }
        },
    )
}

/// Even failed loads/starts can have readable tags, but optional probing must never delay play.
fn start_and_probe(start: impl FnOnce() -> Result<(), PlayerError>, probe: impl FnOnce()) -> Result<(), PlayerError> {
    let result = start();
    probe();
    result
}

fn invalid_state(msg: &str) -> PlayerError {
    PlayerError::new(ErrorCode::InvalidState, msg)
}

/// A stale `Ended` (older generation) or one for a track the user already replaced must not advance.
fn should_advance(
    ended_gen: u64,
    current_gen: u64,
    status: Status,
    track: Option<&Path>,
    playlist_current: Option<&Path>,
) -> bool {
    ended_gen == current_gen && status == Status::Stopped && track == playlist_current
}

/// Playback options the engine owns (volume lives in the Player).
#[derive(Default)]
struct Opts {
    looped: bool,
    shuffle: bool,
}

fn options_event(player: &Player, opts: &Opts) -> Event {
    Event::Options { volume: player.volume(), boost_db: player.boost_db(), looped: opts.looped, shuffle: opts.shuffle }
}

/// Shuffle seed from the clock, spread so close timestamps give unrelated orders.
fn seed() -> u64 {
    let n = SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |d| d.as_nanos() as u64);
    (n ^ (n >> 31)).wrapping_mul(0x9E37_79B9_7F4A_7C15)
}

/// What to do once a track ended. `next` is the replay target (Loop Song) or the album's next track.
#[derive(Debug, PartialEq)]
enum EndAction {
    Load(PathBuf),
    /// Last track with Loop Song off: stay stopped and sound like pressing Stop.
    StopWithSound,
}

/// `track` is the one that ended; `playlist_next` is the album's next track (None for a single file).
fn end_action(looped: bool, track: Option<&Path>, playlist_next: Option<PathBuf>) -> EndAction {
    let next = if looped { track.map(Path::to_path_buf) } else { playlist_next };
    next.map_or(EndAction::StopWithSound, EndAction::Load)
}

/// On a track end: replay it (Loop Song) or auto-advance the album. An `Ended` can be queued
/// while the user already picked another track, so only act if the player is stopped on
/// the track that ended (the playlist's current one, for an album).
fn on_ended(
    player: &mut Player,
    ended_gen: u64,
    playlist: &mut Option<Playlist>,
    opts: &Opts,
    art: &mut Option<Cover>,
    send: &dyn Fn(Event),
) -> Result<(), PlayerError> {
    let snap = player.snapshot();
    let track = snap.track.as_ref().map(|t| t.path.as_path());
    let cur = match playlist.as_ref() {
        Some(pl) => pl.current().map(|i| pl.album().tracks[i].path.as_path()),
        None => track, // single file: replay or stop with sound below
    };
    if !should_advance(ended_gen, player.generation(), snap.status, track, cur) {
        return Ok(());
    }
    let cover = playlist.as_ref().and_then(|pl| pl.album().cover.clone());
    // Only advance the album when not looping, so Loop Song never moves its cursor.
    let playlist_next = if opts.looped {
        None
    } else {
        playlist.as_mut().and_then(|pl| pl.advance().map(Path::to_path_buf))
    };
    match end_action(opts.looped, track, playlist_next) {
        EndAction::Load(p) => load_track(player, &p, cover.as_ref(), art, send, true, None),
        EndAction::StopWithSound => {
            // The clip may not be loaded (tests, missing asset): that is not an error.
            if let Err(e) = player.play_sound("stop") {
                eprintln!("engine-sidecar: end-of-playlist sound not played: {}", e.message);
            }
            Ok(())
        }
    }
}

fn panic_message(p: &(dyn std::any::Any + Send)) -> String {
    p.downcast_ref::<&str>()
        .map(|s| s.to_string())
        .or_else(|| p.downcast_ref::<String>().cloned())
        .unwrap_or_else(|| "unknown".into())
}

/// Install a scanned playlist (album or path list), announce it, then load track `index`
/// (out of range: track 0), reshuffling from it when Shuffle is on.
#[allow(clippy::too_many_arguments)]
fn start_playlist(
    player: &mut Player,
    playlist: &mut Option<Playlist>,
    opts: &Opts,
    art: &mut Option<Cover>,
    send: &dyn Fn(Event),
    mut pl: Playlist,
    index: usize,
    play: bool,
    skipped: Vec<String>,
    keep_playing: bool,
) -> Result<(), PlayerError> {
    let index = if index < pl.album().tracks.len() { index } else { 0 };
    let first = if opts.shuffle {
        pl.reshuffle_from(index, seed());
        pl.current().map(|i| pl.album().tracks[i].path.clone())
    } else {
        pl.select(index).map(Path::to_path_buf)
    };
    // An edit can change the cursor without changing the loaded track. Do not open a
    // decoder or call load_track here: even reloading the same path interrupts audio.
    if keep_playing && first.as_deref().is_some_and(|p| player.snapshot().track.as_ref().is_some_and(|t| t.path == p)) {
        send(Event::Playlist { album: Some(WireAlbum::from(pl.album())), skipped });
        *playlist = Some(pl);
        return Ok(());
    }
    // A first track whose decoder cannot start must not replace the old playlist, so it is
    // opened before anything is announced and that same decoder is loaded: a second open
    // could meet a swapped file (output and play errors can still follow).
    let opened = first.as_deref().map(Decoder::open).transpose()?;
    send(Event::Playlist { album: Some(WireAlbum::from(pl.album())), skipped });
    let cover = pl.album().cover.clone();
    *playlist = Some(pl);
    match first {
        Some(p) => load_track(player, &p, cover.as_ref(), art, send, play, opened),
        None => Ok(()),
    }
}

/// `sounds` remembers every key sound loaded successfully (name -> path) so the
/// main loop can reload them into a fresh Player after a panic reset.
/// One unit of main-loop work after input parsing.
enum Work {
    Cmd(Command),
    Ended(u64),
}

fn dispatch(
    player: &mut Player,
    sounds: &mut HashMap<String, String>,
    playlist: &mut Option<Playlist>,
    opts: &mut Opts,
    art: &mut Option<Cover>,
    send: &dyn Fn(Event),
    cmd: Command,
) -> Result<(), PlayerError> {
    match cmd {
        Command::Load { path } => {
            if playlist.take().is_some() {
                send(Event::Playlist { album: None, skipped: vec![] });
            }
            load_track(player, Path::new(&path), None, art, send, false, None)
        }
        // Scanning blocks this thread briefly (tags, durations); acceptable for one album.
        Command::LoadAlbum { path, index, play } => {
            let pl = Playlist::new(scan_album(Path::new(&path))?);
            start_playlist(player, playlist, opts, art, send, pl, index, play, vec![], false)
        }
        // Scanning happens before anything changes, so a failure leaves the player as it was.
        Command::LoadPaths { paths, index, play, keep_playing } => {
            let paths: Vec<PathBuf> = paths.into_iter().map(PathBuf::from).collect();
            let list = scan_paths(&paths, index)?;
            // Only the explicitly selected input entry can opt in, never a fallback
            // chosen after skipping an unreadable entry or an out-of-range index.
            let keep_playing = keep_playing && paths.get(index) == list.album.tracks.get(list.start).map(|t| &t.path);
            let skipped = list.skipped.iter().map(|p| p.to_string_lossy().into_owned()).collect();
            start_playlist(player, playlist, opts, art, send, Playlist::new(list.album), list.start, play, skipped, keep_playing)
        }
        Command::ScanAlbum { path } => {
            let album = scan_album(Path::new(&path)).ok().map(|a| WireAlbum::from(&a));
            send(Event::AlbumInfo { path, album });
            Ok(())
        }
        Command::ScanPaths { paths } => {
            let input: Vec<PathBuf> = paths.iter().map(PathBuf::from).collect();
            let (tracks, skipped) = match scan_paths(&input, 0) {
                Ok(list) => (
                    WireAlbum::from(&list.album).tracks,
                    list.skipped.iter().map(|p| p.to_string_lossy().into_owned()).collect(),
                ),
                // An empty/all-skipped scan still has a successful read-only reply.
                Err(e) if e.code == ErrorCode::UnsupportedFormat => (vec![], paths.clone()),
                Err(e) => return Err(e),
            };
            send(Event::PathsInfo { paths, tracks, skipped });
            Ok(())
        }
        Command::PlayIndex { index } => {
            let pl = playlist.as_mut().ok_or_else(|| invalid_state("no album loaded"))?;
            let path = pl.select(index).map(Path::to_path_buf).ok_or_else(|| invalid_state("track index out of range"))?;
            let cover = pl.album().cover.clone();
            load_track(player, &path, cover.as_ref(), art, send, true, None)
        }
        // `previous` on the first track returns that track; reloading it restarts from 0.
        Command::Next | Command::Previous => {
            let Some(pl) = playlist.as_mut() else { return Ok(()) };
            let to = if matches!(cmd, Command::Next) { pl.next() } else { pl.previous() };
            let Some(path) = to.map(Path::to_path_buf) else { return Ok(()) };
            let cover = pl.album().cover.clone();
            load_track(player, &path, cover.as_ref(), art, send, true, None)
        }
        Command::SetVolume { volume } => {
            player.set_volume(volume as f32);
            send(options_event(player, opts));
            Ok(())
        }
        Command::SetSoundVolume { volume } => {
            player.set_sound_volume(volume as f32);
            Ok(())
        }
        Command::SetBoost { boost_db } => {
            player.set_boost_db(boost_db as f32);
            send(options_event(player, opts));
            Ok(())
        }
        Command::SetLoop { on } => {
            opts.looped = on;
            send(options_event(player, opts));
            Ok(())
        }
        Command::SetShuffle { on } => {
            opts.shuffle = on;
            if let Some(pl) = playlist.as_mut() {
                pl.set_shuffle(on, seed());
            }
            send(options_event(player, opts));
            Ok(())
        }
        Command::Play => player.play(),
        Command::Pause => player.pause(),
        Command::Stop => player.stop(),
        Command::Unload => {
            if playlist.take().is_some() {
                send(Event::Playlist { album: None, skipped: vec![] });
            }
            player.unload()?;
            // Lyrics and artwork belong to the dropped track.
            let load_id = next_load_id();
            send(Event::Lyrics { path: String::new(), load_id, lyrics: protocol::WireLyrics::None });
            publish_art(art, None, send);
            Ok(())
        }
        Command::Seek { position_ms } => {
            player.seek(position_ms);
            Ok(())
        }
        Command::SeekRelative { delta_ms } => {
            player.seek_relative(delta_ms);
            Ok(())
        }
        // Key sounds are cosmetic: failures are logged, never sent as error events.
        Command::LoadSound { name, path } => {
            match player.load_sound(&name, Path::new(&path)) {
                Ok(()) => {
                    sounds.insert(name, path);
                }
                Err(e) => eprintln!("engine-sidecar: sound {name:?} not loaded: {}", e.message),
            }
            Ok(())
        }
        Command::PlaySound { name, looped } => {
            let r = if looped {
                player.loop_sound(&name)
            } else {
                player.play_sound(&name)
            };
            if let Err(e) = r {
                eprintln!("engine-sidecar: sound {name:?} not played: {}", e.message);
            }
            Ok(())
        }
        Command::StopSound { name } => {
            if let Err(e) = player.stop_sound(&name) {
                eprintln!("engine-sidecar: sound {name:?} not stopped: {}", e.message);
            }
            Ok(())
        }
    }
}

fn main() {
    let (mut player, player_events) = Player::new();
    let (tx, rx) = mpsc::channel::<Out>();
    let mut sounds: HashMap<String, String> = HashMap::new();

    let writer = thread::spawn(move || {
        let stdout = io::stdout();
        let mut out = stdout.lock();
        while let Ok(Out::Event(ev)) = rx.recv() {
            let line = ev.to_line();
            if writeln!(out, "{line}").and_then(|_| out.flush()).is_err() {
                break; // stdout closed; nothing more to do
            }
        }
    });

    let send = |ev: Event| {
        let _ = tx.send(Out::Event(ev));
    };

    let mut opts = Opts::default();
    send(player.snapshot().into());
    send(options_event(&player, &opts));
    let (itx, irx) = mpsc::channel::<Input>();
    spawn_forwarder(player_events, tx.clone(), itx.clone());
    spawn_reader(itx.clone());
    let mut playlist: Option<Playlist> = None;
    let mut art: Option<Cover> = None;

    while let Ok(input) = irx.recv() {
        let work = match input {
            Input::Eof => break,
            Input::Bad(reason) => {
                send(Event::bad_message(reason));
                continue;
            }
            Input::Line(line) => match parse_command(&line) {
                Ok(c) => Work::Cmd(c),
                Err(reason) => {
                    log_bad_line(&reason, &line);
                    send(Event::bad_message(reason));
                    continue;
                }
            },
            Input::Ended(g) => Work::Ended(g),
            Input::Tick => {
                if player.snapshot().status == Status::Playing
                    && let Some(l) = player.levels()
                {
                    send(l.into());
                }
                continue;
            }
        };
        let outcome = catch_unwind(AssertUnwindSafe(|| match work {
            Work::Cmd(cmd) => dispatch(&mut player, &mut sounds, &mut playlist, &mut opts, &mut art, &send, cmd),
            Work::Ended(g) => on_ended(&mut player, g, &mut playlist, &opts, &mut art, &send),
        }));
        match outcome {
            Ok(Ok(())) => {}
            Ok(Err(e)) => send(e.into()),
            Err(p) => {
                send(Event::Error {
                    code: WireErrorCode::Internal,
                    message: format!("engine panic: {}", panic_message(&*p)),
                });
                if playlist.take().is_some() {
                    send(Event::Playlist { album: None, skipped: vec![] });
                }
                publish_art(&mut art, None, &send);
                // The player may be left half-updated (locks, streams), so discard it
                // and start fresh rather than trust it; announce the fresh state.
                let volume = player.volume();
                let sound_volume = player.sound_volume();
                let boost = player.boost_db();
                let old = std::mem::replace(&mut player, {
                    let (p, ev) = Player::new();
                    spawn_forwarder(ev, tx.clone(), itx.clone());
                    p
                });
                let _ = catch_unwind(AssertUnwindSafe(move || drop(old)));
                // main sends loadSound only once per process start, so the fresh player
                // must get the remembered key sounds back here. Logged only, never sent
                // as events; wrapped so a panic here cannot kill the sidecar.
                let _ = catch_unwind(AssertUnwindSafe(|| {
                    for (name, path) in &sounds {
                        if let Err(e) = player.load_sound(name, Path::new(path)) {
                            eprintln!("engine-sidecar: sound {name:?} not loaded: {}", e.message);
                        }
                    }
                }));
                player.set_volume(volume);
                player.set_sound_volume(sound_volume);
                player.set_boost_db(boost);
                send(player.snapshot().into());
            }
        }
    }

    let _ = catch_unwind(AssertUnwindSafe(move || drop(player)));
    let _ = tx.send(Out::Quit);
    let _ = writer.join();
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Cursor;

    #[test]
    fn playback_starts_before_optional_lyrics_probe() {
        let started = std::cell::Cell::new(false);
        start_and_probe(
            || { started.set(true); Ok(()) },
            || assert!(started.get(), "lyrics probing must not delay play"),
        ).unwrap();
    }

    #[test]
    fn failed_play_still_probes_metadata_and_preserves_the_error() {
        let probed = std::cell::Cell::new(false);
        let result = start_and_probe(
            || Err(invalid_state("play failed")),
            || probed.set(true),
        );
        assert!(probed.get());
        assert_eq!(result.unwrap_err().message, "play failed");
    }

    #[test]
    fn should_advance_only_for_current_generation_and_track() {
        let a = Path::new("a.flac");
        let b = Path::new("b.flac");
        assert!(should_advance(3, 3, Status::Stopped, Some(a), Some(a)));
        assert!(!should_advance(2, 3, Status::Stopped, Some(a), Some(a)));
        assert!(!should_advance(3, 3, Status::Playing, Some(a), Some(a)));
        assert!(!should_advance(3, 3, Status::Stopped, Some(a), Some(b)));
        assert!(!should_advance(3, 3, Status::Stopped, None, Some(a)));
    }

    #[test]
    fn end_action_plays_stop_sound_only_after_the_last_track() {
        let a = PathBuf::from("a.flac");
        let b = PathBuf::from("b.flac");
        // album: middle track advances, last track stops with sound
        assert_eq!(end_action(false, Some(&a), Some(b.clone())), EndAction::Load(b));
        assert_eq!(end_action(false, Some(&a), None), EndAction::StopWithSound);
        // single file (no playlist): stop with sound, or replay when looped
        assert_eq!(end_action(false, Some(&a), None), EndAction::StopWithSound);
        assert_eq!(end_action(true, Some(&a), None), EndAction::Load(a));
    }

    fn read_all(input: &[u8], cap: usize) -> Vec<(Read, Vec<u8>)> {
        let mut r = Cursor::new(input.to_vec());
        let mut buf = Vec::new();
        let mut out = Vec::new();
        loop {
            let l = read_line_capped(&mut r, &mut buf, cap).unwrap();
            if l == Read::Eof {
                return out;
            }
            out.push((l, buf.clone()));
        }
    }

    #[test]
    fn splits_lines_and_handles_missing_final_newline() {
        let got = read_all(b"ab\n\ncd", 10);
        assert_eq!(got, vec![(Read::Line, b"ab".to_vec()), (Read::Line, vec![]), (Read::Line, b"cd".to_vec())]);
    }

    #[test]
    fn invalid_utf8_is_still_a_line() {
        assert_eq!(read_all(&[0xff, 0xfe, b'\n'], 10), vec![(Read::Line, vec![0xff, 0xfe])]);
    }

    #[test]
    fn long_line_is_skipped_then_reading_continues() {
        let got = read_all(b"0123456789abc\nok\n", 5);
        assert_eq!(got[0].0, Read::TooLong);
        assert_eq!(got[1], (Read::Line, b"ok".to_vec()));
        assert_eq!(got.len(), 2);
    }
}
