import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, X } from 'lucide-react'
import { api } from '../lib/api'
import { addDays, formatDate, today } from '../lib/format'
import { useI18n } from '../i18n'
import { useMedia } from '../lib/useMedia'

/* ------------------------------------------------------------------
 * Data kalender (harga & ketersediaan dari Beds24 lewat GET /calendar)
 * ------------------------------------------------------------------ */
const cache = new Map()

/**
 * Ketersediaan per tanggal. roomId kosong = gabungan semua room ("Semua loft").
 * Hasil null bila Beds24 belum tersambung: kalender tetap bisa dipakai tanpa tanda penuh.
 */
export function useStayCalendar(propertyId, roomId) {
  const [rooms, setRooms] = useState(() => cache.get(propertyId) || null)
  useEffect(() => {
    if (!propertyId) return undefined
    if (cache.has(propertyId)) { setRooms(cache.get(propertyId)); return undefined }
    let live = true
    api.calendar({ property_id: propertyId, from: today(), to: addDays(today(), 120) })
      .then((r) => {
        const list = r.fresh && r.data?.length
          ? r.data.map((x) => ({ id: x.room_id, map: new Map(x.days.map((d) => [d.date, d])) }))
          : []
        cache.set(propertyId, list)
        if (live) setRooms(list)
      })
      .catch(() => live && setRooms([]))
    return () => { live = false }
  }, [propertyId])

  return useMemo(() => {
    const list = (rooms || []).filter((r) => !roomId || String(r.id) === String(roomId))
    if (!list.length) return null
    const open = (r, d) => { const x = r.map.get(d); return !x || x.available }
    return {
      /** tanggal bisa dipakai check-in (minimal satu room kosong) */
      canIn: (d) => list.some((r) => open(r, d)),
      /** harga termurah malam itu */
      price: (d) => {
        const ps = list.map((r) => r.map.get(d)).filter((x) => x && x.available && x.price > 0).map((x) => x.price)
        return ps.length ? Math.min(...ps) : null
      },
      /** tanggal check-out terjauh dari check-in ci (malam penuh pertama menjadi batas) */
      maxOut: (ci) => {
        let best = null
        for (const r of list) {
          if (!open(r, ci)) continue
          let d = ci
          for (let i = 0; i < 120 && open(r, d); i++) d = addDays(d, 1)
          if (!best || d > best) best = d
        }
        return best
      },
      minStay: (ci) => Math.max(1, ...list.map((r) => r.map.get(ci)?.min_stay || 1)),
    }
  }, [rooms, roomId])
}

/** Check-out yang disarankan: n malam, dipendekkan bila ada malam penuh */
export function fitCheckOut(cal, ci, nights = 3) {
  const want = addDays(ci, nights)
  const max = cal?.maxOut(ci)
  if (!max) return want
  return max < want ? (max > ci ? max : addDays(ci, 1)) : want
}

/* ------------------------------------------------------------------
 * Kolom tanggal + kalender
 * ------------------------------------------------------------------ */
