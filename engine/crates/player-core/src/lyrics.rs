//! Optional local-file metadata. Runs on the caller's non-real-time load thread.
use std::path::Path;
use symphonia::core::{
    formats::{FormatOptions, TrackType, probe::Hint},
    io::MediaSourceStream,
    meta::{Metadata, MetadataOptions, RawValue, StandardTag, Tag},
};

/// Metadata failure is absence, never an audio failure. No external files are searched.
pub fn read_plain_lyrics(path: &Path) -> Option<String> {
    match read_lyrics(path)? {
        Lyrics::Plain(text) => Some(text),
        Lyrics::Timed(_) => None,
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct LyricCue {
    pub position_ms: u64,
    pub text: String,
}
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Lyrics {
    Plain(String),
    Timed(Vec<LyricCue>),
}

pub fn read_lyrics(path: &Path) -> Option<Lyrics> {
    let mss = MediaSourceStream::new(Box::new(crate::album::open_regular(path).ok()?), Default::default());
    let mut hint = Hint::new();
    if let Some(ext) = path.extension().and_then(|s| s.to_str()) {
        hint.with_extension(ext);
    }
    let mut format = symphonia::default::get_probe()
        .probe(
            &hint,
            mss,
            FormatOptions::default(),
            MetadataOptions::default(),
        )
        .ok()?;
    let track = format.default_track(TrackType::Audio)?.id;
    select_lyrics(format.metadata(), track)
}

// These budgets bound application work after probing, not Symphonia's allocations.
const MAX_BYTES: usize = 64 * 1024;
fn normalize(text: &str) -> Option<String> {
    if text.len() > MAX_BYTES {
        return None;
    }
    let text = text.strip_prefix('\u{feff}').unwrap_or(text);
    let mut out = String::with_capacity(text.len());
    let mut chars = text.chars().peekable();
    let (mut lines, mut width) = (1, 0);
    while let Some(mut c) = chars.next() {
        if c == '\r' {
            if chars.peek() == Some(&'\n') {
                chars.next();
            }
            c = '\n';
        }
        if c < ' ' && c != '\n' && c != '\t' {
            continue;
        }
        if c == '\n' {
            lines += 1;
            width = 0;
        } else {
            width += c.len_utf8();
        }
        if lines > 2048 || width > 4096 {
            return None;
        }
        out.push(c);
    }
    (!out.trim().is_empty()).then_some(out)
}

/// Outer None rejects an over-budget candidate; inner None preserves plain fallback.
fn parse_lrc(text: &str) -> Option<Option<Vec<LyricCue>>> {
    let mut cues = Vec::new();
    let mut offset = 0i64;
    let mut bytes = 0;
    for line in text.lines() {
        if let Some(value) = line
            .strip_prefix("[offset:")
            .and_then(|v| v.strip_suffix(']'))
        {
            let digits = value.strip_prefix(['+', '-']).unwrap_or(value);
            if !digits.is_empty()
                && digits.bytes().all(|b| b.is_ascii_digit())
                && let Ok(n) = value.parse::<i64>()
                && (-600000..=600000).contains(&n)
            {
                offset = n;
            }
            continue;
        }
        let mut rest = line;
        let mut times = Vec::new();
        while let Some(tail) = rest.strip_prefix('[') {
            let Some((marker, after)) = tail.split_once(']') else {
                times.clear();
                break;
            };
            let Some(time) = timestamp(marker) else {
                times.clear();
                break;
            };
            times.push(time);
            if times.len() > 16 {
                return None;
            }
            rest = after;
        }
        for time in times {
            bytes += rest.len();
            if cues.len() >= 4096 || bytes > 256 * 1024 {
                return None;
            }
            cues.push(LyricCue {
                position_ms: time,
                text: rest.into(),
            });
        }
    }
    for cue in &mut cues {
        cue.position_ms = (cue.position_ms as i64 + offset).max(0) as u64;
    }
    cues.retain(|c| c.position_ms <= 86400000);
    cues.sort_by_key(|c| c.position_ms); // Stable: equal-time text retains tag order.
    let mut merged: Vec<LyricCue> = Vec::new();
    let mut texts: Vec<String> = Vec::new();
    let flush = |merged: &mut Vec<LyricCue>, texts: &mut Vec<String>, time| {
        let nonblank: Vec<_> = texts
            .iter()
            .filter(|t| !t.trim().is_empty())
            .map(String::as_str)
            .collect();
        merged.push(LyricCue {
            position_ms: time,
            text: nonblank.join("\n"),
        });
        texts.clear();
    };
    let mut time = 0;
    for cue in cues {
        if !texts.is_empty() && cue.position_ms != time {
            flush(&mut merged, &mut texts, time);
        }
        time = cue.position_ms;
        if !texts.contains(&cue.text) {
            texts.push(cue.text);
        }
    }
    if !texts.is_empty() {
        flush(&mut merged, &mut texts, time);
    }
    if merged.iter().map(|c| c.text.len()).sum::<usize>() > 256 * 1024 {
        return None;
    }
    Some(
        merged
            .iter()
            .any(|c| !c.text.trim().is_empty())
            .then_some(merged),
    )
}

fn timestamp(marker: &str) -> Option<u64> {
    let (minutes, seconds) = marker.split_once(':')?;
    if !(1..=4).contains(&minutes.len()) || !minutes.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    let (seconds, fraction) = seconds
        .split_once('.')
        .map_or((seconds, None), |(s, f)| (s, Some(f)));
    if seconds.len() != 2 || !seconds.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    let seconds = seconds.parse::<u64>().ok()?;
    if seconds > 59 {
        return None;
    }
    let fraction = match fraction {
        None => 0,
        Some(f) if (1..=3).contains(&f.len()) && f.bytes().all(|b| b.is_ascii_digit()) => {
            f.parse::<u64>().ok()? * 10u64.pow(3 - f.len() as u32)
        }
        _ => return None,
    };
    minutes
        .parse::<u64>()
        .ok()?
        .checked_mul(60000)?
        .checked_add(seconds * 1000 + fraction)
}

fn text(tag: &Tag) -> Option<&str> {
    match &tag.std {
        Some(StandardTag::Lyrics(s)) => Some(s),
        None if ["USLT", "ULT", "©lyr", "LYRICS", "UNSYNCEDLYRICS"]
            .iter()
            .any(|k| tag.raw.key.eq_ignore_ascii_case(k)) =>
        {
            if let RawValue::String(s) = &tag.raw.value {
                Some(s)
            } else {
                None
            }
        }
        _ => None,
    }
}
fn sub<'a>(tag: &'a Tag, name: &str) -> Option<&'a str> {
    tag.raw.sub_fields.as_ref()?.iter().find_map(|f| {
        if f.field == name
            && let RawValue::String(s) = &f.value
        {
            return Some(s.as_str());
        }
        None
    })
}

