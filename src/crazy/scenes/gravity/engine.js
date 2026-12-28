/* Kleine 2D-Starrkörper-Engine: konvexe Vielecke und Kreise, auch zusammengesetzt.
   Trennachsen + Kantenclipping, sequentielle Impulse mit Warmstart, Lagekorrektur über
   getrennte Pseudo-Geschwindigkeiten (fügt nie Energie hinzu), Wände als Halbebenen
   (nicht durchtunnelbar). Reines Rechnen ohne DOM, y zeigt nach unten. */

const STEP = 1 / 240 // 1/120 in zwei Teilschritten
const ITERATIONS = 10
const PUSH_ITERATIONS = 6
const SLOP = 0.4
const JAM_STEPS = 60

const cross = (ax, ay, bx, by) => ax * by - ay * bx

/* Konvexe Hülle, im Umlaufsinn mit nach aussen zeigenden Normalen (ny, -nx) */
export function hull(points) {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const half = (list) => {
    const out = []
    for (const q of list) {
      while (out.length > 1) {
        const a = out[out.length - 2], b = out[out.length - 1]
        if (cross(b[0] - a[0], b[1] - a[1], q[0] - a[0], q[1] - a[1]) > 1e-9) break
        out.pop()
      }
      out.push(q)
    }
    out.pop()
    return out
  }
  return [...half(p), ...half(p.reverse())]
}

function polyMass(v) {
  let area = 0, cx = 0, cy = 0, inertia = 0
  const [ox, oy] = v[0]
  for (let i = 1; i < v.length - 1; i++) {
    const ax = v[i][0] - ox, ay = v[i][1] - oy, bx = v[i + 1][0] - ox, by = v[i + 1][1] - oy
    const d = cross(ax, ay, bx, by)
    area += d / 2
    cx += (d / 6) * (ax + bx)
    cy += (d / 6) * (ay + by)
    inertia += (d / 12) * (ax * ax + ax * bx + bx * bx + ay * ay + ay * by + by * by)
  }
  cx /= area; cy /= area
  return { area, cx: cx + ox, cy: cy + oy, inertia: inertia - area * (cx * cx + cy * cy) }
}

let nextId = 1

/* from: Seite, von der ein Körper hereinkommt (1 oben, -1 unten). Bis er ganz drin ist (entered),
   gilt dort keine Wand. */
/* parts: { points: [[x, y], …] } oder { r, x, y } in beliebigen Einheiten, scale macht daraus Pixel.
   body.ox/oy ist der Schwerpunkt in diesen Einheiten: zum Zeichnen um -ox/-oy verschieben. */
export function createBody({ parts, scale = 1, x = 0, y = 0, angle = 0, friction = 0.45, restitution = 0.22, ...rest }) {
  let area = 0, cx = 0, cy = 0
  const raw = parts.map((p) => {
    if (p.r) return { r: p.r * scale, m: { area: Math.PI * (p.r * scale) ** 2, cx: p.x * scale, cy: p.y * scale, inertia: (Math.PI * (p.r * scale) ** 4) / 2 } }
    const v = hull(p.points.map(([a, b]) => [a * scale, b * scale]))
    return { v, m: polyMass(v) }
  })
  for (const { m } of raw) { area += m.area; cx += m.cx * m.area; cy += m.cy * m.area }
  cx /= area; cy /= area
  let inertia = 0, radius = 0
  const shapes = raw.map(({ r, v, m }) => {
    const lx = m.cx - cx, ly = m.cy - cy
    inertia += m.inertia + m.area * (lx * lx + ly * ly)
    if (r) {
      radius = Math.max(radius, Math.hypot(lx, ly) + r)
      return { r, lx, ly, x: 0, y: 0, bound: r }
    }
    const n = v.length
    const s = { r: 0, n, lx, ly, x: 0, y: 0, bound: 0, lvx: new Float64Array(n), lvy: new Float64Array(n), lnx: new Float64Array(n), lny: new Float64Array(n), vx: new Float64Array(n), vy: new Float64Array(n), nx: new Float64Array(n), ny: new Float64Array(n) }
    v.forEach(([a, b], i) => {
      const [c, d] = v[(i + 1) % n], len = Math.hypot(c - a, d - b) || 1
      s.lvx[i] = a - cx; s.lvy[i] = b - cy
      s.lnx[i] = (d - b) / len; s.lny[i] = -(c - a) / len
      s.bound = Math.max(s.bound, Math.hypot(a - m.cx, b - m.cy))
      radius = Math.max(radius, Math.hypot(a - cx, b - cy))
    })
    return s
  })
  const mass = area / 1e4
  const body = {
    id: nextId++, shapes, scale, ox: cx / scale, oy: cy / scale, radius,
    x, y, angle, px: x, py: y, pa: angle, vx: 0, vy: 0, w: 0, bx: 0, by: 0, bw: 0,
    mass, inertia: inertia / 1e4, im: 1 / mass, ii: 1e4 / inertia, friction, restitution,
    entered: false, from: 1, minX: 0, maxX: 0, minY: 0, maxY: 0, ...rest,
  }
  sync(body)
  return body
}

