import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { NavLink, Link, useLocation } from 'react-router-dom'
import { Menu, X, ArrowUpRight, MessageCircle, Mail, MapPin } from 'lucide-react'
import Logo from './Logo'
import { useI18n } from '../i18n'
import { CURRENCIES } from '../lib/currency'
import { CONTACT_EMAIL, WHATSAPP, waLink } from '../lib/format'
import { SITE } from '../content/site'
import { navClick as goTo } from '../lib/scrollTo'

export const NAV_LINKS = [
  { to: '/', key: 'nav.home', end: true },
  { to: '/lofts', key: 'nav.lofts' },
  { to: '/#stay-plans', key: 'nav.plans', hash: true },
  { to: '/gallery', key: 'nav.gallery' },
  { to: '/#location', key: 'nav.location', hash: true },
  { to: '/contact', key: 'nav.contact' },
]

/** Pilihan mata uang tampilan (perkiraan) */
export function CurrencySwitch({ className = '', dark = false }) {
  const { currency, setCurrency, t } = useI18n()
  return (
    <label className={`relative ${className}`}>
      <span className="sr-only">{t('nav.currency')}</span>
      <select value={currency} onChange={(e) => setCurrency(e.target.value)} title={t('nav.currencyHint')}
        className={`cursor-pointer appearance-none rounded-full py-2 pl-3 pr-7 text-xs font-bold outline-none transition focus-visible:ring-2 focus-visible:ring-gold-500 ${dark ? 'bg-white/10 text-white hover:bg-white/15' : 'bg-night-900/[0.07] text-night-900 hover:bg-night-900/10'}`}>
        {CURRENCIES.map((c) => <option key={c} value={c} className="bg-white text-night-900">{c}</option>)}
      </select>
      <svg aria-hidden="true" viewBox="0 0 10 6" className={`pointer-events-none absolute right-2.5 top-1/2 size-2.5 -translate-y-1/2 ${dark ? 'text-white/70' : 'text-night-900/60'}`}><path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" /></svg>
    </label>
  )
}

/** Tombol ganti bahasa ID / EN */
export function LangSwitch({ dark = false }) {
  const { lang, setLang, t } = useI18n()
  return (
    <div role="group" aria-label={t('nav.language')} className={`flex rounded-full p-0.5 text-xs font-bold ${dark ? 'bg-white/10' : 'bg-night-900/[0.07]'}`}>
      {['en', 'id'].map((l) => (
        <button key={l} type="button" onClick={() => setLang(l)} aria-pressed={lang === l}
          className={`rounded-full px-2.5 py-1.5 uppercase transition ${lang === l ? (dark ? 'bg-white text-night-900' : 'bg-night-900 text-white') : dark ? 'text-white/70' : 'text-night-900/70 hover:text-night-900'}`}>
          {l}
        </button>
      ))}
    </div>
  )
}

/** Bagian beranda yang punya menu sendiri (urut dari atas) */
const SECTIONS = NAV_LINKS.filter((l) => l.hash).map((l) => l.to.slice(2))

/**
 * Menu aktif:
 * - di beranda mengikuti bagian yang sedang terlihat saat digulir (Home / Stay plans / Location);
 * - di halaman lain mengikuti alamat halaman.
 */
function useActive() {
  const { pathname } = useLocation()
  const [section, setSection] = useState('')
  useEffect(() => {
    if (pathname !== '/') return undefined
    let raf = 0
    const check = () => {
      raf = 0
      const line = window.innerWidth < 768 ? 120 : 160 // garis tepat di bawah menu
      let cur = ''
      for (const id of SECTIONS) {
        const el = document.getElementById(id)
        if (!el) continue
        const r = el.getBoundingClientRect()
        if (r.top <= line && r.bottom > line) cur = id
      }
      setSection(cur)
    }
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(check) }
    check()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => { window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll); cancelAnimationFrame(raf) }
  }, [pathname])
  return (l) => {
    if (pathname === '/') return l.hash ? section === l.to.slice(2) : l.to === '/' && !section
    return !l.hash && l.to !== '/' && pathname.startsWith(l.to)
  }
}

