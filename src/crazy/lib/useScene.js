import { useEffect } from 'react'

/* Gemeinsamer Takt für alle Szenen im Crazy Mode.
   setup({ el, reduced, coarse, dpr }) läuft nur im Browser und darf async sein (z. B. für import('three')).
   Es gibt { frame(t, dt), resize(w, h), enter(), destroy() } zurück, alles optional.
   - enter läuft, wenn die Szene wieder ins Bild kommt: dort den Stand ohne Nachziehen übernehmen
   - frame läuft nur, solange die Szene sichtbar und der Tab aktiv ist (t, dt in Sekunden, dt höchstens 1/20)
   - bei «Bewegung reduzieren» wird frame nur beim Scrollen und bei Grössenänderung einmal aufgerufen
   - Fehler (z. B. kein WebGL) setzen data-failed="true" auf el: dafür per CSS einen Ersatz zeigen
   - ahead: wie weit voraus aufgebaut wird, in Bildschirmhöhen (Prozent)
   - data-ready="true" auf el, sobald das erste Bild steht */
/* Aufgebaut wird der Reihe nach, mit einer Atempause dazwischen: Die nächste Welt stört die laufende nicht */
let line = Promise.resolve()
const GAP = 900

export function useScene(ref, setup, ahead = '60%') {
  useEffect(() => {
    const el = ref.current
    if (!el) return
    let scene = null
    let dead = false
    let raf = 0
    let last = 0
    let time = 0
    let visible = false
    let started = false
    let hurry = null
    let build = 0 // zählt Aufbauten: Ein überholter Aufbau räumt sich selbst weg
    let rescues = 0
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const coarse = window.matchMedia('(pointer: coarse)').matches
    const dpr = Math.min(window.devicePixelRatio || 1, coarse ? 1.75 : 2)

    const draw = (now) => {
      const dt = Math.min((now - last) / 1000 || 0, 0.05)
      last = now
      time += dt
      try {
        scene?.frame?.(time, dt)
        el.dataset.ready = 'true'
      } catch (err) { fail(err) }
    }
    const loop = (now) => { raf = 0; draw(now); schedule() }
    const schedule = () => {
      if (!raf && scene && visible && !document.hidden && !motion.matches) raf = requestAnimationFrame(loop)
    }
    const stop = () => { cancelAnimationFrame(raf); raf = 0 }
    const wake = () => { last = performance.now(); schedule() }
    const once = () => { if (motion.matches && visible && scene) requestAnimationFrame((n) => !dead && draw(n)) }
    const fail = (err) => { console.warn('Crazy Mode: Szene nicht verfügbar', err); stop(); scene = null; el.dataset.failed = 'true' }

    const start = async () => {
      started = true
      const mine = ++build
      const before = line
      let free
      line = new Promise((r) => { free = r })
      // Wer schon im Bild ist, wartet nicht
      await Promise.race([before, new Promise((r) => { hurry = r; if (visible) r() })])
      if (dead || mine !== build) { free(); return }
      try {
        const made = await setup({ el, reduced: motion.matches, coarse, dpr })
        if (dead || mine !== build) { made?.destroy?.(); free(); return }
        scene = made
        scene?.resize?.(el.clientWidth, el.clientHeight)
        wake(); once()
      } catch (err) { if (!dead && mine === build) fail(err) }
      setTimeout(free, GAP)
    }
    /* Handys nehmen Seiten den Grafikspeicher weg (App-Wechsel, viele Tabs). Dann die Szene frisch aufbauen,
       aber erst, wenn der Tab wieder vorne ist, und höchstens ein paar Mal. */
    const revive = () => {
      if (dead || document.hidden || !lost) return
      lost = false
      delete el.dataset.failed
      start()
    }
    let lost = false
    const onLost = (e) => {
      if (dead || lost || !el.contains(e.target)) return
      e.stopPropagation() // Die Szene selbst soll nicht noch auf Ersatzbild schalten
      build++; stop()
      const old = scene
      scene = null
      try { old?.destroy?.() } catch { /* Der Kontext ist ohnehin weg */ }
      el.querySelectorAll('canvas').forEach((c) => c === e.target && c.remove())
      delete el.dataset.ready
      if (++rescues > 4) { el.dataset.failed = 'true'; return }
      lost = true
      setTimeout(revive, 250)
    }
    el.addEventListener('webglcontextlost', onLost, true)
    // Erst kurz vor dem Sichtbarwerden aufbauen
    const near = new IntersectionObserver(([e]) => { if (e.isIntersecting && !started) start() }, { rootMargin: `${ahead} 0px` })
    const view = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) { hurry?.(); scene?.enter?.(); wake(); once() } else stop() }, { rootMargin: '-1px 0px' }) // bloss angrenzend zählt nicht als sichtbar
    const ro = new ResizeObserver(() => { 
      if (!scene) return
      scene.resize?.(el.clientWidth, el.clientHeight)
      // Eine neue Grösse leert die Leinwand: noch im selben Bild neu zeichnen, sonst blitzt es
      if (visible && !motion.matches) draw(performance.now()); else once()
    })
    near.observe(el); view.observe(el); ro.observe(el)
    const onVis = () => { if (document.hidden) stop(); else { revive(); wake() } }
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('scroll', once, { passive: true })
    motion.addEventListener('change', wake)
    return () => {
      dead = true
      el.removeEventListener('webglcontextlost', onLost, true)
      stop(); near.disconnect(); view.disconnect(); ro.disconnect()
      document.removeEventListener('visibilitychange', onVis)
      window.removeEventListener('scroll', once)
      motion.removeEventListener('change', wake)
      scene?.destroy?.()
      delete el.dataset.ready
    }
    // setup wird bewusst nur einmal pro Einbau gelesen
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
}

