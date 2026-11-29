import { useEffect, useRef, useState, type ReactNode } from 'react'
import { editableLyrics, LYRICS_MAX_BYTES } from '@shared/lyricsFile'
import type { Lyrics } from '@shared/protocol'

export default function LyricsEditor({ lyrics, loaded, children }: { lyrics: Lyrics | null; loaded: boolean; children: ReactNode }) {
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const textarea = useRef<HTMLTextAreaElement>(null)
  useEffect(() => { if (editing) textarea.current?.focus() }, [editing])
  const bytes = new TextEncoder().encode(text).length
  const begin = (): void => { setText(editableLyrics(lyrics)); setError(''); setEditing(true) }
  const pick = async (): Promise<void> => {
    setBusy(true); setError('')
    try {
      const picked = await window.retro.pickLyricsFile()
      if (picked !== null) { setText(picked); setEditing(true) }
    } catch (e) { setError((e as Error).message) }
    finally { setBusy(false) }
  }
  const save = async (): Promise<void> => {
    setBusy(true); setError('')
    try { await window.retro.saveLyrics(text); setEditing(false) }
    catch (e) { setError((e as Error).message) }
    finally { setBusy(false) }
  }

  if (editing) return <form className="al-lyrics-editor" aria-label="Edit lyrics" onSubmit={e => { e.preventDefault(); void save() }} onKeyDown={e => {
    e.stopPropagation()
    if (e.key === 'Escape' && !busy) { e.preventDefault(); setEditing(false) }
  }}>
    <label htmlFor="lyrics-text">Lyrics text</label>
    <textarea ref={textarea} id="lyrics-text" value={text} onChange={e => setText(e.target.value)} spellCheck={false} disabled={busy} aria-describedby="lyrics-counter lyrics-error" placeholder="Paste lyrics or load a .lrc / .txt file" />
    <p id="lyrics-counter" className={bytes > LYRICS_MAX_BYTES ? 'al-lyrics-error' : 'al-lyrics-counter'} aria-live="polite">{text.length.toLocaleString()} characters · {Math.ceil(bytes / 1024)} / 256 KB</p>
    <p id="lyrics-error" className="al-lyrics-error" role="alert">{error}</p>
    <div className="al-lyrics-actions">
      <button type="button" disabled={busy} onClick={() => void pick()}>Load file</button>
      <span />
      <button type="button" disabled={busy} onClick={() => setEditing(false)}>Cancel</button>
      <button type="submit" className="al-lyrics-save" disabled={busy || !text.trim() || bytes > LYRICS_MAX_BYTES}>{busy ? 'Working…' : 'Save'}</button>
    </div>
    <p className="al-lyrics-hint">Saved beside the song as a .lrc or .txt file.</p>
  </form>

  return <>{lyrics && lyrics.kind !== 'none'
    ? <>{children}<button type="button" className="al-lyrics-edit" aria-label="Edit lyrics" onClick={begin} disabled={!loaded}>Edit</button></>
    : <div className="al-lyrics-empty"><b>{loaded ? 'No lyrics for this track' : 'No track loaded'}</b><span>Paste lyrics or import a .lrc / .txt file</span>
      <div className="al-lyrics-actions"><button type="button" disabled={!loaded || busy} onClick={begin}>Paste lyrics</button><button type="button" disabled={!loaded || busy} onClick={() => { begin(); void pick() }}>Load file</button></div>
    </div>}
    {!editing && error && <p className="al-lyrics-error" role="alert">{error}</p>}
  </>
}
