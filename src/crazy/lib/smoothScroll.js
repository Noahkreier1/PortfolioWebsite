/* Ruhiges Scrollen mit Maus und Trackpad: Die Seite folgt dem Rad wie an einer gedämpften Feder und hat ein
   Höchsttempo. In ruhigen Strecken (Haltepunkte mit data-calm) führt jede Scrollbewegung genau zum nächsten Bild.
   Finger (siehe crazy.css), Tastatur, Bildlaufleiste und «Bewegung reduzieren» bleiben beim Browser. */
const SPEED = 1.9 // Bildschirmhöhen pro Sekunde
const CALM = 0.85 // dasselbe in ruhigen Strecken
const LEAD = 0.7 // so weit darf das Ziel vorauslaufen, in Bildschirmhöhen
const HOLD = 900 // so lange bleibt ein Bild stehen, wenn das Rad ohne Pause weiterdreht (ms)
const K = 17

export function smoothScroll() {
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)')
  let raf = 0, last = 0, pos = 0, target = 0, vel = 0, cap = SPEED
  let gates = [], parked = 0, lastWheel = 0, lastSize = 0, dir = 1, timer = 0

  const measure = () => { gates = [...document.querySelectorAll('.cz-stop[data-calm]')].map((n) => Math.round(n.getBoundingClientRect().top + window.scrollY)) }
  const inside = (y) => gates.length > 1 && y > gates[0] - 1 && y < gates[gates.length - 1] + 1
  const gateAt = (y) => gates.find((g) => Math.abs(g - y) < 2)
  const run = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(step) } }

  function step(now) {
    raf = 0
    const vh = window.innerHeight
    // Hat jemand anderes gescrollt (Leiste, Taste, Sprung), sofort loslassen
    if (Math.abs(window.scrollY - pos) > 3) { vel = 0; return }
    const dt = Math.min((now - last) / 1000, 0.05)
    last = now
    cap += ((inside(pos) ? CALM : SPEED) - cap) * (1 - Math.exp(-9 * dt))
    const n = Math.max(1, Math.ceil(dt / 0.006))
    for (let i = 0; i < n; i++) {
      const h = dt / n
      vel += ((target - pos) * K * K - 2 * K * vel) * h
      vel = Math.min(cap * vh, Math.max(-cap * vh, vel))
      pos += vel * h
    }
    if (!parked && gateAt(target) !== undefined && Math.abs(target - pos) < vh * 0.02) parked = now
    if (Math.abs(target - pos) < 0.3 && Math.abs(vel) < 6) { pos = target; vel = 0 } else raf = requestAnimationFrame(step)
    window.scrollTo({ top: pos, behavior: 'instant' })
  }
  // Zwischen zwei Bildern bleibt niemand stehen: nach der Bewegung sanft zum nächsten in Laufrichtung
  const settle = () => {
    if (!inside(target) || gateAt(target) !== undefined || Math.abs(window.scrollY - pos) > 3) return
    const i = gates.findIndex((g) => g > target), a = gates[i - 1], b = gates[i]
    const done = dir > 0 ? (target - a) / (b - a) : (b - target) / (b - a)
    target = (dir > 0) === (done > 0.05) ? b : a
    parked = 0
    run()
  }
  const onWheel = (e) => {
    if (e.ctrlKey || e.metaKey || calm.matches || e.defaultPrevented || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return
    e.preventDefault()
    const now = performance.now(), vh = window.innerHeight
    if (!raf) { if (Math.abs(window.scrollY - pos) > 1) pos = target = window.scrollY; vel = 0; measure() }
    const d = e.deltaY * (e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? vh : 1)
    if (!d) return
    // Neue Handbewegung: nach einer Pause, in Gegenrichtung oder wenn der Schwung wieder deutlich zunimmt
    const fresh = now - lastWheel > 140 || d * dir < 0 || Math.abs(d) > lastSize * 1.7 + 14
    lastWheel = now; lastSize = Math.abs(d)
    if (d * dir < 0) { dir = Math.sign(d); if (gateAt(target) === undefined || Math.abs(target - pos) > vh * 0.02) { target = pos; parked = 0 } }
    clearTimeout(timer)
    timer = setTimeout(settle, 130)

    const here = gateAt(target)
    if (here !== undefined) {
      // Am Bild angekommen: Auslaufender Schwung zählt nicht mehr
      if (!parked) return run()
      if (now - parked < (fresh ? 160 : HOLD)) return
      parked = 0
    }
    const end = document.documentElement.scrollHeight - vh
    let next = Math.min(end, Math.max(0, Math.min(pos + LEAD * vh, Math.max(pos - LEAD * vh, target + d))))
    // Nie über das nächste Bild hinaus
    for (const g of gates) if (g !== here && (dir > 0 ? g > target && g < next : g < target && g > next)) next = dir > 0 ? Math.min(next, g) : Math.max(next, g)
    target = next
    run()
  }
  window.addEventListener('wheel', onWheel, { passive: false })
  window.addEventListener('resize', measure)
  measure()
  return () => {
    cancelAnimationFrame(raf); clearTimeout(timer)
    window.removeEventListener('wheel', onWheel); window.removeEventListener('resize', measure)
  }
}
