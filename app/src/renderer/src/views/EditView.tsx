import { useEffect, useRef, useState } from 'react'
import type { AlbumEditState } from '@shared/api'
import { CASSETTE_DESIGNS, type CassetteDesign } from '@shared/cassettes'
import { SPINE_ASPECT } from '@shared/rack'
import type { SpineStyle } from '@shared/spineStyle'
import { hexRgb, inkFor } from '@shared/spineColor'
import { cassetteFiles } from './cassetteDesign'
import { effectiveTitle, initialForm, offsetFromDrag, pickCover, pickSpineColor, pickInk, pickBorderWidth, pickBorderColor, resetForm, sectionsFor, toSave, type EditForm } from './editForm'
import Dropdown from './Dropdown'
import DesignPager from './DesignPager'
import { EditPreview } from './EditPreview'
import { type EditSection, sectionOf } from './editSections'
import { customInkSeed, previewColors } from './previewColors'
import fontUrl from '@assets/playlist/fonts/Montserrat-VariableFont_wght.ttf?url'
import './RackView.css'
import './EditView.css'

const urls = import.meta.glob<string>('@assets/png/cassette-*.png', { query: '?url', import: 'default', eager: true })
const urlFor = (file: string): string | undefined => Object.entries(urls).find(([k]) => k.endsWith(`/${file}`))?.[1]

const COVER = 180 // draggable cover edge in the Cover section, px
const STRIP_W = COVER * SPINE_ASPECT
const SECTION_LABELS: Record<EditSection, string> = { cover: 'Cover', colours: 'Spine & colours', title: 'Title text', cassette: 'Cassette design' }

