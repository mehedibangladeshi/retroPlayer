import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'
import { PAGE_SIZE, pageStart, stepOne, stepPage, wheelDir } from './cassetteDesign'
import { pageSlots } from './designPagerSlots'
import './DesignPager.css'

export interface DesignPagerProps {
  designs: string[]
  value: string
  onSelect: (design: string) => void
  renderTile: (design: string, selected: boolean) => ReactNode
}

export default function DesignPager({ designs, value, onSelect, renderTile }: DesignPagerProps) {
  const selectedIndex = Math.max(0, designs.indexOf(value))
  const [paging, setPaging] = useState(() => ({ value, start: pageStart(selectedIndex) }))
  const rowRef = useRef<HTMLDivElement>(null)
  const total = designs.length
  const lastPage = pageStart(Math.max(0, total - 1))
  const start = Math.min(paging.start, lastPage)

  // Sync during render so an external selection never paints the previous page.
  // Manual paging stays independent until the selected value actually changes.
  if (paging.value !== value) setPaging({ value, start: pageStart(selectedIndex) })

  useEffect(() => {
    const row = rowRef.current
    if (!row) return
    const wheel = (event: WheelEvent): void => {
      event.preventDefault()
      event.stopPropagation()
      const dir = wheelDir(event.deltaX, event.deltaY)
      if (dir) setPaging((current) => ({
        ...current,
        start: pageStart(stepPage(Math.min(current.start, lastPage), dir, total))
      }))
    }
    row.addEventListener('wheel', wheel, { passive: false })
    return () => row.removeEventListener('wheel', wheel)
  }, [lastPage, total])

  const movePage = (dir: -1 | 1): void => {
    setPaging((current) => ({ ...current, start: pageStart(stepPage(start, dir, total)) }))
  }
  const keyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    // Let buttons handle Space normally, but keep it away from transport shortcuts.
    if (event.key === ' ') event.stopPropagation()
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    event.stopPropagation()
    if (!total) return
    const index = event.key === 'Home' ? 0 : event.key === 'End' ? total - 1
      : stepOne(selectedIndex, event.key === 'ArrowLeft' ? -1 : 1, total)
    setPaging({ value, start: pageStart(index) })
    rowRef.current?.focus()
    onSelect(designs[index])
  }

  return (
    <div className="dp-pager" onKeyDown={keyDown}>
      <div className="dp-row" ref={rowRef} tabIndex={0} role="listbox" aria-label="Cassette design">
        {pageSlots(designs, start, PAGE_SIZE).map((design, slot) => design === null
          ? <div key={`slot-${slot}`} className="dp-placeholder" aria-hidden="true" />
          : <button
              key={design}
              type="button"
              className={`dp-tile${design === value ? ' dp-sel' : ''}`}
              role="option"
              aria-label={design}
              aria-selected={design === value}
              tabIndex={-1}
              onClick={() => { rowRef.current?.focus(); onSelect(design) }}
            >
              <span className="dp-art">{renderTile(design, design === value)}</span>
              <span className="dp-name">{design.replaceAll('-', ' ')}</span>
            </button>
        )}
      </div>
      <div className="dp-controls">
        <button type="button" className="dp-arrow" aria-label="Previous design page" disabled={start === 0} onClick={() => movePage(-1)}>‹</button>
        <div className="dp-indicator" aria-live="polite">Page {total ? start / PAGE_SIZE + 1 : 0} / {Math.ceil(total / PAGE_SIZE)}</div>
        <button type="button" className="dp-arrow" aria-label="Next design page" disabled={start >= lastPage} onClick={() => movePage(1)}>›</button>
      </div>
    </div>
  )
}
