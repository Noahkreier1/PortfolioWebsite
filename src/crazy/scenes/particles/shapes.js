/* Baut die vier Formen als Punktlisten. Jede Form: pos (x, y, z, Verzögerung) und col (r, g, b, Grösse).
   Einheiten: Die Kamera steht bei z = 3.4, bei z = 0 ist das Bild 2 Einheiten hoch.
   Nur im Browser aufrufen (Canvas 2D). Alle Bauer sind Generatoren: Sie geben zwischendurch ab,
   damit das Rechnen nie ein Bild der Szene darüber kostet. */
export const CAM = 3.4
export const SIZE = 7 // col.a = 1 entspricht 7 CSS-Pixeln bei z = 0

const RED = [226, 48, 34]
const lerp = (a, b, t) => a + (b - a) * t
const lerp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]
const sat = (v) => Math.min(1, Math.max(0, v))
const step = (a, b, v) => { const x = sat((v - a) / (b - a)); return x * x * (3 - 2 * x) }
/* Gleichmässig verteilte Folge (R2): dichte Flächen ohne Klumpen */
const G1 = 0.7548776662466927
const G2 = 0.5698402909980532

function random(seed) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function cloud(n) {
  const pos = new Float32Array(n * 4)
  const col = new Uint8Array(n * 4)
  let i = 0
  return {
    n, pos, col,
    get full() { return i >= n },
    get at() { return i },
    add(x, y, z, c, size, delay = 0) {
      if (i >= n) return
      pos.set([x, y, z, delay], i * 4)
      col.set([Math.min(255, c[0]), Math.min(255, c[1]), Math.min(255, c[2]), sat(size / SIZE) * 255], i * 4)
      i++
    },
  }
}

/* 1. Chaos: eine einzige lange Bahn im Halvorsen-Attraktor, dazu Staub.
   next = nächster Punkt derselben Bahn, dadurch fliesst die Form endlos. */
export function* chaos(n) {
  const rnd = random(7)
  const c = cloud(n)
  const next = new Float32Array(n * 3)
  const m = Math.floor(n * 0.87)
  const raw = new Float32Array((m + 1) * 3)
  let x = -1.48, y = -1.51, z = 2.04
  const a = 1.4, h = 0.0022
  const sub = 5
  for (let i = -400; i <= m; i++) {
    for (let k = 0; k < sub; k++) {
      const dx = -a * x - 4 * y - 4 * z - y * y
      const dy = -a * y - 4 * z - 4 * x - z * z
      const dz = -a * z - 4 * x - 4 * y - x * x
      x += dx * h; y += dy * h; z += dz * h
    }
    if (i >= 0) raw.set([x, y, z], i * 3)
  }
  // Die Symmetrieachse (1,1,1) zeigt zur Kamera
  const s2 = Math.SQRT1_2, s6 = 1 / Math.sqrt(6), s3 = 1 / Math.sqrt(3)
  let mz = 0
  for (let i = 0; i <= m; i++) {
    const [p, q, r] = raw.subarray(i * 3, i * 3 + 3)
    const X = (p - q) * s2, Y = (p + q - 2 * r) * s6, Z = (p + q + r) * s3
    raw.set([X, Y, Z], i * 3)
    mz += Z
  }
  mz /= m + 1
  const k = 1 / 11.5
  for (let i = 0; i <= m; i++) { raw[i * 3] *= k; raw[i * 3 + 1] *= k; raw[i * 3 + 2] = (raw[i * 3 + 2] - mz) * k }
  const deep = [20, 98, 116], ice = [150, 220, 226], white = [240, 252, 252]
  for (let i = 0; i < m; i++) {
    const X = raw[i * 3], Y = raw[i * 3 + 1], Z = raw[i * 3 + 2]
    const r = Math.hypot(X, Y)
    let t = lerp3(deep, ice, sat(1.15 - r * 1.05))
    t = lerp3(t, white, step(0.45, 0.05, r) * 0.8)
    const wave = 0.5 + 0.5 * Math.sin(i * 0.011) // langsam entlang der Bahn, sonst flimmert der Fluss
    // Wenige rote Fäden
    const u = (i % Math.floor(m / 7)) / (m * 0.0085)
    const red = u < 1 ? Math.sin(u * Math.PI) ** 0.5 : 0
    c.add(X, Y, Z, lerp3(t, RED, red), lerp(1.25, 2.5, wave * wave) + red * 0.9)
    next.set(raw.subarray((i + 1) * 3, (i + 1) * 3 + 3), i * 3)
  }
  while (!c.full) {
    const i = c.at
    const r = 0.5 + 2.6 * Math.sqrt(rnd()), w = rnd() * Math.PI * 2
    const p = [r * Math.cos(w), r * Math.sin(w), (rnd() - 0.6) * 3]
    c.add(...p, lerp3([22, 84, 98], ice, rnd() ** 3), 0.9 + 1.9 * rnd() ** 4)
    next.set(p, i * 3)
  }
  return { ...c, next }
}

