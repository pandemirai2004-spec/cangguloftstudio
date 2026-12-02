/**
 * MODE DEMO — dipakai hanya saat VITE_DEMO=true (pratinjau tampilan tanpa server).
 * Meniru endpoint API PHP memakai data contoh dari database (data.json).
 * Booking di mode demo tidak disimpan ke mana pun.
 */
import ALL from './data.json'
import { getLang, translate } from '../i18n'

// data contoh per bahasa (id/en)
const D = () => ALL[getLang()] || ALL.id
const tr = (k, v) => translate(getLang(), k, v)

const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms))
const err = (message, status = 400) => Object.assign(new Error(message), { status })
const nights = (a, b) => Math.round((new Date(b) - new Date(a)) / 86400000)

function localTotal(room, ci, n) {
  let t = 0
  for (let i = 0; i < n; i++) {
    const d = new Date(ci + 'T00:00:00'); d.setDate(d.getDate() + i)
    const dow = d.getDay() // 5 Jumat, 6 Sabtu
    t += (dow === 5 || dow === 6) && room.weekend_price ? room.weekend_price : room.base_price
  }
  return t
}

const promoFor = (pid) => D().promotions.filter((p) => !p.property || p.property.id === pid)

function bestDiscount(pid, n, subtotal, code) {
  const c = code ? code.trim().toUpperCase() : null
  let best = { discount: 0, promo: null, code_error: null }, found = false
  for (const p of promoFor(pid)) {
    if (p.code && p.code.toUpperCase() !== c) continue
    if (p.code) found = true
    if (n < p.min_nights) { if (p.code) best.code_error = tr('demo.codeMin', { code: c, n: p.min_nights }); continue }
    const d = Math.min(subtotal, p.discount_type === 'percent' ? Math.round((subtotal * p.discount_value) / 100) : p.discount_value)
    if (d > best.discount) best = { ...best, discount: d, promo: { id: p.id, title: p.title, code: p.code, discount_type: p.discount_type, discount_value: p.discount_value } }
  }
  if (c && !found) best.code_error = tr('demo.codeInvalid', { code: c })
  return best
}

// tanggal penuh contoh (tetap sama setiap dibuka) supaya kalender terlihat seperti aslinya
const isoAdd = (iso, k) => { const d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() + k); return d.toLocaleDateString('sv-SE') }
function demoFull(roomId, iso) {
  const n = Number(iso.replaceAll('-', '')) * (roomId + 7)
  return (n % 97) % 9 === 0 || (n % 89) % 13 === 1
}

function quote(pid, ci, co, adults, children) {
  const n = nights(ci, co)
  if (!(n >= 1)) throw err(tr('demo.badDates'), 422)
  return D().rooms.filter((r) => r.property_id === pid).map((r) => {
    let full = false
    for (let i = 0; i < n; i++) if (demoFull(r.id, isoAdd(ci, i))) full = true
    const fits = r.max_guests >= adults + children && !full
    const total = localTotal(r, ci, n)
    const q = { room_id: r.id, available: fits, fits_guests: fits, units_left: r.quantity, nights: n, total, price_per_night: Math.round(total / n), source: 'demo', promo: null }
    const d = bestDiscount(pid, n, total)
    if (fits && d.discount) Object.assign(q, { promo: d.promo, discount: d.discount, total_after_discount: total - d.discount })
    return q
  })
}

function listProperties(p = {}) {
  let list = [...D().properties]
  if (p.area) list = list.filter((x) => x.area_slug === p.area)
  if (p.type) list = list.filter((x) => x.type === p.type)
  if (p.guests) list = list.filter((x) => x.max_guests >= +p.guests)
  if (p.min_price) list = list.filter((x) => x.base_price >= +p.min_price)
  if (p.max_price) list = list.filter((x) => x.base_price <= +p.max_price)
  if (p.featured) list = list.filter((x) => x.is_featured)
  const sorts = {
    price_asc: (a, b) => a.base_price - b.base_price,
    price_desc: (a, b) => b.base_price - a.base_price,
    guests: (a, b) => b.max_guests - a.max_guests,
  }
  list.sort(sorts[p.sort] || ((a, b) => b.is_featured - a.is_featured || a.sort_order - b.sort_order))
  return list
}

const demoBookings = {}
const demoPublic = (b) => {
  const today = new Date().toISOString().slice(0, 10)
  return { ...b, can_request_cancel: b.status !== 'cancelled' && b.check_in > today && !b.cancel_requested_at,
    cancel_policy: { text: tr('demo.policy'), free_until: null, is_free_now: null } }
}

