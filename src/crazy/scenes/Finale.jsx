import { useRef } from 'react'
import { Link } from 'react-router-dom'
import { useScene, clamp } from '../lib/useScene'

/* Die drei Linien des Logos als gespannte Saiten: Sie laufen quer über den ganzen Bildschirm,
   falten sich zum Z und schwingen, wenn man sie anzupft (Wellengleichung entlang der Linie). */
async function strings({ el, reduced }) {
  const dpr = Math.min(window.devicePixelRatio || 1, 3) // nur drei Linien: volle Schärfe kostet fast nichts
  const canvas = document.createElement('canvas')
  canvas.setAttribute('aria-hidden', 'true')
  el.prepend(canvas)
  const g = canvas.getContext('2d')
  let W = 0, H = 0, lines = [], width = 10, drawn = reduced ? 1 : 0, idle = 1

  const route = (box, off) => {
    // Eckpunkte des Z mit parallelem Versatz; die Aussenkante bekommt je einen Bogen, wie im Logo
    const { x0, x1, y0, y1 } = box
    const L = Math.hypot(x1 - x0, y1 - y0), nx = (y1 - y0) / L, ny = (x1 - x0) / L
    const slope = (x1 - x0) / (y1 - y0)
    const pts = []
    const a = Math.abs(off)
    const inner = (cx, cy, s) => { const x = cx + s * a * nx, y = cy + s * a * ny; pts.push([x + (y - (cy - s * a)) * slope, cy - s * a]) }
    const round = (cx, cy, s) => { // s=1: obere rechte Ecke, s=-1: untere linke
      const from = -Math.PI / 2, to = Math.atan2(ny, nx)
      for (let i = 0; i <= 22; i++) { const t = from + ((to - from) * i) / 22; pts.push([cx + s * a * Math.cos(t), cy + s * a * Math.sin(t)]) }
    }
    const back = (arr) => { const n = pts.length; arr(); const part = pts.splice(n).reverse(); pts.push(...part) }
    pts.push([-60, y0 - off])
    if (off > 0) round(x1, y0, 1); else if (off < 0) inner(x1, y0, -1); else pts.push([x1, y0])
    if (off > 0) inner(x0, y1, 1); else if (off < 0) back(() => round(x0, y1, -1)); else pts.push([x0, y1])
    pts.push([W + 60, y1 - off])
    return pts
  }
  const sample = (pts, step) => {
    const out = []
    let carry = 0
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1], [bx, by] = pts[i]
      const len = Math.hypot(bx - ax, by - ay)
      if (len < 0.01) continue
      for (; carry < len; carry += step) out.push([ax + ((bx - ax) * carry) / len, ay + ((by - ay) * carry) / len, -(by - ay) / len, (bx - ax) / len])
      carry -= len
    }
    // Richtungen über die Ecken hinweg mitteln, sonst reisst die Schwingung dort eine Spitze auf
    const R = 5
    const soft = out.map((_, i) => {
      let x = 0, y = 0
      for (let k = Math.max(0, i - R); k <= Math.min(out.length - 1, i + R); k++) { x += out[k][2]; y += out[k][3] }
      const l = Math.hypot(x, y) || 1
      return [x / l, y / l]
    })
    out.forEach((q, i) => { q[2] = soft[i][0]; q[3] = soft[i][1] })
    return out
  }
  const last = { x: null, y: null }
  const pluck = (e) => {
    const r = canvas.getBoundingClientRect()
    const x = e.clientX - r.left, y = e.clientY - r.top
    const vx = last.x === null ? 0 : clamp(x - last.x, -50, 50), vy = last.y === null ? 0 : clamp(y - last.y, -50, 50)
    last.x = x; last.y = y
    const reach = Math.max(38, H * 0.06)
    for (const l of lines) for (let i = 1; i < l.p.length - 1; i++) {
      const q = l.p[i], dx = q[0] - x, dy = q[1] - y, d2 = dx * dx + dy * dy
      if (d2 < reach * reach * 5) l.v[i] += (vx * q[2] + vy * q[3]) * Math.exp(-d2 / (reach * reach)) * 15
    }
    if (Math.abs(vx) + Math.abs(vy) > 2) idle = 0
  }
  const leave = () => { last.x = last.y = null }
  const host = el.parentElement
  if (!reduced) { host.addEventListener('pointermove', pluck, { passive: true }); host.addEventListener('pointerdown', pluck, { passive: true }); host.addEventListener('pointerleave', leave); host.addEventListener('pointerup', (e) => e.pointerType !== 'mouse' && leave()) }

  return {
    resize(w, h) {
      W = w; H = h
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr)
      const beside = h < 500 && w < window.innerWidth * 0.7 // Telefon quer, siehe CSS
      const portrait = !beside && w / h < 0.9
      // Hochformat: Das Zeichen nimmt genau den Platz zwischen Kopfzeile und Titel (1.07 = Höhe samt Linienstärke)
      const free = host.querySelector('.cz-finale-copy').offsetTop - 72 - 28
      const s = portrait ? Math.min(w * 0.74, free / 1.07) : beside ? Math.min(w * 0.74, (h - 136) / 1.07) : Math.min(h * 0.7, w * 0.42)
      const cx = portrait || beside ? w / 2 : w * 0.73, cy = portrait ? 72 + free / 2 : beside ? 8 + h / 2 : h * 0.49
      width = s * 0.086
      const box = { x0: cx - s * 0.3, x1: cx + s * 0.3, y0: cy - s * 0.32, y1: cy + s * 0.32 }
      lines = [1, 0, -1].map((k) => { const p = sample(route(box, k * width * 2), 7); return { p, u: new Float32Array(p.length), v: new Float32Array(p.length) } })
    },
    frame(t, dt) {
      // Erst zeichnen, wenn man es auch sieht
      if (!reduced && !drawn && host.getBoundingClientRect().top > window.innerHeight * 0.55) return
      drawn = reduced ? 1 : Math.min(1, drawn + dt / 1.9)
      idle += dt
      if (!reduced && drawn === 1 && idle > 2.6) {
        const l = lines[Math.floor((t * 7.3) % 3)], c = Math.floor(l.p.length * (0.2 + 0.6 * ((t * 0.37) % 1)))
        for (let i = -12; i <= 12; i++) if (l.v[c + i] !== undefined) l.v[c + i] += 260 * Math.exp((-i * i) / 40)
        idle = 0
      }
      // Kleine feste Schritte: grössere würden bei tiefer Bildrate aufschaukeln
      const steps = Math.max(1, Math.ceil(dt / 0.0045)), h = dt / steps
      if (!reduced) for (const { u, v } of lines) for (let k = 0; k < steps; k++) {
        for (let i = 1; i < u.length - 1; i++) v[i] += ((u[i - 1] + u[i + 1] - 2 * u[i]) * 9000 - u[i] * 60 - v[i] * 1.9) * h
        for (let i = 1; i < u.length - 1; i++) u[i] = clamp(u[i] + v[i] * h, -width * 1.6, width * 1.6)
      }
      g.setTransform(dpr, 0, 0, dpr, 0, 0)
      g.clearRect(0, 0, W, H)
      g.lineWidth = width; g.lineJoin = 'round'; g.strokeStyle = '#fff'
      lines.forEach(({ p, u }, n) => {
        const e = clamp(drawn * 1.25 - n * 0.12)
        const to = Math.ceil(p.length * (1 - Math.pow(1 - e, 3)))
        g.beginPath()
        for (let i = 0; i < to; i++) { const q = p[i], x = q[0] + q[2] * u[i], y = q[1] + q[3] * u[i]; if (i) g.lineTo(x, y); else g.moveTo(x, y) }
        g.stroke()
      })
    },
    destroy() {
      host.removeEventListener('pointermove', pluck); host.removeEventListener('pointerdown', pluck); host.removeEventListener('pointerleave', leave)
      canvas.remove()
    },
  }
}

export default function Finale() {
  const stage = useRef(null)
  useScene(stage, strings)
  return (
    <section className="cz-finale" id="finale" data-tone="light">
      <div ref={stage} className="cz-finale-stage" />
      <div className="cz-finale-copy cz-pad">
        <h2 className="cz-title cz-rise">Und Ihre Webseite?</h2>
        <p className="cz-text cz-rise" style={{ '--i': 1 }}>Sie bekommt genau so viel davon, wie Ihrem Geschäft hilft. Oft reicht ein einziger guter Moment.</p>
        <div className="cz-finale-actions cz-rise" style={{ '--i': 2 }}>
          <a href="/#contact" className="cz-finale-main">Erstgespräch anfragen</a>
          <Link to="/" className="cz-finale-side">Zur normalen Seite</Link>
        </div>
      </div>
      <p className="cz-finale-legal cz-pad"><span>Zurio, Winterthur</span><span><Link to="/impressum">Impressum</Link><Link to="/datenschutz">Datenschutz</Link></span></p>
    </section>
  )
}
