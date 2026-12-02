import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { CheckCircle2, Loader2, Search, Mail, MessageCircle, MapPin, XCircle, Clock } from 'lucide-react'
import { api } from '../lib/api'
import { rupiah, formatDate, waLink, CONTACT_EMAIL, WHATSAPP } from '../lib/format'
import { SectionHeading, ErrorState, EmptyState } from '../components/ui'
import AmenityIcon from '../components/AmenityIcon'
import { SITE, PHOTOS, AMENITIES, L } from '../content/site'
import { Location } from './Home'
import { useI18n } from '../i18n'

const STATUS_CLASS = {
  pending: 'bg-amber-50 text-amber-700',
  confirmed: 'bg-gold-soft text-night-800',
  paid: 'bg-gold-soft text-night-800',
  cancelled: 'bg-red-50 text-red-700',
}

function BookingSummary({ b }) {
  const { t } = useI18n()
  const cls = STATUS_CLASS[b.status] || 'bg-sand-100'
  return (
    <dl className="grid gap-3 text-sm sm:grid-cols-2">
      <div><dt className="text-xs text-muted">{t('bk.code')}</dt><dd className="text-lg font-extrabold tracking-wider text-night-900">{b.booking_code}</dd></div>
      <div><dt className="text-xs text-muted">{t('bk.status')}</dt><dd><span className={`inline-block rounded-full px-2.5 py-1 text-xs font-semibold ${cls}`}>{t(`bk.status.${b.status}`)}</span></dd></div>
      <div><dt className="text-xs text-muted">{t('bk.property')}</dt><dd className="font-semibold">{b.property}</dd></div>
      <div><dt className="text-xs text-muted">{t('bk.room')}</dt><dd className="font-semibold">{b.room}</dd></div>
      <div><dt className="text-xs text-muted">{t('bk.dates')}</dt><dd className="font-semibold">{formatDate(b.check_in)} – {formatDate(b.check_out)} ({t('common.nNights', { n: b.nights })})</dd></div>
      <div><dt className="text-xs text-muted">Total</dt><dd className="font-semibold">{rupiah(b.total)}{b.discount > 0 && <span className="ml-1 text-xs text-gold-700">({t('bk.saved', { price: rupiah(b.discount) })})</span>}</dd></div>
    </dl>
  )
}

