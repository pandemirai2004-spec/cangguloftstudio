import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown, X } from 'lucide-react'
import { useMedia } from '../lib/useMedia'
import { useI18n } from '../i18n'

/**
 * Pilihan bergaya website (pengganti <select> bawaan browser).
 * options: [{ value, label, hint? }]
 * Desktop: daftar melayang di bawah kolom. HP: lembar dari bawah layar.
 */
export default function SelectField({ label, icon: Icon, value, options, onChange, className = '', textClass = 'text-[15px]' }) {
  const [open, setOpen] = useState(false)
  const btn = useRef(null)
  const current = options.find((o) => String(o.value) === String(value)) || options[0]
  return (
    <div className={`group relative ${className}`}>
      <button
        ref={btn}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="block w-full cursor-pointer text-left outline-none"
      >
        <span className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">{label}</span>
        <span className={`mt-1.5 flex items-center gap-2.5 font-semibold text-night-900 ${textClass}`}>
          {Icon && <Icon className="size-[18px] shrink-0 text-gold-500" />}
          <span className="min-w-0 flex-1 truncate">{current?.label}</span>
          <ChevronDown className={`size-4 shrink-0 text-night-900/40 transition group-hover:text-gold-600 ${open ? 'rotate-180 text-gold-600' : ''}`} />
        </span>
      </button>
      {open && (
        <OptionList
          anchor={btn}
          label={label}
          options={options}
          value={current?.value}
          onPick={(v) => { onChange(v); setOpen(false); btn.current?.focus() }}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  )
}

function OptionList({ anchor, label, options, value, onPick, onClose }) {
  const { t } = useI18n()
  const small = useMedia('(max-width: 639px)')
  const pop = useRef(null)
  const [pos, setPos] = useState(null)
  const [active, setActive] = useState(() => Math.max(0, options.findIndex((o) => String(o.value) === String(value))))

  useLayoutEffect(() => {
    if (small) return undefined
    const place = () => {
      const r = anchor.current?.getBoundingClientRect()
      const el = pop.current
      if (!r || !el) return
      const box = anchor.current.parentElement.getBoundingClientRect() // kotak kolom (lebar penuh)
      const w = Math.max(box.width, 240), h = el.offsetHeight
      let top = box.bottom + 8
      if (top + h > window.innerHeight - 8 && box.top - h - 8 > 8) top = box.top - h - 8
      const left = Math.min(Math.max(12, box.left), window.innerWidth - w - 12)
      setPos({ top, left, width: w })
    }
    place()
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => { window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true) }
  }, [anchor, small])

  useEffect(() => {
    const down = (e) => { if (!pop.current?.contains(e.target) && !anchor.current?.contains(e.target)) onClose() }
    const key = (e) => {
      if (e.key === 'Escape') onClose()
      else if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(options.length - 1, a + 1)) }
      else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)) }
      else if (e.key === 'Enter') { e.preventDefault(); onPick(options[active].value) }
    }
    document.addEventListener('mousedown', down)
    document.addEventListener('keydown', key)
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key) }
  }, [anchor, onClose, onPick, options, active])

  const list = (
    <ul role="listbox" aria-label={label} className="grid gap-1">
      {options.map((o, i) => {
        const sel = String(o.value) === String(value)
        return (
          <li key={o.value}>
            <button
              type="button"
              role="option"
              aria-selected={sel}
              onMouseEnter={() => setActive(i)}
              onClick={() => onPick(o.value)}
              className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-3 text-left transition ${sel ? 'bg-night-900 text-white' : i === active ? 'bg-gold-soft text-gold-700' : 'text-night-900'}`}
            >
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold leading-tight">{o.label}</span>
                {o.hint && <span className={`mt-0.5 block text-xs ${sel ? 'text-white/65' : 'text-muted'}`}>{o.hint}</span>}
              </span>
              {sel && <Check className="size-4 shrink-0" />}
            </button>
          </li>
        )
      })}
    </ul>
  )

  return createPortal(
    small ? (
      <>
        <div className="fixed inset-0 z-[79] bg-night-950/40" onClick={onClose} />
        <div ref={pop} role="dialog" aria-label={label} className="fixed inset-x-0 bottom-0 z-[80] max-h-[80vh] overflow-y-auto rounded-t-[28px] bg-white px-4 pb-6 pt-3 shadow-[0_-20px_60px_-20px_rgba(7,21,32,0.5)]">
          <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-night-900/15" />
          <div className="mb-3 flex items-center justify-between px-1">
            <p className="font-serif text-xl text-night-900">{label}</p>
            <button type="button" onClick={onClose} aria-label={t('common.close')} className="grid size-9 place-items-center rounded-full bg-sand-50 text-night-900"><X className="size-4" /></button>
          </div>
          {list}
        </div>
      </>
    ) : (
      <div
        ref={pop}
        style={{ top: pos?.top ?? -9999, left: pos?.left ?? -9999, width: pos?.width }}
        className="fixed z-[80] max-h-[60vh] overflow-y-auto rounded-[20px] border border-night-900/10 bg-white p-2 shadow-[0_24px_60px_-24px_rgba(7,21,32,0.45)]"
      >
        {list}
      </div>
    ),
    document.body,
  )
}
