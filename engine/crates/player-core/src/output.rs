//! cpal output stream fed by a lock-free ring buffer.
//!
//! The player thread pushes interleaved `f32` samples (already resampled to the
//! device's native rate and mapped to its channel count) into an `rtrb` ring.
//! The real-time audio callback pops from the ring and converts to the device's
//! sample format. All cross-thread state is atomics; the callback never locks.
//!
//! Short UI sounds (key clicks) are mixed on top in the same callback: each one
//! is a pre-converted `Clip` handed over through a second small ring.

use std::sync::{Arc, Mutex, OnceLock};
use std::thread::{self, JoinHandle, Thread};
use std::time::Duration;
use std::sync::atomic::{AtomicBool, AtomicU32, AtomicU64, Ordering};

use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
use cpal::{FromSample, I24, Sample, SampleFormat, SizedSample, Stream, StreamConfig, U24};
use rtrb::{Consumer, Producer, RingBuffer};

use crate::error::{ErrorCode, PlayerError};
use crate::levels::{FFT_SIZE, Levels, analyze};
use crate::limiter::Limiter;

/// Frames of f32 scratch the callback runs the limiter on. cpal does not tell
/// us the callback buffer size up front, so this is generous (~170 ms at
/// 48 kHz) and `Music::render` loops over it when a callback asks for more.
const SCRATCH_FRAMES: usize = 8192;

/// Boost in dB clamped to the limiter's 0..=12 range; NaN is 0 (no boost).
pub(crate) fn clamp_boost_db(db: f32) -> f32 {
    if db.is_nan() { 0.0 } else { db.clamp(0.0, 12.0) }
}

/// A short sound in the device's format (interleaved, device rate and channels),
/// mixed on top of the music. The control side keeps its own reference to each
/// clip for as long as the stream lives, so the callback dropping a finished
/// voice only decrements the count and never frees memory.
pub type Clip = Arc<[f32]>;

/// Clips that can sound at once; a new one is dropped when all are busy.
const MAX_VOICES: usize = 4;

struct Voice {
    clip: Clip,
    pos: usize,
    looping: bool,
}

/// Control-to-callback command. Dropping a clip `Arc` in the callback is fine
/// only because the control side (`Sound`) keeps its cached clip alive.
enum Cmd {
    Play(Clip),
    Loop(Clip),
    Stop(Clip),
}

/// Callback-side mixer for clips.
struct Mixer {
    incoming: Consumer<Cmd>,
    voices: [Option<Voice>; MAX_VOICES],
}

impl Mixer {
    fn new(incoming: Consumer<Cmd>) -> Self {
        Mixer { incoming, voices: Default::default() }
    }

    fn start(&mut self, clip: Clip, looping: bool) {
        if clip.is_empty() {
            return;
        }
        if let Some(slot) = self.voices.iter_mut().find(|s| s.is_none()) {
            *slot = Some(Voice { clip, pos: 0, looping });
        }
    }

    /// Add active clips onto `out` (which already holds music or silence).
    /// Runs inside the audio callback: no allocation, locking or blocking.
    fn mix<T>(&mut self, out: &mut [T], gain: f32)
    where
        T: Sample + FromSample<f32>,
        f32: FromSample<T>,
    {
        while let Ok(cmd) = self.incoming.pop() {
            match cmd {
                Cmd::Play(clip) => self.start(clip, false),
                Cmd::Loop(clip) => {
                    let running = self
                        .voices
                        .iter()
                        .flatten()
                        .any(|v| v.looping && Arc::ptr_eq(&v.clip, &clip));
                    if !running {
                        self.start(clip, true);
                    }
                }
                Cmd::Stop(clip) => {
                    for slot in &mut self.voices {
                        if slot.as_ref().is_some_and(|v| Arc::ptr_eq(&v.clip, &clip)) {
                            *slot = None;
                        }
                    }
                }
            }
        }
        if self.voices.iter().all(Option::is_none) {
            return;
        }
        if gain > 0.0 {
            for (i, dst) in out.iter_mut().enumerate() {
                let mut s = f32::from_sample(*dst);
                for v in self.voices.iter().flatten() {
                    let idx = v.pos + i;
                    // Loop voices are never empty (rejected in `start`).
                    if let Some(x) = v.clip.get(if v.looping { idx % v.clip.len() } else { idx }) {
                        s += x * gain;
                    }
                }
                *dst = T::from_sample(s.clamp(-1.0, 1.0));
            }
        }
        // Muted voices still advance so clips keep their timing.
        for slot in &mut self.voices {
            if let Some(v) = slot {
                v.pos += out.len();
                if v.looping {
                    v.pos %= v.clip.len();
                } else if v.pos >= v.clip.len() {
                    *slot = None;
                }
            }
        }
    }
}

/// The device's native output format; the player must feed exactly this.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct OutputConfig {
    pub sample_rate: u32,
    pub channels: u16,
}

/// Knob position 0..1 to linear gain: 0 is mute, otherwise 10^(2(v-1)), i.e.
/// -40 dB..0 dB. Out-of-range values clamp; NaN is treated as 0 (mute), the
/// safe choice for a corrupted input.
pub fn gain_for(volume: f32) -> f32 {
    if volume.is_nan() || volume <= 0.0 {
        return 0.0;
    }
    10f32.powf(2.0 * (volume.min(1.0) - 1.0))
}

/// Clamp a volume to 0..=1, treating NaN as mute.
pub(crate) fn clamp_volume(volume: f32) -> f32 {
    if volume > 0.0 { volume.min(1.0) } else { 0.0 }
}

