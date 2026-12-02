import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Loader2, CalendarDays, Users, Tag, ShieldCheck, ArrowLeft } from 'lucide-react'
import { api } from '../lib/api'
import { useFetch } from '../hooks/useFetch'
import { rupiah, formatDate, approx } from '../lib/format'
import { useI18n } from '../i18n'
import PropertyImage from '../components/PropertyImage'
import { roomPhotos, PhotoSlot } from '../components/RoomPhotos'
import AmenityIcon from '../components/AmenityIcon'
import { ErrorState } from '../components/ui'
import { SITE } from '../content/site'

export default function Booking() {
  const { t, lang } = useI18n()
  const [sp] = useSearchParams()
  const navigate = useNavigate()
  const slug = sp.get('property') || SITE.propertySlug
  const roomId = Number(sp.get('room'))
  const stay = { check_in: sp.get('check_in'), check_out: sp.get('check_out'), adults: sp.get('adults') || '2', children: sp.get('children') || '0' }

  const prop = useFetch((o) => api.property(slug, o), [slug])
  const p = prop.data?.data
  const room = p?.rooms.find((r) => r.id === roomId)

  const [quote, setQuote] = useState(null)
  const [quoteErr, setQuoteErr] = useState(null)
  const [form, setForm] = useState({ first_name: '', last_name: '', email: '', phone: '', country: 'Indonesia', special_request: '', promo_code: (sp.get('promo') || '').toUpperCase(), website: '' })
  const [promo, setPromo] = useState(null) // hasil validasi
  const [promoMsg, setPromoMsg] = useState(null)
  const [agree, setAgree] = useState(false)
  const [errors, setErrors] = useState({})
  const [submitting, setSubmitting] = useState(false)
  const [submitErr, setSubmitErr] = useState(null)

  useEffect(() => {
    if (!p || !room) return
    api.availability({ property_id: p.id, ...stay })
      .then((res) => {
        const q = res.data.find((x) => x.room_id === room.id)
        setQuoteErr(q?.available ? null : t('booking.unavailable'))
        setQuote(q)
      })
      .catch((e) => setQuoteErr(e.message))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p?.id, room?.id, lang])

  // kode promo dari halaman sebelumnya: langsung dicek setelah harga keluar
  const [autoPromo, setAutoPromo] = useState(Boolean(sp.get('promo')))
  useEffect(() => {
    if (autoPromo && quote?.available) { setAutoPromo(false); applyPromo() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quote, autoPromo])

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const applyPromo = async () => {
    if (!form.promo_code.trim()) return
    setPromoMsg(null)
    try {
      const r = await api.validatePromo({ code: form.promo_code, property_id: p.id, room_id: room.id, ...stay })
      setPromo(r.valid ? r : null)
      setPromoMsg({ ok: r.valid, text: r.valid ? t('booking.promoApplied', { title: r.promo.title }) : r.message })
    } catch (e) {
      setPromoMsg({ ok: false, text: e.message })
    }
  }

  const submit = async (e) => {
    e.preventDefault()
    if (!agree) return setSubmitErr(t('booking.agreeFirst'))
    setSubmitting(true)
    setSubmitErr(null)
    setErrors({})
    try {
      const res = await api.createBooking({ ...form, property_id: p.id, room_id: room.id, ...stay })
      navigate('/booking/success', { state: { booking: res.data, email: form.email }, replace: true })
    } catch (err) {
      setSubmitErr(err.message)
      if (err.details) setErrors(err.details)
    } finally {
      setSubmitting(false)
    }
  }

  if (!slug || !roomId || !stay.check_in) {
    return <div className="container-x pt-32"><ErrorState error={{ message: t('booking.incomplete') }} /><Link to="/lofts" className="btn-primary mt-4">{t('booking.seeProperties')}</Link></div>
  }
  if (prop.loading) return <div className="grid min-h-[60vh] place-items-center pt-24"><Loader2 className="size-8 animate-spin text-gold-700" /></div>
  if (prop.error || !room) return <div className="container-x pt-28"><ErrorState error={prop.error || { message: t('booking.roomNotFound') }} /></div>

  // diskon: kode promo yang valid, atau promo otomatis dari availability
  const subtotal = quote?.total ?? 0
  const discount = promo ? promo.discount : quote?.discount ?? 0
  const promoTitle = promo ? promo.promo.title : quote?.promo?.title
  const total = subtotal - discount

  return (
    <div className="px-3 pt-3">
    <section className="panel panel-in bg-cream pt-32 sm:pt-36">
      <Link to={`/lofts?check_in=${stay.check_in}&check_out=${stay.check_out}&guests=${stay.adults}&room=${room.id}`} className="inline-flex items-center gap-1 text-sm text-muted hover:text-night-900">
        <ArrowLeft className="size-4" /> {t('booking.back', { name: p.name })}
      </Link>
      <h1 className="mt-3 font-serif text-[30px] font-medium leading-[1.08] tracking-[-0.02em] text-night-900 sm:text-[52px]">{t('booking.title')}</h1>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_400px]">
        <form onSubmit={submit} className="card space-y-6 p-5 sm:p-7" noValidate>
          <fieldset>
            <legend className="text-lg font-bold text-night-900">{t('booking.guest')}</legend>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field label={`${t('booking.firstName')} *`} error={errors.first_name}><input className="field" required value={form.first_name} onChange={set('first_name')} autoComplete="given-name" /></Field>
              <Field label={t('booking.lastName')}><input className="field" value={form.last_name} onChange={set('last_name')} autoComplete="family-name" /></Field>
              <Field label="Email *" error={errors.email}><input type="email" className="field" required value={form.email} onChange={set('email')} autoComplete="email" /></Field>
              <Field label={`${t('booking.phone')} *`} error={errors.phone}><input type="tel" className="field" required placeholder="+62 812..." value={form.phone} onChange={set('phone')} autoComplete="tel" /></Field>
              <Field label={t('booking.country')}><input className="field" value={form.country} onChange={set('country')} autoComplete="country-name" /></Field>
            </div>
          </fieldset>
          <Field label={t('booking.request')}>
            <textarea rows={3} className="field" placeholder={t('booking.requestPh')} value={form.special_request} onChange={set('special_request')} />
          </Field>
          {/* honeypot anti-bot: disembunyikan dari manusia */}
          <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" value={form.website} onChange={set('website')} />

          <div>
            <p className="label">{t('booking.promo')}</p>
            <div className="flex gap-2">
              <input className="field uppercase" placeholder={t('booking.promoPh')} value={form.promo_code} onChange={(e) => { set('promo_code')(e); setPromo(null); setPromoMsg(null) }} />
              <button type="button" className="btn-ghost shrink-0" onClick={applyPromo}>{t('booking.apply')}</button>
            </div>
            {promoMsg && <p className={`mt-1.5 text-xs ${promoMsg.ok ? 'text-gold-700' : 'text-red-600'}`}>{promoMsg.text}</p>}
          </div>

          <label className="flex items-start gap-2.5 text-sm text-muted">
            <input type="checkbox" className="mt-0.5 size-4 accent-night-900" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
            <span>{t('booking.agree1')} <Link to="/terms" className="font-medium text-night-800 underline" target="_blank">{t('booking.terms')}</Link> {t('booking.agree2')}</span>
          </label>

          {submitErr && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{submitErr}</p>}
          <button className="btn-primary w-full py-3.5 text-base" disabled={submitting || !quote?.available}>
            {submitting && <Loader2 className="size-4 animate-spin" />} {t('booking.submit')}
          </button>
          <p className="flex items-center gap-2 text-xs text-muted"><ShieldCheck className="size-4 text-gold-700" /> {t('booking.noPayment')}</p>
        </form>

        {/* Ringkasan */}
        <aside className="lg:sticky lg:top-20 lg:self-start">
          <div className="card overflow-hidden">
            <div className="aspect-[16/9]">{roomPhotos(room)[0] ? <PropertyImage src={roomPhotos(room)[0].src} alt={room.name} seed={p.id} /> : <PhotoSlot />}</div>
            <div className="p-5">
                            <h2 className="font-serif text-2xl font-medium text-night-900">{p.name}</h2>
              <p className="text-sm text-muted">{room.name}</p>
              <ul className="mt-3 flex flex-wrap gap-1.5">
                {room.amenities.map((a) => <li key={a.id} className="flex items-center gap-1 rounded-full bg-sand-100 px-2 py-0.5 text-[11px] text-night-900"><AmenityIcon name={a.icon} className="size-3" />{a.name}</li>)}
              </ul>
              <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-sand-50 p-3 text-sm">
                <div><p className="flex items-center gap-1 text-[11px] text-muted"><CalendarDays className="size-3" /> Check-in</p><p className="font-semibold">{formatDate(stay.check_in)}</p></div>
                <div><p className="flex items-center gap-1 text-[11px] text-muted"><CalendarDays className="size-3" /> Check-out</p><p className="font-semibold">{formatDate(stay.check_out)}</p></div>
                <div className="col-span-2"><p className="flex items-center gap-1 text-[11px] text-muted"><Users className="size-3" /> {t('search.guests')}</p><p className="font-semibold">{t('booking.adultsN', { n: stay.adults })}{stay.children !== '0' ? `, ${t('booking.childrenN', { n: stay.children })}` : ''}</p></div>
              </div>
              {quoteErr && <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{quoteErr}</p>}
              {!quote && !quoteErr && <p className="mt-4 flex items-center gap-2 text-sm text-muted"><Loader2 className="size-4 animate-spin" /> {t('booking.calculating')}</p>}
              {quote?.available && (
                <div className="mt-4 space-y-2 text-sm">
                  <div className="flex justify-between"><span className="text-muted">{rupiah(quote.price_per_night)} × {t('common.nNights', { n: quote.nights })}</span><span>{rupiah(subtotal)}</span></div>
                  {discount > 0 && <div className="flex justify-between text-gold-700"><span className="flex items-center gap-1"><Tag className="size-3.5" />{promoTitle}</span><span>-{rupiah(discount)}</span></div>}
                  <div className="flex justify-between border-t border-night-900/10 pt-2 text-base font-extrabold text-night-900"><span>Total</span><span>{rupiah(total)}</span></div>
                  {approx(total) && <p className="text-right text-xs text-muted">{t('currency.approxPay', { approx: approx(total) })}</p>}
                </div>
              )}
            </div>
          </div>
        </aside>
      </div>
    </section>
    </div>
  )
}

function Field({ label, error, children }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
      {error && <span className="mt-1 block text-xs text-red-600">{error}</span>}
    </label>
  )
}
