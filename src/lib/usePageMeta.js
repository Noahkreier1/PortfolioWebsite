import { useEffect } from 'react'

/* Startseite: einzige Quelle für Titel und Beschreibung. scripts/prerender.js schreibt
   beides in den HTML-Kopf, damit HTML und Browser nie verschiedene Titel zeigen. */
const DEFAULT_TITLE = 'Zurio – Webdesign Winterthur: Webseiten zum Fixpreis'
const DEFAULT_DESCRIPTION =
  'Zurio ist ein Webstudio aus Winterthur. Wir gestalten und programmieren Webseiten für Schweizer KMU: Fixpreis ab CHF 700, meist in ein bis zwei Wochen online.'

/* Beim Vorrendern (ohne Browser) gemerkt und von scripts/prerender.js in den
   HTML-Kopf der jeweiligen Seite geschrieben */
let serverMeta = null
export function takeServerMeta() {
  const meta = serverMeta
  serverMeta = null
  return meta
}

/* Setzt Titel und Meta-Description pro Seite: im vorgerenderten HTML und beim Seitenwechsel im Browser */
export function usePageMeta(title, description) {
  const fullTitle = title ? `${title} · Zurio` : DEFAULT_TITLE
  const fullDescription = description || DEFAULT_DESCRIPTION
  if (typeof document === 'undefined') {
    serverMeta = { title: fullTitle, name: title || null, description: fullDescription }
  }
  useEffect(() => {
    document.title = fullTitle
    document.querySelector('meta[name="description"]')?.setAttribute('content', fullDescription)
  }, [fullTitle, fullDescription])
}
