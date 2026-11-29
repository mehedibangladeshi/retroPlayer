# Ticket 03: installed lyrics support and fixture strategy

Investigated 2026-11-29. Scope: findings only; no app/engine source, protocol,
dependencies or window rules changed. These are recommendations for tickets 10–12,
not implemented behavior. No fixture files were added.

## Recommendation and approval boundary

Proceed with plain tagged lyrics and **application-parsed embedded LRC** using the
existing Symphonia dependency. Installed and locked Symphonia packages are **0.6.1**
(`engine/Cargo.toml`, `engine/Cargo.lock`); do not use 0.5 examples with
`StandardTagKey`, `tag.value`, or a separate probe-result metadata object.

**SYLT is not semantically supported.** It survives as raw binary, but Symphonia
does not decode its encoding, language, timestamp units or timed entries. Ticket
12's “where confirmed” condition therefore excludes SYLT/SLT. A custom SYLT parser,
dependency addition or upstream patch requires approval before implementation.
None is necessary for the proposed USLT/©lyr/Vorbis + LRC subset.

There is a second limitation: 0.6.1 does not consistently enforce metadata allocation
limits. The proposed parser/output bounds below are feasible, but **are not a
hard memory bound on probing arbitrary files**. If downstream acceptance requires
such a bound, stop for approval of reader hardening or an isolated metadata worker;
do not silently claim `MetadataOptions` solves it.

## Source evidence and support matrix

All paths in this section are relative to the installed registry root:
`/home/mehedi/.cargo/registry/src/index.crates.io-1949cf8c6b5b557f/`.
Later source references omit the repeated `-0.6.1` directory suffix and use the
same package as the preceding reference when only a module path is shown.
Evidence is direct source inspection, not playback validation. Line numbers refer
to this installed version. External docs/spec requests were unavailable; no external
claim or fixture depends on them.

| Source form | What 0.6.1 exposes | Evidence |
| --- | --- | --- |
| Standard lyrics | `StandardTag::Lyrics(Arc<String>)`; text only, no timed variant | `symphonia-core-0.6.1/src/meta.rs:261`; `symphonia-metadata-0.6.1/src/utils/std_tag.rs:160` is a pass-through mapper |
| ID3v2.3/2.4 USLT | Standard lyrics plus raw key `USLT`, string value, optional `LANGUAGE` and `DESCRIPTION` subfields | `symphonia-metadata-0.6.1/src/id3v2/frames.rs:387`; `id3v2/frames/readers.rs:954–975` |
| ID3v2.2 ULT | Dispatches to the same USLT reader; raw key remains original `ULT` | Same package, `id3v2/frames.rs:285`; readers `FrameInfo.id` |
| MP4/M4A `©lyr` (`0xa9 6c 79 72`) | String data maps to standard lyrics, raw key `©lyr`; multiple data atoms become multiple tags | `symphonia-format-isomp4-0.6.1/src/atoms/mod.rs:421`; `atoms/ilst.rs:260–284,828–829,986` |
| FLAC / Ogg Vorbis `LYRICS` | Case-insensitive standard lyrics mapping; `UNSYNCEDLYRICS` also maps | `symphonia-metadata-0.6.1/src/embedded/vorbis.rs:103,148`; `utils/std_tag.rs:65–71` |
| Embedded LRC in any supported lyrics string | String is preserved; **no LRC timestamp/offset parser** in these mappings | Standard mapper above is a no-op; downstream pure Rust parser required |
| ID3 SYLT / v2.2 SLT | Raw binary tag, `std: None`; original key retained, not timed lyrics | `symphonia-metadata-0.6.1/src/id3v2/frames.rs:240,330`; `frames/readers.rs:791–793` |
| Arbitrary custom tags / sidecar `.lrc` | Not part of the proposed support contract | No automatic scan of filenames, comments, descriptions, TXXX names or iTunes freeform tags; no guessing that another text tag contains lyrics |

`Lyricist` means the writer, not lyric content. APE also has a lyrics mapping in
`symphonia-metadata/src/ape.rs:81`, but is not in the enabled feature list and is
not promised here. WAV is not promised to carry lyrics: the inspected WAVE reader
handles INFO chunks, not a generic embedded ID3 USLT path. A generated WAV is useful
as the no-lyrics/playback baseline, not proof of USLT support in WAV.

### Encoding and language

* ID3 reader encoding bytes: 0 Latin-1, 1 UTF-16 with BOM (BE fallback), 2 UTF-16BE,
  3 UTF-8. Unicode decoding is lossy; malformed sequences can already be U+FFFD
  before application code sees them. Latin-1 controls except LF become U+FFFD.
  See `frames/readers.rs:67–141`. Do not decode the resulting Rust string again.
