import { useEffect } from 'react'

const DEFAULT_TITLE = 'Zurio – Webagentur Winterthur | Fixpreis, in 2 Wochen online'
const DEFAULT_DESCRIPTION =
  'Webseiten für Schweizer KMU aus Winterthur: individuell gestaltet und programmiert, zum verbindlichen Fixpreis und in ein bis zwei Wochen online.'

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
  if (typeof document === 'undefined') {
    serverMeta = { title: title ? `${title} · Zurio` : null, description: description || DEFAULT_DESCRIPTION }
  }
  useEffect(() => {
    document.title = title ? `${title} · Zurio` : DEFAULT_TITLE
    document
      .querySelector('meta[name="description"]')
      ?.setAttribute('content', description || DEFAULT_DESCRIPTION)
  }, [title, description])
}
