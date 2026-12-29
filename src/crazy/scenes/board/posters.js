/* Drei Plakate, gezeichnet genau im Raster der Tafel (s = Kantenlänge einer Fläche in Pixeln).
   Alles in 2D und einmalig; danach liegen sie als Texturen auf den Würfeln. */
export const RED = '#DA291C', BLUE = '#1B3FD0', PINK = '#FFB3C7', ORANGE = '#FF7A1A', PAPER = '#F4F3EF', INK = '#0B0A09'
const FONT = (size) => `800 ${size}px "Inter Tight Variable", "Inter Tight", "Helvetica Neue", Arial, sans-serif`

const quarter = (c, x, y, s, turn, color) => {
  const [cx, cy, a] = [[x, y, 0], [x + s, y, 0.5], [x + s, y + s, 1], [x, y + s, 1.5]][turn % 4]
  c.fillStyle = color
  c.beginPath(); c.moveTo(cx, cy); c.arc(cx, cy, s, a * Math.PI, (a + 0.5) * Math.PI); c.fill()
}
const disc = (c, x, y, r, color) => { c.fillStyle = color; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill() }
/* Wort genau auf eine Breite bringen; y ist die Grundlinie. Gibt die Schriftgrösse zurück */
const fit = (c, word, x, y, width, color) => {
  c.font = FONT(100); c.letterSpacing = '-4px'
  const m = c.measureText(word), box = m.actualBoundingBoxLeft + m.actualBoundingBoxRight
  const k = width / box
  c.font = FONT(100 * k); c.letterSpacing = `${-4 * k}px`
  c.fillStyle = color; c.textAlign = 'left'; c.textBaseline = 'alphabetic'
  c.fillText(word, x + m.actualBoundingBoxLeft * k, y)
  return 73 * k // Versalhöhe
}

/* 1: grosses Wort, grosse Form */
function big(c, { cols, rows, s, tall }) {
  const W = cols * s, H = rows * s
  c.fillStyle = PAPER; c.fillRect(0, 0, W, H)
  if (tall) {
    disc(c, W * 0.62, 4.5 * s, 2.6 * s, RED)
    c.fillStyle = BLUE; c.fillRect(0, 4 * s, 3 * s, 3 * s)
    quarter(c, 3 * s, 5 * s, 2 * s, 3, PINK)
    const base = Math.min(rows - 4, Math.round(rows * 0.74)) * s
    const cap = fit(c, 'TIVE', s * 0.45, base, W - s * 0.9, INK)
    fit(c, 'CREA', s * 0.45, base - cap - s * 0.4, W - s * 0.9, INK)
  } else {
    const base = (rows - 2) * s, r = Math.min(3, (rows - 4) / 2 + 0.4) * s
    disc(c, 11.5 * s, r + s * 0.8, r, RED)
    c.fillStyle = BLUE; c.fillRect(2 * s, s, 3 * s, 3 * s)
    quarter(c, 5 * s, s, 3 * s, 3, PINK)
    fit(c, 'CREATIVE', s * 0.5, base, W - s, INK)
  }
}

/* 2: das Wort als Muster, Zeile für Zeile versetzt */
function wave(c, { cols, rows, s, tall, head }) {
  const W = cols * s, H = rows * s
  c.fillStyle = BLUE; c.fillRect(0, 0, W, H)
  const width = tall ? W * 1.7 : W * 0.72
  c.font = FONT(100); c.letterSpacing = '-4px'
  const m = c.measureText('CREATIVE').width
  const cap = (73 * width) / m, step = cap * 1.17, gap = width * 0.05
  let i = 0
  for (let y = head + cap; /* oben frei für die Kopfzeile */ y < H + cap; y += step, i++) {
    const shift = -((Math.sin(i * 0.95) * 0.5 + 0.5) * width * 0.75)
    for (let k = 0; k < 4; k++) fit(c, 'CREATIVE', shift + k * (width + gap) - (width + gap), y, width, i % 4 === 2 ? ORANGE : (i + k) % 2 ? PAPER : PINK)
  }
}

/* 3: jeder Buchstabe ein Feld aus 2 × 2 Flächen, darum herum Viertelkreise */
function grid(c, { cols, rows, s, tall }) {
  c.fillStyle = PINK; c.fillRect(0, 0, cols * s, rows * s)
  const rand = ((n) => () => ((n = (n * 16807) % 2147483647) - 1) / 2147483646)(77)
  const lines = tall ? ['CREA', 'TIVE'] : ['CREATIVE']
  const from = Math.max(2, Math.floor((rows - lines.length * 2) / 2))
  const tones = [RED, INK, BLUE, PAPER, ORANGE]
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const x = i * s, y = j * s, a = rand(), b = rand(), t = Math.floor(rand() * 4)
    if (j < 2 || a < 0.16) continue // oben ruhig, dort steht die Kopfzeile
    const one = tones[Math.floor(b * 5)], two = tones[(Math.floor(b * 5) + 2) % 5]
    if (a > 0.55) { c.fillStyle = two; c.fillRect(x, y, s, s) }
    if (a > 0.9) disc(c, x + s / 2, y + s / 2, s * 0.32, one)
    else quarter(c, x, y, s, t, one)
  }
  const back = [INK, RED, PAPER, BLUE, ORANGE, INK, PAPER, RED], front = [PAPER, PINK, RED, PAPER, INK, ORANGE, BLUE, PAPER]
  c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.letterSpacing = '0px'
  lines.forEach((line, r) => [...line].forEach((ch, n) => {
    const k = r * 4 + n, x = n * 2 * s, y = (from + r * 2) * s
    c.fillStyle = back[k]; c.fillRect(x, y, 2 * s, 2 * s)
    c.fillStyle = front[k]; c.font = FONT(2.05 * s)
    c.fillText(ch, x + s, y + s + 0.73 * 2.05 * s * 0.5)
  }))
}

export function drawPosters(layout, scale) {
  return [big, wave, grid].map((paint) => {
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(layout.cols * layout.s * scale); canvas.height = Math.round(layout.rows * layout.s * scale)
    const c = canvas.getContext('2d')
    c.scale(canvas.width / (layout.cols * layout.s), canvas.height / (layout.rows * layout.s))
    paint(c, layout)
    return canvas
  })
}
