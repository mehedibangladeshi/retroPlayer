import { ACCENT_FALLBACK, ACCENT_PRESETS } from '@shared/jFlapAccent'
import { contrastGrade, contrastRatio, coverFlapTheme, DEFAULT_FLAP_THEME, FLAP_THEME_PAIRS, isReadable, parseFlapTheme, type FlapTheme } from '@shared/flapTheme'
import { clampCrop, cropPixels, panCrop, zoomCrop, type Crop } from '@shared/jFlapCrop'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { flapClamp, flapGeometry, flapMoveTarget, flapPageKey, flapScrollLeft, flapSelect, flapSettle, flapShownPages, FLAP_BAR, FLAP_BORDER } from '@shared/flapGeometry'
import { FLAP_MAX_PAGES, flapFrameShown, flapHinges, flapScrollBehavior, flapStrip, flapTextCanScroll, flapVisiblePages, flapWheelDelta } from '@shared/jFlap'
import { FLAP_TEXT_DEFAULT, FLAP_TEXT_SIZES, flapTextSizes, stepFlapTextSize } from '@shared/flapTextSize'
import type { FlapPendingMove } from '@shared/flapGeometry'
import type { FlapImagePick, FlapState, TextPage } from '@shared/jFlap'
import { useJFlap } from '../useJFlap'
import { pickFlapImage } from '../jFlapImage'
import { latestSave } from '../latestSave'
import fontUrl from '../../../../../assets/font/Montserrat/Montserrat-VariableFont_wght.ttf?url'
import './JFlapView.css'

function themeStyle(theme?: FlapTheme): CSSProperties | undefined {
  if (theme) return { '--jf-text-bg': theme.bg, '--jf-text-fg': theme.text } as CSSProperties
  return undefined
}

function DescriptionTheme({ cover, description, theme, onChange }: { cover?: FlapTheme; description?: string; theme?: FlapTheme; onChange: (theme: FlapTheme | null) => void }) {
  const preview = theme ?? DEFAULT_FLAP_THEME
  const ratio = contrastRatio(preview)
  const grade = contrastGrade(ratio)
  const [tooLow, setTooLow] = useState(false)
  const matches = (pair: FlapTheme): boolean => theme?.bg === pair.bg && theme.text === pair.text
  const setColour = (field: keyof FlapTheme, value: string): void => {
    const pair = parseFlapTheme({ ...preview, [field]: value })
    setTooLow(!pair)
    if (pair) onChange(pair)
  }

  return <section aria-label="Description theme">
    <h5>Description theme</h5>
    <div className="jf-theme-pairs" role="group" aria-label="Theme pairs">{FLAP_THEME_PAIRS.map(pair =>
      <button key={pair.name} className="jf-theme-pair" style={themeStyle(pair)} aria-pressed={matches(pair)} onClick={() => onChange(pair)}>{pair.name}<small>Aa body text</small></button>
    )}</div>
    <button className="jf-auto" aria-pressed={!!cover && matches(cover)} disabled={!cover} onClick={() => { if (cover) onChange(cover) }}>Automatic from cover</button>
    <h5>Custom</h5>
    <div className="jf-custom">
      <input type="color" value={preview.bg} aria-label="Background" onInput={e => setColour('bg', e.currentTarget.value)} />
      <input type="color" value={preview.text} aria-label="Text" onInput={e => setColour('text', e.currentTarget.value)} />
      <span>Background / Text</span>
    </div>
    <p className="jf-theme-preview" aria-label="Description preview" style={themeStyle(preview)}>{description ?? 'Aa body text'}</p>
    {tooLow && <p className="jf-theme-low" role="alert">Too low to read: not saved.</p>}
    <div className="jf-theme-readability">Readability <output className={isReadable(ratio) ? 'ok' : grade === 'Low' ? 'bad' : 'mid'} title={`Contrast ${ratio.toFixed(1)}:1`}>{ratio.toFixed(1)}:1 {grade}</output></div>
    <p className="jf-palette-note">Saved for this album. <button className="jf-auto jf-theme-reset" disabled={!theme} onClick={() => onChange(null)}>Reset to default</button></p>
  </section>
}

