import { StrictMode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { Analytics } from '@vercel/analytics/react'
// Schriften selbst gehostet (keine Übermittlung an Google Fonts)
import '@fontsource-variable/inter'
import '@fontsource-variable/inter-tight'
import '@fontsource-variable/inter-tight/wght-italic.css'
import '@fontsource/archivo/500.css'
import '@fontsource/archivo/600.css'
import './index.css'
import App from './App.jsx'

const app = (
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
    <Analytics />
  </StrictMode>
)

/* Jede Seite liegt beim Build fertig gerendert im HTML (scripts/prerender.js).
   React übernimmt sie, statt sie neu aufzubauen. Passt das HTML nicht zur Adresse
   (z. B. unbekannte Unterseite mit dem HTML der Startseite), baut React neu auf. */
const root = document.getElementById('root')
const path = window.location.pathname.replace(/\/+$/, '') || '/'
if (root.dataset.route === path) hydrateRoot(root, app)
else createRoot(root).render(app)