export function sync(b) {
  const c = Math.cos(b.angle), s = Math.sin(b.angle)
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
  for (const p of b.shapes) {
    p.x = b.x + c * p.lx - s * p.ly
    p.y = b.y + s * p.lx + c * p.ly
    if (p.r) {
      x0 = Math.min(x0, p.x - p.r); x1 = Math.max(x1, p.x + p.r); y0 = Math.min(y0, p.y - p.r); y1 = Math.max(y1, p.y + p.r)
      continue
    }
    for (let i = 0; i < p.n; i++) {
      const vx = (p.vx[i] = b.x + c * p.lvx[i] - s * p.lvy[i])
      const vy = (p.vy[i] = b.y + s * p.lvx[i] + c * p.lvy[i])
      p.nx[i] = c * p.lnx[i] - s * p.lny[i]
      p.ny[i] = s * p.lnx[i] + c * p.lny[i]
      if (vx < x0) x0 = vx
      if (vx > x1) x1 = vx
      if (vy < y0) y0 = vy
      if (vy > y1) y1 = vy
    }
  }
  b.minX = x0; b.maxX = x1; b.minY = y0; b.maxY = y1
}

/* Abstand eines Punkts zum Teil: negativ = innen */
function partDistance(p, x, y) {
  if (p.r) return Math.hypot(x - p.x, y - p.y) - p.r
  let inside = -Infinity, outside = Infinity
  for (let i = 0; i < p.n; i++) {
    const j = (i + 1) % p.n
    inside = Math.max(inside, (x - p.vx[i]) * p.nx[i] + (y - p.vy[i]) * p.ny[i])
    const ex = p.vx[j] - p.vx[i], ey = p.vy[j] - p.vy[i]
    const t = Math.min(1, Math.max(0, ((x - p.vx[i]) * ex + (y - p.vy[i]) * ey) / (ex * ex + ey * ey)))
    outside = Math.min(outside, Math.hypot(x - p.vx[i] - t * ex, y - p.vy[i] - t * ey))
  }
  return inside <= 0 ? inside : outside
}

/* Kontaktsuche: emit(nx, ny, x, y, tiefe, merkmal), Normale zeigt von A nach B */
function circleCircle(a, b, emit) {
  const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), depth = a.r + b.r - d
  if (depth <= 0) return
  const nx = d ? dx / d : 0, ny = d ? dy / d : 1
  emit(nx, ny, a.x + nx * (a.r - depth / 2), a.y + ny * (a.r - depth / 2), depth, 0)
}

function polyCircle(p, c, flip, emit) {
  let best = -Infinity, k = 0
  for (let i = 0; i < p.n; i++) {
    const d = (c.x - p.vx[i]) * p.nx[i] + (c.y - p.vy[i]) * p.ny[i]
    if (d > c.r) return
    if (d > best) { best = d; k = i }
  }
  let nx = p.nx[k], ny = p.ny[k], dist = best
  const j = (k + 1) % p.n
  if (best > 1e-6) {
    const ex = p.vx[j] - p.vx[k], ey = p.vy[j] - p.vy[k]
    const t = ((c.x - p.vx[k]) * ex + (c.y - p.vy[k]) * ey) / (ex * ex + ey * ey)
    if (t < 0 || t > 1) {
      const i = t < 0 ? k : j
      nx = c.x - p.vx[i]; ny = c.y - p.vy[i]
      dist = Math.hypot(nx, ny)
      if (dist > c.r) return
      nx /= dist; ny /= dist
    }
  }
  const depth = c.r - dist, x = c.x - nx * (c.r - depth / 2), y = c.y - ny * (c.r - depth / 2)
  if (flip) emit(-nx, -ny, x, y, depth, 0)
  else emit(nx, ny, x, y, depth, 0)
}

