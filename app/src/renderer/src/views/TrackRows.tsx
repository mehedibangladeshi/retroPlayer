import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Album } from '@shared/protocol'
import { formatDuration, trackRowName } from './trackRowName'
import './TrackRows.css'

// The album's track rows (styles: TrackRows.css). Without onRowClick they are inert.
export default function TrackRows({ album, currentPath, selected = -1, pitch, rowFont, padLeft, onRowClick }: {
  album: Album
  currentPath?: string | null
  selected?: number
  pitch: number
  rowFont: number
  padLeft: number
  onRowClick?: (e: React.MouseEvent, i: number) => void
}) {
  const menuId = useId()
  const [menu, setMenu] = useState<{ path: string; index: number; x: number; y: number; trigger: HTMLButtonElement } | null>(null)
  const [choices, setChoices] = useState<{ id: string; name: string }[]>([])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const adding = useRef(false)
  const close = (): void => { setMenu(null); menu?.trigger.focus() }
  useLayoutEffect(() => {
    const el = menuRef.current
    if (!el || !menu) return
    // Portalled in viewport pixels: neither the window scale nor row scrolling clips the menu.
    const rect = el.getBoundingClientRect()
    el.style.left = `${Math.max(4, Math.min(menu.x, window.innerWidth - rect.width - 4))}px`
    el.style.top = `${Math.max(4, Math.min(menu.y, window.innerHeight - rect.height - 4))}px`
    el.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus()
  }, [menu, choices])
  useEffect(() => {
    if (!menu) return
    let live = true
    void window.retro.getMixtapes().then(list => { if (live) setChoices(list) }).catch(() => { if (live) setError('Could not load Mixtapes') })
    const outside = (e: PointerEvent): void => {
      if (!menuRef.current?.contains(e.target as Node) && !menu.trigger.contains(e.target as Node)) setMenu(null)
    }
    document.addEventListener('pointerdown', outside)
    return () => { live = false; document.removeEventListener('pointerdown', outside) }
  }, [menu])
  const add = async (id: string | null): Promise<void> => {
    if (!menu || adding.current) return
    adding.current = true
    setBusy(true)
    try { await window.retro.mixtapeAddTrack(menu.path, id); close() }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not add track to Mixtape') }
    finally { adding.current = false; setBusy(false) }
  }
  const menuKeys = (e: React.KeyboardEvent): void => {
    e.stopPropagation() // playlist navigation and rack Escape must not consume menu keys
    const items = Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [])
    const index = items.indexOf(document.activeElement as HTMLButtonElement)
    if (e.key === 'Escape' || e.key === 'Tab') { if (e.key === 'Escape') e.preventDefault(); close() }
    else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) {
      e.preventDefault()
      const next = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : (index + (e.key === 'ArrowUp' ? -1 : 1) + items.length) % items.length
      items[next]?.focus()
    }
  }
  return (
    <>
      {album.tracks.map((t, i) => {
        const name = trackRowName(t, i)
        const className = `pl-row${t.path === currentPath ? ' current' : ''}${i === selected ? ' selected' : ''}`
        const style = { height: pitch, lineHeight: `${pitch}px`, fontSize: rowFont, paddingLeft: padLeft }
        const body = (
          <>
            <span className="pl-name">
              <span className="pl-text">{name}</span>
            </span>
            <span className="pl-dur">{formatDuration(t.durationMs)}</span>
          </>
        )
        // Inert rows are plain divs: not focusable, no hover highlight (CSS .pl-row.inert).
        return <div className="pl-row-wrap" key={`${i}:${t.path}`}>
          {onRowClick ? (
          <button
            type="button"
            title={name}
            className={className}
            style={style}
            onClick={onRowClick && ((e) => onRowClick(e, i))}
          >
            {body}
          </button>
        ) : (
          <div title={name} className={`${className} inert`} style={style}>
            {body}
          </div>
        )}
          <button
            type="button"
            className="pl-mixtape-add"
            aria-label={`Add to Mixtape: ${name}`}
            title="Add to Mixtape"
            aria-haspopup="menu"
            aria-expanded={menu?.index === i}
            aria-controls={menu ? menuId : undefined}
            onKeyDown={e => e.stopPropagation()}
            onClick={e => {
              e.stopPropagation()
              const trigger = e.currentTarget
              const rect = trigger.getBoundingClientRect()
              setChoices([])
              setError(null)
              setMenu({ path: t.path, index: i, x: rect.left, y: rect.bottom, trigger })
            }}
          >+</button>
        </div>
      })}
      {menu && createPortal(
        <div ref={menuRef} id={menuId} className="pl-mixtape-menu" role="menu" aria-label="Add to Mixtape"
          style={{ left: menu.x, top: menu.y }} onKeyDown={menuKeys} onPointerDown={e => e.stopPropagation()}
          onWheel={e => e.stopPropagation()} onContextMenu={e => { e.preventDefault(); e.stopPropagation() }}>
          <div className="pl-mixtape-heading">Add to Mixtape</div>
          {choices.map(m => <button type="button" role="menuitem" key={m.id} aria-disabled={busy} onClick={() => void add(m.id)}>{m.name}</button>)}
          <button type="button" role="menuitem" aria-disabled={busy} onClick={() => void add(null)}>New mixtape…</button>
          {error && <div role="alert" className="pl-mixtape-error">{error}</div>}
        </div>, document.body
      )}
    </>
  )
}
