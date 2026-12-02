import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowRight, MapPin, Maximize, Users, BedDouble, ShowerHead, Check, CircleCheck, Navigation,
  BadgePercent, CalendarCheck, MessageCircle, ShieldCheck, TicketPercent, Moon, CalendarDays, Lock, Loader2, Images, Map as MapIcon,
} from 'lucide-react'
import { api } from '../lib/api'
import { useFetch } from '../hooks/useFetch'
import { useProperty } from '../hooks/useProperty'
import { money, rupiah, formatDate, addDays, today, nightsBetween, waLink } from '../lib/format'
import { useI18n } from '../i18n'
import { SITE, L, PHOTOS, MAP_IMAGE, STATS, NEARBY, STAY_PLANS, AMENITIES } from '../content/site'
import AmenityIcon from '../components/AmenityIcon'
import BookingBar from '../components/BookingBar'
import { DateField, useStayCalendar, fitCheckOut } from '../components/DatePicker'
import SelectField from '../components/SelectField'
import Reveal from '../components/Reveal'
import { roomPhotos, RoomPhotoGrid, RoomThumb } from '../components/RoomPhotos'
import { Lightbox } from '../components/Gallery'
import { useMobile } from '../lib/useMedia'

export { roomPhotos } from '../components/RoomPhotos'

export default function Home() {
  const { p } = useProperty()
  const rooms = p?.rooms || []
  return (
    <div className="space-y-3 px-3 pt-3">
      <Hero rooms={rooms} propertyId={p?.id} />
      <About />
      <Lofts rooms={rooms} />
      <StayPlans fromPrice={rooms.length ? Math.min(...rooms.map((r) => r.base_price)) : null} />
      <Amenities />
      <GalleryPanel />
      <Location />
      <PlanYourStay p={p} />
    </div>
  )
}

/* ------------------------------------------------------------------ HERO */
function Hero({ rooms, propertyId }) {
  const { t } = useI18n()
  const first = rooms[0]
  return (
    <header className="panel relative flex min-h-[720px] flex-col bg-night-950 text-white lg:h-[min(100svh-24px,900px)] lg:min-h-[760px]">
      <img src={PHOTOS.hero.src} alt="" fetchPriority="high" className="hero-zoom absolute inset-0 h-full w-full object-cover object-[center_30%]" />
      <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(7,22,32,.82)_0%,rgba(7,22,32,.45)_45%,rgba(7,22,32,.05)_75%),linear-gradient(0deg,rgba(7,22,32,.88)_0%,rgba(7,22,32,0)_50%)] max-lg:bg-[linear-gradient(0deg,rgba(7,22,32,.92)_0%,rgba(7,22,32,.55)_55%,rgba(7,22,32,.25)_100%)]" />

      <div className="relative z-10 mt-auto flex flex-col gap-8 px-5 pb-5 pt-36 sm:px-10 lg:px-16 lg:pb-[200px]">
        <div className="max-w-[660px]">
          <p className="hero-in flex items-center gap-2.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-white/85 sm:text-xs">
            <span className="h-px w-7 bg-gold-500" /> {t('hero.tag')}
          </p>
          <h1 className="hero-in mt-4 font-serif text-[44px] font-normal leading-[0.98] tracking-[-0.025em] [animation-delay:100ms] sm:text-[76px] lg:text-[92px]">
            {t('hero.title1')}<br /><em className="text-gold-300">{t('hero.title2')}</em>
          </h1>
          <p className="hero-in mt-5 max-w-[520px] text-[15px] leading-relaxed text-white/80 [animation-delay:200ms] sm:text-base">{t('hero.text')}</p>
          <div className="hero-in mt-7 flex flex-wrap gap-3 [animation-delay:300ms]">
            <Link to="/lofts" className="btn-accent h-12 px-6">{t('hero.cta')} <ArrowRight className="size-4" /></Link>
            <Link to="/gallery" className="btn h-12 border border-white/40 px-6 text-white hover:bg-white/10"><Images className="size-4" /> {t('hero.cta2')}</Link>
          </div>
        </div>
        <div className="lg:hidden"><BookingBar rooms={rooms} propertyId={propertyId} /></div>
      </div>

      {first && (
        <Link to={`/lofts?room=${first.id}`} className="hero-in absolute bottom-[200px] right-14 z-10 hidden w-[250px] rounded-[22px] border border-white/20 bg-white/10 p-2.5 backdrop-blur-md transition [animation-delay:450ms] hover:bg-white/15 xl:block">
          <RoomThumb room={first} className="h-[150px] w-full rounded-[15px]" />
          <span className="block px-1.5 pb-1 pt-3">
            <span className="block font-serif text-xl">{first.name}</span>
            <span className="text-[13px] text-white/80">{first.size_sqm} m² · {t('common.nGuests', { n: first.max_guests })} · {t('common.from').toLowerCase()} {money(first.base_price)}</span>
          </span>
        </Link>
      )}
      <div className="absolute inset-x-10 bottom-10 z-10 hidden lg:block"><BookingBar rooms={rooms} propertyId={propertyId} /></div>
    </header>
  )
}

