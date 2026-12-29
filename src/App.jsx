import { lazy, Suspense } from 'react'
import { Routes, Route } from 'react-router-dom'
import Home from './pages/Home'

// Unterseiten erst laden, wenn sie gebraucht werden: Die Startseite lädt dadurch schneller
const CaseInspireDay = lazy(() => import('./pages/CaseInspireDay'))
const WebsiteCheck = lazy(() => import('./pages/WebsiteCheck'))
const CrazyMode = lazy(() => import('./pages/CrazyMode'))
const Impressum = lazy(() => import('./pages/Impressum'))
const Datenschutz = lazy(() => import('./pages/Datenschutz'))
const AGB = lazy(() => import('./pages/AGB'))
const NotFound = lazy(() => import('./pages/NotFound'))

// Der Router kommt von aussen: BrowserRouter im Browser (main.jsx), StaticRouter beim Vorrendern
export default function App() {
  return (
    <div className="min-h-screen" style={{ background: 'var(--color-bg)' }}>
      <Suspense fallback={null}>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/referenzen/inspireday" element={<CaseInspireDay />} />
        <Route path="/website-check" element={<WebsiteCheck />} />
        <Route path="/crazy-mode" element={<CrazyMode />} />
        <Route path="/impressum" element={<Impressum />} />
        <Route path="/datenschutz" element={<Datenschutz />} />
        <Route path="/agb" element={<AGB />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
      </Suspense>
    </div>
  )
}
