/* Ballonbuchstaben: Jeder Buchstabe ist ein Gerüst aus Strecken und Bögen.
   Daraus entsteht ein Abstandsfeld und per «Surface Nets» ein glattes Netz. */
const arc = (cx, cy, rx, ry, a0, a1, n = 40) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180
    return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]
  })

// y nach oben, Höhe −1 bis 1; Breite pro Buchstabe
export const GLYPHS = {
  Z: { w: 0.66, lines: [[[-0.62, 0.95], [0.6, 0.95], [-0.6, -0.95], [0.64, -0.95]]] },
  U: { w: 0.66, lines: [[[-0.62, 1], ...arc(0, -0.32, 0.62, 0.66, 180, 360), [0.62, 1]]] },
  R: { w: 0.66, lines: [[[-0.58, -1], [-0.58, 0.95], ...arc(0.06, 0.44, 0.54, 0.51, 90, -90), [-0.5, -0.07]], [[0.02, -0.1], [0.62, -1]]] },
  I: { w: 0.1, lines: [[[0, 1], [0, -1]]] },
  O: { w: 0.72, lines: [arc(0, 0, 0.68, 0.96, 0, 360, 88)] },
  C: { w: 0.68, lines: [arc(0.06, 0, 0.7, 0.96, 48, 312, 72)] },
  A: { w: 0.7, lines: [[[-0.68, -1], [0, 1], [0.68, -1]], [[-0.4, -0.36], [0.4, -0.36]]] },
  Y: { w: 0.66, lines: [[[-0.64, 1], [0, 0.02], [0.64, 1]], [[0, 0.02], [0, -1]]] },
}

const RADIUS = 0.335

function field(glyph) {
  /* An scharfen Ecken beginnt ein neuer Schlauch. Schläuche gehen weich ineinander über,
     sonst entstehen an den Innenkanten harte Grate. */
  const tubes = []
  for (const l of glyph.lines) {
    let s = 0
    let cur = null
    let heading = null
    for (let i = 1; i < l.length; i++) {
      const dx = l[i][0] - l[i - 1][0], dy = l[i][1] - l[i - 1][1], len = Math.hypot(dx, dy)
      const a = Math.atan2(dy, dx)
      const turn = heading === null ? 9 : Math.abs(Math.atan2(Math.sin(a - heading), Math.cos(a - heading)))
      if (turn > 0.7) { cur = []; tubes.push(cur); s = 0 }
      cur.push([l[i - 1][0], l[i - 1][1], dx, dy, s, len])
      s += len
      cur.total = s
      heading = a
    }
  }
  const K = 0.16
  // Flächiger Teil: hängt nur von x und y ab und wird pro Gitterpunkt einmal gerechnet
  const plane = (x, y, out, o) => {
    let d = 1e9, along = 0, total = 1, near = 1e9, second = 1e9
    for (const tube of tubes) {
      let best = 1e9, at = 0
      for (const [ax, ay, bx, by, s0, len] of tube) {
        const px = x - ax, py = y - ay
        const t = Math.min(1, Math.max(0, (px * bx + py * by) / (bx * bx + by * by)))
        const q = Math.hypot(px - bx * t, py - by * t)
        if (q < best) { best = q; at = s0 + t * len }
      }
      const h = Math.max(0, K - Math.abs(d - best)) / K
      d = Math.min(d, best) - h * h * K * 0.25
      if (best < near) { second = near; near = best; along = at; total = tube.total } else if (best < second) second = best
    }
    const calm = Math.min(1, (second - near) / 0.3)
    // Falten der Folie laufen quer zum Schlauch; ganze Wellenzahlen, damit sich das O nahtlos schliesst
    const u = (along / total) * Math.PI * 2, n = (k) => Math.round(total * k)
    const wave = Math.sin(u * n(3.1) + Math.sin(u * n(0.9)) * 1.7) + 0.45 * Math.sin(u * n(6.7) + 1.3 * Math.sin(u * n(1.4)))
    out[o] = d
    out[o + 1] = wave * 0.0075 * calm * (0.6 + 0.4 * Math.sin(u * n(0.6) + 1))
  }
  // Tiefe: Falten nur zur Schweissnaht hin, gegen die Mitte prall und glatt
  const solid = (d, fold, z) => Math.hypot(d, z * 0.96) - RADIUS - fold * Math.exp(-z * z * 70)
  return { plane, solid }
}

