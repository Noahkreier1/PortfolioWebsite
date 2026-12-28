import { useRef } from 'react'
import Stops from '../lib/Stops'
import { useScene } from '../lib/useScene'
import Logo from '../../components/Logo'
import { BOX, ITEM, LAYERS, PAGE } from './exploded/layout'
import { createExploded } from './exploded/engine'

const u = (n) => `calc(var(--u) * ${n})`

/* Startlage steht schon im HTML, danach übernimmt engine.js */
function Box({ k, className = '', children }) {
  const [x, y, w, h, r] = BOX[k].d
  return (
    <div data-box={k} className={className} style={{ transform: `translate(${u(x)}, ${u(y)})`, width: u(w), height: u(h), borderRadius: u(r) }}>
      {children}
    </div>
  )
}
function Inside({ children }) {
  return <div data-inside="" style={{ transform: `translate(0, ${u(-BOX.inner.d[1])})` }}>{children}</div>
}
function Item({ k, className = '', children }) {
  const [x, y, s, o] = ITEM[k].d
  return (
    <div data-item={k} className={`cz-exploded-item ${className}`} style={{ transform: `translate(${u(x)}, ${u(y)}) scale(${s})`, opacity: o }}>
      {children}
    </div>
  )
}
function Plane({ n, shadow, children }) {
  return (
    <div className={`cz-exploded-plane${shadow ? ' is-shadow' : ''}`} {...(shadow ? { 'data-shadow': n } : { 'data-plane': n })}>
      <div data-page="" style={{ transform: `translate(${u(-PAGE.d[0] / 2)}, ${u(-PAGE.d[1] / 2)})` }}>{children}</div>
    </div>
  )
}
const Pane = () => <Box k="pane" className="cz-exploded-pane" />

const Words = () => (
  <>
    <Item k="brot" className="cz-exploded-word">Brot</Item>
    <Item k="vom" className="cz-exploded-word">vom</Item>
    <Item k="berg" className="cz-exploded-word">Berg.</Item>
  </>
)

const Land = () => (
  <svg viewBox="0 0 1200 420" className="cz-exploded-land">
    <path fill="#2F8067" d="M0 230 130 120l70 62L330 60l120 128 90-70 150 150 130-120 140 116 120-96 120 90v210H0Z" />
    <path fill="#A5D3BC" d="m330 60 62 66-34 4-22 26-26-22-34 10Z M130 120l40 35-26 1-16 18-18-14-20 2Z M540 118l46 46-28-2-18 18-16-20-18 0Z" />
    <path fill="#1D6550" d="M0 300 190 200l150 96 190-110 200 130 230-140 240 130v114H0Z" />
    <path fill="#0A3B2F" d="M0 356c180-60 330-52 520-22s420 24 680-34v120H0Z" />
    <g fill="#062C23">
      {[[60, 352], [96, 344], [128, 350], [196, 330], [420, 330], [452, 338], [566, 346]].map(([x, y]) => (
        <path key={x} d={`m${x} ${y - 44} 15 50h-30Z`} />
      ))}
    </g>
  </svg>
)

const Loaf = () => (
  <svg viewBox="0 0 540 330" className="cz-exploded-loaf">
    <g className="cz-exploded-steam" fill="none" stroke="#FFEFD0" strokeWidth="9" strokeLinecap="round">
      <path d="M190 66c-22-20 20-34 0-58" />
      <path d="M262 56c-22-20 20-34 0-58" />
      <path d="M334 66c-22-20 20-34 0-58" />
    </g>
    <path fill="#8E3D10" d="M12 232C12 134 130 82 270 82s258 52 258 150c0 50-30 72-84 72H96c-54 0-84-22-84-72Z" />
    <path fill="#C4631C" d="M12 222C14 130 132 82 270 82s256 48 258 140c-8 38-44 50-96 50H108c-52 0-88-12-96-50Z" />
    <path fill="#E58A2B" d="M44 196C62 126 158 96 270 96c84 0 160 16 200 58-52-22-112-30-180-28-110 2-196 24-246 70Z" />
    {[0, 1, 2, 3].map((i) => (
      <g key={i} transform={`translate(${122 + i * 88} ${i === 0 || i === 3 ? 178 : 164}) rotate(24)`}>
        <path fill="#7A3009" d="M0-66C30-34 30 34 0 68-30 34-30-34 0-66Z" />
        <path fill="#FFD793" d="M4-56C28-28 26 32 2 60-16 30-16-26 4-56Z" />
      </g>
    ))}
    <g fill="#FFEFD0" opacity=".8">
      {[[70, 214], [84, 188], [166, 116], [212, 224], [250, 110], [300, 232], [338, 112], [388, 226], [430, 150], [476, 210], [494, 190], [152, 238]].map(([x, y], i) => (
        <circle key={x} cx={x} cy={y} r={2.5 + (i % 3)} />
      ))}
    </g>
  </svg>
)

const Cursor = () => (
  <svg viewBox="0 0 64 72" className="cz-exploded-cursor">
    <path d="M8 5v50l13-12 9 21 11-5-9-20h18Z" fill="#fff" stroke="#14110D" strokeWidth="4" strokeLinejoin="round" />
  </svg>
)