function AccentPalette({ state }: { state: FlapState }) {
  const [open, setOpen] = useState(false)
  const [section, setSection] = useState<'accent' | 'description'>('accent')
  const [error, setError] = useState('')
  const [themeError, setThemeError] = useState('')
  const [saving, setSaving] = useState(false)
  const [draft, setDraft] = useState<{ theme: FlapTheme | null }>()
  const box = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const accent = state.accent ?? ACCENT_FALLBACK
  useEffect(() => {
    if (!open) return
    const blur = (): void => {
      // A native colour chooser may temporarily take focus from the window.
      const active = document.activeElement
      if (active?.matches('input[type=color]') && box.current?.contains(active)) return
      setOpen(false)
    }
    const outside = (e: PointerEvent): void => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    const escape = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); setOpen(false); trigger.current?.focus() }
    }
    window.addEventListener('blur', blur)
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape, true)
    return () => { window.removeEventListener('blur', blur); document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape, true) }
  }, [open])
  const [save] = useState(() => latestSave(async (colour: string | null): Promise<void> => {
    if (!state.dir) return
    setSaving(true)
    try { await window.retro.saveJFlapAccent({ dir: state.dir, revision: state.revision, colour }); setError('') }
    catch (err) { setError(String(err)) }
    finally { setSaving(false) }
  }))
  const [saveTheme] = useState(() => latestSave(async (theme: FlapTheme | null): Promise<void> => {
    if (!state.dir) return
    try { await window.retro.saveJFlapTheme({ dir: state.dir, revision: state.revision, theme }); setThemeError('') }
    catch (err) { setThemeError(String(err)) }
  }))
  const chooseTheme = (theme: FlapTheme | null): void => {
    const pair = theme && parseFlapTheme(theme)
    if (pair === undefined) return
    const choice = { theme: pair }
    setDraft(choice)
    void saveTheme(choice.theme).then(() => setDraft(current => current === choice ? undefined : current))
  }
  const theme = draft ? draft.theme ?? undefined : parseFlapTheme(state.flapTheme)
  const cover = state.coverSwatches?.[0]
  const swatches = (label: string, colours: readonly string[]): React.ReactNode => <>
    <h5>{label}</h5><div className="jf-swatches" role="group" aria-label={label}>{colours.map(colour => <button key={colour} className="jf-swatch" aria-label={`Accent ${colour}`} aria-pressed={accent === colour} style={{ background: colour }} disabled={saving} onClick={() => void save(colour)} />)}</div>
  </>
  return <div className="jf-palette-anchor" ref={box}>
    <button ref={trigger} className="jf-palette-button" aria-label="Accent colour" title="Accent colour" aria-expanded={open} onClick={() => setOpen(!open)}><svg viewBox="0 0 16 16"><path d="M8 1.5a6.5 6.5 0 100 13c1 0 1.4-.7 1-1.5-.5-1 .1-1.8 1.1-1.8H12a2.5 2.5 0 002.5-2.5C14.5 4.6 11.6 1.5 8 1.5z" /><circle cx="5" cy="7" r=".7" /><circle cx="8" cy="4.8" r=".7" /><circle cx="11" cy="7" r=".7" /></svg></button>
    {open && <div className="jf-palette" role="dialog" aria-label="Accent colour palette">
      <div className="jf-palette-sections" role="group" aria-label="Palette section">
        <button aria-pressed={section === 'accent'} onClick={() => setSection('accent')}>Accent</button>
        <button aria-pressed={section === 'description'} onClick={() => setSection('description')}>Description theme</button>
      </div>
      {section === 'accent' ? <>
        {swatches('From cover', state.coverSwatches ?? [])}
        <button className="jf-auto" aria-label="Use automatic cover accent" aria-pressed={!!state.accentAutomatic} disabled={saving} onClick={() => void save(null)}>Automatic from cover</button>
        {swatches('Presets', ACCENT_PRESETS)}
        <h5>Custom</h5><div className="jf-custom"><input type="color" aria-label="Custom accent colour" value={accent} onChange={e => void save(e.target.value)} /><span>{accent}</span></div>
        <p className="jf-palette-note">Saved for this album.</p>
        {error && <p role="alert">{error}</p>}
      </> : <>
        <DescriptionTheme cover={cover ? coverFlapTheme(cover) : undefined} description={state.pages.find((page): page is TextPage => page.type === 'text' && !!page.description)?.description} theme={theme} onChange={chooseTheme} />
        {themeError && <p role="alert">{themeError}</p>}
      </>}
    </div>}
  </div>
}

