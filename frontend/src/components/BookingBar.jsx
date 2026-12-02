import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Users, BedDouble, Search } from 'lucide-react'
import SelectField from './SelectField'
import { DateField, useStayCalendar, fitCheckOut } from './DatePicker'
import { addDays, today } from '../lib/format'
import { useI18n } from '../i18n'
import { track } from '../lib/analytics'

export { DateField } from './DatePicker'

/**
 * Bar cek ketersediaan (hero beranda & bagian "Plan your stay").
 * Hasil: /lofts?check_in=&check_out=&guests=&room=
 */
export default function BookingBar({ rooms = [], propertyId = null, className = '' }) {
  const navigate = useNavigate()
  const { t } = useI18n()
  const [f, setF] = useState({ check_in: '', check_out: '', guests: '2', room: '' })
  const cal = useStayCalendar(propertyId, f.room)
  const setIn = (v) => setF((s) => {
    const max = cal?.maxOut(v)
    const keep = s.check_out && s.check_out > v && (!max || s.check_out <= max)
    return { ...s, check_in: v, check_out: keep ? s.check_out : fitCheckOut(cal, v) }
  })
  const submit = (e) => {
    e.preventDefault()
    const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v))
    track('search', { search_term: 'lofts', guests: Number(f.guests) || 0, check_in: f.check_in || '' })
    navigate(`/lofts?${qs}`)
  }
  const cell = 'group relative min-w-0 cursor-pointer px-5 py-3 transition hover:bg-gold-soft/60 lg:flex-1 lg:self-stretch lg:flex lg:flex-col lg:justify-center lg:rounded-2xl lg:px-6 lg:py-0'
  return (
    <form onSubmit={submit} className={`grid grid-cols-2 rounded-[24px] bg-cream/95 shadow-[0_30px_60px_-30px_rgba(0,0,0,0.55)] backdrop-blur-md lg:flex lg:h-24 lg:items-center lg:pl-2 lg:pr-3.5 ${className}`}>
      <DateField cal={cal} className={`${cell} border-b border-r border-night-900/10 lg:border-b-0`} label="Check-in" value={f.check_in} min={today()} onChange={setIn} />
      <DateField cal={cal} mode="out" checkIn={f.check_in} className={`${cell} border-b border-night-900/10 lg:border-b-0 lg:border-r`} label="Check-out" value={f.check_out} min={f.check_in ? addDays(f.check_in, 1) : addDays(today(), 1)} onChange={(v) => setF((s) => ({ ...s, check_out: v }))} />
      <SelectField className={`${cell} border-r border-night-900/10`} label={t('search.guests')} icon={Users} value={f.guests}
        options={[1, 2, 3, 4].map((n) => ({ value: String(n), label: t('common.nGuests', { n }) }))}
        onChange={(v) => setF((s) => ({ ...s, guests: v }))} />
      <SelectField className={cell} label="Loft" icon={BedDouble} value={f.room}
        options={[{ value: '', label: t('search.anyLoft') }, ...rooms.map((r) => ({ value: String(r.id), label: r.name, hint: `${r.size_sqm} m² · ${t('common.nGuests', { n: r.max_guests })}` }))]}
        onChange={(v) => setF((s) => ({ ...s, room: v }))} />
      <div className="col-span-2 p-3 lg:p-0">
        <button type="submit" className="btn-accent h-14 w-full px-7 text-[15px] lg:h-[60px] lg:w-auto">
          <Search className="size-[18px]" /> {t('search.submit')}
        </button>
      </div>
    </form>
  )
}
