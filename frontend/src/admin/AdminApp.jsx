import { createContext, useContext, useEffect, useState } from 'react'
import { NavLink, Route, Routes, useNavigate } from 'react-router-dom'
import { BedDouble, CalendarCheck, History, Images, KeyRound, Loader2, LogOut, Mail, Menu, RefreshCw, Tag, Users, X } from 'lucide-react'
import Logo from '../components/Logo'
import { admin } from './adminApi'
import { Field, ToastProvider, useToast } from './ui'
import PropertyEdit from './PropertyEdit'
import Beds24Admin from './Beds24Admin'
import { RoomList, RoomEdit } from './RoomPages'
import GalleryAdmin from './GalleryAdmin'
import { Promotions, Bookings, Messages, StaffUsers, AuditLog, Account } from './Pages'

const AdminCtx = createContext(null)
// eslint-disable-next-line react-refresh/only-export-components
export const useAdmin = () => useContext(AdminCtx)

export default function AdminApp() {
  const [state, setState] = useState({ loading: true, user: null, needsSetup: false, error: null })

  const check = () =>
    admin.status()
      .then((r) => setState({ loading: false, user: r.data.user, needsSetup: r.data.needs_setup, error: null }))
      .catch((error) => setState({ loading: false, user: null, needsSetup: false, error }))

  useEffect(() => {
    document.title = 'Admin · Canggu Loft Studio'
    const meta = document.createElement('meta')
    meta.name = 'robots'
    meta.content = 'noindex, nofollow'
    document.head.appendChild(meta)
    check()
    const out = () => setState((s) => ({ ...s, user: null }))
    window.addEventListener('cls-admin-logout', out)
    return () => { window.removeEventListener('cls-admin-logout', out); meta.remove() }
  }, [])

  return (
    <ToastProvider>
      {state.loading ? (
        <div className="grid min-h-screen place-items-center bg-sand-50"><Loader2 className="size-8 animate-spin text-gold-700" /></div>
      ) : state.error ? (
        <AuthShell title="Server tidak terhubung">
          <p className="text-sm text-muted">{state.error.message}</p>
          <p className="mt-2 text-xs text-muted">Pastikan API PHP berjalan dan database sudah di-import (termasuk migrasi 003).</p>
          <button className="btn-primary mt-5 w-full" onClick={check}>Coba lagi</button>
        </AuthShell>
      ) : !state.user ? (
        <Login setup={state.needsSetup} onDone={(user) => setState({ loading: false, user, needsSetup: false, error: null })} />
      ) : (
        <AdminCtx.Provider value={{ user: state.user, logout: () => admin.logout().finally(() => setState((s) => ({ ...s, user: null }))) }}>
          <Layout />
        </AdminCtx.Provider>
      )}
    </ToastProvider>
  )
}

function AuthShell({ title, children }) {
  return (
    <div className="grid min-h-screen place-items-center bg-night-950 px-4 py-10">
      <div className="w-full max-w-sm rounded-3xl bg-white p-7 shadow-2xl">
        <div className="mb-6 flex items-center gap-3"><Logo /><span className="rounded-full bg-gold-soft px-2 py-0.5 text-[11px] font-bold text-gold-700">ADMIN</span></div>
        <h1 className="mb-4 text-xl font-extrabold text-night-900">{title}</h1>
        {children}
      </div>
    </div>
  )
}