function TextEditor({ state, index, page, cancel }: { state: FlapState; index: number; page?: TextPage; cancel: () => void }) {
  const [title, setTitle] = useState(page?.title ?? '')
  const [description, setDescription] = useState(page?.description ?? '')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const save = async (): Promise<void> => {
    if (!state.dir || saving) return
    setSaving(true)
    try {
      await window.retro.saveJFlapText({ dir: state.dir, revision: state.revision, index, page: { type: 'text', title, description } })
    } catch (err) { setError(String(err)); setSaving(false) }
  }
  return <div className="jf-editor" role="group" aria-label="Text editor" onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); cancel() } }}>
    <h2>Edit text</h2>
    <div className="jf-field"><label htmlFor="jf-title">Title (optional)<span className={title.length >= 54 ? 'warn' : ''}>{title.length} / 60</span></label><input autoFocus id="jf-title" maxLength={60} autoComplete="off" value={title} onChange={(e) => setTitle(e.target.value)} /></div>
    <div className="jf-field grow"><label htmlFor="jf-description">Description (optional)<span className={description.length >= 1080 ? 'warn' : ''}>{description.length} / 1200</span></label><textarea id="jf-description" maxLength={1200} value={description} onChange={(e) => setDescription(e.target.value)} /></div>
    {error && <p role="alert">{error}</p>}
    <div className="jf-actions"><span>Both empty removes this page</span><button className="jf-btn" onClick={cancel} disabled={saving}>Cancel</button><button className="jf-btn primary" onClick={() => void save()} disabled={saving}>Save</button></div>
  </div>
}

