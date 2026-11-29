//! Album folder scanning (tags, order, cover art) and the pure playlist queue.

use std::fs::{self, File};
use std::io::Read;
use std::path::{Path, PathBuf};

use symphonia::core::formats::probe::Hint;
use symphonia::core::formats::{FormatOptions, TrackType};
use symphonia::core::io::MediaSourceStream;
use symphonia::core::meta::{
    MetadataContainer, MetadataOptions, RawValue, StandardTag, StandardVisualKey, Visual,
};

use crate::error::{ErrorCode, PlayerError};

const AUDIO_EXTS: [&str; 7] = ["flac", "wav", "mp3", "m4a", "aac", "ogg", "oga"];
const COVER_STEMS: [&str; 4] = ["cover", "folder", "front", "album"];
const MAX_COVER_BYTES: usize = 8 * 1024 * 1024;
/// Upper bound on a `scan_paths` list; it arrives over IPC, so it must be bounded.
pub const MAX_PATHS: usize = 10_000;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Cover {
    pub mime: String,
    pub data: Vec<u8>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AlbumTrack {
    pub path: PathBuf,
    pub title: String,
    pub artist: Option<String>,
    pub track_no: Option<u32>,
    pub disc_no: Option<u32>,
    pub duration_ms: Option<u64>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Album {
    pub dir: PathBuf,
    pub title: Option<String>,
    pub artist: Option<String>,
    pub year: Option<String>,
    pub cover: Option<Cover>,
    pub tracks: Vec<AlbumTrack>,
}

/// Tags read from one file, before they are merged into the album.
struct Scanned {
    track: AlbumTrack,
    album: Option<String>,
    album_artist: Option<String>,
    year: Option<String>,
    /// (is front cover, cover)
    cover: Option<(bool, Cover)>,
}

/// Accepts "3" and "3/12".
fn parse_no(s: &str) -> Option<u32> {
    s.split('/').next()?.trim().parse().ok()
}

fn first_year(s: &str) -> Option<String> {
    let y: String = s.trim().chars().take(4).collect();
    (y.len() == 4 && y.bytes().all(|b| b.is_ascii_digit())).then_some(y)
}

fn nonempty(s: &str) -> Option<String> {
    let s = s.trim();
    (!s.is_empty()).then(|| s.to_string())
}

/// Number from a standard tag, else from the raw tag (ID3 "TRCK" may hold "3/12").
fn number(
    m: &MetadataContainer,
    raw_keys: [&str; 2],
    std: impl Fn(&StandardTag) -> Option<u64>,
) -> Option<u32> {
    m.tags.iter().find_map(|t| {
        if let Some(n) = t.std.as_ref().and_then(&std) {
            return u32::try_from(n).ok();
        }
        match &t.raw.value {
            RawValue::String(s) if raw_keys.iter().any(|k| t.raw.key.eq_ignore_ascii_case(k)) => {
                parse_no(s)
            }
            _ => None,
        }
    })
}

fn sniff_mime(data: &[u8]) -> &'static str {
    if data.starts_with(b"\x89PNG") { "image/png" } else { "image/jpeg" }
}

/// `O_NONBLOCK` per platform (no libc dependency). Elsewhere `open_regular` checks before opening.
#[cfg(all(
    any(target_os = "linux", target_os = "android"),
    not(any(target_arch = "mips", target_arch = "mips64", target_arch = "sparc", target_arch = "sparc64"))
))]
const O_NONBLOCK: Option<i32> = Some(0o4000);
#[cfg(any(target_vendor = "apple", target_os = "freebsd", target_os = "netbsd", target_os = "openbsd", target_os = "dragonfly"))]
const O_NONBLOCK: Option<i32> = Some(0x4);
#[cfg(not(any(
    all(
        any(target_os = "linux", target_os = "android"),
        not(any(target_arch = "mips", target_arch = "mips64", target_arch = "sparc", target_arch = "sparc64"))
    ),
    target_vendor = "apple", target_os = "freebsd", target_os = "netbsd", target_os = "openbsd", target_os = "dragonfly"
)))]
const O_NONBLOCK: Option<i32> = None;

