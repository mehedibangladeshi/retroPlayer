// Key sounds: name -> file in assets/audio (dev) or resources/sounds (packaged).
// The main process loads each into the engine (`loadSound`); the renderer plays them by name.
export const SOUNDS = {
  click: 'button_click.mp3',
  stop: 'stop_sound.mp3',
  seek: 'rewind_forward.mp3',
  motor: 'tape_motor.flac',
  spineHover: 'spine_hover.mp3',
  spineDouble: 'spine_double.mp3',
  flapTab: 'flap_tab.mp3',
  lyricTab: 'lyric_tab.mp3',
  boxTab: 'box_tab.mp3',
} as const
export type SoundName = keyof typeof SOUNDS
