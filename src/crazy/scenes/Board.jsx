import { useRef } from 'react'
import { useScene } from '../lib/useScene'
import { createBoard } from './board/engine'

/* Drehtafel: eine Wand aus Würfeln. Beim Scrollen dreht eine Welle sie von Plakat zu Plakat,
   Maus oder Finger lassen einzelne Flächen durchdrehen. */
export default function Board() {
  const stage = useRef(null)
  useScene(stage, createBoard, '150%')
  return (
    <section className="cz-board" id="board" data-tone="light">
      <div ref={stage} className="cz-board-stage">
        <h2 className="cz-title cz-board-title">Creative</h2>
        <p className="cz-board-copy">
          <span className="cz-board-mouse">Fahren Sie mit der Maus über die Tafel.</span>
          <span className="cz-board-touch">Tippen Sie auf die Tafel.</span>
        </p>
      </div>
    </section>
  )
}