* USLT description and lyric body use that encoding. `read_string` ends at the
  aligned NUL terminator or frame end (`:219–244`); it does not join later NUL
  separated bodies. Language must be three ASCII alphabetic bytes, is lowercased,
  and XXX (any case) yields no language subfield (`:159–183`). It validates shape,
  not membership in an ISO language registry. Bad encoding indicators/language
  reject that frame; reader errors are logged and skipped by frame dispatch
  (`frames.rs:578–590,694–715`). Structural tag errors can still fail probing.
  Compressed frames are skipped (`frames.rs:552–557,664–669`); encrypted frames
  are not decoded as lyrics. Do not promise lyrics extraction from these forms.
* Vorbis comments are decoded with `String::from_utf8_lossy`, split at the first
  `=`, and mapped case-insensitively (`embedded/vorbis.rs:331–365`). Repeated fields
  are separate tags. A separate LANGUAGE field does not identify the language of
  a particular LYRICS instance; do not associate them by proximity.
* MP4 data type 1 is UTF-8, type 2 is UTF-16BE (lossy paths in `atoms/ilst.rs:106–119`;
  sort-string types also decode). Non-string data is not standard lyrics. The
  locale fields are read and discarded (`:587–594`); no per-lyrics language survives.
* No locale or translation preference UI is added. Preserve all Unicode text as
  text, render through React text nodes, and never interpret lyric markup as HTML.

## Exact API and metadata timing

Use `symphonia::default::get_probe().probe(&hint, mss, FormatOptions::default(),
MetadataOptions::default()) -> Result<Box<dyn FormatReader>>`. Leading and, for
seekable known-length sources, trailing metadata are queued into the returned
reader (`symphonia-core/src/formats/probe.rs:426–470,640–650`). There is no separate
probe metadata queue to consult in this API version.

Read `format.metadata()` after successful probe. `Metadata::current()` returns
the oldest revision; `pop()` advances only if there is a newer one, returning the
discarded revision; the final revision remains available. **Walk revisions with
current/pop and inspect the final current**. `skip_to_latest()` discards earlier
revisions and can discard a lyrics-bearing leading ID3 revision when a container
adds a later revision with no lyrics (`symphonia-core/src/meta.rs:810–842`). The
existing album scan (`engine/crates/player-core/src/album.rs:123–125`) uses
`skip_to_latest`; do not copy that shortcut for candidate collection.

Each `MetadataRevision` has `media.tags` and `per_track: Vec<PerTrackMetadata>`;
each per-track entry has a `track_id` and `metadata.tags`. Select entries matching
the selected audio track ID, not every contained track (`meta.rs:705–737`). Each
`Tag` has `std: Option<StandardTag>` plus `raw: RawTag { key, value, sub_fields }`.
Only accept actual lyric strings; never stringify `RawValue::Binary` as fallback.

FLAC reads all metadata blocks, including Vorbis comments, at initialization
(`symphonia-bundle-flac/src/demuxer.rs:78–193`). Ogg initialization consumes header
packets and appends comment revisions before returning
(`symphonia-format-ogg/src/demuxer.rs:351–365`, `mappings/vorbis.rs:227`). MP4 parses
`meta`/`moov` metadata during construction (`symphonia-format-isomp4/src/demuxer.rs:
228–232,287–288`). Thus ordinary local-file tags are available after probe; LRC
timing is inside the string, **not the metadata revision arrival time**.

The recommendation is one extraction per local track load, in pure player-core,
on a non-real-time worker. No decoding, disk I/O or parsing in the audio callback.
Handle both single-file load and album track transitions through the same path.
Clear prior lyrics immediately with a track-identified `none`; accept results only
for the current track/load generation (same-path reloads included). Ticket 10 must
specify the additive v1 event in PROTOCOL.md first and mirror Rust/TS types.
Late windows receive the cached current result. Do not scan whole albums eagerly.
Chained Ogg/dynamic metadata is not promised by this local-file subset; later
support needs explicit revision/track-reset handling and tests.

## Proposed deterministic selection

1. Gather bounded candidates from all available revisions: selected per-track tags
   first, then media tags. Prefer `StandardTag::Lyrics`; allow only string-valued
   raw aliases USLT/ULT, ©lyr, LYRICS, UNSYNCEDLYRICS when no standard mapping exists.
   Do not count a tag's raw and standard views twice.
2. Normalize newlines (CRLF/CR to LF), remove one leading U+FEFF, remove NULs, and
   reject an all-whitespace result. Preserve other text and stanza breaks. Remove
   remaining C0 controls except LF/TAB. Symphonia's prior lossy replacements remain.
