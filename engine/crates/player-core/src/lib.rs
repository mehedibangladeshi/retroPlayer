//! Pure audio engine library: decode, DSP chain, output and transport state.
//! No stdio and no UI concepts live here.

pub mod album;
pub mod decode;
pub mod dsp;
pub mod error;
pub mod levels;
pub mod lyrics;
mod limiter;
pub mod output;
pub mod player;
pub mod resample;
pub mod sound;
pub mod state;

pub use album::{Album, AlbumTrack, Cover, PathList, Playlist, scan_album, scan_paths, track_cover};
pub use decode::Decoder;
pub use dsp::{DspChain, DspStage};
pub use error::{ErrorCode, PlayerError};
pub use levels::{Levels, analyze};
pub use limiter::Limiter;
pub use output::{Clip, Output, OutputConfig, gain_for};
pub use player::{Player, PlayerEvent, Snapshot, TrackInfo};
pub use resample::Resampler;
pub use sound::Sound;
pub use state::{Status, Transport, clamp_seek};