const pad = (n) => String(n).padStart(2, '0')
const iso = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`
const shortPrice = (p, lang) => (p >= 1e6 ? (p / 1e6).toFixed(p % 1e6 ? 1 : 0).replace('.', lang === 'id' ? ',' : '.') + (lang === 'id' ? 'jt' : 'm') : Math.round(p / 1000) + (lang === 'id' ? 'rb' : 'k'))

/**
 * mode="in"  : pilih check-in, tanggal penuh dicoret.
 * mode="out" : pilih check-out setelah checkIn; tanggal lewat malam penuh tidak bisa dipilih.
 */
export function DateField({ label, value, min, onChange, className = '', icon = true, cal = null, mode = 'in', checkIn = '' }) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const btn = useRef(null)
  return (
    <div className={`group relative ${className}`}>
      <button
        ref={btn}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="block w-full cursor-pointer text-left outline-none"
      >
        <span className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">{label}</span>
        <span className={`mt-1.5 flex items-center gap-2.5 text-[15px] font-semibold ${value ? 'text-night-900' : 'text-night-900/50'}`}>
          {icon && <CalendarDays className="size-[18px] shrink-0 text-gold-500" />}
          <span className="min-w-0 flex-1 truncate">
            {value ? <><span className="hidden sm:inline">{formatDate(value, { weekday: 'short' })}, </span>{formatDate(value)}</> : t('search.addDate')}
          </span>
          <ChevronDown className={`size-4 shrink-0 text-night-900/40 transition group-hover:text-gold-600 ${open ? 'rotate-180 text-gold-600' : ''}`} />
        </span>
      </button>
      {open && (
        <CalendarPopover
          anchor={btn}
          label={label}
          value={value}
          min={min}
          cal={cal}
          mode={mode}
          checkIn={checkIn}
          onPick={(d) => { onChange(d); setOpen(false) }}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  )
}

function CalendarPopover({ anchor, label, value, min, cal, mode, checkIn, onPick, onClose }) {
  const { t, lang } = useI18n()
  const small = useMedia('(max-width: 639px)')
  const pop = useRef(null)
  const start = value || (mode === 'out' && checkIn) || min || today()
  const [view, setView] = useState(() => { const d = new Date(start + 'T00:00:00'); return { y: d.getFullYear(), m: d.getMonth() } })
  const [hover, setHover] = useState(null)
  const [pos, setPos] = useState(null)
  const nudged = useRef(false)

  // posisi di bawah (atau atas) kolom; di HP tampil sebagai lembar dari bawah
  useLayoutEffect(() => {
    if (small) return undefined
    const place = () => {
      const r = anchor.current?.getBoundingClientRect()
      const el = pop.current
      if (!r || !el) return
      const w = el.offsetWidth, h = el.offsetHeight
      let top = r.bottom + 10
      if (top + h > window.innerHeight - 8 && r.top - h - 10 > 8) top = r.top - h - 10
      else if (top + h > window.innerHeight - 8 && !nudged.current) {
        // tidak muat di atas maupun di bawah: geser halaman sedikit supaya kalender terlihat utuh
        nudged.current = true
        window.scrollBy({ top: Math.min(top + h - window.innerHeight + 16, r.top - 90), behavior: 'smooth' })
      }
      const left = Math.min(Math.max(12, r.left - 16), window.innerWidth - w - 12)
      setPos({ top, left })
    }
    place()
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => { window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true) }
  }, [anchor, small, view])

  useEffect(() => {
    const down = (e) => { if (!pop.current?.contains(e.target) && !anchor.current?.contains(e.target)) onClose() }
    const key = (e) => e.key === 'Escape' && onClose()
    document.addEventListener('mousedown', down)
    document.addEventListener('keydown', key)
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key) }
  }, [anchor, onClose])

  const floor = min || today()
  const maxOut = mode === 'out' && checkIn && cal ? cal.maxOut(checkIn) : null
  const minOut = mode === 'out' && checkIn && cal ? addDays(checkIn, cal.minStay(checkIn)) : null

  /** status satu tanggal: off (lewat/di luar batas), full (penuh), ok */
  const state = (d) => {
    if (d < floor) return 'off'
    if (mode === 'in') return cal && !cal.canIn(d) ? 'full' : 'ok'
    if (maxOut && d > maxOut) return cal.canIn(addDays(d, -1)) ? 'off' : 'full'
    if (minOut && d < minOut) return 'off'
    return 'ok'
  }
  const rangeEnd = mode === 'out' ? (hover && state(hover) === 'ok' ? hover : value) : null

  const months = small ? [0] : [0, 1]
  const shift = (k) => setView((v) => { const d = new Date(v.y, v.m + k, 1); return { y: d.getFullYear(), m: d.getMonth() } })
  const firstMonth = new Date(floor + 'T00:00:00')
  const canPrev = view.y > firstMonth.getFullYear() || (view.y === firstMonth.getFullYear() && view.m > firstMonth.getMonth())
  const weekdays = Array.from({ length: 7 }, (_, i) => new Date(2024, 0, i + 1).toLocaleDateString(lang === 'id' ? 'id-ID' : 'en-GB', { weekday: 'short' }).slice(0, 2))

  const body = (
    <div
      ref={pop}
      role="dialog"
      aria-label={label}
      style={small ? undefined : { top: pos?.top ?? -9999, left: pos?.left ?? -9999 }}
      className={small
        ? 'fixed inset-x-0 bottom-0 z-[80] max-h-[88vh] overflow-y-auto rounded-t-[28px] bg-white px-4 pb-6 pt-3 shadow-[0_-20px_60px_-20px_rgba(7,21,32,0.5)]'
        : 'fixed z-[80] w-max rounded-[24px] border border-night-900/10 bg-white p-5 shadow-[0_30px_70px_-25px_rgba(7,21,32,0.45)]'}
    >
      {small && <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-night-900/15" />}
      <div className="mb-3 flex items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">{label}</p>
          <p className="font-serif text-lg text-night-900">
            {mode === 'out' && checkIn ? <>{formatDate(checkIn, { day: 'numeric', month: 'short' })} → {rangeEnd ? formatDate(rangeEnd, { day: 'numeric', month: 'short' }) : '…'}</> : t('cal.pickIn')}
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <button type="button" onClick={() => shift(-1)} disabled={!canPrev} aria-label={t('cal.prev')} className="grid size-9 place-items-center rounded-full border border-night-900/10 text-night-900 transition hover:bg-sand-50 disabled:opacity-30"><ChevronLeft className="size-4" /></button>
          <button type="button" onClick={() => shift(1)} aria-label={t('cal.next')} className="grid size-9 place-items-center rounded-full border border-night-900/10 text-night-900 transition hover:bg-sand-50"><ChevronRight className="size-4" /></button>
          {small && <button type="button" onClick={onClose} aria-label={t('common.close')} className="ml-1 grid size-9 place-items-center rounded-full bg-sand-50 text-night-900"><X className="size-4" /></button>}
        </div>
      </div>

      <div className={`grid gap-6 ${small ? '' : 'grid-cols-2'}`}>
        {months.map((k) => {
          const d0 = new Date(view.y, view.m + k, 1)
          const y = d0.getFullYear(), m = d0.getMonth()
          const lead = (d0.getDay() + 6) % 7 // Senin di kolom pertama
          const days = new Date(y, m + 1, 0).getDate()
          return (
            <div key={k} className={small ? '' : 'w-[300px]'}>
              <p className="mb-2 text-center text-sm font-bold text-night-900">{d0.toLocaleDateString(lang === 'id' ? 'id-ID' : 'en-GB', { month: 'long', year: 'numeric' })}</p>
              <div className="grid grid-cols-7 text-center text-[11px] font-semibold uppercase text-muted">
                {[1, 2, 3, 4, 5, 6, 0].map((i) => <span key={i} className="py-1">{weekdays[i]}</span>)}
              </div>
              <div className="grid grid-cols-7 gap-y-1" onMouseLeave={() => setHover(null)}>
                {Array.from({ length: lead }, (_, i) => <span key={'e' + i} />)}
                {Array.from({ length: days }, (_, i) => {
                  const d = iso(y, m, i + 1)
                  const st = state(d)
                  const price = st === 'ok' && cal && mode === 'in' ? cal.price(d) : null
                  const isIn = mode === 'out' ? d === checkIn : d === value
                  const isOut = mode === 'out' && d === rangeEnd
                  const inRange = mode === 'out' && checkIn && rangeEnd && d > checkIn && d < rangeEnd
                  const isToday = d === today()
                  return (
                    <button
                      key={d}
                      type="button"
                      disabled={st !== 'ok'}
                      onMouseEnter={() => setHover(d)}
                      onClick={() => onPick(d)}
                      title={st === 'full' ? t('cal.full') : undefined}
                      className={[
                        'relative flex h-12 flex-col items-center justify-center text-sm transition',
                        inRange ? 'bg-gold-soft' : '',
                        isIn || isOut ? 'z-[1] rounded-full bg-night-900 font-bold text-white' : '',
                        !isIn && !isOut && st === 'ok' ? 'rounded-full font-semibold text-night-900 hover:bg-gold-soft hover:text-gold-700' : '',
                        st === 'full' ? 'cursor-not-allowed text-gold-700/55 line-through decoration-gold-600/60' : '',
                        st === 'off' ? 'cursor-not-allowed text-night-900/25' : '',
                      ].join(' ')}
                    >
                      <span className={isToday && !isIn && !isOut ? 'underline decoration-2 underline-offset-4' : ''}>{i + 1}</span>
                      {price ? <span className={`text-[9.5px] font-medium leading-none ${isIn ? 'text-white/75' : 'text-muted'}`}>{shortPrice(price, lang)}</span> : null}
                      {st === 'full' && <span className="text-[9px] font-medium leading-none no-underline">{t('cal.fullShort')}</span>}
                    </button>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-night-900/8 pt-3 text-xs text-muted">
        <span className="flex items-center gap-1.5"><span className="size-3 rounded-full border border-night-900/30 bg-white" /> {t('cal.legendOpen')}</span>
        <span className="flex items-center gap-1.5"><span className="text-gold-700/60 line-through">12</span> {t('cal.legendFull')}</span>
        <span className="flex items-center gap-1.5"><span className="size-3 rounded-full bg-night-900" /> {t('cal.legendPicked')}</span>
        <span className="w-full sm:ml-auto sm:w-auto">{cal ? (mode === 'in' ? t('cal.noteIn') : t('cal.noteOut')) : t('cal.noteNoData')}</span>
      </div>
    </div>
  )

  return createPortal(
    <>
      {small && <div className="fixed inset-0 z-[79] bg-night-950/40" onClick={onClose} />}
      {body}
    </>,
    document.body,
  )
}
