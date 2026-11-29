use std::io::{BufRead, BufReader, Write};
use std::path::PathBuf;
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::mpsc::{self, Receiver};
use std::thread;
use std::time::Duration;

use serde_json::{Value, json};

const FIXTURE: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../player-core/tests/fixtures/sine_440hz_250ms_44100_mono.wav");

struct Sidecar {
    child: Child,
    stdin: ChildStdin,
    lines: Receiver<String>,
}

impl Sidecar {
    fn spawn() -> Self {
        let mut child = Command::new(env!("CARGO_BIN_EXE_engine-sidecar"))
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .spawn()
            .unwrap();
        let stdin = child.stdin.take().unwrap();
        let stdout = child.stdout.take().unwrap();
        let (tx, lines) = mpsc::channel();
        thread::spawn(move || {
            for l in BufReader::new(stdout).lines().map_while(Result::ok) {
                if tx.send(l).is_err() {
                    break;
                }
            }
        });
        let s = Sidecar { child, stdin, lines };
        assert_eq!(s.next()["type"], "state");
        assert_eq!(s.next()["type"], "options");
        s
    }

    fn send(&mut self, v: Value) {
        writeln!(self.stdin, "{v}").unwrap();
        self.stdin.flush().unwrap();
    }

    /// Next event that is not a `position` tick.
    fn next(&self) -> Value {
        loop {
            let l = self.lines.recv_timeout(Duration::from_secs(10)).expect("timed out waiting for a line");
            let v: Value = serde_json::from_str(&l).unwrap();
            if v["type"] != "position" && v["type"] != "lyrics" {
                return v;
            }
        }
    }
}