/// State shared between the control side and the audio callback. Atomics only.
#[derive(Debug)]
struct Shared {
    /// False: callback emits silence and leaves the ring untouched.
    playing: AtomicBool,
    /// Bumped by `clear`; the callback drains the ring whenever it differs from
    /// `clear_ack`.
    clear_gen: AtomicU64,
    /// Last clear generation the callback has fully honoured (stored after the
    /// drain, so observing ack == gen means the drain is complete).
    clear_ack: AtomicU64,
    /// Whole frames actually handed to the device from the ring.
    frames_played: AtomicU64,
    /// Callbacks that zero-filled while playing, plus device xruns. Cumulative.
    underruns: AtomicU64,
    /// The decoder has pushed its last sample, so an empty ring is the track
    /// ending, not an underrun.
    eof: AtomicBool,
    /// Set by the stream error callback on a fatal device error.
    failed: AtomicBool,
    /// Music knob gain as `f32` bits (see `gain_for`).
    gain: AtomicU32,
    /// Linear key-sound gain as `f32` bits (0..=1).
    sound_gain: AtomicU32,
    /// Music boost in dB as `f32` bits (0..=12), applied by the limiter.
    boost: AtomicU32,
    /// The levels thread, unparked when playback starts.
    levels_thread: OnceLock<Thread>,
}

impl Default for Shared {
    fn default() -> Self {
        Shared {
            playing: AtomicBool::new(false),
            clear_gen: AtomicU64::new(0),
            clear_ack: AtomicU64::new(0),
            frames_played: AtomicU64::new(0),
            underruns: AtomicU64::new(0),
            eof: AtomicBool::new(false),
            failed: AtomicBool::new(false),
            gain: AtomicU32::new(1.0f32.to_bits()),
            sound_gain: AtomicU32::new(1.0f32.to_bits()),
            boost: AtomicU32::new(0.0f32.to_bits()),
            levels_thread: OnceLock::new(),
        }
    }
}

/// Analysis passes still owed after playback stops, so the published levels
/// settle to the silence the callback keeps tapping.
const SETTLE_PASSES: u8 = 2;
const LEVELS_INTERVAL: Duration = Duration::from_millis(30);

/// Whether the levels thread should run the FFT (and keep ticking) or sleep
/// until `set_playing(true)` unparks it.
fn should_analyse(playing: bool, settle: u8) -> bool {
    playing || settle > 0
}

/// Analysis side of the output tap: a thread that drains the tap ring and
/// publishes `Levels`. Stopped and joined when the `Output` drops.
struct Analysis {
    stop: Arc<AtomicBool>,
    levels: Arc<Mutex<Option<Levels>>>,
    join: Option<JoinHandle<()>>,
}

impl Analysis {
    fn spawn(mut tap: Consumer<f32>, sample_rate: u32, shared: Arc<Shared>) -> Result<Analysis, PlayerError> {
        let stop = Arc::new(AtomicBool::new(false));
        let levels = Arc::new(Mutex::new(None));
        let (t_stop, t_levels) = (Arc::clone(&stop), Arc::clone(&levels));
        let join = thread::Builder::new()
            .name("output-levels".into())
            .spawn(move || {
                // Circular history of the newest FFT_SIZE mono frames.
                let mut hist = [0.0f32; FFT_SIZE];
                let mut at = 0;
                let mut win = [0.0f32; FFT_SIZE];
                let mut settle = 0u8;
                while !t_stop.load(Ordering::Acquire) {
                    let playing = shared.playing.load(Ordering::Relaxed);
                    if should_analyse(playing, settle) {
                        while let Ok(s) = tap.pop() {
                            hist[at] = s;
                            at = (at + 1) % FFT_SIZE;
                        }
                        // Oldest first: [at..] then [..at].
                        win[..FFT_SIZE - at].copy_from_slice(&hist[at..]);
                        win[FFT_SIZE - at..].copy_from_slice(&hist[..at]);
                        let l = analyze(&win, sample_rate);
                        *t_levels.lock().unwrap_or_else(|e| e.into_inner()) = Some(l);
                    }
                    settle = if playing { SETTLE_PASSES } else { settle.saturating_sub(1) };
                    // Woken early by `Drop` (shutdown) and `set_playing(true)`.
                    // Silent and settled: sleep until then (a stale token only
                    // costs one extra loop).
                    if should_analyse(playing, settle) {
                        thread::park_timeout(LEVELS_INTERVAL);
                    } else {
                        thread::park();
                    }
                }
            })
            .map_err(|e| PlayerError::new(ErrorCode::Internal, e.to_string()))?;
        Ok(Analysis { stop, levels, join: Some(join) })
    }
}

impl Drop for Analysis {
    fn drop(&mut self) {
        self.stop.store(true, Ordering::Release);
        if let Some(j) = self.join.take() {
            j.thread().unpark();
            let _ = j.join();
        }
    }
}

/// Handle to the running output stream. Dropping it stops audio.
///
/// Send-ness: this holds a `cpal::Stream`. On cpal 0.18.2 / ALSA the stream is
/// `Send` (verified by a compile-time assertion in the tests), but cpal
/// documents `Stream` as `!Send` on some platforms (e.g. CoreAudio/WASM), so the
/// player task should create and own `Output` on one thread and not move it.
///
/// Capacity guidance: pass roughly 0.5-1 s of frames (e.g. the sample rate / 2
/// to sample rate) as `capacity_frames` to `open_default`.
pub struct Output {
    shared: Arc<Shared>,
    clips: Producer<Cmd>,
    _stream: Stream,
    analysis: Analysis,
}

