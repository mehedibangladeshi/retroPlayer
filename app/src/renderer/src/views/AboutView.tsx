import { ABOUT_PARAGRAPHS } from '@shared/about'
import { chromeBarPx } from '@shared/chrome'
import './AboutView.css'

export default function AboutView({ onDonate }: { onDonate: () => void }) {
  return (
    <div className="info-window">
      <header className="info-bar" style={{ height: Math.round(chromeBarPx(48)) }}>
        <h1>About Cassette Player Retro</h1>
        <div className="about-titlebar" />
        <button type="button" className="info-chrome info-close" aria-label="Close About" onClick={() => window.retro.closeWindow()} />
      </header>
      <main className="info-body about-body">
        {ABOUT_PARAGRAPHS.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
        <button type="button" className="info-action" onClick={onDonate}>Donate</button>
      </main>
    </div>
  )
}
