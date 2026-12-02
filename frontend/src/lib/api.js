import { getLang, translate } from '../i18n'

const BASE = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '')

export class ApiError extends Error {
  constructor(message, status, details) {
    super(message)
    this.status = status
    this.details = details
  }
}

async function request(path, { method = 'GET', body, params, signal } = {}) {
  // bahasa ikut dikirim ke server supaya konten & pesan error sesuai bahasa tamu
  const all = { ...(params || {}), lang: getLang() }
  const qs = '?' + new URLSearchParams(Object.entries(all).filter(([, v]) => v !== '' && v != null)).toString()
  let res
  try {
    res = await fetch(`${BASE}${path}${qs}`, {
      method,
      signal,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    })
  } catch (e) {
    if (e.name === 'AbortError') throw e
    throw new ApiError(translate(getLang(), 'error.network'), 0)
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiError(data.error || translate(getLang(), 'error.generic'), res.status, data.details)
  return data
}

const realApi = {
  areas: (o) => request('/areas', o),
  rates: (o) => request('/rates', o),
  gallery: (params, o) => request('/gallery', { params, ...o }),
  properties: (params, o) => request('/properties', { params, ...o }),
  property: (slug, o) => request(`/properties/${encodeURIComponent(slug)}`, o),
  availability: (params, o) => request('/availability', { params, ...o }),
  calendar: (params, o) => request('/calendar', { params, ...o }),
  recommendations: (params, o) => request('/recommendations', { params, ...o }),
  promotions: (params, o) => request('/promotions', { params, ...o }),
  validatePromo: (body) => request('/promotions/validate', { method: 'POST', body }),
  createBooking: (body) => request('/bookings', { method: 'POST', body }),
  booking: (code, email, o) => request(`/bookings/${encodeURIComponent(code)}`, { params: { email }, ...o }),
  cancelRequest: (code, body) => request(`/bookings/${encodeURIComponent(code)}/cancel-request`, { method: 'POST', body }),
  contact: (body) => request('/contact', { method: 'POST', body }),
}

// Mode demo (pratinjau tampilan tanpa server): npm run build:demo
const DEMO = import.meta.env.VITE_DEMO === 'true'
const loadDemo = () => import('../demo/mockApi.js').then((m) => m.mockApi)
export const api = DEMO
  ? new Proxy({}, { get: (_, key) => (...args) => loadDemo().then((m) => m[key](...args)) })
  : realApi
export const IS_DEMO = DEMO