impl Output {
    /// Open the default host's default output device with its default config,
    /// start the stream, and return the ring producer plus the native config.
    /// The ring holds `capacity_frames * channels` interleaved samples.
    pub fn open_default(
        capacity_frames: usize,
    ) -> Result<(Output, Producer<f32>, OutputConfig), PlayerError> {
        let host = cpal::default_host();
        let device = host
            .default_output_device()
            .ok_or_else(|| PlayerError::new(ErrorCode::NoOutputDevice, "no default output device"))?;
        let supported = device.default_output_config().map_err(map_err)?;
        let format = supported.sample_format();
        let config: StreamConfig = supported.into();
        let channels = config.channels;
        let out_config = OutputConfig { sample_rate: config.sample_rate, channels };

        let (producer, consumer) =
            RingBuffer::<f32>::new(capacity_frames.max(1) * usize::from(channels));
        let shared = Arc::new(Shared::default());
        let (clips, clip_rx) = RingBuffer::<Cmd>::new(MAX_VOICES * 2);
        let mixer = Mixer::new(clip_rx);
        // Mono tap, a few FFT windows deep (at least 100 ms) so the analysis
        // thread's ~30 ms polling never lets it overflow in normal operation.
        let (tap, tap_rx) =
            RingBuffer::<f32>::new((config.sample_rate as usize / 10).max(4 * FFT_SIZE));
        let music = Music::new(consumer, usize::from(channels), config.sample_rate, SCRATCH_FRAMES);
        let io = (music, mixer, tap);

        let stream = match format {
            SampleFormat::F32 => build::<f32>(&device, config, io, &shared),
            SampleFormat::F64 => build::<f64>(&device, config, io, &shared),
            SampleFormat::I8 => build::<i8>(&device, config, io, &shared),
            SampleFormat::I16 => build::<i16>(&device, config, io, &shared),
            SampleFormat::I24 => build::<I24>(&device, config, io, &shared),
            SampleFormat::I32 => build::<i32>(&device, config, io, &shared),
            SampleFormat::U8 => build::<u8>(&device, config, io, &shared),
            SampleFormat::U16 => build::<u16>(&device, config, io, &shared),
            SampleFormat::U24 => build::<U24>(&device, config, io, &shared),
            SampleFormat::U32 => build::<u32>(&device, config, io, &shared),
            other => {
                return Err(PlayerError::new(
                    ErrorCode::NoOutputDevice,
                    format!("unsupported output sample format {other}"),
                ));
            }
        }?;
        stream.play().map_err(map_err)?;
        let analysis = Analysis::spawn(tap_rx, out_config.sample_rate, Arc::clone(&shared))?;
        let _ = shared.levels_thread.set(analysis.join.as_ref().map(|j| j.thread().clone()).expect("just spawned"));

        Ok((Output { shared, clips, _stream: stream, analysis }, producer, out_config))
    }

    /// Start mixing `clip` on top of whatever is playing (also while paused or
    /// stopped). False if the hand-over ring is full; the clip is then skipped.
    pub fn play_clip(&mut self, clip: Clip) -> bool {
        self.clips.push(Cmd::Play(clip)).is_ok()
    }

    /// Loop `clip` until `stop_clip`. Ignored if that clip already loops.
    pub fn loop_clip(&mut self, clip: Clip) -> bool {
        self.clips.push(Cmd::Loop(clip)).is_ok()
    }

    /// End every voice playing `clip`, looping or not.
    pub fn stop_clip(&mut self, clip: &Clip) {
        let _ = self.clips.push(Cmd::Stop(Arc::clone(clip)));
    }

    /// A cloneable `Send + Sync` handle onto this output's shared state.
    pub fn handle(&self) -> OutputHandle {
        OutputHandle { shared: Arc::clone(&self.shared) }
    }

    /// True once the stream's error callback reported a fatal device error.
    pub fn has_failed(&self) -> bool {
        self.shared.failed.load(Ordering::Acquire)
    }

    /// Latest analysis of what the device is actually playing (post-gain,
    /// including key sounds). `None` until the first analysis tick.
    pub fn levels(&self) -> Option<Levels> {
        *self.analysis.levels.lock().unwrap_or_else(|e| e.into_inner())
    }
}

/// Cloneable, `Send + Sync` view of an `Output`'s shared atomics, so a worker
/// thread can run the clear protocol and read the frame counter while `Output`
/// (which owns the possibly `!Sync` stream) stays with its creator.
#[derive(Debug, Clone)]
pub struct OutputHandle {
    shared: Arc<Shared>,
}

impl OutputHandle {
    /// A handle on a detached `Shared`, so `Player` logic runs without a device.
    #[cfg(test)]
    pub(crate) fn detached() -> OutputHandle {
        OutputHandle { shared: Arc::new(Shared::default()) }
    }

    /// `false`: the callback outputs silence and does not consume the ring.
    pub fn set_playing(&self, playing: bool) {
        // Relaxed: independent flag, no other data is published through it.
        self.shared.playing.store(playing, Ordering::Relaxed);
        if playing && let Some(t) = self.shared.levels_thread.get() {
            t.unpark();
        }
    }

    /// Mark whether the decoder has pushed its last sample (see `Shared::eof`).
    pub fn set_eof(&self, eof: bool) {
        self.shared.eof.store(eof, Ordering::Relaxed);
    }

