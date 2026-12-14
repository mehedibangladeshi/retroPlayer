import { useEffect, useState } from 'react'
import { chromeBarPx } from '@shared/chrome'
import { SHORTCUTS } from '@shared/shortcuts'
import type { SoundSettings } from '@shared/soundSettings'
import { playSound } from '../engine/commands'
import './AboutView.css'
import './SettingsView.css'

export default function SettingsView() {
  const [sound, setSound] = useState<SoundSettings>()
  const [loadFailed, setLoadFailed] = useState(false)

  useEffect(() => {
    let useInitialSettings = true
    const unsubscribe = window.retro.onSoundSettings(settings => {
      useInitialSettings = false
      setSound(settings)
    })
    void window.retro.getSoundSettings().then(settings => {
      if (useInitialSettings) setSound(settings)
    }, () => {
      if (useInitialSettings) setLoadFailed(true)
    })
    return () => {
      useInitialSettings = false
      unsubscribe()
    }
  }, [])

  function updateSound(settings: SoundSettings): void {
    setSound(settings)
    window.retro.setSoundSettings(settings)
  }

  const volumePercent = sound === undefined ? undefined : Math.round(sound.volume * 100)

  return (
    <div className="info-window">
      <header className="info-bar" style={{ height: Math.round(chromeBarPx(48)) }}>
        <h1>Settings</h1>
        <div className="about-titlebar" />
        <button type="button" className="info-chrome info-close" aria-label="Close Settings" onClick={() => window.retro.closeWindow()} />
      </header>
      <main className="info-body settings-body">
        <section className="settings-section" aria-labelledby="settings-sound">
          <h2 id="settings-sound">Sound</h2>
          <div className="settings-row">
            <span id="settings-effects-label">Sound effects</span>
            <button
              type="button"
              className="settings-toggle"
              role="switch"
              aria-labelledby="settings-effects-label"
              aria-checked={sound?.enabled ?? false}
              disabled={!sound}
              onClick={() => sound && updateSound({ ...sound, enabled: !sound.enabled })}
            />
          </div>
          <div className="settings-row settings-volume">
            <label htmlFor="settings-volume">Effects volume</label>
            <input
              id="settings-volume"
              type="range"
              min={0}
              max={100}
              step={1}
              value={volumePercent ?? 0}
              aria-valuetext={volumePercent === undefined ? undefined : `${volumePercent}%`}
              disabled={!sound?.enabled}
              onChange={event => sound && updateSound({ ...sound, volume: event.currentTarget.valueAsNumber / 100 })}
            />
            <span className="settings-percent" aria-hidden="true">
              {volumePercent === undefined ? '—' : `${volumePercent}%`}
            </span>
            <button type="button" className="info-action settings-preview" disabled={!sound?.enabled} onClick={() => playSound('click')}>
              Preview
            </button>
          </div>
          {loadFailed && !sound && <p role="alert">Could not load sound settings.</p>}
        </section>
        <section className="settings-section" aria-labelledby="settings-shortcuts">
          <h2 id="settings-shortcuts">Keyboard shortcuts</h2>
          <dl className="settings-shortcuts">
            {SHORTCUTS.map(({ key, actions }) => (
              <div className="settings-row" key={key}>
                <dt><kbd>{key.replace('CmdOrCtrl', 'Ctrl/Cmd')}</kbd></dt>
                {actions.map(action => <dd key={action}>{action}</dd>)}
              </div>
            ))}
          </dl>
        </section>
      </main>
    </div>
  )
}
