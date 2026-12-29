import { letterData, GLYPHS } from './balloon'
import { balloonMaterial } from './chrome'
import { damp, clamp, pacer } from '../../lib/useScene'

/* «ZURIO» als Chromballons vor einer roten Wand. Beim Weiterscrollen heben die Buchstaben ab. */

const SCREEN = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }'

/* Entwickeln: Grund, Schlagschatten, Ballons und Glühen zu einem fertigen Bild */
const UNPACK = /* glsl */ `
vec3 unpack(vec4 t){ vec3 c = t.rgb / max(t.a, .001); c *= c; return c / max(1. - max(c.r, max(c.g, c.b)), .02); }`
const DEVELOP = /* glsl */ `
precision highp float;
uniform sampler2D tScene, tSoft;
uniform vec2 uRes, uPointer;
varying vec2 vUv;
${UNPACK}
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 tone(vec3 c){ c *= .92; c = (c*(2.51*c+.03))/(c*(2.43*c+.59)+.14); return pow(clamp(c,0.,1.), vec3(1./2.2)); }
vec3 skyA(vec2 uv){
  vec2 q = uv - vec2(.5 + uPointer.x * .03, .58);
  q.x *= uRes.x / uRes.y;
  float glow = exp(-dot(q,q) * 1.7);
  vec3 c = mix(vec3(.60,.058,.045), vec3(.905,.185,.12), glow);
  return mix(c, vec3(.97,.36,.22), smoothstep(.42, -.05, uv.y) * .55);
}
void main(){
  vec2 px = vec2(uRes.y / uRes.x, 1.);
  vec4 s = texture2D(tScene, vUv), soft = texture2D(tSoft, vUv);
  vec3 c = skyA(vUv);
  // Schatten auf der Rückwand: nah und dunkel, dazu weit und weich
  float near = texture2D(tSoft, vUv + px * vec2(-.010, .026)).a, far = texture2D(tSoft, vUv + px * vec2(-.026, .070)).a;
  c *= mix(vec3(1.), vec3(.60,.42,.42), near * .62) * mix(vec3(1.), vec3(.72,.55,.55), far * .55);
  c = mix(c, tone(unpack(s)), clamp(s.a, 0., 1.));
  // Glühen legt sich wie Streulicht darüber
  vec3 b = 1. - exp(-soft.rgb * .85);
  c = 1. - (1. - c) * (1. - b);
  gl_FragColor = vec4(c + (hash(vUv * uRes) - .5) / 255., 1.);
}`
const BRIGHT = /* glsl */ `
precision highp float;
uniform sampler2D tex;
uniform vec2 uTexel;
varying vec2 vUv;
${UNPACK}
void main(){
  vec4 o = vec4(0.);
  for (int i = 0; i < 4; i++) {
    vec4 t = texture2D(tex, vUv + (vec2(float(i % 2), float(i / 2)) * 2. - 1.) * uTexel);
    vec3 c = unpack(t) * t.a;
    o += vec4(min(max(c - 1.15, 0.), 4.), t.a);
  }
  gl_FragColor = o * .25;
}`
const BLUR = /* glsl */ `
precision highp float;
uniform sampler2D tex;
uniform vec2 uDir;
varying vec2 vUv;
void main(){
  vec4 o = vec4(0.);
  float sum = 0.;
  for (int i = -8; i <= 8; i++) { float x = float(i) / 8., g = exp(-x * x * 3.6); o += texture2D(tex, vUv + uDir * x) * g; sum += g; }
  gl_FragColor = o / sum;
}`

/* Buchstaben auf mehrere Worker verteilt; ohne Worker rechnet die Seite selbst */
async function letters(chars, step) {
  const queue = [...chars], out = {}
  const lane = async () => {
    let worker = null
    try { worker = new Worker(new URL('./balloon.worker.js', import.meta.url), { type: 'module' }) } catch { /* weiter unten */ }
    while (queue.length) {
      const char = queue.shift()
      if (worker) {
        out[char] = await new Promise((ok) => {
          worker.onmessage = (e) => ok(e.data)
          worker.onerror = () => ok(null)
          worker.postMessage({ char, step })
        })
        if (!out[char]) { worker.terminate(); worker = null }
      }
      if (!out[char]) { await new Promise((r) => setTimeout(r)); out[char] = letterData(char, step) }
    }
    worker?.terminate()
  }
  await Promise.all(Array.from({ length: Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 2) - 1)) }, lane))
  return out
}