export function BookingSuccess() {
  const { t } = useI18n()
  const { state } = useLocation()
  const b = state?.booking
  if (!b) return <div className="px-3 pt-32"><EmptyState title={t('success.none')}>{t('success.noneHint')} <Link className="underline" to="/check-booking">{t('success.checkPage')}</Link>.</EmptyState></div>
  return (
    <div className="px-3 pt-3"><div className="panel panel-in bg-cream pt-32"><div className="mx-auto max-w-3xl">
      <div className="rounded-3xl bg-white p-6 sm:p-8">
        <CheckCircle2 className="size-12 text-gold-700" />
        <h1 className="mt-4 font-serif text-[28px] font-medium leading-tight text-night-900 sm:text-[42px]">{t('success.title')}</h1>
        <p className="mt-2 text-muted">{t('success.text1')} <b>{state.email}</b>. {t('success.text2')}</p>
        {b.promo_message && <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">{b.promo_message}</p>}
        <div className="mt-6 rounded-2xl bg-sand-50 p-5"><BookingSummary b={b} /></div>
        <div className="mt-6 flex flex-wrap gap-3">
          <a className="btn-accent" target="_blank" rel="noreferrer" href={waLink(t('wa.booked', { code: b.booking_code }))}><MessageCircle className="size-4" /> {t('success.wa')}</a>
          <Link to="/" className="btn-ghost">{t('common.backHome')}</Link>
        </div>
      </div>
    </div></div></div>
  )
}

export function CheckBooking() {
  const { t } = useI18n()
  const [f, setF] = useState({ code: '', email: '' })
  const [state, setState] = useState({ loading: false, data: null, error: null })
  const submit = async (e) => {
    e.preventDefault()
    setState({ loading: true, data: null, error: null })
    try {
      const r = await api.booking(f.code.trim(), f.email.trim())
      setState({ loading: false, data: r.data, error: null })
    } catch (err) {
      setState({ loading: false, data: null, error: err })
    }
  }
  return (
    <div className="px-3 pt-3"><div className="panel panel-in bg-cream pt-32"><div className="mx-auto max-w-3xl">
      <h1 className="font-serif text-[30px] font-medium leading-[1.08] tracking-[-0.02em] text-night-900 sm:text-[52px]">{t('check.title')}</h1>
      <p className="mt-2 text-muted">{t('check.text')}</p>
      <form onSubmit={submit} className="card mt-6 grid gap-4 p-5 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <label><span className="label">{t('bk.code')}</span><input className="field uppercase" required placeholder="CL2611..." value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} /></label>
        <label><span className="label">Email</span><input type="email" className="field" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
        <button className="btn-primary h-[42px]" disabled={state.loading}>{state.loading ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />} {t('check.submit')}</button>
      </form>
      {state.error && <div className="mt-6"><ErrorState error={state.error} /></div>}
      {state.data && (
        <div className="card mt-6 p-6">
          <BookingSummary b={state.data} />
          <CancelRequest booking={state.data} email={f.email.trim()} onDone={(b) => setState((s) => ({ ...s, data: b }))} />
        </div>
      )}
    </div></div></div>
  )
}

/**
 * Pengajuan pembatalan oleh tamu. Website hanya mencatat & memberi tahu staf;
 * pembatalan dilakukan staf di Beds24, lalu status di halaman ini ikut berubah.
 */
function CancelRequest({ booking: b, email, onDone }) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [hp, setHp] = useState('')
  const [st, setSt] = useState({ loading: false, error: null })
  const policy = b.cancel_policy || {}

  if (b.status === 'cancelled') return null
  if (b.cancel_requested_at) {
    return (
      <p className="mt-6 flex items-start gap-2 rounded-xl bg-amber-50 p-4 text-sm text-amber-800">
        <Clock className="mt-0.5 size-4 shrink-0" />
        <span>{t('cancel.received', { date: formatDate(b.cancel_requested_at.slice(0, 10)) })}</span>
      </p>
    )
  }
  if (!b.can_request_cancel) return null

  const send = async (e) => {
    e.preventDefault()
    setSt({ loading: true, error: null })
    try {
      const r = await api.cancelRequest(b.booking_code, { email, reason, website: hp })
      setSt({ loading: false, error: null })
      onDone(r.data)
    } catch (err) {
      setSt({ loading: false, error: err.message })
    }
  }

  return (
    <div className="mt-6 border-t border-night-900/10 pt-5">
      {!open ? (
        <button type="button" className="btn-ghost text-red-700" onClick={() => setOpen(true)}>
          <XCircle className="size-4" /> {t('cancel.open')}
        </button>
      ) : (
        <form onSubmit={send} className="space-y-3">
          <h2 className="font-bold text-night-900">{t('cancel.open')}</h2>
          <div className="rounded-xl bg-sand-50 p-3 text-sm text-muted">
            {policy.free_until && (
              <p className={`mb-1 font-semibold ${policy.is_free_now ? 'text-gold-700' : 'text-red-700'}`}>
                {policy.is_free_now ? t('cancel.freeUntil', { date: formatDate(policy.free_until) }) : t('cancel.freePassed', { date: formatDate(policy.free_until) })}
              </p>
            )}
            <p>{policy.text}</p>
          </div>
          <label className="block">
            <span className="label">{t('cancel.reason')}</span>
            <textarea id="cancel-reason" rows={3} className="field" value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t('cancel.reasonPh')} />
          </label>
          <input type="text" tabIndex={-1} autoComplete="off" className="hidden" value={hp} onChange={(e) => setHp(e.target.value)} />
          {st.error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{st.error}</p>}
          <p className="text-xs text-muted">{t('cancel.note')}</p>
          <div className="flex flex-wrap gap-2">
            <button className="btn bg-red-700 text-white hover:bg-red-800" disabled={st.loading}>
              {st.loading && <Loader2 className="size-4 animate-spin" />} {t('cancel.submit')}
            </button>
            <button type="button" className="btn-ghost" onClick={() => setOpen(false)}>{t('common.cancel')}</button>
          </div>
        </form>
      )}
    </div>
  )
}

export function About() {
  const { t, lang } = useI18n()
  return (
    <div className="px-3 pt-3">
      <section className="panel grid items-center gap-10 bg-cream p-3 pt-28 sm:p-5 sm:pt-32 lg:grid-cols-2 lg:gap-16 lg:pr-16">
        <img src={PHOTOS.hero.src} alt="" className="h-[340px] w-full rounded-[22px] object-cover sm:h-[520px]" />
        <div className="px-3 pb-8 sm:px-6 lg:px-0 lg:pb-0">
          <SectionHeading as="h1" eyebrow={t('about.eyebrow')} title={t('about.title1')} highlight={t('about.title2')} />
          <div className="mt-5 space-y-4 text-[15.5px] leading-relaxed text-muted">
            <p>{t('about.p1')}</p>
            <p>{t('about.p2')}</p>
            <p>{t('about.p3')}</p>
          </div>
          <ul className="mt-7 grid grid-cols-2 gap-3 text-sm">
            {AMENITIES.slice(0, 6).map((a) => <li key={a.icon} className="flex items-center gap-2.5 text-night-900"><span className="grid size-8 place-items-center rounded-full bg-sky"><AmenityIcon name={a.icon} className="size-4" /></span>{L(a.t, lang)}</li>)}
          </ul>
          <Link to="/lofts" className="btn-accent mt-8 h-12 px-6">{t('hero.cta')}</Link>
        </div>
      </section>
    </div>
  )
}