/* Halbe Genauigkeit reicht für das Feld und lässt sich auf jeder Grafikkarte weich abtasten */
const f32 = new Float32Array(1), bits = new Uint32Array(f32.buffer)
const half = (v) => {
  f32[0] = v
  const b = bits[0], sign = (b >> 16) & 0x8000, e = ((b >> 23) & 255) - 112
  return e <= 0 ? sign : sign | (e << 10) | ((b >> 13) & 1023)
}

/* Reine Rechnung ohne three.js, läuft in einem Worker */
export function letterData(char, step) {
  const glyph = GLYPHS[char]
  const { plane, solid } = field(glyph)
  const hx = glyph.w + RADIUS + 0.14, hy = 1 + RADIUS + 0.14, hz = RADIUS + 0.12
  const nx = Math.ceil((2 * hx) / step) + 1, ny = Math.ceil((2 * hy) / step) + 1, nz = Math.ceil((2 * hz) / step) + 1
  const id = (i, j, k) => i + nx * (j + ny * k)
  const val = new Float32Array(nx * ny * nz)
  const flat = new Float32Array(nx * ny * 2)
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) plane(-hx + i * step, -hy + j * step, flat, (i + nx * j) * 2)
  for (let k = 0; k < nz; k++) for (let n = 0; n < nx * ny; n++) val[n + nx * ny * k] = solid(flat[n * 2], flat[n * 2 + 1], -hz + k * step)
  const vert = new Int32Array(nx * ny * nz).fill(-1)
  const pos = []
  const index = []
  const corner = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]]
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]
  const v = new Float32Array(8)
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let mask = 0
    for (let c = 0; c < 8; c++) { v[c] = val[id(i + corner[c][0], j + corner[c][1], k + corner[c][2])]; if (v[c] < 0) mask |= 1 << c }
    if (mask === 0 || mask === 255) continue
    let sx = 0, sy = 0, sz = 0, n = 0
    for (const [a, b] of edges) {
      if (v[a] < 0 === v[b] < 0) continue
      const t = v[a] / (v[a] - v[b]), A = corner[a], B = corner[b]
      sx += A[0] + (B[0] - A[0]) * t; sy += A[1] + (B[1] - A[1]) * t; sz += A[2] + (B[2] - A[2]) * t; n++
    }
    vert[id(i, j, k)] = pos.length / 3
    pos.push(-hx + (i + sx / n) * step, -hy + (j + sy / n) * step, -hz + (k + sz / n) * step)
  }
  const quad = (a, b, c, d, flip) => (flip ? index.push(a, c, b, b, c, d) : index.push(a, b, c, b, d, c))
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = val[id(i, j, k)] < 0
    if (s !== val[id(i + 1, j, k)] < 0) quad(vert[id(i, j - 1, k - 1)], vert[id(i, j, k - 1)], vert[id(i, j - 1, k)], vert[id(i, j, k)], !s)
    if (s !== val[id(i, j + 1, k)] < 0) quad(vert[id(i - 1, j, k - 1)], vert[id(i, j, k - 1)], vert[id(i - 1, j, k)], vert[id(i, j, k)], s)
    if (s !== val[id(i, j, k + 1)] < 0) quad(vert[id(i - 1, j - 1, k)], vert[id(i, j - 1, k)], vert[id(i - 1, j, k)], vert[id(i, j, k)], !s)
  }
  // Normalen direkt aus dem Feld: glatter als aus den Dreiecken
  const nor = new Float32Array(pos.length)
  const h = 0.006
  const q = new Float64Array(10)
  for (let i = 0; i < pos.length; i += 3) {
    const [x, y, z] = [pos[i], pos[i + 1], pos[i + 2]]
    plane(x + h, y, q, 0); plane(x - h, y, q, 2); plane(x, y + h, q, 4); plane(x, y - h, q, 6); plane(x, y, q, 8)
    const a = solid(q[0], q[1], z) - solid(q[2], q[3], z), b = solid(q[4], q[5], z) - solid(q[6], q[7], z)
    const c = solid(q[8], q[9], z + h) - solid(q[8], q[9], z - h)
    const l = Math.hypot(a, b, c) || 1
    nor[i] = a / l; nor[i + 1] = b / l; nor[i + 2] = c / l
    // Punkt genau auf die Fläche schieben: glättet die Umrisse
    const off = solid(q[8], q[9], z)
    for (let m = 0; m < 3; m++) pos[i + m] -= nor[i + m] * off
  }
  const sdf = new Uint16Array(val.length)
  for (let i = 0; i < val.length; i++) sdf[i] = half(val[i])
  return { char, step, pos: new Float32Array(pos), nor, index: new Uint32Array(index), sdf, cells: [nx, ny, nz], half: [hx, hy, hz] }
}