/* ------------------------------------------------------------------ ABOUT */
function About() {
  const { t, lang } = useI18n()
  return (
    <section id="about" className="panel grid items-center gap-10 bg-cream p-3 sm:p-5 lg:grid-cols-2 lg:gap-16 lg:pr-16">
      <Reveal className="relative h-[340px] sm:h-[460px] lg:h-[600px]">
        <img src={PHOTOS.about.src} alt="" loading="lazy" className="h-full w-full rounded-[18px] object-cover sm:rounded-[22px]" />
        <img src={PHOTOS.aboutMini.thumb} alt="" loading="lazy" className="absolute -right-2 top-10 hidden h-[230px] w-[190px] rounded-[18px] border-[6px] border-cream object-cover sm:block lg:-right-9" />
        <span className="absolute bottom-4 left-4 flex items-center gap-1.5 rounded-full bg-cream/90 px-3 py-1.5 text-xs font-semibold text-night-900"><MapPin className="size-3.5 text-gold-700" /> Babakan, Canggu</span>
      </Reveal>
      <Reveal className="px-3 pb-8 sm:px-6 lg:px-0 lg:pb-0">
        <p className="script">{t('about.eyebrow')}</p>
        <h2 className="mt-2 font-serif text-[32px] font-medium leading-[1.05] tracking-[-0.02em] text-night-900 sm:text-[44px] lg:text-[52px]">
          {t('about.title1')}<br /><em className="text-night-700">{t('about.title2')}</em>
        </h2>
        <p className="mt-5 text-[15.5px] leading-relaxed text-muted">{t('about.p1')}</p>
        <p className="mt-4 text-[15.5px] leading-relaxed text-muted">{t('about.p2')}</p>
        <div className="mt-9 grid grid-cols-3 border-t border-night-900/10 pt-7">
          {STATS.map((s, i) => (
            <div key={i} className={`text-center ${i < STATS.length - 1 ? 'border-r border-night-900/10' : ''}`}>
              <AmenityIcon name={s.icon} className="mx-auto size-[22px] text-gold-700" />
              <b className="mt-1.5 block whitespace-nowrap font-serif text-[26px] font-medium leading-none text-night-900 sm:text-[42px]">{s.value}</b>
              <span className="text-xs text-muted sm:text-[13px]">{L(s.label, lang)}</span>
            </div>
          ))}
        </div>
      </Reveal>
    </section>
  )
}