type Rank = (bool, bool, String, std::cmp::Reverse<usize>, usize);
#[cfg(test)]
fn select(metadata: Metadata<'_>, track: u32) -> Option<String> {
    match select_lyrics(metadata, track)? {
        Lyrics::Plain(text) => Some(text),
        Lyrics::Timed(_) => None,
    }
}
fn select_lyrics(mut metadata: Metadata<'_>, track: u32) -> Option<Lyrics> {
    let mut best: Option<((bool, Rank), Lyrics)> = None;
    let (mut inspected, mut accepted, mut bytes) = (0, 0, 0);
    for revision in 0..64 {
        let Some(rev) = metadata.current() else {
            break;
        };
        let scoped = rev
            .per_track
            .iter()
            .filter(|t| t.track_id == u64::from(track))
            .flat_map(|t| t.metadata.tags.iter().map(|t| (false, t)))
            .chain(rev.media.tags.iter().map(|t| (true, t)));
        for (media, tag) in scoped {
            if inspected >= 4096 || accepted >= 32 {
                return best.map(|(_, s)| s);
            }
            inspected += 1;
            let Some(raw) = text(tag) else {
                continue;
            };
            if raw.len() > MAX_BYTES || bytes + raw.len() > 1024 * 1024 {
                continue;
            }
            let Some(normalized) = normalize(raw) else {
                continue;
            };
            bytes += raw.len();
            let Some(timed) = parse_lrc(&normalized) else {
                continue;
            };
            accepted += 1;
            let plain = timed.is_none();
            let lyrics = timed.map_or_else(|| Lyrics::Plain(normalized), Lyrics::Timed);
            let uslt =
                tag.raw.key.eq_ignore_ascii_case("USLT") || tag.raw.key.eq_ignore_ascii_case("ULT");
            let described = uslt && sub(tag, "DESCRIPTION").is_some_and(|s| !s.is_empty());
            let language = if uslt {
                sub(tag, "LANGUAGE").unwrap_or("")
            } else {
                ""
            };
            let language = if language.len() == 3
                && !language.eq_ignore_ascii_case("xxx")
                && !language.eq_ignore_ascii_case("und")
            {
                language.to_ascii_lowercase()
            } else {
                String::new()
            };
            let rank = (
                media,
                described,
                language,
                std::cmp::Reverse(revision),
                inspected,
            );
            let rank = (plain, rank);
            if best.as_ref().is_none_or(|(r, _)| rank < *r) {
                best = Some((rank, lyrics));
            }
        }
        if metadata.pop().is_none() {
            break;
        }
    }
    best.map(|(_, s)| s)
}

