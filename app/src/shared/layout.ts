// Generated from assets/ui/source by task 2.3. All values are CSS px, origin = top-left of the window content area.
// PNGs under assets/ui/png are ASSET_SCALE (2x) of their rect. To regenerate, follow "How png/ was derived" in assets/ui/MANIFEST.md.
// No image imports here: this file is shared with the Electron main process; the renderer resolves the files itself.
import { CHROME_BTN_PX, chromePair } from '@shared/chrome'
import type { SoundName } from '@shared/sounds'
export interface Rect { x: number; y: number; w: number; h: number }
export interface Circle { cx: number; cy: number; r: number }

export const WINDOW = { width: 767, height: 616 } as const
export const ASSET_SCALE = 2 as const

export type LayerId = 'bodyBase' | 'cassetteBase' | 'cassetteMid' | 'cassetteReel' | 'bodyTopCover' | 'bodyBottom' | 'bodyButtons'

/** Bottom to top paint order. `file` is relative to assets/ui. */
export const LAYERS: readonly { id: LayerId; file: string; rect: Rect }[] = [
  { id: 'bodyBase', file: 'png/body-base.png', rect: { x: 0, y: 0, w: 767, h: 616 } },
  { id: 'cassetteBase', file: 'png/cassette-base.png', rect: { x: 90, y: 85, w: 586, h: 342 } },
  { id: 'cassetteMid', file: 'png/cassette-mid.png', rect: { x: 90, y: 85, w: 586, h: 342 } },
  { id: 'cassetteReel', file: 'png/cassette-reel.png', rect: { x: 90, y: 85, w: 586, h: 342 } },
  { id: 'bodyTopCover', file: 'png/body-top-cover.png', rect: { x: 0, y: 0, w: 767, h: 616 } },
  { id: 'bodyBottom', file: 'png/body-bottom.png', rect: { x: 0, y: 0, w: 767, h: 616 } },
  { id: 'bodyButtons', file: 'png/body-buttons.png', rect: { x: 0, y: 0, w: 767, h: 616 } },
]

export const CASSETTE: Rect = { x: 90, y: 85, w: 586, h: 342 }
/** Hub centre and clip radius of each reel, in window coords. r is a clip circle (~3 px larger than the visible reel, r≈33) that isolates one reel in the shared reel layer. */
/** Centre and outer radius of each rotating reel graphic, in window coords. */
export const REELS: { left: Circle; right: Circle } = {
  left: { cx: 263.5, cy: 249, r: 36 },
  right: { cx: 512.5, cy: 249.5, r: 36 },
}

export type ButtonId = 'pause' | 'rewind' | 'play' | 'forward' | 'stop'
/** Alpha bbox of each key in the body-buttons layer (window coords). The PAUSE/REWIND/... text labels are NOT in that layer; they are baked into body-bottom. */
export const BUTTONS: Record<ButtonId, Rect> = {
  pause: { x: 158, y: 468, w: 89, h: 110 },
  rewind: { x: 250.5, y: 468, w: 89, h: 110 },
  play: { x: 345.5, y: 468, w: 89, h: 110 },
  forward: { x: 439.5, y: 468, w: 89, h: 110 },
  stop: { x: 532.5, y: 468, w: 89, h: 110 },
}

// Baked drop shadow of the key art extends this far (design px) past each BUTTONS rect (measured from body-buttons.png).
export const BUTTON_SHADOW_PAD = { right: 5, bottom: 7 }

export const CHROME: { minimize: Rect; close: Rect } = {
  minimize: { x: 719, y: 7, w: CHROME_BTN_PX, h: CHROME_BTN_PX },
  close: { x: 741, y: 7, w: CHROME_BTN_PX, h: CHROME_BTN_PX },
}

/** A window title drawn by code in Liberation Sans (TitleText): left edge and cap top (design px, flat letters), cap
 *  height, letter spacing (px), colour. */
export type Title = { text: string; x: number; capTop: number; capH: number; spacing: number; color: string }

