import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { keyAction, nextHighlight } from './dropdownKeys'
import './Dropdown.css'

export type DropdownOption<T extends string> = { value: T; label: string }

type DropdownProps<T extends string> = {
  label: string
  value: T
  options: DropdownOption<T>[]
  onChange: (v: T) => void
}

export default function Dropdown<T extends string>({ label, value, options, onChange }: DropdownProps<T>) {
  const [open, setOpen] = useState(false)
  const [highlight, setHighlight] = useState(-1)
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const id = useId()
  const selected = options.findIndex((option) => option.value === value)
  const active = nextHighlight(highlight, '', options.length)

  useEffect(() => {
    if (!open) return
    listRef.current?.focus()
    const outside = (event: PointerEvent): void => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])

  useEffect(() => {
    if (open && active >= 0) {
      listRef.current?.children[active]?.scrollIntoView({ block: 'nearest' })
    }
  }, [open, active])

  const show = (): void => {
    setHighlight(Math.max(0, selected))
    setOpen(true)
  }
  const close = (): void => {
    setOpen(false)
    buttonRef.current?.focus()
  }
  const select = (index: number): void => {
    const option = options[index]
    close()
    if (option) onChange(option.value)
  }
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const action = keyAction(event.key, open)
    if (action === 'none') return
    event.stopPropagation()
    // Keep the browser's normal focus traversal for Tab.
    if (event.key !== 'Tab') event.preventDefault()
    if (action === 'open') show()
    else if (action === 'close') {
      if (event.key === 'Tab') setOpen(false)
      else close()
    } else if (action === 'move') setHighlight(nextHighlight(active, event.key, options.length))
    else if (action === 'select') select(active)
  }

  return (
    <div
      className="dd-root"
      ref={rootRef}
      onKeyDown={onKeyDown}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
      }}
    >
      <span className="dd-caption" id={`${id}-caption`}>{label}</span>
      <button
        type="button"
        className="dd-trigger"
        ref={buttonRef}
        aria-labelledby={`${id}-caption ${id}-value`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => { if (open) close(); else show() }}
      >
        <span className="dd-value" id={`${id}-value`}>{options[selected]?.label ?? value}</span>
        <span className="dd-caret" aria-hidden="true" />
      </button>
      {open && (
        <div
          className="dd-list"
          id={id}
          ref={listRef}
          role="listbox"
          aria-label={label}
          aria-activedescendant={active >= 0 ? `${id}-${active}` : undefined}
          tabIndex={-1}
        >
          {options.map((option, index) => (
            <div
              key={option.value}
              id={`${id}-${index}`}
              className={`dd-option${active === index ? ' dd-highlight' : ''}`}
              role="option"
              aria-selected={option.value === value}
              onPointerMove={() => setHighlight(index)}
              onPointerDown={(event) => event.preventDefault()}
              onClick={() => select(index)}
            >
              {option.label}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