/* 2. Gebirge: Höhenfeld aus Gratrauschen. Punkte liegen nur dort, wo die Kamera hinsieht. */
function noise2(seed) {
  const rnd = random(seed)
  const P = new Uint8Array(512), V = new Float32Array(256)
  const base = Array.from({ length: 256 }, (_, i) => i)
  for (let i = 255; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [base[i], base[j]] = [base[j], base[i]] }
  for (let i = 0; i < 512; i++) P[i] = base[i & 255]
  for (let i = 0; i < 256; i++) V[i] = rnd() * 2 * Math.PI
  return (x, y) => {
    const X = Math.floor(x), Y = Math.floor(y), u = x - X, v = y - Y
    const g = (ix, iy, dx, dy) => { const w = V[P[P[ix & 255] + (iy & 255)]]; return Math.cos(w) * dx + Math.sin(w) * dy }
    const fu = u * u * u * (u * (u * 6 - 15) + 10), fv = v * v * v * (v * (v * 6 - 15) + 10)
    return 1.5 * lerp(
      lerp(g(X, Y, u, v), g(X + 1, Y, u - 1, v), fu),
      lerp(g(X, Y + 1, u, v - 1), g(X + 1, Y + 1, u - 1, v - 1), fu), fv)
  }
}

export function* mountains(n, aspect, portrait) {
  const rnd = random(21)
  const c = cloud(n)
  const noise = noise2(5)
  const cam = portrait ? { y: 1.5, z: 5.4, pitch: 0.1 } : { y: 1.12, z: 3.3, pitch: 0.045 }
  const peak = portrait ? { x: 0.08, z: -1.5 } : { x: 1.0, z: -1.5 }
  const X0 = -7, X1 = 7, Z0 = -9, Z1 = 3.4
  const gx = portrait ? 440 : 560, gz = portrait ? 360 : 460
  const H = new Float32Array(gx * gz)
  const ridged = (x, z, oct) => {
    let s = 0, amp = 0.5, f = 1, w = 1
    for (let o = 0; o < oct; o++) {
      let r = 1 - Math.abs(noise(x * f + o * 17.3, z * f - o * 9.1))
      r *= r
      s += r * amp * w
      w = sat(r * 1.4); f *= 2.07; amp *= 0.5
    }
    return s
  }
  for (let j = 0; j < gz; j++) {
    if (j % 6 === 0) yield
    const z = lerp(Z0, Z1, j / (gz - 1))
    for (let i = 0; i < gx; i++) {
      const x = lerp(X0, X1, i / (gx - 1))
      const wx = x + 0.16 * noise(x * 1.3 + 4, z * 1.3), wz = z + 0.16 * noise(x * 1.3, z * 1.3 + 9)
      const r = ridged(wx * 0.62 + 3.1, wz * 0.62 + 1.7, 6)
      const back = step(-1.2, -5.5, z)
      const front = step(1.6, -0.6, z)
      let h = (r - 0.32) * lerp(0.75, 1.75, back) * front
      // Hauptgipfel: vierkantige Pyramide mit scharfen Graten
      const dx = wx - peak.x, dz = wz - peak.z
      const ang = Math.atan2(dz, dx), d = Math.hypot(dx, dz)
      const facet = 1 + 0.2 * Math.abs(Math.sin(ang * 2 + 0.55))
      const q = d * facet
      const p = 1.72 * Math.max(0, 1 - Math.pow(q / 1.75, 0.86)) + 0.42 * (r - 0.45) * step(0, 0.35, d) * step(2.4, 0.7, d)
      h = Math.max(h, 0) * step(0.1, 1.5, d) + p
      // Begleiter links davon
      const e = Math.hypot(wx - peak.x + 1.45, (wz - peak.z + 0.7) * 1.1)
      h += 0.62 * Math.max(0, 1 - Math.pow(e / 1.15, 0.8)) + 0.05 * r
      H[j * gx + i] = h
    }
  }
  const sx = (gx - 1) / (X1 - X0), sz = (gz - 1) / (Z1 - Z0)
  const height = (x, z) => {
    const u = Math.min(gx - 1.001, Math.max(0, (x - X0) * sx)), v = Math.min(gz - 1.001, Math.max(0, (z - Z0) * sz))
    const i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * gx + i
    return (H[k] * (1 - a) + H[k + 1] * a) * (1 - b) + (H[k + gx] * (1 - a) + H[k + gx + 1] * a) * b
  }
  const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch)
  const world = (x, y, z) => { const Y = y - cam.y, Z = z - cam.z; return [x, Y * cp - Z * sp, Y * sp + Z * cp + CAM] }
  const seen = (x, y, z, eps = 0.012) => {
    for (let k = 1; k < 56; k++) {
      const t = (k / 56) ** 1.7
      if (height(lerp(x, 0, t), lerp(z, cam.z, t)) > lerp(y, cam.y, t) + eps) return false
    }
    return true
  }
  const L = [-0.8, 0.5, 0.33]
  const haze = [30, 92, 108], rock = [30, 98, 116], blue = [66, 140, 156], snow = [244, 252, 252]
  const put = (x, y, z, color, size, delay) => { const p = world(x, y, z); c.add(p[0], p[1], p[2], color, size, delay) }

  // Rote Route von links unten über den Grat zum Gipfel
  let best = -1
  for (let x = peak.x - 0.35; x < peak.x + 0.35; x += 0.01) for (let z = peak.z - 0.35; z < peak.z + 0.35; z += 0.01) {
    const v = height(x, z)
    if (v > best) { best = v; peak.sx = x; peak.sz = z }
  }
  const routeN = Math.floor(n * 0.012)
  for (let i = 0; i < routeN; i++) {
    const t = i / (routeN - 1)
    if (Math.floor(t * 34) % 2 && t < 0.97) continue
    const d = lerp(1.18, 0, t)
    const w = 2.12 + 0.3 * Math.sin(t * 13) * (1 - t)
    const x = peak.sx + Math.cos(w) * d, z = peak.sz + Math.sin(w) * d
    put(x + (rnd() - 0.5) * 0.008, height(x, z) + 0.012 + rnd() * 0.008, z, RED, 3, 0.55 + t * 0.45)
  }
  const top = best
  for (let i = 0; i < n * 0.0035; i++) {
    const w = rnd() * 6.283, r = 0.022 * Math.sqrt(rnd())
    put(peak.sx + Math.cos(w) * r, top + 0.035 + Math.sin(w) * r, peak.sz, RED, 3, 1)
  }
  // Sterne
  const stars = c.at + Math.floor(n * 0.016)
  while (c.at < stars) {
    const Y = rnd()
    c.add((rnd() * 2 - 1) * aspect * 3, lerp(-0.2, 2.9, Y), -6, lerp3([44, 110, 124], snow, rnd() ** 2), 2 + 5 * rnd() ** 5, rnd())
  }
  // Nebel im Tal: flache Schleier, die später seitlich treiben
  const fog = c.at + Math.floor(n * 0.1)
  let guard = 0
  while (c.at < fog && guard++ < n * 6) {
    if (guard % 3000 === 0) yield
    const d = lerp(2.2, 7.5, rnd()), z = cam.z - d
    const x = (rnd() * 2 - 1) * d * aspect / CAM * 1.15
    const y = 0.13 + 0.1 * noise(x * 0.9, z * 1.4) + (rnd() + rnd() - 1) * 0.06
    if (height(x, z) > y || noise(x * 0.8 + 30, z * 1.1) < -0.12 || !seen(x, y, z)) continue
    put(x, y, z, lerp3([48, 122, 138], [150, 206, 212], rnd() ** 2), 1.3 + rnd(), rnd() * 0.5)
  }
  // Fels und Schnee
  guard = 0
  const e = 0.03
  while (!c.full && guard++ < n * 90) {
    if (guard % 3000 === 0) yield
    const d = 1.4 * Math.pow(portrait ? 9.3 : 8.2, rnd()), z = cam.z - d // gleichmässig im Bild, nicht im Raum
    const x = (rnd() * 2 - 1) * d * aspect / CAM * 1.14
    if (x < X0 + 0.1 || x > X1 - 0.1) continue
    const y = height(x, z)
    const nx = (height(x - e, z) - height(x + e, z)) / (2 * e), nz = (height(x, z - e) - height(x, z + e)) / (2 * e)
    const face = (nx * -x + (cam.y - y) + nz * (cam.z - z)) / Math.hypot(x, cam.y - y, d)
    if (face <= 0) continue
    const len = Math.hypot(nx, 1, nz)
    const light = sat((nx * L[0] + L[1] + nz * L[2]) / len)
    const alt = y / 1.5
    // Grate heller, Rinnen dunkler: Höhe gegenüber der Umgebung
    const b = 0.09 + d * 0.012
    const crest = (y - (height(x - b, z) + height(x + b, z) + height(x, z - b) + height(x, z + b)) / 4) / b
    const white = step(0.12, 0.5, alt + 0.14 * noise(x * 5, z * 5)) * step(0.2, 0.5, 1 / len + 0.12 * noise(x * 9, z * 9))
    const lum = sat((0.03 + Math.pow(light, 2.1) * lerp(0.5, 1.5, white)) * lerp(0.55, 1.5, step(-0.22, 0.24, crest)) + 0.55 * step(0.12, 0.4, crest) * white)
    if (rnd() > face * 0.8 * lerp(0.4, 1, step(1.8, 3, d)) * lerp(0.26 + 0.2 * step(3.8, 7, d), 1, lum)) continue
    if (!seen(x, y, z)) continue
    const far = step(3.8, 10.5, d)
    let t = lerp3(rock, lerp3(blue, snow, white), step(0.08, 0.85, lum))
    t = lerp3(t, haze, far * 0.72)
    const low = step(0.3, 0.02, y)
    t = lerp3(t, haze, low * 0.45)
    put(x, y, z, t, lerp(2, 3.3, lum) * lerp(0.95, 1.8, far), sat(alt * 0.75 + rnd() * 0.25))
  }
  while (!c.full) c.add((rnd() * 2 - 1) * aspect * 3, rnd() * 2.9, -6, haze, 1.5, rnd())
  return c
}

