import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { usePageMeta } from '../lib/usePageMeta'
import { smoothScroll } from '../crazy/lib/smoothScroll'
import { steadyHeight } from '../crazy/lib/steadyHeight'
import Logo from '../components/Logo'
import Opening from '../crazy/scenes/Opening'
import Board from '../crazy/scenes/Board'
import Fluid from '../crazy/scenes/Fluid'
import Particles from '../crazy/scenes/Particles'
import Gravity from '../crazy/scenes/Gravity'
import Exploded from '../crazy/scenes/Exploded'
import Finale from '../crazy/scenes/Finale'
/* Als Text statt als Datei: So steht das CSS schon im vorgerenderten HTML,
   und auf den übrigen Seiten wird nichts davon geladen. */
import base from '../crazy/crazy.css?inline'
import opening from '../crazy/scenes/opening.css?inline'
import board from '../crazy/scenes/board.css?inline'
import fluid from '../crazy/scenes/fluid.css?inline'
import particles from '../crazy/scenes/particles.css?inline'
import gravity from '../crazy/scenes/gravity.css?inline'
import exploded from '../crazy/scenes/exploded.css?inline'
import finale from '../crazy/scenes/finale.css?inline'

const css = [base, opening, board, fluid, particles, gravity, exploded, finale].join('\n')

export default function CrazyMode() {
  usePageMeta(
    'Crazy Mode',
    'Der Spielplatz von Zurio: Chrom, Drehtafel, Flüssigkeit, Partikel und Schwerkraft. Alles live im Browser berechnet, zum Anfassen.'
  )
  const page = useRef(null)
  const head = useRef(null)

  useEffect(() => {
    const top = () => window.scrollTo({ top: 0, behavior: 'instant' })
    top()
    const loose = steadyHeight(page.current)
    const release = smoothScroll()
    // Auch beim Verlassen: Sonst gleitet die nächste Seite sichtbar von ganz unten nach oben
    return () => { release(); loose(); top() }
  }, [])

  /* Kopfzeile und Browserleiste folgen der Welt, die gerade oben steht (data-tone="light" = helle Schrift).
     Dazu bekommt jeder Abschnitt einmalig data-seen, sobald er gut zur Hälfte im Bild ist: Dann steigen seine Texte ein. */
  useEffect(() => {
    const sections = [...page.current.querySelectorAll('section[data-tone]')]
    let meta = document.querySelector('meta[name="theme-color"]')
    const before = meta?.content
    if (!meta) { meta = document.createElement('meta'); meta.name = 'theme-color'; document.head.append(meta) }
    let raf = 0
    let current = ''
    const look = () => {
      raf = 0
      const vh = window.innerHeight
      for (const s of sections) {
        const r = s.getBoundingClientRect()
        if (r.top < vh * 0.5 && r.bottom > 0) s.dataset.seen = ''
        if (r.top <= 36 && r.bottom > 36 && s.id + s.dataset.tone !== current) {
          current = s.id + s.dataset.tone
          head.current.dataset.tone = s.dataset.tone
          meta.content = getComputedStyle(s).backgroundColor
        }
      }
    }
    const queue = () => { if (!raf) raf = requestAnimationFrame(look) }
    page.current.dataset.live = ''
    look()
    window.addEventListener('scroll', queue, { passive: true })
    window.addEventListener('resize', queue)
    window.addEventListener('cz-tone', queue) // Eine Welt hat ihren Ton gewechselt (Board)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('scroll', queue)
      window.removeEventListener('resize', queue)
      window.removeEventListener('cz-tone', queue)
      if (before === undefined) meta.remove(); else meta.content = before
    }
  }, [])

  return (
    <div ref={page} className="cz">
      <style dangerouslySetInnerHTML={{ __html: css }} />
      <header ref={head} className="cz-head cz-pad" data-tone="light">
        <Link to="/" aria-label="Zurio, zur Startseite"><Logo /></Link>
        <Link to="/" className="cz-back">Zur normalen Seite</Link>
      </header>
      <main id="main">
        <Opening />
        <Board />
        <Fluid />
        <Particles />
        <Gravity />
        <Exploded />
        <Finale />
      </main>
    </div>
  )
}