/// Opens `path` for reading only if it is a regular file. A path checked first and opened
/// later can be swapped for a FIFO, whose blocking open would hang the engine, so the open
/// is non-blocking and the type check runs on the opened handle, which callers then read.
pub(crate) fn open_regular(path: &Path) -> std::io::Result<File> {
    let not_regular = || std::io::Error::new(std::io::ErrorKind::InvalidInput, "not a regular file");
    let mut opts = fs::OpenOptions::new();
    opts.read(true);
    match O_NONBLOCK {
        #[cfg(unix)]
        Some(flag) => {
            use std::os::unix::fs::OpenOptionsExt;
            opts.custom_flags(flag);
        }
        // shortcut: check-then-open still races here; only platforms without a known flag.
        _ => {
            if !fs::metadata(path)?.is_file() {
                return Err(not_regular());
            }
        }
    }
    let file = opts.open(path)?;
    if file.metadata()?.is_file() { Ok(file) } else { Err(not_regular()) }
}

fn scan_file(dir: &Path, name: &str) -> Option<Scanned> {
    let path = dir.join(name);
    let mss = MediaSourceStream::new(Box::new(open_regular(&path).ok()?), Default::default());
    let mut hint = Hint::new();
    if let Some(ext) = path.extension().and_then(|e| e.to_str()) {
        hint.with_extension(ext);
    }
    let mut format = symphonia::default::get_probe()
        .probe(&hint, mss, FormatOptions::default(), MetadataOptions::default())
        .ok()?;
    let track = format.default_track(TrackType::Audio)?;
    let rate = track.codec_params.as_ref()?.audio()?.sample_rate.filter(|r| *r > 0);
    // Frame count only; audio is never decoded here.
    let duration_ms = track.num_frames.zip(rate).map(|(n, r)| n.saturating_mul(1000) / u64::from(r));

    let stem = path.file_stem().map(|s| s.to_string_lossy().into_owned()).unwrap_or_default();
    let mut s = Scanned {
        track: AlbumTrack {
            path,
            title: stem,
            artist: None,
            track_no: None,
            disc_no: None,
            duration_ms,
        },
        album: None,
        album_artist: None,
        year: None,
        cover: None,
    };
    // Probe-time metadata (ID3, leading tags) is attached to the reader's metadata log.
    if let Some(rev) = format.metadata().skip_to_latest() {
        let m = &rev.media;
        let (mut title, mut artist) = (None, None);
        for t in &m.tags {
            match &t.std {
                Some(StandardTag::TrackTitle(v)) => title = title.or_else(|| nonempty(v)),
                Some(StandardTag::Artist(v)) => artist = artist.or_else(|| nonempty(v)),
                Some(StandardTag::Album(v)) => s.album = s.album.take().or_else(|| nonempty(v)),
                Some(StandardTag::AlbumArtist(v)) => {
                    s.album_artist = s.album_artist.take().or_else(|| nonempty(v))
                }
                Some(
                    StandardTag::ReleaseDate(v)
                    | StandardTag::RecordingDate(v)
                    | StandardTag::OriginalReleaseDate(v),
                ) => s.year = s.year.take().or_else(|| first_year(v)),
                Some(
                    StandardTag::ReleaseYear(y)
                    | StandardTag::RecordingYear(y)
                    | StandardTag::OriginalReleaseYear(y),
                ) => s.year = s.year.take().or_else(|| Some(y.to_string())),
                _ => {}
            }
        }
        if let Some(t) = title {
            s.track.title = t;
        }
        s.track.artist = artist;
        s.track.track_no = number(m, ["TRCK", "TRACKNUMBER"], |t| match t {
            StandardTag::TrackNumber(n) => Some(*n),
            _ => None,
        });
        s.track.disc_no = number(m, ["TPOS", "DISCNUMBER"], |t| match t {
            StandardTag::DiscNumber(n) => Some(*n),
            _ => None,
        });
        let usable = |v: &&Visual| !v.data.is_empty() && v.data.len() <= MAX_COVER_BYTES;
        let v = m
            .visuals
            .iter()
            .filter(usable)
            .find(|v| v.usage == Some(StandardVisualKey::FrontCover))
            .map(|v| (true, v))
            .or_else(|| m.visuals.iter().find(usable).map(|v| (false, v)));
        s.cover = v.map(|(front, v)| {
            let mime = v.media_type.clone().unwrap_or_else(|| sniff_mime(&v.data).into());
            (front, Cover { mime, data: v.data.to_vec() })
        });
    }
    Some(s)
}