3. Classify each usable candidate with the LRC rules below. Any valid timed
   candidate wins over any plain candidate; never merge different translations.
4. Within the same kind: selected per-track scope wins; USLT with an empty/missing
   description precedes described variants; absent/XXX/und language precedes other
   languages; other languages sort lexically by normalized code. Next prefer the
   newest revision, then original tag order. No implicit English or OS-language
   preference. MP4/Vorbis unavailable language counts as absent. Test this order.
5. If no usable timed candidate, choose the first usable plain candidate by that
   ordering. Otherwise `none`. An unsupported SYLT-only track is `none`, not a
   playback failure. An oversized/invalid candidate must not hide a later valid one.

## Proposed LRC timestamp and offset rules

These are the application's bounded subset, not a claim that LRC has one universal
specification. Parse only supported lyric-tag text; no external LRC/network lookup.

* A cue line starts with one or more adjacent `[minutes:ss]`, `[minutes:ss.f]`,
  `[minutes:ss.ff]` or `[minutes:ss.fff]` markers. Minutes are 1–4 ASCII digits,
  seconds exactly two digits in 00–59. Fractions mean tenths/hundredths/milliseconds
  (`[00:01.2]` = 1200 ms). Reject signs, colon fractions, hours and >3 fractional
  digits. Use checked integer arithmetic; never floats.
* Each leading marker repeats the remainder of the line at that time. Empty
  timed text is a valid blank cue to clear highlighting during an instrumental
  gap, but at least one cue must have non-whitespace text to classify as timed.
* Standalone `[offset:+N]`, `[offset:N]` or `[offset:-N]` uses integer milliseconds.
  Last valid offset in the candidate wins, applies globally even when written
  after cues, and must be within ±600000 ms. Invalid offsets are ignored.
  Explicit convention: **effectiveMs = max(0, timestampMs + offsetMs)**; positive
  delays a cue and negative advances it. Pin this sign with tests. Do not apply
  offset twice or adjust the engine's playback clock.
* Ignore standalone `[ar:...]`, `[al:...]`, `[ti:...]`, `[by:...]`, `[re:...]`,
  `[ve:...]`, `[length:...]` metadata lines when producing timed cues; they never
  override track tags/duration. Unknown metadata and malformed cue lines produce
  no cues. If a line begins with a timestamp sequence but one marker is malformed,
  discard that entire cue line. In a timed candidate, untimed prose is ignored;
  if there are no usable timed cues, display the normalized original text as plain
  (including bracket notation) rather than inventing times or deleting content.
* Enhanced word markers such as `<00:01.20>` inside a valid cue are literal text;
  no word-level synchronization, karaoke interpolation or SYLT frame conversion.
* After offset, stable-sort by effective time. At equal times join distinct texts
  with LF in original order; identical time/text pairs collapse. A blank cue is
  retained only if no nonblank text exists at that time. Store integer ms.
* Bound effective time to 24 hours; discard cues beyond it. Keep valid times beyond
  known track duration unchanged (unreachable), instead of crowding them at the
  duration endpoint. Authorized line seeks use the engine's existing [0,duration]
  clamping. Unknown duration never means a zero clamp.
* At engine position p, current is the last cue with time <= p, or none before the
  first cue. A blank cue clears the active lyric. Recompute on engine events after
  pause, stop and backward seek; clear on track replacement. Click sends the
  effective cue time through the existing authorized album-view seek path and
  waits for engine position. No new seek authority for the J-Flap.

## Proposed malformed-input and resource limits

* Maximum 32 accepted candidates and 1 MiB aggregate decoded candidate UTF-8 bytes
  across at most 64 revisions and 4096 inspected tags. Candidate limit: 64 KiB
  UTF-8, 2048 logical lines, 4096 bytes per line. Check lengths before copies or
  splitting; reject oversized candidates completely, do not truncate silently.
  Skip individually oversized candidates and continue within the scan budget.
* Maximum 16 timestamps per line, 4096 expanded cues and 256 KiB output UTF-8
  (including duplicate-time joins). Exceeding a limit rejects that candidate;
  continue candidate selection. Bounds apply to plain fallback too. Use a linear
  scanner followed by bounded sorting, not a backtracking regex or unbounded list.
* Invalid optional lyrics are `none`/fallback and a bounded diagnostic, never an
  audio error, panic, or full lyric dump. A failed metadata worker clears lyrics
  but does not stop an already successful audio load. Structural media failures
  that already prevent decoding remain ordinary load errors; this spike does not
  promise recovery of corrupt containers.
