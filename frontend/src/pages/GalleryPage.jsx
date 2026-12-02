import { useState } from 'react'
import { useI18n } from '../i18n'
import { Lightbox } from '../components/Gallery'
import { useGalleryItems } from './Home'

/** /gallery: semua foto dari admin */
export default function GalleryPage() {
  const { t } = useI18n()
  const { items: list, loading } = useGalleryItems('page')
  const [open, setOpen] = useState(null)
  return (
    <div className="px-3 pt-3">
      <section className="panel panel-in bg-cream pt-32 text-center sm:pt-36">
        <p className="script">{t('gallery.eyebrow')}</p>
        <h1 className="mt-2 font-sans text-[30px] font-semibold tracking-[0.06em] text-night-900 sm:text-[56px]">{t('gallery.title')}</h1>
        <p className="mx-auto mt-3 max-w-xl text-[15px] text-muted sm:text-[15.5px]">{t('gallery.text')}</p>
        <div className="mt-8 columns-2 gap-2.5 text-left sm:mt-9 sm:columns-3 sm:gap-3 lg:columns-4 [&>*]:mb-2.5 sm:[&>*]:mb-3">
          {loading && !list.length && [0, 1, 2, 3].map((i) => <div key={i} className={`animate-pulse rounded-[18px] bg-sand-100 ${i % 2 ? 'h-40' : 'h-56'}`} />)}
          {list.map((g, i) => (
            <button key={g.src} type="button" onClick={() => setOpen(i)} className="group relative block w-full break-inside-avoid overflow-hidden rounded-[16px] bg-sand-100 sm:rounded-[18px]">
              <img src={g.thumb} alt={g.alt} loading="lazy" decoding="async" className="w-full object-cover transition duration-700 group-hover:scale-[1.04]" />
              {g.alt && <span className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-night-950/75 to-transparent px-3 pb-2.5 pt-8 text-xs font-semibold text-white opacity-0 transition group-hover:opacity-100">{g.alt}</span>}
            </button>
          ))}
        </div>
        {!loading && !list.length && <p className="mt-10 text-muted">{t('gallery.empty')}</p>}
      </section>
      {open !== null && <Lightbox items={list} index={open} onClose={() => setOpen(null)} onIndex={setOpen} />}
    </div>
  )
}