/* ------------------------------------------------------------------ LOFTS */
function Lofts({ rooms }) {
  const { t } = useI18n()
  const [sel, setSel] = useState(0)
  const room = rooms[sel]
  const others = rooms.filter((_, i) => i !== sel)
  const photos = room ? roomPhotos(room) : []
  return (
    <section id="lofts" className="panel panel-in bg-cream">
      <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="script">{t('lofts.eyebrow')}</p>
          <h2 className="mt-2 font-serif text-[32px] font-medium leading-[1.05] tracking-[-0.02em] text-night-900 sm:text-[44px] lg:text-[52px]">{t('lofts.title1')} <em className="text-night-700">{t('lofts.title2')}</em></h2>
        </div>
        {rooms.length > 1 && (
          <div role="tablist" className="grid w-full grid-cols-2 gap-1 rounded-2xl bg-sand-100 p-1.5 sm:flex sm:w-auto sm:self-start sm:rounded-full lg:self-auto">
            {rooms.map((r, i) => (
              <button key={r.id} role="tab" aria-selected={sel === i} onClick={() => setSel(i)}
                className={`rounded-xl px-3 py-2.5 text-[13px] font-semibold leading-tight transition sm:whitespace-nowrap sm:rounded-full sm:px-5 sm:text-sm ${sel === i ? 'bg-night-900 text-white' : 'text-night-900 hover:bg-white/60'}`}>
                {r.name}
              </button>
            ))}
          </div>
        )}
      </div>

      {!room ? (
        <div className="mt-10 grid gap-10 lg:grid-cols-2"><div className="h-[420px] animate-pulse rounded-3xl bg-sand-100" /><div className="h-[420px] animate-pulse rounded-3xl bg-sand-100" /></div>
      ) : (
        <div key={room.id} className="hero-in mt-8 grid gap-8 sm:mt-10 lg:grid-cols-[0.95fr_1.05fr] lg:gap-10">
          <div className="min-w-0">
            <h3 className="flex flex-wrap items-center gap-x-3 gap-y-2 font-serif text-[27px] font-medium leading-[1.1] text-night-900 sm:text-[38px]">
              {room.name}
              <span className="rounded-full bg-sky px-3 py-1 font-sans text-xs font-semibold text-night-800">{room.max_guests > 2 ? t('lofts.forFamilies') : t('lofts.forCouples')}</span>
            </h3>
            <p className="mt-3 text-[15.5px] leading-relaxed text-muted">{room.description}</p>
            <div className="mt-6 grid grid-cols-2 gap-3">
              {[
                { icon: Maximize, k: t('lofts.size'), v: room.size_sqm ? `${room.size_sqm} m²` : '-' },
                { icon: Users, k: t('lofts.guests'), v: t('lofts.perLoft', { n: room.max_guests }) },
                { icon: BedDouble, k: t('lofts.bed'), v: room.bed_type || '-' },
                { icon: ShowerHead, k: t('lofts.bath'), v: t('lofts.bathValue') },
              ].map(({ icon: Icon, k, v }) => (
                <div key={k} className="flex items-center gap-3.5 rounded-2xl bg-sand-50 px-4 py-4 sm:px-5">
                  <Icon className="size-[22px] shrink-0 text-gold-700" />
                  <p className="min-w-0"><span className="block text-xs text-muted">{k}</span><b className="block text-[15px] leading-tight text-night-900">{v}</b></p>
                </div>
              ))}
            </div>
            {room.amenities?.length > 0 && (
              <div className="mt-7">
                <p className="flex items-center gap-3.5 text-[11px] font-semibold uppercase tracking-[0.24em] text-muted before:h-px before:flex-1 before:bg-night-900/10 after:h-px after:flex-1 after:bg-night-900/10">{t('lofts.comforts')}</p>
                <ul className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2.5 text-sm text-ink">
                  {room.amenities.slice(0, 8).map((a) => <li key={a.id} className="flex items-center gap-2.5"><AmenityIcon name={a.icon} className="size-4 shrink-0 text-night-700" /> {a.name}</li>)}
                </ul>
              </div>
            )}
            <div className="mt-7 flex flex-wrap items-center justify-between gap-4 rounded-[20px] bg-night-900 py-4 pl-6 pr-4 text-white">
              <p><span className="block text-xs text-white/65">{t('common.from')}</span><b className="font-serif text-[26px] font-medium sm:text-[30px]">{money(room.base_price)}</b> <span className="text-[13px] text-white/65">{t('common.perNight')}</span></p>
              <Link to={`/lofts?room=${room.id}`} className="btn-accent h-12 px-6">{t('lofts.check')} <ArrowRight className="size-4" /></Link>
            </div>
          </div>
          <div className="min-w-0">
            <RoomPhotoGrid photos={photos} />
            {others.map((o) => {
              const idx = rooms.indexOf(o)
              return (
                <button key={o.id} type="button" onClick={() => setSel(idx)} className="mt-4 flex w-full items-center gap-4 rounded-[20px] bg-sand-50 p-3 pr-4 text-left transition hover:bg-sand-100">
                  <RoomThumb room={o} className="h-20 w-28 shrink-0 rounded-[14px]" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs text-muted">{o.max_guests > 2 ? t('lofts.alsoFamily') : t('lofts.alsoCouple')}</span>
                    <span className="block font-serif text-[20px] font-medium leading-tight text-night-900 sm:text-[22px]">{o.name}</span>
                    <span className="text-xs text-muted">{o.size_sqm} m² · {t('common.nGuests', { n: o.max_guests })} · {o.bed_type}</span>
                  </span>
                  <span className="btn-primary hidden sm:inline-flex">{t('lofts.view')} <ArrowRight className="size-4" /></span>
                </button>
              )
            })}
          </div>
        </div>
      )}
    </section>
  )
}

