import { useCallback, useEffect } from 'react'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { useI18n } from '../i18n'

/** Foto layar penuh dengan tombol sebelum/berikut (juga tombol panah keyboard), Esc untuk menutup */
export function Lightbox({ items, index, onClose, onIndex }) {
  const { t } = useI18n()
  const n = items.length
  const go = useCallback((d) => onIndex((index + d + n) % n), [index, n, onIndex])
  useEffect(() => {
    const key = (e) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowRight') go(1)
      if (e.key === 'ArrowLeft') go(-1)
    }
    document.addEventListener('keydown', key)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', key); document.body.style.overflow = prev }
  }, [go, onClose])
  const it = items[index]
  if (!it) return null
  return (
    <div role="dialog" aria-modal="true" aria-label={t('gallery.viewer')} className="fixed inset-0 z-50 flex flex-col bg-night-950/95 text-white" onClick={onClose}>
      <div className="flex items-center justify-between px-5 py-4 text-sm" onClick={(e) => e.stopPropagation()}>
        <span className="tabular-nums text-white/60">{index + 1} / {n}</span>
        <button type="button" onClick={onClose} aria-label={t('gallery.close')} className="grid size-11 place-items-center rounded-full hover:bg-white/10"><X className="size-5" /></button>
      </div>
      <div className="relative flex min-h-0 flex-1 items-center justify-center px-4 sm:px-20">
        <img src={it.src} alt={it.alt} className="max-h-full max-w-full rounded-xl object-contain shadow-2xl" onClick={(e) => e.stopPropagation()} />
        {n > 1 && (
          <>
            <button type="button" onClick={(e) => { e.stopPropagation(); go(-1) }} aria-label={t('gallery.prev')} className="absolute left-3 top-1/2 grid size-12 -translate-y-1/2 place-items-center rounded-full bg-white/10 hover:bg-white/20 sm:left-6"><ChevronLeft className="size-6" /></button>
            <button type="button" onClick={(e) => { e.stopPropagation(); go(1) }} aria-label={t('gallery.next')} className="absolute right-3 top-1/2 grid size-12 -translate-y-1/2 place-items-center rounded-full bg-white/10 hover:bg-white/20 sm:right-6"><ChevronRight className="size-6" /></button>
          </>
        )}
      </div>
      <p className="min-h-16 px-5 py-4 text-center text-sm text-white/70" onClick={(e) => e.stopPropagation()}>{it.alt}</p>
    </div>
  )
}
