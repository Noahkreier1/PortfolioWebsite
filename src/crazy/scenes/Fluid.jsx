import { useRef } from 'react'
import { useScene } from '../lib/useScene'
import { createFluid } from './fluid/liquid'

/* Echte Strömungssimulation auf der Grafikkarte. Der Titel schwimmt in der Farbe:
   das h2 bestimmt Lage und Umbruch, gezeichnet wird er in der Flüssigkeit. */
export default function Fluid() {
  const stage = useRef(null)
  useScene(stage, createFluid, '230%')
  return (
    <section className="cz-fluid" id="fluid" data-tone="light">
      <div ref={stage} className="cz-fluid-stage">
        <div className="cz-fluid-body cz-pad">
          <h2 className="cz-title cz-fluid-title">
            <span>Rühren</span>{' '}
            <span><span>Sie</span>{' '}<span>um.</span></span>
          </h2>
          <p className="cz-text cz-fluid-copy">
            <span className="cz-fluid-move">Eine echte Flüssigkeit, live berechnet. Fahren Sie mit der Maus oder dem Finger hindurch.</span>
            <span className="cz-fluid-still">Eine echte Flüssigkeit, berechnet in Ihrem Browser.</span>
          </p>
        </div>
      </div>
    </section>
  )
}