export default function EditView() {
  const [state, setState] = useState<AlbumEditState | null>(null)
  const [form, setForm] = useState<EditForm | null>(null)
  const [picked, setPicked] = useState<string | null>(null) // data URL of a newly picked cover
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [section, setSection] = useState<EditSection>('cover')
  const coverRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const apply = (s: AlbumEditState | null): void => {
      if (!s) return
      const requested = sectionOf(s)
      setSection(sectionsFor(s).includes(requested) ? requested : 'cover')
      setState(s); setForm(() => initialForm(s)); setPicked(null); setError('')
    }
    let pushed = false // a retarget push is newer than the initial fetch
    void window.retro.getAlbumEdit().then((s) => { if (!pushed) apply(s) })
    const off = window.retro.onAlbumEdit((s) => { pushed = true; apply(s) })
    // Cover set from the Cover art window: only the saved cover changes; a pending pick or Reset still wins.
    const offCover = window.retro.onAlbumEditCover((u) => setState((s) => (s && s.dir === u.dir ? { ...s, cover: u.cover } : s)))
    return () => { pushed = true; off(); offCover() }
  }, [])

  if (!state || !form) return <div className="ed" />
  const sections = sectionsFor(state)
  const set = (p: Partial<EditForm>): void => setForm((f) => f ? { ...f, ...p } : f)
  const setStyle = (patch: SpineStyle | ((style: SpineStyle) => SpineStyle)): void => setForm((f) => {
    if (!f) return f
    const next = { ...f.spineStyle, ...(typeof patch === 'function' ? patch(f.spineStyle ?? {}) : patch) }
    if (!next.bold) delete next.bold
    if (!next.italic) delete next.italic
    if (!next.underline) delete next.underline
    if (next.align === 'center') delete next.align
    if (next.size === 'medium') delete next.size
    if (!next.css) delete next.css
    return { ...f, spineStyle: Object.keys(next).length ? next : undefined }
  })
  const cover = picked ?? (form.clearCover ? state.defaultCover : state.cover)
  const text = effectiveTitle(form.text, state.defaultText)
  const { ink } = previewColors({ ...form, text }, !!cover)
  const inkSeed = customInkSeed({ ...form, text }, !!cover)
  const borderSeed = form.spineStyle?.border?.color ?? inkFor(hexRgb(ink))

  const drag = (e: React.PointerEvent): void => {
    const box = coverRef.current!.getBoundingClientRect()
    set({ spineOffset: offsetFromDrag(e.clientX - box.left - STRIP_W / 2, COVER, STRIP_W) })
  }
  const pick = async (): Promise<void> => {
    try {
      const r = await window.retro.pickAlbumCover()
      if (r) { setPicked(r.dataUrl); setForm((f) => f ? pickCover(f, r.token) : f); setError('') }
    } catch (e) { setError(e instanceof Error ? e.message : String(e)) }
  }
  const save = async (): Promise<void> => {
    setBusy(true)
    try { await window.retro.saveAlbumEdit(toSave(state, form)); window.retro.closeAlbumEdit() }
    catch (e) { setError(e instanceof Error ? e.message : String(e)); setBusy(false) }
  }

  return (
    <div className="ed">
      <style>{`@font-face { font-family: 'Montserrat'; src: url(${fontUrl}) format('truetype'); font-weight: 100 900; }`}</style>
      <div className="ed-titlebar" />
      <span className="ed-title">Edit Album</span>
      <button type="button" className="ed-close" aria-label="Close" onClick={() => window.retro.closeAlbumEdit()}>×</button>

      <div className="ed-body">
        <div className="ed-sidebar" role="tablist" aria-label="Edit album sections" aria-orientation="vertical">
          {sections.map((item) => (
            <button
              key={item}
              id={`ed-tab-${item}`}
              type="button"
              role="tab"
              className="ed-tab"
              aria-selected={section === item}
              aria-controls={`ed-panel-${item}`}
              tabIndex={section === item ? 0 : -1}
              onClick={() => setSection(item)}
              onKeyDown={(e) => {
                if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
                e.preventDefault()
                const next = sections[(sections.indexOf(item) + (e.key === 'ArrowDown' ? 1 : -1) + sections.length) % sections.length]
                setSection(next)
                document.getElementById(`ed-tab-${next}`)?.focus()
              }}
            >{state.kind === 'mixtape' && item === 'title' ? 'Name' : SECTION_LABELS[item]}</button>
          ))}
        </div>
        <div className="ed-pane">
          <fieldset className="ed-fields" disabled={busy}>
            <section role="tabpanel" id="ed-panel-cover" aria-labelledby="ed-tab-cover" hidden={section !== 'cover'}>
              <h2>Cover</h2>
              <div className="ed-cover-actions">
                <button type="button" className="ed-control" onClick={pick}>Change album cover</button>
                <button type="button" className="ed-control" onClick={() => { set({ token: null, clearCover: true }); setPicked(null); setError('') }}>Reset cover</button>
              </div>
              <div className="ed-label">Strip position</div>
              <div className="ed-cover" ref={coverRef} style={{ width: COVER, height: COVER, background: cover ? `url("${cover}") center / cover` : '#c9c9c4' }}>
                {!cover && <span className="ed-nocover">{state.defaultText}</span>}
                <div
                  className="ed-strip"
                  style={{ width: STRIP_W, left: form.spineOffset * (COVER - STRIP_W) }}
                  onPointerDown={(e) => { if (!busy) { e.currentTarget.setPointerCapture(e.pointerId); drag(e) } }}
                  onPointerMove={(e) => { if (!busy && e.currentTarget.hasPointerCapture(e.pointerId)) drag(e) }}
                />
              </div>
              <input className="ed-position" type="range" min={0} max={1} step={0.001} aria-label="Strip position across the cover" value={form.spineOffset} onChange={(e) => set({ spineOffset: Number(e.target.value) })} />
              <div className="ed-hint">Drag the strip across the cover to choose which part shows on the spine.</div>
            </section>
            <section role="tabpanel" id="ed-panel-colours" aria-labelledby="ed-tab-colours" hidden={section !== 'colours'}>
              <h2>Spine &amp; colours</h2>
              <div className="ed-row ed-colour-row" role="group" aria-label="Spine colour">
                <span className="ed-colour-label">Spine colour</span>
                <div className="ed-segments">
                  <button type="button" className="ed-segment" aria-pressed={form.spineMode === 'cover'} onClick={() => set({ spineMode: 'cover' })}>Cover</button>
                  <button type="button" className="ed-segment" aria-pressed={form.spineMode === 'solid'} onClick={() => set({ spineMode: 'solid' })}>Solid</button>
                </div>
                <Swatch label="Pick spine colour" value={form.spineColor} onChange={(v) => setForm((f) => f ? pickSpineColor(f, v) : f)} />
                <span className="ed-hex">{form.spineColor}</span>
              </div>
              <div className="ed-row ed-colour-row" role="group" aria-label="Font colour">
                <span className="ed-colour-label">Font colour</span>
                <div className="ed-segments">
                  <button type="button" className="ed-segment" aria-pressed={!form.ink} onClick={() => setForm((f) => f ? pickInk(f, null) : f)}>Auto</button>
                  <button type="button" className="ed-segment" aria-pressed={!!form.ink} onClick={() => setForm((f) => f ? pickInk(f, inkSeed) : f)}>Custom</button>
                </div>
                <Swatch label="Pick font colour" value={inkSeed} onChange={(v) => setForm((f) => f ? pickInk(f, v) : f)} />
                <span className="ed-hex">{inkSeed}</span>
              </div>
              <div className="ed-row ed-colour-row ed-border-row" role="group" aria-label="Border">
                <Dropdown label="Border" value={form.spineStyle?.border?.width ?? 'none'} options={[{ value: 'none', label: 'None' }, { value: 'thin', label: 'Thin' }, { value: 'medium', label: 'Medium' }, { value: 'thick', label: 'Thick' }]} onChange={(width) => setForm((f) => f ? pickBorderWidth(f, width) : f)} />
                {form.spineStyle?.border && <div className="ed-border-colour">
                  <div className="ed-segments">
                    <button type="button" className="ed-segment" aria-pressed={!form.spineStyle.border.color} onClick={() => setForm((f) => f ? pickBorderColor(f, null) : f)}>Auto</button>
                    <button type="button" className="ed-segment" aria-pressed={!!form.spineStyle.border.color} onClick={() => setForm((f) => f ? pickBorderColor(f, borderSeed) : f)}>Custom</button>
                  </div>
                  <Swatch label="Pick border colour" value={borderSeed} onChange={(v) => setForm((f) => f ? pickBorderColor(f, v) : f)} />
                  <span className="ed-hex">{borderSeed}</span>
                </div>}
              </div>
            </section>
            <section role="tabpanel" id="ed-panel-title" aria-labelledby="ed-tab-title" hidden={section !== 'title'}>
              <h2>{state.kind === 'mixtape' ? 'Name' : 'Title text'}</h2>
              <label className="ed-row">
                <span>{state.kind === 'mixtape' ? 'Name' : 'Title'}</span>
                <input className="ed-text" type="text" maxLength={200} placeholder={state.defaultText} value={form.text} onChange={(e) => set({ text: e.target.value })} />
              </label>
              <div className="ed-hint">Tip: &lt;b&gt;, &lt;i&gt;, &lt;u&gt;, &lt;span style="color:#f00"&gt; work in the title.</div>
              <div className="ed-style-row" aria-label="Spine text formatting">
                <span className="ed-style-label">Style</span>
                <div className="ed-segments">
                  {(['bold', 'italic', 'underline'] as const).map((key) => (
                    <button key={key} type="button" className="ed-segment" aria-label={key} aria-pressed={!!form.spineStyle?.[key]} onClick={() => setStyle((style) => ({ [key]: !style[key] }))}>
                      {key === 'bold' ? <b>B</b> : key === 'italic' ? <i>I</i> : <u>U</u>}
                    </button>
                  ))}
                </div>
              </div>
              <div className="ed-dropdowns">
                <Dropdown label="Align" value={form.spineStyle?.align ?? 'center'} options={[{ value: 'start', label: 'Top' }, { value: 'center', label: 'Middle' }, { value: 'end', label: 'Bottom' }]} onChange={(align) => setStyle({ align })} />
                <Dropdown label="Size" value={form.spineStyle?.size ?? 'medium'} options={[{ value: 'small', label: 'S' }, { value: 'medium', label: 'M' }, { value: 'large', label: 'L' }]} onChange={(size) => setStyle({ size })} />
              </div>
            </section>
            {sections.includes('cassette') && <section role="tabpanel" id="ed-panel-cassette" aria-labelledby="ed-tab-cassette" hidden={section !== 'cassette'}>
              <h2>Cassette design</h2>
              <DesignPager
                designs={[...CASSETTE_DESIGNS]}
                value={form.design}
                onSelect={(design) => set({ design: design as CassetteDesign })}
                renderTile={(design) => {
                  const f = cassetteFiles(design as CassetteDesign)
                  return (
                    <>
                      {[f.base, f.mid, f.reel].map((p) => <img key={p} src={urlFor(p.replace('png/', ''))} alt="" draggable={false} />)}
                    </>
                  )
                }}
              />
            </section>}
          </fieldset>
          {error && <div className="ed-error" role="alert">{error}</div>}
        </div>
        <EditPreview cover={cover} spineOffset={form.spineOffset} spineMode={form.spineMode} spineColor={form.spineColor} ink={form.ink} text={text} spineStyle={form.spineStyle} design={form.design} />
      </div>

      <div className="ed-actions">
        <button type="button" className="ed-btn ed-reset" disabled={busy} onClick={() => { setForm((f) => f ? resetForm(f, state.defaultText) : f); setPicked(null); setError('') }}>Reset</button>
        <button type="button" className="ed-btn" disabled={busy} onClick={() => window.retro.closeAlbumEdit()}>Cancel</button>
        <button type="button" className="ed-btn" disabled={busy} onClick={save}>Save</button>
      </div>
    </div>
  )
}

/** Round swatch over a hidden native colour input. */
function Swatch({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <span className="ed-swatch" style={{ background: value }}>
      <input type="color" aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} />
    </span>
  )
}
