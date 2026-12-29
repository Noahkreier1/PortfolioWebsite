/* Material der Ballons: Studiolicht als Funktion statt als Bild (bleibt in jeder Auflösung scharf)
   und echte Eigenspiegelung. Dafür verfolgt jeder Bildpunkt den gespiegelten Strahl durch das
   Abstandsfeld des eigenen Buchstabens. Farben werden für das Glätten gestaucht ausgegeben (siehe unpack). */

const VERT = /* glsl */ `
varying vec3 vP, vN, vCam, vWN, vWP;
void main(){
  vP = position; vN = normal;
  vCam = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz;
  vec4 w = modelMatrix * vec4(position, 1.);
  vWP = w.xyz; vWN = mat3(modelMatrix) * normal;
  gl_Position = projectionMatrix * viewMatrix * w;
}`

const FRAG = /* glsl */ `
precision highp float;
precision highp sampler3D;
varying vec3 vP, vN, vCam, vWN, vWP;
uniform float uTime;
uniform vec2 uPointer;
#ifdef SELF
uniform sampler3D uSdf;
uniform vec3 uHalf, uCells;
uniform float uStep;
uniform mat4 uM;
float sd(vec3 p){
  vec3 lim = uHalf - uStep;
  vec3 q = clamp(p, -lim, lim);
  return texture(uSdf, ((q + uHalf) / uStep + .5) / uCells).r + length(p - q);
}
#endif

// Leuchtfläche: abgerundetes Rechteck in Blickrichtung c, weich um w
float panel(vec3 d, vec3 c, vec2 size, float w){
  c = normalize(c);
  float k = dot(d, c);
  if (k <= .05) return 0.;
  vec3 u = normalize(cross(vec3(0., 1., .001), c)), v = cross(c, u);
  vec2 q = abs(vec2(dot(d, u), dot(d, v)) / k) - size + .06;
  float r = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - .06;
  return smoothstep(w, -w, r);
}
vec3 studio(vec3 d, float w){
  float a = uPointer.x * .45, b = uPointer.y * .25;
  d.xz = mat2(cos(a), -sin(a), sin(a), cos(a)) * d.xz;
  d.yz = mat2(cos(b), sin(b), -sin(b), cos(b)) * d.yz;
  w = clamp(w, .012, .35);
  // Lichtstreifen, der alle paar Sekunden über das Metall wandert
  float run = mix(-2.2, 2.2, fract(uTime / 8.));
  float glint = smoothstep(.085 + w, .0, abs(d.x + d.y * .45 - run)) * smoothstep(-.1, .4, d.z);
  float y = d.y + .20 + .05 * sin(d.x * 2.6 + .6);
  vec3 low = mix(vec3(.050,.006,.008), vec3(.74,.060,.038), smoothstep(-.04, -.62, y));
  low = mix(low, vec3(.30,.016,.014), smoothstep(-.72, -1.1, y));
  vec3 high = mix(vec3(.055,.052,.062), vec3(.86,.85,.88), smoothstep(.06, .86, y));
  high *= mix(.55, 1.3, smoothstep(.02, .70, abs(d.x + .12)));
  high += vec3(.30,.30,.33) * smoothstep(.45, .85, abs(d.x + .05)) * smoothstep(-.1, .3, y);
  vec3 c = mix(low, high, smoothstep(-.02 - w, .02 + w, y));
  c *= mix(.16, 1., smoothstep(0., .15 + w, abs(y)));
  // Schwarze Fahnen hinter dem Objekt zeichnen die Kontur, wie in der Produktfotografie
  c = mix(c, vec3(.028,.010,.013), .88 * smoothstep(-.35, -.86, d.z));
  c += vec3(5.2,5.15,5.3) * panel(d, vec3(-.62,.66,.52), vec2(.46,.20), w);
  c += vec3(2.7,2.7,2.85) * panel(d, vec3(.86,.22,.50), vec2(.085,.95), w);
  c += vec3(1.1,1.08,1.15) * panel(d, vec3(-.96,.05,.30), vec2(.16,.62), w + .05);
  c += vec3(1.7,.42,.26) * panel(d, vec3(.15,-.88,.46), vec2(.62,.10), w + .06);
  c += vec3(1.5) * glint;
  return c;
}
void main(){
  vec3 V = normalize(vWP - cameraPosition);
  vec3 N = normalize(vWN);
  float nv = clamp(-dot(N, V), 0., 1.);
  vec3 R = reflect(V, N);
  float w = length(fwidth(R)) * .9;
  float fres = pow(1. - nv, 5.);
  float open = 1., hit = 0.;
  vec3 R2 = R, N2 = N;
#ifdef SELF
  vec3 n = normalize(vN);
  vec3 r = reflect(normalize(vP - vCam), n);
  // Umgebungsverdeckung aus dem Feld: in Kehlen und Ecken wird es dunkler
  open = clamp(sd(vP + n * .16) / .16, 0., 1.) * .5 + clamp(sd(vP + n * .42) / .42, 0., 1.) * .5;
  float t = .05;
  vec3 o = vP + n * .035, q = o;
  // Offene Flächen spiegeln sich nie selbst
  if (open < .995 || nv < .55) for (int i = 0; i < STEPS; i++) {
    q = o + r * t;
    if (any(greaterThan(abs(q), uHalf - uStep))) break;
    float d = sd(q);
    if (d < .010) { hit = 1.; break; }
    // Weit genug weg: Der Strahl trifft nichts mehr
    if (d > .34) break;
    t += max(d * .95, .024);
  }
  if (hit > .5) {
    vec2 e = vec2(uStep, 0.);
    vec3 g = normalize(vec3(sd(q + e.xyy) - sd(q - e.xyy), sd(q + e.yxy) - sd(q - e.yxy), sd(q + e.yyx) - sd(q - e.yyx)));
    N2 = normalize(mat3(uM) * g);
    R2 = normalize(mat3(uM) * reflect(r, g));
  }
#endif
  vec3 direct = studio(R, w);
  vec3 c = mix(direct, studio(R2, w + .12) * vec3(.80,.77,.80), hit);
  c *= vec3(.965,.96,.985) * mix(.42, 1., open);
  // Hauch von Farbe im flachen Winkel, wie bei bedampfter Folie
  c *= 1. + .10 * fres * vec3(.2, -.1, .6);
  float m = max(c.r, max(c.g, c.b));
  // Wurzel: So reichen 8 Bit pro Kanal, und das Glätten kostet nur halb so viel
  gl_FragColor = vec4(sqrt(max(c, 0.) / (1. + m)), 1.);
}`

export function balloonMaterial(THREE, shared, coarse, letter) {
  const defines = {}
  const uniforms = { uTime: shared.uTime, uPointer: shared.uPointer }
  if (letter) {
    defines.SELF = 1
    defines.STEPS = coarse ? 12 : 26
    Object.assign(uniforms, {
      uSdf: { value: letter.sdf }, uStep: { value: letter.step },
      uHalf: { value: new THREE.Vector3(...letter.half) }, uCells: { value: new THREE.Vector3(...letter.cells) },
      uM: { value: new THREE.Matrix4() },
    })
  }
  return new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, defines, uniforms })
}
