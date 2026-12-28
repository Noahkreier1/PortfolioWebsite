import { useRef } from 'react'
import { Link } from 'react-router-dom'
import { useScene } from '../lib/useScene'
import { strings } from '../../lib/logoStrings'

/* Lage des Zeichens im Schlussbild */
const layout = (w, h, host) => {
  const beside = h < 500 && w < window.innerWidth * 0.7 // Telefon quer, siehe CSS
  const portrait = !beside && w / h < 0.9
  // Hochformat: Das Zeichen nimmt genau den Platz zwischen Kopfzeile und Titel (1.07 = Höhe samt Linienstärke)
  const free = host.querySelector('.cz-finale-copy').offsetTop - 72 - 28
  const s = portrait ? Math.min(w * 0.74, free / 1.07) : beside ? Math.min(w * 0.74, (h - 136) / 1.07) : Math.min(h * 0.7, w * 0.42)
  const cx = portrait || beside ? w / 2 : w * 0.73, cy = portrait ? 72 + free / 2 : beside ? 8 + h / 2 : h * 0.49
  return { s, cx, cy }
}

export default function Finale() {
  const stage = useRef(null)
  useScene(stage, (ctx) => strings(ctx, layout))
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