/* 3. Zeichen «Dreispur», Pfade aus components/Logo.jsx (erste Gruppe, Kasten 100 × 100) */
const MARK = [
  ['M12 14.8H68A13.2 13.2 0 0 1 78.22 36.36L59.86 58.8H88M88 85.2H32A13.2 13.2 0 0 1 21.78 63.64L40.14 41.2H12', 'miter'],
  ['M12 28H68L32 72H88', 'round'],
]
function drawMark(g, color) {
  g.lineWidth = 6.6
  g.strokeStyle = color
  for (const [d, join] of MARK) { g.lineJoin = join; g.stroke(new Path2D(d)) }
}
function sheet(w, h) {
  const cv = document.createElement('canvas')
  cv.width = w; cv.height = h
  return cv.getContext('2d', { willReadFrequently: true })
}

export function* mark(n) {
  const rnd = random(33)
  const c = cloud(n)
  const S = 1000
  const g = sheet(S, S)
  g.scale(S / 100, S / 100)
  drawMark(g, '#fff')
  const px = g.getImageData(0, 0, S, S).data
  const on = (x, y) => x >= 0 && y >= 0 && x < S && y < S && px[(y * S + x) * 4 + 3] > 127
  const edge = []
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    if (x === 0 && y % 80 === 0) yield
    if (!on(x, y)) continue
    const nx = on(x + 2, y) - on(x - 2, y), ny = on(x, y + 2) - on(x, y - 2)
    if (!on(x + 1, y) || !on(x - 1, y) || !on(x, y + 1) || !on(x, y - 1)) edge.push([x, y, nx, ny])
  }
  const K = 1.72, T = 0.13
  const at = (x, y) => [(x / S - 0.5) * K, (0.5 - y / S) * K]
  const delay = (x, y) => sat((x + y) / (2 * S) * 0.8 + rnd() * 0.2) // läuft diagonal durchs Zeichen
  // Wände: vorne hell, nach hinten rot
  const wall = Math.floor(n * 0.36)
  for (let i = 0; i < wall; i++) {
    if (i % 6000 === 0) yield
    const [x, y, nx, ny] = edge[Math.floor(((i * G1) % 1) * edge.length)]
    const d = (i * G2) % 1
    const p = at(x + rnd(), y + rnd())
    const lit = 0.62 + 0.38 * (Math.abs(ny) > Math.abs(nx) ? Math.sign(ny) : 0.2)
    const t = lerp3([Math.round(232 * lit), 42 * lit, 30 * lit], [96, 18, 22], d * 0.8)
    c.add(p[0], p[1], T - d * T * 2, d < 0.03 ? [255, 255, 255] : t, 1.9, delay(x, y))
  }
  // Vorderseite, etwas Staub
  const dust = Math.floor(n * 0.05)
  for (let i = 1; c.at < n - dust; i++) {
    const x = ((i * G1) % 1) * S, y = ((i * G2) % 1) * S
    if (!on(x | 0, y | 0)) continue
    const p = at(x, y)
    const sheen = 0.5 + 0.5 * Math.sin((x + y) * 0.0062 - 0.7)
    c.add(p[0], p[1], T, lerp3([150, 212, 220], [255, 255, 255], sheen), 1.7 + 0.8 * sheen * rnd(), delay(x, y))
  }
  while (!c.full) {
    const r = 0.9 + 2.2 * rnd(), w = rnd() * 6.283
    c.add(r * Math.cos(w), r * Math.sin(w), (rnd() - 0.7) * 2.4, lerp3([22, 84, 98], [130, 200, 208], rnd() ** 3), 1 + rnd() * 1.4, rnd())
  }
  return c
}