const axis = { d: 0, k: 0 }
function separation(a, b) {
  axis.d = -Infinity
  for (let i = 0; i < a.n; i++) {
    const nx = a.nx[i], ny = a.ny[i], off = a.vx[i] * nx + a.vy[i] * ny
    let low = Infinity
    for (let j = 0; j < b.n; j++) low = Math.min(low, b.vx[j] * nx + b.vy[j] * ny)
    if (low - off > axis.d) { axis.d = low - off; axis.k = i }
    if (axis.d > 0) return false
  }
  return true
}

function polyPoly(a, b, emit) {
  if (!separation(a, b)) return
  const da = axis.d, ka = axis.k
  if (!separation(b, a)) return
  const db = axis.d, kb = axis.k
  // leichte Bevorzugung von A, damit die Bezugskante nicht flackert
  const flip = db > da * 0.95 + 0.1
  const ref = flip ? b : a, inc = flip ? a : b, k = flip ? kb : ka
  const nx = ref.nx[k], ny = ref.ny[k]
  let e = 0, low = Infinity
  for (let i = 0; i < inc.n; i++) {
    const d = inc.nx[i] * nx + inc.ny[i] * ny
    if (d < low) { low = d; e = i }
  }
  const k2 = (k + 1) % ref.n, e2 = (e + 1) % inc.n
  const tx = -ny, ty = nx
  const lo = ref.vx[k] * tx + ref.vy[k] * ty, hi = ref.vx[k2] * tx + ref.vy[k2] * ty
  let x1 = inc.vx[e], y1 = inc.vy[e], x2 = inc.vx[e2], y2 = inc.vy[e2]
  const t1 = x1 * tx + y1 * ty, t2 = x2 * tx + y2 * ty, span = t2 - t1
  const min = Math.min(lo, hi), max = Math.max(lo, hi)
  if (Math.abs(span) > 1e-9) {
    const ex = x2 - x1, ey = y2 - y1, sx = x1, sy = y1
    const at = (t) => Math.min(1, Math.max(0, (t - t1) / span))
    const s1 = at(span > 0 ? min : max), s2 = at(span > 0 ? max : min)
    x1 = sx + ex * s1; y1 = sy + ey * s1; x2 = sx + ex * s2; y2 = sy + ey * s2
  }
  const off = ref.vx[k] * nx + ref.vy[k] * ny
  const s = flip ? -1 : 1, base = ((flip ? 1 : 0) * 64 + k) * 64 + e
  const d1 = off - (x1 * nx + y1 * ny), d2 = off - (x2 * nx + y2 * ny)
  if (d1 > 0) emit(nx * s, ny * s, x1 + (nx * d1) / 2, y1 + (ny * d1) / 2, d1, base * 2)
  if (d2 > 0) emit(nx * s, ny * s, x2 + (nx * d2) / 2, y2 + (ny * d2) / 2, d2, base * 2 + 1)
}

export class World {
  constructor({ width, height, top = 0, gravity = 3000, maxSpeed = 5000 }) {
    this.width = width; this.height = height
    this.top = top // Decke
    this.gravity = gravity; this.maxSpeed = maxSpeed
    this.dir = 1
    this.bodies = []
    this.grabs = new Map()
    this.contacts = new Map()
    this.list = []
    this.found = []
    this.jams = new Map()
    this.rest = 0
    this.acc = 0
    this.tick = 0
  }

  get asleep() { return this.rest > 0.7 }
  wake() { this.rest = 0 }
  add(body) { this.bodies.push(body); this.wake(); return body }

  flip() {
    this.dir *= -1
    // ein Hauch Drall, damit sich der Stapel sichtbar auflöst
    this.bodies.forEach((b, i) => { b.w += (i % 2 ? 1 : -1) * (0.5 + (i % 3) * 0.35) })
    this.wake()
  }

