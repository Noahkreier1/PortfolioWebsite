import { Link } from 'react-router-dom'
import Navbar from '../components/Navbar'
import Footer from '../components/Footer'
import { usePageMeta } from '../lib/usePageMeta'

export default function NotFound() {
  usePageMeta('Seite nicht gefunden', 'Diese Seite gibt es nicht oder nicht mehr. Zur Startseite von Zurio, dem Webstudio aus Winterthur.')

  return (
    <>
      <Navbar />
      <main id="main" style={{ minHeight: 'calc(100vh - 200px)', paddingTop: 'clamp(128px, 16vh, 168px)', paddingBottom: 'clamp(96px, 11vw, 160px)' }}>
        <div className="container-page">
          <h1 className="font-display h-section" style={{ marginBottom: 24 }}>Diese Seite gibt es nicht.</h1>
          <p className="lead" style={{ maxWidth: 560, marginBottom: 40 }}>
            Vielleicht ist die Adresse vertippt oder die Seite wurde verschoben.
          </p>
          <Link to="/" className="btn-accent">Zur Startseite</Link>
        </div>
      </main>
      <Footer />
    </>
  )
}