#[cfg(test)]
mod tests {
    use super::*;
    use symphonia::core::meta::{
        MetadataBuilder, MetadataInfo, MetadataLog, PerTrackMetadata, RawTag, RawTagSubField, Tag,
    };
    fn tag(text: &str, lang: &str, description: &str) -> Tag {
        Tag::new(RawTag::new_with_sub_fields(
            "USLT",
            text.to_string(),
            vec![
                RawTagSubField::new("LANGUAGE", lang.to_string()),
                RawTagSubField::new("DESCRIPTION", description.to_string()),
            ]
            .into_boxed_slice(),
        ))
    }
    fn log(tags: Vec<Tag>) -> MetadataLog {
        let mut log = MetadataLog::default();
        let mut rev = MetadataBuilder::new(MetadataInfo {
            metadata: symphonia::core::meta::METADATA_ID_NULL,
            short_name: "test",
            long_name: "test",
        })
        .build();
        rev.media.tags = tags;
        log.push(rev);
        log
    }
    #[test]
    fn rejected_lrc_candidates_do_not_consume_the_accepted_candidate_budget() {
        let invalid = "[00:01]".repeat(17) + "bad";
        let mut tags: Vec<_> = (0..32).map(|_| tag(&invalid, "", "")).collect();
        tags.push(tag("valid fallback", "eng", ""));
        assert_eq!(
            select(log(tags).metadata(), 1).as_deref(),
            Some("valid fallback")
        );
    }
    #[test]
    fn lrc_malformed_blank_bounds_and_timed_precedence() {
        let raw = "[ar:Metadata]\nprose\n[00:01][00:99]bad\n[00:02.1234]bad\n[00:02:12]bad\n[-1:02]bad\n[00:01]start\n[00:02] \n[00:03]<00:01.20>literal\n[1440:01]too late";
        assert_eq!(
            parse_lrc(raw).unwrap().unwrap(),
            vec![
                LyricCue {
                    position_ms: 1000,
                    text: "start".into()
                },
                LyricCue {
                    position_ms: 2000,
                    text: String::new()
                },
                LyricCue {
                    position_ms: 3000,
                    text: "<00:01.20>literal".into()
                },
            ]
        );
        assert_eq!(parse_lrc("[00:01]\n[00:02] ").unwrap(), None);
        assert!(parse_lrc(&("[00:01]".repeat(17) + "bad")).is_none());
        assert!(parse_lrc(&("[00:01]".repeat(16) + &"x".repeat(4000) + "\n").repeat(5)).is_none());
        assert!(parse_lrc(&("[00:01]".repeat(16) + "x\n").repeat(257)).is_none());
        let mut m = log(vec![
            tag("preferred plain", "", ""),
            tag("[00:01]timed", "jpn", "translation"),
        ]);
        assert!(matches!(
            select_lyrics(m.metadata(), 1),
            Some(Lyrics::Timed(_))
        ));
        let mut m = log(vec![
            tag(&("[00:01]".repeat(17) + "bad"), "", ""),
            tag("fallback", "eng", ""),
        ]);
        assert_eq!(select(m.metadata(), 1).as_deref(), Some("fallback"));
        assert_eq!(
            parse_lrc("[00:01]literal\n[offset:invalid]\n[offset:-600001]")
                .unwrap()
                .unwrap()[0]
                .position_ms,
            1000
        );
    }
    #[test]
    fn lrc_fractions_repeats_offsets_and_duplicates() {
        let cues = parse_lrc("[00:03]third\n[00:01.2][00:02.345]first\n[00:01.20]first\n[00:01.200]second\n[offset:+500]\n[offset:-200]").unwrap().unwrap();
        assert_eq!(
            cues,
            vec![
                LyricCue {
                    position_ms: 1000,
                    text: "first\nsecond".into()
                },
                LyricCue {
                    position_ms: 2145,
                    text: "first".into()
                },
                LyricCue {
                    position_ms: 2800,
                    text: "third".into()
                },
            ]
        );
        assert_eq!(
            parse_lrc("[00:01]delayed\n[offset:200]").unwrap().unwrap()[0].position_ms,
            1200
        );
    }
    #[test]
    fn normalizes_without_losing_stanzas_and_rejects_limits_before_fallback() {
        for bad in [
            "x".repeat(65537),
            "x".repeat(4097),
            "\n".repeat(2048),
            " \t\r\0".into(),
        ] {
            let mut m = log(vec![
                tag(&bad, "", ""),
                tag("\u{feff}Copper\r\n\rmoon\0\u{1}\t\n", "", ""),
            ]);
            assert_eq!(
                select(m.metadata(), 1).as_deref(),
                Some("Copper\n\nmoon\t\n")
            );
        }
    }
    #[test]
    fn aggregate_budget_and_aliases_are_bounded() {
        let large = ("x".repeat(4095) + "\n").repeat(16);
        let mut tags: Vec<_> = (0..16).map(|_| tag(&large, "eng", "")).collect();
        tags.push(tag("outside aggregate budget", "", ""));
        assert_eq!(
            select(log(tags).metadata(), 1).as_deref(),
            Some(large.as_str())
        );
        for alias in ["ULT", "©lyr", "lyrics", "UNSYNCEDLYRICS"] {
            let mut m = log(vec![Tag::new(RawTag::new(alias, "Copper spool"))]);
            assert_eq!(select(m.metadata(), 1).as_deref(), Some("Copper spool"));
        }
    }
    #[test]
    fn selection_uses_scope_description_language_then_revision_and_order() {
        let mut m = log(vec![
            tag("described", "", "translation"),
            tag("english", "eng", ""),
            tag("japanese", "jpn", ""),
            tag("unknown", "XXX", ""),
        ]);
        assert_eq!(select(m.metadata(), 1).as_deref(), Some("unknown"));
        let mut m = log(vec![tag("japanese", "jpn", ""), tag("english", "eng", "")]);
        assert_eq!(select(m.metadata(), 1).as_deref(), Some("english"));
        let mut newer = MetadataBuilder::new(MetadataInfo {
            metadata: symphonia::core::meta::METADATA_ID_NULL,
            short_name: "test",
            long_name: "test",
        })
        .build();
        newer.media.tags = vec![tag("newest", "eng", ""), tag("later", "eng", "")];
        m.push(newer.clone());
        assert_eq!(select(m.metadata(), 1).as_deref(), Some("newest"));
        newer.per_track = vec![
            PerTrackMetadata {
                track_id: 99,
                metadata: Default::default(),
            },
            PerTrackMetadata {
                track_id: 1,
                metadata: Default::default(),
            },
        ];
        newer.per_track[0].metadata.tags = vec![tag("wrong track", "", "")];
        newer.per_track[1].metadata.tags = vec![tag("selected", "jpn", "description")];
        m.push(newer);
        assert_eq!(select(m.metadata(), 1).as_deref(), Some("selected"));
    }
    #[test]
    fn bounded_scan_skips_binary_and_unrelated_tags_and_keeps_leading_revisions() {
        let mut m = log(vec![
            Tag::new(RawTag::new("SYLT", vec![1u8, 2].into_boxed_slice())),
            Tag::new(RawTag::new("COMMENT", "wrong")),
            tag("leading", "", ""),
        ]);
        m.push(
            MetadataBuilder::new(MetadataInfo {
                metadata: symphonia::core::meta::METADATA_ID_NULL,
                short_name: "test",
                long_name: "test",
            })
            .build(),
        );
        assert_eq!(select(m.metadata(), 1).as_deref(), Some("leading"));
        let mut tags: Vec<_> = (0..32).map(|_| tag("accepted", "eng", "")).collect();
        tags.push(tag("outside budget", "", ""));
        assert_eq!(select(log(tags).metadata(), 1).as_deref(), Some("accepted"));
        let mut tags: Vec<_> = (0..4096)
            .map(|_| Tag::new(RawTag::new("COMMENT", "x")))
            .collect();
        tags.push(tag("outside tag scan", "", ""));
        assert_eq!(select(log(tags).metadata(), 1), None);
        let mut m = MetadataLog::default();
        for _ in 0..64 {
            m.push(
                MetadataBuilder::new(MetadataInfo {
                    metadata: symphonia::core::meta::METADATA_ID_NULL,
                    short_name: "test",
                    long_name: "test",
                })
                .build(),
            );
        }
        m.push(
            log(vec![tag("outside revision scan", "", "")])
                .metadata()
                .current()
                .unwrap()
                .clone(),
        );
        assert_eq!(select(m.metadata(), 1), None);
    }
}