export default function Exploded() {
  const stage = useRef(null)
  useScene(stage, createExploded)
  return (
    <section className="cz-exploded" id="exploded" data-tone="dark">
      <div ref={stage} className="cz-exploded-stage">
        <p className="cz-exploded-end" aria-hidden="true">Sitzt.</p>
        <svg className="cz-exploded-lines" aria-hidden="true">
          {[0, 1, 2, 3].map((i) => <line key={i} data-axis={i} strokeDasharray="7 6" />)}
        </svg>
        <div className="cz-exploded-camera" aria-hidden="true">
          <div className="cz-exploded-model">
            <Plane n={0} shadow><Box k="frame" className="cz-exploded-ground" /></Plane>
            <div className="cz-exploded-plane cz-exploded-back" data-back="">
              <div data-page="" style={{ transform: `translate(${u(-PAGE.d[0] / 2)}, ${u(-PAGE.d[1] / 2)})` }}>
                <Box k="frame" className="cz-exploded-frame" />
                <Item k="mark" className="cz-exploded-mark"><Logo /></Item>
              </div>
            </div>
            <Plane n={0}>
              <Box k="frame" className="cz-exploded-frame" />
              <Item k="bar" className="cz-exploded-bar"><i /><i /><i /><span>fluhmatt.example</span></Item>
            </Plane>
            <Plane n={1}><Box k="inner" className="cz-exploded-color" /></Plane>
            <Plane n={2}>
              <Box k="inner" className="cz-exploded-raster">
                <div data-grid="wide">{Array.from({ length: 12 }, (_, i) => <i key={i} />)}</div>
                <div data-grid="slim">{Array.from({ length: 4 }, (_, i) => <i key={i} />)}</div>
              </Box>
            </Plane>
            <Plane n={3} shadow><Box k="inner" className="cz-exploded-clip"><Inside>
              <Item k="sun" className="cz-exploded-sun" />
              <Item k="loaf"><div className="cz-exploded-loafshade" /></Item>
            </Inside></Box></Plane>
            <Plane n={3}>
              <Pane />
              <Box k="inner" className="cz-exploded-clip"><Inside>
                <Item k="sun" className="cz-exploded-sun" />
                <Item k="land"><Land /></Item>
                <Item k="loaf"><Loaf /></Item>
              </Inside></Box>
            </Plane>
            <Plane n={4} shadow><Words /></Plane>
            <Plane n={4}>
              <Pane />
              <Item k="name" className="cz-exploded-name">Fluhmatt</Item>
              <Item k="links" className="cz-exploded-links"><span>Brote</span><span>Backstube</span><span>Besuch</span></Item>
              <Words />
              <Item k="lead" className="cz-exploded-lead">Sauerteig aus dem Holzofen,<br />gebacken auf 1400 Metern.</Item>
            </Plane>
            <Plane n={5} shadow>
              <Item k="order" className="cz-exploded-cta">Brot vorbestellen</Item>
              <Item k="badge" className="cz-exploded-badge" />
              <Item k="navcta" className="cz-exploded-navcta">Bestellen</Item>
            </Plane>
            <Plane n={5}>
              <Pane />
              <Item k="island" className="cz-exploded-island" />
              <Item k="navcta" className="cz-exploded-navcta">Bestellen</Item>
              <Item k="burger" className="cz-exploded-burger"><i /><i /></Item>
              <Item k="order"><div data-press="" className="cz-exploded-cta">Brot vorbestellen</div></Item>
              <Item k="badge" className="cz-exploded-badge"><span>Ab 6 Uhr<br />ofenwarm</span></Item>
            </Plane>
            <Plane n={6}><Pane /><Box k="inner" className="cz-exploded-light" /></Plane>
            <Plane n={7}>
              <Pane />
              <Item k="trail">
                <svg data-trail="" viewBox="0 0 1200 750" className="cz-exploded-trail">
                  <path d="M250 676C420 560 620 640 700 470S900 180 1080 96" fill="none" strokeWidth="8" strokeDasharray="1 20" strokeLinecap="round" />
                </svg>
              </Item>
              <div data-cursor="" className="cz-exploded-item"><i data-ring="" /><Cursor /></div>
            </Plane>
          </div>
        </div>
        <svg className="cz-exploded-lines" aria-hidden="true">
          {LAYERS.map((l, i) => <g key={l} data-leader={i}><line /><circle r="4" /></g>)}
        </svg>
        <div className="cz-exploded-labels" aria-hidden="true">
          {LAYERS.map((l) => <span key={l}>{l}</span>)}
        </div>
        <div className="cz-exploded-copy cz-pad">
          <h2 className="cz-title cz-rise">Webseite, zerlegt.</h2>
          <p className="cz-text cz-rise" style={{ '--i': 1 }}>
            <span className="cz-exploded-moving">Scrollen Sie weiter: Eine erfundene Bäckerei löst sich in ihre Schichten auf und setzt sich fürs Handy neu zusammen.</span>
            <span className="cz-exploded-still">Die Seite einer erfundenen Bäckerei, zerlegt in ihre acht Schichten.</span>
          </p>
        </div>
      </div>
      <Stops at={[300]} />
    </section>
  )
}
