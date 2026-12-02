import { lazy, Suspense, useEffect } from 'react'
import { Routes, Route, Navigate, useLocation } from 'react-router-dom'
import Navbar from './components/Navbar'
import Footer from './components/Footer'
import { WhatsAppFloat } from './components/ui'
import { IS_DEMO, api } from './lib/api'
import { setRates } from './lib/currency'
import { useI18n } from './i18n'
import { initAnalytics, pageview } from './lib/analytics'
import Home from './pages/Home'
import Lofts from './pages/Lofts'
import Booking from './pages/Booking'
import GalleryPage from './pages/GalleryPage'
import { BookingSuccess, CheckBooking, About, Contact, Terms, NotFound } from './pages/SmallPages'

import { scrollToId, scrollToTop } from './lib/scrollTo'

// Halaman admin dimuat terpisah: tamu tidak ikut mengunduh kode admin
const AdminApp = lazy(() => import('./admin/AdminApp'))

function ScrollToTop() {
  const { pathname, hash } = useLocation()
  useEffect(() => {
    if (hash) {
      // tautan ke bagian beranda, mis. /#stay-plans
      scrollToId(decodeURIComponent(hash.slice(1)))
    } else scrollToTop(false)
  }, [pathname, hash])
  return null
}

/** Google Analytics: catat setiap pindah halaman (bukan admin) */
function Analytics() {
  const { pathname, search } = useLocation()
  useEffect(() => { initAnalytics() }, [])
  useEffect(() => {
    // tunggu judul halaman ikut berganti sebelum dicatat
    const t = setTimeout(() => pageview(pathname + search), 300)
    return () => clearTimeout(t)
  }, [pathname, search])
  return null
}

/** Kurs untuk harga perkiraan USD/AUD/EUR (sekali per kunjungan) */
function LoadRates() {
  const { ratesLoaded } = useI18n()
  useEffect(() => {
    api.rates().then((r) => { setRates(r.per); ratesLoaded() }).catch(() => { /* tetap tampil Rupiah */ })
  }, [ratesLoaded])
  return null
}

export default function App() {
  const { t } = useI18n()
  const { pathname } = useLocation()
  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    if (IS_DEMO) return <p className="grid min-h-screen place-items-center p-6 text-center text-sm">Halaman admin tidak tersedia di mode demo. Jalankan dengan API PHP (npm run dev).</p>
    return (
      <Suspense fallback={null}>
        <Routes><Route path="/admin/*" element={<AdminApp />} /></Routes>
      </Suspense>
    )
  }
  return (
    <>
      <ScrollToTop />
      <Analytics />
      <LoadRates />
      <Navbar />
      <main className="min-h-screen pb-3">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/lofts" element={<Lofts />} />
          <Route path="/booking" element={<Booking />} />
          <Route path="/booking/success" element={<BookingSuccess />} />
          <Route path="/check-booking" element={<CheckBooking />} />
          <Route path="/gallery" element={<GalleryPage />} />
          <Route path="/about" element={<About />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/terms" element={<Terms />} />
          {/* alamat lama cangguloftstudio.com & alamat ala Radha */}
          <Route path="/restaurant" element={<Navigate to="/" replace />} />
          <Route path="/dining" element={<Navigate to="/" replace />} />
          <Route path="/kontak" element={<Navigate to="/contact" replace />} />
          <Route path="/properti/*" element={<Navigate to="/lofts" replace />} />
          <Route path="/galeri" element={<Navigate to="/gallery" replace />} />
          <Route path="/cek-booking" element={<Navigate to="/check-booking" replace />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      <Footer />
      <WhatsAppFloat />
      {IS_DEMO && (
        <p className="fixed bottom-5 left-5 z-30 rounded-full bg-night-900/90 px-3 py-1.5 text-[11px] font-medium text-white shadow-lg">
          {t('demo.badge')}
        </p>
      )}
    </>
  )
}
