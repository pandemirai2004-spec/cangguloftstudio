import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { AlertCircle, CheckCircle2, Loader2, X } from 'lucide-react'

// ---------------------------------------------------------------- Toast
const ToastCtx = createContext(() => {})
export const useToast = () => useContext(ToastCtx)

export function ToastProvider({ children }) {
  const [items, setItems] = useState([])
  const push = useCallback((text, type = 'ok') => {
    const id = Math.random().toString(36).slice(2)
    setItems((s) => [...s, { id, text, type }])
    setTimeout(() => setItems((s) => s.filter((x) => x.id !== id)), type === 'error' ? 6000 : 3000)
  }, [])
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="fixed bottom-4 right-4 z-[60] flex w-[min(92vw,360px)] flex-col gap-2" aria-live="polite">
        {items.map((x) => (
          <div key={x.id} className={`flex items-start gap-2 rounded-xl px-4 py-3 text-sm font-medium shadow-lg ${x.type === 'error' ? 'bg-red-600 text-white' : 'bg-night-900 text-white'}`}>
            {x.type === 'error' ? <AlertCircle className="mt-0.5 size-4 shrink-0" /> : <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-gold-400" />}
            <span className="flex-1">{x.text}</span>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  )
}

// ---------------------------------------------------------------- Data loader
export function useLoad(fn, deps = []) {
  const [state, setState] = useState({ data: null, loading: true, error: null })
  const fnRef = useRef(fn)
  fnRef.current = fn
  const reload = useCallback(() => {
    setState((s) => ({ ...s, loading: true, error: null }))
    return fnRef.current()
      .then((data) => setState({ data, loading: false, error: null }))
      .catch((error) => setState({ data: null, loading: false, error }))
  }, [])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { reload() }, deps)
  return { ...state, reload, setData: (data) => setState((s) => ({ ...s, data: typeof data === 'function' ? data(s.data) : data })) }
}

export function Loading() {
  return <div className="grid min-h-[40vh] place-items-center"><Loader2 className="size-7 animate-spin text-gold-700" /></div>
}

export function LoadError({ error, onRetry }) {
  return (
    <div className="card mx-auto mt-10 max-w-md p-6 text-center">
      <AlertCircle className="mx-auto size-8 text-red-600" />
      <p className="mt-3 text-sm text-night-900">{error?.message || 'Gagal memuat data.'}</p>
      {onRetry && <button className="btn-ghost mt-4" onClick={onRetry}>Coba lagi</button>}
    </div>
  )
}

export function PageHeader({ title, children, sub }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-night-900">{title}</h1>
        {sub && <p className="mt-1 text-sm text-muted">{sub}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  )
}

export function Field({ label, hint, children, className = '' }) {
  return (
    <label className={`block ${className}`}>
      <span className="label">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11px] text-muted">{hint}</span>}
    </label>
  )
}

/** Tombol hapus dengan konfirmasi di tempat (tanpa dialog browser) */
export function ConfirmButton({ onConfirm, children, confirmText = 'Yakin hapus?', className = '', title }) {
  const [ask, setAsk] = useState(false)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!ask) return
    const t = setTimeout(() => setAsk(false), 4000)
    return () => clearTimeout(t)
  }, [ask])
  if (!ask) return <button type="button" title={title} className={className} onClick={() => setAsk(true)}>{children}</button>
  return (
    <span className="inline-flex items-center gap-1">
      <button type="button" disabled={busy} className="rounded-full bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
        onClick={async () => { setBusy(true); try { await onConfirm() } finally { setBusy(false); setAsk(false) } }}>
        {busy ? <Loader2 className="size-3.5 animate-spin" /> : confirmText}
      </button>
      <button type="button" className="rounded-full p-1.5 text-muted hover:bg-sand-100" onClick={() => setAsk(false)} aria-label="Batal"><X className="size-3.5" /></button>
    </span>
  )
}

export function Badge({ children, tone = 'gray' }) {
  const tones = {
    gray: 'bg-sand-100 text-night-800',
    green: 'bg-emerald-50 text-emerald-700',
    gold: 'bg-gold-soft text-gold-700',
    red: 'bg-red-50 text-red-700',
    dark: 'bg-night-900 text-white',
  }
  return <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${tones[tone]}`}>{children}</span>
}

export function SaveBar({ dirty, saving, onSave, onReset }) {
  if (!dirty) return null
  return (
    <div className="sticky bottom-3 z-20 mt-6 flex items-center justify-between gap-3 rounded-2xl bg-night-900 px-4 py-3 text-white shadow-xl">
      <span className="text-sm">Ada perubahan yang belum disimpan</span>
      <div className="flex gap-2">
        <button type="button" className="btn border border-white/20 text-white hover:bg-white/10" onClick={onReset} disabled={saving}>Batal</button>
        <button type="button" className="btn-accent" onClick={onSave} disabled={saving}>
          {saving && <Loader2 className="size-4 animate-spin" />} Simpan
        </button>
      </div>
    </div>
  )
}

export const fmtDateTime = (s) => s ? new Date(s.replace(' ', 'T')).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) : '–'
