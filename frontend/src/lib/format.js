import { getLang, translate } from '../i18n'
import { getCurrency, getRates } from './currency'

const LOCALE = { id: 'id-ID', en: 'en-GB' }
const loc = () => LOCALE[getLang()] || 'id-ID'

/** Rp1.800.000 (ID) / IDR 1,800,000 (EN) */
export const rupiah = (n) => {
  if (n == null) return '-'
  const s = new Intl.NumberFormat(loc(), { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(n)
  return getLang() === 'id' ? s.replace(/\s/g, '') : s.replace(/ /g, ' ')
}

// ---------------------------------------------------------------
// Mata uang tampilan (perkiraan). Booking & pembayaran tetap Rupiah.
// ---------------------------------------------------------------
/** Harga dalam mata uang pilihan tamu. Selain IDR ditandai ≈ (perkiraan). */
export const money = (n) => {
  if (n == null) return '-'
  const currency = getCurrency()
  const rate = getRates()[currency]
  if (currency === 'IDR' || !rate) return rupiah(n)
  const s = new Intl.NumberFormat(loc(), { style: 'currency', currency, maximumFractionDigits: 0 }).format(n / rate)
  return '≈ ' + s
}

/** Perkiraan dalam mata uang pilihan untuk ditampilkan di bawah total Rupiah; null bila IDR */
export const approx = (n) => (n == null || getCurrency() === 'IDR' || !getRates()[getCurrency()] ? null : money(n))

const toISO = (d) => {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000)
  return z.toISOString().slice(0, 10)
}

export const today = () => toISO(new Date())
export const addDays = (iso, n) => {
  const d = new Date(iso + 'T00:00:00')
  d.setDate(d.getDate() + n)
  return toISO(d)
}
export const nightsBetween = (a, b) =>
  a && b ? Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 86400000) : 0

export const formatDate = (iso, opts = { day: 'numeric', month: 'short', year: 'numeric' }) =>
  iso ? new Date(iso + 'T00:00:00').toLocaleDateString(loc(), opts) : '-'

/** Nama tipe properti sesuai bahasa */
export const propertyType = (type) => translate(getLang(), `type.${type}`)

/** Pilihan gaya liburan untuk rekomendasi */
export const preferences = () =>
  ['beach', 'nightlife', 'quiet', 'family'].map((value) => ({ value, label: translate(getLang(), `pref.${value}`) }))

export const WHATSAPP = import.meta.env.VITE_WHATSAPP || '628113809998'
export const CONTACT_EMAIL = import.meta.env.VITE_CONTACT_EMAIL || 'cangguloftstudio@gmail.com'
export const waLink = (text) => `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(text)}`