function Login({ setup, onDone }) {
  const [f, setF] = useState({ name: '', email: '', password: '', admin_key: '' })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }))

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setErr('')
    try {
      const r = setup ? await admin.setup(f) : await admin.login({ email: f.email, password: f.password })
      onDone(r.data)
    } catch (e2) {
      setErr(e2.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthShell title={setup ? 'Buat akun owner pertama' : 'Masuk ke admin website'}>
      {setup && <p className="mb-4 rounded-xl bg-gold-soft p-3 text-xs text-night-800">Belum ada akun admin. Akun pertama otomatis menjadi <b>owner</b>. Kunci setup = nilai <code>admin_key</code> di <code>api/config.php</code>.</p>}
      <form onSubmit={submit} className="space-y-4">
        {setup && <Field label="Nama"><input required className="field" value={f.name} onChange={set('name')} autoComplete="name" /></Field>}
        <Field label="Email"><input required type="email" className="field" value={f.email} onChange={set('email')} autoComplete="username" /></Field>
        <Field label="Password" hint={setup ? 'Minimal 10 karakter' : null}>
          <input required type="password" minLength={setup ? 10 : undefined} className="field" value={f.password} onChange={set('password')} autoComplete={setup ? 'new-password' : 'current-password'} />
        </Field>
        {setup && <Field label="Kunci setup (admin_key)"><input required type="password" className="field" value={f.admin_key} onChange={set('admin_key')} autoComplete="off" /></Field>}
        {err && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
        <button className="btn-primary w-full" disabled={busy}>{busy && <Loader2 className="size-4 animate-spin" />} {setup ? 'Buat akun & masuk' : 'Masuk'}</button>
      </form>
      <p className="mt-5 text-center text-xs text-muted">Booking dikonfirmasi & dibatalkan di Beds24, bukan di sini.</p>
    </AuthShell>
  )
}

const NAV = [
  { to: '/admin', label: 'Room & foto', icon: BedDouble, end: true },
  { to: '/admin/galeri', label: 'Galeri', icon: Images },
  { to: '/admin/promo', label: 'Promo', icon: Tag },
  { to: '/admin/booking', label: 'Booking masuk', icon: CalendarCheck },
  { to: '/admin/pesan', label: 'Pesan kontak', icon: Mail },
  { to: '/admin/beds24', label: 'Beds24', icon: RefreshCw, owner: true },
  { to: '/admin/staf', label: 'Akun staf', icon: Users, owner: true },
  { to: '/admin/log', label: 'Catatan perubahan', icon: History, owner: true },
  { to: '/admin/akun', label: 'Password saya', icon: KeyRound },
]

// Versi PHP minimum yang sudah menambal celah "php2shell" (CVE-2026-109618/109619, Okt 2026)
const PHP_SAFE = { '8.5': 12, '8.4': 27, '8.3': 36, '8.2': 35 }
function phpSafe(v) {
  const [maj, min, patch] = String(v).split(/[.-]/).map(Number)
  const need = PHP_SAFE[`${maj}.${min}`]
  return need != null && patch >= need
}

function Layout() {
  const { user, logout } = useAdmin()
  const [open, setOpen] = useState(false)
  const [php, setPhp] = useState(null)
  useEffect(() => {
    if (user.role === 'owner') admin.status().then((r) => setPhp(r.data.server?.php || null)).catch(() => {})
  }, [user.role])
  const nav = useNavigate()
  const toast = useToast()
  const items = NAV.filter((n) => !n.owner || user.role === 'owner')

  const side = (
    <nav className="flex h-full flex-col gap-1 p-4">
      <div className="mb-6 px-2"><Logo light /><span className="mt-3 inline-block rounded-full bg-gold-500/15 px-2 py-0.5 text-[10px] font-bold tracking-wider text-gold-400">ADMIN WEBSITE</span></div>
      {items.map((n) => (
        <NavLink key={n.to} to={n.to} end={n.end} onClick={() => setOpen(false)}
          className={({ isActive }) => `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${isActive ? 'bg-gold-500 text-night-950' : 'text-white/75 hover:bg-white/5 hover:text-white'}`}>
          <n.icon className="size-4" /> {n.label}
        </NavLink>
      ))}
      <div className="mt-auto rounded-xl bg-white/5 p-3 text-xs text-white/70">
        <p className="font-semibold text-white">{user.name}</p>
        <p className="truncate">{user.email}</p>
        <p className="mt-1 uppercase tracking-wider text-gold-400">{user.role}</p>
        {php && (
          <p className={`mt-2 rounded-lg px-2 py-1 text-[11px] font-semibold ${phpSafe(php) ? 'bg-emerald-500/15 text-emerald-300' : 'bg-red-500/20 text-red-200'}`}>
            PHP {php} · {phpSafe(php) ? 'aman' : 'perlu update!'}
          </p>
        )}
        <button className="mt-3 inline-flex items-center gap-1.5 font-semibold text-white hover:text-gold-400"
          onClick={async () => { await logout(); toast('Anda sudah keluar'); nav('/admin') }}>
          <LogOut className="size-3.5" /> Keluar
        </button>
      </div>
    </nav>
  )

  return (
    <div className="min-h-screen bg-sand-50">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 bg-night-950 lg:block">{side}</aside>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-night-950/50" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 bg-night-950">
            <button className="absolute right-3 top-3 p-2 text-white" onClick={() => setOpen(false)} aria-label="Tutup menu"><X className="size-5" /></button>
            {side}
          </aside>
        </div>
      )}
      <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-night-900/8 bg-white/90 px-4 py-3 backdrop-blur lg:hidden">
        <button onClick={() => setOpen(true)} aria-label="Buka menu" className="p-1"><Menu className="size-5" /></button>
        <Logo />
      </header>
      <main className="px-4 py-6 sm:px-6 lg:ml-64 lg:px-10 lg:py-10">
        <div className="mx-auto max-w-6xl">
          <Routes>
            <Route index element={<RoomList />} />
            <Route path="room/:id" element={<RoomEdit />} />
            <Route path="properti/:id" element={<PropertyEdit />} />
            <Route path="galeri" element={<GalleryAdmin />} />
            <Route path="promo" element={<Promotions />} />
            <Route path="booking" element={<Bookings />} />
            <Route path="pesan" element={<Messages />} />
            {user.role === 'owner' && <Route path="beds24" element={<Beds24Admin />} />}
            {user.role === 'owner' && <Route path="staf" element={<StaffUsers />} />}
            {user.role === 'owner' && <Route path="log" element={<AuditLog />} />}
            <Route path="akun" element={<Account />} />
            <Route path="*" element={<p className="text-sm text-muted">Halaman tidak ditemukan.</p>} />
          </Routes>
        </div>
      </main>
    </div>
  )
}