/** "CASSETTE RACK", still baked into rack/rack-top.png (Liberation Sans); the playlist title copies its look. */
export const RACK_TITLE: Title = { text: 'CASSETTE RACK', x: 26, capTop: 32, capH: 18, spacing: -0.13, color: '#737373' }

/** Text slots drawn over the cassette label (title strip) and next to "HIGH QUALITY AUDIO" (time). */
export const LABEL: { title: Rect; time: Rect } = {
  title: { x: 132, y: 130, w: 513, h: 30 },
  time: { x: 466, y: 434, w: 92, h: 14 },
}

/** Text baked into the body layers (bounding boxes of the glyphs). */
export const TEXT_MARKS: { brand: Rect; highQualityAudio: Rect } = {
  brand: { x: 92, y: 46, w: 186, h: 25 },
  highQualityAudio: { x: 564, y: 434, w: 113, h: 14 },
}

/** Album (cover-art) window. CSS px, art files are ASSET_SCALE (2x); measured with ImageMagick, see "Album cover deck" in assets/ui/MANIFEST.md.
 *  The art is 937x937; the window is STRIP design px taller: a folder-tab strip under the title bar, drawn by stretching the art's empty rows
 *  above the frame (AlbumView), so the art below the strip is shifted down by STRIP and nothing is redrawn. */
const STRIP = 60
export const ALBUM = {
  STRIP,
  WINDOW: { w: 937, h: 937 + STRIP },
  ASSET_SCALE: 2,
  /** Paint order: base, cover, buttons, top. Rects are the art files' own size (unshifted). */
  LAYERS: [
    { id: 'base', file: 'album/album-base.png', rect: { x: 0, y: 0, w: 937, h: 937 } },
    { id: 'top', file: 'album/album-top.png', rect: { x: 0, y: 0, w: 937, h: 937 } },
  ],
  // Alpha bbox of the artist's sample art (2x 165,169 1540x1540), the intended cover placement, shifted down by STRIP.
  COVER: { x: 82.5, y: 84.5 + STRIP, w: 770, h: 770 },
  /** Top of the glass frame (art y 72) in window design px. */
  FRAME_TOP: 72 + STRIP,
  // Connected components of the top layer (2x 1705,47 59x58 and 1772,47 58x58), resized to CHROME_BTN_PX on screen.
  MINIMIZE: chromePair({ x: 852.5, y: 23.5, w: 29.5, h: 29 }, { x: 886, y: 23.5, w: 29, h: 29 }).minimize,
  CLOSE: chromePair({ x: 852.5, y: 23.5, w: 29.5, h: 29 }, { x: 886, y: 23.5, w: 29, h: 29 }).close,
  /** Folder tabs over the art width (x 70..867): idle plates; the active one is lifted onto RULE (see tabRect). Labels are 13.5 px on screen at any window size (AlbumView divides by the body scale); Cassette Box gets the wider plate. */
  TABS: [
    { id: 'cover', label: 'Cassette Box', sound: 'boxTab', x: 70, y: 74, w: 380, h: 44 },
    { id: 'jflap', label: 'J-Flap', sound: 'flapTab', x: 455, y: 74, w: 190, h: 44 },
    { id: 'lyric', label: 'Lyric', sound: 'lyricTab', x: 650, y: 74, w: 190, h: 44 },
  ] as const satisfies readonly { id: string; label: string; sound: SoundName; x: number; y: number; w: number; h: number }[],
  /** The 2 px rule the active tab sits on, 12 design px above the frame. */
  RULE: { x: 70, y: 118, w: 797, h: 2 },
} as const

/** Tab `i`'s box: idle plates end at the rule, the active one is 8 px taller and reaches down over it. */
export const tabRect = (i: number, active: boolean): Rect => {
  const { x, y, w, h } = ALBUM.TABS[i]
  return active ? { x, y: y - 8, w, h: h + 10 } : { x, y, w, h }
}

