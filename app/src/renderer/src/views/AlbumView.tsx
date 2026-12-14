import SyncedLyrics from './SyncedLyrics'
import LyricsEditor from './LyricsEditor'
import LyricsThemePanel, { useLyricsTheme } from './LyricsThemePanel'
import { lyricsThemeVars } from '@shared/lyricsTheme'
import { parseLrc } from '@shared/syncedLyrics'
import { plainLyricsText } from '@shared/lyrics'
import { LYRICS_SIZES, lyricsFontSize, stepLyricsSize } from '@shared/lyricsSize'
import { ACCENT_FALLBACK } from '@shared/jFlapAccent'
import { showCoverButtons } from '@shared/albumCover'
import { albumTab, type AlbumMode } from '@shared/jFlap'
import { useJFlap } from '../useJFlap'
import fontUrl from '../../../../../assets/font/Montserrat/Montserrat-VariableFont_wght.ttf?url'
import { useEffect, useState, useRef, useMemo } from 'react'
import { ALBUM as A, tabRect, type Rect } from '@shared/layout'
import { CHROME_SCALE } from '@shared/chrome'
import { SHADE } from '@shared/shade'
import { barSlice, splitFit } from './splitFit'
import { useEngine } from '../engine/useEngine'
import { playSound } from '../engine/commands'
import { useLocked } from '../useLocked'
import './AlbumView.css'

const urls = import.meta.glob<string>('@assets/album/album-{base,top}.png', { query: '?url', import: 'default', eager: true })
const layerUrl = (id: string): string => {
  const file = A.LAYERS.find((l) => l.id === id)!.file.replace('album/', '')
  const hit = Object.entries(urls).find(([k]) => k.endsWith(`/${file}`))
  if (!hit) throw new Error(`missing artwork ${file}`)
  return hit[1]
}

const CAP_L = 40
const CAP_R = 90 // holds the baked minimize and close (design x 852..915 of 937)
const EDGE = 40 // side and bottom border art, narrower than the glass frame (starts at x 70)
const px = (v: number): number => Math.round(v * CHROME_SCALE)

const measure = (shaded: boolean): { w: number; h: number } => ({ w: window.innerWidth, h: shaded ? px(SHADE.album.barH) : window.innerHeight })