    /// Request that everything buffered be dropped. This only posts a request;
    /// the callback drains the ring on its next run (even while paused).
    ///
    /// Required player protocol: call `clear()`, wait until `!clear_pending()`
    /// (poll with a short sleep on the player thread, never in the callback),
    /// then `reset_frames(x)`, then push new samples. If the stream is not
    /// running (callbacks stopped) `clear_pending` never becomes false; stop
    /// waiting once `has_failed()` is true.
    pub fn clear(&self) {
        // Release pairs with the callback's Acquire load of the generation.
        self.shared.clear_gen.fetch_add(1, Ordering::Release);
    }

    /// True while a `clear()` has not yet been fully honoured by the callback.
    pub fn clear_pending(&self) -> bool {
        // Acquire on ack pairs with the callback's Release store after the drain.
        self.shared.clear_ack.load(Ordering::Acquire)
            != self.shared.clear_gen.load(Ordering::Acquire)
    }

    /// Frames written to the device from the ring since the last reset.
    pub fn frames_played(&self) -> u64 {
        self.shared.frames_played.load(Ordering::Relaxed)
    }

    /// Underruns since the engine started (never reset by seek or load).
    pub fn underruns(&self) -> u64 {
        self.shared.underruns.load(Ordering::Relaxed)
    }

    /// Set the music gain (linear, see `gain_for`); applies on the next callback.
    pub fn set_gain(&self, gain: f32) {
        // Relaxed: a lone value, nothing else is published through it.
        self.shared.gain.store(gain.to_bits(), Ordering::Relaxed);
    }

    /// Set the linear key-sound gain; applies on the next callback.
    pub(crate) fn set_sound_gain(&self, gain: f32) {
        self.shared.sound_gain.store(clamp_volume(gain).to_bits(), Ordering::Relaxed);
    }

    /// Set the music boost in dB (clamped to 0..=12, NaN is 0); applies on the
    /// next callback, ramped by the limiter. Key sounds are not boosted.
    pub fn set_boost_db(&self, db: f32) {
        // Relaxed: a lone value, nothing else is published through it.
        self.shared.boost.store(clamp_boost_db(db).to_bits(), Ordering::Relaxed);
    }

    /// Set the frame counter (used after a seek).
    pub fn reset_frames(&self, frames: u64) {
        self.shared.frames_played.store(frames, Ordering::Relaxed);
    }

    /// True once the stream's error callback reported a fatal device error.
    pub fn has_failed(&self) -> bool {
        self.shared.failed.load(Ordering::Acquire)
    }
}

fn map_err(e: cpal::Error) -> PlayerError {
    // Every failure to get a working output stream is reported as NoOutputDevice.
    PlayerError::new(ErrorCode::NoOutputDevice, e.to_string())
}

fn build<T>(
    device: &cpal::Device,
    config: StreamConfig,
    (mut music, mut mixer, mut tap): (Music, Mixer, Producer<f32>),
    shared: &Arc<Shared>,
) -> Result<Stream, PlayerError>
where
    T: SizedSample + FromSample<f32>,
    f32: FromSample<T>,
{
    let cb_shared = Arc::clone(shared);
    let err_shared = Arc::clone(shared);
    device
        .build_output_stream(
            config,
            move |data: &mut [T], _: &cpal::OutputCallbackInfo| {
                // REAL-TIME CALLBACK: must not allocate, lock, log, print or
                // block. Any of those can stall the audio thread past its
                // deadline and cause audible glitches. Atomics and the
                // lock-free ring only.
                callback(&mut music, &mut mixer, &mut tap, data, &cb_shared);
            },
            move |err: cpal::Error| {
                // Not the realtime audio callback, but we still avoid logging; the
                // control side polls `has_failed`.
                // Transient conditions are not fatal.
                use cpal::ErrorKind::*;
                if matches!(err.kind(), Xrun) {
                    err_shared.underruns.fetch_add(1, Ordering::Relaxed);
                }
                if !matches!(err.kind(), DeviceChanged | Xrun | RealtimeDenied) {
                    err_shared.failed.store(true, Ordering::Release);
                }
            },
            None,
        )
        .map_err(map_err)
}

/// Render music with its boost, limiter and knob gain, mix in key sounds at
/// their own gain, then tap the actual device output for the meters.
fn callback<T>(music: &mut Music, mixer: &mut Mixer, tap: &mut Producer<f32>, data: &mut [T], shared: &Shared)
where
    T: Sample + FromSample<f32>,
    f32: FromSample<T>,
{
    music.render(data, shared);
    let sound_gain = f32::from_bits(shared.sound_gain.load(Ordering::Relaxed));
    mixer.mix(data, sound_gain);
    tap_output(data, music.channels, tap);
}

/// Callback-side music path: the ring consumer plus the boost limiter and its
/// f32 scratch, all allocated up front in `new` (never in the callback).
struct Music {
    consumer: Consumer<f32>,
    limiter: Limiter,
    /// Whole frames only, so every chunk the limiter sees is frame-aligned.
    scratch: Vec<f32>,
    channels: usize,
}

impl Music {
    fn new(consumer: Consumer<f32>, channels: usize, sample_rate: u32, scratch_frames: usize) -> Self {
        let channels = channels.max(1);
        Music {
            consumer,
            limiter: Limiter::new(channels, sample_rate),
            scratch: vec![0.0; scratch_frames.max(1) * channels],
            channels,
        }
    }

