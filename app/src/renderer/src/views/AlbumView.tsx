import SyncedLyrics from './SyncedLyrics'
import LyricsEditor from './LyricsEditor'
import { parseLrc } from '@shared/syncedLyrics'
import { plainLyricsText } from '@shared/lyrics'
import { LYRICS_SIZES, lyricsFontSize, stepLyricsSize } from '@shared/lyricsSize'
import { ACCENT_FALLBACK } from '@shared/jFlapAccent'
import { showCoverButtons } from '@shared/albumCover'
import { albumTab, type AlbumMode } from '@shared/jFlap'
import { useJFlap } from '../useJFlap'
import fontUrl from '../../../../../assets/font/Montserrat/Montserrat-VariableFont_wght.ttf?url'
import { useEffect, useState, useRef, useMemo } from 'react'
import { ALBUM as A, type Rect } from '@shared/layout'
import { CHROME_SCALE } from '@shared/chrome'
import { SHADE } from '@shared/shade'
import { barSlice, splitFit } from './splitFit'
import { useEngine } from '../engine/useEngine'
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
const EDIT_BTN = 56 // cover edit button, design px (scales with the body)
const EDIT_GAP = 16 // its inset from the cover's bottom-right corner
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
  const barH = SHADE.album.barH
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
          <div className="al" style={{ width: A.WINDOW.w, height: A.WINDOW.h, left: fit.left, top: -barH * fit.scale, transform: `scale(${fit.scale})` }}>
            <img className="al-layer" src={layerUrl('base')} alt="" draggable={false} />
            {artwork && <img className="al-cover" src={artwork} alt="Album cover" draggable={false} style={box(A.COVER)} />}
            {mode === 'lyric' && <section className="al-lyrics" aria-label="Lyrics" data-kind={timedCues ? 'timed' : currentLyrics?.kind ?? 'none'} style={box(A.COVER)}>
              <header className="al-lyrics-head"><h2>{lyricTitle}</h2>{lyricArtist && <p>{lyricArtist}</p>}
                <div className="al-lyrics-size" role="group" aria-label="Lyrics size">
                  <button type="button" aria-label="Smaller lyrics" disabled={lyricsSize <= 0} onClick={() => stepSize(-1)}>A−</button>
                  <button type="button" aria-label="Larger lyrics" disabled={lyricsSize >= LYRICS_SIZES.length - 1} onClick={() => stepSize(1)}>A+</button>
                </div></header>
              <div className="al-lyrics-body"><LyricsEditor key={`${trackInfo?.path}:${lyrics?.loadId}`} lyrics={currentLyrics} loaded={!!trackInfo && lyrics?.path === trackInfo.path}>{timedCues ? <SyncedLyrics key={`${lyrics?.path}:${lyrics?.loadId}`} cues={timedCues} positionMs={positionMs} /> : plainText !== null
                ? <div key={lyrics?.loadId} className="al-lyrics-plain" tabIndex={0} role="region" aria-label="Plain lyrics" style={{ fontSize: lyricsFontSize(lyricsSize) }}>{plainText}</div>
                : null}</LyricsEditor></div>
            </section>}
            {(['cover', 'jflap', 'lyric'] as const).map((tab, i) => <button
              key={tab} ref={tab === 'jflap' ? flapTab : undefined} type="button" className="al-tab"
              style={box(A.TABS[i])} aria-pressed={tab === 'jflap' ? !!flap?.open : mode === tab}
              aria-expanded={tab === 'jflap' ? !!flap?.open : undefined}
              disabled={tab === 'jflap' && !flap?.eligible}
              title={tab === 'jflap' && !flap?.eligible ? 'J-Flap is available for albums in the cassette rack' : undefined}
              onClick={() => { setMode(albumTab(mode, tab)); if (tab === 'jflap') window.retro.toggleJFlap() }}
            >{['Cassette Box', 'J-Flap', 'Lyric'][i]}</button>)}
            {flap?.message && <p className="al-flap-message" role="status">{flap.message}</p>}
            {/* Only the glass frame scales with the body; the outline is drawn below at a fixed width. */}
            <img className="al-layer" src={top} alt="" draggable={false} style={{ clipPath: `inset(0 ${EDGE}px ${EDGE}px ${EDGE}px)` }} />
            {/* Main picks the image and the target (the playing album); an album must be loaded to have one. */}
            {album && showCoverButtons(mode, !!flap?.open) && (
              <button type="button" className="al-coveredit" aria-label="Clear cover art" title="Clear cover art"
                style={{ left: A.COVER.x + A.COVER.w - 2 * (EDIT_BTN + EDIT_GAP), top: A.COVER.y + A.COVER.h - EDIT_BTN - EDIT_GAP, width: EDIT_BTN, height: EDIT_BTN }}
                onClick={() => void window.retro.clearAlbumCover()}>×</button>
            )}
            {album && showCoverButtons(mode, !!flap?.open) && (
              <button type="button" className="al-coveredit" aria-label="Change cover art" title="Change cover art"
                style={{ left: A.COVER.x + A.COVER.w - EDIT_BTN - EDIT_GAP, top: A.COVER.y + A.COVER.h - EDIT_BTN - EDIT_GAP, width: EDIT_BTN, height: EDIT_BTN }}
                onClick={() => void window.retro.setAlbumCover()}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4" /></svg>
              </button>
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
