import { useLayoutEffect, useRef, useState } from 'react'
import { currentLyric, lyricsFollow, type Cue } from '@shared/syncedLyrics'
import { lyricScroll } from './lyricScroll'

/** Mounted per lyric load identity. Playback position comes only from engine events. */
export default function SyncedLyrics({ cues, positionMs }: { cues: Cue[]; positionMs: number }) {
  const scroller = useRef<HTMLDivElement>(null)
  const scroll = useRef<ReturnType<typeof lyricScroll> | null>(null)
  const [following, setFollowing] = useState(true)
  const current = currentLyric(cues, positionMs)
  const manual = (): void => setFollowing(f => lyricsFollow(f, 'manual'))
  useLayoutEffect(() => {
    const box = scroller.current
    if (!box) return
    scroll.current = lyricScroll(current => {
      const line = box.querySelector<HTMLElement>(`[data-cue="${current}"]`)
      const top = line ? line.offsetTop - box.clientHeight / 2 + line.offsetHeight / 2 : 0
      box.scrollTo({ top, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
    }, resize => {
      const observer = new ResizeObserver(resize)
      observer.observe(box)
      return () => observer.disconnect()
    })
    return () => { scroll.current?.dispose(); scroll.current = null }
  }, [])
  useLayoutEffect(() => {
    scroll.current?.update(current, following)
  }, [current, following, cues])
  return <>
    <div className="al-lyrics-sync" ref={scroller} tabIndex={0} role="region" aria-label="Synchronized lyrics"
      onWheel={manual} onTouchStart={manual}
      onPointerDown={e => { if (e.target === e.currentTarget) manual() }}
      onKeyDown={e => {
        if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'].includes(e.key) || (e.key === ' ' && e.target === e.currentTarget)) manual()
      }}>
      {cues.map((cue, i) => <button type="button" key={cue.positionMs} data-cue={i}
        className={`al-lyric-line${i < current ? ' past' : i === current && cue.text.trim() ? ' cur' : ''}`}
        aria-current={i === current && !!cue.text.trim() ? 'true' : undefined}
        aria-label={cue.text.trim() ? undefined : 'Instrumental break'} disabled={!cue.text.trim()}
        onClick={() => {
          window.retro.send({ v: 1, type: 'seek', positionMs: cue.positionMs })
          setFollowing(f => lyricsFollow(f, 'seek'))
        }}>{cue.text || '\u00a0'}</button>)}
    </div>
    {!following && <button className="al-lyrics-follow" onClick={() => setFollowing(f => lyricsFollow(f, 'follow'))}>Follow</button>}
  </>
}
