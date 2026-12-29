import { trackProgress, clamp, smooth, mix, damp, compiled } from '../../lib/useScene'
import { CAM, SIZE, chaos, mountains, mark, site, align } from './shapes'

const VERT = `#version 300 es
precision highp float;
layout(location=0) in vec4 aPos;
layout(location=1) in vec4 aCol;
layout(location=2) in vec4 bPos;
layout(location=3) in vec4 bCol;
layout(location=4) in vec3 aNext;
layout(location=5) in vec4 aSeed;
uniform mat3 uA, uB, uCam;
uniform vec4 uView;      // Seitenverhältnis, Abstand, Versatz x, y
uniform float uSeg, uF, uTime, uFlow, uPx, uAmp;
uniform sampler2D uPush;
out vec3 vCol;
out float vSoft;

// Divergenzfreie Strömung aus Sinuswellen, günstiger Ersatz für Curl-Noise
vec3 curl(vec3 p) {
  vec3 q = p * 1.9;
  vec3 a = vec3(cos(q.y + uTime * .31) - sin(q.z * 1.3), cos(q.z + uTime * .27) - sin(q.x * 1.2), cos(q.x - uTime * .23) - sin(q.y * 1.4));
  q = p.zxy * 4.3 + a * .9;
  return a * .62 + .38 * vec3(cos(q.y) - sin(q.z), cos(q.z) - sin(q.x), cos(q.x) - sin(q.y));
}
void main() {
  vec3 A = aPos.xyz, B = bPos.xyz;
  if (uSeg < .5) A = mix(A, aNext, uFlow);
  // Nebel und Sterne im Gebirge leben leise weiter
  vec3 drift = vec3(sin(uTime * .12 + aSeed.x * 6.28), .25 * sin(uTime * .2 + aSeed.y * 6.28), 0.) * .02;
  if (uSeg < .5) B += drift * step(.93, aSeed.z);
  else if (uSeg < 1.5) A += drift * step(.93, aSeed.z);
  A = uA * A; B = uB * B;

  // Verzögerung je Punkt: Die neue Form baut sich in ihrer eigenen Richtung auf
  float d = clamp(bPos.w * .9 + aSeed.w * .1, 0., 1.);
  float t = clamp((uF * 1.55 - d * .55), 0., 1.);
  float e = t * t * t * (t * (t * 6. - 15.) + 10.);
  vec3 p = mix(A, B, e);
  float storm = pow(4. * t * (1. - t), 1.3);
  p += curl(p + aSeed.xyz * .05) * storm * uAmp * (.8 + .35 * aSeed.x * aSeed.x);
  p.z += storm * uAmp * .5 * (aSeed.y * aSeed.z - .2);
  p += curl(p * .8 + 3.) * .004;

  vec3 v = uCam * p;
  float w = uView.y - v.z;
  vec2 ndc = vec2(v.x / uView.x, v.y) * ${CAM.toFixed(1)} / w + uView.zw;
  vec2 push = texture(uPush, ndc * .5 + .5).xy * (.45 + .95 * aSeed.x);
  ndc += push * vec2(1. / uView.x, 1.);
  float kick = min(length(push) * 3., 1.);

  float near = ${CAM.toFixed(1)} / w;
  float size = mix(aCol.a, bCol.a, e) * ${SIZE.toFixed(1)} * near;
  size *= 1. + storm * .5 * aSeed.z + kick * .7;
  float px = size * uPx * 1.2;
  float dim = clamp(px / 1.6, .25, 1.);
  vCol = mix(aCol.rgb, bCol.rgb, e);
  vCol = mix(vCol, vec3(.78, .95, .97), storm * .22 * aSeed.y);
  // Tiefe: hinten dunkler, vorne heller. Beim Gebirge steckt der Dunst schon in der Farbe.
  float flat_ = uSeg < .5 ? e : (uSeg < 1.5 ? 1. - e : e);
  vCol *= mix(clamp(.25 + .78 * smoothstep(.5, 1.02, near), .25, 1.1), 1., flat_);
  float tw = .5 + .5 * sin(uTime * (1. + aSeed.y * 2.) + aSeed.x * 40.);
  vCol *= dim * (1.18 + .22 * tw * step(.8, aSeed.z) + kick * .5);
  vSoft = 1.2 / max(px, 1.6);
  gl_PointSize = w < .15 ? 0. : clamp(px, 1.6, 34. * uPx);
  gl_Position = w < .15 ? vec4(2., 2., 2., 1.) : vec4(ndc * w, (w - 2.) * .1 * w, w);
}`
const FRAG = `#version 300 es
precision mediump float;
in vec3 vCol;
in float vSoft;
out vec4 o;
void main() {
  float r = length(gl_PointCoord - .5);
  float a = 1. - smoothstep(.5 - vSoft, .5, r);
  if (a < .1) discard;
  o = vec4(vCol, a);
}`
/* Himmel: dunkles Petrol, beim Gebirge wird der Horizont heller */
const SKY_V = `#version 300 es
out vec2 uv;
void main() { uv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(uv * 2. - 1., .999, 1.); }`
const SKY_F = `#version 300 es
precision highp float;
in vec2 uv;
uniform float uDawn, uHorizon;
out vec4 o;
void main() {
  vec3 c = mix(vec3(.016, .098, .125), vec3(.008, .055, .075), smoothstep(0., 1., uv.y));
  float h = uv.y - uHorizon;
  c += vec3(.02, .115, .135) * uDawn * exp(-h * h * (h > 0. ? 9. : 30.));
  c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 255.;
  o = vec4(c, 1.);
}`

