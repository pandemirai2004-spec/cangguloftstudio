import { useState } from 'react'

// Variasi warna placeholder supaya kartu tidak seragam saat foto belum diisi
const TONES = [
  ['#0c0f29', '#3a3550', '#e7c153'],
  ['#111319', '#4b4236', '#eedf6a'],
  ['#14182e', '#5b5a7a', '#f4c98b'],
  ['#1c1f28', '#6e5a35', '#e3b74b'],
  ['#0b0d18', '#2f3d5c', '#ebd15e'],
]

/**
 * Tampilkan foto properti; bila URL kosong / gagal dimuat, tampilkan ilustrasi villa.
 * Foto diisi dari halaman admin (/admin → Properti → Foto)
 */
export default function PropertyImage({ src, alt = '', seed = 0, className = '', label }) {
  const [failed, setFailed] = useState(false)
  if (src && !failed) {
    return <img src={src} alt={alt} loading="lazy" onError={() => setFailed(true)} className={`h-full w-full object-cover ${className}`} />
  }
  const [deep, mid, sun] = TONES[Math.abs(seed) % TONES.length]
  const id = `g${seed}`
  return (
    <div className={`relative h-full w-full overflow-hidden ${className}`} role="img" aria-label={alt}>
      <svg viewBox="0 0 400 260" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full">
        <defs>
          <linearGradient id={`${id}s`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={mid} />
            <stop offset="1" stopColor={sun} />
          </linearGradient>
        </defs>
        <rect width="400" height="260" fill={`url(#${id}s)`} />
        <circle cx="300" cy="150" r="38" fill="#fff6dd" opacity=".55" />
        {/* villa */}
        <path d="M70 175 150 120l80 55Z" fill={deep} opacity=".92" />
        <rect x="90" y="172" width="120" height="48" fill={deep} />
        <rect x="108" y="184" width="26" height="22" rx="2" fill={sun} opacity=".85" />
        <rect x="166" y="184" width="26" height="22" rx="2" fill={sun} opacity=".85" />
        {/* palm */}
        <path d="M300 230c-4-40-2-70 6-95" stroke={deep} strokeWidth="6" fill="none" strokeLinecap="round" />
        <path d="M306 135c-20-10-42-6-56 6M306 135c18-14 40-14 56-4M306 135c-6-18-22-28-40-30M306 135c10-18 26-24 44-22M306 135c-4 14-18 26-30 30" stroke={deep} strokeWidth="5" fill="none" strokeLinecap="round" />
        {/* pool */}
        <rect y="220" width="400" height="40" fill={deep} />
        <path d="M0 232c30-6 50 6 80 0s50-6 80 0 50 6 80 0 50-6 80 0 50 6 80 0" stroke="#f4eb74" strokeWidth="3" fill="none" opacity=".6" />
      </svg>
      {label && (
        <span className="absolute bottom-3 left-3 rounded-full bg-black/30 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-sm">
          {label}
        </span>
      )}
    </div>
  )
}
