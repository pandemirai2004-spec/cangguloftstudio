/**
 * Gulir ke bagian beranda (mis. #stay-plans, #location) dengan tepat.
 * Bagian di atasnya (galeri, foto room, data dari server) bisa bertambah tinggi
 * setelah selesai dimuat. Selama 5 detik pertama, setiap kali tinggi halaman berubah,
 * posisi dikoreksi lagi supaya judul bagian tetap pas di bawah menu.
 * Koreksi berhenti begitu pengunjung menggulir sendiri.
 */
let stopCurrent = () => {}

export function scrollToId(id) {
  stopCurrent()
  let alive = true
  let ro = null
  const timers = []
  const stop = () => {
    alive = false
    ro?.disconnect()
    timers.forEach(clearTimeout)
    window.removeEventListener('wheel', stop)
    window.removeEventListener('touchstart', stop)
    window.removeEventListener('keydown', stop)
  }
  stopCurrent = stop
  window.addEventListener('wheel', stop, { passive: true })
  window.addEventListener('touchstart', stop, { passive: true })
  window.addEventListener('keydown', stop)

  const offset = () => (window.innerWidth < 768 ? 88 : 120) // tinggi menu melayang + jarak
  const align = (el, smooth) => {
    if (!alive) return
    const diff = el.getBoundingClientRect().top - offset()
    if (Math.abs(diff) > 4) window.scrollTo({ top: window.scrollY + diff, behavior: smooth ? 'smooth' : 'auto' })
  }

  let tries = 0
  const start = () => {
    if (!alive) return
    const el = document.getElementById(id)
    if (!el) { if (tries++ < 40) timers.push(setTimeout(start, 100)); return }
    el.querySelectorAll('.reveal').forEach((r) => r.classList.add('in'))
    align(el, true)
    // tinggi halaman berubah (foto/galeri selesai dimuat): koreksi langsung
    if ('ResizeObserver' in window) {
      ro = new ResizeObserver(() => align(el, false))
      ro.observe(document.body)
    }
    // cadangan: cek berkala sampai 5 detik
    ;[700, 1200, 2000, 3000, 4200].forEach((ms) => timers.push(setTimeout(() => align(el, false), ms)))
    timers.push(setTimeout(stop, 5000))
  }
  start()
}

/** Hentikan koreksi posisi yang sedang berjalan (mis. saat klik Home) */
export function cancelScroll() {
  stopCurrent()
}

/** Ke paling atas halaman, sekaligus menghentikan koreksi bagian sebelumnya */
export function scrollToTop(smooth = true) {
  stopCurrent()
  window.scrollTo({ top: 0, behavior: smooth ? 'smooth' : 'auto' })
}

/**
 * Klik menu. Pindah halaman/bagian ditangani router (App.jsx);
 * di sini hanya kasus yang alamatnya tidak berubah:
 * - menu bagian yang sama diklik lagi → gulir ke bagian itu lagi;
 * - menu halaman yang sedang dibuka (Home, Lofts, Gallery, Contact) → naik ke paling atas.
 */
export function navClick(l) {
  const { pathname, hash } = window.location
  if (l.hash) {
    if (pathname === '/' && hash === l.to.slice(1)) scrollToId(l.to.slice(2))
    return
  }
  if (pathname === l.to && !hash) scrollToTop(true)
}
