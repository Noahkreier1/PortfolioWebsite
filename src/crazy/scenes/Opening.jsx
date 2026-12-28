import { useRef } from 'react'
import Stops from '../lib/Stops'
import { useScene } from '../lib/useScene'
import { createWorld } from './opening/world'

export default function Opening() {
  const stage = useRef(null)
  useScene(stage, createWorld)
  // Eigene Kamerafahrt statt des schnellen Browser-Scrollens; jede Eingabe übernimmt sofort wieder
  const dive = () => {
    const from = window.scrollY
    const to = stage.current.parentElement.offsetHeight - stage.current.offsetHeight
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { window.scrollTo({ top: to, behavior: 'instant' }); return }
    const begin = performance.now()
    let stopped = false
    // Haltepunkte würden jeden kleinen Schritt der Fahrt zurückziehen
    const root = document.documentElement
    root.style.scrollSnapType = 'none'
    const stop = () => { stopped = true; root.style.scrollSnapType = ''; ['wheel', 'touchstart', 'keydown'].forEach((n) => window.removeEventListener(n, stop)) }
    ;['wheel', 'touchstart', 'keydown'].forEach((n) => window.addEventListener(n, stop, { passive: true }))
    const step = (now) => {
      if (stopped || !stage.current) return stop()
      const x = Math.min(1, (now - begin) / 3400)
      const e = x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2
      window.scrollTo({ top: from + (to - from) * e, behavior: 'instant' })
      if (x < 1) requestAnimationFrame(step)
      else stop()
    }
    requestAnimationFrame(step)
  }

  return (
    <section className="cz-opening" id="opening" data-tone="light">
      <div ref={stage} className="cz-opening-stage">
        <h1 className="cz-opening-word">Zurio <span>Crazy Mode</span></h1>
        <div className="cz-opening-enter">
          <p>Alles hier entsteht live im Browser.</p>
          <button type="button" onClick={dive}>
            Eintauchen
            <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 3v12M4 10l5 5 5-5" /></svg>
          </button>
        </div>
      </div>
      <Stops at={[220]} />
    </section>
  )
}
