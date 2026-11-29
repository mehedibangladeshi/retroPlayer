import { useEffect, useState } from 'react'
import type { FlapState } from '@shared/jFlap'

export function useJFlap(): FlapState | null {
  const [state, setState] = useState<FlapState | null>(null)
  useEffect(() => {
    let live = true
    let pushed = false
    const off = window.retro.onJFlap((next) => { pushed = true; setState(next) })
    void window.retro.getJFlap().then((next) => { if (live && !pushed) setState(next) })
    return () => { live = false; off() }
  }, [])
  return state
}
