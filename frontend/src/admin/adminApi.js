// Panggilan API khusus halaman admin (cookie sesi + header anti-CSRF)
const BASE = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '') + '/admin'
const HEAD = { 'X-Requested-With': 'cls-admin' }

export class AdminError extends Error {
  constructor(message, status) {
    super(message)
    this.status = status
  }
}

async function call(path, { method = 'GET', body, params } = {}) {
  const qs = params ? '?' + new URLSearchParams(Object.entries(params).filter(([, v]) => v !== '' && v != null)) : ''
  let res
  try {
    res = await fetch(`${BASE}${path}${qs}`, {
      method,
      credentials: 'include',
      headers: body ? { ...HEAD, 'Content-Type': 'application/json' } : HEAD,
      body: body ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new AdminError('Tidak bisa terhubung ke server. Periksa koneksi internet.', 0)
  }
  const data = await res.json().catch(() => ({}))
  if (res.status === 401 && path !== '/login') window.dispatchEvent(new Event('cls-admin-logout'))
  if (!res.ok) throw new AdminError(data.error || 'Terjadi kesalahan. Coba lagi.', res.status)
  return data
}

/** Upload dengan progress (fetch belum punya progress upload) */
function upload(path, formData, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', `${BASE}${path}`)
    xhr.withCredentials = true
    xhr.setRequestHeader('X-Requested-With', 'cls-admin')
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total)
    xhr.onload = () => {
      let data = {}
      try { data = JSON.parse(xhr.responseText) } catch { /* bukan JSON */ }
      if (xhr.status === 413) return reject(new AdminError('Ukuran upload terlalu besar untuk server. Upload lebih sedikit foto sekaligus.', 413))
      if (xhr.status >= 200 && xhr.status < 300) resolve(data)
      else reject(new AdminError(data.error || 'Upload gagal. Coba lagi.', xhr.status))
    }
    xhr.onerror = () => reject(new AdminError('Upload terputus. Periksa koneksi internet.', 0))
    xhr.send(formData)
  })
}

const post = (path, body = {}) => call(path, { method: 'POST', body })

export const admin = {
  status: () => call('/status'),
  setup: (b) => post('/setup', b),
  login: (b) => post('/login', b),
  logout: () => post('/logout'),
  changePassword: (b) => post('/me/password', b),

  properties: () => call('/properties'),
  property: (id) => call(`/properties/${id}`),
  updateProperty: (id, b) => post(`/properties/${id}`, b),
  createProperty: (b) => post('/properties', b),
  createRoom: (propertyId, b) => post(`/properties/${propertyId}/rooms`, b),
  uploadPhotos: (id, fd, onProgress) => upload(`/properties/${id}/photos`, fd, onProgress),
  orderPhotos: (id, ids) => post(`/properties/${id}/photos/order`, { ids }),
  photoCaption: (id, caption) => post(`/photos/${id}`, { caption }),
  photoCover: (id) => post(`/photos/${id}/cover`),
  photoDelete: (id) => post(`/photos/${id}/delete`),
  updateRoom: (id, b) => post(`/rooms/${id}`, b),

  saveAmenity: (b) => post('/amenities', b),

  promotions: () => call('/promotions'),
  savePromotion: (b) => post('/promotions', b),
  bookings: (params) => call('/bookings', { params }),
  messages: () => call('/messages'),
  readMessage: (id) => post(`/messages/${id}/read`),
  users: () => call('/users'),
  saveUser: (b) => post('/users', b),
  audit: () => call('/audit'),
  gallery: () => call('/gallery'),
  galleryUpload: (fd, onProgress) => upload('/gallery', fd, onProgress),
  galleryOrder: (ids) => post('/gallery/order', { ids }),
  galleryUpdate: (id, b) => post(`/gallery/${id}`, b),
  galleryDelete: (id) => post(`/gallery/${id}/delete`),
  beds24Preview: () => call('/beds24/sync'),
  beds24Apply: () => post('/beds24/sync'),
  beds24Overview: () => call('/beds24/overview'),
  beds24Test: () => post('/beds24/test'),
  beds24CalendarSync: (days) => post('/beds24/calendar/sync', { days }),
  beds24Calendar: (month) => call('/beds24/calendar', { params: { month } }),
  beds24Bookings: (filter) => call('/beds24/bookings', { params: { filter } }),
  beds24SendBookings: (id) => post('/beds24/bookings/send', id ? { id } : {}),
  beds24Credentials: () => call('/beds24/credentials'),
  beds24SaveCredentials: (b) => post('/beds24/credentials', b),
  beds24DeleteCredentials: () => post('/beds24/credentials/delete'),
  beds24Switches: (b) => post('/beds24/switches', b),
  beds24AutoSetup: (b = {}) => post('/beds24/auto-setup', b),
  beds24PriceFields: () => call('/beds24/price-fields'),
  beds24SavePriceField: (field) => post('/beds24/price-field', { field }),
}

/**
 * Kecilkan foto di browser sebelum upload (maks 2400 px, JPEG 90%).
 * Foto HP 8–15 MB jadi ~1 MB → upload jauh lebih cepat & tidak kena batas server.
 * Orientasi foto HP otomatis dibetulkan oleh browser. Foto HEIC (iPhone) ikut dikonversi bila browser bisa membukanya.
 */
export async function shrinkImage(file, max = 2400) {
  const small = file.size < 1.5 * 1024 * 1024 && /^image\/(jpeg|webp)$/.test(file.type)
  let bmp
  try {
    bmp = await createImageBitmap(file)
  } catch {
    if (/^image\/(jpeg|png|webp)$/.test(file.type)) return file // biarkan server yang memproses
    throw new AdminError(`"${file.name}" tidak bisa dibuka. Gunakan foto JPG, PNG, atau WebP.`, 422)
  }
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height))
  if (small && scale === 1) { bmp.close?.(); return file }
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bmp.width * scale)
  canvas.height = Math.round(bmp.height * scale)
  canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height)
  bmp.close?.()
  const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.9))
  if (!blob) return file
  return new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' })
}