/* 4. Browserfenster und Telefon. Jede Ebene ist eine kleine Zeichnung mit eigener Tiefe. */
function layer(w, h, z, weight, draw) { return { w, h, z, weight, draw } }
const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r) }
const FONT = '"Inter Tight Variable", "Inter Tight", Inter, sans-serif'

function peaks(g, x, y, w, h, r, o = 0) {
  g.save()
  rr(g, x, y, w, h, r); g.clip()
  g.fillStyle = '#0f5162'; g.fillRect(x, y, w, h)
  const poly = (pts, f) => { g.fillStyle = f; g.beginPath(); pts.forEach(([a, b], i) => g[i ? 'lineTo' : 'moveTo'](x + a * w, y + b * h)); g.fill() }
  poly([[0, 0.72], [0.2, 0.42], [0.34, 0.6], [0.5, 0.48], [0.7, 0.7], [1, 0.5], [1, 1], [0, 1]], '#2b7f92')
  poly([[0.22 + o, 1], [0.6 + o, 0.16], [0.68 + o, 0.36], [0.76 + o, 0.42], [1.02 + o, 1]], '#7cc3ce')
  poly([[0.22 + o, 1], [0.6 + o, 0.16], [0.57 + o, 0.46], [0.63 + o, 0.62], [0.5 + o, 1]], '#ffffff')
  g.restore()
}