/* Fortschritt 0–1 durch einen hohen Abschnitt mit klebendem Inhalt.
   Gemessen an der Bühne statt am Fenster: Sonst springt der Wert, wenn das Handy die Adressleiste ein- oder ausblendet. */
export function trackProgress(track, stage) {
  const r = track.getBoundingClientRect()
  const span = r.height - (stage?.offsetHeight || window.innerHeight)
  return span <= 0 ? 0 : Math.min(1, Math.max(0, -r.top / span))
}
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))
export const smooth = (a, b, v) => { const x = clamp((v - a) / (b - a)); return x * x * (3 - 2 * x) }
export const mix = (a, b, t) => a + (b - a) * t
/* Bildratenunabhängiges Nachziehen */
export const damp = (a, b, speed, dt) => mix(a, b, 1 - Math.exp(-speed * dt))

/* Senkt die Auflösung schrittweise, wenn das Gerät nicht nachkommt (apply bekommt 1 bis 0.5).
   Hilft es nicht, ist die Bildrate von aussen begrenzt (Stromsparmodus): dann zurück zur vollen Schärfe. */
export function pacer(apply) {
  let n = 0, sum = 0, before = 0, view = 1, done = false, best = 1
  return (dt) => {
    if (done || !dt) return
    sum += dt
    best = Math.min(best, Math.max(dt, 0.006))
    if (++n < 40) return
    const mean = sum / n
    n = 0; sum = 0
    if (before && mean > before * 0.9) { view = Math.min(1, view / 0.8); done = true; apply(view); return }
    // Schnelle Bildschirme (120 Hz) sollen auch schnell bleiben
    if (mean < (best < 0.0098 ? 0.0112 : 0.021) || view < 0.55) { before = 0; return }
    before = mean; view *= 0.8; apply(view)
  }
}

/* Wartet, bis die Grafikkarte die Programme nebenher übersetzt hat. Zu früh nachgefragt, steht sonst die ganze Seite */
export async function compiled(gl, programs) {
  const ext = gl.getExtension('KHR_parallel_shader_compile')
  const until = performance.now() + 4000
  while (ext && performance.now() < until && !programs.every((p) => gl.getProgramParameter(p, ext.COMPLETION_STATUS_KHR))) await new Promise((r) => setTimeout(r, 16))
}
