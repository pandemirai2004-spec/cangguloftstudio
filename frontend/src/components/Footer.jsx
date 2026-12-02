import { Link } from 'react-router-dom'
import { Mail, MapPin, MessageCircle } from 'lucide-react'
import Logo from './Logo'
import { CONTACT_EMAIL, WHATSAPP, waLink } from '../lib/format'
import { useI18n } from '../i18n'
import { NAV_LINKS } from './Navbar'
import { navClick } from '../lib/scrollTo'
import { SITE } from '../content/site'

export default function Footer() {
  const { t, currency } = useI18n()
  const links = [...NAV_LINKS, { to: '/about', key: 'nav.about' }, { to: '/check-booking', key: 'nav.checkBooking' }]
  return (
    <div className="px-3 pb-3">
      <footer className="panel bg-night-900 text-white/70" style={{ containerType: 'inline-size' }}>
        <div className="px-6 pt-12 sm:px-10 lg:px-16 lg:pt-14">
          <div className="flex flex-col gap-8 border-b border-white/12 pb-9 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <Logo light size={52} />
              <p className="mt-5 font-script text-[26px] text-gold-400">{t('footer.tagline')}</p>
              <p className="mt-3 max-w-sm text-sm leading-relaxed">{t('footer.about')}</p>
            </div>
            <ul className="flex flex-wrap gap-x-6 gap-y-3 text-sm text-white">
              {links.map((l) => <li key={l.to}><Link to={l.to} onClick={() => navClick(l)} className="transition hover:text-gold-400">{t(l.key)}</Link></li>)}
              <li><a href={SITE.blog} target="_blank" rel="noreferrer" className="transition hover:text-gold-400">Blog</a></li>
            </ul>
          </div>
          <div className="flex flex-col gap-4 py-5 text-[13px] lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap gap-x-6 gap-y-2">
              <a href={waLink(t('wa.general'))} target="_blank" rel="noreferrer" className="flex items-center gap-2 hover:text-white"><MessageCircle className="size-4 text-gold-400" /> +{WHATSAPP}</a>
              <a href={`mailto:${CONTACT_EMAIL}`} className="flex items-center gap-2 hover:text-white"><Mail className="size-4 text-gold-400" /> {CONTACT_EMAIL}</a>
              <a href={SITE.mapsUrl} target="_blank" rel="noreferrer" className="flex items-center gap-2 hover:text-white"><MapPin className="size-4 text-gold-400" /> {SITE.addressShort}</a>
            </div>
            <span>© {new Date().getFullYear()} Canggu Loft Studio · Canggu, Bali · <Link to="/terms" className="hover:text-white">{t('terms.title')}</Link></span>
          </div>
          {currency !== 'IDR' && <p className="pb-4 text-xs text-white/50">{t('currency.note')}</p>}
        </div>
        <div aria-hidden="true" className="relative select-none overflow-hidden" style={{ height: '10.4cqw' }}>
          <p className="footer-word absolute left-[3.2cqw] top-0 m-0 whitespace-nowrap font-serif font-medium leading-[1.02] tracking-[-0.04em]">
            Canggu Loft Studio
          </p>
        </div>
      </footer>
    </div>
  )
}