export const mockApi = {
  areas: async () => (await wait(), { data: [] }),
  gallery: async () => (await wait(globalThis.__DEMO_GALLERY_DELAY || 250), { data: globalThis.__DEMO_GALLERY || [], curated: false }),
  rates: async () => ({ per: { USD: 16500, AUD: 10800, EUR: 19000 }, updated: null, source: 'default' }),
  properties: async (p) => (await wait(), { data: listProperties(p) }),
  property: async (slug) => {
    await wait()
    const d = D().details[slug]
    if (!d) throw err(tr('demo.notFound'), 404)
    return { data: d }
  },
  availability: async (p) => (await wait(400), { data: quote(+p.property_id, p.check_in, p.check_out, +p.adults || 2, +p.children || 0) }),
  calendar: async (p) => {
    await wait(150)
    const start = new Date().toLocaleDateString('sv-SE')
    return {
      fresh: true,
      data: D().rooms.filter((r) => r.property_id === +p.property_id).map((r) => ({
        room_id: r.id,
        days: Array.from({ length: 120 }, (_, i) => {
          const date = isoAdd(start, i)
          const dow = new Date(date + 'T00:00:00').getDay()
          return { date, available: !demoFull(r.id, date), price: (dow === 5 || dow === 6) && r.weekend_price ? r.weekend_price : r.base_price, min_stay: 1 }
        }),
      })),
    }
  },
  promotions: async (p = {}) => (await wait(), { data: p.featured ? D().promotions.filter((x) => x.is_featured) : D().promotions }),
  validatePromo: async (b) => {
    await wait()
    const q = quote(b.property_id, b.check_in, b.check_out, +b.adults || 2, +b.children || 0).find((x) => x.room_id === b.room_id)
    const d = bestDiscount(b.property_id, q.nights, q.total, b.code)
    return { valid: !d.code_error, message: d.code_error || tr('demo.promoApplied'), subtotal: q.total, discount: d.discount, total: q.total - d.discount, promo: d.promo }
  },
  createBooking: async (b) => {
    await wait(600)
    const errors = {}
    if ((b.first_name || '').trim().length < 2) errors.first_name = tr('demo.err.firstName')
    if (!/^\S+@\S+\.\S+$/.test(b.email || '')) errors.email = tr('demo.err.email')
    if ((b.phone || '').replace(/[^0-9+]/g, '').length < 8) errors.phone = tr('demo.err.phone')
    if (Object.keys(errors).length) throw Object.assign(err(tr('demo.incomplete'), 422), { details: errors })
    const prop = D().properties.find((x) => x.id === b.property_id)
    const room = D().rooms.find((x) => x.id === b.room_id)
    const q = quote(b.property_id, b.check_in, b.check_out, +b.adults, +b.children).find((x) => x.room_id === b.room_id)
    const d = bestDiscount(b.property_id, q.nights, q.total, b.promo_code)
    const code = 'DEMO' + Math.random().toString(36).slice(2, 7).toUpperCase()
    demoBookings[code] = { email: b.email, booking_code: code, status: 'pending', property: prop.name, room: room.name, check_in: b.check_in, check_out: b.check_out,
      nights: q.nights, adults: +b.adults, children: +b.children, subtotal: q.total, discount: d.discount, total: q.total - d.discount, cancel_requested_at: null }
    return { data: {
      booking_code: code, status: 'pending',
      property: prop.name, room: room.name, check_in: b.check_in, check_out: b.check_out, nights: q.nights,
      subtotal: q.total, discount: d.discount, total: q.total - d.discount, promo: d.promo,
      promo_message: tr('demo.notSaved'),
    } }
  },
  booking: async (code, email) => {
    await wait()
    const b = demoBookings[(code || '').toUpperCase()]
    if (!b || b.email !== email) throw err(tr('demo.onlySession'), 404)
    return { data: demoPublic(b) }
  },
  cancelRequest: async (code, body) => {
    await wait(500)
    const b = demoBookings[(code || '').toUpperCase()]
    if (!b || b.email !== body.email) throw err(tr('demo.bookingNotFound'), 404)
    b.cancel_requested_at = new Date().toISOString().slice(0, 19).replace('T', ' ')
    return { data: demoPublic(b), message: tr('demo.cancelSent') }
  },
  contact: async () => (await wait(), { message: tr('demo.contactSent') }),
}