/** Cassette rack window. CSS px, art files are ASSET_SCALE (2x); measured with ImageMagick, see "Cassette rack" in assets/ui/MANIFEST.md. */
export const RACK = {
  WINDOW: { w: 1623, h: 936 },
  ASSET_SCALE: 2,
  /** Paint order: frame, inner panel, top (title, scratches, minimize, close, lamps, grip). */
  LAYERS: [
    { id: 'base', file: 'rack/rack-base.png', rect: { x: 0, y: 0, w: 1623, h: 936 } },
    { id: 'panel', file: 'rack/rack-panel.png', rect: { x: 0, y: 0, w: 1623, h: 936 } },
    { id: 'top', file: 'rack/rack-top.png', rect: { x: 0, y: 0, w: 1623, h: 936 } },
  ],
  // Connected components of the top layer (2x 3081,22 59x59 and 3148,22 59x59).
  MINIMIZE: chromePair({ x: 1540.5, y: 11, w: 29.5, h: 29.5 }, { x: 1574, y: 11, w: 29.5, h: 29.5 }).minimize,
  CLOSE: chromePair({ x: 1540.5, y: 11, w: 29.5, h: 29.5 }, { x: 1574, y: 11, w: 29.5, h: 29.5 }).close,
  /** Nine-slice borders (design px) for free resizing: they hold the title and top scratch (2x x<=679, y<=118), buttons,
   *  lamps, grip and the panel's rounded corners (panel 2x 35,130 3172x1690); only plain frame and panel stretch. */
  SLICE: { top: 90, right: 100, bottom: 60, left: 360 },
} as const

/** Playlist window. CSS px, origin = top-left of the window; art files are ASSET_SCALE (2x) of their rect, paths relative to assets/ui. See "Playlist window" in assets/ui/MANIFEST.md. */
export const PLAYLIST = {
  // Layer canvas 1874x1874 px at 2x (cropped to the base body; y values below are 5.5 less than the 1874x1885 measurements in the notes).
  WINDOW: { w: 937, h: 937 },
  ASSET_SCALE: 2,
  /** Paint order bottom to top; the album cover is drawn between base and paper. */
  LAYERS: [
    { id: 'base', file: 'playlist/playlist-base.png', rect: { x: 0, y: 0, w: 937, h: 937 } },
    { id: 'paper', file: 'playlist/playlist-paper.png', rect: { x: 0, y: 0, w: 937, h: 937 } },
    { id: 'top', file: 'playlist/playlist-top.png', rect: { x: 0, y: 0, w: 937, h: 937 } },
  ],
  // Alpha bbox of reference/cover-example.png (2x 115,163 1621x1622).
  COVER: { x: 57.5, y: 76, w: 810.5, h: 811 },
  // Alpha bbox of playlist-paper.png (2x 141,183 1563x1581) inset by about 8 px for padding.
  TEXT_AREA: { x: 78.5, y: 94, w: 765.5, h: 774.5 },
  // Preview text left x 232 and baseline 278; underline bar 2x 185..705, y 296..301.
  HEADING: { x: 100, y: 134.5, underline: { x: 92.5, y: 142.5, w: 260, h: 2.5 } },
  // First row "01." left x 253 baseline 397 in preview; baselines 397..787 over 6 rows give 65 px at 2x.
  ROW: { x: 110.5, y0: 194.5 },
  // Top of the scrolling song list, below the album heading (the first baseline less 3/4 of the old 36 px row pitch).
  LIST_TOP: 167.5,
  // Preview "Side A and B Included" left x 127, baseline 1840; grey sampled from the glyphs.
  FOOTER: { x: 47.5, y: 916, fontSize: 10, color: '#5d5f66' },
  // Connected-component bboxes in playlist-top.png: minimize 2x 1724,40 60x60; close 1791,40 60x60.
  MINIMIZE: chromePair({ x: 862, y: 14.5, w: 30, h: 30 }, { x: 895.5, y: 14.5, w: 30, h: 30 }).minimize,
  CLOSE: chromePair({ x: 862, y: 14.5, w: 30, h: 30 }, { x: 895.5, y: 14.5, w: 30, h: 30 }).close,
  /** Nine-slice borders (design px) for free resizing: they hold "Track List" and its dashes (x<=228), the buttons,
   *  footer, lamps and grip, and every edge of TEXT_AREA, COVER and the paper, so those grow exactly with the window. */
  SLICE: { top: 100, right: 100, bottom: 75, left: 240 },
  /** The window title, drawn by code like the rack's (the art's red "Track List" is erased; its dashes stay at x 188). */
  TITLE: { ...RACK_TITLE, text: 'TRACK LIST' } satisfies Title,
  // Montserrat variable font (SIL OFL), file assets/ui/playlist/fonts/Montserrat-VariableFont_wght.ttf; falls back to sans-serif.
  FONT_FAMILY: 'Montserrat',
  // Screen px, the same at every window size (not design px). Picked by the owner from a preview; a future setting.
  TEXT_PX: { heading: 16, row: 13, lineHeight: 1.3 },
} as const