export async function createWorld({ el, coarse, dpr, reduced }) {
  // Rechnen, während three.js lädt
  const [THREE, made] = await Promise.all([import('three'), letters('ZURIO', coarse ? 0.034 : 0.024)])
  const track = el.parentElement
  const canvas = document.createElement('canvas')
  canvas.setAttribute('aria-hidden', 'true')
  canvas.className = 'cz-opening-canvas'
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
  renderer.setPixelRatio(1)
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace
  renderer.autoClear = true
  el.prepend(canvas)

  const shared = { uTime: { value: 0 }, uPointer: { value: new THREE.Vector2() } }
  const forms = {}
  for (const c in made) {
    const d = made[c]
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(d.pos, 3))
    g.setAttribute('normal', new THREE.BufferAttribute(d.nor, 3))
    g.setIndex(new THREE.BufferAttribute(d.index, 1))
    const sdf = new THREE.Data3DTexture(d.sdf, ...d.cells)
    sdf.format = THREE.RedFormat; sdf.type = THREE.HalfFloatType
    sdf.minFilter = sdf.magFilter = THREE.LinearFilter
    sdf.unpackAlignment = 1
    sdf.needsUpdate = true
    forms[c] = { g, sdf, step: d.step, cells: d.cells, half: d.half }
  }
  const chrome = balloonMaterial(THREE, shared, coarse)
  const skins = []
  const scene = new THREE.Scene()
  const group = new THREE.Group()
  scene.add(group)
  const word = [...'ZURIO'].map((c, i) => {
    const skin = balloonMaterial(THREE, shared, coarse, forms[c])
    const mesh = new THREE.Mesh(forms[c].g, skin)
    skin.uniforms.uM.value = mesh.matrixWorld
    skins.push(skin)
    group.add(mesh)
    return { c, i, mesh, home: new THREE.Vector3(), tilt: [0.1, -0.07, 0.05, -0.12, 0.09][i], rot: [0, 0, 0], vel: [0, 0, 0], grow: reduced ? 1 : 0, gv: 0, sx: 0, sy: 0 }
  })

  /* Kugeln, Ringe und Kapseln treiben um das Wort: am Rand, nie über dem Text */
  const shapes = [new THREE.SphereGeometry(1, 64, 44), new THREE.TorusGeometry(0.78, 0.33, 32, 88), new THREE.CapsuleGeometry(0.46, 1, 20, 44)]
  const rand = ((s) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646)(4711)
  const swarm = [0.5, 2.68, -0.42, 3.5, 1.15, 1.95, -0.78, 3.9, 0.12, 3.02].map((a, i) => {
    const mesh = new THREE.Mesh(shapes[i % 3], chrome)
    scene.add(mesh)
    return { mesh, a, far: 0.84 + rand() * 0.12, size: 0.12 + Math.pow(rand(), 1.6) * 0.32, z: -1.6, spin: rand() * 2 - 1, ph: rand() * 6.28, x: 0, y: 0, vx: 0, vy: 0 }
  })

  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 60)
  camera.position.z = 14
  const raw = new THREE.WebGLRenderTarget(4, 4, { samples: 4 })
  const small = [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }))
  const pass = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ fragmentShader, vertexShader: SCREEN, uniforms, depthTest: false, depthWrite: false })
  const bright = pass(BRIGHT, { tex: { value: raw.texture }, uTexel: { value: new THREE.Vector2() } })
  const blur = pass(BLUR, { tex: { value: null }, uDir: { value: new THREE.Vector2() } })
  const develop = pass(DEVELOP, { tScene: { value: raw.texture }, tSoft: { value: small[0].texture }, uRes: { value: new THREE.Vector2(1, 1) }, uPointer: shared.uPointer })
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), develop)
  quad.frustumCulled = false
  const screen = new THREE.Scene()
  screen.add(quad)
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const draw = (material, out) => { quad.material = material; renderer.setRenderTarget(out); renderer.render(screen, flat) }

  let W = 1, H = 1, view = 1, scale = 1, baseY = 0, viewH = 1
  const pointer = { x: 0, y: 0, tx: 0, ty: 0, px: null, py: null }

  const layout = () => {
    const portrait = W / H < 0.9
    viewH = 2 * Math.tan((camera.fov * Math.PI) / 360) * camera.position.z
    const viewW = viewH * camera.aspect
    const rows = portrait ? [word.slice(0, 2), word.slice(2)] : [word]
    const width = (l) => GLYPHS[l.c].w + 0.335
    let widest = 0
    rows.forEach((row, ri) => {
      let x = 0
      row.forEach((l, i) => { if (i) x += width(row[i - 1]) + width(l) - 0.05; l.home.set(x, (rows.length - 1) * 1.22 - ri * 2.44 + (i % 2 ? -0.09 : 0.07), (i % 2) * 0.16) })
      const lo = row[0].home.x - width(row[0]), hi = x + width(row[row.length - 1]), mid = (lo + hi) / 2
      row.forEach((l) => { l.home.x -= mid })
      widest = Math.max(widest, hi - lo)
    })
    scale = Math.min((viewW * (portrait ? 0.84 : 0.72)) / widest, (viewH * (portrait ? 0.5 : 0.56)) / (rows.length * 2.6))
    baseY = viewH * (portrait ? 0.05 : 0.035)
  }

  const onMove = (e) => {
    const r = canvas.getBoundingClientRect()
    const x = e.clientX - r.left, y = e.clientY - r.top
    pointer.tx = (x / r.width) * 2 - 1
    pointer.ty = 1 - (y / r.height) * 2
    const dx = pointer.px === null ? 0 : x - pointer.px, dy = pointer.px === null ? 0 : y - pointer.py
    pointer.px = x; pointer.py = y
    poke(x, y, clamp(dx, -60, 60), clamp(dy, -60, 60))
  }
  const onDown = (e) => { onMove(e); const r = canvas.getBoundingClientRect(); poke(e.clientX - r.left, e.clientY - r.top, 26, -34) }
  const onLeave = () => { pointer.px = null; pointer.tx = 0; pointer.ty = 0 }
  function poke(x, y, dx, dy) {
    const reach = Math.min(W, H) * 0.17
    for (const l of word) {
      const f = Math.exp(-((l.sx - x) ** 2 + (l.sy - y) ** 2) / (reach * reach))
      l.vel[1] += dx * f * 0.05
      l.vel[0] += dy * f * 0.05
      l.vel[2] -= dx * f * 0.012
    }
  }
  const events = [['pointermove', onMove], ['pointerdown', onDown], ['pointerleave', onLeave], ['pointercancel', onLeave]]
  if (!reduced) events.forEach(([n, f]) => el.addEventListener(n, f, { passive: true }))
  const v3 = new THREE.Vector3()
  const fit = () => {
    const S = Math.min(dpr, Math.sqrt((coarse ? 1.3e6 : 2.2e6) / (W * H))) * view
    const w = Math.round(W * S), h = Math.round(H * S)
    renderer.setSize(w, h, false)
    raw.setSize(w, h)
    const q = Math.min(1, 150 / Math.min(w, h))
    small.forEach((t) => t.setSize(Math.round(w * q), Math.round(h * q)))
    bright.uniforms.uTexel.value.set(0.25 / Math.round(w * q), 0.25 / Math.round(h * q))
    develop.uniforms.uRes.value.set(w, h)
  }
  const pace = pacer((v) => { view = v; fit() })
  const passes = [bright, blur, develop].map((m) => { const c = new THREE.Scene(); const q = new THREE.Mesh(quad.geometry, m); q.frustumCulled = false; c.add(q); return c })
  await Promise.all([renderer.compileAsync(scene, camera), ...passes.map((c) => renderer.compileAsync(c, flat))])

  return {
    resize(w, h) {
      if (!w || !h) return
      W = w; H = h
      fit()
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      layout()
    },
    frame(t, dt) {
      if (!reduced) pace(dt)
      pointer.x = damp(pointer.x, pointer.tx, 4, dt)
      pointer.y = damp(pointer.y, pointer.ty, 4, dt)
      const f = reduced ? 0 : 1
      // Beim Weiterscrollen heben die Ballons ab, jeder in seinem Tempo
      const p = f * clamp(-track.getBoundingClientRect().top / H)

      group.scale.setScalar(scale)
      group.position.y = baseY
      group.rotation.y = pointer.x * 0.2 + Math.sin(t * 0.35) * 0.05
      group.rotation.x = -pointer.y * 0.13 + Math.cos(t * 0.3) * 0.03
      word.forEach((l) => {
        if (l.grow < 1 || Math.abs(l.gv) > 0.001) {
          if (t > 0.1 + l.i * 0.09) { l.gv += ((1 - l.grow) * 90 - l.gv * 9) * dt; l.grow += l.gv * dt }
        }
        for (let a = 0; a < 3; a++) {
          l.vel[a] += (-l.rot[a] * 26 - l.vel[a] * 2.1) * dt
          l.rot[a] = clamp(l.rot[a] + l.vel[a] * dt, -1.5, 1.5)
        }
        const { mesh } = l
        const lift = p * [1.5, 2.6, 1.9, 3.1, 2.2][l.i]
        mesh.position.set(l.home.x * (1 + p * 0.18), l.home.y + lift + Math.sin(t * 0.9 + l.i * 1.4) * 0.05 * f, l.home.z + Math.abs(l.rot[1]) * 0.35)
        mesh.rotation.set(l.rot[0] - p * 0.5 + Math.sin(t * 0.7 + l.i) * 0.06 * f, l.rot[1] + Math.cos(t * 0.6 + l.i * 1.9) * 0.1 * f, l.tilt * (1 + p * 3) + l.rot[2] + Math.sin(t * 0.5 + l.i * 2.3) * 0.025 * f)
        const g = Math.max(0.001, 0.5 + l.grow * 0.5) * (l.grow < 0.02 ? 0.001 : 1)
        // Aufblasen: aus flacher Folie wird ein praller Ballon, danach atmet er kaum merklich
        mesh.scale.set(g, g, g * (0.16 + 0.84 * l.grow) * (1 + Math.sin(t * 1.1 + l.i) * 0.012 * f))
        mesh.getWorldPosition(v3).project(camera)
        l.sx = (v3.x * 0.5 + 0.5) * W; l.sy = (0.5 - v3.y * 0.5) * H
      })

      const viewW = viewH * camera.aspect
      const mx = pointer.x * viewW * 0.5, my = pointer.y * viewH * 0.5
      swarm.forEach((o, i) => {
        const hx = Math.cos(o.a) * viewW * 0.5 * o.far
        const hy = Math.sin(o.a) * viewH * 0.46 * o.far + Math.sin(t * 0.6 + o.ph) * 0.12 + p * (1 + (i % 4)) * 0.7
        if (reduced || o.x === 0) { o.x = hx; o.y = hy } else {
          const dx = o.x - mx, dy = o.y - my, q = dx * dx + dy * dy
          const k = pointer.px === null ? 0 : Math.exp(-q * 0.9) * 16
          o.vx += ((hx - o.x) * 7 + dx * k - o.vx * 3) * dt; o.vy += ((hy - o.y) * 7 + dy * k - o.vy * 3) * dt
          o.x += o.vx * dt; o.y += o.vy * dt
        }
        o.mesh.position.set(o.x, o.y, o.z)
        o.mesh.rotation.set(t * 0.3 * o.spin + o.ph, t * 0.24 * o.spin + i, o.ph)
        o.mesh.scale.setScalar(o.size * Math.min(1, viewW / 7))
      })

      renderer.setClearColor(0x000000, 0)
      shared.uTime.value = reduced ? 3.2 : t
      shared.uPointer.value.set(pointer.x, pointer.y)
      renderer.setRenderTarget(raw); renderer.render(scene, camera)
      draw(bright, small[0])
      const r = 0.05
      blur.uniforms.tex.value = small[0].texture; blur.uniforms.uDir.value.set((r * H) / W, 0); draw(blur, small[1])
      blur.uniforms.tex.value = small[1].texture; blur.uniforms.uDir.value.set(0, r); draw(blur, small[0])
      draw(develop, null)
    },
    destroy() {
      events.forEach(([n, f]) => el.removeEventListener(n, f))
      Object.values(forms).forEach((f) => { f.g.dispose(); f.sdf.dispose() })
      shapes.forEach((g) => g.dispose())
      ;[chrome, ...skins, bright, blur, develop].forEach((m) => m.dispose()); [raw, ...small].forEach((r) => r.dispose())
      quad.geometry.dispose()
      renderer.dispose(); renderer.forceContextLoss()
      canvas.remove()
    },
  }
}
