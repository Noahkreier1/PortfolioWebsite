import { clamp, damp, mix, smooth, trackProgress } from '../../lib/useScene'
import { BOX, ITEM, LAYERS, PAGE } from './layout'

const RAD = Math.PI / 180
const N = LAYERS.length
/* Weicher Lauf mit leichtem Überschwingen am Ende */
const swing = (x) => { const t = smooth(0, 1, x) - 1; return 1 + 1.9 * t * t * t + 0.9 * t * t }
const lerpAll = (a, b, t) => a.map((v, i) => mix(v, b[i], t))

export function createExploded({ el, reduced, coarse }) {
  const track = el.parentElement
  const $ = (s) => el.querySelector(s)
  const $$ = (s) => [...el.querySelectorAll(s)]
  const model = $('.cz-exploded-model')
  const rear = $('[data-back]')
  const planes = $$('[data-plane]')
  const shadows = $$('[data-shadow]').map((node) => ({ node, n: +node.dataset.shadow }))
  const pages = $$('[data-page]')
  const boxes = $$('[data-box]').map((node) => ({ node, k: node.dataset.box }))
  const insides = $$('[data-inside]')
  const items = $$('[data-item]').map((node) => ({ node, k: node.dataset.item }))
  const panes = $$('.cz-exploded-pane')
  const [wide, slim] = $$('[data-grid]')
  const raster = $('.cz-exploded-raster')
  const light = $('.cz-exploded-light')
  const trail = $('[data-trail]')
  const cursor = $('[data-cursor]')
  const ring = $('[data-ring]')
  const press = $('[data-press]')
  const axes = $$('[data-axis]')
  const leaders = $$('[data-leader]').map((g) => ({ g, line: g.firstChild, dot: g.lastChild }))
  const labels = $$('.cz-exploded-labels span')
  const copy = $('.cz-exploded-copy')
  const end = $('.cz-exploded-end')

  let w = 1, h = 1, tall = false, unit = 1, persp = 2000
  let start = 'd', flat, iso, phone, gap = 260
  let prog = null, vel = 0, morphed = -1
  let hit = 0, hitV = 0, closedBefore = true
  let px = 0, py = 0, tx = 0, ty = 0
  let labelW = [], labelY = 116

  /* Dieselbe Abbildung wie im CSS: translate, scale, rotateX, rotateY, rotateZ, dann Perspektive */
  const project = (x, y, z, c) => {
    const s = c.s * unit
    x *= s; y *= s; z *= s
    const ca = Math.cos(c.a * RAD), sa = Math.sin(c.a * RAD)
    const cb = Math.cos(c.b * RAD), sb = Math.sin(c.b * RAD)
    const cc = Math.cos(c.c * RAD), sc = Math.sin(c.c * RAD)
    const x1 = x * cc - y * sc, y1 = x * sc + y * cc
    const x2 = x1 * cb + z * sb, z2 = -x1 * sb + z * cb
    const y3 = y1 * ca - z2 * sa, z3 = y1 * sa + z2 * ca
    const f = persp / (persp - z3)
    return [w / 2 + (x2 + c.x) * f, h / 2 + (y3 + c.y) * f]
  }
  /* Massstab und Lage so, dass das offene Modell samt Schwenk in den Rahmen passt */
  const fit = (pose, [W, H], [l, t, r, b]) => {
    const c = { ...pose, s: 0.6, x: 0, y: 0 }
    const D = ((N - 1) * gap) / 2
    for (let n = 0; n < 14; n++) {
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9
      for (const X of [-W / 2, W / 2]) for (const Y of [-H / 2, H / 2]) for (const Z of [-D, D]) {
        const [a, e] = project(X, Y, Z, c)
        x0 = Math.min(x0, a); x1 = Math.max(x1, a); y0 = Math.min(y0, e); y1 = Math.max(y1, e)
      }
      c.s *= Math.min((r - l) / (x1 - x0), (b - t) / (y1 - y0))
      c.x += (l + r - x0 - x1) / 2; c.y += (t + b - y0 - y1) / 2
    }
    return c
  }

  const applyMorph = (m) => {
    if (Math.abs(m - morphed) < 0.0004) return
    morphed = m
    const U = unit
    const [W, H] = lerpAll(PAGE[start], PAGE.m, m)
    for (const p of pages) p.style.transform = `translate(${-W / 2 * U}px, ${-H / 2 * U}px)`
    const now = {}
    for (const k in BOX) now[k] = lerpAll(BOX[k][start], BOX[k].m, m)
    for (const { node, k } of boxes) {
      const [x, y, bw, bh, r] = now[k], s = node.style
      s.transform = `translate(${x * U}px, ${y * U}px)`
      s.width = `${bw * U}px`; s.height = `${bh * U}px`; s.borderRadius = `${r * U}px`
    }
    for (const n of insides) n.style.transform = `translate(${-now.inner[0] * U}px, ${-now.inner[1] * U}px)`
    items.forEach(({ node, k }) => {
      const [x, y, s, o] = lerpAll(ITEM[k][start], ITEM[k].m, m)
      node.style.transform = `translate(${x * U}px, ${y * U}px) scale(${s})`
      node.style.opacity = o
    })
    wide.style.opacity = 1 - m; slim.style.opacity = m
  }

  const onMove = (e) => {
    if (e.pointerType === 'touch') return
    tx = (e.clientX / window.innerWidth) * 2 - 1
    ty = (e.clientY / window.innerHeight) * 2 - 1
  }
  window.addEventListener('pointermove', onMove, { passive: true })

  return {
    enter() { prog = null; vel = 0 },
    resize(W, H) {
      w = W; h = H
      tall = w / h < 0.95
      start = tall ? 't' : 'd'
      persp = Math.max(1500, w * 1.7)
      const pad = Math.max(24, w * 0.04)
      const [pw, ph] = PAGE[start]
      const copyEnd = copy.offsetTop + copy.offsetHeight
      const top = copyEnd + (tall ? 30 : 34)
      const room = h - top - (tall ? 28 : 34)
      const flatU = Math.min((w - pad * 2) / (pw + 16), room / (ph + 16))
      const short = h < 520
      labelY = short ? 88 : 116
      const endTop = 76 + Math.min(w * 0.4, h * 0.22) * 0.89 // Unterkante von «Sitzt.» im Hochformat
      const phoneU = Math.min((h - (tall ? endTop + 47 : short ? 96 : 150)) / 922, (w * 0.74) / 442)
      // Gerechnet wird in der grössten vorkommenden Grösse, damit nichts hochskaliert und unscharf wird
      unit = Math.max(flatU, phoneU)
      model.style.setProperty('--u', `${unit}px`)
      flat = { a: 0, b: 0, c: 0, s: flatU / unit, x: 0, y: top + room / 2 - h / 2 }
      const labelRoom = tall ? 98 : 0
      const box = reduced
        ? [pad, copyEnd + (tall ? 24 : 92), w - pad - labelRoom, h - 30]
        : tall ? [18, 96, w - 18 - labelRoom, h - 44] : [pad * 1.5, short ? 122 : 176, w - pad * 1.5, h - (short ? 14 : 40)]
      const pose = tall ? { a: 51, b: 0, c: -36 } : { a: -17, b: 54, c: 0 }
      gap = 300
      iso = fit(pose, PAGE[start], box)
      if (tall) {
        // Hochformat: so weit auseinanderziehen, bis auch die Höhe genutzt ist
        for (let g = 320, s0 = iso.s; g <= 620; g += 20) {
          const before = gap
          gap = g
          const next = fit(pose, PAGE[start], box)
          if (next.s < s0 * 0.93) { gap = before; break }
          iso = next
        }
      }
      phone = { a: 0, b: 360, c: 0, s: phoneU / unit, x: tall ? 0 : w * 0.23, y: tall ? (endTop - 47) / 2 : 26 }
      labelW = labels.map((l) => l.offsetWidth)
      morphed = -1
    },
    frame(t, dt) {
      const target = reduced ? 0.48 : trackProgress(track, el)
      if (prog === null || reduced) prog = target
      // Schwerer Lauf: kritisch gedämpfte Feder hinter dem Scrollen her
      const k = coarse ? 7.5 : 15, steps = 4
      for (let i = 0; i < steps; i++) {
        const d = dt / steps
        // Höchsttempo: Auch bei einem schnellen Wisch bleibt jede Schicht erkennbar
        vel = clamp(vel + ((target - prog) * k * k - 2 * k * vel) * d, coarse ? -0.46 : -0.64, coarse ? 0.46 : 0.64)
        prog += vel * d
      }
      const p = prog
      const still = reduced ? 0 : 1
      px = damp(px, tx * still, 3, dt); py = damp(py, ty * still, 3, dt)

      const open = smooth(0.06, 0.34, p) * (1 - smooth(0.68, 0.9, p))
      const go = smooth(0.05, 0.36, p)
      const back = swing(clamp((p - 0.62) / 0.29))
      const morph = smooth(0.64, 0.82, p)
      applyMorph(morph)

      // Aufprall, wenn die letzte Schicht einrastet
      const closed = p > 0.892
      if (closed && !closedBefore && vel > 0) hitV += clamp(vel * 44, 4, 14)
      closedBefore = closed
      for (let i = 0; i < 2; i++) { hitV += (-260 * hit - 15 * hitV) * dt / 2; hit += hitV * dt / 2 }

      // Kamera
      const idle = still * (1 - 0.5 * back)
      const drift = (p - 0.48) * 34 * go * (1 - clamp(back))
      const c = {}
      for (const key of ['a', 'b', 'c', 's', 'x', 'y']) c[key] = mix(mix(flat[key], iso[key], go), phone[key], back)
      if (tall) c.c += drift; else c.b += drift
      const lean = mix(5, 7, open)
      c.a += -py * lean + Math.sin(t * 0.7) * 0.9 * idle
      c.b += px * lean * (tall ? 0.6 : 1) + Math.sin(t * 0.5 + 1) * 1.6 * idle
      // Beim Öffnen und Drehen etwas zurücktreten, damit nichts aus dem Bild läuft
      c.s *= 1 - 0.15 * Math.sin(go * Math.PI) - (tall ? 0.36 : 0.2) * Math.sin(clamp((p - 0.61) / 0.29) * Math.PI) - hit * 0.16
      c.y += Math.sin(t * 0.9) * 5 * idle + hit * 46
      c.a -= hit * 14
      model.style.transform = `translate3d(${c.x}px, ${c.y}px, 0) scale3d(${c.s}, ${c.s}, ${c.s}) rotateX(${c.a}deg) rotateY(${c.b}deg) rotateZ(${c.c}deg)`

      // Abstände: vorn löst sich zuerst, hinten rastet zuerst ein
      const span = gap * (1 - (tall ? 0.72 : 0.5) * smooth(0.59, 0.69, p))
      const z = [0]
      const o = [1]
      for (let i = 1; i < N; i++) {
        const a = (N - 1 - i) * 0.017, b = (i - 1) * 0.014
        o[i] = smooth(0.06 + a, 0.22 + a, p) * (1 - Math.pow(clamp((p - 0.7 - b) / 0.108), 3)) + Math.abs(hit) * 0.16
        z[i] = z[i - 1] + 1.2 + span * o[i]
      }
      const mid = z[N - 1] / 2
      for (let i = 0; i < N; i++) { z[i] -= mid; planes[i].style.transform = `translate3d(0, 0, ${z[i] * unit}px)` }
      rear.style.transform = `translate3d(0, 0, ${(z[0] - 2) * unit}px) rotateY(180deg)`
      for (const { node, n } of shadows) {
        if (n === 0) {
          const off = 16 + 26 * open
          node.style.transform = `translate3d(${off * unit}px, ${off * 1.5 * unit}px, ${(z[0] - 4) * unit}px)`
          node.style.opacity = 1 - 0.35 * open - clamp(hit) * 0.3
        } else {
          // Bilder werfen auf die Farbfläche, darüber jede Schicht auf die nächste
          const g = span * o[n]
          node.style.transform = `translate3d(${g * 0.07 * unit}px, ${g * 0.12 * unit}px, ${(z[n - 1] + 0.6) * unit}px)`
          node.style.opacity = clamp(o[n] * 1.4)
        }
      }
      const seen = clamp(open * 1.6)
      for (const n of panes) n.style.opacity = seen
      raster.style.opacity = seen
      light.style.opacity = 0.34 + 0.66 * seen
      trail.style.opacity = seen

      // Mauszeiger: fährt zum Knopf, klickt, fährt weg
      const cyc = reduced ? 0.4 : (t % 6) / 6
      const near = smooth(0.08, 0.34, cyc) * (1 - smooth(0.62, 0.92, cyc))
      const click = smooth(0.38, 0.42, cyc) * (1 - smooth(0.44, 0.52, cyc))
      const [ox, oy, os] = lerpAll(ITEM.order[start], ITEM.order.m, morph)
      const [W, H] = lerpAll(PAGE[start], PAGE.m, morph)
      const cxp = mix(W * 0.8, ox + 196 * os, near), cyp = mix(H * 0.3, oy + 34 * os, near) + Math.sin(near * Math.PI) * 60
      cursor.style.transform = `translate(${cxp * unit}px, ${cyp * unit}px) scale(${(tall ? 1.35 : 1) * (1 + 0.5 * seen) * (1 - click * 0.14)})`
      cursor.style.opacity = 1 - morph
      const wave = reduced ? 0.5 : clamp((cyc - 0.41) / 0.16)
      ring.style.transform = `scale(${0.2 + wave})`
      ring.style.opacity = wave > 0 && wave < 1 ? 1 - wave : 0
      press.style.transform = `scale(${1 - click * 0.06})`

      // Beschriftung auf dem Bildschirm, immer waagrecht
      const [hw, hh] = [W / 2, H / 2]
      let last = tall ? 1e9 : -1e9
      for (let i = 0; i < N; i++) {
        const on = smooth(0.25, 0.33, p - i * 0.004) * (1 - smooth(0.61, 0.65, p))
        const { g, line, dot } = leaders[i]
        g.style.opacity = labels[i].style.opacity = on
        if (!on) continue
        const [ax, ay] = tall ? project(hw, hh * 0.86, z[i], c) : project(-hw * 0.94, -hh, z[i], c)
        let lx, ly
        if (tall) {
          lx = w - 18 - 82
          ly = Math.min(ay, last - 24); last = ly
          line.setAttribute('x2', mix(ax, lx - 8, on)); line.setAttribute('y2', mix(ay, ly, on))
          labels[i].style.transform = `translate(${lx}px, ${ly}px) translateY(-50%)`
        } else {
          lx = Math.max(ax, last + (h < 520 ? 13 : 26)); last = lx + labelW[i]
          ly = reduced ? copy.offsetTop + copy.offsetHeight + 40 : labelY
          line.setAttribute('x2', mix(ax, lx, on)); line.setAttribute('y2', mix(ay, ly + 16, on))
          labels[i].style.transform = `translate(${lx}px, ${ly}px) translateY(-50%)`
        }
        line.setAttribute('x1', ax); line.setAttribute('y1', ay)
        dot.setAttribute('cx', ax); dot.setAttribute('cy', ay)
      }
      // Montageachsen durch die vier Ecken
      axes.forEach((line, i) => {
        line.style.opacity = seen * (1 - smooth(0.61, 0.66, p))
        const X = i % 2 ? hw : -hw, Y = i > 1 ? hh : -hh
        const A = project(X, Y, z[0], c), B = project(X, Y, z[N - 1], c)
        line.setAttribute('x1', A[0]); line.setAttribute('y1', A[1]); line.setAttribute('x2', B[0]); line.setAttribute('y2', B[1])
      })

      const away = reduced ? 0 : smooth(0.05, 0.14, p)
      copy.style.opacity = 1 - away
      copy.style.transform = `translate3d(0, ${-away * 60}px, 0)`
      copy.style.visibility = away === 1 ? 'hidden' : 'visible'
      const land = smooth(0.85, 0.9, p)
      end.style.opacity = reduced ? 0 : land
      end.style.transform = `translate3d(0, ${hit * 60}px, 0) scale(${mix(1.25, 1, land) + hit * 0.1})`
    },
    destroy() {
      window.removeEventListener('pointermove', onMove)
      model.style.removeProperty('--u')
    },
  }
}
