import { useRef, useState } from 'react'
import { useScene } from '../lib/useScene'
import { createScene, INK, GROUND } from './gravity/scene.js'

/* Farbige Formen und das Wort ZURIO fallen, stapeln sich und lassen sich werfen.
   Eigene Physik (gravity/engine.js), gezeichnet auf eine 2D-Fläche. */
export default function Gravity() {
  const stage = useRef(null)
  const flip = useRef(null)
  const [up, setUp] = useState(false)

  useScene(stage, ({ el, coarse, dpr }) => {
    const canvas = document.createElement('canvas')
    canvas.className = 'cz-gravity-canvas'
    canvas.setAttribute('aria-hidden', 'true')
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Keine 2D-Fläche')
    el.prepend(canvas)
    const still = window.matchMedia('(prefers-reduced-motion: reduce)')
    const paths = new Map()
    const path = (d) => { if (!paths.has(d)) paths.set(d, new Path2D(d)); return paths.get(d) }

    let scene = null
    let running = false
    let touched = false
    let idle = 0
    let hops = 0
    let dirty = true
    let own = 0
    let rim = 6

    const draw = (alpha) => {
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      const place = (b) => {
        const x = b.px + (b.x - b.px) * alpha, y = b.py + (b.y - b.py) * alpha, a = b.pa + (b.angle - b.pa) * alpha
        // ein Hauch kleiner als der Körper: feine Fuge zwischen Nachbarn
        const s = b.scale * (1 - 1.6 / b.radius) * dpr
        const c = Math.cos(a) * s, n = Math.sin(a) * s
        ctx.setTransform(c, n, -n, c, x * dpr, y * dpr)
        ctx.translate(-b.ox, -b.oy)
        return path(b.form.path)
      }
      // Rand in Grundfarbe wie ausgeschnitten: trennt schwarze Formen vom schwarzen Titel
      ctx.strokeStyle = GROUND
      ctx.lineJoin = 'round'
      for (const b of scene.world.bodies) {
        const outline = place(b)
        ctx.lineWidth = (2 * rim) / b.scale
        ctx.stroke(outline)
      }
      for (const b of scene.world.bodies) {
        ctx.fillStyle = b.color
        ctx.fill(place(b))
        if (b.form.lines) {
          ctx.strokeStyle = INK
          ctx.lineWidth = 6.6
          ctx.lineJoin = 'miter'
          for (const d of b.form.lines) ctx.stroke(path(d))
        }
      }
    }

    // Bei «Bewegung reduzieren» läuft nur, was die Hand gerade selbst bewegt
    const ownLoop = (now, last) => {
      own = 0
      if (!still.matches || !scene) return
      if (scene.world.grabs.size) {
        draw(scene.update(Math.min((now - last) / 1000, 0.05)))
        own = requestAnimationFrame((n) => ownLoop(n, now))
      } else { scene.settle(); draw(1) }
    }
    const nudge = () => { if (still.matches && !own) { const t = performance.now(); own = requestAnimationFrame((n) => ownLoop(n, t)) } }

    const local = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] }
    const take = (id, e, margin) => {
      const [x, y] = local(e), body = scene?.world.hit(x, y, margin)
      if (!body) return false
      const { world } = scene
      world.grab(id, body, x, y)
      // Gegriffenes liegt zuoberst
      world.bodies.push(...world.bodies.splice(world.bodies.indexOf(body), 1))
      touched = true
      nudge()
      return true
    }
    const release = (id) => { scene?.world.release(id) }

    // Maus und Stift
    const down = (e) => {
      if (e.pointerType === 'touch' || e.button !== 0) return
      if (take('p', e, 0)) { canvas.setPointerCapture(e.pointerId); el.dataset.cursor = 'grabbing'; e.preventDefault() }
    }
    const move = (e) => {
      if (e.pointerType === 'touch' || !scene) return
      const [x, y] = local(e)
      if (scene.world.grabs.has('p')) scene.world.drag('p', x, y)
      else el.dataset.cursor = scene.world.hit(x, y) ? 'grab' : ''
    }
    const drop = (e) => { if (e.pointerType !== 'touch') { release('p'); el.dataset.cursor = '' } }

    /* Finger: Ein schneller Wisch nach oben oder unten scrollt immer, auch über einer Form.
       Wer kurz hält oder seitlich zieht, hat sie in der Hand. */
    const waiting = new Map()
    const touchDown = (e) => {
      for (const t of e.changedTouches) {
        if (!scene?.world.hit(...local(t), 8)) continue
        const id = t.identifier, at = { clientX: t.clientX, clientY: t.clientY }
        waiting.set(id, { at, timer: setTimeout(() => { waiting.delete(id); take(id, at, 8) }, 110) })
      }
    }
    const touchMove = (e) => {
      if (!scene) return
      let held = false
      for (const t of e.changedTouches) {
        const id = t.identifier, w = waiting.get(id)
        if (w) {
          clearTimeout(w.timer); waiting.delete(id)
          const dx = Math.abs(t.clientX - w.at.clientX), dy = Math.abs(t.clientY - w.at.clientY)
          if (dy > dx * 1.2) continue
          take(id, w.at, 8)
        }
        if (scene.world.grabs.has(id)) { scene.world.drag(id, ...local(t)); held = true }
      }
      if (held && e.cancelable) e.preventDefault()
    }
    const touchUp = (e) => {
      for (const t of e.changedTouches) {
        clearTimeout(waiting.get(t.identifier)?.timer); waiting.delete(t.identifier)
        release(t.identifier)
      }
    }

    const turn = () => {
      if (!scene) return
      touched = true
      scene.flip()
      setUp(scene.world.dir < 0)
      nudge()
    }

    const button = flip.current
    canvas.addEventListener('pointerdown', down)
    canvas.addEventListener('pointermove', move)
    canvas.addEventListener('pointerup', drop)
    canvas.addEventListener('pointercancel', drop)
    canvas.addEventListener('touchstart', touchDown, { passive: true })
    canvas.addEventListener('touchmove', touchMove, { passive: false })
    canvas.addEventListener('touchend', touchUp)
    canvas.addEventListener('touchcancel', touchUp)
    button.addEventListener('click', turn)

    return {
      frame(t, dt) {
        if (!scene) return
        if (still.matches) {
          if (!running) { running = true; scene.settle() }
          if (!own) draw(1)
          return
        }
        if (!running) {
          // erst fallen lassen, wenn die Bühne wirklich im Bild ist
          const r = el.getBoundingClientRect(), vh = window.innerHeight
          if (r.top > vh * 0.45 || r.bottom < vh * 0.55) return
          running = true
        }
        // Bis jemand zugreift, hüpft ab und zu eine Form
        idle = scene.world.asleep && !scene.dropping && !touched ? idle + dt : 0
        if (idle > 2.4) {
          const free = scene.world.bodies.filter((b) => b.name !== 'balken').sort((a, b) => a.minY - b.minY).slice(0, 4)
          const b = free[hops++ % free.length], g = scene.world.gravity
          b.vy = -Math.sqrt(2 * g * scene.world.height * 0.14)
          b.w = hops % 2 ? 2.2 : -2.2
          scene.world.wake()
          idle = 0
        }
        const wasAsleep = scene.world.asleep
        const alpha = scene.update(dt)
        if (!wasAsleep || dirty) { draw(alpha); dirty = false }
      },
      resize(w, h) {
        if (!w || !h) return
        rim = w < 700 ? 5 : 8
        canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr)
        if (scene) scene.resize(w, h)
        else scene = createScene(w, h)
        dirty = true
        if (still.matches && running) { scene.settle(); draw(1) }
        else if (running) draw(1)
      },
      destroy() {
        cancelAnimationFrame(own)
        waiting.forEach((w) => clearTimeout(w.timer))
        button.removeEventListener('click', turn)
        canvas.remove()
        scene = null
        delete el.dataset.cursor
      },
    }
  })

  return (
    <section className="cz-gravity" id="gravity" data-tone="dark">
      <div className="cz-gravity-stage" ref={stage}>
        <div className="cz-gravity-copy cz-pad">
          <h2 className="cz-title cz-gravity-title cz-rise">Bitte <span>werfen</span></h2>
          <div className="cz-gravity-row cz-rise" style={{ '--i': 1 }}>
            <p className="cz-text">Packen Sie eine Form und werfen Sie sie quer durchs Bild.</p>
            <button ref={flip} type="button" className="cz-gravity-flip" aria-pressed={up}>
              <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M8 2v12M3 9l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2" /></svg>
              Schwerkraft umkehren
            </button>
          </div>
        </div>
      </div>
    </section>
  )
}