function useWindowSize(shaded: boolean): { w: number; h: number } {
  const [size, setSize] = useState(() => measure(shaded))
  useEffect(() => {
    const onResize = (): void => setSize(measure(shaded))
    onResize() // re-measure when the shade state flips
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [shaded])
  return size
}

// The 937x937 art made STRIP rows taller: the art's empty rows 56..61 (above the frame) are stretched over the strip, the rest sits below it.
// The title bar (rows 0..62) is drawn separately by barSlice. Only the same PNGs are used; nothing is redrawn.
const SRC_ROWS = 5
function ArtLayer({ url, clip }: { url: string; clip?: string }) {
  const slice = (top: number, height: number, srcTop: number, srcH: number): React.CSSProperties => ({
    position: 'absolute', left: 0, top, width: A.WINDOW.w, height,
    background: `url("${url}") 0 ${-srcTop * (height / srcH)}px / ${A.WINDOW.w}px ${937 * (height / srcH)}px no-repeat`
  })
  return (
    <div className="al-layer" style={{ clipPath: clip }} aria-hidden="true">
      <div style={slice(barH, A.STRIP, barH - SRC_ROWS - 1, SRC_ROWS)} />
      <div style={slice(barH + A.STRIP, 937 - barH, barH, 937 - barH)} />
    </div>
  )
}
const barH = SHADE.album.barH

const box = (r: Rect): React.CSSProperties => ({ left: r.x, top: r.y, width: r.w, height: r.h })

export default function AlbumView() {
  const { artwork, trackInfo, album, lyrics, positionMs } = useEngine()
  const lyricTrack = album?.tracks.find(t => t.path === trackInfo?.path)
  const lyricTitle = lyricTrack?.title ?? trackInfo?.title ?? 'No track loaded'
  const lyricArtist = lyricTrack?.artist ?? album?.artist
  const currentLyrics = lyrics && lyrics.path === trackInfo?.path ? lyrics.lyrics : null
  const plainText = plainLyricsText(lyrics, trackInfo?.path)
  const timedCues = useMemo(() => currentLyrics?.kind === 'timed' ? currentLyrics.cues : plainText === null ? null : parseLrc(plainText), [currentLyrics, plainText])
  const [lyricsSize, setLyricsSize] = useState(0)
  useEffect(() => { void window.retro.getLyricsSize().then(setLyricsSize, () => {}) }, [])
  const stepSize = (dir: 1 | -1): void => { const n = stepLyricsSize(lyricsSize, dir); setLyricsSize(n); window.retro.setLyricsSize(n) }
  const flap = useJFlap()
  const flapTab = useRef<HTMLButtonElement>(null)
  const lyricsTheme = useLyricsTheme(flap)
  const [themeOpen, setThemeOpen] = useState(false)
  const themeButton = useRef<HTMLButtonElement>(null)
  const flapSound = useRef<number | undefined>(undefined)
  const flapOpen = !!flap?.open
  const firstFlap = useRef(true)
  useEffect(() => { // main toggled the flap after a tab press (not Escape or a fold): play its sound once
    if (firstFlap.current) { firstFlap.current = false; return }
    if (flapSound.current !== undefined) { clearTimeout(flapSound.current); flapSound.current = undefined; playSound('flapTab') }
  }, [flapOpen])
  const [mode, setMode] = useState<AlbumMode>('cover')
  useEffect(() => window.retro.onJFlapFocus(() => flapTab.current?.focus()), [])
  useEffect(() => {
    const key = (e: KeyboardEvent): void => { if (e.key === 'Escape') window.retro.foldJFlap() }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  const locked = useLocked()
  const [shaded, setShaded] = useState(false)
  useEffect(() => window.retro.onShaded(setShaded), [])
  const win = useWindowSize(shaded)
  const fit = splitFit(win.w, win.h, A.WINDOW.w, A.WINDOW.h, barH)
  const top = layerUrl('top')
  // Bar space: fixed size, hit boxes anchored to the right edge like the baked icons.
  const bar = (r: Rect): React.CSSProperties => ({ left: win.w - (A.WINDOW.w - r.x) * CHROME_SCALE, top: r.y * CHROME_SCALE, width: r.w * CHROME_SCALE, height: r.h * CHROME_SCALE })

  return (
    <div className={`al-stage${locked ? ' locked' : ''}`} style={{ '--jf-accent': flap?.accent ?? ACCENT_FALLBACK } as React.CSSProperties}>
      <style>{`@font-face { font-family: 'Montserrat'; src: url(${fontUrl}) format('truetype'); font-weight: 100 900; }`}</style>
      <div className="al-bar" style={{ height: fit.barPx }}>
        <div style={barSlice(layerUrl('base'), A.WINDOW.h, barH, CAP_L, CAP_R, A.ASSET_SCALE)} />
        <div style={barSlice(top, A.WINDOW.h, barH, CAP_L, CAP_R, A.ASSET_SCALE)} />
        {/* The only drag region: no children, ends left of the minimize button. */}
        <div className="al-titlebar" style={{ width: win.w - (A.WINDOW.w - A.MINIMIZE.x) * CHROME_SCALE - 4, height: fit.barPx }} />
        <button type="button" className={`al-chrome${shaded ? ' shaded' : ''}`} aria-label={shaded ? 'Restore' : 'Roll up'} style={bar(A.MINIMIZE)} onClick={() => window.retro.toggleShade()} />
        <button type="button" className="al-chrome" aria-label="Close album art" style={bar(A.CLOSE)} onClick={() => window.retro.closeWindow()} />
      </div>
      {!shaded && (
        <div className="al-body" style={{ top: fit.top, height: win.h - fit.top }}>
          <div className="al" style={{ width: A.WINDOW.w, height: A.WINDOW.h, left: fit.left, top: -barH * fit.scale, transform: `scale(${fit.scale})`, '--s': fit.scale } as React.CSSProperties}>
            <ArtLayer url={layerUrl('base')} />
            {artwork && <img className="al-cover" src={artwork} alt="Album cover" draggable={false} style={box(A.COVER)} />}
            {mode === 'lyric' && <section className="al-lyrics" aria-label="Lyrics" data-kind={timedCues ? 'timed' : currentLyrics?.kind ?? 'none'} style={{ ...box(A.COVER), '--lyric-size': `${lyricsFontSize(lyricsSize)}px`, ...lyricsThemeVars(lyricsTheme.theme) } as React.CSSProperties}>
              <header className="al-lyrics-head"><h2>{lyricTitle}</h2>{lyricArtist && <p>{lyricArtist}</p>}
                <div className="al-lyrics-size" role="group" aria-label="Lyrics size">
                  <button type="button" aria-label="Smaller lyrics" disabled={lyricsSize <= 0} onClick={() => stepSize(-1)}>A−</button>
                  <button type="button" aria-label="Larger lyrics" disabled={lyricsSize >= LYRICS_SIZES.length - 1} onClick={() => stepSize(1)}>A+</button>
                  {flap?.eligible && <button type="button" ref={themeButton} className="al-lyrics-palette" aria-label="Lyrics theme" title="Lyrics theme" aria-expanded={themeOpen} aria-pressed={themeOpen} onClick={() => setThemeOpen(o => !o)}>
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a9 9 0 1 0 0 18c1.4 0 2-1 1.6-2-.5-1.2.2-2.5 1.6-2.5H17a4 4 0 0 0 4-4C21 6.5 17 3 12 3z" /><circle cx="7.5" cy="11" r=".8" /><circle cx="10" cy="7.5" r=".8" /><circle cx="14.5" cy="7.5" r=".8" /></svg>
                  </button>}
                </div></header>
              <div className="al-lyrics-body"><LyricsEditor key={`${trackInfo?.path}:${lyrics?.loadId}`} lyrics={currentLyrics} loaded={!!trackInfo && lyrics?.path === trackInfo.path}>{timedCues ? <SyncedLyrics key={`${lyrics?.path}:${lyrics?.loadId}`} cues={timedCues} positionMs={positionMs} /> : plainText !== null
                ? <div key={lyrics?.loadId} className="al-lyrics-plain" tabIndex={0} role="region" aria-label="Plain lyrics">{plainText}</div>
                : null}</LyricsEditor></div>
              {themeOpen && flap?.eligible && <LyricsThemePanel theme={lyricsTheme.theme} error={lyricsTheme.error} onChange={lyricsTheme.choose} onClose={() => setThemeOpen(false)} opener={themeButton} />}
            </section>}
            <div className="al-rule" style={box(A.RULE)} />
            {A.TABS.map((t, i) => {
              const pressed = t.id === 'jflap' ? !!flap?.open : mode === t.id
              return <button
                key={t.id} ref={t.id === 'jflap' ? flapTab : undefined} type="button" className="al-tab"
                style={box(tabRect(i, pressed))} aria-pressed={pressed}
                aria-expanded={t.id === 'jflap' ? !!flap?.open : undefined}
                disabled={t.id === 'jflap' && !flap?.eligible}
                title={t.id === 'jflap' && !flap?.eligible ? 'J-Flap is available for albums in the cassette rack' : undefined}
                onClick={() => {
                  if (t.id === 'jflap') { flapSound.current = window.setTimeout(() => { flapSound.current = undefined }, 1000); window.retro.toggleJFlap() } // sound waits for main to report the flap opening or closing
                  else if (mode !== t.id) playSound(t.sound) // re-pressing the selected tab does nothing
                  setMode(albumTab(mode, t.id))
                }}
              >{t.label}</button>
            })}
            {flap?.message && <p className="al-flap-message" role="status">{flap.message}</p>}
            {/* Only the glass frame scales with the body; the outline is drawn below at a fixed width. */}
            <ArtLayer url={top} clip={`inset(0 ${EDGE}px ${EDGE}px ${EDGE}px)`} />
            {/* Main picks the image and the target (the playing album); an album must be loaded to have one. */}
            {album && showCoverButtons(mode, !!flap?.open) && (
              <div className="al-cover-controls" style={box(A.COVER)}>
                <button type="button" className="al-coveredit" aria-label="Clear cover art" title="Clear cover art"
                  onClick={() => void window.retro.clearAlbumCover()}>×</button>
                <button type="button" className="al-coveredit" aria-label="Change cover art" title="Change cover art"
                  onClick={() => void window.retro.setAlbumCover()}>
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4" /></svg>
                </button>
              </div>
            )}
          </div>
          <div className="al-edge" style={{
            borderWidth: `0 ${px(EDGE)}px ${px(EDGE)}px ${px(EDGE)}px`,
            borderImage: `url("${top}") ${barH * A.ASSET_SCALE} ${EDGE * A.ASSET_SCALE} ${EDGE * A.ASSET_SCALE} ${EDGE * A.ASSET_SCALE} / 0 ${px(EDGE)}px ${px(EDGE)}px ${px(EDGE)}px stretch`
          }} />
        </div>
      )}
    </div>
  )
}
