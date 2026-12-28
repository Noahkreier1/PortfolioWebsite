import { useRef } from 'react'
import Stops from '../lib/Stops'
import { useScene } from '../lib/useScene'
import { createParticles } from './particles/engine'

const STEPS = [
  ['Am Anfang ist Chaos', 'Scrollen ordnet die Punkte. Maus oder Finger wirbelt sie wieder auf.'],
  ['Dann ein klares Ziel', 'Ein Gipfel, den man von weitem sieht. Und ein Weg hinauf.'],
  ['Daraus wird eine Marke', 'Drei Linien, ein Zeichen. Dieses hier gehört uns.'],
  ['Am Schluss Ihre Webseite', 'Dieselben Punkte, jetzt am richtigen Platz.'],
]

export default function Particles() {
  const track = useRef(null)
  const stage = useRef(null)

  useScene(stage, (ctx) => createParticles({
    ...ctx,
    track: track.current,
    steps: [...track.current.querySelectorAll('.cz-particles-step')],
  }), '360%')

  return (
    <section ref={track} className="cz-particles" id="particles" data-tone="light">
      <div ref={stage} className="cz-particles-stage" aria-hidden="true" />
      <div className="cz-particles-copy cz-pad">
        {STEPS.map(([title, text], i) => {
          const Title = i ? 'h3' : 'h2'
          return (
            <div key={title} className="cz-particles-leg">
              <div className="cz-particles-step">
                <Title className="cz-title cz-particles-title">{title}</Title>
                <p className="cz-text cz-particles-text">{text}</p>
              </div>
            </div>
          )
        })}
      </div>
      <Stops at={[0, 110, 220, 330]} calm />
    </section>
  )
}