fn folder_cover(dir: &Path, names: &[String]) -> Option<Cover> {
    names.iter().find_map(|n| {
        let p = Path::new(n);
        let stem = p.file_stem()?.to_str()?.to_ascii_lowercase();
        let mime = match p.extension()?.to_str()?.to_ascii_lowercase().as_str() {
            "jpg" | "jpeg" => "image/jpeg",
            "png" => "image/png",
            _ => return None,
        };
        if !COVER_STEMS.contains(&stem.as_str()) {
            return None;
        }
        let file = open_regular(&dir.join(n)).ok()?;
        if file.metadata().ok()?.len() > MAX_COVER_BYTES as u64 {
            return None;
        }
        let mut data = Vec::new();
        file.take(MAX_COVER_BYTES as u64 + 1).read_to_end(&mut data).ok()?;
        (data.len() <= MAX_COVER_BYTES).then(|| Cover { mime: mime.into(), data })
    })
}

/// Visible file names in `dir`, sorted so tie-breaks are deterministic.
/// Non-UTF-8 names are skipped.
fn dir_names(dir: &Path) -> std::io::Result<Vec<String>> {
    let mut names: Vec<String> = fs::read_dir(dir)?
        .filter_map(|e| e.ok())
        .filter(|e| e.path().is_file())
        .filter_map(|e| e.file_name().into_string().ok())
        .filter(|n| !n.starts_with('.'))
        .collect();
    names.sort();
    Ok(names)
}

fn has_audio_ext(p: &Path) -> bool {
    p.extension()
        .and_then(|e| e.to_str())
        .is_some_and(|e| AUDIO_EXTS.contains(&e.to_ascii_lowercase().as_str()))
}

/// Parent folder of a file path; "." for a bare file name.
fn parent_dir(path: &Path) -> &Path {
    path.parent().filter(|d| !d.as_os_str().is_empty()).unwrap_or(Path::new("."))
}

/// Cover for one track: its embedded art, else the folder image next to it.
pub fn track_cover(path: &Path) -> Option<Cover> {
    let dir = parent_dir(path);
    let embedded = scan_file(dir, path.file_name()?.to_str()?).and_then(|s| s.cover);
    embedded.map(|c| c.1).or_else(|| folder_cover(dir, &dir_names(dir).ok()?))
}

pub fn scan_album(dir: &Path) -> Result<Album, PlayerError> {
    if !dir.is_dir() {
        return Err(PlayerError::new(
            ErrorCode::FileNotFound,
            format!("{}: not a folder", dir.display()),
        ));
    }
    let names = dir_names(dir)
        .map_err(|e| PlayerError::new(ErrorCode::Internal, format!("{}: {e}", dir.display())))?;

    let scanned: Vec<Scanned> = names
        .iter()
        .filter(|n| has_audio_ext(Path::new(n.as_str())))
        .filter_map(|n| scan_file(dir, n))
        .collect();
    if scanned.is_empty() {
        return Err(PlayerError::new(
            ErrorCode::UnsupportedFormat,
            format!("{}: no playable audio files", dir.display()),
        ));
    }

    let covers = || scanned.iter().filter_map(|s| s.cover.as_ref());
    let cover = covers()
        .find(|c| c.0)
        .or_else(|| covers().next())
        .map(|c| c.1.clone())
        .or_else(|| folder_cover(dir, &names));

    let first = |f: fn(&Scanned) -> &Option<String>| scanned.iter().find_map(|s| f(s).clone());
    let title = first(|s| &s.album)
        .or_else(|| dir.file_name().and_then(|n| n.to_str()).and_then(nonempty));
    let artist = first(|s| &s.album_artist)
        .or_else(|| scanned.iter().find_map(|s| s.track.artist.clone()));
    let year = first(|s| &s.year);

    // `names` is sorted and the sort below is stable, so file name is the final tie-break.
    let mut tracks: Vec<AlbumTrack> = scanned.into_iter().map(|s| s.track).collect();
    tracks.sort_by_key(|t| (t.disc_no.unwrap_or(1), t.track_no.unwrap_or(u32::MAX)));

    Ok(Album { dir: dir.to_path_buf(), title, artist, year, cover, tracks })
}

/// An explicit list of files read as an album (`dir` empty, no album tags or cover).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PathList {
    pub album: Album,
    /// Track to load first.
    pub start: usize,
    /// Entries that are not playable audio files, in input order.
    pub skipped: Vec<PathBuf>,
}

