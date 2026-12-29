/* Vorrendern nach dem Build: schreibt für jede Seite eine fertige HTML-Datei nach dist/.
   Der Inhalt ist damit sichtbar, bevor JavaScript geladen ist; React übernimmt die
   Seite danach im Browser (main.jsx). Die Adressen ordnet vercel.json den Dateien zu. */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dist = path.join(root, 'dist')
const SITE = 'https://www.zurio.ch'

// Adresse → Datei in dist/ (Unterseiten zusätzlich in vercel.json eingetragen)
const ROUTES = {
  '/': 'index.html',
  '/referenzen/inspireday': 'referenzen/inspireday.html',
  '/website-check': 'website-check.html',
  '/crazy-mode': 'crazy-mode.html',
  '/impressum': 'impressum.html',
  '/datenschutz': 'datenschutz.html',
  '/agb': 'agb.html',
  // Unbekannte Adressen: Vercel liefert 404.html mit Status 404 aus
  '/404': '404.html',
}

const { render } = await import(pathToFileURL(path.join(root, 'dist-ssr/entry-server.js')).href)
const template = fs.readFileSync(path.join(dist, 'index.html'), 'utf8')
if (!template.includes('<div id="root"></div>')) throw new Error('dist/index.html: <div id="root"></div> fehlt')

const attr = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
const setMeta = (html, pattern, value) => {
  if (!pattern.test(html)) throw new Error(`Kopf-Eintrag fehlt: ${pattern}`)
  return html.replace(pattern, (_, start) => `${start}${value}`)
}

for (const [route, file] of Object.entries(ROUTES)) {
  const { html, meta } = await render(route)
  let page = template.replace('<div id="root"></div>', () => `<div id="root" data-route="${route}">${html}</div>`)

  // Jede Seite: eigener Titel, eigene Beschreibung und eigene Canonical-Adresse im HTML
  if (!meta?.title) throw new Error(`${route}: usePageMeta fehlt`)
  {
    const url = `${SITE}${route}`
    page = page.replace(/<title>[\s\S]*?<\/title>/, () => `<title>${meta.title.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</title>`)
    page = setMeta(page, /(<meta name="description" content=")[^"]*/, attr(meta.description))
    page = setMeta(page, /(<link rel="canonical" href=")[^"]*/, url)
    page = setMeta(page, /(<meta property="og:url" content=")[^"]*/, url)
    page = setMeta(page, /(<meta property="og:title" content=")[^"]*/, attr(meta.title))
    page = setMeta(page, /(<meta property="og:description" content=")[^"]*/, attr(meta.description))
    page = setMeta(page, /(<meta name="twitter:title" content=")[^"]*/, attr(meta.title))
    page = setMeta(page, /(<meta name="twitter:description" content=")[^"]*/, attr(meta.description))
  }

  if (route === '/404') {
    page = setMeta(page, /(<meta name="robots" content=")[^"]*/, 'noindex')
    page = page.replace(/\s*<link rel="canonical"[^>]*>/, '')
  }

  // Seitenname und Referenzliste gehören nur auf die Startseite, Unterseiten bekommen den Pfad «Zurio › Seite»
  if (route !== '/') {
    page = page.replace(/\s*(<!--[^>]*-->\s*)?<script type="application\/ld\+json" data-home>[\s\S]*?<\/script>/g, '')
    if (route !== '/404') {
      const crumbs = {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Zurio', item: `${SITE}/` },
          { '@type': 'ListItem', position: 2, name: meta.name, item: `${SITE}${route}` },
        ],
      }
      const json = JSON.stringify(crumbs).replace(/</g, '\\u003c')
      page = page.replace('</head>', () => `  <script type="application/ld+json">${json}</script>\n  </head>`)
    }
  }

  const target = path.join(dist, file)
  fs.mkdirSync(path.dirname(target), { recursive: true })
  fs.writeFileSync(target, page)
  console.log(`vorgerendert ${route.padEnd(24)} → dist/${file} (${Math.round(page.length / 1024)} KB)`)
}