/* ------------------------------------------------------------------ STAY PLANS */
function StayPlans({ fromPrice }) {
  const { t, lang } = useI18n()
  return (
    <section id="stay-plans" className="panel panel-in bg-night-900 text-white">
      <div aria-hidden="true" className="absolute -right-36 -top-40 size-[520px] rounded-full border border-white/[0.07] shadow-[0_0_0_70px_rgba(255,255,255,.025),0_0_0_140px_rgba(255,255,255,.02)]" />
      <div className="relative flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="script !text-gold-400">{t('plans.eyebrow')}</p>
          <h2 className="mt-2 font-serif text-[32px] font-medium leading-[1.05] tracking-[-0.02em] sm:text-[44px] lg:text-[52px]">{t('plans.title1')}<br /><em className="text-gold-300">{t('plans.title2')}</em></h2>
        </div>
        <p className="max-w-[380px] text-[15px] leading-relaxed text-white/70 lg:text-right">{t('plans.text')}</p>
      </div>
      <div className="relative mt-11 grid gap-4 lg:grid-cols-3 lg:gap-[18px]">
        {STAY_PLANS.map((pl, i) => (
          <Reveal key={pl.key} delay={i * 90} className={`relative flex flex-col rounded-3xl p-7 ${pl.best ? 'bg-cream text-ink' : 'border border-white/[0.08] bg-night-800'}`}>
            {pl.best && <span className="absolute right-6 top-6 rounded-full bg-gold-500 px-3 py-1 text-xs font-semibold text-white">{t('plans.best')}</span>}
            <span className={`grid size-[46px] place-items-center rounded-[14px] ${pl.best ? 'bg-sky text-night-900' : 'bg-white/[0.08] text-gold-400'}`}><AmenityIcon name={pl.icon} className="size-5" /></span>
            <h3 className="mt-5 font-serif text-[28px] font-medium sm:text-[34px]">{L(pl.title, lang)}</h3>
            <p className="mt-1 text-[13px] opacity-65">{L(pl.nights, lang)}</p>
            <p className="mt-4 text-[15px] leading-relaxed opacity-90">{L(pl.text, lang)}</p>
            <hr className={`my-5 border-dashed ${pl.best ? 'border-night-900/20' : 'border-white/20'}`} />
            <p className={`flex items-center gap-2 text-xs font-bold tracking-wider ${pl.best ? 'text-gold-700' : 'text-gold-400'}`}><Check className="size-4" /> {L(pl.incl, lang)}</p>
            <ul className="mt-3.5 grid gap-3 text-sm">
              {L(pl.items, lang).map((it) => <li key={it} className="flex items-start gap-2.5 opacity-90"><CircleCheck className={`mt-px size-[17px] shrink-0 ${pl.best ? 'text-gold-700' : 'text-sky-deep'}`} /> {it}</li>)}
            </ul>
            <div className="mt-auto flex items-end justify-between gap-3 pt-6">
              <p className="text-xs opacity-60">{L(pl.note, lang)}{fromPrice && pl.discount ? <><br />{t('plans.fromNight', { price: money(Math.round(fromPrice * (1 - pl.discount / 100))) })}</> : null}</p>
              <b className="font-serif text-[26px] font-medium">{L(pl.badge, lang)}</b>
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ AMENITIES */
function Amenities() {
  const { t, lang } = useI18n()
  return (
    <section id="amenities" className="panel panel-in bg-cream">
      <p className="script">{t('amen.eyebrow')}</p>
      <h2 className="mt-2 font-serif text-[32px] font-medium leading-[1.05] tracking-[-0.02em] text-night-900 sm:text-[44px] lg:text-[52px]">{t('amen.title1')} <em className="text-night-700">{t('amen.title2')}</em></h2>
      <p className="mt-4 max-w-xl text-[15.5px] leading-relaxed text-muted">{t('amen.text')}</p>
      <div className="mt-8 grid sm:grid-cols-2 sm:gap-x-10 lg:grid-cols-3">
        {AMENITIES.map((a) => (
          <div key={a.icon} className="flex items-center gap-4 border-b border-night-900/10 py-[18px]">
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-sky text-night-900"><AmenityIcon name={a.icon} className="size-[19px]" /></span>
            <p><b className="block text-[15px] font-semibold text-night-900">{L(a.t, lang)}</b><span className="text-[13px] text-muted">{L(a.d, lang)}</span></p>
          </div>
        ))}
      </div>
      <div className="mt-8 grid h-[170px] grid-cols-[1.3fr_1fr] gap-2.5 sm:mt-10 sm:h-[340px] sm:gap-3 sm:grid-cols-[1.3fr_1fr_1fr]">
        {PHOTOS.amenities.map((ph, i) => <img key={ph.src} src={ph.src} alt="" loading="lazy" className={`h-full w-full rounded-[20px] object-cover ${i === 2 ? 'hidden sm:block' : ''}`} />)}
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ GALLERY */
/** Foto galeri hanya dari admin (Admin → Galeri / foto yang diupload di admin) */
export function useGalleryItems(place = 'page') {
  const res = useFetch((o) => api.gallery({ place, limit: 200 }, o), [])
  const items = useMemo(() => (res.data?.data || []).map((r) => ({ src: r.url, thumb: r.thumb_url || r.url, alt: r.caption || '' })), [res.data])
  return { items, loading: res.loading }
}

function GalleryPanel() {
  const { t } = useI18n()
  const { items: all, loading } = useGalleryItems('home')
  const [open, setOpen] = useState(null)
  const mobile = useMobile()
  if (!loading && !all.length) return null // belum ada foto di admin: bagian galeri disembunyikan
  const shown = all.slice(0, mobile ? 5 : 8)
  const more = all.length - shown.length
  return (
    <section id="gallery" className="panel panel-in bg-cream text-center">
      <h2 className="font-sans text-[28px] font-semibold tracking-[0.06em] text-night-900 sm:text-[46px]">{t('gallery.title')}</h2>
      <p className="mx-auto mt-2.5 max-w-xl text-[15px] text-muted sm:text-[15.5px]">{t('gallery.text')}</p>
      <div className="mt-7 grid auto-rows-[130px] grid-cols-2 gap-2.5 sm:mt-8 sm:auto-rows-[220px] sm:gap-3 lg:grid-cols-[1.6fr_1fr_1fr] lg:auto-rows-[250px]">
        {loading && !all.length && Array.from({ length: mobile ? 5 : 8 }, (_, i) => i).map((i) => <div key={i} className={`animate-pulse rounded-[18px] bg-sand-100 ${i === 0 ? 'col-span-2 row-span-2 lg:col-span-1' : ''}`} />)}
        {shown.map((g, i) => (
          <button key={g.src} type="button" onClick={() => setOpen(i)} className={`group relative overflow-hidden rounded-[16px] sm:rounded-[18px] ${i === 0 ? 'col-span-2 row-span-2 lg:col-span-1' : ''}`}>
            <img src={i === 0 ? g.src : g.thumb} alt={g.alt} loading="lazy" className="h-full w-full object-cover transition duration-700 group-hover:scale-105" />
            {i === shown.length - 1 && more > 0 && (
              <Link to="/gallery" onClick={(e) => e.stopPropagation()} className="absolute inset-0 grid place-items-center bg-night-900/55 text-[15px] font-bold text-white">{t('gallery.more', { n: more })}</Link>
            )}
          </button>
        ))}
      </div>
      <Link to="/gallery" className="btn-primary mt-8 h-12 px-6">{t('gallery.all')} <ArrowRight className="size-4" /></Link>
      {open !== null && <Lightbox items={shown} index={open} onClose={() => setOpen(null)} onIndex={setOpen} />}
    </section>
  )
}

/* ------------------------------------------------------------------ LOCATION */
export function Location() {
  const { t, lang } = useI18n()
  const [live, setLive] = useState(false)
  const embed = `https://maps.google.com/maps?q=${SITE.lat},${SITE.lng}&z=15&hl=${lang}&output=embed`
  return (
    <section id="location" className="panel bg-sky lg:h-[660px]">
      <div className="relative h-[380px] lg:absolute lg:inset-y-0 lg:right-0 lg:h-auto lg:w-[62%]">
        {live ? (
          <iframe title="Google Maps" src={embed} className="h-full w-full border-0" loading="lazy" referrerPolicy="no-referrer-when-downgrade" allowFullScreen />
        ) : (
          <>
            <img src={MAP_IMAGE} alt={t('loc.mapAlt')} className="h-full w-full object-cover saturate-[.75]" />
            <div className="pointer-events-none absolute inset-0 hidden bg-[linear-gradient(90deg,var(--color-sky)_0%,rgba(213,231,238,0)_22%)] lg:block" />
            <div className="absolute left-1/2 top-[52%] flex -translate-x-1/2 -translate-y-full flex-col items-center">
              <span className="flex items-center gap-2.5 whitespace-nowrap rounded-[14px] bg-night-900 px-3.5 py-2.5 text-[13px] font-bold text-white shadow-[0_14px_30px_-10px_rgba(0,0,0,.45)]"><MapPin className="size-5 text-gold-500" /> Canggu Loft Studio</span>
              <span className="h-3.5 w-0.5 bg-night-900" />
              <span className="size-4 rounded-full border-[3px] border-white bg-gold-500 shadow-[0_0_0_8px_rgba(226,120,90,.25)]" />
            </div>
            <button type="button" onClick={() => setLive(true)} className="btn-cream absolute right-4 top-4 shadow-lg"><MapIcon className="size-4" /> {t('loc.interactive')}</button>
            <span className="absolute bottom-2.5 right-3 rounded-md bg-white/75 px-1.5 py-0.5 text-[10px] text-muted">© OpenStreetMap contributors</span>
          </>
        )}
      </div>
      <div className="relative z-10 m-3 flex flex-col rounded-3xl bg-cream p-7 shadow-[0_30px_60px_-30px_rgba(15,44,61,.4)] sm:m-5 sm:p-9 lg:absolute lg:inset-y-10 lg:left-10 lg:m-0 lg:w-[470px]">
        <p className="script">{t('loc.eyebrow')}</p>
        <h2 className="mt-2 font-serif text-[32px] font-medium leading-none tracking-[-0.02em] text-night-900 sm:text-[46px]">{t('loc.title')}</h2>
        <p className="mt-3.5 flex gap-2.5 text-sm leading-relaxed text-muted"><MapPin className="mt-0.5 size-[18px] shrink-0 text-gold-700" /> {SITE.address}</p>
        <ul className="mt-4">
          {NEARBY.map((n) => (
            <li key={n.icon + n.min} className="flex items-center justify-between gap-3 border-b border-night-900/10 py-2.5 text-sm">
              <span className="flex items-center gap-3 font-medium text-night-900"><AmenityIcon name={n.icon} className="size-[17px] text-night-700" /> {L(n.name, lang)}</span>
              <em className="shrink-0 text-[12.5px] not-italic text-muted"><b className="text-night-900">{n.min} min</b> {t(`loc.by.${n.by}`)}</em>
            </li>
          ))}
        </ul>
        <div className="mt-6 flex flex-wrap gap-2 lg:mt-auto">
          <a href={SITE.mapsUrl} target="_blank" rel="noreferrer" className="btn-primary h-12 px-6"><Navigation className="size-4" /> {t('loc.directions')}</a>
        </div>
        <p className="mt-3 text-[11px] text-muted">{t('loc.note')}</p>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ PLAN YOUR STAY */
function PlanYourStay({ p }) {
  const { t, lang } = useI18n()
  const navigate = useNavigate()
  const rooms = p?.rooms || []
  const [f, setF] = useState({ check_in: '', check_out: '', room: '', adults: '2', promo: '' })
  const [q, setQ] = useState({ loading: false, data: null, error: null })
  const room = rooms.find((r) => String(r.id) === String(f.room)) || rooms[0]
  const nights = nightsBetween(f.check_in, f.check_out)
  const cal = useStayCalendar(p?.id, room?.id)

  useEffect(() => {
    if (!p || !room || !f.check_in || nights < 1) { setQ({ loading: false, data: null, error: null }); return undefined }
    let live = true
    setQ((s) => ({ ...s, loading: true, error: null }))
    api.availability({ property_id: p.id, check_in: f.check_in, check_out: f.check_out, adults: f.adults, children: 0 })
      .then((r) => live && setQ({ loading: false, data: r.data.find((x) => x.room_id === room.id) || null, error: null }))
      .catch((e) => live && setQ({ loading: false, data: null, error: e.message }))
    return () => { live = false }
  }, [p, room, f.check_in, f.check_out, f.adults, nights, lang])

  const quote = q.data
  const total = quote ? (quote.total_after_discount ?? quote.total) : null
  const book = () => {
    if (!quote?.available) return
    const qs = new URLSearchParams({ room: room.id, check_in: f.check_in, check_out: f.check_out, adults: f.adults, children: '0', ...(f.promo && { promo: f.promo.toUpperCase() }) })
    navigate(`/booking?${qs}`)
  }
  // kotak isian: jelas bisa diklik (garis, bayangan, panah, berubah coral saat disentuh)
  const fld = 'group relative block cursor-pointer rounded-2xl border border-night-900/15 bg-white px-4 py-3.5 shadow-[0_1px_2px_rgba(15,44,61,0.06)] transition hover:-translate-y-px hover:border-gold-500 hover:shadow-[0_10px_24px_-14px_rgba(226,120,90,0.6)] focus-within:border-gold-500 focus-within:ring-4 focus-within:ring-gold-500/15'
  const lbl = 'block text-[11px] font-semibold uppercase tracking-[0.12em] text-muted'

  return (
    <section id="plan" className="panel panel-in grid gap-10 bg-cream lg:grid-cols-[1.25fr_1fr]">
      <div>
        <p className="script">{t('plan.eyebrow')}</p>
        <h2 className="mt-2 font-serif text-[32px] font-medium leading-[1.05] tracking-[-0.02em] text-night-900 sm:text-[44px] lg:text-[52px]">{t('plan.title1')} <em className="text-night-700">{t('plan.title2')}</em></h2>
        <p className="mt-4 max-w-xl text-[15.5px] leading-relaxed text-muted">{t('plan.text')}</p>
        <div className="mt-8 grid gap-3.5 sm:grid-cols-2">
          <DateField cal={cal} className={fld} label="Check-in" value={f.check_in} min={today()} onChange={(v) => setF((s) => {
            const max = cal?.maxOut(v)
            const keep = s.check_out && s.check_out > v && (!max || s.check_out <= max)
            return { ...s, check_in: v, check_out: keep ? s.check_out : fitCheckOut(cal, v) }
          })} />
          <DateField cal={cal} mode="out" checkIn={f.check_in} className={fld} label="Check-out" value={f.check_out} min={f.check_in ? addDays(f.check_in, 1) : addDays(today(), 1)} onChange={(v) => setF((s) => ({ ...s, check_out: v }))} />
          <SelectField className={fld} label="Loft" icon={BedDouble} value={room?.id || ''}
            options={rooms.map((r) => ({ value: r.id, label: r.name, hint: `${r.size_sqm} m² · ${t('common.nGuests', { n: r.max_guests })} · ${r.bed_type}` }))}
            onChange={(v) => setF((s) => ({ ...s, room: v, adults: String(Math.min(Number(s.adults), rooms.find((r) => String(r.id) === String(v))?.max_guests || 4)) }))} />
          <SelectField className={fld} label={t('search.guests')} icon={Users} value={f.adults}
            options={Array.from({ length: room?.max_guests || 4 }, (_, i) => ({ value: String(i + 1), label: t('booking.adultsN', { n: i + 1 }) }))}
            onChange={(v) => setF((s) => ({ ...s, adults: v }))} />
          <label className={`${fld} cursor-text sm:col-span-2`}><span className={lbl}>{t('booking.promo')}</span>
            <span className="mt-1.5 flex items-center gap-2.5"><TicketPercent className="size-[18px] shrink-0 text-gold-700" />
              <input className="w-full bg-transparent text-[15px] font-semibold uppercase text-night-900 outline-none placeholder:normal-case placeholder:font-normal placeholder:text-muted/70" placeholder={t('plan.promoPh')} value={f.promo} onChange={(e) => setF((s) => ({ ...s, promo: e.target.value }))} /></span>
          </label>
        </div>
        <div className="mt-7 grid gap-x-6 gap-y-4 sm:grid-cols-2">
          {[
            { icon: BadgePercent, k: 'price' }, { icon: CalendarCheck, k: 'live' },
            { icon: MessageCircle, k: 'team' }, { icon: ShieldCheck, k: 'verified' },
          ].map(({ icon: Icon, k }) => (
            <div key={k} className="flex items-start gap-3 text-[13px] leading-snug text-muted">
              <Icon className="size-[22px] shrink-0 text-gold-700" />
              <p><b className="block text-sm text-night-900">{t(`why.${k}.t`)}</b>{t(`why.${k}.d`)}</p>
            </div>
          ))}
        </div>
      </div>

      <aside className="self-start rounded-3xl bg-night-900 p-7 text-white sm:p-8">
        <p className="script !text-gold-400">{t('plan.summary')}</p>
        {room ? (
          <div className="mt-3.5 flex items-center gap-3.5 border-b border-white/12 pb-5">
            <RoomThumb room={room} className="h-[70px] w-[92px] shrink-0 rounded-xl" />
            <p><b className="block font-serif text-[22px] font-medium">{room.name}</b><span className="text-xs text-white/65">{room.size_sqm} m² · {room.bed_type} · {t('common.nGuests', { n: room.max_guests })}</span></p>
          </div>
        ) : <div className="mt-4 h-[70px] animate-pulse rounded-xl bg-white/10" />}
        <dl className="mt-5 grid grid-cols-[1fr_auto] gap-3 text-sm">
          <dt className="flex items-center gap-2.5 text-white/70"><CalendarDays className="size-4" /> Check-in</dt><dd className="text-right font-semibold">{f.check_in ? formatDate(f.check_in) : '—'}</dd>
          <dt className="flex items-center gap-2.5 text-white/70"><CalendarDays className="size-4" /> Check-out</dt><dd className="text-right font-semibold">{f.check_out ? formatDate(f.check_out) : '—'}</dd>
          {quote?.available && <>
            <dt className="flex items-center gap-2.5 text-white/70"><Moon className="size-4" /> {t('common.nNights', { n: quote.nights })} × {rupiah(quote.price_per_night)}</dt><dd className="text-right font-semibold">{rupiah(quote.total)}</dd>
            {quote.discount > 0 && <><dt className="flex items-center gap-2.5 text-[#9fe0c4]"><TicketPercent className="size-4" /> {quote.promo?.title}</dt><dd className="text-right font-semibold text-[#9fe0c4]">− {rupiah(quote.discount)}</dd></>}
          </>}
        </dl>
        <div className="mt-5 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-t border-dashed border-white/20 pt-5">
          <span>{quote?.available ? 'Total' : t('common.from')}</span>
          {q.loading ? <Loader2 className="size-6 animate-spin text-white/70" />
            : quote?.available ? <b className="font-serif text-[28px] font-medium sm:text-[32px]">{rupiah(total)}</b>
            : room ? <b className="whitespace-nowrap font-serif text-[26px] font-medium">{money(room.base_price)}<span className="font-sans text-sm font-normal text-white/60"> {t('common.perNight')}</span></b> : '—'}
        </div>
        {quote && !quote.available && <p className="mt-3 rounded-xl bg-white/10 p-3 text-sm">{quote.reason === 'min_stay' ? t('detail.minStay', { n: quote.min_stay }) : t('plan.unavailable')}</p>}
        {q.error && <p className="mt-3 rounded-xl bg-white/10 p-3 text-sm">{q.error}</p>}
        {f.promo && quote?.available && <p className="mt-3 text-xs text-white/60">{t('plan.promoNext', { code: f.promo.toUpperCase() })}</p>}
        {quote?.available ? (
          <button type="button" onClick={book} className="btn-accent mt-5 h-14 w-full text-[15px]">{t('plan.book')} <ArrowRight className="size-4" /></button>
        ) : f.check_in ? (
          <a href={waLink(t('wa.availability'))} target="_blank" rel="noreferrer" className="btn mt-5 h-14 w-full bg-white text-[15px] text-night-900"><MessageCircle className="size-4" /> {t('plan.askWa')}</a>
        ) : (
          <p className="mt-5 flex h-14 items-center justify-center gap-2 rounded-full border border-white/25 text-[15px] font-semibold text-white/80"><CalendarDays className="size-4" /> {t('plan.pick')}</p>
        )}
        <p className="mt-3 flex items-center justify-center gap-2 text-xs text-white/60"><Lock className="size-3.5" /> {t('plan.secure')}</p>
      </aside>
    </section>
  )
}