function ImageEditor({ state, index, pick, cancel }: { state: FlapState; index: number; pick: FlapImagePick; cancel: () => void }) {
  const [image, setImage] = useState(pick)
  const [crop, setCrop] = useState(pick.crop)
  const preview = useRef<HTMLDivElement>(null)
  const drag = useRef<{ id: number; x: number; y: number; crop: Crop; scale: number } | null>(null)
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const scope = { dir: state.dir!, revision: state.revision, index }
  const choose = async (): Promise<void> => {
    setBusy(true)
    try { const next = await pickFlapImage(scope); if (next) { setImage(next); setCrop(next.crop) } setError('') }
    catch (err) { setError(String(err)) }
    finally { setBusy(false) }
  }
  const save = async (): Promise<void> => {
    setBusy(true)
    try { await window.retro.saveJFlapImage({ ...scope, token: image.token, crop: cropPixels(image.size, crop) }) }
    catch (err) { setError(String(err)); setBusy(false) }
  }
  const zoom = Math.min(image.size.width, image.size.height) / crop.width
  const zoomTo = (value: number): void => setCrop(c => zoomCrop(image.size, c, value))
  useEffect(() => {
    const element = preview.current
    if (!element || busy) return
    const wheel = (e: WheelEvent): void => {
      e.preventDefault()
      const delta = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 440 : 1)
      setCrop(c => zoomCrop(image.size, c, Math.min(4, Math.max(1, Math.min(image.size.width, image.size.height) / c.width * Math.exp(-delta * .0015)))))
    }
    element.addEventListener('wheel', wheel, { passive: false })
    return () => element.removeEventListener('wheel', wheel)
  }, [image, busy])
  const pixels = cropPixels(image.size, crop), scale = 440 / pixels.width
  const endDrag = (): void => { drag.current = null; setDragging(false) }
  return <div className="jf-editor jf-image-editor" role="group" aria-label="Image editor" onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); if (!busy) cancel() } }}>
    <h2>Crop image</h2>
    <div ref={preview} className={`jf-preview ${dragging ? 'dragging' : ''}`} onPointerDown={e => {
      if (busy || e.button !== 0 || drag.current) return
      e.preventDefault()
      e.currentTarget.setPointerCapture(e.pointerId)
      drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, crop, scale: e.currentTarget.getBoundingClientRect().width / 520 }
      setDragging(true)
    }} onPointerMove={e => {
      const d = drag.current
      if (d && d.id === e.pointerId) setCrop(panCrop(image.size, d.crop, (e.clientX - d.x) / d.scale, (e.clientY - d.y) / d.scale))
    }} onPointerUp={e => { if (drag.current?.id === e.pointerId) { endDrag(); e.currentTarget.releasePointerCapture(e.pointerId) } }} onPointerCancel={endDrag} onLostPointerCapture={endDrag}>
      <img src={image.dataUrl} draggable={false} alt="Editable source image" style={{ width: image.size.width * scale, height: image.size.height * scale, left: 40 - pixels.x * scale, top: 40 - pixels.y * scale }} /><div className="jf-crop-grid" />
    </div>
    <p className="jf-image-hint">Drag to reposition, scroll to zoom. The inner square becomes the page.</p>
    <div className="jf-zoom"><button className="jf-zoom-button" aria-label="Zoom out" disabled={busy || zoom <= 1} onClick={() => zoomTo(zoom - .2)}>−</button><input autoFocus aria-label="Zoom" type="range" min="1" max="4" step="0.01" value={zoom} disabled={busy} onChange={e => zoomTo(Number(e.target.value))} /><button className="jf-zoom-button" aria-label="Zoom in" disabled={busy || zoom >= 4} onClick={() => zoomTo(zoom + .2)}>+</button></div>
    <div className="jf-image-options"><button className="jf-btn" onClick={() => setCrop(clampCrop(image.size))} disabled={busy}>Reset</button><button className="jf-btn" onClick={() => void choose()} disabled={busy}>Choose another image</button></div>
    {error && <p role="alert">{error}</p>}
    <div className="jf-actions"><button className="jf-btn" onClick={cancel} disabled={busy}>Cancel</button><button className="jf-btn primary" onClick={() => void save()} disabled={busy}>Save</button></div>
  </div>
}

function PageContent({ state, index }: { state: FlapState; index: number }) {
  const [edit, setEdit] = useState<number | null>(null)
  const [confirm, setConfirm] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [image, setImage] = useState<FlapImagePick | null>(null)
  const [picking, setPicking] = useState(false)
  const page = state.pages[index]
  const theme = parseFlapTheme(state.flapTheme)
  const cancel = (): void => { setEdit(null); setImage(null); window.retro.jFlapEntry(null, state.revision) }
  const clear = async (): Promise<void> => {
    if (!state.dir) return
    try { await window.retro.saveJFlapText({ dir: state.dir, revision: state.revision, index, page: { type: 'text' } }) }
    catch (err) { setError(String(err)) }
  }
  const pick = async (edit = false): Promise<void> => {
    if (!state.dir || picking) return
    setPicking(true)
    try { const scope = { dir: state.dir, revision: state.revision, index }; const next = await (edit ? window.retro.editJFlapImage(scope) : pickFlapImage(scope)); if (next) setImage(next); setError('') }
    catch (err) { setError(String(err)) }
    finally { setPicking(false) }
  }
  return <>
    
    {image ? <ImageEditor state={state} index={index} pick={image} cancel={cancel} /> : edit !== null || (index === state.pages.length && state.draft === 'text') ? <TextEditor state={state} index={edit ?? state.pages.length} page={page?.type === 'text' ? page : undefined} cancel={cancel} /> : page ? <>
      {page.type === 'image' ? page.dataUrl ? <img className="jf-image" src={page.dataUrl} alt={`Page ${index + 1} image`} /> : <div className="jf-missing" role="status"><p>This image is missing. Choose another image or clear this page.</p><button className="jf-btn" disabled={picking} onClick={() => void pick()}>Replace image</button></div> : <div className={`jf-text ${page.title && page.description ? 'both' : page.title ? 'title-only' : 'desc-only'}`} tabIndex={0} aria-label={`Page ${index + 1} text`}>
        {page.title && <h3>{page.title}</h3>}{page.title && page.description && <hr />}{page.description && <p className={theme ? 'jf-themed-description' : undefined} style={themeStyle(theme)}>{page.description}</p>}
      </div>}
      <div className="jf-tools"><button className="jf-btn" aria-label={`Edit page ${index + 1}`} disabled={picking} onClick={() => page.type === 'image' ? void pick(!!page.dataUrl) : setEdit(index)}>{page.type === 'image' && !page.dataUrl ? 'Replace image' : 'Edit'}</button><button className="jf-btn" aria-label={`Clear page ${index + 1}`} onClick={() => setConfirm(index)}>Clear</button></div>

      {confirm !== null && <div className="jf-confirm" role="alertdialog" aria-label="Clear this page?" onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setConfirm(null) } }}><b>Clear this page?</b><div><button autoFocus className="jf-btn primary" onClick={() => void clear()}>Clear</button><button className="jf-btn" onClick={() => setConfirm(null)}>Keep</button></div>{error && <p role="alert">{error}</p>}</div>}
    </> : <div className="jf-add"><h1>Add a page</h1>
      <button className="jf-entry" disabled={picking} onClick={() => void pick()}><svg viewBox="0 0 58 58"><rect x="7" y="9" width="44" height="40" rx="3" /><circle cx="20" cy="22" r="4" /><path d="m9 44 13-13 9 8 8-9 12 14" /></svg>Add image</button>
      <button className="jf-entry" onClick={() => window.retro.jFlapEntry('text', state.revision)}><svg viewBox="0 0 58 58"><path d="M10 12h38M29 12v36M21 48h16" /></svg>Add text</button>
    </div>}
    {!image && error && <p className="jf-image-error" role="alert">{error}</p>}
  </>
}