    /// Fill `out` with music. The limiter runs on f32 before conversion to the
    /// device format (which may be integer, where boosted peaks would clip).
    fn render<T: Sample + FromSample<f32>>(&mut self, out: &mut [T], shared: &Shared) {
        // Acquire pairs with `clear`'s Release. Checked before `playing` so a clear
        // is honoured while paused. Only this callback writes `clear_ack`.
        let gen_seen = shared.clear_gen.load(Ordering::Acquire);
        if gen_seen != shared.clear_ack.load(Ordering::Relaxed) {
            let n = self.consumer.slots();
            if let Ok(chunk) = self.consumer.read_chunk(n) {
                chunk.commit_all();
            }
            // The look-ahead delay holds pre-clear audio; drop it with the ring.
            self.limiter.reset();
            out.fill(T::EQUILIBRIUM);
            // Ack strictly after the drain (and with no frames_played update on this
            // call): once the player sees ack == gen, no stale write can follow.
            shared.clear_ack.store(gen_seen, Ordering::Release);
            return;
        }
        // Paused: silence, and the limiter is left untouched so its delayed
        // tail (unheard, already counted in frames_played) plays on resume.
        if !shared.playing.load(Ordering::Relaxed) {
            out.fill(T::EQUILIBRIUM);
            return;
        }
        let boost = f32::from_bits(shared.boost.load(Ordering::Relaxed));
        let gain = f32::from_bits(shared.gain.load(Ordering::Relaxed));
        let ch = self.channels;
        let mut played = 0;
        // A partial fill across several chunks still counts once per callback.
        let mut short = false;
        // Underrun zero-fill goes through the limiter too, so its delay line
        // stays continuous with device time: after an underrun (or at track
        // end) the delayed tail comes out first, then silence.
        for dst in out.chunks_mut(self.scratch.len()) {
            let buf = &mut self.scratch[..dst.len()];
            let frames = (self.consumer.slots() / ch).min(dst.len() / ch);
            let n = frames * ch;
            if n > 0
                && let Ok(chunk) = self.consumer.read_chunk(n)
            {
                let (a, b) = chunk.as_slices();
                buf[..a.len()].copy_from_slice(a);
                buf[a.len()..n].copy_from_slice(b);
                chunk.commit_all();
            }
            if n < dst.len() / ch * ch {
                short = true;
            }
            buf[n..].fill(0.0);
            // A trailing partial frame (out not frame-aligned) would misalign
            // the limiter, so it only processes whole frames; the rest stays 0.
            let whole = dst.len() / ch * ch;
            self.limiter.process(&mut buf[..whole], boost);
            for (d, s) in dst.iter_mut().zip(buf.iter()) {
                *d = T::from_sample(*s * gain);
            }
            played += frames;
        }
        if short && !shared.eof.load(Ordering::Relaxed) {
            shared.underruns.fetch_add(1, Ordering::Relaxed);
        }
        if played > 0 {
            shared.frames_played.fetch_add(played as u64, Ordering::Relaxed);
        }
    }
}

