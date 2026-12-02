import { useState } from 'react'
import { AlertCircle, Copy, Check, Percent, Tag, MessageCircle } from 'lucide-react'
import { formatDate, waLink, money } from '../lib/format'
import { useI18n } from '../i18n'

export function SectionHeading({ eyebrow, title, highlight, children, align = 'left', as: H = 'h2', light = false }) {
  return (
    <div className={`max-w-2xl ${align === 'center' ? 'mx-auto text-center' : ''}`}>
      {eyebrow && <p className={`script ${light ? '!text-gold-400' : ''}`}>{eyebrow}</p>}
      <H className={`mt-2 font-serif text-[32px] font-medium leading-[1.05] tracking-[-0.02em] sm:text-[44px] lg:text-[52px] ${light ? 'text-white' : 'text-night-900'}`}>
        {title}{highlight && <> <em className={light ? 'text-gold-300' : 'text-night-700'}>{highlight}</em></>}
      </H>
      {children && <p className={`mt-4 text-[15.5px] leading-relaxed ${light ? 'text-white/70' : 'text-muted'}`}>{children}</p>}
    </div>
  )
}

export function CardSkeleton({ count = 3 }) {
  return Array.from({ length: count }).map((_, i) => (
    <div key={i} className="card overflow-hidden">
      <div className="aspect-[4/3] animate-pulse bg-sand-100" />
      <div className="space-y-3 p-4">
        <div className="h-4 w-2/3 animate-pulse rounded bg-sand-100" />
        <div className="h-3 w-1/3 animate-pulse rounded bg-sand-100" />
        <div className="h-6 w-1/2 animate-pulse rounded bg-sand-100" />
      </div>
    </div>
  ))
}

export function ErrorState({ error, onRetry }) {
  const { t } = useI18n()
  return (
    <div className="card col-span-full flex flex-col items-center gap-3 p-8 text-center">
      <AlertCircle className="size-8 text-red-600" />
      <p className="font-semibold text-night-900">{t('state.loadFailed')}</p>
      <p className="max-w-md text-sm text-muted">{error?.message}</p>
      {onRetry && <button className="btn-ghost" onClick={onRetry}>{t('state.retry')}</button>}
    </div>
  )
}

export function EmptyState({ title, children }) {
  return (
    <div className="card col-span-full p-10 text-center">
      <p className="font-semibold text-night-900">{title}</p>
      {children && <div className="mt-2 text-sm text-muted">{children}</div>}
    </div>
  )
}

export function promoValue(p) {
  return p.discount_type === 'percent' ? `${p.discount_value}%` : money(p.discount_value)
}

export function PromoCard({ promo: p, dark = false, className = '' }) {
  const { t } = useI18n()
  const [copied, setCopied] = useState(false)
  const copy = () => {
    navigator.clipboard?.writeText(p.code).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    })
  }
  return (
    <article className={`relative flex flex-col overflow-hidden rounded-2xl p-5 ${dark ? 'bg-night-900 text-white' : 'card'} ${className}`}>
      <div className="flex items-start justify-between gap-3">
        <span className={`grid size-11 place-items-center rounded-xl ${dark ? 'bg-gold-500 text-night-950' : 'bg-gold-soft text-night-800'}`}>
          {p.discount_type === 'percent' ? <Percent className="size-5" /> : <Tag className="size-5" />}
        </span>
        <span className={`text-2xl font-extrabold ${dark ? 'text-gold-500' : 'text-gold-700'}`}>
          {p.discount_type === 'percent' ? `-${p.discount_value}%` : `-${money(p.discount_value)}`}
        </span>
      </div>
      <h3 className={`mt-4 font-bold ${dark ? 'text-white' : 'text-night-900'}`}>{p.title}</h3>
      <p className={`mt-1 text-sm ${dark ? 'text-white/70' : 'text-muted'}`}>{p.description}</p>
      <ul className={`mt-3 space-y-1 text-xs ${dark ? 'text-white/60' : 'text-muted'}`}>
                {p.min_nights > 1 && <li>{t('promo.minNights', { n: p.min_nights })}</li>}
        {p.end_date && <li>{t('promo.until', { date: formatDate(p.end_date) })}</li>}
      </ul>
      <div className="mt-auto pt-4">
        {p.code ? (
          <button onClick={copy} className={`flex w-full items-center justify-between rounded-xl border border-dashed px-3 py-2 text-sm font-bold tracking-wider ${dark ? 'border-white/30' : 'border-gold-700/40 text-night-900'}`}>
            {p.code}
            <span className="flex items-center gap-1 text-xs font-medium tracking-normal">
              {copied ? <><Check className="size-3.5" /> {t('promo.copied')}</> : <><Copy className="size-3.5" /> {t('promo.copy')}</>}
            </span>
          </button>
        ) : (
          <p className={`rounded-xl px-3 py-2 text-xs font-medium ${dark ? 'bg-white/10' : 'bg-gold-soft text-night-800'}`}>
            {t('promo.auto')}
          </p>
        )}
      </div>
    </article>
  )
}

/** Tombol mengambang kanan bawah: bahasa (atas) + WhatsApp (bawah) */
export function WhatsAppFloat() {
  const { t } = useI18n()
  return (
    <div className="fixed z-30 flex flex-col items-end gap-3" style={{ right: 'calc(1.25rem + env(safe-area-inset-right, 0px))', bottom: 'calc(1.25rem + env(safe-area-inset-bottom, 0px))' }}>
      <a
        href={waLink(t('wa.availability'))}
        target="_blank"
        rel="noreferrer"
        className="flex items-center gap-2 rounded-full bg-[#25D366] px-4 py-3 ring-8 ring-[#25D366]/20 text-sm font-semibold text-white shadow-lg transition hover:brightness-95"
        aria-label="Chat WhatsApp"
      >
        <MessageCircle className="size-5" /> <span className="hidden sm:inline">Chat WhatsApp</span>
      </a>
    </div>
  )
}
