import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, MemoryRouter } from 'react-router-dom'
import './index.css'
import App from './App.jsx'
import { I18nProvider } from './i18n'

// File pratinjau tunggal (npm run build:demo) memakai MemoryRouter; selain itu BrowserRouter
const Router = import.meta.env.VITE_DEMO === 'true' && import.meta.env.PROD ? MemoryRouter : BrowserRouter

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <I18nProvider>
      <Router>
        <App />
      </Router>
    </I18nProvider>
  </StrictMode>,
)
