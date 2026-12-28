import { letterData, GLYPHS } from './balloon'
import { balloonMaterial } from './chrome'
import { trackProgress, smooth, mix, damp, clamp, pacer } from '../../lib/useScene'

/* Zwei Welten übereinander: aussen «ZURIO» in Chrom auf Rot, im Glas «CRAZY» in Rot auf Schwarz.
   Beide werden in Texturen gezeichnet; der letzte Durchgang setzt sie mit der Glaskugel zusammen. */

const FRAG = /* glsl */ `
precision highp float;
uniform sampler2D uA, uB;
uniform vec2 uRes, uCenter, uPointer, uSlosh;
uniform float uR, uP, uTime, uSwirl, uForce;
varying vec2 vUv;

float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 worldA(vec2 uv){ return texture2D(uA, uv).rgb; }
vec3 worldB(vec2 uv){ return texture2D(uB, uv).rgb; }

void main(){
  vec2 px = vUv * uRes;
  vec2 d = px - uCenter;
  float r = length(d) / uR;
  vec3 col;
  float aa = 1.5 / uR;

  // Kontaktschatten und Lichthof ausserhalb der Kugel
  vec3 outside = worldA(vUv);
  float halo = smoothstep(1.22, 1., r);
  outside *= 1. - .3 * halo * halo;

  if (r < 1. + aa) {
    float rr = min(r, .9995);
    float z = sqrt(1. - rr*rr);
    vec3 n = vec3(d / uR, z);
    // Linse: in der Mitte klar, am Rand immer stärker gebogen und gespiegelt
    float bev = smoothstep(.70, 1., rr);
    float open = smoothstep(.12, .62, uP);
    float settle = smoothstep(.55, .85, uP);
    vec3 acc = vec3(0.), sum = vec3(0.);
    float jitter = hash(px + uTime);
    // Viele Proben nur dort, wo das Glas das Licht wirklich aufspaltet
    float wobble = sin(atan(d.y, d.x)*2. + uTime*1.1)*.055 + sin(atan(d.y, d.x)*3. - uTime*.8)*.028;
    float edge = open * 1.45 - rr - wobble * open * (1.-open) * 4. - .04;
    int taps = rr > .66 && settle < .98 || abs(edge) < .09 ? TAPS : 3;
    for (int i = 0; i < taps; i++) {
      float t = (float(i) + jitter) / float(taps);
      vec3 w = clamp(vec3(1.5 - abs(4.*t - .5), 1.5 - abs(4.*t - 2.), 1.5 - abs(4.*t - 3.5)), 0., 1.);
      // Innen vergrössert das Glas, am Rand greift es weit nach aussen: Dort staucht sich die Umgebung
      float k = mix(.80 + bev * bev * mix(.72, 1.18, t), 1., settle);
      vec2 off = d * k - uSlosh * (1. - settle) * (1. - rr*rr) * uR * mix(.85, 1.15, t);
      // Flüssiges Wabern beim Eintauchen
      float a = uSwirl * (1. - rr) * 1.4;
      off = mat2(cos(a), -sin(a), sin(a), cos(a)) * off;
      vec2 uv = (uCenter + off) / uRes;
      uv = abs(uv); uv = 1. - abs(1. - uv);
      // Kippen: die zweite Welt öffnet sich von der Mitte her mit flüssigem Rand
      float m = smoothstep(-.03, .03, edge + (t-.5)*.07);
      vec3 s = m < .004 ? worldA(uv) : m > .996 ? worldB(uv) : mix(worldA(uv), worldB(uv), m);
      acc += s * w; sum += w;
    }
    vec3 glass = acc / sum;
    float fres = smoothstep(.86, 1., rr);
    float far = 1. - smoothstep(.55, .95, uP);
    // Umgebung in der Glasoberfläche: Lichtband oben, warmer Bodenreflex, schmaler Rand
    vec3 L = normalize(vec3(-.42 + uPointer.x*.25, .78 + uPointer.y*.15, .5));
    vec2 nd = d / max(length(d), 1.);
    float up = max(dot(nd, normalize(vec2(-.32 + uPointer.x*.5, .95))), 0.);
    // Schmaler Lichtsaum statt breitem Glanz: so liest sich die Kugel als Glas und nicht als Gummi
    float hair = smoothstep(.972, .99, rr) * smoothstep(1.002, .994, rr);
    float sheen = smoothstep(.84, .95, rr) * smoothstep(1., .965, rr) * pow(up, 2.6);
    float window = pow(max(dot(n, L), 0.), 420.) + smoothstep(.9965, .9985, dot(n, normalize(vec3(.36, .72, .6)))) * .35;
    // Kaustik: Bei Bewegung sammelt sich das Licht an der Krone, ein heller Bogen mit farbigem Saum
    vec2 e = vec2(d.x / uR / .60, (d.y / uR - .60) / .34);
    float ring = length(e);
    float bowl = smoothstep(.80, .97, ring) * smoothstep(1.08, .98, ring) * smoothstep(1., .95, rr);
    vec3 caustic = bowl * mix(vec3(1.,.86,.55), vec3(1.,.97,.95), smoothstep(.8, 1., ring));
    caustic += vec3(.25,.75,1.) * smoothstep(1.04, 1.10, ring) * smoothstep(1.17, 1.11, ring) * .45 * smoothstep(1., .95, rr);
    glass += far * (vec3(1.,.95,.93) * (window * .9 + sheen * .5 + hair * (.22 + .6 * up)) + caustic * uForce * .6 * smoothstep(-.1, .5, d.y / uR));
    glass *= 1. - far * .22 * fres * (1. - up);
    col = mix(glass, outside, smoothstep(1. - aa, 1. + aa, r));
  } else col = outside;

  col += (hash(px + fract(uTime) * 61.) - .5) * .022;
  gl_FragColor = vec4(col, 1.);
}`