/* Abschnitte des Scrollwegs, in denen sich die Form verwandelt; passend zu den Textwechseln im CSS */
const MORPH = [[0.05, 0.28], [0.385, 0.615], [0.72, 0.95]]
const GW = 72, GH = 44 // Raster für das Wegschieben

function link(gl, vs, fs) {
  const p = gl.createProgram()
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(type)
    gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s)
  }
  gl.linkProgram(p)
  return p
}
function program(gl, p) {
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(p) + gl.getAttachedShaders(p).map((s) => gl.getShaderInfoLog(s)).join('\n'))
  }
  const u = {}
  for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) {
    const { name } = gl.getActiveUniform(p, i)
    u[name] = gl.getUniformLocation(p, name)
  }
  return { p, u }
}
/* Drehung um y, x, z und Grösse, spaltenweise */
function turn(out, ry, rx, rz, s) {
  const cy = Math.cos(ry), sy = Math.sin(ry), cx = Math.cos(rx), sx = Math.sin(rx), cz = Math.cos(rz), sz = Math.sin(rz)
  // Rx * Ry * Rz
  out[0] = s * cy * cz; out[1] = s * (sx * sy * cz + cx * sz); out[2] = s * (-cx * sy * cz + sx * sz)
  out[3] = s * -cy * sz; out[4] = s * (-sx * sy * sz + cx * cz); out[5] = s * (cx * sy * sz + sx * cz)
  out[6] = s * sy; out[7] = s * -sx * cy; out[8] = s * cx * cy
  return out
}
/* Nur in den Lücken zwischen den Bildern rechnen; Safari kennt das nicht und bekommt kleinere Häppchen */
const idle = typeof window !== 'undefined' && window.requestIdleCallback
const pause = () => new Promise((r) => (idle ? idle((d) => r(Math.max(3, Math.min(12, d.timeRemaining()))), { timeout: 60 }) : setTimeout(() => r(3), 4)))