/// One playable track, or None: only regular files with an audio extension are probed
/// (`scan_file` opens through `open_regular`, which rejects anything else).
fn scan_path(path: &Path) -> Option<AlbumTrack> {
    if !has_audio_ext(path) {
        return None;
    }
    scan_file(parent_dir(path), path.file_name()?.to_str()?).map(|s| s.track)
}

/// Reads `paths` in order as an album; duplicates stay separate tracks. `index` is a position
/// in `paths`: the start is that entry, else the next playable one after it, else track 0.
pub fn scan_paths(paths: &[PathBuf], index: usize) -> Result<PathList, PlayerError> {
    if paths.len() > MAX_PATHS {
        return Err(PlayerError::new(
            ErrorCode::InvalidState,
            format!("too many files ({}, at most {MAX_PATHS})", paths.len()),
        ));
    }
    let (mut tracks, mut skipped, mut start) = (Vec::new(), Vec::new(), None);
    for (i, p) in paths.iter().enumerate() {
        match scan_path(p) {
            Some(t) => {
                if i >= index && start.is_none() {
                    start = Some(tracks.len());
                }
                tracks.push(t);
            }
            None => skipped.push(p.clone()),
        }
    }
    if tracks.is_empty() {
        return Err(PlayerError::new(ErrorCode::UnsupportedFormat, "none of the files can be played"));
    }
    let album = Album { dir: PathBuf::new(), title: None, artist: None, year: None, cover: None, tracks };
    Ok(PathList { album, start: start.unwrap_or(0), skipped })
}

/// An album plus a cursor. Pure data, no playback.
#[derive(Debug, Clone)]
pub struct Playlist {
    album: Album,
    current: Option<usize>,
    /// Album indices in play order; empty means album order (Shuffle off).
    order: Vec<usize>,
}

impl Playlist {
    pub fn new(album: Album) -> Self {
        Self { album, current: None, order: Vec::new() }
    }

    pub fn album(&self) -> &Album {
        &self.album
    }

    pub fn current(&self) -> Option<usize> {
        self.current
    }

    pub fn select(&mut self, index: usize) -> Option<&Path> {
        let track = self.album.tracks.get(index)?;
        self.current = Some(index);
        Some(&track.path)
    }

    pub fn advance(&mut self) -> Option<&Path> {
        self.next()
    }

    /// Turn Shuffle on or off; the current track stays. On: it plays first, the rest follow
    /// in an order drawn from `seed`. Off: album order.
    pub fn set_shuffle(&mut self, on: bool, seed: u64) {
        self.order = if on { self.shuffled(self.current.unwrap_or(0), seed) } else { Vec::new() };
    }

    pub fn shuffle(&self) -> bool {
        !self.order.is_empty()
    }

    /// Select `index` and rebuild the shuffled order with it first.
    pub fn reshuffle_from(&mut self, index: usize, seed: u64) {
        if self.select(index).is_some() {
            self.order = self.shuffled(index, seed);
        }
    }

    /// Next track in play order; None at its end.
    #[allow(clippy::should_implement_trait)] // returns the path and moves the cursor, not an Iterator
    pub fn next(&mut self) -> Option<&Path> {
        let pos = self.position()?;
        self.select_at(pos + 1)
    }

    /// Previous track in play order; on the first, the current track again (caller restarts it).
    pub fn previous(&mut self) -> Option<&Path> {
        let pos = self.position()?;
        self.select_at(pos.saturating_sub(1))
    }

    /// Where the current track sits in the play order.
    fn position(&self) -> Option<usize> {
        let cur = self.current?;
        if self.order.is_empty() {
            Some(cur)
        } else {
            self.order.iter().position(|&i| i == cur)
        }
    }

    fn select_at(&mut self, pos: usize) -> Option<&Path> {
        let index = if self.order.is_empty() { pos } else { *self.order.get(pos)? };
        self.select(index)
    }

