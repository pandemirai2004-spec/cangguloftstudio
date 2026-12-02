/**
 * KONTEN WEBSITE CANGGU LOFT STUDIO
 * ------------------------------------------------------------------
 * Semua teks tetap (jarak lokasi, stay plan, fasilitas, foto galeri,
 * dll.) ada di file ini. Ubah di sini lalu build ulang.
 * Harga, kamar, promo & foto kamar diatur dari /admin (database).
 *
 * Format teks dua bahasa: { id: 'Bahasa Indonesia', en: 'English' }
 */

export const SITE = {
  name: 'Canggu Loft Studio',
  // slug properti di database (tabel properties)
  propertySlug: import.meta.env.VITE_PROPERTY_SLUG || 'canggu-loft-studio',
  address: 'Jl. Uma Dwi No. 99, Canggu, Kec. Kuta Utara, Kabupaten Badung, Bali 80361',
  addressShort: 'Jl. Uma Dwi No. 99, Canggu',
  lat: -8.6232645,
  lng: 115.1505559,
  mapsUrl: 'https://maps.app.goo.gl/H2VA5v4LZLjAQpsm7',
  instagram: '', // isi mis. 'https://instagram.com/cangguloftstudio'
  blog: 'https://blog.cangguloftstudio.com',
}

/** Teks dua bahasa → sesuai bahasa aktif */
export const L = (v, lang) => (v && typeof v === 'object' && !Array.isArray(v) ? v[lang] ?? v.id : v)

// BASE_URL = '/' di produksi; './' di pratinjau demo (npm run build:demo)
const BASE = import.meta.env.BASE_URL || '/'
const img = (name) => ({ src: `${BASE}images/cls/${name}.webp`, thumb: `${BASE}images/cls/${name}-sm.webp` })
export const photo = img

/**
 * Foto bawaan (dipakai bila admin belum meng-upload foto).
 * Folder: public/images/cls/1br = One Bedroom Loft, 2br = Two Bedroom Double Loft, property = gedung/kolam/taman.
 */
const one = (n) => img(`1br/${n}`)
const two = (n) => img(`2br/${String(n).padStart(2, '0')}`)
const prop = (n) => img(`property/${n}`)
export const MAP_IMAGE = `${BASE}images/cls/property/map.webp`

export const PHOTOS = {
  hero: prop('exterior'),
  about: prop('aerial'),
  aboutMini: prop('pool'),
  amenities: [prop('garden'), one(129), two(4)],
}

/** Statistik singkat di bagian "who we are" */
export const STATS = [
  { icon: 'layers', value: '2', label: { id: 'Tipe loft', en: 'Loft types' } },
  { icon: 'maximize', value: '40–60', label: { id: 'Meter persegi', en: 'Square metres' } },
  { icon: 'users', value: '4', label: { id: 'Tamu maks.', en: 'Guests max.' } },
]

/** Jarak dari properti (perkiraan; cek ulang dengan Google Maps) */
export const NEARBY = [
  { icon: 'coffee', name: { id: 'Kafe & restoran Babakan', en: 'Babakan cafés & restaurants' }, min: 3, by: 'scooter' },
  { icon: 'waves', name: { id: 'Pantai Batu Bolong', en: 'Batu Bolong Beach' }, min: 12, by: 'scooter' },
  { icon: 'sailboat', name: { id: 'Bali Paddle Academy', en: 'Bali Paddle Academy' }, min: 10, by: 'scooter' },
  { icon: 'music', name: { id: 'Berawa & Finns Beach Club', en: 'Berawa & Finns Beach Club' }, min: 15, by: 'scooter' },
  { icon: 'sunset', name: { id: 'Echo Beach', en: 'Echo Beach' }, min: 15, by: 'scooter' },
  { icon: 'plane', name: { id: 'Bandara Ngurah Rai', en: 'Ngurah Rai Airport' }, min: 60, by: 'car' },
]

/**
 * Stay plan. `discount` & `minNights` harus sama dengan promo otomatis di /admin → Promo
 * supaya harga di website sesuai.
 */