// Power deck window (assets/ui/power/, 2x PNG layers on one 902x1868 canvas: the visible frame, no margin).
// Display only for now: the knob, seek bar, visualizer, switches and buttons are baked art with no function yet.
export const POWER = {
  WINDOW: { w: 451, h: 934 },
  ASSET_SCALE: 2,
  /** Paint order: frame and panel, volume knob, labels/switches/buttons/meter, seek bar and visualizer, minimize and close. */
  LAYERS: [
    { id: 'base', file: 'power/power-base.png', rect: { x: 0, y: 0, w: 451, h: 934 } },
    { id: 'volume', file: 'power/power-volume.png', rect: { x: 0, y: 0, w: 451, h: 934 } },
    { id: 'mid', file: 'power/power-mid.png', rect: { x: 0, y: 0, w: 451, h: 934 } },
    { id: 'display', file: 'power/power-display.png', rect: { x: 0, y: 0, w: 451, h: 934 } },
    { id: 'top', file: 'power/power-top.png', rect: { x: 0, y: 0, w: 451, h: 934 } },
  ],
  // Columns of the top layer (2x 750..809 and 816..876, rows 24..83).
  MINIMIZE: chromePair({ x: 375, y: 12, w: 30, h: 30 }, { x: 408, y: 12, w: 30.5, h: 30 }).minimize,
  CLOSE: chromePair({ x: 375, y: 12, w: 30, h: 30 }, { x: 408, y: 12, w: 30.5, h: 30 }).close,
  // Controls, design px, measured from the layers (see assets/ui/MANIFEST.md, "Power deck").
  /** The inner disc of the volume knob (rim included) that rotates; the baked pointer sits at 3 o'clock (volume 0.8333). */
  KNOB: { cx: 229, cy: 206.75, r: 104 },
  SEEK: { x: 23.5, y: 395.5, w: 402.5, h: 16.5 },
  VIS: { x: 33.5, y: 468, w: 256, h: 191.5 },
  LOOP: { x: 397, y: 568, w: 21.5, h: 71.5 },
  LOOP_RED: { cx: 407.75, cy: 578.25, r: 2 },
  LOOP_GREEN: { cx: 407.75, cy: 629.75, r: 2 },
  SHUFFLE: { x: 396, y: 681, w: 21, h: 71.5 },
  SHUFFLE_RED: { cx: 406.25, cy: 691.25, r: 2 },
  SHUFFLE_GREEN: { cx: 406.25, cy: 742.75, r: 2 },
  IMPORT: { x: 44, y: 690, w: 113, h: 23.5 },
  IMPORT_LAMP: { cx: 60, cy: 702, r: 3 },
  POWER_BTN: { x: 42.5, y: 790.5, w: 113, h: 23 },
  POWER_LAMP: { cx: 58, cy: 802.25, r: 3 },
  METER: { x: 302, y: 787, w: 119.5, h: 107.5 },
  METER_PIVOT: { x: 392, y: 871 },
  METER_NEEDLE: 41,
  // CSS rotate of the needle (0 = right, clockwise positive) at the 20 mark (left) and the 100 mark (straight up).
  METER_MIN_DEG: -180,
  METER_MAX_DEG: -90,
} as const
