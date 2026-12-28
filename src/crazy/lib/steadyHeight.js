/* Manche Handy-Browser ändern lvh, sobald die Adressleiste ein- oder ausfährt. Alle Welten würden dabei höher oder
   niedriger und die Seite spränge. Darum gilt auf Touchgeräten die grösste gesehene Höhe, bis sich die Breite ändert. */
export function steadyHeight(root) {
  if (!window.matchMedia('(pointer: coarse)').matches) return () => {}
  const probe = document.createElement('div')
  probe.style.cssText = 'position:fixed;top:0;left:0;width:0;height:100lvh;visibility:hidden;pointer-events:none'
  document.body.append(probe)
  let width = 0, height = 0
  const read = () => {
    const h = Math.max(probe.offsetHeight, window.innerHeight), w = window.innerWidth
    if (w === width && h <= height) return
    // Stelle merken: welche Welt, und wie weit darin
    const grown = w === width && height
    const at = grown && [...root.querySelectorAll('section')].find((s) => s.getBoundingClientRect().bottom > 1)
    const r = at && at.getBoundingClientRect(), part = r && -r.top / r.height
    width = w; height = h
    root.style.setProperty('--lvh', `${h / 100}px`)
    if (at && window.scrollY > 0) {
      const n = at.getBoundingClientRect()
      const delta = n.top + part * n.height
      if (Math.abs(delta) > 1) window.scrollBy({ top: delta, behavior: 'instant' })
    }
  }
  read()
  window.addEventListener('resize', read)
  return () => { window.removeEventListener('resize', read); probe.remove() }
}
