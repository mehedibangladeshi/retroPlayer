import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Album } from '@shared/protocol'
import type { MixtapeRowEdit } from '@shared/api'
import { formatDuration, keyboardMoveIndex, trackRowName } from './trackRowName'
import './TrackRows.css'

export function mixtapeMenuItems(mixtapes: readonly { id: string; name: string }[]): { id: string | null; label: string }[] {
  return [...mixtapes.map(m => ({ id: m.id, label: m.name })), { id: null, label: 'New mixtape…' }]
}

// The album's track rows (styles: TrackRows.css). Without onRowClick they are inert.
export default function TrackRows({ album, currentPath, selected = -1, pitch, rowFont, padLeft, onRowClick, onEdit, allowAdd = false, missingPaths = [] }: {
  album: Album
  currentPath?: string | null
  selected?: number
  pitch: number
  rowFont: number
  padLeft: number
  onRowClick?: (e: React.MouseEvent, i: number) => void
  onEdit?: (edit: MixtapeRowEdit) => Promise<boolean>
  allowAdd?: boolean
  missingPaths?: string[]
}) {
  const dragIndex = useRef<number | null>(null)
  const rowRefs = useRef<(HTMLButtonElement | null)[]>([])
  const liveRef = useRef<HTMLDivElement>(null)
  const moving = useRef(false)
  const [moved, setMoved] = useState<{ dir: string; paths: string[]; to: number; title: string } | null>(null)
  const announced = useRef<typeof moved>(null)
  // Both drag/drop and keyboard reorder use the existing edit handler and IPC.
  const move = async (index: number, to: number): Promise<void> => {
    if (!onEdit || moving.current || index === to) return
    moving.current = true
    const paths = album.tracks.map(t => t.path)
    paths.splice(to, 0, paths.splice(index, 1)[0])
    try {
      if (await onEdit({ type: 'move', index, to })) {
        setMoved({ dir: album.dir, paths, to, title: album.tracks[index].title })
      }
    } finally { moving.current = false }
  }
  useLayoutEffect(() => {
    // Wait for authoritative track order, including the occurrence index of duplicate paths.
    if (!moved || announced.current === moved || album.dir !== moved.dir ||
      album.tracks.length !== moved.paths.length || album.tracks.some((t, i) => t.path !== moved.paths[i])) return
    rowRefs.current[moved.to]?.focus()
    rowRefs.current[moved.to]?.scrollIntoView({ block: 'nearest' })
    if (liveRef.current) liveRef.current.textContent = `${moved.title} moved to position ${moved.to + 1} of ${moved.paths.length}.`
    announced.current = moved
  }, [album, moved])
  const missing = new Set(missingPaths)
  const menuId = useId()
  const [menu, setMenu] = useState<{ path: string; index: number; x: number; y: number; trigger: HTMLElement } | null>(null)
  const [submenu, setSubmenu] = useState(false)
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
  }, [menu, choices, submenu])
  useLayoutEffect(() => {
    if (menu) menuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus()
  }, [menu])
  useLayoutEffect(() => {
    if (submenu) menuRef.current?.querySelector<HTMLButtonElement>('.pl-mixtape-submenu [role="menuitem"]')?.focus()
  }, [submenu])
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
    const scope = (e.target as HTMLElement).closest('[role="menu"]')
    const items = Array.from(scope?.querySelectorAll<HTMLButtonElement>(':scope > [role="menuitem"]') ?? [])
    const index = items.indexOf(document.activeElement as HTMLButtonElement)
    if (e.key === 'ArrowRight' && !submenu) { e.preventDefault(); setSubmenu(true) }
    else if (e.key === 'ArrowLeft' && submenu) {
      e.preventDefault()
      setSubmenu(false)
      menuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus()
    }
    else if (e.key === 'Escape' || e.key === 'Tab') { if (e.key === 'Escape') e.preventDefault(); close() }
    else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) {
      e.preventDefault()
      const next = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : (index + (e.key === 'ArrowUp' ? -1 : 1) + items.length) % items.length
      items[next]?.focus()
    }
  }
  return (
    <>
      {onEdit && <div className="pl-row-announcement" ref={liveRef} aria-live="polite" aria-atomic="true" />}
      {album.tracks.map((t, i) => {
        const mixtape = album.dir.startsWith('mixtape:')
        const title = trackRowName(t, i)
        const artist = t.artist || 'Unknown artist'
        const name = title + (mixtape ? ` – ${artist}` : '')
        const isMissing = missing.has(t.path)
        const className = `pl-row${t.path === currentPath ? ' current' : ''}${i === selected ? ' selected' : ''}${isMissing ? ' missing' : ''}`
        const style = { height: mixtape ? Math.max(pitch * 2, 96) : pitch, lineHeight: `${pitch}px`, fontSize: rowFont, paddingLeft: padLeft }
        const body = (
          <>
            <span className="pl-name">
              <span className="pl-text">{mixtape ? title : name}</span>
              {mixtape && <span className="pl-artist">{artist}</span>}
            </span>
            <span className="pl-dur">{formatDuration(t.durationMs)}</span>
          </>
        )
        // Inert rows are plain divs: not focusable, no hover highlight (CSS .pl-row.inert).
        return <div className={`pl-row-wrap${mixtape ? ' mixtape' : ''}${onEdit ? ' editable' : ''}`} key={`${i}:${t.path}`}
          onContextMenu={e => {
            if (!allowAdd) return
            e.preventDefault()
            e.stopPropagation()
            const trigger = rowRefs.current[i] ?? e.currentTarget
            setChoices([])
            setError(null)
            setSubmenu(false)
            setMenu({ path: t.path, index: i, x: e.clientX, y: e.clientY, trigger })
          }}
          draggable={!!onEdit}
          onDragStart={e => {
            if (!onEdit) return
            dragIndex.current = i
            e.dataTransfer.effectAllowed = 'move'
            e.dataTransfer.setData('application/x-mixtape-row', String(i))
          }}
          onDragEnd={() => { dragIndex.current = null }}
          onDragOver={e => { if (onEdit && dragIndex.current !== null) { e.preventDefault(); e.dataTransfer.dropEffect = 'move' } }}
          onDrop={e => {
            if (!onEdit || dragIndex.current === null) return
            e.preventDefault()
            e.stopPropagation()
            void move(dragIndex.current, i)
            dragIndex.current = null
          }}>
          {onRowClick ? (
          <button
            type="button"
            ref={el => { rowRefs.current[i] = el }}
            title={isMissing ? `${name}\nMissing file: ${t.path}` : name}
            aria-disabled={isMissing}
            className={className}
            style={style}
            aria-haspopup={allowAdd ? 'menu' : undefined}
            aria-expanded={allowAdd ? menu?.index === i : undefined}
            aria-controls={menu?.index === i ? menuId : undefined}
            onKeyDown={e => {
              if (!onEdit || !e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || !['ArrowUp', 'ArrowDown'].includes(e.key)) return
              e.preventDefault()
              e.stopPropagation()
              const to = keyboardMoveIndex(e.key, i, album.tracks.length)
              if (to !== null) void move(i, to)
            }}
            onClick={onRowClick && ((e) => { if (!isMissing) onRowClick(e, i) })}
          >
            {body}
          </button>
        ) : (
          <div title={isMissing ? `${name}\nMissing file: ${t.path}` : name} className={`${className} inert`} style={style}>
            {body}
          </div>
        )}
          {onEdit && <button type="button" className="pl-mixtape-remove" title="Remove from Mixtape"
            aria-label={`Remove from Mixtape: ${name}`} onKeyDown={e => e.stopPropagation()}
            onClick={e => { e.stopPropagation(); void onEdit({ type: 'remove', index: i }) }}>×</button>}
        </div>
      })}
      {menu && createPortal(
        <div ref={menuRef} id={menuId} className="pl-mixtape-menu" role="menu" aria-label="Track actions"
          style={{ left: menu.x, top: menu.y }} onKeyDown={menuKeys} onPointerDown={e => e.stopPropagation()}
          onWheel={e => e.stopPropagation()} onContextMenu={e => { e.preventDefault(); e.stopPropagation() }}>
          <button type="button" role="menuitem" aria-haspopup="menu" aria-expanded={submenu}
            aria-controls={`${menuId}-submenu`} onMouseEnter={() => setSubmenu(true)} onClick={() => setSubmenu(true)}>Add to Mixtape ▸</button>
          {submenu && <div id={`${menuId}-submenu`} className="pl-mixtape-submenu" role="menu" aria-label="Add to Mixtape">
            {mixtapeMenuItems(choices).map(m => <button type="button" role="menuitem" key={m.id ?? 'new'} aria-disabled={busy} onClick={() => void add(m.id)}>{m.label}</button>)}
          </div>}
          {error && <div role="alert" className="pl-mixtape-error">{error}</div>}
        </div>, document.body
      )}
    </>
  )
}
