import { useRef } from 'react'
import { useScene } from '../crazy/lib/useScene'
import { strings } from '../lib/logoStrings'

/* Atempause in der Seitenmitte: die drei Linien des Logos, quer über den ganzen Bildschirm gespannt.
   Sie zeichnen sich einmal beim Hinscrollen und stehen danach still. */
const layout = (w, h) => {
  const s = Math.min(h * 0.74, w * 0.8)
  return { s, cx: w < 640 ? w / 2 : w * 0.62, cy: h / 2 }
}

export default function LogoBand() {
  const stage = useRef(null)
  useScene(stage, (ctx) => strings({ ...ctx, still: true }, layout))
  return (
    <div className="logo-band" aria-hidden="true">
      <div ref={stage} className="logo-band-stage" />
    </div>
  )
}