impl Drop for Sidecar {
    fn drop(&mut self) {
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

/// Unique temp dir holding the fixture as "02 b.wav" and "01 a.wav".
fn album_dir(tag: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!("retro-album-{tag}-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).unwrap();
    for n in ["02 b.wav", "01 a.wav"] {
        std::fs::copy(FIXTURE, dir.join(n)).unwrap();
    }
    dir
}

#[test]
fn load_album_emits_playlist_then_state_or_error() {
    let dir = album_dir("load");
    let mut s = Sidecar::spawn();
    s.send(json!({"v":1,"type":"loadAlbum","path":dir}));
    let v = s.next();
    assert_eq!(v["type"], "playlist", "{v}");
    let a = &v["album"];
    assert_eq!(a["dir"], dir.to_string_lossy().as_ref());
    assert!(a["cover"].is_null());
    let paths: Vec<_> = a["tracks"].as_array().unwrap().iter().map(|t| t["path"].as_str().unwrap().to_owned()).collect();
    assert_eq!(paths, [dir.join("01 a.wav"), dir.join("02 b.wav")].map(|p| p.to_string_lossy().into_owned()));
    // Next is a state for the first track, or no_output_device when there is no audio device.
    let v = s.next();
    if v["type"] == "error" {
        assert_eq!(v["code"], "no_output_device", "{v}");
    } else {
        assert_eq!(v["type"], "state", "{v}");
        assert_eq!(v["trackInfo"]["path"], paths[0].as_str());
    }
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
fn load_album_missing_dir_is_file_not_found() {
    let mut s = Sidecar::spawn();
    s.send(json!({"v":1,"type":"loadAlbum","path":"/definitely/not/here"}));
    let v = s.next();
    assert_eq!((v["type"].as_str(), v["code"].as_str()), (Some("error"), Some("file_not_found")), "{v}");
}

#[test]
fn play_index_without_album_is_invalid_state() {
    let mut s = Sidecar::spawn();
    s.send(json!({"v":1,"type":"playIndex","index":0}));
    let v = s.next();
    assert_eq!((v["type"].as_str(), v["code"].as_str()), (Some("error"), Some("invalid_state")), "{v}");
}

#[test]
fn single_load_clears_album_before_loading() {
    let dir = album_dir("clear");
    let mut s = Sidecar::spawn();
    s.send(json!({"v":1,"type":"loadAlbum","path":dir}));
    assert_eq!(s.next()["type"], "playlist");
    s.send(json!({"v":1,"type":"load","path":FIXTURE}));
    // The album's own load results may still be queued ahead of the clear; the clear must
    // arrive and the fixture's state (if any) must come after it.
    let mut cleared = false;
    loop {
        let v = s.next();
        if v["type"] == "playlist" {
            assert!(v["album"].is_null(), "{v}");
            cleared = true;
        } else if cleared && v["type"] == "state" && v["trackInfo"]["path"] == FIXTURE {
            break;
        } else if cleared && v["type"] == "error" {
            break; // no audio device
        }
    }
    let _ = std::fs::remove_dir_all(&dir);
}

/// Needs an audio device: the second track must start by itself after the first ends.
#[test]
#[ignore]
fn device_album_auto_advances() {
    let dir = album_dir("advance");
    let second = dir.join("02 b.wav").to_string_lossy().into_owned();
    let mut s = Sidecar::spawn();
    s.send(json!({"v":1,"type":"loadAlbum","path":dir}));
    loop {
        let v = s.next();
        if v["type"] == "state" && v["status"] == "playing" && v["trackInfo"]["path"] == second.as_str() {
            break;
        }
        assert_ne!(v["type"], "error", "{v}");
    }
    let _ = std::fs::remove_dir_all(&dir);
}

/// Reads events until the load's state or an error; returns (artwork events, error code).
fn until_loaded(s: &Sidecar) -> (Vec<Value>, Option<String>) {
    let mut art = vec![];
    loop {
        let v = s.next();
        match v["type"].as_str() {
            Some("artwork") => art.push(v),
            Some("state") => {
                // `artwork` is sent by the main thread and `state` by the forwarder thread,
                // so the artwork may land just after the state: drain briefly.
                while let Ok(l) = s.lines.recv_timeout(Duration::from_millis(300)) {
                    let v: Value = serde_json::from_str(&l).unwrap();
                    if v["type"] == "artwork" {
                        art.push(v);
                    }
                }
                return (art, None);
            }
            Some("error") => return (art, v["code"].as_str().map(str::to_owned)),
            _ => {}
        }
    }
}

#[test]
fn artwork_is_sent_on_change_only() {
    let dir = album_dir("art");
    std::fs::write(dir.join("cover.jpg"), [0xff, 0xd8, 0xff, 0xe0]).unwrap();
    let bare = std::env::temp_dir().join(format!("retro-bare-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&bare);
    std::fs::create_dir_all(&bare).unwrap();
    std::fs::copy(FIXTURE, bare.join("x.wav")).unwrap();

    let mut s = Sidecar::spawn();
    s.send(json!({"v":1,"type":"load","path":dir.join("01 a.wav")}));
    let (art, err) = until_loaded(&s);
    if err.is_some() {
        // Artwork is sent after a successful load only; without a device, nothing to check.
        assert_eq!(err.as_deref(), Some("no_output_device"));
        return;
    }
    assert_eq!(art.len(), 1, "{art:?}");
    assert!(art[0]["cover"].as_str().unwrap().starts_with("data:image/jpeg;base64,"));

    s.send(json!({"v":1,"type":"load","path":dir.join("02 b.wav")}));
    assert!(until_loaded(&s).0.is_empty(), "same art must not be re-sent");

    s.send(json!({"v":1,"type":"load","path":bare.join("x.wav")}));
    let (art, _) = until_loaded(&s);
    assert_eq!(art.len(), 1, "{art:?}");
    assert!(art[0]["cover"].is_null());
    let _ = std::fs::remove_dir_all(&dir);
    let _ = std::fs::remove_dir_all(&bare);
}

/// Every event (position ticks included) arriving within `ms`.
fn drain(s: &Sidecar, ms: u64) -> Vec<Value> {
    let mut out = vec![];
    while let Ok(l) = s.lines.recv_timeout(Duration::from_millis(ms)) {
        out.push(serde_json::from_str(&l).unwrap());
    }
    out
}

/// Session restore: `index` picks the track and `play: false` leaves it stopped, holding a later seek.
#[test]
fn load_album_at_index_without_play_stays_stopped() {
    let dir = album_dir("restore");
    let second = dir.join("02 b.wav").to_string_lossy().into_owned();
    let mut s = Sidecar::spawn();
    s.send(json!({"v":1,"type":"loadAlbum","path":dir,"index":1,"play":false}));
    assert_eq!(s.next()["type"], "playlist");
    let v = loop {
        let v = s.next();
        if v["type"] == "state" || v["type"] == "error" {
            break v;
        }
    };
    if v["type"] == "error" {
        assert_eq!(v["code"], "no_output_device", "{v}");
        return;
    }
    assert_eq!((v["status"].as_str(), v["trackInfo"]["path"].as_str()), (Some("stopped"), Some(second.as_str())), "{v}");
    s.send(json!({"v":1,"type":"seek","positionMs":100}));
    let events = drain(&s, 500);
    assert!(events.iter().all(|e| e["status"] != "playing" && e["type"] != "position"), "{events:?}");
    let last = events.iter().rev().find(|e| e["type"] == "state").expect("a state after the seek");
    assert!(last["positionMs"].as_u64().unwrap() > 0, "{last}");
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
fn load_album_index_out_of_range_starts_at_first_track() {
    let dir = album_dir("range");
    let first = dir.join("01 a.wav").to_string_lossy().into_owned();
    let mut s = Sidecar::spawn();
    s.send(json!({"v":1,"type":"loadAlbum","path":dir,"index":9,"play":false}));
    assert_eq!(s.next()["type"], "playlist");
    let v = s.next();
    if v["type"] == "state" {
        assert_eq!((v["status"].as_str(), v["trackInfo"]["path"].as_str()), (Some("stopped"), Some(first.as_str())), "{v}");
        let events = drain(&s, 500);
        assert!(events.iter().all(|e| e["status"] != "playing"), "{events:?}");
    } else {
        assert_eq!(v["code"], "no_output_device", "{v}");
    }
    let _ = std::fs::remove_dir_all(&dir);
}

/// Loads the album stopped at `index`; false when there is no audio device.
fn load_stopped(s: &mut Sidecar, dir: &std::path::Path, index: usize) -> bool {
    s.send(json!({"v":1,"type":"loadAlbum","path":dir,"index":index,"play":false}));
    assert_eq!(s.next()["type"], "playlist");
    let v = s.next();
    if v["type"] == "error" {
        assert_eq!(v["code"], "no_output_device", "{v}");
        return false;
    }
    true
}

/// The next `state` that is playing; panics on an error.
fn playing(s: &Sidecar) -> Value {
    loop {
        let v = s.next();
        assert_ne!(v["type"], "error", "{v}");
        if v["type"] == "state" && v["status"] == "playing" {
            return v;
        }
    }
}

#[test]
fn next_and_previous_walk_the_album() {
    let dir = album_dir("nav");
    let [first, second] = ["01 a.wav", "02 b.wav"].map(|n| dir.join(n).to_string_lossy().into_owned());
    let mut s = Sidecar::spawn();
    if !load_stopped(&mut s, &dir, 0) {
        return;
    }
    s.send(json!({"v":1,"type":"next"}));
    assert_eq!(playing(&s)["trackInfo"]["path"], second.as_str());
    s.send(json!({"v":1,"type":"previous"}));
    assert_eq!(playing(&s)["trackInfo"]["path"], first.as_str());
    // On the first track, previous restarts it.
    s.send(json!({"v":1,"type":"previous"}));
    let v = playing(&s);
    assert_eq!((v["trackInfo"]["path"].as_str(), v["positionMs"].as_u64()), (Some(first.as_str()), Some(0)), "{v}");
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
fn next_on_last_track_does_nothing() {
    let dir = album_dir("last");
    let mut s = Sidecar::spawn();
    if !load_stopped(&mut s, &dir, 1) {
        return;
    }
    s.send(json!({"v":1,"type":"next"}));
    let events = drain(&s, 500);
    assert!(events.iter().all(|e| e["type"] != "error" && e["status"] != "playing"), "{events:?}");
    let _ = std::fs::remove_dir_all(&dir);
}

/// Needs an audio device: with Loop Song on, the ended track replays instead of advancing.
#[test]
#[ignore]
fn device_loop_song_replays_the_track() {
    let dir = album_dir("loop");
    let first = dir.join("01 a.wav").to_string_lossy().into_owned();
    let mut s = Sidecar::spawn();
    s.send(json!({"v":1,"type":"setLoop","on":true}));
    assert_eq!(s.next()["loop"], true);
    s.send(json!({"v":1,"type":"loadAlbum","path":dir}));
    assert_eq!(playing(&s)["trackInfo"]["path"], first.as_str());
    loop {
        if s.next()["type"] == "ended" {
            break;
        }
    }
    assert_eq!(playing(&s)["trackInfo"]["path"], first.as_str());
    let _ = std::fs::remove_dir_all(&dir);
}

/// Needs an audio device: `levels` arrive while playing, with 16 bands and 64 wave points.
#[test]
#[ignore]
fn device_levels_follow_position_ticks() {
    let mut s = Sidecar::spawn();
    s.send(json!({"v":1,"type":"load","path":FIXTURE}));
    s.send(json!({"v":1,"type":"play"}));
    let v = loop {
        let l = s.lines.recv_timeout(Duration::from_secs(5)).expect("no levels");
        let v: Value = serde_json::from_str(&l).unwrap();
        assert_ne!(v["type"], "error", "{v}");
        if v["type"] == "levels" {
            break v;
        }
    };
    assert_eq!((v["bands"].as_array().unwrap().len(), v["wave"].as_array().unwrap().len()), (16, 64), "{v}");
}

#[test]
fn scan_album_answers_album_info_and_touches_nothing() {
    let dir = album_dir("scan");
    let missing = "/definitely/not/here";
    let empty = std::env::temp_dir().join(format!("retro-album-scan-empty-{}", std::process::id()));
    std::fs::create_dir_all(&empty).unwrap();
    let mut s = Sidecar::spawn();
    s.send(json!({"v":1,"type":"scanAlbum","path":dir}));
    // Missing and empty dirs answer with a null album, never an error; the replies arrive
    // back to back, so no playlist/state/error event can sit between them.
    s.send(json!({"v":1,"type":"scanAlbum","path":missing}));
    s.send(json!({"v":1,"type":"scanAlbum","path":empty}));
    let v = s.next();
    assert_eq!((v["type"].as_str(), v["path"].as_str()), (Some("albumInfo"), Some(dir.to_str().unwrap())), "{v}");
    assert_eq!(v["album"]["dir"], dir.to_string_lossy().as_ref());
    assert_eq!(v["album"]["tracks"].as_array().unwrap().len(), 2);
    assert!(v["album"]["title"].is_null() || v["album"]["title"].is_string());
    for p in [missing, empty.to_str().unwrap()] {
        let v = s.next();
        assert_eq!((v["type"].as_str(), v["path"].as_str()), (Some("albumInfo"), Some(p)), "{v}");
        assert!(v["album"].is_null(), "{v}");
    }
    // Nothing was loaded by the scans.
    s.send(json!({"v":1,"type":"playIndex","index":0}));
    let v = s.next();
    assert_eq!((v["type"].as_str(), v["code"].as_str()), (Some("error"), Some("invalid_state")), "{v}");
    let _ = std::fs::remove_dir_all(&dir);
    let _ = std::fs::remove_dir_all(&empty);
}

#[test]
fn scan_album_leaves_the_loaded_album_loaded() {
    let dir = album_dir("scan-keep");
    let other = album_dir("scan-other");
    let mut s = Sidecar::spawn();
    s.send(json!({"v":1,"type":"loadAlbum","path":dir}));
    assert_eq!(s.next()["type"], "playlist");
    let v = s.next(); // state, or no_output_device
    assert!(matches!(v["type"].as_str(), Some("state" | "error")), "{v}");
    s.send(json!({"v":1,"type":"scanAlbum","path":other}));
    let v = loop {
        let v = s.next();
        if v["type"] != "state" {
            break v;
        }
    };
    assert_eq!(v["type"], "albumInfo", "{v}");
    // The album is still loaded: playIndex is not invalid_state.
    s.send(json!({"v":1,"type":"playIndex","index":1}));
    let v = s.next();
    assert_ne!(v["code"], "invalid_state", "{v}");
    let _ = std::fs::remove_dir_all(&dir);
    let _ = std::fs::remove_dir_all(&other);
}

#[test]
fn load_paths_plays_the_list_like_an_album_and_reports_skipped() {
    let dir = album_dir("paths");
    let [a, b] = ["01 a.wav", "02 b.wav"].map(|n| dir.join(n).to_string_lossy().into_owned());
    let gone = dir.join("gone.wav").to_string_lossy().into_owned();
    let mut s = Sidecar::spawn();
    // Index 3 is the duplicate of `b`; the missing entry is skipped, so it is track 2.
    s.send(json!({"v":1,"type":"loadPaths","paths":[b, gone, a, b],"index":3,"play":false}));
    let v = s.next();
    assert_eq!(v["type"], "playlist", "{v}");
    assert_eq!(v["album"]["dir"], "");
    let paths: Vec<_> = v["album"]["tracks"].as_array().unwrap().iter().map(|t| t["path"].as_str().unwrap().to_owned()).collect();
    assert_eq!(paths, [b.clone(), a.clone(), b.clone()]);
    assert_eq!(v["skipped"], json!([gone]));
    let v = s.next();
    if v["type"] == "error" {
        assert_eq!(v["code"], "no_output_device", "{v}");
        return;
    }
    assert_eq!((v["status"].as_str(), v["trackInfo"]["path"].as_str()), (Some("stopped"), Some(b.as_str())), "{v}");
    // The duplicate was the start track, so the list is on its last entry: next does nothing,
    // previous goes back to `a`.
    s.send(json!({"v":1,"type":"next"}));
    assert!(drain(&s, 300).iter().all(|e| e["status"] != "playing"));
    s.send(json!({"v":1,"type":"previous"}));
    assert_eq!(playing(&s)["trackInfo"]["path"], a.as_str());
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
fn load_paths_with_nothing_playable_errors_and_changes_nothing() {
    let mut s = Sidecar::spawn();
    s.send(json!({"v":1,"type":"loadPaths","paths":[]}));
    s.send(json!({"v":1,"type":"loadPaths","paths":["/definitely/not/here.wav"]}));
    s.send(json!({"v":1,"type":"loadPaths","paths":"/a.wav"}));
    s.send(json!({"v":1,"type":"loadPaths","paths":[3]}));
    for code in ["unsupported_format", "unsupported_format", "bad_message", "bad_message"] {
        let v = s.next();
        assert_eq!((v["type"].as_str(), v["code"].as_str()), (Some("error"), Some(code)), "{v}");
    }
    // No playlist was installed.
    s.send(json!({"v":1,"type":"playIndex","index":0}));
    let v = s.next();
    assert_eq!((v["type"].as_str(), v["code"].as_str()), (Some("error"), Some("invalid_state")), "{v}");
}

#[test]
fn scan_paths_reports_metadata_skips_and_preserves_the_playlist() {
    let dir = album_dir("scan-paths");
    let a = dir.join("01 a.wav");
    let b = dir.join("02 b.wav");
    let missing = dir.join("missing.wav");
    let bad = dir.join("bad.wav");
    std::fs::write(&bad, b"not audio").unwrap();
    let mut s = Sidecar::spawn();
    s.send(json!({"v":1,"type":"loadPaths","paths":[a],"play":false}));
    assert_eq!(s.next()["type"], "playlist");
    let loaded = s.next();
    assert!(matches!(loaded["type"].as_str(), Some("state" | "error")), "{loaded}");
    let paths = json!([b, missing, dir, bad, b]);
    s.send(json!({"v":1,"type":"scanPaths","paths":paths}));
    let reply = s.next();
    assert_eq!(reply["type"], "pathsInfo", "{reply}");
    assert_eq!(reply["paths"], paths);
    assert_eq!(reply["skipped"], json!([missing, dir, bad]));
    let tracks = reply["tracks"].as_array().unwrap();
    assert_eq!(tracks.len(), 2);
    assert_eq!(tracks[0], tracks[1]);
    assert_eq!(tracks[0]["path"], b.to_str().unwrap());
    assert_eq!(tracks[0]["title"], "02 b");
    assert_eq!(tracks[0]["durationMs"], 250);
    assert!(tracks[0]["artist"].is_null() && tracks[0]["trackNo"].is_null());
    for paths in [json!([]), json!([missing, bad])] {
        s.send(json!({"v":1,"type":"scanPaths","paths":paths}));
        let reply = s.next();
        assert_eq!(reply["type"], "pathsInfo", "{reply}");
        assert_eq!(reply["paths"], paths);
        assert_eq!(reply["tracks"], json!([]));
        if paths.as_array().unwrap().is_empty() {
            assert!(reply.get("skipped").is_none());
        } else {
            assert_eq!(reply["skipped"], paths);
        }
    }
    s.send(json!({"v":1,"type":"scanPaths","paths":vec!["/a.wav"; 10_001]}));
    assert_eq!(s.next()["code"], "invalid_state");
    // The original single-entry playlist remains: index 1 must still be invalid.
    s.send(json!({"v":1,"type":"playIndex","index":1}));
    assert_eq!(s.next()["code"], "invalid_state");
    if loaded["type"] == "state" {
        s.send(json!({"v":1,"type":"play"}));
        assert_eq!(playing(&s)["trackInfo"]["path"], a.to_str().unwrap());
    }
    let _ = std::fs::remove_dir_all(dir);
}

#[test]
fn keep_playing_replaces_duplicate_rows_without_reloading_or_resetting_position() {
    let dir = album_dir("keep-playing");
    let a = dir.join("01 a.wav");
    let b = dir.join("02 b.wav");
    // Ten seconds gives the playing assertion time to observe ticks without auto-advance.
    let mut wav = zero_rate_wav();
    let data_len = 44_100u32 * 2 * 10;
    wav[4..8].copy_from_slice(&(36 + data_len).to_le_bytes());
    wav[24..28].copy_from_slice(&44_100u32.to_le_bytes());
    wav[28..32].copy_from_slice(&88_200u32.to_le_bytes());
    wav[40..44].copy_from_slice(&data_len.to_le_bytes());
    wav.resize(44 + data_len as usize, 0);
    std::fs::write(&a, wav).unwrap();
    let mut s = Sidecar::spawn();
    if !load_stopped(&mut s, &dir, 0) {
        let _ = std::fs::remove_dir_all(dir);
        return;
    }
    s.send(json!({"v":1,"type":"seek","positionMs":1000}));
    let stopped = s.next();
    assert!(stopped["positionMs"].as_u64().unwrap() > 0, "{stopped}");
    for status in ["stopped", "paused", "playing"] {
        let before = match status {
            "paused" => {
                s.send(json!({"v":1,"type":"play"}));
                playing(&s);
                s.send(json!({"v":1,"type":"pause"}));
                loop { let e = s.next(); if e["status"] == "paused" { break e; } }
            }
            "playing" => { s.send(json!({"v":1,"type":"play"})); playing(&s) }
            _ => stopped.clone(),
        };
        drain(&s, 10);
        s.send(json!({"v":1,"type":"loadPaths","paths":[b,a,a],"index":2,"play":status != "playing","keepPlaying":true}));
        let deadline = std::time::Instant::now() + Duration::from_millis(150);
        let mut events: Vec<Value> = vec![];
        while let Ok(line) = s.lines.recv_timeout(deadline.saturating_duration_since(std::time::Instant::now())) {
            events.push(serde_json::from_str(&line).unwrap());
        }
        let lists: Vec<_> = events.iter().filter(|e| e["type"] == "playlist").collect();
        assert_eq!(lists.len(), 1, "{events:?}");
        assert_eq!(lists[0]["album"]["tracks"].as_array().unwrap().len(), 3);
        assert!(events.iter().all(|e| !matches!(e["type"].as_str(), Some("state" | "lyrics" | "error"))), "{events:?}");
        // `play` re-emits the snapshot for playing; pause leaves the position fixed otherwise.
        s.send(json!({"v":1,"type":if status == "playing" { "play" } else { "seekRelative" },"deltaMs":0}));
        let after = loop { let e = s.next(); if e["type"] == "state" { break e; } };
        assert_eq!(after["status"], status);
        if status == "playing" {
            assert!(after["positionMs"].as_u64().unwrap() >= before["positionMs"].as_u64().unwrap());
        } else {
            // The seekRelative(0) probe itself re-seeks and drops ~26 ms of output latency while
            // paused, so allow a small tolerance; a reload/reset would land near 0.
            let (x, y) = (after["positionMs"].as_u64().unwrap(), before["positionMs"].as_u64().unwrap());
            assert!(x.abs_diff(y) <= 100 && x > 0, "{after} vs {before}");
        }
    }
    s.send(json!({"v":1,"type":"stop"}));
    loop { if s.next()["status"] == "stopped" { break; } }
    s.send(json!({"v":1,"type":"next"}));
    assert!(drain(&s, 100).is_empty(), "selected duplicate must be the last row");
    // A different selected path still follows normal load semantics.
    s.send(json!({"v":1,"type":"loadPaths","paths":[b,a],"keepPlaying":true,"play":false}));
    assert_eq!(s.next()["type"], "playlist");
    let state = s.next();
    assert_eq!(state["status"], "stopped");
    assert_eq!(state["trackInfo"]["path"], b.to_str().unwrap());
    let _ = std::fs::remove_dir_all(dir);
}

/// A WAV that scans (header probes fine) but whose decoder cannot start: sample rate 0.
fn zero_rate_wav() -> Vec<u8> {
    let data = [0u8; 400];
    let mut v = b"RIFF".to_vec();
    v.extend((36 + data.len() as u32).to_le_bytes());
    v.extend(b"WAVEfmt ");
    v.extend(16u32.to_le_bytes());
    // fmt: PCM, 1 channel, rate 0, byte rate 0, block align 2, 16 bits.
    for (n, w) in [(1u32, 2), (1, 2), (0, 4), (0, 4), (2, 2), (16, 2)] {
        v.extend(&n.to_le_bytes()[..w]);
    }
    v.extend(b"data");
    v.extend((data.len() as u32).to_le_bytes());
    v.extend(data);
    v
}

#[test]
fn load_paths_whose_first_track_fails_keeps_the_old_playlist() {
    let dir = album_dir("paths_bad_first");
    let a = dir.join("01 a.wav").to_string_lossy().into_owned();
    let bad = dir.join("bad.wav");
    std::fs::write(&bad, zero_rate_wav()).unwrap();
    let mut s = Sidecar::spawn();
    s.send(json!({"v":1,"type":"loadPaths","paths":[a],"play":false}));
    assert_eq!(s.next()["type"], "playlist");
    let v = s.next();
    assert!(v["type"] == "state" || v["code"] == "no_output_device", "{v}");
    let _ = drain(&s, 200);

    s.send(json!({"v":1,"type":"loadPaths","paths":[bad.to_string_lossy()],"play":true}));
    let v = s.next();
    assert_eq!((v["type"].as_str(), v["code"].as_str()), (Some("error"), Some("unsupported_format")), "{v}");
    assert!(drain(&s, 300).iter().all(|e| e["type"] != "playlist" && e["type"] != "artwork"));
    // The old list is still installed: its track 0 loads (or fails only for lack of a device).
    s.send(json!({"v":1,"type":"playIndex","index":0}));
    let v = s.next();
    assert_ne!(v["code"], "invalid_state", "{v}");
    let _ = std::fs::remove_dir_all(&dir);
}
