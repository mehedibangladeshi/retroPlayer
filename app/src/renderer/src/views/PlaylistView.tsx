import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { PLAYLIST as P, type Rect } from '@shared/layout'
import { playIndex, stepTrack } from '../engine/commands'
import { openAlbum, openFile } from '../input/openFile'
import { useEngine } from '../engine/useEngine'
import fontUrl from '@assets/playlist/fonts/Montserrat-VariableFont_wght.ttf?url'
import defaultCover from '@assets/playlist/default-cover.svg?url'
import { SHADE } from '@shared/shade'
import { rowClickAction, rowKeyAction } from './rowKeys'
import { MARQUEE_DELAY_MS, marquee } from './marquee'
import { textMetrics } from './playlistText'
import TrackRows from './TrackRows'
import TitleText from './TitleText'
import { nineSlice } from './stretchFit'
import { useChromeFit } from './chromeFit'
import { FREE_MIN_COMP } from '@shared/freeMin'
import type { MixtapeRowEdit } from '@shared/api'
import { missingRecheckInterval } from './trackRowName'
import { headingLines, playlistHeading } from './playlistHeading'
import './PlaylistView.css'

const urls = import.meta.glob<string>('@assets/playlist/*.png', { query: '?url', import: 'default', eager: true })
const layerUrl = (id: string): string => {
  const file = P.LAYERS.find((l) => l.id === id)!.file.replace('playlist/', '')
  const hit = Object.entries(urls).find(([k]) => k.endsWith(`/${file}`))
  if (!hit) throw new Error(`missing artwork ${file}`)
  return hit[1]
}

const rectStyle = (r: Rect): React.CSSProperties => ({ left: r.x, top: r.y, width: r.w, height: r.h })
// A free window grows by dw x dh design px: areas grow with it, the buttons stay at the right edge.
const grow = (r: Rect, dw: number, dh: number): Rect => ({ ...r, w: r.w + dw, h: r.h + dh })
const right = (r: Rect, dw: number): Rect => ({ ...r, x: r.x + dw })

// The song list scrolls below the album heading, so the heading stays on top.
// The heading may wrap to 3 lines, so the list leaves room for the extra lines it uses (1.25 line height, screen px).
const listRect = (headingPx: number, lines: number): Rect => {
  const extra = (lines - 1) * 1.25 * headingPx
  return { ...P.TEXT_AREA, y: P.LIST_TOP + extra, h: P.TEXT_AREA.y + P.TEXT_AREA.h - P.LIST_TOP - extra }
}