export async function createParticles({ el, track, steps, reduced, coarse, dpr }) {
  const canvas = document.createElement('canvas')
  canvas.className = 'cz-particles-canvas'
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' })
  if (!gl) throw new Error('WebGL2 fehlt')
  const lose = () => { gl.getExtension('WEBGL_lose_context')?.loseContext(); canvas.remove() }
  let dead = false

  let main, sky
  const raw = [link(gl, VERT, FRAG), link(gl, SKY_V, SKY_F)]
  await compiled(gl, raw)
  try { [main, sky] = raw.map((p) => program(gl, p)) } catch (err) { lose(); throw err }

  const N = coarse ? 30000 : 88000
  let count = N
  const seed = new Uint8Array(N * 4)
  for (let i = 0; i < seed.length; i++) seed[i] = Math.random() * 256
  const buffer = () => gl.createBuffer()
  const buf = { seed: buffer(), next: buffer(), pos: [0, 1, 2, 3].map(buffer), col: [0, 1, 2, 3].map(buffer) }
  const upload = (b, data) => { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW) }
  upload(buf.seed, seed)

  let W = el.clientWidth, H = el.clientHeight
  let portrait = W / H < 1
  let builds = 0
  async function build() {
    const id = ++builds
    const aspect = portrait ? Math.max(0.46, W / H) : Math.max(1.5, W / H)
    const parts = []
    // In Häppchen rechnen
    const run = async (gen) => {
      let end = performance.now() + 3
      for (;;) {
        const { done, value } = gen.next()
        if (done) return value
        if (performance.now() > end) {
          const spare = await pause()
          if (dead || id !== builds) return null
          end = performance.now() + spare
        }
      }
    }
    for (const gen of [chaos(N), mountains(N, aspect, portrait), mark(N), site(N, portrait), align(parts)]) {
      const part = await run(gen)
      if (!part) return
      parts.push(part)
    }
    parts.pop().forEach((s, k) => {
      upload(buf.pos[k], s.pos); upload(buf.col[k], s.col)
      if (s.next) upload(buf.next, s.next)
    })
  }
  await document.fonts?.load?.('650 64px "Inter Tight Variable"').catch(() => {})
  await build()

  // Je Verwandlung ein VAO: Form k → Form k + 1
  const vaos = [0, 1, 2].map((k) => {
    const v = gl.createVertexArray()
    gl.bindVertexArray(v)
    const attr = (loc, b, size, type, norm) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, type, norm, 0, 0)
    }
    attr(0, buf.pos[k], 4, gl.FLOAT, false); attr(1, buf.col[k], 4, gl.UNSIGNED_BYTE, true)
    attr(2, buf.pos[k + 1], 4, gl.FLOAT, false); attr(3, buf.col[k + 1], 4, gl.UNSIGNED_BYTE, true)
    if (k === 0) attr(4, buf.next, 3, gl.FLOAT, false)
    attr(5, buf.seed, 4, gl.UNSIGNED_BYTE, true)
    return v
  })
  const empty = gl.createVertexArray()

  /* Wegschieben: ein Raster aus gedämpften Federn über dem Bild */
  const field = new Float32Array(GW * GH * 2), speed = new Float32Array(GW * GH * 2)
  const tex = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, tex)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, GW, GH, 0, gl.RG, gl.FLOAT, field)
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v)
  const ptr = { on: false, x: 0, y: 0, px: 0, py: 0, tx: 0, ty: 0, force: 0 }
  let calm = true
  function springs(dt) {
    ptr.force = damp(ptr.force, ptr.on ? 1 : 0, ptr.on ? 9 : 14, dt)
    if (calm && ptr.force < 0.002) return
    const aspect = W / H
    const R = portrait ? 0.15 : 0.28
    const vx = clamp((ptr.x - ptr.px) / dt, -9, 9), vy = clamp((ptr.y - ptr.py) / dt, -9, 9)
    ptr.px = ptr.x; ptr.py = ptr.y
    let energy = 0
    const n = 2, h = dt / n
    for (let s = 0; s < n; s++) for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
      const k = (j * GW + i) * 2
      const dx = ((i + 0.5) / GW * 2 - 1) * aspect - ptr.x, dy = (j + 0.5) / GH * 2 - 1 - ptr.y
      const r = Math.hypot(dx, dy) + 1e-4
      const g = r < R * 2.4 ? Math.exp(-(r * r) / (R * R)) * ptr.force : 0
      const out = g * R * 1.05 * Math.min(1, r / (R * 0.22))
      const ax = 85 * (dx / r * out - field[k]) - 6.5 * speed[k] + g * vx * 2.6
      const ay = 85 * (dy / r * out - field[k + 1]) - 6.5 * speed[k + 1] + g * vy * 2.6
      speed[k] += ax * h; speed[k + 1] += ay * h
      field[k] += speed[k] * h; field[k + 1] += speed[k + 1] * h
      energy = Math.max(energy, Math.abs(field[k]) + Math.abs(speed[k]))
    }
    calm = energy < 0.0005
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, GW, GH, gl.RG, gl.FLOAT, field)
  }
  const aim = (cx, cy) => {
    const r = el.getBoundingClientRect()
    const x = ((cx - r.left) / r.width * 2 - 1) * (W / H), y = 1 - (cy - r.top) / r.height * 2
    if (!ptr.on) { ptr.px = x; ptr.py = y }
    ptr.on = true; ptr.x = x; ptr.y = y
    ptr.tx = x / (W / H); ptr.ty = y
  }
  const leave = () => { ptr.on = false; ptr.tx = 0; ptr.ty = 0 }
  // Maus über Pointer-, Finger über passive Touch-Ereignisse: So läuft das Scrollen ungestört weiter
  const onMove = (e) => { if (e.pointerType !== 'touch') aim(e.clientX, e.clientY) }
  const onTouch = (e) => aim(e.touches[0].clientX, e.touches[0].clientY)
  const events = [['pointermove', onMove], ['pointerleave', leave], ['touchstart', onTouch], ['touchmove', onTouch], ['touchend', leave], ['touchcancel', leave]]
  if (!reduced) events.forEach(([n, f]) => track.addEventListener(n, f, { passive: true }))
  const onLost = () => { if (!dead) el.dataset.failed = 'true' }
  canvas.addEventListener('webglcontextlost', onLost)

  gl.enable(gl.DEPTH_TEST)
  gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE)
  el.prepend(canvas)

  const A = new Float32Array(9), B = new Float32Array(9), C = new Float32Array(9)
  let s = -1, flow = 0, tiltX = 0, tiltY = 0, scale = dpr
  let slow = 0
  let home = 0 // Ruheplatz der Texte (CSS: top)
  let over = 0 // so viel tiefer als vorgesehen endet der Text auf kurzen Handys (Anteil der Höhe)
  const size = () => {
    home = parseFloat(getComputedStyle(steps[0]).top) || 0
    over = portrait ? clamp((home + Math.max(...steps.map((n) => n.offsetHeight))) / H + 0.03 - 0.32, 0, 0.25) : 0
    canvas.width = Math.round(W * scale); canvas.height = Math.round(H * scale)
  }

  function pose(out, k, time, p) {
    const aspect = W / H
    const wide = clamp(aspect / 1.6, 0.6, 1)
    if (k === 0) return turn(out, 0.42 * Math.sin(time * 0.11) + p * 1.5, -0.5 + 0.16 * Math.sin(time * 0.13), time * 0.05, portrait ? Math.min(0.72, aspect * 1.25) : 1.02 * wide)
    if (k === 1) return turn(out, 0, 0, 0, 1)
    if (k === 2) return turn(out, 0.5 * Math.sin(time * 0.42 + 0.9) - 0.12 + (p - 0.667) * 1.2, 0.16 + 0.06 * Math.sin(time * 0.31), 0, portrait ? Math.min(0.78, aspect * 1.04) : 0.92 * wide)
    return turn(out, -0.34 + 0.13 * Math.sin(time * 0.4), 0.1 + 0.04 * Math.sin(time * 0.33), 0, portrait ? Math.min(0.78, aspect * 1.55) * (1 - over / 0.63) : 0.86 * wide)
  }
  /* Versatz je Form: auf dem Laptop rechts neben dem Text, auf dem Telefon darunter */
  const shift = (k) => (portrait ? [0, [-0.24, -0.2, -0.24, -0.265][k] - over * [0.6, 1.6, 0.8, 1][k]] : [[0.36, 0, 0.42, 0.4][k], [-0.03, H < 500 ? -0.34 : -0.1, -0.03, -0.02][k]])

  return {
    enter() { s = -1 },
    resize(w, h) {
      W = w; H = h
      const now = W / H < 1
      if (now !== portrait) { portrait = now; build() }
      size()
    },
    frame(time, dt) {
      const p = trackProgress(track, el)
      // Texte: volle Kraft am Platz, sonst nach oben und unten ausgeblendet
      const stage = el.getBoundingClientRect()
      const tops = steps.map((n) => n.getBoundingClientRect().top - stage.top)
      steps.forEach((n, i) => { n.style.opacity = (1 - smooth(0.01, 0.15, Math.abs(tops[i] - home) / H)).toFixed(3) })

      let goal = 0
      for (const [a, b] of MORPH) goal += reduced ? (p > (a + b) / 2 ? 1 : 0) : clamp((p - a) / (b - a))
      s = s < 0 || reduced ? goal : s + clamp(damp(s, goal, coarse ? 11 : 7, dt) - s, -(coarse ? 1.8 : 0.75) * dt, (coarse ? 1.8 : 0.75) * dt)
      if (Math.abs(s - goal) < 0.0005) s = goal
      const seg = Math.min(2, Math.floor(s)), f = s - seg
      const time_ = reduced ? 2 : time
      if (!reduced) {
        flow = (flow + dt * 9 * (1 - smooth(0, 0.12, s))) % 1
        gl.bindTexture(gl.TEXTURE_2D, tex)
        springs(Math.max(dt, 0.004))
        tiltX = damp(tiltX, ptr.tx, 3, dt); tiltY = damp(tiltY, ptr.ty, 3, dt)
        // Zu langsam? Zuerst Auflösung, dann Punkte verringern
        slow = dt > 1 / 27 ? slow + 1 : Math.max(0, slow - 2)
        if (slow > 45) {
          slow = 0
          if (scale > 1.25) { scale = Math.max(1.25, scale * 0.8); size() } else count = Math.max(N * 0.5, count * 0.8) | 0
        }
      }
      const ease = f * f * (3 - 2 * f)
      const [ax, ay] = shift(seg), [bx, by] = shift(seg + 1)
      const surge = Math.sin(Math.PI * f)
      const dolly = CAM + 0.35 * surge - 0.22 * smooth(0.24, 0.44, p) * (1 - smooth(0.44, 0.6, p))
      turn(C, tiltX * 0.13 + (p - 0.335) * 0.2, -tiltY * 0.07, 0, 1)

      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.clear(gl.DEPTH_BUFFER_BIT)
      gl.depthMask(false)
      gl.useProgram(sky.p)
      gl.uniform1f(sky.u.uDawn, clamp(1 - Math.abs(s - 1)) ** 1.5)
      gl.uniform1f(sky.u.uHorizon, portrait ? 0.42 : 0.44)
      gl.bindVertexArray(empty)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      gl.depthMask(true)

      gl.useProgram(main.p)
      const u = main.u
      gl.uniformMatrix3fv(u.uA, false, pose(A, seg, time_, p))
      gl.uniformMatrix3fv(u.uB, false, pose(B, seg + 1, time_, p))
      gl.uniformMatrix3fv(u.uCam, false, C)
      gl.uniform4f(u.uView, W / H, dolly, mix(ax, bx, ease), mix(ay, by, ease))
      gl.uniform1f(u.uSeg, seg); gl.uniform1f(u.uF, f); gl.uniform1f(u.uTime, time_); gl.uniform1f(u.uFlow, flow)
      gl.uniform1f(u.uPx, (canvas.height / H) * clamp(H / 900, 0.8, 1.35)); gl.uniform1f(u.uAmp, portrait ? 0.24 : 0.36)
      gl.bindVertexArray(vaos[seg])
      gl.drawArrays(gl.POINTS, 0, count)
    },
    destroy() {
      dead = true
      events.forEach(([n, f]) => track.removeEventListener(n, f))
      canvas.removeEventListener('webglcontextlost', onLost)
      steps.forEach((n) => { n.style.opacity = '' })
      lose()
    },
  }
}
