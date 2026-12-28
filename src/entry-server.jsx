import { StrictMode } from 'react'
import { Writable } from 'node:stream'
import { renderToPipeableStream } from 'react-dom/server'
import { StaticRouter } from 'react-router-dom'
import App from './App.jsx'
import { takeServerMeta } from './lib/usePageMeta'

/* Rendert eine Route zu HTML (für scripts/prerender.js). Wartet, bis auch
   nachgeladene Unterseiten fertig sind, damit das HTML vollständig ist. */
export function render(url) {
  return new Promise((resolve, reject) => {
    let html = ''
    const sink = new Writable({
      write(chunk, _encoding, done) {
        html += chunk
        done()
      },
      final(done) {
        resolve({ html, meta: takeServerMeta() })
        done()
      },
    })
    const stream = renderToPipeableStream(
      <StrictMode>
        <StaticRouter location={url}>
          <App />
        </StaticRouter>
      </StrictMode>,
      {
        onAllReady: () => stream.pipe(sink),
        onShellError: reject,
        onError: reject,
      },
    )
  })
}