export function* site(n, portrait) {
  const rnd = random(55)
  const c = cloud(n)
  const layers = []
  const ink = '#f2fbfb', soft = '#6fa9b4', line = '#9fd0d8'
  const phone = (z, ox, oy, k, share) => {
    const W = 390, H = 800
    const L = (dz, weight, draw) => layers.push({ ...layer(W, H, z + dz, weight * share, draw), ox, oy, k })
    L(-0.05, 0.35, (g) => { g.strokeStyle = '#3f8797'; g.lineWidth = 9; rr(g, 5, 5, W - 10, H - 10, 58); g.stroke() })
    L(0, 1.5, (g) => { g.strokeStyle = ink; g.lineWidth = 8; rr(g, 4, 4, W - 8, H - 8, 58); g.stroke(); g.fillStyle = ink; rr(g, 145, 24, 100, 20, 10); g.fill() })
    if (!portrait) L(-0.004, 1.6, (g) => { g.fillStyle = '#0a3944'; rr(g, 10, 10, W - 20, H - 20, 52); g.fill() })
    L(0.03, 3.3, (g) => peaks(g, 28, 122, W - 56, 290, 18))
    L(0.05, 3.2, (g) => {
      g.save(); g.translate(26, 62); g.scale(0.42, 0.42); drawMark(g, ink); g.restore()
      g.fillStyle = soft; rr(g, W - 66, 76, 36, 5, 2); g.fill(); rr(g, W - 66, 90, 36, 5, 2); g.fill()
      g.fillStyle = ink; g.font = `650 64px ${FONT}`; g.letterSpacing = '-2px'
      g.fillText('Willkommen', 24, 486, W - 50)
      g.fillStyle = soft
      ;[[300, 516], [320, 538], [210, 560]].forEach(([w, y]) => { rr(g, 28, y, w, 9, 4); g.fill() })
    })
    L(0.1, 1.5, (g) => { g.fillStyle = '#e53022'; rr(g, 28, 594, 190, 58, 29); g.fill() })
    L(0.105, 0.35, (g) => { g.fillStyle = '#fff'; rr(g, 62, 619, 122, 8, 4); g.fill() })
    L(0.04, 0.9, (g) => { g.fillStyle = '#1f6677'; [0, 1].forEach((i) => { rr(g, 28 + i * 172, 680, 160, 84, 14); g.fill() }) })
  }
  if (portrait) phone(0, 0, 0, 1.62 / 800, 1)
  else {
    const W = 1200, H = 800, k = 1.62 / 1200
    // Hinter dem Telefon bleibt das Browserfenster leer, sonst schimmert es durch (Lage samt Tiefenversatz)
    const cut = (x, y) => Math.abs(x - 0.53) < 0.215 && Math.abs(y + 0.3) < 0.475
    const L = (z, weight, draw) => layers.push({ ...layer(W, H, z, weight, draw), ox: 0, oy: 0.03, k, cut })
    L(-0.06, 0.3, (g) => { g.strokeStyle = '#2f7686'; g.lineWidth = 8; rr(g, 5, 5, W - 10, H - 10, 26); g.stroke() })
    L(0, 2.6, (g) => {
      g.strokeStyle = line; g.lineWidth = 7; rr(g, 4, 4, W - 8, H - 8, 26); g.stroke()
      g.fillStyle = line; g.fillRect(6, 72, W - 12, 4)
      ;[0, 1, 2].forEach((i) => { g.fillStyle = i ? soft : '#e53022'; g.beginPath(); g.arc(42 + i * 34, 39, 10, 0, 7); g.fill() })
      g.fillStyle = '#1c5a69'; rr(g, 330, 24, 540, 30, 15); g.fill()
    })
    L(0.05, 4.4, (g) => {
      g.save(); g.translate(48, 104); g.scale(0.62, 0.62); drawMark(g, ink); g.restore()
      g.fillStyle = soft; [0, 1, 2].forEach((i) => { rr(g, 820 + i * 118, 130, 80, 9, 4); g.fill() })
      g.fillStyle = ink; g.font = `650 112px ${FONT}`; g.letterSpacing = '-4px'
      g.fillText('Ihr Auftritt', 50, 318); g.fillText('im Netz', 50, 424)
      g.fillStyle = soft; rr(g, 56, 462, 420, 11, 5); g.fill(); rr(g, 56, 488, 340, 11, 5); g.fill()
    })
    L(0.09, 4.2, (g) => peaks(g, 640, 190, 512, 380, 20, -0.24))
    L(0.16, 1.1, (g) => { g.fillStyle = '#e53022'; rr(g, 56, 524, 220, 62, 31); g.fill() })
    L(0.165, 0.25, (g) => { g.fillStyle = '#fff'; rr(g, 98, 550, 136, 9, 4); g.fill() })
    L(0.06, 1.9, (g) => [0, 1, 2].forEach((i) => {
      g.fillStyle = '#174f5e'; rr(g, 50 + i * 372, 622, 356, 132, 16); g.fill()
      g.fillStyle = line; rr(g, 74 + i * 372, 652, 150, 14, 7); g.fill()
      g.fillStyle = soft; rr(g, 74 + i * 372, 688, 260, 8, 4); g.fill(); rr(g, 74 + i * 372, 710, 200, 8, 4); g.fill()
    }))
    phone(0.36, 0.66, -0.26, 1.02 / 800, 0.42)
  }
  const total = layers.reduce((s, l) => s + l.weight, 0)
  const dust = Math.floor(n * 0.03)
  for (const l of layers) {
    yield
    const q = 1.5
    const W = Math.round(l.w * q), H = Math.round(l.h * q)
    const g = sheet(W, H)
    g.scale(q, q)
    l.draw(g)
    const px = g.getImageData(0, 0, W, H).data
    const want = Math.floor((n - dust) * l.weight / total)
    // Belegte Bildpunkte sammeln und gleichmässig abgreifen
    const cells = []
    if (l.cut) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (l.cut((x / W - 0.5) * l.w * l.k + l.ox, (0.5 - y / H) * l.h * l.k + l.oy)) px[(y * W + x) * 4 + 3] = 0
    for (let i = 3; i < px.length; i += 4) if (px[i] > 127) cells.push(i - 3)
    if (!cells.length) continue
    yield
    const packed = cells.length / want / (q * q) // Fläche pro Punkt in Entwurfspixeln
    const size = Math.min(2.6, Math.max(1.6, Math.sqrt(packed) * l.k * 450 * 0.95))
    let made = 0
    for (let i = 1; made < want && i < want * 400; i++) {
      const x = ((i * G1) % 1) * W, y = ((i * G2) % 1) * H
      const j = ((y | 0) * W + (x | 0)) * 4
      if (px[j + 3] < 128) continue
      c.add((x / W - 0.5) * l.w * l.k + l.ox, (0.5 - y / H) * l.h * l.k + l.oy, l.z,
        [px[j], px[j + 1], px[j + 2]], size, sat((y / H) * 0.7 + l.z * 0.6 + rnd() * 0.16))
      made++
    }
  }
  while (!c.full) {
    const r = 1.1 + 2.2 * rnd(), w = rnd() * 6.283
    c.add(r * Math.cos(w), r * Math.sin(w), (rnd() - 0.8) * 2.2, lerp3([22, 84, 98], [130, 200, 208], rnd() ** 3), 1 + rnd() * 1.4, rnd())
  }
  return c
}

