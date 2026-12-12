import { useEffect, useState } from 'react'
import { ABOUT_PARAGRAPHS } from '@shared/about'
import { chromeBarPx } from '@shared/chrome'
import './AboutView.css'

export default function AboutView({ onDonate }: { onDonate: () => void }) {
  const [shaded, setShaded] = useState(false)
  useEffect(() => window.retro.onShaded(setShaded), [])

  return (
    <div className={`info-window${shaded ? ' shaded' : ''}`}>
      <header className="info-bar" style={{ height: Math.round(chromeBarPx(48)) }}>
        <h1>About Cassette Player Retro</h1>
        <div className="about-titlebar" />
        <button type="button" className="info-chrome info-shade" aria-label={shaded ? 'Restore' : 'Roll up'} onClick={() => window.retro.toggleShade()} />
        <button type="button" className="info-chrome info-close" aria-label="Close About" onClick={() => window.retro.closeWindow()} />
      </header>
      {!shaded && (
        <main className="info-body about-body">
          {ABOUT_PARAGRAPHS.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
          <button type="button" className="info-action" onClick={onDonate}>Donate</button>
        </main>
      )}
    </div>
  )
}
