import * as S from './shaders'
import { compiled } from '../../lib/useScene'

const N = 6
const RED = 0, CORAL = 1, BONE = 2, BLUE = 3
const POUR = [RED, BONE, CORAL, BLUE]

export async function createFluid({ el, reduced, coarse, dpr }) {
  const canvas = document.createElement('canvas')
  canvas.className = 'cz-fluid-canvas'
  canvas.setAttribute('aria-hidden', 'true')
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' })
  if (!gl) throw new Error('WebGL2 fehlt')
  if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) throw new Error('Half-Float-Ziele fehlen')
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic')
  el.prepend(canvas)

  /* ---------- Programme ---------- */
  const shader = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s }
  const vert = shader(gl.VERTEX_SHADER, S.VERT)
  const build = (src) => {
    const p = gl.createProgram()
    const f = shader(gl.FRAGMENT_SHADER, src)
    gl.attachShader(p, vert); gl.attachShader(p, f); gl.linkProgram(p)
    return { p, f }
  }
  const raw = Object.fromEntries(['VELOCITY', 'CURL', 'VORTICITY', 'DIVERGENCE', 'PRESSURE', 'PROJECT', 'DYE', 'SEED', 'HEIGHT', 'BLUR', 'SHOW'].map((k) => [k, build(S[k])]))
  const pause = () => new Promise((r) => setTimeout(r))
  await compiled(gl, Object.values(raw).map((r) => r.p))
  const prog = {}
  for (const [k, { p, f }] of Object.entries(raw)) {
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { const log = gl.getShaderInfoLog(f) || gl.getProgramInfoLog(p); canvas.remove(); throw new Error(k + ': ' + log) }
    const u = {}
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS)
    for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name.replace('[0]', '')] = { at: gl.getUniformLocation(p, a.name), type: a.type } }
    prog[k] = { p, u }
  }
  gl.bindVertexArray(gl.createVertexArray())

  /* ---------- Ziele ---------- */
  let made = []
  const texture = (w, h, internal, format, type, data = null) => {
    const t = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, t)
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v)
    if (data) gl.texImage2D(gl.TEXTURE_2D, 0, internal, format, type, data)
    else gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, null)
    return t
  }
  const target = (w, h, count = 1) => {
    const fb = gl.createFramebuffer()
    const tex = Array.from({ length: count }, () => texture(w, h, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT))
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
    tex.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0))
    gl.drawBuffers(tex.map((_, i) => gl.COLOR_ATTACHMENT0 + i))
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('Half-Float-Ziel nicht nutzbar')
    gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT)
    const t = { fb, tex, w, h }
    made.push(t)
    return t
  }
  const pair = (...a) => { const d = { a: target(...a), b: target(...a), swap() { [d.a, d.b] = [d.b, d.a] } }; return d }
  const free = (list) => list.forEach((t) => { t.tex.forEach((x) => gl.deleteTexture(x)); if (t.fb) gl.deleteFramebuffer(t.fb) })

  const run = (name, out, uniforms) => {
    const { p, u } = prog[name]
    gl.useProgram(p)
    let unit = 0
    for (const k in uniforms) {
      const at = u[k]
      if (!at) continue
      const v = uniforms[k]
      if (at.type === gl.SAMPLER_2D) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v); gl.uniform1i(at.at, unit++) }
      else if (at.type === gl.FLOAT_VEC4) gl.uniform4fv(at.at, v)
      else if (at.type === gl.FLOAT_VEC2) gl.uniform2fv(at.at, v)
      else gl.uniform1f(at.at, v)
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, out ? out.fb : null)
    gl.viewport(0, 0, out ? out.w : canvas.width, out ? out.h : canvas.height)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  /* ---------- Schrift: Lage jedes Zeichens aus dem h2 ---------- */
  const title = el.querySelector('h2')
  const copy = el.querySelector('p')
  const paper = document.createElement('canvas')
  let ink = null // { text, bevel, halo }
  const layoutText = (w, h) => {
    const k = Math.min(dpr, 2048 / Math.max(w, h))
    const base = el.getBoundingClientRect()
    const cs = getComputedStyle(title)
    const size = parseFloat(cs.fontSize)
    const glyphs = []
    const walk = document.createTreeWalker(title, NodeFilter.SHOW_TEXT)
    const range = document.createRange()
    while (walk.nextNode()) {
      const node = walk.currentNode
      ;[...node.data].forEach((ch, i) => {
        if (!ch.trim()) return
        range.setStart(node, i); range.setEnd(node, i + 1)
        const r = range.getBoundingClientRect()
        glyphs.push([ch, r.left - base.left, r.top - base.top, r.height])
      })
    }
    const cr = copy.getBoundingClientRect()

    paper.width = Math.round(w * k); paper.height = Math.round(h * k)
    const c = paper.getContext('2d', { willReadFrequently: true })
    const upload = () => {
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
      const t = texture(0, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, paper)
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
      return t
    }
    const clear = () => { c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#000'; c.fillRect(0, 0, paper.width, paper.height); c.setTransform(k, 0, 0, k, 0, 0); c.fillStyle = '#fff' }
    clear()
    c.font = `600 ${size}px ${cs.fontFamily}`
    c.textBaseline = 'alphabetic'
    const fm = c.measureText('H')
    const up = fm.fontBoundingBoxAscent, down = fm.fontBoundingBoxDescent
    const write = () => glyphs.forEach(([ch, x, y, hh]) => c.fillText(ch, x, y + (hh - up - down) / 2 + up))
    write()
    const text = upload()
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    if (aniso) gl.texParameteri(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4)
    // Hof um die Schrift; Textzeile und Kopfzeile liegen fest und kommen in eigene Kanäle
    c.fillStyle = '#f0f'
    c.fillRect(cr.left - base.left - 8, cr.top - base.top - 6, Math.min(cr.width, copy.firstElementChild.offsetWidth || cr.width) + 16, cr.height + 12)
    for (const a of document.querySelectorAll('.cz-head a')) {
      const q = a.getBoundingClientRect()
      c.fillRect(q.left - base.left - 6, q.top - 4, q.width + 12, q.height + 8)
    }
    const wide = upload()

    const m = Math.min(w, h)
    const blur = (src, res, sigma) => {
      const bw = Math.round(w * res), bh = Math.round(h * res)
      const a = target(bw, bh), b = target(bw, bh)
      run('BLUR', a, { tex: src, dir: [sigma / w, 0] })
      run('BLUR', b, { tex: a.tex[0], dir: [0, sigma / h] })
      return b.tex[0]
    }
    ink = { text, bevel: blur(text, 0.75, size * 0.022), halo: blur(wide, 0.25, Math.max(m * 0.03, 14)) }
    made.push({ tex: [text, wide] })
  }

  /* ---------- Simulation ---------- */
  let W = 0, H = 0, asp = [1, 1], view = 1
  let vel, prs, crl, div, dye, hgt, wide
  const eSeg = new Float32Array(N * 4), eVel = new Float32Array(N * 4), eInk = new Float32Array(N * 4)
  let clock = 0
  const jacobi = coarse ? 14 : 22

  const emit = (i, ax, ay, bx, by, vx, vy, r, pull, color, inkR, pour) => {
    eSeg.set([ax, ay, bx, by], i * 4); eVel.set([vx, vy, r, pull], i * 4); eInk.set([color, inkR, pour, 0], i * 4)
  }
  const mute = (i) => { eVel[i * 4 + 2] = 0; eInk[i * 4 + 1] = 0 }

  // Drei langsame Rührer ziehen grosse Schlaufen und giessen dabei abwechselnd Farbe nach
  const path = (i, t) => {
    const s = [0.21, -0.17, 0.14][i], o = i * 2.1
    return [
      asp[0] * (0.5 + 0.46 * Math.sin(t * s * 1.0 + o) * (0.85 + 0.15 * Math.sin(t * 0.31 + o))),
      asp[1] * (0.5 + 0.45 * Math.cos(t * s * 1.37 + o * 1.7)),
    ]
  }
  const idle = (dt) => {
    for (let i = 0; i < 3; i++) {
      const [ax, ay] = path(i, clock), [bx, by] = path(i, clock + dt)
      const beat = clock * 0.22 + i * 0.37
      const on = Math.max(0, Math.sin(beat * Math.PI * 2)) ** 0.5
      const color = [[RED, CORAL, RED], [BLUE, BONE, BLUE], [BONE, RED, RED]][i][Math.floor(beat) % 3]
      emit(i, ax, ay, bx, by, ((bx - ax) / dt) * 1.5, ((by - ay) / dt) * 1.5, 0.11, 1 - Math.exp(-5 * dt), color, on * (color === BONE ? 0.028 : 0.05), 1 - Math.exp(-14 * dt))
    }
  }

  const step = (dt) => {
    clock += dt
    run('VELOCITY', vel.b, { tVel: vel.a.tex[0], asp, dt, eSeg, eVel, eInk }); vel.swap()
    run('CURL', crl, { tVel: vel.a.tex[0] })
    run('VORTICITY', vel.b, { tVel: vel.a.tex[0], tCurl: crl.tex[0], dt, eps: 1.2 }); vel.swap()
    run('DIVERGENCE', div, { tVel: vel.a.tex[0] })
    for (let i = 0; i < jacobi; i++) { run('PRESSURE', prs.b, { tP: prs.a.tex[0], tDiv: div.tex[0], keep: 1 }); prs.swap() }
    run('PROJECT', vel.b, { tP: prs.a.tex[0], tVel: vel.a.tex[0] }); vel.swap()
    run('DYE', dye.b, { tVel: vel.a.tex[0], tDye: dye.a.tex[0], tMap: dye.a.tex[1], tHalo: ink.halo, asp, dt, time: clock, crisp: 3.2, bias: 0.2, eSeg, eVel, eInk }); dye.swap()
  }

  const show = () => {
    run('HEIGHT', hgt.a, { tDye: dye.a.tex[0], tMap: dye.a.tex[1] })
    const s = 0.0042
    run('BLUR', hgt.b, { tex: hgt.a.tex[0], dir: [s / asp[0], 0] })
    run('BLUR', hgt.a, { tex: hgt.b.tex[0], dir: [0, s / asp[1]] })
    run('BLUR', wide.b, { tex: hgt.a.tex[0], dir: [0.02 / asp[0], 0] })
    run('BLUR', wide.a, { tex: wide.b.tex[0], dir: [0, 0.02 / asp[1]] })
    run('SHOW', null, { tDye: dye.a.tex[0], tMap: dye.a.tex[1], tH: hgt.a.tex[0], tWide: wide.a.tex[0], tText: ink.text, tBevel: ink.bevel, tHalo: ink.halo, asp })
  }

  const fit = () => {
    const cap = Math.sqrt((coarse ? 1.3e6 : 2.6e6) / (W * H))
    const k = Math.min(dpr, cap) * view
    canvas.width = Math.round(W * k); canvas.height = Math.round(H * k)
  }

  // Der Vorlauf kommt beim ersten Aufbau in Häppchen, damit das Scrollen davor nicht stockt
  const ahead = reduced ? 220 : coarse ? 50 : 90
  const resize = (w, h, runs = ahead) => {
    if (!w || !h || (w === W && h === H)) return
    W = w; H = h
    const m = Math.min(w, h)
    asp = [w / m, h / m]
    free(made); made = []
    fit()
    const grid = (n) => [Math.round(asp[0] * n), Math.round(asp[1] * n)]
    const sim = grid(coarse ? 112 : 176), fine = grid(coarse ? 440 : 760), mid = fine.map((x) => x >> 1), low = fine.map((x) => x >> 3)
    vel = pair(...sim); prs = pair(...sim); crl = target(...sim); div = target(...sim)
    dye = pair(...fine, 2); hgt = pair(...mid); wide = pair(...low)
    layoutText(w, h)
    // Vorlauf, damit schon das erste Bild lebt
    clock = 4
    run('SEED', dye.a, { asp, tHalo: ink.halo })
    warm(runs)
  }

  function warm(n) { for (let i = 0; i < n; i++) { idle(1 / 40); step(1 / 40) } }

  /* ---------- Zeiger und Finger ---------- */
  const hands = new Map()
  let strokes = 0
  const reach = (id, x, y) => {
    const r = canvas.getBoundingClientRect()
    const m = Math.min(r.width, r.height)
    const px = (x - r.left) / m, py = (r.bottom - y) / m
    let q = hands.get(id)
    if (!q) {
      if (hands.size >= N - 3) return
      const used = [...hands.values()].map((o) => o.slot)
      hands.set(id, (q = { slot: [3, 4, 5].find((s) => !used.includes(s)), x: px, y: py, vx: 0, vy: 0, color: POUR[strokes++ % 4], run: 0 }))
    }
    q.tx = px; q.ty = py
  }
  const onMouse = (e) => { if (e.pointerType !== 'touch') reach('mouse', e.clientX, e.clientY) }
  const onLeave = (e) => { if (e.pointerType !== 'touch') drop('mouse') }
  const drop = (id) => { const q = hands.get(id); if (q) { mute(q.slot); hands.delete(id) } }
  // Berührungen passiv: Rühren funktioniert, während die Seite weiter scrollt
  const onTouch = (e) => { for (const t of e.changedTouches) reach(t.identifier, t.clientX, t.clientY) }
  const onTouchEnd = (e) => { for (const t of e.changedTouches) drop(t.identifier) }
  const listen = [['pointermove', onMouse], ['pointerleave', onLeave], ['touchstart', onTouch], ['touchmove', onTouch], ['touchend', onTouchEnd], ['touchcancel', onTouchEnd]]
  if (!reduced) listen.forEach(([n, f]) => el.addEventListener(n, f, { passive: true }))

  const stir = (dt) => {
    for (const q of hands.values()) {
      const f = 1 - Math.exp(-22 * dt)
      const nx = q.x + (q.tx - q.x) * f, ny = q.y + (q.ty - q.y) * f
      let vx = (nx - q.x) / dt, vy = (ny - q.y) / dt
      const sp = Math.hypot(vx, vy), lim = Math.min(1, 2.6 / (sp || 1))
      vx *= lim; vy *= lim
      q.run += Math.hypot(nx - q.x, ny - q.y)
      if (q.run > 1.6) { q.run = 0; q.color = POUR[strokes++ % 4] }
      const go = Math.min(1, sp / 0.5)
      emit(q.slot, q.x, q.y, nx, ny, vx, vy, 0.085, go * (1 - Math.exp(-26 * dt)), q.color, sp > 0.05 ? 0.012 + 0.03 * go : 0, go * (1 - Math.exp(-30 * dt)))
      q.x = nx; q.y = ny
    }
  }

  let lost = false
  canvas.addEventListener('webglcontextlost', () => { lost = true })

  await document.fonts?.load(`600 100px ${getComputedStyle(title).fontFamily}`, 'Rühen Sium.').catch(() => {})

  /* Auflösung senken, wenn das Gerät nicht nachkommt. Hilft es nicht, ist die Bildrate
     von aussen begrenzt (z. B. Stromsparmodus): dann zurück zur vollen Schärfe. */
  let count = 0, sum = 0, before = 0, settled = false
  const adapt = (dt) => {
    if (settled) return
    sum += dt
    if (++count < 45) return
    const mean = sum / count
    count = 0; sum = 0
    if (before && mean > before * 0.88) { view = Math.min(1, view / 0.75); settled = true; fit(); return }
    if (mean < 0.021 || view < 0.5) { before = 0; return }
    before = mean; view *= 0.75; fit()
  }
  await pause()
  resize(el.clientWidth, el.clientHeight, 0)
  if (vel) for (let i = 0; i < ahead; i += 3) { await new Promise((r) => requestAnimationFrame(r)); warm(3) }
  return {
    resize: (w, h) => resize(w, h),
    frame(t, dt) {
      if (lost) throw new Error('Grafikkontext verloren')
      if (!vel) return
      if (!reduced && dt > 0) {
        const d = Math.min(Math.max(dt, 1 / 144), 1 / 30)
        idle(d); stir(d); step(d)
        adapt(dt)
      }
      show()
    },
    destroy() {
      listen.forEach(([n, f]) => el.removeEventListener(n, f))
      free(made)
      gl.getExtension('WEBGL_lose_context')?.loseContext()
      canvas.remove()
    },
  }
}