    /// `first`, then every other index in random order (Fisher-Yates over xorshift64).
    fn shuffled(&self, first: usize, seed: u64) -> Vec<usize> {
        let n = self.album.tracks.len();
        let mut rest: Vec<usize> = (0..n).filter(|&i| i != first).collect();
        let mut x = seed | 1; // xorshift must not start at 0
        for i in (1..rest.len()).rev() {
            x ^= x << 13;
            x ^= x >> 7;
            x ^= x << 17;
            rest.swap(i, (x % (i as u64 + 1)) as usize);
        }
        if first >= n {
            return rest;
        }
        std::iter::once(first).chain(rest).collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn playlist(n: usize) -> Playlist {
        let tracks = (0..n)
            .map(|i| AlbumTrack {
                path: PathBuf::from(format!("{i}.wav")),
                title: i.to_string(),
                artist: None,
                track_no: None,
                disc_no: None,
                duration_ms: None,
            })
            .collect();
        Playlist::new(Album {
            dir: PathBuf::new(),
            title: None,
            artist: None,
            year: None,
            cover: None,
            tracks,
        })
    }

    #[test]
    fn track_number_accepts_total() {
        assert_eq!(parse_no("3/12"), Some(3));
        assert_eq!(parse_no("3"), Some(3));
        assert_eq!(parse_no("x"), None);
    }

    #[test]
    fn select_and_advance_bounds() {
        let mut p = playlist(2);
        assert_eq!(p.advance(), None); // nothing selected
        assert_eq!(p.current(), None);
        assert_eq!(p.select(5), None);
        assert_eq!(p.current(), None);
        assert_eq!(p.select(0), Some(Path::new("0.wav")));
        assert_eq!(p.advance(), Some(Path::new("1.wav")));
        assert_eq!(p.advance(), None); // past the last
        assert_eq!(p.current(), Some(1));
    }

    /// Play the whole order with next(), returning album indices.
    fn walk(p: &mut Playlist) -> Vec<usize> {
        let mut v = vec![p.current().unwrap()];
        while p.next().is_some() {
            v.push(p.current().unwrap());
        }
        v
    }

    #[test]
    fn shuffle_order_is_a_permutation_starting_at_current() {
        let mut p = playlist(8);
        p.select(3);
        p.set_shuffle(true, 42);
        assert!(p.shuffle());
        let w = walk(&mut p);
        assert_eq!(w[0], 3);
        let mut sorted = w.clone();
        sorted.sort();
        assert_eq!(sorted, (0..8).collect::<Vec<_>>());
    }

    #[test]
    fn shuffle_without_current_starts_at_zero() {
        let mut p = playlist(5);
        p.set_shuffle(true, 1);
        p.select(0);
        assert_eq!(walk(&mut p).len(), 5);
    }

    #[test]
    fn same_seed_same_order_and_seeds_differ() {
        let order = |seed| {
            let mut p = playlist(16);
            p.select(0);
            p.set_shuffle(true, seed);
            walk(&mut p)
        };
        assert_eq!(order(7), order(7));
        assert_ne!(order(7), order(8));
    }

    #[test]
    fn previous_walks_back_and_stays_on_first() {
        let mut p = playlist(4);
        p.select(2);
        p.set_shuffle(true, 9);
        let w = walk(&mut p);
        for want in w.iter().rev().skip(1) {
            p.previous();
            assert_eq!(p.current(), Some(*want));
        }
        assert_eq!(p.previous(), Some(Path::new("2.wav"))); // first in order: restart it
        assert_eq!(p.current(), Some(2));
    }

    #[test]
    fn shuffle_off_restores_album_order_from_current() {
        let mut p = playlist(6);
        p.select(1);
        p.set_shuffle(true, 3);
        p.next();
        let cur = p.current().unwrap();
        p.set_shuffle(false, 0);
        assert!(!p.shuffle());
        assert_eq!(p.current(), Some(cur));
        if cur + 1 < 6 {
            assert_eq!(p.next(), Some(Path::new(&format!("{}.wav", cur + 1))));
        }
    }

    #[test]
    fn select_with_shuffle_keeps_order() {
        let mut p = playlist(6);
        p.select(0);
        p.set_shuffle(true, 5);
        let w = walk(&mut p);
        p.select(w[0]);
        p.set_shuffle(true, 5); // rebuilt identically from track w[0]
        p.select(w[2]);
        p.next();
        assert_eq!(p.current(), Some(w[3]));
    }

    #[test]
    fn reshuffle_from_selects_and_puts_it_first() {
        let mut p = playlist(6);
        p.select(0);
        p.set_shuffle(true, 5);
        p.reshuffle_from(4, 11);
        assert_eq!(p.current(), Some(4));
        let w = walk(&mut p);
        assert_eq!(w[0], 4);
        assert_eq!(w.len(), 6);
    }

    #[test]
    fn empty_album_has_no_next_or_previous() {
        let mut p = playlist(0);
        p.set_shuffle(true, 1);
        assert_eq!(p.next(), None);
        assert_eq!(p.previous(), None);
    }
}
