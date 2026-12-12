import { useEffect, useState } from 'react'
import { BKASH_NUMBER } from '@shared/about'
import { chromeBarPx } from '@shared/chrome'
import qrCard from '@assets/donate/bkash-qr.jpg?url'
import './AboutView.css'
import './DonateView.css'

export default function DonateView() {
  const [shaded, setShaded] = useState(false)
  const [copyStatus, setCopyStatus] = useState('')
  useEffect(() => window.retro.onShaded(setShaded), [])

  async function copyNumber(): Promise<void> {
    try {
      await navigator.clipboard.writeText(BKASH_NUMBER)
      setCopyStatus('Number copied')
    } catch {
      setCopyStatus('Could not copy the number')
    }
  }

  return (
    <div className={`info-window${shaded ? ' shaded' : ''}`}>
      <header className="info-bar" style={{ height: Math.round(chromeBarPx(48)) }}>
        <h1>Donate</h1>
        <div className="donate-titlebar" />
        <button type="button" className="info-chrome info-shade" aria-label={shaded ? 'Restore' : 'Roll up'} onClick={() => window.retro.toggleShade()} />
        <button type="button" className="info-chrome info-close" aria-label="Close Donate" onClick={() => window.retro.closeWindow()} />
      </header>
      {!shaded && (
        <main className="info-body donate-body">
          <p>Support Cassette Player Retro via bKash</p>
          <img className="donate-card" src={qrCard} alt="bKash donation QR card" width={1009} height={1599} draggable={false} />
          <div className="donate-number">
            <span>{BKASH_NUMBER}</span>
            <button type="button" className="info-action" onClick={() => void copyNumber()}>Copy</button>
          </div>
          <p role="status">{copyStatus}</p>
        </main>
      )}
    </div>
  )
}