/* Entwickeln: Grund, Schlagschatten, Ballons und Glühen zu einem fertigen Bild je Welt */
const UNPACK = /* glsl */ `
vec3 unpack(vec4 t){ vec3 c = t.rgb / max(t.a, .001); c *= c; return c / max(1. - max(c.r, max(c.g, c.b)), .02); }`
const DEVELOP = /* glsl */ `
precision highp float;
uniform sampler2D tScene, tSoft;
uniform vec2 uRes, uPointer;
uniform float uKind;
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
vec3 skyB(vec2 uv){
  vec2 q = uv - vec2(.5, .42);
  q.x *= uRes.x / uRes.y;
  return mix(vec3(.043,.039,.035), vec3(.17,.035,.028), exp(-dot(q,q)*3.2));
}
void main(){
  vec2 px = vec2(uRes.y / uRes.x, 1.);
  vec4 s = texture2D(tScene, vUv), soft = texture2D(tSoft, vUv);
  vec3 c;
  if (uKind < .5) {
    c = skyA(vUv);
    // Schatten auf der Rückwand: nah und dunkel, dazu weit und weich
    float near = texture2D(tSoft, vUv + px * vec2(-.010, .026)).a, far = texture2D(tSoft, vUv + px * vec2(-.026, .070)).a;
    c *= mix(vec3(1.), vec3(.60,.42,.42), near * .62) * mix(vec3(1.), vec3(.72,.55,.55), far * .55);
  } else c = skyB(vUv) + vec3(.085,.008,.005) * soft.a;
  c = mix(c, tone(unpack(s)), clamp(s.a, 0., 1.));
  // Glühen legt sich wie Streulicht in der Linse darüber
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
  const [THREE, made] = await Promise.all([import('three'), letters('ZURIOCAY', coarse ? 0.034 : 0.024)])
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
  const materials = [0, 1].map((k) => balloonMaterial(THREE, k, shared, coarse))
  const skins = []
  const build = (word, k) => {
    const scene = new THREE.Scene()
    const group = new THREE.Group()
    scene.add(group)
    const letters = [...word].map((c, i) => {
      const skin = balloonMaterial(THREE, k, shared, coarse, forms[c])
      const mesh = new THREE.Mesh(forms[c].g, skin)
      skin.uniforms.uM.value = mesh.matrixWorld
      skins.push(skin)
      group.add(mesh)
      return { c, i, mesh, home: new THREE.Vector3(), tilt: [0.1, -0.07, 0.05, -0.12, 0.09][i], rot: [0, 0, 0], vel: [0, 0, 0], grow: reduced ? 1 : 0, gv: 0, sx: 0, sy: 0 }
    })
    return { scene, group, letters }
  }
  const worlds = [build('ZURIO', 0), build('CRAZY', 1)]

  /* Schwarm aus Kugeln, Ringen und Kapseln: aussen treiben wenige um das Glas,
     beim Eintauchen schiessen alle aus der Mitte und bleiben in der Schwebe */
  const shapes = [new THREE.SphereGeometry(1, 64, 44), new THREE.TorusGeometry(0.78, 0.33, 32, 88), new THREE.CapsuleGeometry(0.46, 1, 20, 44)]
  const rand = ((s) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646)(4711)
  const swarm = Array.from({ length: coarse ? 22 : 34 }, (_, i) => {
    const pair = worlds.map((wo, k) => { const m = new THREE.Mesh(shapes[i % 3], materials[k]); wo.scene.add(m); return m })
    // Die ersten treiben schon vor dem Eintauchen sichtbar um die Buchstaben: am Rand, nie über dem Text
    const spots = [0.42, 2.72, -0.1, 3.36, 1.25, 1.9, 0.16, 2.98]
    const a = i < 8 ? spots[i] : i * 2.39996 + rand() * 0.5
    return { pair, a, far: i < 8 ? 0.84 + rand() * 0.12 : 0.62 + rand() * 0.5, size: 0.1 + Math.pow(rand(), 2.2) * 0.34, z: i < 8 ? -1.6 : rand() * 3 - 1.8, spin: rand() * 2 - 1, ph: rand() * 6.28, delay: rand() * 0.16, x: 0, y: 0, vx: 0, vy: 0, outside: i < (coarse ? 5 : 8) }
  })

  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 60)
  camera.position.z = 14
  // Ein geglättetes Ziel für beide Welten nacheinander, dann je Welt ein fertiges Bild
  // [0] volle Schärfe; [1] kleiner, für die innere Welt, solange man sie nur verzerrt durchs Glas sieht
  const raws = [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, { samples: 4 }))
  const RAW = [1, 0.62]
  const small = [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }))
  const rts = [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false }))
  const post = new THREE.ShaderMaterial({
    fragmentShader: FRAG, defines: { TAPS: coarse ? 6 : 10 },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    uniforms: {
      uA: { value: rts[0].texture }, uB: { value: rts[1].texture }, uRes: { value: new THREE.Vector2(1, 1) },
      uCenter: { value: new THREE.Vector2() }, uPointer: { value: new THREE.Vector2() },
      uSlosh: { value: new THREE.Vector2() }, uForce: { value: 0 },
      uR: { value: 1 }, uP: { value: 0 }, uTime: { value: 0 }, uSwirl: { value: 0 },
    },
    depthTest: false, depthWrite: false,
  })
  const pass = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ fragmentShader, vertexShader: post.vertexShader, uniforms, depthTest: false, depthWrite: false })
  const bright = pass(BRIGHT, { tex: { value: null }, uTexel: { value: new THREE.Vector2() } })
  const blur = pass(BLUR, { tex: { value: null }, uDir: { value: new THREE.Vector2() } })
  const develop = pass(DEVELOP, { tScene: { value: null }, tSoft: { value: small[0].texture }, uRes: { value: new THREE.Vector2(1, 1) }, uPointer: shared.uPointer, uKind: { value: 0 } })
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), post)
  const draw = (material, out) => { quad.material = material; renderer.setRenderTarget(out); renderer.render(screen, flat) }
  const expose = (k, low = 0) => {
    const raw = raws[low]
    bright.uniforms.tex.value = develop.uniforms.tScene.value = raw.texture
    renderer.setRenderTarget(raw); renderer.render(worlds[k].scene, camera)
    draw(bright, small[0])
    const r = 0.05
    blur.uniforms.tex.value = small[0].texture; blur.uniforms.uDir.value.set((r * H) / W, 0); draw(blur, small[1])
    blur.uniforms.tex.value = small[1].texture; blur.uniforms.uDir.value.set(0, r); draw(blur, small[0])
    develop.uniforms.uKind.value = k
    draw(develop, rts[k])
  }
  quad.frustumCulled = false
  const screen = new THREE.Scene()
  screen.add(quad)
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)

  let W = 1, H = 1, S = 1, view = 1, p = 0, first = true, warm = true, vp = 0, force = 0, sloshX = 0, sloshY = 0, svx = 0, svy = 0
  const top = coarse ? 0.62 : 1 // Höchsttempo der Fahrt (Anteil pro Sekunde)
  const pointer = { x: 0, y: 0, tx: 0, ty: 0, px: null, py: null }

  const layout = () => {
    const portrait = W / H < 0.9
    const viewH = 2 * Math.tan((camera.fov * Math.PI) / 360) * camera.position.z
    const viewW = viewH * camera.aspect
    worlds.forEach(({ letters }, k) => {
      const rows = portrait ? (k ? [letters.slice(0, 3), letters.slice(3)] : [letters.slice(0, 2), letters.slice(2)]) : [letters]
      const width = (l) => GLYPHS[l.c].w + 0.335
      let widest = 0
      rows.forEach((row, ri) => {
        let x = 0
        row.forEach((l, i) => { if (i) x += width(row[i - 1]) + width(l) - 0.05; l.home.set(x, (rows.length - 1) * 1.22 - ri * 2.44 + (i % 2 ? -0.09 : 0.07), (i % 2) * 0.16) })
        const lo = row[0].home.x - width(row[0]), hi = x + width(row[row.length - 1]), mid = (lo + hi) / 2
        row.forEach((l) => { l.home.x -= mid })
        widest = Math.max(widest, hi - lo)
      })
      const s = Math.min((viewW * (portrait ? 0.84 : 0.7)) / widest, (viewH * (portrait ? 0.44 : 0.5)) / (rows.length * 2.6))
      worlds[k].scale = s
      worlds[k].y = viewH * (k ? 0.0 : portrait ? 0.115 : H < 500 ? 0.03 : 0.1)
      worlds[k].viewH = viewH
    })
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
    const list = worlds[p > 0.5 ? 1 : 0].letters
    const reach = Math.min(W, H) * 0.17
    for (const l of list) {
      const f = Math.exp(-((l.sx - x) ** 2 + (l.sy - y) ** 2) / (reach * reach))
      l.vel[1] += dx * f * 0.05
      l.vel[0] += dy * f * 0.05
      l.vel[2] -= dx * f * 0.012
    }
  }
  if (!reduced) {
    el.addEventListener('pointermove', onMove, { passive: true })
    el.addEventListener('pointerdown', onDown, { passive: true })
    el.addEventListener('pointerleave', onLeave)
  }
  const v3 = new THREE.Vector3()
  const fit = () => {
    S = Math.min(dpr, Math.sqrt((coarse ? 1.3e6 : 2.2e6) / (W * H))) * view
    renderer.setSize(Math.round(W * S), Math.round(H * S), false)
    const w = Math.round(W * S), h = Math.round(H * S)
    raws.forEach((t, i) => t.setSize(Math.round(w * RAW[i]), Math.round(h * RAW[i])))
    rts.forEach((t) => t.setSize(w, h))
    const q = Math.min(1, 150 / Math.min(w, h))
    small.forEach((t) => t.setSize(Math.round(w * q), Math.round(h * q)))
    bright.uniforms.uTexel.value.set(0.25 / Math.round(w * q), 0.25 / Math.round(h * q))
    develop.uniforms.uRes.value.set(w, h)
  }
  const pace = pacer((v) => { view = v; fit() })
  // Shader beider Welten vorab übersetzen, sonst ruckelt es genau beim Eintauchen
  const passes = [post, bright, blur, develop].map((m) => { const c = new THREE.Scene(); const q = new THREE.Mesh(quad.geometry, m); q.frustumCulled = false; c.add(q); return c })
  await Promise.all([...worlds.map((wo) => renderer.compileAsync(wo.scene, camera)), ...passes.map((c) => renderer.compileAsync(c, flat))])

  return {
    enter() { first = true },
    resize(w, h) {
      if (!w || !h) return
      W = w; H = h
      fit()
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      layout()
    },
    frame(t, dt) {
      const goal = trackProgress(track, el)
      if (!reduced) pace(dt)
      const before = p
      p = first || reduced ? goal : p + clamp(damp(p, goal, coarse ? 9 : 24, dt) - p, -top * dt, top * dt)
      // Das Licht im Glas antwortet auf Kraft: Geschwindigkeit und Abbremsen
      const v = first || !dt ? 0 : (p - before) / dt
      const push = first || reduced ? 0 : Math.min(1, Math.abs(v) * 2.2 + Math.abs(v - vp) * 5)
      force = damp(force, push, push > force ? 14 : 3.2, dt)
      vp = v
      first = false
      pointer.x = damp(pointer.x, pointer.tx, 4, dt)
      pointer.y = damp(pointer.y, pointer.ty, 4, dt)
      // Der Inhalt hinkt dem Glas nach und schwappt zurück
      if (!reduced) {
        svx += ((pointer.tx - pointer.x) * 0.16 - sloshX) * 60 * dt - svx * 5 * dt; sloshX += svx * dt
        svy += (clamp(v * 0.5, -0.3, 0.3) - sloshY) * 60 * dt - svy * 5 * dt; sloshY += svy * dt
      }
      const dive = smooth(0.02, 0.72, p)

      worlds.forEach((wo, k) => {
        const { group, letters, scale, viewH } = wo
        const leave = k ? 1 - smooth(0.2, 0.75, p) : smooth(0.05, 0.6, p)
        const s = scale * (k ? mix(1, 0.55, leave) : mix(1, 0.86, leave))
        group.scale.setScalar(s)
        group.position.y = wo.y + (k ? -viewH * 0.05 * leave : viewH * 0.09 * leave)
        group.rotation.y = pointer.x * 0.2 + Math.sin(t * 0.35) * 0.05
        group.rotation.x = -pointer.y * 0.13 + Math.cos(t * 0.3) * 0.03
        letters.forEach((l) => {
          if (l.grow < 1 || Math.abs(l.gv) > 0.001) {
            if (t > 0.1 + l.i * 0.09 || k) { l.gv += ((1 - l.grow) * 90 - l.gv * 9) * dt; l.grow += l.gv * dt }
          }
          for (let a = 0; a < 3; a++) {
            l.vel[a] += (-l.rot[a] * 26 - l.vel[a] * 2.1) * dt
            l.rot[a] = clamp(l.rot[a] + l.vel[a] * dt, -1.5, 1.5)
          }
          const { mesh } = l
          const f = reduced ? 0 : 1
          mesh.position.set(l.home.x, l.home.y + Math.sin(t * 0.9 + l.i * 1.4 + k) * 0.05 * f, l.home.z + Math.abs(l.rot[1]) * 0.35)
          mesh.rotation.set(l.rot[0] + Math.sin(t * 0.7 + l.i) * 0.06 * f, l.rot[1] + Math.cos(t * 0.6 + l.i * 1.9) * 0.1 * f, l.tilt + l.rot[2] + Math.sin(t * 0.5 + l.i * 2.3) * 0.025 * f)
          const g = Math.max(0.001, 0.5 + l.grow * 0.5) * (l.grow < 0.02 ? 0.001 : 1)
          // Aufblasen: aus flacher Folie wird ein praller Ballon, danach atmet er kaum merklich
          mesh.scale.set(g, g, g * (0.16 + 0.84 * l.grow) * (1 + Math.sin(t * 1.1 + l.i) * 0.012 * f))
          mesh.getWorldPosition(v3).project(camera)
          l.sx = (v3.x * 0.5 + 0.5) * W; l.sy = (0.5 - v3.y * 0.5) * H
        })
      })

      const { viewH } = worlds[0]
      const viewW = viewH * camera.aspect
      const mx = pointer.x * viewW * 0.5, my = pointer.y * viewH * 0.5
      swarm.forEach((o, i) => {
        const burst = o.outside ? 1 : smooth(0.24 + o.delay, 0.6 + o.delay, p)
        const reach = 0.5 + 0.5 * burst
        const hx = Math.cos(o.a) * viewW * 0.5 * o.far * reach
        const hy = Math.sin(o.a) * viewH * 0.46 * o.far * reach + Math.sin(t * 0.6 + o.ph) * 0.12
        if (reduced || o.x === 0) { o.x = hx; o.y = hy } else {
          const dx = o.x - mx, dy = o.y - my, q = dx * dx + dy * dy
          const f = pointer.px === null ? 0 : Math.exp(-q * 0.9) * 16
          o.vx += ((hx - o.x) * 7 + dx * f - o.vx * 3) * dt; o.vy += ((hy - o.y) * 7 + dy * f - o.vy * 3) * dt
          o.x += o.vx * dt; o.y += o.vy * dt
        }
        o.pair.forEach((m, k) => {
          m.visible = warm || (k ? burst > 0.01 : o.outside)
          m.position.set(o.x, o.y, o.z)
          m.rotation.set(t * 0.3 * o.spin + o.ph, t * 0.24 * o.spin + i, o.ph)
          m.scale.setScalar(o.size * Math.min(1, viewW / 7) * (0.35 + 0.65 * burst))
        })
      })

      renderer.setClearColor(0x000000, 0)
      shared.uTime.value = reduced ? 3.2 : t
      shared.uPointer.value.set(pointer.x, pointer.y)

      const u = post.uniforms
      const w = W * S, h = H * S
      const portrait = W / H < 0.9
      const r0 = portrait ? w * 0.62 : Math.min(w * 0.3, h * 0.62)
      const top0 = h * (portrait ? 0.27 : 0.29) + Math.sin(t * 0.8) * h * 0.006 * (reduced ? 0 : 1)
      const r1 = Math.hypot(w, h) * 0.5 * 1.9
      const R = r0 * Math.pow(r1 / r0, dive)
      // Nur zeichnen, was man sieht: aussen, bis die Kugel das Bild füllt; innen, sobald sie sich öffnet
      const cy = mix(top0 - r0, h / 2, smooth(0, 1, dive))
      const filled = p > 0.63 && R * 0.97 > Math.hypot(w / 2 + 20, Math.max(cy, h - cy))
      if (!filled || warm) expose(0)
      if (p > 0.115 || warm) expose(1, filled ? 0 : 1)
      warm = false
      u.uRes.value.set(w, h)
      u.uR.value = R
      u.uCenter.value.set(w / 2 + pointer.x * w * 0.012 * (1 - dive), cy)
      u.uP.value = p
      u.uTime.value = t % 100
      u.uForce.value = force
      u.uSlosh.value.set(clamp(sloshX, -0.3, 0.3), clamp(sloshY, -0.3, 0.3))
      u.uSwirl.value = reduced ? 0 : Math.sin(Math.PI * smooth(0.1, 0.8, p)) * 0.9
      u.uPointer.value.set(pointer.x, pointer.y)
      draw(post, null)
      el.style.setProperty('--p', p.toFixed(4))
    },
    destroy() {
      el.removeEventListener('pointermove', onMove)
      el.removeEventListener('pointerdown', onDown)
      el.removeEventListener('pointerleave', onLeave)
      Object.values(forms).forEach((f) => { f.g.dispose(); f.sdf.dispose() })
      shapes.forEach((g) => g.dispose())
      ;[...materials, ...skins, bright, blur, develop].forEach((m) => m.dispose()); [...raws, ...small, ...rts].forEach((r) => r.dispose())
      post.dispose(); quad.geometry.dispose()
      renderer.dispose(); renderer.forceContextLoss()
      canvas.remove()
    },
  }
}
