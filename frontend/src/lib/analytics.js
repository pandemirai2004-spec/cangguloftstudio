/**
 * Google Analytics 4 (gtag.js).
 * - ID diambil dari VITE_GA_ID (file frontend/.env.production), mis. G-ABC123XYZ.
 * - Hanya aktif di website asli: tidak jalan di localhost, mode demo, atau halaman /admin.
 * - Halaman dicatat manual setiap pindah halaman (website ini single-page app).
 */
const GA_ID = (import.meta.env.VITE_GA_ID || '').trim()
let ready = false

function allowed() {
  if (!GA_ID || typeof window === 'undefined') return false
  if (import.meta.env.VITE_DEMO === 'true') return false
  const h = window.location.hostname
  return !(h === 'localhost' || h.startsWith('127.') || h === '[::1]' || h.endsWith('.local'))
}

export function initAnalytics() {
  if (ready || !allowed()) return
  ready = true
  window.dataLayer = window.dataLayer || []
  window.gtag = function gtag() { window.dataLayer.push(arguments) } // eslint-disable-line prefer-rest-params
  window.gtag('js', new Date())
  window.gtag('config', GA_ID, { send_page_view: false })
  const s = document.createElement('script')
  s.async = true
  s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_ID)}`
  document.head.appendChild(s)

  // klik WhatsApp / telepon / email dicatat sebagai event (penting untuk melihat calon tamu)
  document.addEventListener('click', (e) => {
    const a = e.target.closest?.('a[href]')
    if (!a) return
    const href = a.getAttribute('href') || ''
    if (/wa\.me|whatsapp\.com/i.test(href)) track('whatsapp_click', { link_text: (a.textContent || '').trim().slice(0, 60) })
    else if (href.startsWith('mailto:')) track('email_click')
    else if (href.startsWith('tel:')) track('phone_click')
  }, { capture: true })
}

export function pageview(path) {
  if (!ready || path.startsWith('/admin')) return
  window.gtag('event', 'page_view', { page_path: path, page_location: window.location.href, page_title: document.title })
}

export function track(name, params = {}) {
  if (!ready) return
  window.gtag('event', name, params)
}
