use player_core::{Decoder, lyrics::read_plain_lyrics};
use std::path::Path;

#[test]
fn tagged_silence_extracts_unicode_stanzas_and_still_decodes() {
    let dir = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/lyrics");
    for name in [
        "uslt.mp3",
        "uslt-utf8.mp3",
        "mp4.m4a",
        "vorbis.flac",
        "vorbis.ogg",
    ] {
        let path = dir.join(name);
        assert_eq!(
            read_plain_lyrics(&path).as_deref(),
            Some("Copper spool test one\n\nPaper moon test two\nটেপ পরীক্ষা\nテープ試験\n"),
            "{name}"
        );
        assert!(
            Decoder::open(&path)
                .unwrap()
                .next_block(&mut Vec::new())
                .unwrap(),
            "{name}"
        );
    }
    for name in ["malformed.mp3", "sylt.mp3"] {
        let path = dir.join(name);
        assert_eq!(read_plain_lyrics(&path), None);
        assert!(
            Decoder::open(&path)
                .unwrap()
                .next_block(&mut Vec::new())
                .unwrap()
        );
    }
    assert_eq!(read_plain_lyrics(&dir.join("missing.mp3")), None);
    assert_eq!(
        read_plain_lyrics(&dir.join("../sine_440hz_250ms_44100_mono.wav")),
        None
    );
}

#[test]
fn rejected_id3_candidates_do_not_hide_valid_lyrics_or_break_audio() {
    // Build small/malformed metadata at test time; no encoder or large fixture needed.
    let dir = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/lyrics");
    let base = std::fs::read(dir.join("uslt-utf8.mp3")).unwrap();
    let size = base[6..10]
        .iter()
        .fold(0usize, |n, b| (n << 7) | usize::from(*b));
    let audio = &base[10 + size..];
    let frame = |body: Vec<u8>| {
        let mut out = b"USLT".to_vec();
        out.extend_from_slice(&(body.len() as u32).to_be_bytes());
        out.extend_from_slice(&[0, 0]);
        out.extend(body);
        out
    };
    let mut frames = Vec::new();
    for body in [
        b"\xffeng\0invalid encoding".to_vec(),
        b"\x03!??\0invalid language".to_vec(),
        [b"\x03eng\0".as_slice(), "x".repeat(65537).as_bytes()].concat(),
        b"\x03eng\0 \r\n\t".to_vec(),
        b"\x03eng\0lossy \xff\n".to_vec(),
    ] {
        frames.extend(frame(body));
    }
    let n = frames.len();
    let mut file = b"ID3\x03\0\0".to_vec();
    file.extend([21, 14, 7, 0].map(|shift| ((n >> shift) & 127) as u8));
    file.extend(frames);
    file.extend(audio);
    let path = std::env::temp_dir().join(format!("lyrics-rejected-{}.mp3", std::process::id()));
    std::fs::write(&path, file).unwrap();
    assert_eq!(read_plain_lyrics(&path).as_deref(), Some("lossy �\n"));
    assert!(
        Decoder::open(&path)
            .unwrap()
            .next_block(&mut Vec::new())
            .unwrap()
    );
    std::fs::remove_file(path).unwrap();
}