export function Terms() {
  const { t } = useI18n()
  return (
    <div className="px-3 pt-3"><div className="panel panel-in bg-cream pt-32"><div className="mx-auto max-w-3xl">
      <h1 className="font-serif text-[30px] font-medium leading-[1.08] tracking-[-0.02em] text-night-900 sm:text-[52px]">{t('terms.title')}</h1>
      <ol className="mt-6 list-decimal space-y-3 pl-5 text-muted">
        <li>{t('terms.1')}</li>
        <li>{t('terms.2')}</li>
        <li>{t('terms.3')}</li>
        <li>{t('terms.4')}</li>
      </ol>
      <p className="mt-6 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">{t('terms.note')}</p>
    </div></div></div>
  )
}

export function Contact() {
  const { t } = useI18n()
  const [f, setF] = useState({ name: '', email: '', phone: '', message: '', website: '' })
  const [st, setSt] = useState({ loading: false, ok: null, error: null })
  const submit = async (e) => {
    e.preventDefault()
    setSt({ loading: true, ok: null, error: null })
    try {
      const r = await api.contact(f)
      setSt({ loading: false, ok: r.message, error: null })
      setF({ name: '', email: '', phone: '', message: '', website: '' })
    } catch (err) {
      setSt({ loading: false, ok: null, error: err.message })
    }
  }
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  return (
    <div className="space-y-3 px-3 pt-3">
    <section className="panel panel-in bg-cream pt-32 sm:pt-36">
      <div className="grid gap-10 lg:grid-cols-2">
        <div>
          <SectionHeading eyebrow={t('nav.contact')} title={t('contact.title')} highlight={t('contact.highlight')}>
            {t('contact.text')}
          </SectionHeading>
          <ul className="mt-8 space-y-4 text-sm">
            <li><a href={waLink(t('wa.general'))} target="_blank" rel="noreferrer" className="card flex items-center gap-3 p-4 hover:ring-1 hover:ring-gold-700/30"><MessageCircle className="size-5 text-gold-700" /> WhatsApp +{WHATSAPP}</a></li>
            <li><a href={`mailto:${CONTACT_EMAIL}`} className="card flex items-center gap-3 p-4 hover:ring-1 hover:ring-gold-700/30"><Mail className="size-5 text-gold-700" /> {CONTACT_EMAIL}</a></li>
            <li><a href={SITE.mapsUrl} target="_blank" rel="noreferrer" className="card flex items-center gap-3 p-4 hover:ring-1 hover:ring-gold-700/30"><MapPin className="size-5 shrink-0 text-gold-700" /> {SITE.address}</a></li>
          </ul>
        </div>
        <form onSubmit={submit} className="grid gap-4 rounded-3xl bg-white p-6 sm:p-8">
          <label><span className="label">{t('contact.name')} *</span><input className="field" required value={f.name} onChange={set('name')} /></label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label><span className="label">Email *</span><input type="email" className="field" required value={f.email} onChange={set('email')} /></label>
            <label><span className="label">{t('booking.phone')}</span><input className="field" value={f.phone} onChange={set('phone')} /></label>
          </div>
          <label><span className="label">{t('contact.message')} *</span><textarea rows={5} className="field" required value={f.message} onChange={set('message')} /></label>
          <input type="text" tabIndex={-1} autoComplete="off" className="hidden" value={f.website} onChange={set('website')} />
          {st.ok && <p className="rounded-xl bg-gold-soft p-3 text-sm text-night-800">{st.ok}</p>}
          {st.error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{st.error}</p>}
          <button className="btn-accent h-12" disabled={st.loading}>{st.loading && <Loader2 className="size-4 animate-spin" />} {t('contact.submit')}</button>
        </form>
      </div>
    </section>
    <Location />
    </div>
  )
}

export function NotFound() {
  const { t } = useI18n()
  return (
    <div className="grid min-h-[70vh] place-items-center px-4 pt-28 text-center">
      <div>
        <p className="font-serif text-8xl text-night-900">404</p>
        <p className="mt-2 text-muted">{t('notFound')}</p>
        <Link to="/" className="btn-primary mt-6">{t('common.backHome')}</Link>
      </div>
    </div>
  )
}