  /* Neue Bühne: k skaliert alle Körper, Lage bleibt relativ zu Boden (bzw. Decke) und Breite */
  resize(width, height, k = 1) {
    const kx = width / this.width
    for (const b of this.bodies) {
      b.x *= kx
      b.y = this.dir > 0 ? height - (this.height - b.y) * k : this.top + (b.y - this.top) * k
      if (k !== 1) {
        b.radius *= k; b.scale *= k; b.mass *= k * k; b.im /= k * k; b.inertia *= k ** 4; b.ii /= k ** 4
        for (const p of b.shapes) {
          p.r *= k; p.lx *= k; p.ly *= k; p.bound *= k
          for (let i = 0; i < (p.n || 0); i++) { p.lvx[i] *= k; p.lvy[i] *= k }
        }
      }
      b.px = b.x; b.py = b.y
      sync(b)
    }
    this.gravity *= k; this.maxSpeed *= k
    this.contacts.clear(); this.jams.clear()
    this.width = width; this.height = height
    this.wake()
  }

  hit(x, y, margin = 0) {
    let best = null, d = margin
    for (let i = this.bodies.length - 1; i >= 0; i--) {
      for (const p of this.bodies[i].shapes) {
        const q = partDistance(p, x, y)
        if (q <= 0) return this.bodies[i]
        if (q <= d) { d = q; best = this.bodies[i] }
      }
    }
    return best
  }

  grab(id, body, x, y) {
    const c = Math.cos(body.angle), s = Math.sin(body.angle), dx = x - body.x, dy = y - body.y
    this.grabs.set(id, { body, lx: c * dx + s * dy, ly: -s * dx + c * dy, x, y, ix: 0, iy: 0 })
    this.wake()
  }
  drag(id, x, y) {
    const g = this.grabs.get(id)
    if (!g) return
    g.x = Math.min(this.width, Math.max(0, x)); g.y = Math.min(this.height, Math.max(this.top, y))
    this.wake()
  }
  release(id) { if (this.grabs.delete(id)) this.wake() }

  /* Verstrichene Zeit abarbeiten, zurück kommt der Anteil für die Zwischenbilder */
  advance(dt) {
    if (this.asleep) { for (const b of this.bodies) { b.px = b.x; b.py = b.y; b.pa = b.angle } this.acc = 0; return 1 }
    this.acc = Math.min(this.acc + dt, 0.05)
    while (this.acc >= STEP) { this.step(STEP); this.acc -= STEP }
    return this.acc / STEP
  }