export default function Navbar() {
  const { t } = useI18n()
  const { pathname } = useLocation()
  const isActive = useActive()
  const [scrolled, setScrolled] = useState(false)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])
  useEffect(() => { setOpen(false) }, [pathname])

  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-40 px-3 pt-3 sm:pt-5">
      <nav className={`pointer-events-auto mx-auto flex h-[60px] max-w-[1160px] items-center justify-between gap-4 rounded-full pl-4 pr-2 transition-all duration-500 sm:h-[68px] sm:pl-6 ${scrolled ? 'bg-cream/95 shadow-[0_18px_40px_-18px_rgba(7,21,32,0.45)] backdrop-blur-md' : 'bg-cream/90 shadow-[0_18px_40px_-24px_rgba(7,21,32,0.4)] backdrop-blur-md'}`}>
        <Logo size={36} />
        <ul className="hidden items-center gap-0.5 xl:flex">
          {NAV_LINKS.map((l) => (
            <li key={l.to}>
              <NavLink to={l.to} end={l.end} onClick={() => goTo(l)}
                className={() => `whitespace-nowrap rounded-full px-3 py-2 text-[13.5px] font-medium transition ${isActive(l) ? 'text-gold-700' : 'text-night-900 hover:text-gold-700'}`}>
                {t(l.key)}
              </NavLink>
            </li>
          ))}
        </ul>
        <div className="flex items-center gap-2">
          <div className="hidden items-center gap-2 lg:flex">
            <LangSwitch />
            <CurrencySwitch />
          </div>
          <Link to="/lofts" onClick={() => goTo({ to: '/lofts' })} className="btn-primary hidden h-11 px-5 sm:inline-flex sm:h-[52px] sm:px-6">{t('nav.bookNow')} <ArrowUpRight className="size-4" /></Link>
          <button type="button" className="grid size-11 place-items-center rounded-full bg-night-900 text-white xl:hidden" onClick={() => setOpen(true)} aria-label={t('nav.openMenu')} aria-expanded={open}>
            <Menu className="size-5" />
          </button>
        </div>
      </nav>
      <MenuDrawer open={open} onClose={() => setOpen(false)} />
    </header>
  )
}

/** Menu HP/tablet: panel krem dari kanan */
function MenuDrawer({ open, onClose }) {
  const { t } = useI18n()
  const isActive = useActive()
  useEffect(() => {
    if (!open) return undefined
    const key = (e) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', key)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', key); document.body.style.overflow = prev }
  }, [open, onClose])

  const ease = 'ease-[cubic-bezier(0.22,1,0.36,1)]'
  return createPortal(
    <div className={`fixed inset-0 z-50 ${open ? '' : 'pointer-events-none'}`} aria-hidden={!open} inert={!open}>
      <div onClick={onClose} className={`absolute inset-0 bg-night-950/55 backdrop-blur-[2px] transition-opacity duration-500 ${open ? 'opacity-100' : 'opacity-0'}`} />
      <aside role="dialog" aria-modal="true" aria-label={t('nav.openMenu')}
        className={`absolute bottom-3 right-3 top-3 flex w-[min(88vw,380px)] flex-col overflow-y-auto rounded-[28px] bg-cream p-6 text-night-900 shadow-2xl transition-transform duration-500 ${ease} ${open ? 'translate-x-0' : 'translate-x-[calc(100%+1.5rem)]'}`}>
        <div className="flex items-center justify-between">
          <Logo size={34} onClick={onClose} />
          <button type="button" onClick={onClose} aria-label={t('nav.closeMenu')} className="-mr-2 grid size-11 place-items-center rounded-full transition hover:bg-night-900/5">
            <X className="size-6" strokeWidth={1.5} />
          </button>
        </div>
        <ul className="mt-8 flex flex-col">
          {[...NAV_LINKS, { to: '/check-booking', key: 'nav.checkBooking' }].map((l, i) => (
            <li key={l.to} style={{ transitionDelay: open ? `${100 + i * 40}ms` : '0ms' }}
              className={`transition-all duration-500 ${ease} ${open ? 'translate-x-0 opacity-100' : 'translate-x-6 opacity-0'}`}>
              <Link to={l.to} onClick={() => { onClose(); goTo(l) }}
                className={`inline-block py-1.5 font-serif text-[26px] tracking-tight transition ${isActive(l) ? 'italic text-gold-700' : 'text-night-900 hover:text-gold-700'}`}>
                {t(l.key)}
              </Link>
            </li>
          ))}
        </ul>
        <div className="mt-auto space-y-2 border-t border-night-900/10 pt-6 text-[13px]">
          <a href={waLink(t('wa.general'))} target="_blank" rel="noreferrer" className="flex items-center gap-2 text-night-900/80 hover:text-gold-700"><MessageCircle className="size-4 text-gold-700" /> +{WHATSAPP}</a>
          <a href={`mailto:${CONTACT_EMAIL}`} className="flex items-center gap-2 break-all text-night-900/80 hover:text-gold-700"><Mail className="size-4 shrink-0 text-gold-700" /> {CONTACT_EMAIL}</a>
          <p className="flex items-center gap-2 text-night-900/80"><MapPin className="size-4 text-gold-700" /> {SITE.addressShort}</p>
          <div className="flex items-center justify-between gap-3 pt-4">
            <div className="flex gap-2"><LangSwitch /><CurrencySwitch /></div>
            <Link to="/lofts" onClick={() => { onClose(); goTo({ to: '/lofts' }) }} className="btn-accent px-5">{t('nav.bookNow')}</Link>
          </div>
        </div>
      </aside>
    </div>,
    document.body,
  )
}
