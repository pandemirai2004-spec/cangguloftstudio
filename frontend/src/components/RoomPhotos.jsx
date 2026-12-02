import { ImagePlus } from 'lucide-react'
import { useI18n } from '../i18n'

/**
 * Foto loft hanya dari admin (Admin → Room & foto → pilih room → Foto room ini).
 * Urutan: foto utama (bintang) lebih dulu, lalu foto room lainnya.
 */
export function roomPhotos(room) {
  const own = (room?.images || []).map((im) => ({ src: im.url, thumb: im.thumb_url || im.url }))
  if (!room?.cover_image) return own
  const cover = own.find((o) => o.src === room.cover_image) || { src: room.cover_image, thumb: room.cover_image }
  return [cover, ...own.filter((o) => o.src !== cover.src)]
}

/** Kotak kosong rapi selama foto belum diupload */
export function PhotoSlot({ className = '', small = false }) {
  const { t } = useI18n()
  return (
    <div className={`grid h-full w-full place-items-center bg-sand-100 text-night-900/35 ${className}`}>
      <span className="flex flex-col items-center gap-1.5 text-center">
        <ImagePlus className={small ? 'size-5' : 'size-7'} />
        {!small && <span className="px-3 text-xs font-semibold">{t('photos.soon')}</span>}
      </span>
    </div>
  )
}

/** Foto kecil (kartu room lain, ringkasan booking) */
export function RoomThumb({ room, className = '' }) {
  const ph = roomPhotos(room)[0]
  return ph
    ? <img src={ph.thumb} alt="" loading="lazy" className={`object-cover ${className}`} />
    : <div className={`overflow-hidden ${className}`}><PhotoSlot small /></div>
}

/**
 * Kolase 3 foto room.
 * HP: 1 foto besar di atas + 2 foto kecil berdampingan (tidak terlalu tinggi).
 * Tablet/desktop: 1 foto besar kiri + 2 foto bertumpuk kanan.
 */
export function RoomPhotoGrid({ photos, onOpen, height = 'sm:h-[520px] lg:h-[620px]', children }) {
  const n = Math.min(photos.length, 3)
  const cell = (i) => {
    const ph = photos[i]
    const big = i === 0
    const cls = big
      ? `col-span-2 aspect-[16/11] ${n === 3 ? 'sm:col-span-1 sm:row-span-2' : n === 2 ? 'sm:col-span-1 sm:row-span-2' : 'sm:col-span-2 sm:row-span-2'} sm:aspect-auto`
      : `aspect-[4/3] ${n === 2 ? 'col-span-2 sm:col-span-1 sm:row-span-2' : ''} sm:aspect-auto`
    const inner = ph
      ? <img src={big ? ph.src : ph.thumb} alt="" loading="lazy" className="h-full w-full object-cover transition duration-700 hover:scale-105" />
      : <PhotoSlot />
    return onOpen && ph
      ? <button key={i} type="button" onClick={() => onOpen(i)} className={`overflow-hidden rounded-[16px] sm:rounded-[20px] ${cls}`}>{inner}</button>
      : <div key={i} className={`overflow-hidden rounded-[16px] sm:rounded-[20px] ${cls}`}>{inner}</div>
  }
  const cols = n === 3 ? 'sm:grid-cols-[1.5fr_1fr]' : 'sm:grid-cols-2'
  return (
    <div className={`relative grid grid-cols-2 gap-2.5 sm:grid-rows-2 sm:gap-3 ${cols} ${height}`}>
      {n === 0 ? <div className="col-span-2 aspect-[16/11] overflow-hidden rounded-[16px] sm:row-span-2 sm:aspect-auto sm:rounded-[20px]"><PhotoSlot /></div>
        : Array.from({ length: n }, (_, i) => cell(i))}
      {children}
    </div>
  )
}