function Spread({ state, scale, reduced, selected, onSelect }: { state: FlapState; scale: number; reduced: boolean; selected: number; onSelect: (index: number) => void }) {
  const visible = flapShownPages(state.open, state.pages.length, state.reveal)
  const [motion, setMotion] = useState({ previous: 0, visible: 0 })
  const scroller = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // Two frames establish the closed hinge on first mount before opening it.
    let second = 0
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => setMotion(m => ({ previous: m.visible, visible })))
    })
    return () => { cancelAnimationFrame(first); cancelAnimationFrame(second) }
  }, [visible])
  // A move or a new selection scrolls its page into view (declared first so the newest-page scroll below wins on open).
  useEffect(() => {
    const el = scroller.current
    if (el && flapStrip(visible)) el.scrollTo({ left: flapScrollLeft(selected, el.scrollLeft, el.clientWidth, scale), behavior: flapScrollBehavior(reduced) })
  }, [selected, scale, visible, reduced])
  // The window shows three pages; bring the newest one into view when there are more.
  useEffect(() => { scroller.current?.scrollTo({ left: Math.max(0, visible - 3) * 792 * scale, behavior: flapScrollBehavior(reduced) }) }, [visible, scale, reduced])
  // Vertical wheel scrolls the strip sideways, unless the pointer is over page text that can still scroll that way.
  useEffect(() => {
    const el = scroller.current
    if (!el || !flapStrip(visible)) return
    const wheel = (e: WheelEvent): void => {
      if (e.defaultPrevented || (e.target as Element).closest('.jf-editor, textarea, input')) return
      const text = (e.target as Element).closest('.jf-text')
      if (text && flapTextCanScroll(text.scrollTop, text.clientHeight, text.scrollHeight, e.deltaY) && text.scrollHeight > text.clientHeight) return
      const d = flapWheelDelta(e.deltaX, e.deltaY, e.deltaMode, el.scrollLeft, el.scrollWidth - el.clientWidth)
      if (d === null) return
      e.preventDefault()
      el.scrollBy({ left: d, behavior: flapScrollBehavior(reduced) })
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [visible, reduced])
  const hinges = flapHinges(motion.previous, motion.visible, reduced)
  const hinge = (index: number): { angle: number; delay: number } => index < 3 ? hinges[index] : { angle: index < motion.visible ? 0 : index % 2 ? -172 : 172, delay: 0 }
  const page = (index: number): React.ReactNode => {
    const h = hinge(index)
    const shown = index < visible
    const hasPage = index < state.pages.length
    return <div className={`jf-hinge jf-hinge-${index + 1} ${index < motion.visible ? 'open' : ''}`} style={{ '--angle': `${h.angle}deg`, '--delay': `${h.delay}ms` } as CSSProperties}>
      <div className="jf-face" data-index={index} inert={!shown} aria-hidden={!shown}>
        {index <= state.pages.length && <PageContent key={`${state.revision}:${state.draft}`} state={state} index={index} />}
        {shown && index === 0 && <button className="jf-fold" aria-label="Fold J-Flap" onClick={() => window.retro.foldJFlap()}><svg viewBox="0 0 10 18"><path d="m7 2-5 7 5 7" /></svg></button>}
        {shown && hasPage && index === state.pages.length - 1 && state.pages.length < FLAP_MAX_PAGES && !state.reveal && <button className="jf-fold jf-right" aria-label="Unfold another page" onClick={() => window.retro.revealJFlap(true, state.revision)}><svg viewBox="0 0 10 18"><path d="m3 2 5 7-5 7" /></svg></button>}
        {shown && !hasPage && index > 0 && <button className="jf-fold" aria-label="Fold this page back" onClick={() => window.retro.revealJFlap(false, state.revision)}><svg viewBox="0 0 10 18"><path d="m7 2-5 7 5 7" /></svg></button>}
      </div>
      {index < FLAP_MAX_PAGES - 1 && page(index + 1)}
    </div>
  }
  const strip = flapStrip(visible)
  const choose = (e: React.SyntheticEvent): void => {
    const index = flapSelect(Number((e.target as Element).closest('.jf-face')?.getAttribute('data-index')), state.pages.length)
    if (index !== null) onSelect(index)
  }
  return <div ref={scroller} className={`jf-scroll ${strip ? 'strip' : ''}`} onPointerDownCapture={choose} onFocusCapture={choose}>
    <div className="jf-sizer" style={strip ? { width: (794 * visible - 2 * (visible - 1)) * scale } : undefined}>
      <div className="jf-spread" style={{ transform: `scale(${scale})` }}>{page(0)}</div>
    </div>
  </div>
}

function SizeButtons({ step, onStep }: { step: number; onStep: (dir: 1 | -1) => void }) {
  return <>
    <button className="jf-chrome jf-size jf-size-down" aria-label="Smaller text" title="Smaller text" disabled={step <= 0} onClick={() => onStep(-1)}>A−</button>
    <button className="jf-chrome jf-size jf-size-up" aria-label="Larger text" title="Larger text" disabled={step >= FLAP_TEXT_SIZES.length - 1} onClick={() => onStep(1)}>A+</button>
  </>
}

function MoveButtons({ state, selected, busy, onMove }: { state: FlapState; selected: number; busy: boolean; onMove: (delta: -1 | 1) => void }) {
  const arrow = (delta: -1 | 1, label: string, path: string): React.ReactNode => <button className={`jf-chrome jf-move jf-move-${delta < 0 ? 'left' : 'right'}`} aria-label={label} title={label} disabled={busy || flapMoveTarget(selected, state.pages.length, delta) === null} onClick={() => onMove(delta)}><svg viewBox="0 0 10 18"><path d={path} /></svg></button>
  return <>{arrow(-1, 'Move page left', 'm7 3-5 6 5 6')}{arrow(1, 'Move page right', 'm3 3 5 6-5 6')}</>
}

export default function JFlapView() {
  const state = useJFlap()
  const [pick, setPick] = useState<{ dir: string | null | undefined; index: number }>({ dir: undefined, index: 0 }) // the page the move buttons act on, per album
  const [pending, setPending] = useState<(FlapPendingMove & { dir: string | null | undefined }) | null>(null)
  const count = state?.pages.length ?? 0
  const selected = flapClamp(pick.dir === state?.dir ? pick.index : 0, count)
  const setSelected = (index: number): void => setPick({ dir: state?.dir, index: flapClamp(index, count) })
  // The move IPC returns void either way: settle on the next state (new revision) instead of on its promise.
  if (pending && state && (state.dir !== pending.dir || state.revision !== pending.revision)) {
    setPending(null)
    setPick({ dir: state.dir, index: state.dir === pending.dir ? flapSettle(pending, state.revision, state.pages) ?? 0 : 0 })
  }
  useEffect(() => {
    if (!pending) return
    const t = setTimeout(() => setPending(null), 2000)
    return () => clearTimeout(t)
  }, [pending])
  const move = (delta: -1 | 1): void => {
    const target = flapMoveTarget(selected, count, delta)
    if (!state?.dir || pending || target === null) return
    setPending({ dir: state.dir, from: selected, target, revision: state.revision, keys: state.pages.map(flapPageKey) })
    window.retro.moveJFlapPage({ dir: state.dir, revision: state.revision, index: selected, delta }).catch(() => setPending(null))
  }
  const [textStep, setTextStep] = useState(FLAP_TEXT_DEFAULT)
  useEffect(() => { void window.retro.getFlapTextSize().then(setTextStep, () => {}) }, [])
  const stepText = (dir: 1 | -1): void => { const next = stepFlapTextSize(textStep, dir); setTextStep(next); window.retro.setFlapTextSize(next) }
  const t = flapTextSizes(textStep)
  const [pageSize, setPageSize] = useState(Math.max(1, flapGeometry(window.innerHeight).page))
  const [innerWidth, setInnerWidth] = useState(window.innerWidth)
  const framed = !!state && flapFrameShown(state.open, innerWidth, pageSize, flapVisiblePages(state.open, state.pages.length, state.reveal), FLAP_BORDER)
  const [reduced, setReduced] = useState(matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)')
    const motion = (): void => { setReduced(media.matches); window.retro.jFlapMotion(media.matches) }
    motion()
    media.addEventListener('change', motion)
    return () => media.removeEventListener('change', motion)
  }, [])
  useEffect(() => {
    const resize = (): void => { if (window.innerHeight > FLAP_BAR + 2 * FLAP_BORDER) setPageSize(flapGeometry(window.innerHeight).page) }
    window.addEventListener('resize', resize)
    const width = (): void => setInnerWidth(window.innerWidth)
    window.addEventListener('resize', width)
    const key = (e: KeyboardEvent): void => { if (e.key === 'Escape') window.retro.foldJFlap() }
    window.addEventListener('keydown', key)
    return () => { window.removeEventListener('resize', resize); window.removeEventListener('resize', width); window.removeEventListener('keydown', key) }
  }, [])
  return <div className={`jf-stage${framed ? ' framed' : ''}`} style={{ '--jf-accent': state?.accent ?? ACCENT_FALLBACK, '--jf-page': `${pageSize}px`, '--jf-border': `${FLAP_BORDER}px`, '--jf-body': `${t.body}px`, '--jf-body-only': `${t.bodyOnly}px`, '--jf-title': `${t.title}px`, '--jf-title-only': `${t.titleOnly}px`, '--jf-label': `${t.label}px`, '--jf-btn-font': `${t.button}px`, '--jf-btn-h': `${t.buttonHeight}px`, '--jf-btn-pad': `${t.buttonPad}px` } as CSSProperties}>
    <style>{`@font-face { font-family: 'Montserrat'; src: url(${fontUrl}) format('truetype'); font-weight: 100 900; }`}</style>
    <div className="jf-bar"><div className="jf-titlebar" />{state?.open && <SizeButtons step={textStep} onStep={stepText} />}{state?.open && <MoveButtons state={state} selected={selected} busy={!!pending} onMove={move} />}{state?.open && <AccentPalette key={`${state.dir}:${state.revision}`} state={state} />}<button className="jf-chrome jf-close" aria-label="Close J-Flap" onClick={() => window.retro.closeWindow()} /></div>
    {state && <Spread key={state.dir} state={state} scale={pageSize / 794} reduced={reduced} selected={selected} onSelect={setSelected} />}
  </div>
}
