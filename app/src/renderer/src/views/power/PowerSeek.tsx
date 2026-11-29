import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react'
import { POWER as R } from '@shared/layout'
import { seek } from '../../engine/commands'
import { getSnapshot, subscribe } from '../../engine/store'
import { HOLD_TIMEOUT_MS, extrapolate, noBackslide, stepHold, type Hold } from '../../engine/smoothPosition'
import { seekAt } from '../powerMath'
import './PowerSeek.css'

const S = R.SEEK

/**
 * Seek bar: lit fill + thumb over the slot. Drag shows the pending position locally; seek is sent on release.
 * The fill and thumb are written straight to the DOM (rAF while playing, store events otherwise), so React
 * re-renders only when the status or duration changes, not every frame.
 */
export default function PowerSeek({ scale }: { scale: number }) {
  // Selectors on primitives: the store changes ~20 Hz with position events, these do not.
  const playing = useSyncExternalStore(subscribe, () => getSnapshot().status === 'playing')
  const durationMs = useSyncExternalStore(subscribe, () => getSnapshot().durationMs)
  const enabled = durationMs !== null && durationMs > 0
  const root = useRef<HTMLDivElement>(null)
  const fill = useRef<HTMLDivElement>(null)
  const thumb = useRef<HTMLDivElement>(null)
  const dragging = useRef(false)
  const dragMs = useRef<number | null>(null)
  // Where the thumb was dropped: shown until the engine reports near it, so it does not jump back.
  const sent = useRef<Hold | null>(null)
  const shown = useRef(-Infinity) // last extrapolated position, so event jitter never steps the bar back
  const holdTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const draw = (): void => {
    const s = getSnapshot()
    const now = performance.now()
    shown.current = s.status === 'playing'
      ? noBackslide(shown.current, extrapolate(s.positionMs, s.lastPositionAt, now, s.durationMs, true))
      : s.positionMs
    sent.current = stepHold(sent.current, shown.current, now)
    const ms = dragMs.current ?? sent.current?.ms ?? shown.current
    const d = s.durationMs
    const frac = d !== null && d > 0 ? Math.min(1, Math.max(0, ms / d)) : 0
    if (fill.current) fill.current.style.width = `${frac * 100}%`
    if (thumb.current) thumb.current.style.left = `${frac * 100}%`
    root.current?.setAttribute('aria-valuenow', String(Math.round(ms / 1000)))
  }
  const drawRef = useRef(draw) // draw only reads refs and the store, so the first closure stays valid

  // Sleeps unless playing; paused/stopped changes (position, duration) arrive as store events instead.
  useLayoutEffect(() => {
    drawRef.current()
    const off = subscribe(() => drawRef.current())
    if (!playing) return off
    let raf = 0
    const frame = (): void => {
      drawRef.current()
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => {
      off()
      cancelAnimationFrame(raf)
    }
  }, [playing])
  useEffect(() => () => clearTimeout(holdTimer.current), [])

  const at = (e: React.PointerEvent<HTMLDivElement>): number | null =>
    seekAt(S.x + (e.clientX - e.currentTarget.getBoundingClientRect().left) / scale, S, durationMs)
  const end = (e: React.PointerEvent<HTMLDivElement>, commit: boolean): void => {
    if (!dragging.current) return
    dragging.current = false
    const t = at(e)
    dragMs.current = null
    if (commit && t !== null) {
      seek(t)
      sent.current = { ms: t, at: performance.now() }
      // Expires the hold even when no engine event arrives to redraw.
      clearTimeout(holdTimer.current)
      holdTimer.current = setTimeout(draw, HOLD_TIMEOUT_MS)
    }
    draw()
  }

  return (
    <div ref={root} className={`ps${enabled ? '' : ' off'}`} role="slider" aria-label="Seek" aria-disabled={!enabled} tabIndex={enabled ? 0 : -1}
      aria-valuemin={0} aria-valuemax={Math.round((durationMs ?? 0) / 1000)} aria-valuenow={0}
      style={{ left: S.x, top: S.y, width: S.w, height: S.h }}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); dragging.current = true; dragMs.current = at(e); draw() }}
      onPointerMove={(e) => { if (dragging.current) { dragMs.current = at(e); draw() } }}
      onPointerUp={(e) => end(e, true)}
      onPointerCancel={(e) => end(e, false)}
      onLostPointerCapture={() => { dragging.current = false; dragMs.current = null; draw() }}>
      <div ref={fill} className="ps-fill" style={{ width: '0%' }} />
      <div ref={thumb} className="ps-thumb" style={{ left: '0%' }} />
    </div>
  )
}
