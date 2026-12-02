import { useEffect, useState } from 'react'
import { useSearchParams, useNavigate } from 'react-router-dom'
import { Users, BedDouble, Maximize, Clock, CheckCircle2, XCircle, Loader2, MessageCircle, Tag, Search, ArrowRight, Images } from 'lucide-react'
import { api } from '../lib/api'
import { useProperty } from '../hooks/useProperty'
import { rupiah, formatDate, addDays, today, nightsBetween, waLink, money, approx } from '../lib/format'
import { useI18n } from '../i18n'
import AmenityIcon from '../components/AmenityIcon'
import { DateField, useStayCalendar, fitCheckOut } from '../components/DatePicker'
import SelectField from '../components/SelectField'
import { ErrorState, PromoCard } from '../components/ui'
import { Lightbox } from '../components/Gallery'
import { Location } from './Home'
import { roomPhotos, RoomPhotoGrid } from '../components/RoomPhotos'

/** /lofts: semua tipe loft + cek harga & ketersediaan per tanggal */
export default function Lofts() {
  const { t, lang } = useI18n()
  const [sp, setSp] = useSearchParams()
  const navigate = useNavigate()
  const { p, error, loading, reload } = useProperty()
  const cal = useStayCalendar(p?.id, null)
  const cell = 'group relative min-w-0 cursor-pointer px-5 py-3.5 transition hover:bg-gold-soft/60 lg:flex-1 lg:rounded-2xl'

  const [stay, setStay] = useState({
    check_in: sp.get('check_in') || '',
    check_out: sp.get('check_out') || '',
    adults: sp.get('guests') || sp.get('adults') || '2',
    children: sp.get('children') || '0',
  })
  const focusRoom = Number(sp.get('room')) || null
  const [quotes, setQuotes] = useState(null)
  const [checking, setChecking] = useState(false)
  const [qError, setQError] = useState(null)
  const [gallery, setGallery] = useState(null) // { items, index }
  const nights = nightsBetween(stay.check_in, stay.check_out)

  const check = async (s = stay) => {
    if (!p || !s.check_in || !s.check_out) return
    setChecking(true)
    setQError(null)
    try {
      const res = await api.availability({ property_id: p.id, check_in: s.check_in, check_out: s.check_out, adults: s.adults, children: s.children })
      setQuotes(Object.fromEntries(res.data.map((q) => [q.room_id, q])))
      setSp({ check_in: s.check_in, check_out: s.check_out, guests: s.adults, ...(s.children !== '0' && { children: s.children }), ...(focusRoom && { room: focusRoom }) }, { replace: true })
    } catch (e) {
      setQError(e.message)
      setQuotes(null)
    } finally {
      setChecking(false)
    }
  }

  useEffect(() => {
    if (!p) return
    if (stay.check_in && stay.check_out) check()
    if (focusRoom) setTimeout(() => document.getElementById(`loft-${focusRoom}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 300)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p?.id])
  useEffect(() => {
    if (quotes) check()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang])

  const book = (room) => {
    const qs = new URLSearchParams({ room: room.id, check_in: stay.check_in, check_out: stay.check_out, adults: stay.adults, children: stay.children })
    navigate(`/booking?${qs}`)
  }

  return (
    <div className="space-y-3 px-3 pt-3">
      <section className="panel panel-in bg-cream pt-32 sm:pt-36">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="script">{t('lofts.eyebrow')}</p>
            <h1 className="mt-2 font-serif text-[36px] font-medium leading-[1.05] tracking-[-0.02em] text-night-900 sm:text-[60px]">{t('lofts.title1')} <em className="text-night-700">{t('lofts.title2')}</em></h1>
            <p className="mt-4 max-w-xl text-[15.5px] leading-relaxed text-muted">{nights > 0 ? t('detail.roomsHintDates') : t('lofts.pageText')}</p>
          </div>
          {p && (
            <p className="flex flex-wrap gap-2 text-[13px] text-night-900">
              <span className="flex items-center gap-1.5 rounded-full bg-sand-50 px-3 py-1.5"><Clock className="size-4 text-gold-700" /> Check-in {p.check_in_time}</span>
              <span className="flex items-center gap-1.5 rounded-full bg-sand-50 px-3 py-1.5"><Clock className="size-4 text-gold-700" /> Check-out {p.check_out_time}</span>
            </p>
          )}
        </div>

        {/* bar tanggal */}
        <form onSubmit={(e) => { e.preventDefault(); check() }} className="mt-8 grid grid-cols-2 rounded-[22px] border border-night-900/10 bg-white lg:flex lg:items-center lg:p-2">
          <DateField cal={cal} className={`${cell} border-b border-r border-night-900/10 lg:border-b-0`} label="Check-in" value={stay.check_in} min={today()}
            onChange={(v) => setStay((s) => {
              const max = cal?.maxOut(v)
              const keep = s.check_out && s.check_out > v && (!max || s.check_out <= max)
              return { ...s, check_in: v, check_out: keep ? s.check_out : fitCheckOut(cal, v) }
            })} />
          <DateField cal={cal} mode="out" checkIn={stay.check_in} className={`${cell} border-b border-night-900/10 lg:border-b-0 lg:border-r`} label="Check-out" value={stay.check_out}
            min={stay.check_in ? addDays(stay.check_in, 1) : addDays(today(), 1)} onChange={(v) => setStay((s) => ({ ...s, check_out: v }))} />
          <SelectField className={`${cell} border-r border-night-900/10`} label={t('common.adults')} value={stay.adults}
            options={[1, 2, 3, 4].map((n) => ({ value: String(n), label: String(n) }))}
            onChange={(v) => setStay((s) => ({ ...s, adults: v }))} />
          <SelectField className={cell} label={t('common.children')} value={stay.children}
            options={[0, 1, 2].map((n) => ({ value: String(n), label: String(n) }))}
            onChange={(v) => setStay((s) => ({ ...s, children: v }))} />
          <div className="col-span-2 p-3 lg:p-0">
            <button className="btn-accent h-14 w-full px-7 text-[15px] lg:w-auto" disabled={checking || !stay.check_in}>
              {checking ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />} {t('detail.checkBtn')}
            </button>
          </div>
        </form>
        {qError && <p className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">{qError}</p>}

        {/* daftar loft */}
        <div className="mt-10 space-y-6">
          {loading && [0, 1].map((i) => <div key={i} className="h-[420px] animate-pulse rounded-3xl bg-sand-100" />)}
          {error && <ErrorState error={error} onRetry={reload} />}
          {p?.rooms.map((r, i) => {
            const q = quotes?.[r.id]
            const photos = roomPhotos(r)
            const items = photos.map((ph) => ({ src: ph.src, alt: r.name }))
            return (
              <article key={r.id} id={`loft-${r.id}`} className={`grid gap-6 rounded-[26px] bg-white p-3 sm:p-4 lg:grid-cols-[1.15fr_1fr] lg:gap-10 ${focusRoom === r.id ? 'ring-2 ring-gold-500' : ''}`}>
                <RoomPhotoGrid photos={photos} height="sm:h-[440px]" onOpen={(k) => setGallery({ items, index: k })}>
                  {photos.length > 0 && <button type="button" onClick={() => setGallery({ items, index: 0 })} className="btn-cream absolute bottom-3 left-3 h-9 px-3.5 text-xs shadow"><Images className="size-4" /> {t('lofts.photos', { n: photos.length })}</button>}
                </RoomPhotoGrid>
                <div className="flex flex-col px-2 pb-3 sm:px-3 lg:py-4 lg:pr-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <h2 className="font-serif text-[27px] font-medium leading-[1.1] text-night-900 sm:text-[38px]">{r.name}</h2>
                    <RoomStatus q={q} checking={checking} />
                  </div>
                  <p className="mt-2 text-[15px] leading-relaxed text-muted">{r.description}</p>
                  <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm text-night-900">
                    {r.size_sqm && <span className="flex items-center gap-1.5"><Maximize className="size-4 text-gold-700" /> {r.size_sqm} m²</span>}
                    <span className="flex items-center gap-1.5"><Users className="size-4 text-gold-700" /> {t('card.maxGuests', { n: r.max_guests })}</span>
                    {r.bed_type && <span className="flex items-center gap-1.5"><BedDouble className="size-4 text-gold-700" /> {r.bed_type}</span>}
                  </div>
                  <ul className="mt-5 grid grid-cols-2 gap-x-4 gap-y-2.5 text-[13.5px] text-ink">
                    {r.amenities.map((a) => <li key={a.id} className="flex items-center gap-2"><AmenityIcon name={a.icon} className="size-4 shrink-0 text-night-700" /> {a.name}</li>)}
                  </ul>
                  <div className="mt-auto pt-6">
                    {q?.available ? (
                      <div className="rounded-2xl bg-sand-50 p-4 text-sm">
                        <Row l={`${rupiah(q.price_per_night)} × ${t('common.nNights', { n: q.nights })}`} r={rupiah(q.total)} />
                        {q.discount > 0 && <Row l={<span className="flex items-center gap-1 text-gold-700"><Tag className="size-3.5" /> {q.promo.title}</span>} r={<span className="text-gold-700">-{rupiah(q.discount)}</span>} />}
                        <div className="mt-2 flex items-end justify-between border-t border-night-900/10 pt-2">
                          <span className="text-muted">{formatDate(stay.check_in)} – {formatDate(stay.check_out)}</span>
                          <b className="font-serif text-[26px] font-medium text-night-900">{rupiah(q.total_after_discount ?? q.total)}</b>
                        </div>
                        {approx(q.total_after_discount ?? q.total) && <p className="text-right text-xs text-muted">{t('currency.approxPay', { approx: approx(q.total_after_discount ?? q.total) })}</p>}
                      </div>
                    ) : q && !q.available ? (
                      <p className={`rounded-2xl p-4 text-sm ${q.reason ? 'bg-gold-soft text-night-900' : 'bg-red-50 text-red-700'}`}>{unavailableText(q, r, t)}</p>
                    ) : (
                      <p className="text-night-900"><span className="text-xs text-muted">{t('common.from')}</span><br /><b className="font-serif text-[26px] font-medium sm:text-[30px]">{money(r.base_price)}</b> <span className="text-sm text-muted">{t('common.perNight')}</span></p>
                    )}
                    <div className="mt-4 flex flex-wrap gap-2.5">
                      {q?.available ? (
                        <button type="button" onClick={() => book(r)} className="btn-accent h-12 px-6">{t('detail.continue')} <ArrowRight className="size-4" /></button>
                      ) : (
                        <button type="button" onClick={() => { const el = document.querySelector('button[aria-haspopup=dialog]'); el?.scrollIntoView({ block: 'center' }); setTimeout(() => el?.click(), 350) }} className="btn-primary h-12 px-6" disabled={checking}>{t('detail.pickDates')}</button>
                      )}
                      <a href={waLink(stay.check_in ? t('wa.propertyDates', { name: r.name, in: stay.check_in, out: stay.check_out }) : t('wa.property', { name: r.name }))}
                        target="_blank" rel="noreferrer" className="btn-ghost h-12 px-5"><MessageCircle className="size-4 text-[#25D366]" /> {t('detail.askWa')}</a>
                    </div>
                  </div>
                </div>
              </article>
            )
          })}
        </div>

        {p?.promotions?.length > 0 && (
          <div className="mt-14">
            <h2 className="font-serif text-[26px] font-medium text-night-900 sm:text-[32px]">{t('lofts.offers')}</h2>
            <div className="mt-5 grid gap-4 md:grid-cols-3">
              {p.promotions.map((pr, i) => <PromoCard key={pr.id} promo={pr} dark={i === 0} />)}
            </div>
          </div>
        )}

        {p?.amenities?.length > 0 && (
          <div className="mt-14">
            <h2 className="font-serif text-[26px] font-medium text-night-900 sm:text-[32px]">{t('detail.amenities')}</h2>
            <ul className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {p.amenities.map((a) => (
                <li key={a.id} className="flex items-center gap-3 rounded-2xl bg-sand-50 px-4 py-3.5 text-sm font-medium text-night-900">
                  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-sky"><AmenityIcon name={a.icon} className="size-4" /></span> {a.name}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
      <Location />
      {gallery && <Lightbox items={gallery.items} index={gallery.index} onClose={() => setGallery(null)} onIndex={(index) => setGallery((g) => ({ ...g, index }))} />}
    </div>
  )
}

function Row({ l, r }) {
  return <div className="flex items-center justify-between gap-3 py-0.5"><span className="text-muted">{l}</span><span>{r}</span></div>
}

/** Pesan untuk loft yang tidak bisa dibooking online (alasan dari API) */
function unavailableText(q, room, t) {
  if (q.reason === 'min_stay') return t('detail.minStay', { n: q.min_stay })
  if (q.reason === 'not_online') return t('detail.notOnline')
  if (q.reason === 'live_unavailable') return t('detail.liveUnavailable')
  if (!q.fits_guests) return t('detail.tooMany', { n: room.max_guests })
  return t('detail.full')
}

function RoomStatus({ q, checking }) {
  const { t } = useI18n()
  if (checking) return <Loader2 className="size-5 animate-spin text-muted" />
  if (!q) return null
  return q.available ? (
    <span className="flex items-center gap-1 rounded-full bg-sky px-3 py-1.5 text-xs font-semibold text-night-900">
      <CheckCircle2 className="size-3.5" /> {t('status.available')}{q.units_left > 1 && q.units_left <= 3 ? ` · ${t('status.left', { n: q.units_left })}` : ''}
    </span>
  ) : (
    <span className="flex items-center gap-1 rounded-full bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700">
      <XCircle className="size-3.5" /> {q.reason === 'min_stay' ? t('status.minStay', { n: q.min_stay }) : q.reason ? t('status.viaWa') : q.fits_guests ? t('status.full') : t('status.overCapacity')}
    </span>
  )
}
