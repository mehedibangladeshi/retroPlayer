use std::io::{BufRead, BufReader, Write};
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::mpsc::{self, Receiver};
use std::thread;
use std::time::{Duration, Instant};

use serde_json::Value;

struct Sidecar {
    child: Child,
    stdin: Option<ChildStdin>,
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
        let stdin = child.stdin.take();
        let stdout = child.stdout.take().unwrap();
        let (tx, lines) = mpsc::channel();
        thread::spawn(move || {
            for l in BufReader::new(stdout).lines().map_while(Result::ok) {
                if tx.send(l).is_err() {
                    break;
                }
            }
        });
        Sidecar { child, stdin, lines }
    }

    fn send(&mut self, line: &str) {
        let stdin = self.stdin.as_mut().unwrap();
        writeln!(stdin, "{line}").unwrap();
        stdin.flush().unwrap();
    }

    fn send_raw(&mut self, bytes: &[u8]) {
        let stdin = self.stdin.as_mut().unwrap();
        stdin.write_all(bytes).unwrap();
        stdin.flush().unwrap();
    }

    fn next(&self) -> Value {
        let l = self.lines.recv_timeout(Duration::from_secs(10)).expect("timed out waiting for a line");
        serde_json::from_str(&l).unwrap()
    }

    /// Skip the startup `state` and `options` lines.
    fn started(&self) {
        assert_eq!(self.next()["type"], "state");
        assert_eq!(self.next()["type"], "options");
    }

    /// Next event that is not a `position` tick.
    fn next_event(&self) -> Value {
        loop {
            let v = self.next();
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

fn assert_error(v: &Value, code: &str) {
    assert_eq!(v["v"], 1);
    assert_eq!(v["type"], "error", "{v}");
    assert_eq!(v["code"], code, "{v}");
    assert!(v["message"].is_string());
}

#[test]
fn startup_state_is_empty() {
    let s = Sidecar::spawn();
    let v = s.next();
    assert_eq!(v["v"], 1);
    assert_eq!(v["type"], "state");
    assert_eq!(v["status"], "empty");
    assert_eq!(v["positionMs"], 0);
    assert!(v["durationMs"].is_null());
    assert!(v["trackInfo"].is_null());
    let v = s.next();
    assert_eq!((v["type"].as_str(), v["volume"].as_f64()), (Some("options"), Some(1.0)), "{v}");
    assert_eq!((v["loop"].as_bool(), v["shuffle"].as_bool()), (Some(false), Some(false)), "{v}");
    assert_eq!(v["boostDb"].as_f64(), Some(0.0), "{v}");
}

#[test]
fn set_boost_is_clamped_and_echoed() {
    let mut s = Sidecar::spawn();
    s.started();
    s.send(r#"{"v":1,"type":"setBoost","boostDb":6}"#);
    let v = s.next_event();
    assert_eq!((v["type"].as_str(), v["boostDb"].as_f64()), (Some("options"), Some(6.0)), "{v}");
    s.send(r#"{"v":1,"type":"setBoost","boostDb":99}"#);
    assert_eq!(s.next_event()["boostDb"], 12.0, "clamped high");
    s.send(r#"{"v":1,"type":"setBoost","boostDb":-3}"#);
    assert_eq!(s.next_event()["boostDb"], 0.0, "clamped low");
    s.send(r#"{"v":1,"type":"setBoost","boostDb":"x"}"#);
    assert_error(&s.next_event(), "bad_message");
}

#[test]
fn set_sound_volume_accepts_numbers_without_emitting_options() {
    let mut s = Sidecar::spawn();
    s.started();
    s.send(r#"{"v":1,"type":"setSoundVolume","volume":0.5}"#);
    s.send(r#"{"v":1,"type":"setSoundVolume","volume":0}"#);
    s.send(r#"{"v":1,"type":"setSoundVolume","volume":7}"#);
    s.send(r#"{"v":1,"type":"setBoost","boostDb":6}"#);
    let v = s.next_event();
    assert_eq!(v["type"], "options", "{v}");
    assert_eq!(v["volume"], 1.0, "{v}");
    assert_eq!(v["boostDb"], 6.0, "{v}");

    s.send(r#"{"v":1,"type":"setSoundVolume","volume":"0.5"}"#);
    assert_error(&s.next_event(), "bad_message");
    s.send(r#"{"v":1,"type":"setSoundVolume"}"#);
    assert_error(&s.next_event(), "bad_message");
}

#[test]
fn option_commands_echo_options() {
    let mut s = Sidecar::spawn();
    s.started();
    s.send(r#"{"v":1,"type":"setVolume","volume":0.3}"#);
    let v = s.next_event();
    assert_eq!((v["type"].as_str(), v["volume"].as_f64()), (Some("options"), Some(0.3)), "{v}");
    s.send(r#"{"v":1,"type":"setLoop","on":true}"#);
    assert_eq!(s.next_event()["loop"], true);
    s.send(r#"{"v":1,"type":"setShuffle","on":true}"#);
    let v = s.next_event();
    assert_eq!((v["volume"].as_f64(), v["loop"].as_bool(), v["shuffle"].as_bool()), (Some(0.3), Some(true), Some(true)), "{v}");
    s.send(r#"{"v":1,"type":"setVolume","volume":7}"#);
    assert_eq!(s.next_event()["volume"], 1.0, "clamped");
    s.send(r#"{"v":1,"type":"setVolume","volume":"x"}"#);
    assert_error(&s.next_event(), "bad_message");
}

#[test]
fn next_and_previous_without_album_do_nothing() {
    let mut s = Sidecar::spawn();
    s.started();
    s.send(r#"{"v":1,"type":"next"}"#);
    s.send(r#"{"v":1,"type":"previous"}"#);
    s.send(r#"{"v":1,"type":"play"}"#);
    // The first event is play's error: next and previous emitted nothing.
    assert_error(&s.next_event(), "invalid_state");
}

#[test]
fn garbage_gives_bad_message_and_process_survives() {
    let mut s = Sidecar::spawn();
    s.started();
    s.send("this is not json");
    assert_error(&s.next_event(), "bad_message");
    s.send(r#"{"v":2,"type":"play"}"#);
    assert_error(&s.next_event(), "bad_message");
    s.send(r#"{"v":1,"type":"nope"}"#);
    assert_error(&s.next_event(), "bad_message");
    s.send("");
    assert!(s.child.try_wait().unwrap().is_none());
    s.send(r#"{"v":1,"type":"play"}"#);
    assert_error(&s.next_event(), "invalid_state");
}

#[test]
fn load_missing_file() {
    let mut s = Sidecar::spawn();
    s.started();
    s.send(r#"{"v":1,"type":"load","path":"/definitely/not/here.mp3"}"#);
    assert_error(&s.next_event(), "file_not_found");
}

#[test]
fn load_fixture() {
    let path = concat!(env!("CARGO_MANIFEST_DIR"), "/../player-core/tests/fixtures/sine_440hz_250ms_44100_mono.wav");
    let mut s = Sidecar::spawn();
    s.started();
    s.send(&serde_json::json!({"v":1,"type":"load","path":path}).to_string());
    let v = s.next_event();
    if v["type"] == "error" {
        assert_error(&v, "no_output_device");
    } else {
        assert_eq!(v["type"], "state", "{v}");
        assert_eq!(v["status"], "stopped");
        let d = v["durationMs"].as_u64().expect("durationMs");
        assert!((245..=255).contains(&d), "duration {d}");
        assert_eq!(v["trackInfo"]["channels"], 1);
    }
}

#[test]
fn position_event_carries_underruns() {
    let path = concat!(env!("CARGO_MANIFEST_DIR"), "/../player-core/tests/fixtures/sine_440hz_250ms_44100_mono.wav");
    let mut s = Sidecar::spawn();
    s.started();
    s.send(&serde_json::json!({"v":1,"type":"load","path":path}).to_string());
    if s.next_event()["type"] == "error" {
        return; // no audio device here, so nothing can play
    }
    s.send(r#"{"v":1,"type":"play"}"#);
    loop {
        let v = s.next();
        if v["type"] == "position" {
            assert!(v["underruns"].is_u64(), "{v}");
            return;
        }
        assert_ne!(v["type"], "ended", "no position event before the track ended");
    }
}

#[test]
fn closing_stdin_exits_zero() {
    let mut s = Sidecar::spawn();
    s.started();
    s.stdin = None;
    let start = Instant::now();
    loop {
        if let Some(status) = s.child.try_wait().unwrap() {
            assert!(status.success());
            return;
        }
        assert!(start.elapsed() < Duration::from_secs(2), "did not exit within 2s");
        thread::sleep(Duration::from_millis(20));
    }
}

#[test]
fn invalid_utf8_line_is_bad_message_and_process_survives() {
    let mut s = Sidecar::spawn();
    s.started();
    s.send_raw(&[0xff, 0xfe, b'\n']);
    assert_error(&s.next_event(), "bad_message");
    assert!(s.child.try_wait().unwrap().is_none());
    s.send(r#"{"v":1,"type":"play"}"#);
    assert_error(&s.next_event(), "invalid_state");
}

#[test]
fn fractional_and_negative_seek_are_accepted() {
    let mut s = Sidecar::spawn();
    s.started();
    s.send(r#"{"v":1,"type":"seek","positionMs":1234.5}"#);
    s.send(r#"{"v":1,"type":"seek","positionMs":-5}"#);
    s.send(r#"{"v":1,"type":"seekRelative","deltaMs":-10000.4}"#);
    s.send(r#"{"v":1,"type":"play"}"#);
    assert_error(&s.next_event(), "invalid_state");
}

#[test]
fn loop_and_stop_sound_commands_are_accepted_and_never_error() {
    let mut s = Sidecar::spawn();
    s.started();
    s.send(r#"{"v":1,"type":"playSound","name":"motor","loop":true}"#);
    s.send(r#"{"v":1,"type":"stopSound","name":"motor"}"#);
    s.send(r#"{"v":1,"type":"stopSound","name":"nope"}"#);
    s.send(r#"{"v":1,"type":"play"}"#);
    // The first event is play's error: the sound commands emitted nothing.
    assert_error(&s.next_event(), "invalid_state");
    assert!(s.child.try_wait().unwrap().is_none());
}

#[test]
fn every_load_clears_lyrics_with_a_new_identity_even_for_the_same_path() {
    let mut s = Sidecar::spawn();
    s.started();
    let path = concat!(env!("CARGO_MANIFEST_DIR"), "/../player-core/tests/fixtures/sine_440hz_250ms_44100_mono.wav");
    for id in 1..=2 {
        s.send(&format!(r#"{{"v":1,"type":"load","path":{}}}"#, serde_json::to_string(path).unwrap()));
        let event = loop {
            let event = s.next();
            if event["type"] == "lyrics" || event["type"] == "error" || event["type"] == "state" { break event; }
        };
        assert_eq!(event, serde_json::json!({"v":1,"type":"lyrics","path":path,"loadId":id,"lyrics":{"kind":"none"}}));
        // Drain the load acknowledgement before issuing the next command.
        loop { let e = s.next(); if e["type"] == "state" || e["type"] == "error" { break; } }
    }
}

#[test]
fn plain_lyrics_are_published_for_single_and_album_loads_and_cleared_on_failure() {
    let mut s = Sidecar::spawn();
    s.started();
    let dir = concat!(env!("CARGO_MANIFEST_DIR"), "/../player-core/tests/fixtures/lyrics");
    let album = std::env::temp_dir().join(format!("plain-lyrics-album-{}", std::process::id()));
    std::fs::create_dir_all(&album).unwrap();
    std::fs::copy(format!("{dir}/vorbis.flac"), album.join("01.flac")).unwrap();
    for command in [serde_json::json!({"v":1,"type":"load","path":format!("{dir}/uslt.mp3")}), serde_json::json!({"v":1,"type":"loadAlbum","path":album,"play":false})] {
        s.send(&command.to_string());
        let reset = loop { let e = s.next(); if e["type"] == "lyrics" { break e; } };
        assert_eq!(reset["lyrics"]["kind"], "none");
        let result = loop { let e = s.next(); if e["type"] == "lyrics" || e["type"] == "error" { break e; } };
        assert_eq!(result["lyrics"]["kind"], "plain", "{result}");
        assert_eq!(result["loadId"], reset["loadId"]);
        assert_eq!(result["path"], reset["path"]);
        assert!(result["lyrics"]["text"].as_str().unwrap().contains("\n\nPaper moon"));
        // Consume the load outcome before issuing another command, including its
        // error on headless hosts. Lyrics must precede a device failure.
        s.send(r#"{"v":1,"type":"setLoop","on":false}"#);
        loop {
            let e = s.next();
            if e["type"] == "error" { assert_error(&e, "no_output_device"); }
            if e["type"] == "options" { break; }
        }
    }
    s.send(r#"{"v":1,"type":"load","path":"/missing-lyrics-file.mp3"}"#);
    let reset = loop { let e = s.next(); if e["type"] == "lyrics" { break e; } };
    assert_eq!(reset["lyrics"]["kind"], "none");
    assert_error(&s.next_event(), "file_not_found");
    std::fs::remove_dir_all(album).unwrap();
}

#[test]
fn embedded_lrc_fixture_crosses_the_protocol_as_effective_timed_cues() {
    let mut s = Sidecar::spawn();
    s.started();
    let path = concat!(env!("CARGO_MANIFEST_DIR"), "/../player-core/tests/fixtures/lyrics/timed.flac");
    s.send(&serde_json::json!({"v":1,"type":"load","path":path}).to_string());
    let reset = loop { let e = s.next(); if e["type"] == "lyrics" { break e; } };
    assert_eq!(reset["lyrics"]["kind"], "none");
    let result = loop { let e = s.next(); if e["type"] == "lyrics" || e["type"] == "error" { break e; } };
    assert_eq!(result["lyrics"], serde_json::json!({"kind":"timed","cues":[
        {"positionMs":1000,"text":"Copper spool test one"},
        {"positionMs":2145,"text":"Copper spool test one"},
        {"positionMs":2800,"text":"Paper moon test two"}
    ]}));
    assert_eq!(result["loadId"], reset["loadId"]);
    assert_eq!(result["path"], reset["path"]);
}

/// A single-file load of a FIFO must answer with an error promptly, not hang the engine.
#[cfg(unix)]
#[test]
fn load_of_a_fifo_errors_promptly() {
    let fifo = std::env::temp_dir().join(format!("stdio_fifo_{}.wav", std::process::id()));
    let _ = std::fs::remove_file(&fifo);
    assert!(Command::new("mkfifo").arg(&fifo).status().unwrap().success());
    let mut s = Sidecar::spawn();
    s.started();
    s.send(&serde_json::json!({"v":1,"type":"load","path":fifo}).to_string());
    let deadline = Instant::now() + Duration::from_secs(5);
    let v = loop {
        let left = deadline.saturating_duration_since(Instant::now());
        let l = s.lines.recv_timeout(left).expect("loading a FIFO blocked the engine");
        let v: Value = serde_json::from_str(&l).unwrap();
        if v["type"] == "error" {
            break v;
        }
    };
    std::fs::remove_file(&fifo).unwrap();
    assert_error(&v, "unsupported_format");
}

#[test]
fn unload_returns_to_empty_and_keeps_options() {
    let path = concat!(env!("CARGO_MANIFEST_DIR"), "/../player-core/tests/fixtures/sine_440hz_250ms_44100_mono.wav");
    let mut s = Sidecar::spawn();
    s.started();
    s.send(r#"{"v":1,"type":"setVolume","volume":0.3}"#);
    assert_eq!(s.next_event()["type"], "options");
    // Unload on an empty player: no error, just a state event.
    s.send(r#"{"v":1,"type":"unload"}"#);
    let v = s.next_event();
    assert_eq!((v["type"].as_str(), v["status"].as_str()), (Some("state"), Some("empty")), "{v}");
    s.send(&serde_json::json!({"v":1,"type":"load","path":path}).to_string());
    let v = s.next_event();
    if v["type"] == "error" {
        return assert_error(&v, "no_output_device");
    }
    s.send(r#"{"v":1,"type":"unload"}"#);
    // Drain until the Empty state arrives (artwork/lyrics events may come first).
    let v = loop {
        let v = s.next_event();
        if v["type"] == "state" && v["status"] == "empty" {
            break v;
        }
    };
    assert_eq!(v["positionMs"], 0);
    assert!(v["durationMs"].is_null() && v["trackInfo"].is_null(), "{v}");
    s.send(r#"{"v":1,"type":"setLoop","on":true}"#);
    let v = s.next_event();
    assert_eq!((v["type"].as_str(), v["volume"].as_f64()), (Some("options"), Some(0.3)), "{v}");
}