  collide() {
    const { bodies, contacts, list, jams, found, width, height, top, tick } = this
    list.length = 0
    const touch = (key, a, b, nx, ny, x, y, depth) => {
      let c = contacts.get(key)
      if (!c) { c = { jn: 0, jt: 0, tick: 0, fresh: true }; contacts.set(key, c) }
      else c.fresh = c.tick !== tick - 1
      if (c.fresh || c.nx * nx + c.ny * ny < 0.9) { c.jn = 0; c.jt = 0 }
      c.tick = tick
      c.a = a; c.b = b; c.nx = nx; c.ny = ny; c.jp = 0; c.depth = depth
      c.rbx = x - b.x; c.rby = y - b.y
      c.rax = a ? x - a.x : 0; c.ray = a ? y - a.y : 0
      const ima = a ? a.im : 0, iia = a ? a.ii : 0
      const an = cross(c.rax, c.ray, nx, ny), bn = cross(c.rbx, c.rby, nx, ny)
      const at = cross(c.rax, c.ray, -ny, nx), bt = cross(c.rbx, c.rby, -ny, nx)
      c.mn = 1 / (ima + b.im + iia * an * an + b.ii * bn * bn)
      c.mt = 1 / (ima + b.im + iia * at * at + b.ii * bt * bt)
      c.mu = a ? Math.sqrt(a.friction * b.friction) : b.friction
      list.push(c)
    }

    const wall = (b, w, nx, ny, off) => {
      b.shapes.forEach((p, pi) => {
        if (p.r) {
          const d = off - (p.x * nx + p.y * ny - p.r)
          if (d > 0) touch(`${w}|${b.id}|${pi}`, null, b, nx, ny, p.x - nx * p.r, p.y - ny * p.r, d)
          return
        }
        for (let i = 0; i < p.n; i++) {
          const d = off - (p.vx[i] * nx + p.vy[i] * ny)
          if (d > 0) touch(`${w}|${b.id}|${pi}|${i}`, null, b, nx, ny, p.vx[i], p.vy[i], d)
        }
      })
    }

    for (let i = 0; i < bodies.length; i++) {
      const a = bodies[i]
      for (let j = i + 1; j < bodies.length; j++) {
        const b = bodies[j]
        if (a.maxX < b.minX || b.maxX < a.minX || a.maxY < b.minY || b.maxY < a.minY) continue
        found.length = 0
        let deepest = 0
        a.shapes.forEach((p, pi) => b.shapes.forEach((q, qi) => {
          if (Math.hypot(p.x - q.x, p.y - q.y) > p.bound + q.bound) return
          const emit = (nx, ny, x, y, d, f) => { found.push([`${a.id}|${b.id}|${pi}|${qi}|${f}`, nx, ny, x, y, d]); if (d > deepest) deepest = d }
          if (p.r && q.r) circleCircle(p, q, emit)
          else if (q.r) polyCircle(p, q, false, emit)
          else if (p.r) polyCircle(q, p, true, emit)
          else polyPoly(p, q, emit)
        }))
        // Dauerhaft ineinander verkeilt (z. B. Fenster stark verkleinert): bis zur vollen Trennung
        // nur noch in eine Richtung auseinanderschieben, vor allem senkrecht, dort ist immer Platz
        const pair = a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`
        const stuck = jams.get(pair) || 0
        if (!found.length) { if (stuck) jams.delete(pair); continue }
        if (stuck < JAM_STEPS) {
          if (deepest > this.maxSpeed * 0.0015) jams.set(pair, stuck + 1)
          else if (stuck) jams.delete(pair)
          for (const f of found) touch(f[0], a, b, f[1], f[2], f[3], f[4], f[5])
        } else {
          const dx = (b.x - a.x) * 0.3, dy = b.y - a.y || 1, len = Math.hypot(dx, dy)
          touch(`${pair}|jam`, a, b, dx / len, dy / len, (a.x + b.x) / 2, (a.y + b.y) / 2, deepest + 1)
          this.wake()
        }
      }
      if ((a.entered || a.from > 0) && a.maxY > height) wall(a, 'b', 0, -1, -height)
      if ((a.entered || a.from < 0) && a.minY < top) wall(a, 't', 0, 1, top)
      if (a.minX < 0) wall(a, 'l', 1, 0, 0)
      if (a.maxX > width) wall(a, 'r', -1, 0, -width)
    }
    if (tick % 240 === 0) for (const [key, c] of contacts) if (c.tick !== tick) contacts.delete(key)
  }

  step(dt) {
    const { bodies, list } = this
    const g = this.gravity
    this.tick++
    for (const b of bodies) {
      b.px = b.x; b.py = b.y; b.pa = b.angle
      b.vy += (b.entered ? this.dir : b.from) * g * dt
      b.vx *= 1 - 0.05 * dt; b.vy *= 1 - 0.05 * dt
      b.w *= 1 - 0.5 * dt
      b.bx = b.by = b.bw = 0
    }
    this.collide()

    // Greifen: weiche Feder am angefassten Punkt
    for (const j of this.grabs.values()) {
      const b = j.body, c = Math.cos(b.angle), s = Math.sin(b.angle)
      j.rx = c * j.lx - s * j.ly; j.ry = s * j.lx + c * j.ly
      const om = 2 * Math.PI * 9, k = b.mass * om * om, d = 2 * b.mass * 0.9 * om
      j.gamma = 1 / (dt * (d + dt * k))
      const beta = dt * k * j.gamma
      j.cx = (b.x + j.rx - j.x) * beta; j.cy = (b.y + j.ry - j.y) * beta
      const k11 = b.im + b.ii * j.ry * j.ry + j.gamma, k12 = -b.ii * j.rx * j.ry, k22 = b.im + b.ii * j.rx * j.rx + j.gamma
      const det = 1 / (k11 * k22 - k12 * k12)
      j.m11 = k22 * det; j.m12 = -k12 * det; j.m22 = k11 * det
      j.max = b.mass * g * 14 * dt
      b.w *= 1 - 5 * dt
      b.vx += b.im * j.ix; b.vy += b.im * j.iy; b.w += b.ii * cross(j.rx, j.ry, j.ix, j.iy)
    }

    const push = (c, px, py) => {
      const { a, b } = c
      if (a) { a.vx -= a.im * px; a.vy -= a.im * py; a.w -= a.ii * cross(c.rax, c.ray, px, py) }
      b.vx += b.im * px; b.vy += b.im * py; b.w += b.ii * cross(c.rbx, c.rby, px, py)
    }
    const relX = (c) => c.b.vx - c.b.w * c.rby - (c.a ? c.a.vx - c.a.w * c.ray : 0)
    const relY = (c) => c.b.vy + c.b.w * c.rbx - (c.a ? c.a.vy + c.a.w * c.rax : 0)

    const bounceFrom = g * 0.05
    for (const c of list) {
      const vn = relX(c) * c.nx + relY(c) * c.ny
      const e = c.a ? Math.max(c.a.restitution, c.b.restitution) : c.b.restitution
      c.bounce = c.fresh && vn < -bounceFrom ? -e * vn : 0
    }
    for (const c of list) push(c, c.nx * c.jn - c.ny * c.jt, c.ny * c.jn + c.nx * c.jt)

    for (let it = 0; it < ITERATIONS; it++) {
      for (const j of this.grabs.values()) {
        const b = j.body
        const ex = -(b.vx - b.w * j.ry + j.cx + j.gamma * j.ix), ey = -(b.vy + b.w * j.rx + j.cy + j.gamma * j.iy)
        const ox = j.ix, oy = j.iy
        j.ix += j.m11 * ex + j.m12 * ey; j.iy += j.m12 * ex + j.m22 * ey
        const len = Math.hypot(j.ix, j.iy)
        if (len > j.max) { j.ix *= j.max / len; j.iy *= j.max / len }
        const px = j.ix - ox, py = j.iy - oy
        b.vx += b.im * px; b.vy += b.im * py; b.w += b.ii * cross(j.rx, j.ry, px, py)
      }
      for (const c of list) {
        const vt = relX(c) * -c.ny + relY(c) * c.nx, max = c.mu * c.jn
        const jt = Math.min(max, Math.max(-max, c.jt - vt * c.mt)), dt2 = jt - c.jt
        c.jt = jt
        push(c, -c.ny * dt2, c.nx * dt2)
        const vn = relX(c) * c.nx + relY(c) * c.ny
        const jn = Math.max(0, c.jn - (vn - c.bounce) * c.mn), dn = jn - c.jn
        c.jn = jn
        push(c, c.nx * dn, c.ny * dn)
      }
    }

    // Überlappung sanft lösen, ohne dass daraus Tempo wird
    const maxPush = this.maxSpeed * 0.25
    for (let it = 0; it < PUSH_ITERATIONS; it++) {
      for (const c of list) {
        const { a, b } = c
        const want = Math.min(maxPush, Math.max(0, c.depth - SLOP) * 0.2 / dt)
        const vx = b.bx - b.bw * c.rby - (a ? a.bx - a.bw * c.ray : 0), vy = b.by + b.bw * c.rbx - (a ? a.by + a.bw * c.rax : 0)
        const jp = Math.max(0, c.jp + (want - vx * c.nx - vy * c.ny) * c.mn), d = jp - c.jp
        c.jp = jp
        const px = c.nx * d, py = c.ny * d
        if (a) { a.bx -= a.im * px; a.by -= a.im * py; a.bw -= a.ii * cross(c.rax, c.ray, px, py) }
        b.bx += b.im * px; b.by += b.im * py; b.bw += b.ii * cross(c.rbx, c.rby, px, py)
      }
    }

    let calm = this.grabs.size === 0
    for (const b of bodies) {
      const v = Math.hypot(b.vx, b.vy)
      if (v > this.maxSpeed) { b.vx *= this.maxSpeed / v; b.vy *= this.maxSpeed / v }
      const maxW = this.maxSpeed / b.radius / 1.5
      b.w = Math.min(maxW, Math.max(-maxW, b.w))
      b.x += (b.vx + b.bx) * dt; b.y += (b.vy + b.by) * dt; b.angle += (b.w + b.bw) * dt
      // letzte Sicherung: der Schwerpunkt verlässt die Bühne nie
      b.x = Math.min(this.width - 1, Math.max(1, b.x))
      if (b.entered || b.from > 0) b.y = Math.min(this.height - 1, b.y)
      if (b.entered || b.from < 0) b.y = Math.max(this.top + 1, b.y)
      sync(b)
      if (!b.entered && (b.from > 0 ? b.minY > this.top : b.maxY < this.height)) b.entered = true
      if (!b.entered || v > g * 0.004 || Math.abs(b.w) * b.radius > g * 0.005) calm = false
    }
    this.rest = calm ? this.rest + dt : 0
    if (this.asleep) for (const b of bodies) { b.vx = b.vy = b.w = 0; b.px = b.x; b.py = b.y; b.pa = b.angle }
  }
}