/* Punkte so zuordnen, dass Nachbarn Nachbarn bleiben (Spalten nach x, darin nach y): Die Verwandlung fliesst, statt zu zerfallen.
   Danach mischen, damit bei schwachen Geräten einfach weniger Punkte gezeichnet werden können. */
export function* align(shapes) {
  const rnd = random(77)
  const n = shapes[0].n
  const order = []
  for (const s of shapes) {
    const kx = new Float32Array(n), ky = new Float32Array(n)
    for (let i = 0; i < n; i++) { kx[i] = s.pos[i * 4] + (rnd() - 0.5) * 0.05; ky[i] = s.pos[i * 4 + 1] + (rnd() - 0.5) * 0.05 }
    // Schlüssel und Nummer in einer Zahl: So sortiert der Browser ohne Vergleichsfunktion, rund zehnmal schneller
    const pack = (k, i) => Math.round((k + 32) * 1e5) * 131072 + i
    const keys = new Float64Array(n), ids = new Uint32Array(n)
    yield
    for (let i = 0; i < n; i++) keys[i] = pack(kx[i], i)
    keys.sort()
    yield
    const rows = Math.ceil(Math.sqrt(n))
    for (let i = 0; i < n; i += rows) {
      const part = keys.subarray(i, Math.min(n, i + rows))
      for (let j = 0; j < part.length; j++) { const id = part[j] % 131072; part[j] = pack(ky[id], id) }
      part.sort()
      for (let j = 0; j < part.length; j++) ids[i + j] = part[j] % 131072
      if (i % (rows * 40) === 0) yield
    }
    order.push(ids)
    yield
  }
  const mix = Uint32Array.from({ length: n }, (_, i) => i)
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = mix[i]; mix[i] = mix[j]; mix[j] = t }
  const out = []
  for (const [k, s] of shapes.entries()) {
    yield
    const pos = new Float32Array(n * 4), col = new Uint8Array(n * 4), next = s.next && new Float32Array(n * 3)
    for (let i = 0; i < n; i++) {
      if (i % 12000 === 0) yield
      const from = order[k][mix[i]]
      for (let q = 0; q < 4; q++) { pos[i * 4 + q] = s.pos[from * 4 + q]; col[i * 4 + q] = s.col[from * 4 + q] }
      if (next) for (let q = 0; q < 3; q++) next[i * 3 + q] = s.next[from * 3 + q]
    }
    out.push({ pos, col, next })
  }
  return out
}
