/* Haltepunkte in Bildschirmhöhen ab Anfang des Abschnitts (Prozent). Für Finger rasten sie per CSS ein (crazy.css).
   calm: Auch Maus und Trackpad gehen hier Bild für Bild (smoothScroll.js). */
export default function Stops({ at, calm }) {
  return at.map((n) => <i key={n} className="cz-stop" data-calm={calm ? '' : undefined} style={{ top: `calc(var(--lvh) * ${n})` }} aria-hidden="true" />)
}