export const STAY_PLANS = [
  {
    key: 'daily', icon: 'sun', nights: { id: '1 – 6 malam', en: '1 – 6 nights' }, discount: 0, minNights: 1,
    title: { id: 'Daily Stay', en: 'Daily Stay' },
    text: { id: 'Disambut hangat sejak pertama tiba.', en: 'Feel welcome from the moment you arrive.' },
    incl: { id: 'YANG TERMASUK', en: "WHAT'S INCLUDED" },
    items: {
      id: ['Welcome drink saat tiba', 'Housekeeping', 'Antar-jemput bandara (atas permintaan)', 'Akses kolam renang & taman'],
      en: ['Welcome drink on arrival', 'Housekeeping', 'Airport transfer on request', 'Pool & garden access'],
    },
    note: { id: 'Harga langsung terbaik', en: 'Best direct rate' }, badge: { id: 'Fleksibel', en: 'Flexible' },
  },
  {
    key: 'weekly', icon: 'calendar-days', nights: { id: '7 – 27 malam · hemat 10%', en: '7 – 27 nights · save 10%' }, discount: 10, minNights: 7,
    title: { id: 'Weekly Stay', en: 'Weekly Stay' },
    text: { id: 'Lebih banyak waktu untuk surfing, kafe dan sunset.', en: 'More time for surf, cafés and sunsets.' },
    incl: { id: 'SEMUA DI DAILY, DITAMBAH', en: 'EVERYTHING IN DAILY, PLUS' },
    items: {
      id: ['Diskon 10% dari harga per malam', 'Satu kali laundry gratis', 'Late check-out bila tersedia', 'Diskon sewa motor'],
      en: ['10% off the nightly rate', 'One free laundry service', 'Late check-out when available', 'Scooter rental discount'],
    },
    note: { id: 'Otomatis terpotong', en: 'Applied automatically' }, badge: '-10%',
  },
  {
    key: 'monthly', icon: 'house', nights: { id: '28+ malam · hemat 20%', en: '28+ nights · save 20%' }, discount: 20, minNights: 28, best: true,
    title: { id: 'Monthly Stay', en: 'Monthly Stay' },
    text: { id: 'Tinggal di loft sendiri di Canggu, seperti warga lokal.', en: 'Settle into your own loft in Canggu, like a local.' },
    incl: { id: 'SEMUA DI WEEKLY, DITAMBAH', en: 'EVERYTHING IN WEEKLY, PLUS' },
    items: {
      id: ['Diskon 20%, harga bulanan terbaik', 'Pembersihan & ganti sprei mingguan', 'Wi-Fi cepat untuk kerja remote', 'Listrik sudah termasuk'],
      en: ['20% off, our best monthly price', 'Weekly cleaning & linen change', 'Fast Wi-Fi for remote work', 'Electricity included'],
    },
    note: { id: 'Otomatis terpotong', en: 'Applied automatically' }, badge: '-20%',
  },
]

/** Fasilitas di beranda (ikon dari lucide.dev) */
export const AMENITIES = [
  { icon: 'waves', t: { id: 'Kolam renang', en: 'Swimming pool' }, d: { id: 'Dengan kursi berjemur & handuk', en: 'With sun loungers & towels' } },
  { icon: 'trees', t: { id: 'Taman tropis', en: 'Tropical garden' }, d: { id: 'Hijau dan tenang', en: 'Green and quiet all day' } },
  { icon: 'cooking-pot', t: { id: 'Dapur pribadi', en: 'Private kitchen' }, d: { id: 'Kompor, ketel & peralatan makan', en: 'Stove, kettle & tableware' } },
  { icon: 'wifi', t: { id: 'Wi-Fi cepat', en: 'Fast Wi-Fi' }, d: { id: 'Lancar untuk video call', en: 'Good for video calls' } },
  { icon: 'snowflake', t: { id: 'AC', en: 'Air-conditioning' }, d: { id: 'Plus kipas angin di lantai atas', en: 'Plus a ceiling fan upstairs' } },
  { icon: 'sparkles', t: { id: 'Housekeeping', en: 'Housekeeping' }, d: { id: 'Handuk & sprei bersih', en: 'Fresh towels and linen' } },
  { icon: 'bike', t: { id: 'Sewa motor', en: 'Scooter rental' }, d: { id: 'Diatur oleh tim kami', en: 'Arranged by our team' } },
  { icon: 'car', t: { id: 'Parkir', en: 'Parking' }, d: { id: 'Untuk motor & mobil', en: 'For scooters & cars' } },
]