/// Copy the final device signal (mono-mixed) to the tap.
fn tap_output<T>(out: &[T], channels: usize, tap: &mut Producer<f32>)
where
    T: Sample,
    f32: FromSample<T>,
{
    // REAL-TIME: a non-blocking ring push only. A full tap drops
    // the frame; the meters are allowed to miss audio, the device is not.
    let channels = channels.max(1);
    let inv = 1.0 / channels as f32;
    for frame in out.chunks(channels) {
        let sum: f32 = frame.iter().copied().map(f32::from_sample).sum();
        let _ = tap.push(sum * inv);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn levels_thread_sleeps_when_silent_and_settled() {
        assert!(should_analyse(true, 0));
        assert!(should_analyse(false, SETTLE_PASSES));
        assert!(!should_analyse(false, 0));
    }

    #[test]
    fn gain_curve_endpoints_and_midpoint() {
        assert_eq!(gain_for(0.0), 0.0);
        assert_eq!(gain_for(1.0), 1.0);
        assert!((gain_for(0.5) - 0.1).abs() < 1e-6, "got {}", gain_for(0.5));
    }

    #[test]
    fn gain_curve_is_monotonic_and_clamped() {
        let mut prev = gain_for(0.0);
        for i in 1..=100 {
            let g = gain_for(i as f32 / 100.0);
            assert!(g > prev, "not increasing at {i}");
            prev = g;
        }
        assert_eq!(gain_for(2.0), 1.0);
        assert_eq!(gain_for(-1.0), 0.0);
        assert_eq!(gain_for(f32::NAN), 0.0);
    }

    #[test]
    fn default_gain_is_unity() {
        assert_eq!(f32::from_bits(Shared::default().gain.load(Ordering::Relaxed)), 1.0);
    }

    #[test]
    fn callback_taps_the_final_mono_mix() {
        let (_p, mut music, shared) = setup(&[0.5, 0.5]);
        shared.playing.store(true, Ordering::Relaxed);
        shared.gain.store(0.5f32.to_bits(), Ordering::Relaxed);
        shared.sound_gain.store(0.5f32.to_bits(), Ordering::Relaxed);
        let (mut keys, mut mixer) = mixer();
        keys.push(voice(&[0.5, 0.0, -0.5, 0.0])).ok().unwrap();
        let (mut tap, mut rx) = RingBuffer::<f32>::new(8);
        let mut out = [0.0f32; 4];
        callback(&mut music, &mut mixer, &mut tap, &mut out, &shared);
        assert_eq!(out, [0.25, 0.0, 0.0, 0.25]);
        assert_eq!(rx.pop(), Ok(0.125));
        assert_eq!(rx.pop(), Ok(0.125));
        assert!(rx.pop().is_err());
    }

    #[test]
    fn music_gain_scales_integer_output() {
        let (_p, mut music, shared) = setup(&[0.5, 0.5]);
        shared.playing.store(true, Ordering::Relaxed);
        shared.gain.store(0.5f32.to_bits(), Ordering::Relaxed);
        let mut out = [0i16; 4];
        music.render(&mut out, &shared);
        assert!((i32::from(out[2]) - 8192).abs() <= 1, "got {}", out[2]);
    }

    #[test]
    fn full_tap_drops_samples_without_blocking() {
        let (mut tap, mut rx) = RingBuffer::<f32>::new(1);
        tap_output(&[0.1f32, 0.2, 0.3], 1, &mut tap);
        assert_eq!(rx.pop(), Ok(0.1));
        assert!(rx.pop().is_err());
    }

    /// 600 Hz makes the limiter's look-ahead exactly one frame, so these
    /// transport tests read as "the old output, one frame late".
    const TEST_RATE: u32 = 600;

    fn setup(samples: &[f32]) -> (Producer<f32>, Music, Shared) {
        setup_with(samples, 2, TEST_RATE, 64, 64)
    }

    fn setup_with(
        samples: &[f32],
        channels: usize,
        rate: u32,
        capacity: usize,
        scratch_frames: usize,
    ) -> (Producer<f32>, Music, Shared) {
        let (mut p, c) = RingBuffer::<f32>::new(capacity);
        for s in samples {
            p.push(*s).unwrap();
        }
        (p, Music::new(c, channels, rate, scratch_frames), Shared::default())
    }

    #[test]
    fn output_is_send_on_this_platform() {
        fn assert_send<T: Send>() {}
        assert_send::<Output>();
    }

    #[test]
    fn paused_outputs_silence_and_consumes_nothing() {
        let (_p, mut m, shared) = setup(&[0.5; 8]);
        let mut out = [1.0f32; 8];
        m.render(&mut out, &shared);
        assert_eq!(out, [0.0; 8]);
        assert_eq!(m.consumer.slots(), 8);
        assert_eq!(shared.frames_played.load(Ordering::Relaxed), 0);
    }

    #[test]
    fn zero_fill_while_playing_counts_one_underrun_and_full_fill_none() {
        let (_p, mut m, shared) = setup(&[0.5; 8]);
        shared.playing.store(true, Ordering::Relaxed);
        let mut out = [0.0f32; 8];
        m.render(&mut out, &shared); // ring holds exactly 4 frames
        assert_eq!(shared.underruns.load(Ordering::Relaxed), 0);
        m.render(&mut out, &shared); // ring empty
        assert_eq!(shared.underruns.load(Ordering::Relaxed), 1);
    }

    #[test]
    fn running_dry_after_end_of_stream_is_not_an_underrun() {
        let (_p, mut m, shared) = setup(&[]);
        shared.playing.store(true, Ordering::Relaxed);
        shared.eof.store(true, Ordering::Relaxed);
        m.render(&mut [0.0f32; 8], &shared);
        assert_eq!(shared.underruns.load(Ordering::Relaxed), 0);
    }

    #[test]
    fn silence_while_paused_is_not_an_underrun() {
        let (_p, mut m, shared) = setup(&[]);
        m.render(&mut [0.0f32; 8], &shared);
        assert_eq!(shared.underruns.load(Ordering::Relaxed), 0);
    }

    #[test]
    fn playing_copies_whole_frames() {
        let src: Vec<f32> = (0..8).map(|i| i as f32 / 10.0).collect();
        let (_p, mut m, shared) = setup(&src);
        shared.playing.store(true, Ordering::Relaxed);
        let mut out = [9.0f32; 8];
        m.render(&mut out, &shared);
        // One frame of look-ahead delay.
        assert_eq!(out[..2], [0.0, 0.0]);
        assert_eq!(out[2..], src[..6]);
        assert_eq!(shared.frames_played.load(Ordering::Relaxed), 4);
        assert_eq!(m.consumer.slots(), 0);
    }

    #[test]
    fn underrun_copies_partial_then_zeros() {
        // 3 samples at 2 channels: 1 whole frame; the dangling sample is left.
        let (_p, mut m, shared) = setup(&[0.1, 0.2, 0.3]);
        shared.playing.store(true, Ordering::Relaxed);
        let mut out = [9.0f32; 6];
        m.render(&mut out, &shared);
        assert_eq!(out, [0.0, 0.0, 0.1, 0.2, 0.0, 0.0]);
        assert_eq!(shared.frames_played.load(Ordering::Relaxed), 1);
        assert_eq!(m.consumer.slots(), 1);
    }

    #[test]
    fn clear_drains_acks_and_is_silent() {
        let (_p, mut m, shared) = setup(&[0.5; 8]);
        shared.playing.store(true, Ordering::Relaxed);
        shared.clear_gen.fetch_add(1, Ordering::Release);
        assert_ne!(
            shared.clear_gen.load(Ordering::Relaxed),
            shared.clear_ack.load(Ordering::Relaxed)
        );
        let mut out = [1.0f32; 4];
        m.render(&mut out, &shared);
        assert_eq!(out, [0.0; 4]);
        assert_eq!(m.consumer.slots(), 0);
        assert_eq!(
            shared.clear_gen.load(Ordering::Relaxed),
            shared.clear_ack.load(Ordering::Relaxed)
        );
        assert_eq!(shared.frames_played.load(Ordering::Relaxed), 0);
    }

    #[test]
    fn clear_honoured_while_paused() {
        let (_p, mut m, shared) = setup(&[0.5; 8]);
        shared.clear_gen.fetch_add(1, Ordering::Release);
        let mut out = [1.0f32; 4];
        m.render(&mut out, &shared);
        assert_eq!(m.consumer.slots(), 0);
        assert_eq!(shared.clear_ack.load(Ordering::Relaxed), 1);
    }

    #[test]
    fn push_after_ack_survives_next_render() {
        let (mut p, mut m, shared) = setup(&[0.5; 8]);
        shared.playing.store(true, Ordering::Relaxed);
        shared.clear_gen.fetch_add(1, Ordering::Release);
        let mut out = [1.0f32; 4];
        m.render(&mut out, &shared);
        p.push(0.25).unwrap();
        p.push(0.75).unwrap();
        m.render(&mut out, &shared);
        assert_eq!(out, [0.0, 0.0, 0.25, 0.75]);
        assert_eq!(shared.frames_played.load(Ordering::Relaxed), 1);
    }

    fn mixer() -> (Producer<Cmd>, Mixer) {
        let (p, c) = RingBuffer::<Cmd>::new(MAX_VOICES * 2);
        (p, Mixer::new(c))
    }

    fn voice(samples: &[f32]) -> Cmd {
        Cmd::Play(samples.into())
    }

    #[test]
    fn loop_wraps_across_callbacks() {
        let (mut p, mut m) = mixer();
        let clip: Clip = [0.1f32, 0.2, 0.3].into();
        p.push(Cmd::Loop(clip)).ok().unwrap();
        let mut out = [0.0f32; 2];
        m.mix(&mut out, 1.0);
        assert_eq!(out, [0.1, 0.2]);
        out = [0.0; 2];
        m.mix(&mut out, 1.0);
        assert_eq!(out, [0.3, 0.1]);
        out = [0.0; 2];
        m.mix(&mut out, 1.0);
        assert_eq!(out, [0.2, 0.3]);
    }

    #[test]
    fn stop_ends_looping_and_one_shot_voices() {
        let (mut p, mut m) = mixer();
        let clip: Clip = [0.1f32; 8].into();
        p.push(Cmd::Loop(clip.clone())).ok().unwrap();
        p.push(Cmd::Play(clip.clone())).ok().unwrap();
        let mut out = [0.0f32; 2];
        m.mix(&mut out, 1.0);
        assert!((out[0] - 0.2).abs() < 1e-6);
        p.push(Cmd::Stop(clip)).ok().unwrap();
        let mut out = [0.0f32; 2];
        m.mix(&mut out, 1.0);
        assert_eq!(out, [0.0, 0.0]);
        assert!(m.voices.iter().all(Option::is_none));
    }

    #[test]
    fn duplicate_loop_of_same_clip_is_ignored() {
        let (mut p, mut m) = mixer();
        let clip: Clip = [0.1f32; 4].into();
        p.push(Cmd::Loop(clip.clone())).ok().unwrap();
        p.push(Cmd::Loop(clip)).ok().unwrap();
        let mut out = [0.0f32; 2];
        m.mix(&mut out, 1.0);
        assert!((out[0] - 0.1).abs() < 1e-6, "got {}", out[0]);
    }

    #[test]
    fn loops_count_toward_the_voice_limit() {
        let (mut p, mut m) = mixer();
        for _ in 0..MAX_VOICES + 1 {
            p.push(Cmd::Loop([0.1f32; 4].into())).ok().unwrap();
        }
        let mut out = [0.0f32; 2];
        m.mix(&mut out, 1.0);
        assert!((out[0] - 0.1 * MAX_VOICES as f32).abs() < 1e-6, "got {}", out[0]);
    }

    #[test]
    fn idle_mixer_leaves_output_untouched() {
        let (_p, mut m) = mixer();
        let mut out = [0.25f32, -0.5];
        m.mix(&mut out, 1.0);
        assert_eq!(out, [0.25, -0.5]);
    }

    #[test]
    fn clip_is_added_across_callbacks_then_retired() {
        let (mut p, mut m) = mixer();
        p.push(voice(&[0.1, 0.2, 0.3])).ok().unwrap();
        let mut out = [0.5f32, 0.5];
        m.mix(&mut out, 1.0);
        assert_eq!(out, [0.6, 0.7]);
        let mut out = [0.0f32, 0.0];
        m.mix(&mut out, 1.0);
        assert_eq!(out, [0.3, 0.0]);
        assert!(m.voices.iter().all(Option::is_none));
    }

    #[test]
    fn overlapping_clips_sum_and_clamp() {
        let (mut p, mut m) = mixer();
        p.push(voice(&[0.75, -0.75])).ok().unwrap();
        p.push(voice(&[0.75, -0.75])).ok().unwrap();
        let mut out = [0.0f32, 0.0];
        m.mix(&mut out, 1.0);
        assert_eq!(out, [1.0, -1.0]);
    }

    #[test]
    fn clips_beyond_the_voice_limit_are_skipped() {
        let (mut p, mut m) = mixer();
        for _ in 0..MAX_VOICES + 1 {
            p.push(voice(&[0.1; 4])).ok().unwrap();
        }
        let mut out = [0.0f32; 2];
        m.mix(&mut out, 1.0);
        assert!((out[0] - 0.1 * MAX_VOICES as f32).abs() < 1e-6, "got {}", out[0]);
        assert_eq!(p.slots(), MAX_VOICES * 2);
    }

    #[test]
    fn clip_mixes_into_integer_output() {
        let (mut p, mut m) = mixer();
        p.push(voice(&[0.5])).ok().unwrap();
        let mut out = [0i16];
        m.mix(&mut out, 1.0);
        assert!((i32::from(out[0]) - 16383).abs() <= 1, "got {}", out[0]);
    }

    #[test]
    fn i16_conversion_of_half_scale() {
        let (_p, mut m, shared) = setup(&[0.5, 0.5]);
        shared.playing.store(true, Ordering::Relaxed);
        let mut out = [0i16; 4];
        m.render(&mut out, &shared);
        assert!((i32::from(out[2]) - 16383).abs() <= 1, "got {}", out[2]);
    }

    const SR: u32 = 48_000;
    /// Limiter look-ahead at `SR`: 1.5 ms.
    const LA: usize = 72;

    /// Runs `callbacks` device callbacks of `frames` stereo frames each and
    /// returns everything the device got.
    fn run_callbacks(
        m: &mut Music,
        mixer: &mut Mixer,
        shared: &Shared,
        callbacks: usize,
        frames: usize,
    ) -> Vec<f32> {
        let (mut tap, _rx) = RingBuffer::<f32>::new(1);
        let mut all = Vec::new();
        let mut out = vec![0.0f32; frames * 2];
        for _ in 0..callbacks {
            callback(m, mixer, &mut tap, &mut out, shared);
            all.extend_from_slice(&out);
        }
        all
    }

    #[test]
    fn boost_raises_music_but_not_key_sounds() {
        // 100 ms of quiet stereo music.
        let n = SR as usize / 10 * 2;
        let (_p, mut m, shared) = setup_with(&vec![0.1; n], 2, SR, n, 8192);
        shared.playing.store(true, Ordering::Relaxed);
        shared.boost.store(6.0f32.to_bits(), Ordering::Relaxed);
        let (mut keys, mut mixer) = mixer();
        let out = run_callbacks(&mut m, &mut mixer, &shared, 4, 1024);
        // Well past the look-ahead (and the boost is not ramped from a fresh
        // limiter): 0.1 * 10^(6/20), about 2x.
        let want = 0.1 * 10f32.powf(6.0 / 20.0);
        assert!((out[4000] - want).abs() < 1e-5, "got {}, want {want}", out[4000]);

        // A key click lands on top of the boosted music at its own level.
        keys.push(voice(&[0.05; 8])).ok().unwrap();
        let out = run_callbacks(&mut m, &mut mixer, &shared, 1, 4);
        assert!((out[0] - (want + 0.05)).abs() < 1e-5, "got {}", out[0]);

        // Lowering or muting the music leaves the click at the same level.
        for volume in [0.5, 0.0] {
            let gain = gain_for(volume);
            shared.gain.store(gain.to_bits(), Ordering::Relaxed);
            keys.push(voice(&[0.05; 8])).ok().unwrap();
            let out = run_callbacks(&mut m, &mut mixer, &shared, 1, 4);
            assert!((out[0] - (want * gain + 0.05)).abs() < 1e-5, "got {}", out[0]);
        }
    }

    #[test]
    fn sound_volume_scales_and_clamps_an_active_loop_only() {
        let (_p, mut music, shared) = setup(&[0.25; 16]);
        let handle = OutputHandle { shared: Arc::new(shared) };
        handle.set_playing(true);
        let (mut keys, mut mixer) = mixer();
        keys.push(Cmd::Loop([0.5; 2].into())).ok().unwrap();
        let out = run_callbacks(&mut music, &mut mixer, &handle.shared, 1, 1);
        assert_eq!(out, [0.5; 2], "default sound gain is unity");

        for (volume, expected) in [(0.5, 0.5), (0.0, 0.25), (-2.0, 0.25), (3.0, 0.75)] {
            handle.set_sound_gain(volume);
            let out = run_callbacks(&mut music, &mut mixer, &handle.shared, 1, 1);
            assert_eq!(out, [expected; 2], "sound volume {volume}");
        }
    }

    #[test]
    fn boost_zero_is_the_old_output_delayed_across_scratch_chunks() {
        let src: Vec<f32> = (0..2000).map(|i| ((i * 37) % 200) as f32 / 100.0 - 1.0).collect();
        // Scratch smaller than the callback buffer: render must chunk.
        let (_p, mut m, shared) = setup_with(&src, 2, SR, src.len(), 50);
        shared.playing.store(true, Ordering::Relaxed);
        let (_keys, mut mixer) = mixer();
        let out = run_callbacks(&mut m, &mut mixer, &shared, 2, 600);
        assert!(out[..LA * 2].iter().all(|s| *s == 0.0));
        for (o, i) in out[LA * 2..].iter().zip(&src) {
            assert_eq!(o.to_bits(), i.to_bits());
        }
        assert_eq!(shared.frames_played.load(Ordering::Relaxed), 1000);
    }

    #[test]
    fn clear_resets_the_limiter_delay() {
        // Fewer frames than the look-ahead: all of it is still in the delay.
        let (_p, mut m, shared) = setup_with(&[0.5; 20], 2, SR, 64, 8192);
        shared.playing.store(true, Ordering::Relaxed);
        let mut out = [1.0f32; 20];
        m.render(&mut out, &shared);
        assert_eq!(out, [0.0; 20]);
        shared.clear_gen.fetch_add(1, Ordering::Release);
        m.render(&mut out, &shared);
        // Playing on an empty ring: without a reset the delayed 0.5s would
        // come out here.
        let mut out = [1.0f32; 400];
        m.render(&mut out, &shared);
        assert!(out.iter().all(|s| *s == 0.0));
    }
}
