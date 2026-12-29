import { clamp, damp, smooth, trackProgress, compiled } from '../../lib/useScene'
import { drawPosters } from './posters'

/* Eine Wand aus Würfeln, ein einziger Zeichenaufruf. Jeder Würfel trägt vier Seiten (Rot, Plakat 1 bis 3) und
   dreht sich um seine waagrechte Achse. Während der Drehung schrumpft er gerade so weit, dass er in sein Feld passt. */
const QUARTER = Math.PI / 2
const SPREAD = 2.4 // je grösser, desto schmaler die Welle

const VERT = `#version 300 es
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNor;
layout(location=2) in vec3 aUv; // xy, z = Seite
layout(location=3) in vec4 aCell; // Spalte, Zeile, Winkel, Hub
uniform vec4 uView; // Breite, Höhe, Kante, Kameraabstand
uniform vec2 uGrid; // Spalten, Zeilen
out vec2 vUv, vCell; out vec3 vN, vP; flat out float vSide;
void main(){
  float a = aCell.z, c = cos(a), s = sin(a), e = uView.z;
  float k = 1. / (abs(c) + abs(s));
  vec3 p = aPos * k;
  p = vec3(p.x, c*p.y - s*p.z, s*p.y + c*p.z);
  vN = vec3(aNor.x, c*aNor.y - s*aNor.z, s*aNor.y + c*aNor.z);
  p = p * e + vec3((aCell.x + .5 - uGrid.x*.5) * e, (uGrid.y*.5 - aCell.y - .5) * e, -e*.5 + aCell.w * e);
  vP = p;
  vUv = (aCell.xy + vec2(aUv.x, 1. - aUv.y)) / uGrid;
  vCell = aUv.xy; vSide = aUv.z;
  float w = uView.w - p.z, f = uView.w * 1.6;
  gl_Position = vec4(p.x / (uView.x*.5) * uView.w, p.y / (uView.y*.5) * uView.w, (p.z / f * -1.) * w, w);
}`
const FRAG = `#version 300 es
precision highp float;
in vec2 vUv, vCell; in vec3 vN, vP; flat in float vSide;
uniform sampler2D uA, uB, uC;
uniform float uEye, uEdge;
out vec4 color;
void main(){
  vec3 a = texture(uA, vUv).rgb, b = texture(uB, vUv).rgb, d = texture(uC, vUv).rgb;
  vec3 c = vSide < -.5 ? vec3(.05,.04,.04) : vSide < .5 ? vec3(.855,.161,.110) : vSide < 1.5 ? a : vSide < 2.5 ? b : d;
  vec3 N = normalize(vN), V = normalize(vec3(0.,0.,uEye) - vP), L = normalize(vec3(-.25,.75,.9));
  // Von vorn genau die Plakatfarbe; gekippt nimmt die Fläche Licht an oder verliert es
  float turned = smoothstep(.0, .08, 1. - N.z);
  float light = mix(1., .30 + .85 * max(dot(N, L), 0.), turned);
  float gloss = pow(max(dot(reflect(-V, N), L), 0.), 22.) * turned * .55;
  // Kante: oben ein feines Licht, unten ein feiner Schatten
  vec2 q = min(vCell, 1. - vCell) / uEdge;
  float seam = 1. - smoothstep(.4, 1.6, min(q.x, q.y));
  c = c * light + gloss;
  c = mix(c, c * .78, seam * .8);
  c += (1. - smoothstep(0., 1.8, abs((1. - vCell.y) / uEdge - 2.2))) * .06;
  color = vec4(c, 1.);
}`

