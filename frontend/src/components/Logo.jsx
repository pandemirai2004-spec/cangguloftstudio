import { Link } from 'react-router-dom'
import { scrollToTop } from '../lib/scrollTo'

/** Tanda logo: lengkung coral + tiga gelombang (dari papan nama gedung) */
export function LogoMark({ size = 40, wave = '#24546f', className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" className={className}>
      <path d="M8 22a16 16 0 0 1 32 0" fill="none" stroke="#e2785a" strokeWidth="2.6" strokeLinecap="round" />
      <g fill="none" stroke={wave} strokeWidth="2.8" strokeLinecap="round">
        <path d="M10 27c3-3 6-3 9 0s6 3 9 0 6-3 9 0" />
        <path d="M12 33c3-3 6-3 9 0s6 3 9 0 4-2 6-1" />
        <path d="M15 39c3-3 6-3 9 0s5 3 9 0" />
      </g>
    </svg>
  )
}

/** Logo Canggu Loft Studio. `light` = di atas latar gelap. */
export default function Logo({ light = false, size = 40, divider = true, onClick }) {
  return (
    <Link to="/" onClick={(e) => { onClick?.(e); if (window.location.pathname === '/' && !window.location.hash) scrollToTop(true) }} className="flex shrink-0 items-center gap-3 whitespace-nowrap" aria-label="Canggu Loft Studio — home">
      <LogoMark size={size} wave={light ? '#9fd0e6' : '#24546f'} />
      {divider && <span aria-hidden="true" className={`h-8 w-px ${light ? 'bg-white/20' : 'bg-night-900/20'}`} />}
      <span className="leading-none">
        <span className={`block font-serif text-[17px] font-semibold tracking-[0.06em] sm:text-[19px] ${light ? 'text-white' : 'text-night-900'}`}>CANGGU LOFT</span>
        <span className={`mt-0.5 block font-script text-[15px] ${light ? 'text-gold-400' : 'text-gold-700'}`}>studio · bali</span>
      </span>
    </Link>
  )
}
