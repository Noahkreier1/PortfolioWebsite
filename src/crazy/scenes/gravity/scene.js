import { World, createBody } from './engine.js'
import { LETTERS, FORMS } from './shapes.js'

export const INK = '#0B0A09', RED = '#DA291C', WHITE = '#FFFFFF', BLUE = '#1D3FD8'
export const GROUND = '#FFB3C7' // wie --cz-gravity-ground

/* Fallplan: zuerst das Wort in Leserichtung, dann die Formen. x als Anteil der Breite, at in Sekunden */
const WIDE = [
  ['Z', INK, null, 0, 0.05], ['R', INK, null, 0.16, -0.06], ['U', INK, null, 0.3, 0.04], ['O', INK, null, 0.44, -0.3], ['I', INK, null, 0.58, 0.03],
  ['balken', RED, 0.36, 0.95, 0.5], ['kreis', RED, 0.72, 1.15, 0], ['viertel', BLUE, 0.13, 1.35, -0.7], ['halb', WHITE, 0.53, 1.6, 2.6],
  ['zeichen', WHITE, 0.86, 1.8, 0.35], ['dreieck', BLUE, 0.3, 2.05, 0.9], ['quadrat', RED, 0.62, 2.25, 0.5],
]
const TALL = [
  ['Z', INK, 0.2, 0, 0.05], ['R', INK, 0.79, 0.16, -0.06], ['U', INK, 0.5, 0.3, 0.04],
  ['O', INK, 0.72, 0.62, -0.3], ['I', INK, 0.4, 0.78, 0.03],
  ['kreis', RED, 0.2, 1.05, 0], ['balken', RED, 0.55, 1.4, 0.25],
  ['halb', WHITE, 0.3, 1.75, 2.8], ['dreieck', BLUE, 0.78, 1.95, 0.6], ['zeichen', WHITE, 0.48, 2.25, 0.3],
]

const CEILING = 72 // Unterkante der Kopfzeile: Logo und Rückweg bleiben immer frei

export const isTall = (w, h) => w / h < 0.95
export const unitFor = (w, h) => (isTall(w, h) ? Math.min(w * 0.4, h * 0.215) : Math.min(w * 0.268, h * 0.42)) / 1000

export function createScene(width, height) {
  const unit = unitFor(width, height), px = unit * 1000
  const world = new World({ width, height, top: CEILING, gravity: 1500 + px * 4.5, maxSpeed: px * 15 })
  const plan = isTall(width, height) ? TALL : WIDE
  const word = 'ZURIO', gap = 30
  const total = [...word].reduce((s, c) => s + LETTERS[c].width + gap, -gap)
  const slot = (c) => {
    let x = -total / 2
    for (const k of word) { if (k === c) break; x += LETTERS[k].width + gap }
    return width / 2 + (x + LETTERS[c].width / 2) * unit
  }
  const queue = plan.map(([name, color, fx, at, angle]) => ({ name, color, at, angle, x: fx === null ? slot(name) : fx * width }))
  let clock = 0
  let shown = unit
  return {
    world,
    get dropping() { return queue.length > 0 },
    update(dt) {
      clock += dt
      while (queue.length && queue[0].at <= clock) {
        const q = queue.shift(), form = LETTERS[q.name] || FORMS[q.name]
        const body = createBody({ parts: form.parts, scale: shown * (form.unit || 1), angle: q.angle, form, color: q.color, name: q.name, plan: q })
        body.x = Math.min(world.width - body.radius, Math.max(body.radius, q.x))
        body.from = world.dir
        body.y = world.dir > 0 ? -body.radius - 8 : world.height + body.radius + 8
        body.px = body.x; body.py = body.y
        body.vy = px * 1.6 * world.dir
        if (q.name === 'kreis') { body.restitution = 0.55; body.friction = 0.35 }
        world.add(body)
      }
      return world.advance(dt)
    },
    flip() {
      // Was noch draussen wartet, kommt danach von der anderen Seite
      const late = world.bodies.filter((b) => !b.entered && (b.y < world.top || b.y > world.height))
      world.bodies = world.bodies.filter((b) => !late.includes(b))
      for (const b of world.bodies) b.entered = true
      world.flip()
      queue.unshift(...late.map((b) => ({ ...b.plan, x: b.x })))
      queue.forEach((q, i) => { q.at = clock + 0.25 + i * 0.2 })
    },
    resize(w, h) {
      if (w === world.width && h === world.height) return
      const next = unitFor(w, h), k = next / shown
      for (const q of queue) q.x *= w / world.width
      world.resize(w, h, k)
      shown = next
    },
    /* Bis zur Ruhe vorausrechnen (für «Bewegung reduzieren») */
    settle(seconds = 12) {
      for (let t = 0; t < seconds && (this.dropping || !world.asleep); t += 1 / 60) this.update(1 / 60)
    },
  }
}
