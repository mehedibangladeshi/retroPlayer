import { useEffect, useRef, useState } from 'react'
import { DEFAULT_LYRICS_THEME, activeLyricsDraft, type LyricsDraft, LYRICS_THEME_PRESETS, lyricsReadability, parseLyricsTheme, type LyricsTheme, type LyricsThemeSave } from '@shared/lyricsTheme'
import type { FlapState } from '@shared/jFlap'
import { latestSave } from '../latestSave'

/** The saved theme plus an optimistic draft, so a pick shows at once and a failed save falls back to the stored value. */
export function useLyricsTheme(flap: FlapState | null): { theme: LyricsTheme | undefined; error: string; choose: (theme: LyricsTheme | null) => void } {
  const [stored, setDraft] = useState<LyricsDraft>()
  const draft = activeLyricsDraft(stored, flap?.dir, flap?.revision)
  const [error, setError] = useState('')
  // The target album travels with each value, so a queued save never reads a stale closure.
  const [save] = useState(() => latestSave(async (save: LyricsThemeSave): Promise<void> => {
    try { await window.retro.saveLyricsTheme(save); setError('') }
    catch (err) { setError(String(err)) }
  }))
  const choose = (theme: LyricsTheme | null): void => {
    const pair = theme && parseLyricsTheme(theme)
    if (pair === undefined || !flap?.dir) return
    const choice = { dir: flap.dir, revision: flap.revision, theme: pair }
    setDraft(choice)
    void save({ dir: flap.dir, revision: flap.revision, theme: pair }).then(() => setDraft(current => current === choice ? undefined : current))
  }
  return { theme: draft ? draft.theme ?? undefined : parseLyricsTheme(flap?.lyricsTheme), error, choose }
}

const ROLE_LABEL = { cur: 'Current line', up: 'Upcoming lines', past: 'Past lines (dim by design)' } as const

export default function LyricsThemePanel({ theme, error, onChange, onClose, opener }: { theme?: LyricsTheme; error: string; onChange: (t: LyricsTheme | null) => void; onClose: () => void; opener: React.RefObject<HTMLButtonElement | null> }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const outside = (e: PointerEvent): void => { const t = e.target as Node; if (!box.current?.contains(t) && !opener.current?.contains(t)) onClose() }
    const escape = (e: KeyboardEvent): void => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); opener.current?.focus() } }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape, true)
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape, true) }
  }, [onClose, opener])
  const shown = theme ?? DEFAULT_LYRICS_THEME
  const same = (p: LyricsTheme): boolean => !!theme && (Object.keys(p) as (keyof LyricsTheme)[]).every(k => p[k] === theme[k])
  return <div className="ly-panel" ref={box} role="dialog" aria-label="Lyrics theme">
    <h5>Lyrics theme</h5>
    <div className="ly-themes">{LYRICS_THEME_PRESETS.map(({ name, ...p }) =>
      <button key={name} type="button" className="ly-theme" aria-pressed={same(p)} style={{ background: p.bg, color: p.cur }} onClick={() => onChange(p)}>
        {name}<small style={{ color: p.up }}>Upcoming line</small>
      </button>)}</div>
    <button type="button" className="ly-auto" aria-pressed={!theme} onClick={() => onChange(null)}>Automatic (default colours)</button>
    <h5>Readability</h5>
    {lyricsReadability(shown).map(({ role, ratio, grade }) =>
      <div className="ly-role" key={role}><span>{ROLE_LABEL[role]}</span>
        <span className={`ly-badge ${ratio >= 4.5 ? 'ok' : ratio >= 3 ? 'mid' : 'bad'}`} title={`Contrast ${ratio.toFixed(1)}:1`}>{ratio.toFixed(1)}:1 {grade}</span></div>)}
    <p className="ly-foot">Saved for this album's lyrics page only.</p>
    {error && <p className="ly-error" role="alert">{error}</p>}
  </div>
}
