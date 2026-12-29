/* Haltepunkte in Bildschirmhöhen ab Anfang des Abschnitts (Prozent). Maus und Trackpad gehen hier Bild für Bild
   (smoothScroll.js). Finger scrollen überall frei: Einrasten fühlt sich auf dem Handy wie Hängenbleiben an. */
export default function Stops({ at }) {
  return at.map((n) => <i key={n} className="cz-stop" data-calm="" style={{ top: `calc(var(--lvh) * ${n})` }} aria-hidden="true" />)
}
