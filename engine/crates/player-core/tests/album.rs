use std::fs;
use std::path::{Path, PathBuf};

use player_core::album::{MAX_PATHS, scan_album, scan_paths, track_cover};
use player_core::error::ErrorCode;

fn fixture() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("tests/fixtures/sine_440hz_250ms_44100_mono.wav")
}

fn temp_dir(tag: &str) -> PathBuf {
    let d = std::env::temp_dir().join(format!("album_test_{}_{tag}", std::process::id()));
    let _ = fs::remove_dir_all(&d);
    fs::create_dir_all(&d).unwrap();
    d
}

#[test]
fn scans_order_skips_and_finds_folder_cover() {
    let dir = temp_dir("full");
    for n in ["02 b.wav", "01 a.wav", "10 c.wav", ".hidden.wav"] {
        fs::copy(fixture(), dir.join(n)).unwrap();
    }
    fs::write(dir.join("notes.txt"), b"hi").unwrap();
    fs::write(dir.join("Cover.JPG"), [0xff, 0xd8, 0xff]).unwrap();
    fs::create_dir(dir.join("sub")).unwrap();
    fs::copy(fixture(), dir.join("sub/d.wav")).unwrap();

    let album = scan_album(&dir).unwrap();
    let paths: Vec<_> = album.tracks.iter().map(|t| t.path.clone()).collect();
    assert_eq!(paths, ["01 a.wav", "02 b.wav", "10 c.wav"].map(|n| dir.join(n)));
    assert_eq!(album.tracks[0].title, "01 a");
    assert_eq!(album.tracks[0].duration_ms, Some(250));
    assert_eq!(album.title.as_deref(), dir.file_name().unwrap().to_str());
    assert_eq!(album.cover.as_ref().unwrap().mime, "image/jpeg");
    fs::remove_dir_all(&dir).unwrap();
}

#[test]
fn missing_dir_is_file_not_found() {
    let e = scan_album(Path::new("/nonexistent/album_dir")).unwrap_err();
    assert_eq!(e.code, ErrorCode::FileNotFound);
}

#[test]
fn dir_without_audio_is_unsupported() {
    let dir = temp_dir("empty");
    fs::write(dir.join("notes.txt"), b"hi").unwrap();
    let e = scan_album(&dir).unwrap_err();
    assert_eq!(e.code, ErrorCode::UnsupportedFormat);
    fs::remove_dir_all(&dir).unwrap();
}

#[test]
fn track_cover_uses_folder_image_or_none() {
    let dir = temp_dir("track_cover");
    fs::copy(fixture(), dir.join("a.wav")).unwrap();
    assert_eq!(track_cover(&dir.join("a.wav")), None);
    fs::write(dir.join("folder.png"), b"\x89PNG\r\n\x1a\n").unwrap();
    assert_eq!(track_cover(&dir.join("a.wav")).unwrap().mime, "image/png");
}

#[test]
fn scan_paths_keeps_order_and_duplicates_and_skips_unplayable() {
    let dir = temp_dir("paths");
    for n in ["b.wav", "a.wav", "c.WAV"] {
        fs::copy(fixture(), dir.join(n)).unwrap();
    }
    fs::write(dir.join("notes.txt"), b"hi").unwrap();
    fs::write(dir.join("fake.mp3"), b"not audio").unwrap();
    fs::create_dir(dir.join("folder.wav")).unwrap();
    let p = |n: &str| dir.join(n);
    let input = [p("b.wav"), p("missing.wav"), p("a.wav"), p("notes.txt"), p("b.wav"), p("fake.mp3"), p("folder.wav"), p("c.WAV")];

    let list = scan_paths(&input, 0).unwrap();
    let paths: Vec<_> = list.album.tracks.iter().map(|t| t.path.clone()).collect();
    assert_eq!(paths, [p("b.wav"), p("a.wav"), p("b.wav"), p("c.WAV")]);
    assert_eq!(list.skipped, [p("missing.wav"), p("notes.txt"), p("fake.mp3"), p("folder.wav")]);
    assert_eq!(list.album.dir, PathBuf::new());
    assert_eq!((list.album.title.as_deref(), list.album.cover.as_ref()), (None, None));
    assert_eq!(list.album.tracks[1].duration_ms, Some(250));
    assert_eq!(list.start, 0);
    fs::remove_dir_all(&dir).unwrap();
}

#[test]
fn scan_paths_index_is_a_position_in_the_input() {
    let dir = temp_dir("paths_index");
    fs::copy(fixture(), dir.join("a.wav")).unwrap();
    let (a, gone) = (dir.join("a.wav"), dir.join("gone.wav"));
    let input = [a.clone(), gone.clone(), a.clone(), gone.clone()];
    let start = |i| scan_paths(&input, i).unwrap().start;
    assert_eq!(start(2), 1); // input 2 is track 1, since input 1 was skipped
    assert_eq!(start(1), 1); // skipped entry: the next playable one
    assert_eq!(start(3), 0); // nothing playable after it: first track
    assert_eq!(start(99), 0); // out of range: first track
    fs::remove_dir_all(&dir).unwrap();
}

#[test]
fn scan_paths_errors_on_empty_none_playable_or_too_many() {
    let none: [PathBuf; 0] = [];
    assert_eq!(scan_paths(&none, 0).unwrap_err().code, ErrorCode::UnsupportedFormat);
    let missing = [PathBuf::from("/nonexistent/a.wav"), PathBuf::from("")];
    assert_eq!(scan_paths(&missing, 0).unwrap_err().code, ErrorCode::UnsupportedFormat);
    let many = vec![fixture(); MAX_PATHS + 1];
    assert_eq!(scan_paths(&many, 0).unwrap_err().code, ErrorCode::InvalidState);
}

/// A FIFO named like audio must never block a scan: opening one for reading waits for a writer.
#[cfg(unix)]
#[test]
fn fifo_paths_are_skipped_without_blocking() {
    use std::sync::mpsc;
    use std::time::Duration;
    let dir = temp_dir("fifo");
    let fifo = dir.join("pipe.wav");
    assert!(std::process::Command::new("mkfifo").arg(&fifo).status().unwrap().success());
    fs::copy(fixture(), dir.join("a.wav")).unwrap();
    let (tx, rx) = mpsc::channel();
    let (f, a) = (fifo.clone(), dir.join("a.wav"));
    std::thread::spawn(move || {
        let cover = track_cover(&f);
        let list = scan_paths(&[f.clone(), a], 0).map(|l| l.skipped);
        let _ = tx.send((cover, list));
    });
    let (cover, skipped) = rx.recv_timeout(Duration::from_secs(5)).expect("scanning a FIFO blocked");
    assert_eq!(cover, None);
    assert_eq!(skipped.unwrap(), [fifo]);
    fs::remove_dir_all(&dir).unwrap();
}