export default function PlaylistView() {
  const { album, trackInfo, error: engineError } = useEngine()
  const mixtape = !!album?.dir.startsWith('mixtape:')
  const [missingPaths, setMissingPaths] = useState<string[]>([])
  const [editError, setEditError] = useState<string | null>(null)
  const editing = useRef(false)
  useEffect(() => {
    if (!mixtape || !album) return
    let live = true
    let checking = false
    let timer: ReturnType<typeof setInterval> | undefined
    const refresh = (): void => {
      if (checking) return
      checking = true
      void window.retro.mixtapeMissingPaths(album.dir)
        .then(paths => { if (live) setMissingPaths(paths) })
        .catch(() => { if (live) setEditError('Could not check Mixtape files') })
        .finally(() => { checking = false })
    }
    const schedule = (): void => {
      clearInterval(timer)
      const interval = missingRecheckInterval(mixtape, document.visibilityState)
      if (interval !== null) {
        refresh()
        timer = setInterval(refresh, interval)
      }
    }
    refresh()
    schedule()
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', schedule)
    return () => {
      live = false
      clearInterval(timer)
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', schedule)
    }
  }, [album, mixtape])
  const editRows = async (edit: MixtapeRowEdit): Promise<boolean> => {
    if (!album || !mixtape || editing.current) return false
    editing.current = true
    setEditError(null)
    try { await window.retro.mixtapeEditRows(album.dir, edit); return true }
    catch (err) { setEditError(err instanceof Error ? err.message : 'Could not edit Mixtape'); return false }
    finally { editing.current = false }
  }
  const playRow = (i: number): void => {
    if (album && mixtape) { if (!missingPaths.includes(album.tracks[i]?.path)) window.retro.rackPlay(album.dir, i) }
    else playIndex(i)
  }
  const [shaded, setShaded] = useState(false)
  useEffect(() => window.retro.onShaded(setShaded), [])
  // A free window: the composition grows to fill it, the art drawn nine-slice (see PLAYLIST.SLICE).
  const fit = useChromeFit(FREE_MIN_COMP.playlist, shaded)
  const dw = fit.w - P.WINDOW.w
  const dh = fit.h - P.WINDOW.h
  const slice = (id: string): React.CSSProperties => nineSlice(layerUrl(id), P.SLICE, P.ASSET_SCALE, fit)
  // Text keeps its screen size while the window (and so the artwork) is resized.
  const text = textMetrics(fit.scale)
  const heading = album ? playlistHeading(album) : ''
  const ul = P.HEADING.underline
  // Reserve list space only for the heading lines actually rendered.
  const headingRef = useRef<HTMLDivElement>(null)
  const [lines, setLines] = useState(1)
  useLayoutEffect(() => {
    const el = headingRef.current
    if (el) setLines(headingLines(el.offsetHeight, ul.y - P.HEADING.y + ul.h, text.heading * 1.25))
  }, [heading, text.heading, fit.w, ul.y, ul.h])
  // Selection is tied to the album it was made in, so a new album starts unselected.
  const [sel, setSel] = useState<{ album: unknown; i: number }>({ album: null, i: -1 })
  const selected = sel.album === album ? sel.i : -1
  const rowsRef = useRef<HTMLDivElement>(null)
  const count = album?.tracks.length ?? 0

  // Focus follows selection, which also scrolls the row into view.
  useEffect(() => {
    if (selected >= 0) (rowsRef.current?.querySelectorAll<HTMLElement>('.pl-row')[selected])?.focus()
  }, [selected])
  // A selected name that is cut off scrolls to its end and back (3 times), starting 400 ms after selection.
  useEffect(() => {
    const name = rowsRef.current?.querySelectorAll<HTMLElement>('.pl-name')[selected]
    if (!name) return
    const t = setTimeout(() => {
      // Measured in design px; timed in screen px so the speed is the same at every window size.
      const m = marquee(name.scrollWidth * fit.scale, name.clientWidth * fit.scale)
      if (!m) return
      name.style.setProperty('--marquee-shift', `${m.shift / fit.scale}px`)
      name.style.setProperty('--marquee-ms', `${m.durationMs}ms`)
      name.style.setProperty('--marquee-iterations', String(m.iterations))
      name.classList.add('marquee')
    }, MARQUEE_DELAY_MS)
    return () => {
      clearTimeout(t)
      name.classList.remove('marquee')
    }
  }, [selected, album, trackInfo?.path, fit.scale])
  useEffect(() => {
    const down = (e: KeyboardEvent): void => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const k = e.key.toLowerCase()
      if ((k === 'n' || k === 'p') && !e.repeat) stepTrack(k === 'n' ? 1 : -1)
      else if (k === 'arrowdown' || k === 'arrowup' || k === 'enter') {
        // Chrome buttons (Minimize/Close) and the empty-state buttons keep their native Enter/click behaviour.
        const active = document.activeElement as Element | null
        if (active?.classList.contains('pl-chrome') || active?.closest('.pl-empty') || active?.classList.contains('pl-mixtape-remove')) return
        e.preventDefault() // also stops the native button click on a focused row
        const rows = Array.from(rowsRef.current?.querySelectorAll('.pl-row') ?? [])
        const f = rows.indexOf(document.activeElement as Element)
        const a = rowKeyAction(e.key, f >= 0 ? f : null, selected, count)
        if (a?.type === 'play' && !e.repeat) playRow(a.index)
        else if (a?.type === 'select') setSel({ album, i: a.index })
      }
    }
    window.addEventListener('keydown', down)
    return () => window.removeEventListener('keydown', down)
  })

  return (
    <div className="pl-stage">
      <style>{`@font-face { font-family: '${P.FONT_FAMILY}'; src: url(${fontUrl}) format('truetype'); font-weight: 100 900; }`}</style>
      <div className="pl" style={{ width: fit.w, height: fit.h, transform: `scale(${fit.scale})`, fontFamily: `'${P.FONT_FAMILY}', sans-serif` }}>
        {/* The only drag region: no children, ends 4px short of the Minimize button. */}
        <div className="pl-titlebar" style={{ width: P.MINIMIZE.x + dw - 4, height: SHADE.playlist.barH }} />
        <div className="pl-layer" style={slice('base')} />
        <TitleText title={P.TITLE} />
        <img className="pl-layer pl-cover" src={album?.cover ?? defaultCover} alt="" draggable={false} style={rectStyle(grow(P.COVER, dw, dh))} />
        <div className="pl-layer" style={slice('paper')} />

        {/* The title's dashes and the footer text are painted in the base artwork; the title is TitleText above. */}
        {/* The underline is a border so it follows the heading's width, starting at the art's underline x. */}
        <div
          className="pl-heading"
          ref={headingRef}
          style={{
            left: ul.x,
            top: P.HEADING.y - text.heading * 1.25, // line 1's bottom stays where the 1.0 line height put it, on the art's underline
            maxWidth: P.TEXT_AREA.x + P.TEXT_AREA.w + dw - ul.x - 20,
            padding: `0 12px ${ul.y - P.HEADING.y}px ${P.HEADING.x - ul.x}px`,
            borderBottom: `${ul.h}px solid #111`,
            fontSize: text.heading,
            lineHeight: `${text.heading * 1.25}px`
          }}
        >
          <div className="pl-heading-text">{heading}</div>
        </div>

        <div className="pl-rows" ref={rowsRef} style={rectStyle(grow(listRect(text.heading, lines), dw, dh))}>
          {(editError || engineError) && <div role="alert">{editError || engineError?.message}</div>}
          {mixtape && count === 0 && <div className="pl-empty"><p>This Mixtape is empty. Add tracks to play it.</p></div>}
          {!album && (
            <div className="pl-empty">
              <p>No album loaded</p>
              <button type="button" onClick={() => void openFile()}>Open file…</button>
              <button type="button" onClick={() => void openAlbum()}>Open album…</button>
            </div>
          )}
          {album && (
            <TrackRows
              album={album}
              currentPath={trackInfo?.path}
              selected={selected}
              pitch={text.pitch}
              rowFont={text.row}
              padLeft={P.ROW.x - P.TEXT_AREA.x}
              missingPaths={mixtape ? missingPaths : []}
              onEdit={mixtape ? editRows : undefined}
              allowAdd
              onRowClick={(e, i) => {
                setSel({ album, i })
                // detail is 0 for a keyboard-fired click; Enter is handled by the keydown listener.
                if (rowClickAction(e.detail, i)?.type === 'play') playRow(i)
              }}
            />
          )}
        </div>

        <button type="button" className={`pl-chrome${shaded ? ' shaded' : ''}`} aria-label={shaded ? 'Restore' : 'Roll up'} style={rectStyle(right(P.MINIMIZE, dw))} onClick={() => window.retro.toggleShade()} />
        <button type="button" className="pl-chrome" aria-label="Close playlist" style={rectStyle(right(P.CLOSE, dw))} onClick={() => window.retro.closeWindow()} />

        <div className="pl-layer" style={slice('top')} />
      </div>
    </div>
  )
}