* `MetadataOptions.limit_tag_bytes` exists (`symphonia-core/src/meta.rs:105–128`)
  but ID3 `Id3v2Reader::try_new` ignores `_opts` (`id3v2/mod.rs:557`). Vorbis has
  `TODO: Apply a limit` before allocating comments (`embedded/vorbis.rs:389–397`),
  and MP4 data allocation has the same TODO (`atoms/ilst.rs:597–604`). These parser
  budgets only bound work **after** Symphonia has read metadata. Keep this known
  upstream limitation explicit; no new hard-memory guarantee is approved here.

## Tiny fixture provenance and downstream red-first checks

Use only generated silence and these newly authored test strings, dedicated here
under CC0-1.0: `Copper spool test one`, `Paper moon test two`, `টেপ পরীক্ষা`, and
`テープ試験`. No recording, commercial lyric, mockup lyric, downloaded media or
copied upstream fixture is needed. Keep text as LF with a final newline.

For actual audio containers, generate 0.25 s of 44.1 kHz mono silence locally with
the already installed `/usr/bin/ffmpeg` (record `ffmpeg -version`, command and SHA-256
per artifact). Example base generation: `ffmpeg -f lavfi -i
anullsrc=r=44100:cl=mono -t 0.25 -map_metadata -1 -c:a flac silence.flac`.
Generation is an offline development step, **not** a runtime/test/CI dependency;
commit tiny outputs plus a provenance README in the downstream ticket. No binary
fixtures were generated in this spike. Licensing is based on original silence and
original text, not on assuming an encoder's example media is redistributable.

| Fixture family | Generation and proof required before claiming support |
| --- | --- |
| USLT | Encode silence as MP3 (`libmp3lame` if available); prepend a tiny authored ID3v2.3 USLT frame (encoding byte, `eng`, terminated empty description, text) with correct BE frame size and syncsafe tag size. Add UTF-16/BOM and v2.4 UTF-8 variants, multilingual/XXX and nonempty-description cases. Avoid depending on ffmpeg's choice of metadata frame for `lyrics`. |
| ©lyr | Encode silence to M4A/AAC with `-metadata lyrics=...`; inspect the resulting `moov/udta/meta/ilst/©lyr/data` and its text type, then assert extraction. ALAC variant is optional container coverage, not another parser. |
| Vorbis | Encode generated silence as FLAC and Ogg/Vorbis (`libvorbis` if available) with `-metadata LYRICS=...`; verify actual comment keys. Include lowercase `lyrics`, `UNSYNCEDLYRICS`, duplicate fields, and absent fields. FLAC covers the shared comment reader but cannot alone prove the Ogg initialization path. |
| Embedded LRC | Reuse each supported tag family with `[offset:-200]`, `[00:01.2][00:02.345]Copper spool test one`, `[00:03]Paper moon test two`. Expected first two effective times: 1000 and 2145 ms. Include separate plain-vs-timed candidates. |
| No lyrics / unsupported | Generated WAV/silence and SYLT-only raw frame. SYLT must yield no supported lyrics; never present a fabricated timed success. |
| Malformed and budgets | Generate in tests: invalid ID3 encoding/language, malformed UTF-8, truncated frame lengths, oversized text, 33 candidates, excessive lines/markers, offset overflow, mixed prose, blank cues, duplicates and out-of-order times. No large committed files. |

Small hand-built metadata-only buffers are appropriate Rust parser unit fixtures,
but are not playable media. Keep at least one decodable container per required tag
family for integration and CDP; verify audio still decodes when a lyric candidate
is rejected. If an optional local encoder is unavailable, use an original generated
PCM/container recipe or return fixture generation for approval, without adding a
package dependency or substituting copyrighted files.

Downstream TDD sequence: ticket 11 first fails Rust tests for actual USLT/©lyr/
Vorbis extraction, scope/revision collection, language selection, bounds and
no-lyrics replacement, then implements the pure core extractor. Ticket 12 first
fails Rust tests for every timing rule above, then implements the parser. Node
tests prove stale same-path generation rejection, late-window replay and position
selection (before first, equal time, pause, stop, backward seek and track reset).
CDP must drive a real tagged generated fixture across sidecar → main → preload →
album view, including plain text safety, line seek acknowledgement and manual vs
programmatic scroll/follow. Run the mandated pnpm/Rust checks when those tickets
change code. This documentation-only spike changes no behavior and creates no
artificial app/test or engine test file solely to test Markdown.

## Verification limits

Read AGENTS.md and docs/WINDOWS.md first, the ticket in full, the implementation
plan, the mockup lyrics section and tickets 10–12; inspected installed sources
listed above and the locked feature list. No cargo/pnpm suites, app launch, audio
playback or CDP were run: no code or UI changed. Runtime fixture extraction and
cross-platform behavior remain downstream validation, not claims of this spike.