/* Würfel: vier Seiten in Drehrichtung, dazu dunkle Stirnseiten */
function cube() {
  const pos = [], nor = [], uv = [], index = []
  const face = (map, n, side) => {
    const at = pos.length / 3
    for (const [x, y] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { pos.push(...map(x - 0.5, y - 0.5)); nor.push(...n); uv.push(x, y, side) }
    index.push(at, at + 1, at + 2, at, at + 2, at + 3)
  }
  for (let k = 0; k < 4; k++) {
    // Seite k steht vorn, wenn der Würfel um k Viertel gedreht ist
    const c = Math.round(Math.cos(-k * QUARTER)), s = Math.round(Math.sin(-k * QUARTER))
    face((x, y) => [x, c * y - s * 0.5, s * y + c * 0.5], [0, -s, c], k)
  }
  face((x, y) => [0.5, y, -x], [1, 0, 0], -1)
  face((x, y) => [-0.5, y, x], [-1, 0, 0], -1)
  return { pos, nor, uv, index }
}

export async function createBoard({ el, reduced, coarse, dpr }) {
  const section = el.parentElement
  const canvas = document.createElement('canvas')
  canvas.className = 'cz-board-canvas'
  canvas.setAttribute('aria-hidden', 'true')
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: true, powerPreference: 'high-performance' })
  if (!gl) throw new Error('WebGL2 fehlt')
  const program = gl.createProgram()
  const shaders = [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]].map(([type, src]) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(program, s); return s })
  gl.linkProgram(program)
  await compiled(gl, [program])
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(shaders.map((s) => gl.getShaderInfoLog(s)).join(' ') || gl.getProgramInfoLog(program))
  await document.fonts?.load?.('800 100px "Inter Tight Variable"').catch(() => {})
  const at = (n) => gl.getUniformLocation(program, n)
  const u = { view: at('uView'), grid: at('uGrid'), eye: at('uEye'), edge: at('uEdge') }

  const mesh = cube()
  gl.bindVertexArray(gl.createVertexArray())
  const attr = (loc, data, size) => { gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0) }
  attr(0, mesh.pos, 3); attr(1, mesh.nor, 3); attr(2, mesh.uv, 3)
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(mesh.index), gl.STATIC_DRAW)
  const cells = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, cells)
  gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(3, 1)
  gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE)
  gl.useProgram(program)
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic')
  const textures = ['uA', 'uB', 'uC'].map((name, i) => { gl.uniform1i(at(name), i); return gl.createTexture() })
  el.prepend(canvas)

  let W = 0, H = 0, cols = 0, rows = 0, s = 1, tiles = [], data = new Float32Array(0), q = -1
  const hash = (i, j) => { const n = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return n - Math.floor(n) }

  const layout = () => {
    const tall = W / H < 0.9
    cols = tall ? 8 : 16
    s = W / cols
    rows = Math.ceil(H / s - 0.02)
    const scale = Math.min(dpr, 2048 / W, 2048 / (rows * s))
    drawPosters({ cols, rows, s, tall, head: (rows * s - H) / 2 + 76 }, scale).forEach((image, i) => {
      gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, textures[i])
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
      gl.generateMipmap(gl.TEXTURE_2D)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      if (aniso) gl.texParameteri(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4)
      image.width = image.height = 0 // Speicher sofort freigeben
    })
    tiles = []
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      // Die Welle läuft von unten links nach oben rechts, jede Fläche mit etwas eigenem Kopf
      const wave = ((rows - 1 - j) / rows) * 0.62 + (i / cols) * 0.26 + hash(i, j) * 0.12
      tiles.push({ i, j, wave, spin: 1, wait: 0 })
    }
    data = new Float32Array(tiles.length * 4)
    gl.bindBuffer(gl.ARRAY_BUFFER, cells); gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW)
  }

  /* Eine Fläche unter Maus oder Finger dreht sich einmal ganz durch, ihre Nachbarn kurz danach */
  const poke = (e, reach) => {
    const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / s, y = (e.clientY - r.top) / s
    for (const t of tiles) {
      const d = Math.hypot(t.i + 0.5 - x, t.j + 0.5 - (y + (rows - H / s) / 2))
      if (d < reach && t.spin >= 1 && !t.wait) { t.spin = 0; t.wait = d * 0.07 }
    }
  }
  const onMove = (e) => { if (e.pointerType !== 'touch') poke(e, 0.75) }
  const onClick = (e) => poke(e, coarse ? 2.3 : 3.2)
  if (!reduced) { el.addEventListener('pointermove', onMove, { passive: true }); el.addEventListener('click', onClick) }

  return {
    enter() { q = -1 },
    resize(w, h) {
      if (!w || !h) return
      const fresh = w !== W || Math.abs(h - H) > 1
      W = w; H = h
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr)
      if (fresh) layout()
    },
    frame(t, dt) {
      if (!cols) return
      const p = trackProgress(section, el)
      const seen = clamp(1 - section.getBoundingClientRect().top / H)
      // 0 Rot, 1 bis 3 die Plakate: Das erste dreht sich schon beim Hereinfahren auf
      const goal = reduced ? 1 : clamp((seen - 0.35) / 0.65) + clamp((p - 0.1) / 0.36) + clamp((p - 0.56) / 0.36)
      q = q < 0 || reduced ? goal : damp(q, goal, coarse ? 16 : 12, dt)
      if (Math.abs(q - goal) < 0.0004) q = goal

      let n = 0
      for (const c of tiles) {
        let a = 0
        for (let k = 0; k < 3; k++) a += smooth(0, 1, clamp(q - k) * (1 + SPREAD) - c.wave * SPREAD)
        if (c.wait > 0) c.wait = Math.max(0, c.wait - dt)
        else if (c.spin < 1) c.spin = Math.min(1, c.spin + dt / 1.05)
        const e = c.spin < 0.5 ? 4 * c.spin ** 3 : 1 - (-2 * c.spin + 2) ** 3 / 2
        data[n++] = c.i; data[n++] = c.j; data[n++] = (a + (e % 1) * 4) * QUARTER; data[n++] = Math.sin(Math.PI * c.spin) * 0.35 * (c.spin < 1 ? 1 : 0)
      }
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.clearColor(0.043, 0.039, 0.035, 1)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      gl.bindBuffer(gl.ARRAY_BUFFER, cells); gl.bufferSubData(gl.ARRAY_BUFFER, 0, data)
      const eye = Math.max(W, H) * 1.5
      gl.uniform4f(u.view, W, H, s, eye); gl.uniform2f(u.grid, cols, rows)
      gl.uniform1f(u.eye, eye); gl.uniform1f(u.edge, 1 / s)
      gl.drawElementsInstanced(gl.TRIANGLES, mesh.index.length, gl.UNSIGNED_SHORT, 0, tiles.length)

      // Kopfzeile und Browserleiste wechseln mit dem Plakat, das oben steht
      const top = Math.floor(q + 0.2), tone = top === 1 || top === 3 ? 'dark' : 'light'
      if (section.dataset.tone !== tone || section.dataset.poster !== String(top)) {
        section.dataset.tone = tone; section.dataset.poster = top
        section.style.backgroundColor = ['', '#F4F3EF', '#1B3FD0', '#FFB3C7'][top]
        window.dispatchEvent(new Event('cz-tone'))
      }
    },
    destroy() {
      el.removeEventListener('pointermove', onMove); el.removeEventListener('click', onClick)
      gl.getExtension('WEBGL_lose_context')?.loseContext()
      canvas.remove()
    },
  }
}
