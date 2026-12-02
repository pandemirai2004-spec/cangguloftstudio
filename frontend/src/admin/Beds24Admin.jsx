import { useState } from 'react'
import {
  ArrowDownToLine, ArrowUpFromLine, CalendarDays, CheckCircle2, ChevronLeft, ChevronRight,
  Loader2, Plug, RefreshCw, Send, XCircle,
} from 'lucide-react'
import { admin } from './adminApi'
import { Badge, Loading, LoadError, PageHeader, fmtDateTime, useLoad, useToast } from './ui'
import Beds24Sync from './Beds24Sync'

/**
 * Admin → Beds24 (khusus owner)
 *   Beds24 → website : harga per malam & kalender (unit tersedia, minimal menginap, tanggal tutup)
 *   website → Beds24 : booking dari website
 * Website tidak pernah mengubah harga/kalender di Beds24.
 */
const TABS = [
  { k: 'overview', label: 'Ringkasan' },
  { k: 'calendar', label: 'Harga & kalender' },
  { k: 'bookings', label: 'Booking ke Beds24' },
  { k: 'rooms', label: 'Tipe room & ID' },
]
const rp = (n) => (n == null ? '–' : 'Rp ' + Number(n).toLocaleString('id-ID'))
const k = (n) => (n == null ? '–' : n >= 1000000 ? (n / 1000000).toFixed(n % 1000000 ? 2 : 0).replace('.', ',') + 'jt' : Math.round(n / 1000) + 'k')
const fmtDate = (s) => (s ? new Date(s + 'T00:00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : '–')
const SYNC = {
  sent: ['Terkirim', 'green'],
  pending: ['Menunggu', 'gold'],
  failed: ['Gagal', 'red'],
  skipped: ['Belum dikirim', 'gray'],
}

export default function Beds24Admin() {
  const [tab, setTab] = useState('overview')
  return (
    <div>
      <PageHeader title="Beds24" sub="Harga & kalender diambil dari Beds24. Booking dari website dikirim ke Beds24. Website tidak pernah mengubah harga atau kalender di Beds24." />
      <FlowNote />
      <div role="tablist" className="mb-6 flex flex-wrap gap-1 rounded-2xl bg-white p-1.5 ring-1 ring-night-900/8">
        {TABS.map((t) => (
          <button key={t.k} role="tab" aria-selected={tab === t.k} onClick={() => setTab(t.k)}
            className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${tab === t.k ? 'bg-night-900 text-white' : 'text-night-900 hover:bg-sand-100'}`}>
            {t.label}
          </button>
        ))}
      </div>
      {tab === 'overview' && <Overview goTo={setTab} />}
      {tab === 'calendar' && <CalendarTab />}
      {tab === 'bookings' && <BookingsTab />}
      {tab === 'rooms' && <Beds24Sync embedded />}
    </div>
  )
}

function FlowNote() {
  return (
    <div className="mb-6 grid gap-3 sm:grid-cols-2">
      <div className="card flex items-start gap-3 p-4">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-sky text-night-900"><ArrowDownToLine className="size-5" /></span>
        <p className="text-sm"><b className="block text-night-900">Beds24 → website</b><span className="text-muted">Harga per malam, unit tersedia, minimal menginap, dan tanggal tutup. Website memakai data ini untuk harga & cek ketersediaan.</span></p>
      </div>
      <div className="card flex items-start gap-3 p-4">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-gold-soft text-gold-700"><ArrowUpFromLine className="size-5" /></span>
        <p className="text-sm"><b className="block text-night-900">Website → Beds24</b><span className="text-muted">Setiap booking dari website langsung dikirim ke Beds24. Yang gagal bisa dikirim ulang di tab "Booking ke Beds24".</span></p>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ Ringkasan */
function SyncCalendarButton({ onDone, compact = false }) {
  const toast = useToast()
  const [days, setDays] = useState(365)
  const [busy, setBusy] = useState(false)
  const run = async () => {
    setBusy(true)
    try {
      const d = (await admin.beds24CalendarSync(days)).done
      toast(`Kalender diperbarui: ${d.rooms} loft, ${d.days} hari (${fmtDate(d.from)} – ${fmtDate(d.to)})${d.prices ? `, ${d.prices} harga mulai berubah` : ''}`)
      if (d.failed?.length) toast(`Gagal membaca: ${d.failed.join(', ')}`, 'error')
      if (d.unmapped?.length) toast(`Belum punya ID Beds24: ${d.unmapped.join(', ')}`, 'error')
      onDone?.()
    } catch (e) {
      toast(e.message, 'error')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      {!compact && (
        <select className="field w-auto py-2" value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label="Rentang hari">
          <option value={90}>90 hari ke depan</option>
          <option value={180}>6 bulan ke depan</option>
          <option value={365}>12 bulan ke depan</option>
        </select>
      )}
      <button className="btn-primary" onClick={run} disabled={busy}>
        {busy ? <Loader2 className="size-4 animate-spin" /> : <ArrowDownToLine className="size-4" />} Ambil harga & kalender
      </button>
    </div>
  )
}

function Overview({ goTo }) {
  const toast = useToast()
  const { data, loading, error, reload } = useLoad(() => admin.beds24Overview().then((r) => r.data))
  const [sending, setSending] = useState(false)

  if (loading && !data) return <Loading />
  if (error) return <LoadError error={error} onRetry={reload} />
  const c = data.connection
  const b = data.bookings

  const sendAll = async () => {
    setSending(true)
    try {
      const d = (await admin.beds24SendBookings()).done
      toast(d.checked ? `${d.sent} booking terkirim${d.failed + d.skipped ? `, ${d.failed + d.skipped} gagal` : ''}` : 'Tidak ada booking yang perlu dikirim')
      reload()
    } catch (e) { toast(e.message, 'error') } finally { setSending(false) }
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 lg:grid-cols-3">
        <ConnectionCard c={c} onChanged={reload} />

        {/* kalender */}
        <section className="card p-5">
          <h2 className="flex items-center gap-2 font-bold text-night-900"><ArrowDownToLine className="size-4 text-gold-700" /> Harga & kalender</h2>
          <p className="mt-3 text-sm text-muted">Terakhir diambil</p>
          <p className="text-lg font-bold text-night-900">{data.last_calendar ? fmtDateTime(data.last_calendar) : 'Belum pernah'}</p>
          <p className="mt-1">{data.calendar_fresh ? <Badge tone="green">Dipakai website</Badge> : <Badge tone="red">Terlalu lama / kosong — website memakai harga live Beds24</Badge>}</p>
          <p className="mt-2 text-xs text-muted">Dianggap segar selama {c.calendar_max_age_hours} jam. Pasang cron agar otomatis tiap jam.</p>
          <div className="mt-4"><SyncCalendarButton compact onDone={reload} /></div>
        </section>

        {/* booking */}
        <section className="card p-5">
          <h2 className="flex items-center gap-2 font-bold text-night-900"><ArrowUpFromLine className="size-4 text-gold-700" /> Booking ke Beds24</h2>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            <Stat n={b.sent} label="Terkirim" tone="text-emerald-700" />
            <Stat n={b.todo} label="Belum terkirim" tone={b.todo ? 'text-gold-700' : 'text-night-900'} />
            <Stat n={b.failed} label="Gagal" tone={b.failed ? 'text-red-700' : 'text-night-900'} />
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <button className="btn-primary" onClick={sendAll} disabled={sending || !b.todo || !c.enabled}>
              {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />} Kirim yang belum
            </button>
            <button className="btn-ghost" onClick={() => goTo('bookings')}>Lihat daftar</button>
          </div>
        </section>
      </div>

      {/* per loft */}
      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-night-900/8 px-5 py-4">
          <h2 className="font-bold text-night-900">Loft di website</h2>
          <button className="text-sm font-semibold text-gold-700 hover:underline" onClick={() => goTo('calendar')}>Buka kalender →</button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="bg-sand-50 text-left text-xs text-muted">
              <tr><th className="px-5 py-2.5">Loft</th><th className="px-3">ID Beds24</th><th className="px-3">Harga malam ini</th><th className="px-3">Unit tersedia</th><th className="px-3">Bisa dipesan (30 hari)</th><th className="px-3">Kalender sampai</th></tr>
            </thead>
            <tbody>
              {data.rooms.map((r) => (
                <tr key={r.id} className="border-t border-night-900/6">
                  <td className="px-5 py-3 font-semibold text-night-900">{r.name}</td>
                  <td className="px-3">{r.beds24_room_id ? <Badge>#{r.beds24_room_id}</Badge> : <Badge tone="red">Belum ada</Badge>}</td>
                  <td className="px-3">{r.price_today != null ? rp(r.price_today) : <span className="text-muted">{rp(r.base_price)} (database)</span>}</td>
                  <td className="px-3">{r.units_today ?? '–'} / {r.quantity}</td>
                  <td className="px-3">{r.cal_to ? `${r.open_30} malam` : '–'}</td>
                  <td className="px-3">{r.cal_to ? fmtDate(r.cal_to) : <span className="text-muted">Belum diambil</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* riwayat */}
      <section className="card p-5">
        <h2 className="font-bold text-night-900">Riwayat sinkron</h2>
        {!data.log.length && <p className="mt-2 text-sm text-muted">Belum ada.</p>}
        <ul className="mt-3 divide-y divide-night-900/6">
          {data.log.map((l) => (
            <li key={l.id} className="flex flex-wrap items-start gap-3 py-2.5 text-sm">
              {l.ok ? <CheckCircle2 className="mt-0.5 size-4 text-emerald-600" /> : <XCircle className="mt-0.5 size-4 text-red-600" />}
              <span className="w-36 shrink-0 text-muted">{fmtDateTime(l.created_at)}</span>
              <span className="flex-1">{logText(l)}</span>
              <span className="text-xs text-muted">{l.user_name}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}

/* ------------------------------------------------------------------ Koneksi (token diisi dari website) */
function ConnectionCard({ c, onChanged }) {
  const toast = useToast()
  const [edit, setEdit] = useState(false)
  const [mode, setMode] = useState('invite')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState('')
  const [test, setTest] = useState(null)
  const [askDelete, setAskDelete] = useState(false)
  const [choice, setChoice] = useState(null) // pilihan pasangan bila otomatis ragu
  const showForm = !c.has_token || edit

  // pasangkan properti & room + ambil harga/kalender, otomatis
  const autoSetup = async (manual) => {
    setBusy('auto')
    try {
      const r = await admin.beds24AutoSetup(manual)
      if (r.needs_choice) {
        setChoice(r.choices)
        toast(r.message, 'error')
      } else {
        setChoice(null)
        const cal = r.calendar
        toast(`Disesuaikan: ${r.property.name} · ${r.rooms.length} room dipasangkan${cal ? ` · kalender ${cal.days} hari diambil` : ''}${r.bookings?.sent ? ` · ${r.bookings.sent} booking terkirim` : ''}`)
        if (r.calendar_error) toast(r.calendar_error, 'error')
      }
      onChanged()
    } catch (err) { toast(err.message, 'error') } finally { setBusy('') }
  }

  const save = async (e) => {
    e.preventDefault()
    if (!code.trim()) return
    setBusy('save')
    try {
      await admin.beds24SaveCredentials(mode === 'invite' ? { invite_code: code.trim() } : { refresh_token: code.trim() })
      toast('Beds24 tersambung. Menyesuaikan room & mengambil kalender…')
      setCode(''); setEdit(false); setTest(null)
      await autoSetup()
    } catch (err) { toast(err.message, 'error') } finally { setBusy('') }
  }
  const runTest = async () => {
    setBusy('test'); setTest(null)
    try { setTest(await admin.beds24Test()) } catch (err) { toast(err.message, 'error') } finally { setBusy('') }
  }
  const toggle = async (key, value) => {
    setBusy(key)
    try { await admin.beds24Switches({ [key]: value }); toast('Disimpan'); onChanged() } catch (err) { toast(err.message, 'error') } finally { setBusy('') }
  }
  const remove = async () => {
    setBusy('delete')
    try { await admin.beds24DeleteCredentials(); toast('Token dihapus & Beds24 dimatikan'); setAskDelete(false); setTest(null); onChanged() } catch (err) { toast(err.message, 'error') } finally { setBusy('') }
  }

  return (
    <section className="card p-5">
      <h2 className="flex items-center gap-2 font-bold text-night-900"><Plug className="size-4 text-gold-700" /> Koneksi</h2>

      {c.has_token && (
        <div className="mt-3 rounded-xl bg-sand-50 p-3 text-sm">
          <p className="flex items-center gap-2 font-semibold text-night-900"><CheckCircle2 className="size-4 text-emerald-600" /> Token tersimpan <span className="font-mono text-xs text-muted">{c.token_hint}</span></p>
          <p className="mt-0.5 text-[11px] text-muted">{c.token_source === 'admin' ? `Diisi dari halaman ini${c.connected_at ? ' · ' + fmtDateTime(c.connected_at) : ''}` : 'Diisi di api/config.php'}</p>
        </div>
      )}

      {showForm && (
        <form onSubmit={save} className="mt-3 space-y-3">
          <div className="flex rounded-full bg-sand-100 p-1 text-xs font-semibold">
            {[['invite', 'Invite code'], ['refresh', 'Refresh token']].map(([kk, l]) => (
              <button key={kk} type="button" onClick={() => setMode(kk)} className={`flex-1 rounded-full px-3 py-1.5 ${mode === kk ? 'bg-night-900 text-white' : 'text-night-900'}`}>{l}</button>
            ))}
          </div>
          {mode === 'invite' ? (
            <ol className="list-decimal space-y-1 pl-4 text-[12px] leading-snug text-muted">
              <li>Login Beds24 → <b>Settings → Marketplace → API</b></li>
              <li>Klik <b>Generate invite code</b>. Centang READ: <code>bookings</code>, <code>bookings-personal</code>, <code>bookings-financial</code>, <code>inventory</code>, <code>properties</code> · WRITE: <code>bookings</code>, <code>bookings-personal</code>, <code>bookings-financial</code></li>
              <li>Salin kodenya, tempel di bawah. Kode hanya bisa dipakai sekali.</li>
            </ol>
          ) : (
            <p className="text-[12px] leading-snug text-muted">Tempel refresh token yang sudah ada (mis. dari <code>config.php</code> proyek Radha, bila akun Beds24-nya sama).</p>
          )}
          <textarea rows={3} className="field font-mono text-xs" placeholder={mode === 'invite' ? 'Tempel invite code…' : 'Tempel refresh token…'}
            value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" spellCheck={false} />
          <div className="flex flex-wrap gap-2">
            <button className="btn-primary" disabled={!!busy || !code.trim()}>
              {busy === 'save' ? <Loader2 className="size-4 animate-spin" /> : <Plug className="size-4" />} Simpan & sambungkan
            </button>
            {c.has_token && <button type="button" className="btn-ghost" onClick={() => { setEdit(false); setCode('') }}>Batal</button>}
          </div>
          <p className="text-[11px] text-muted">Token dicek ke Beds24 dulu sebelum disimpan, dan tidak pernah ditampilkan lagi utuh.</p>
        </form>
      )}

      {c.has_token && !edit && (
        <div className="mt-3 space-y-2.5">
          <Switch label="Beds24 aktif" hint="Ambil harga/kalender & kirim booking" on={c.enabled} busy={busy === 'beds24_enabled'} onChange={(v) => toggle('beds24_enabled', v)} />
          <Switch label="Booking online aktif" hint="Mati = tamu diarahkan ke WhatsApp" on={c.booking_enabled} busy={busy === 'booking_enabled'} onChange={(v) => toggle('booking_enabled', v)} />
          <div className="flex flex-wrap gap-2 pt-1">
            <button className="btn-ghost" onClick={runTest} disabled={!!busy || !c.enabled}>
              {busy === 'test' ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />} Tes koneksi
            </button>
            <button className="btn-ghost" onClick={() => setEdit(true)}>Ganti token</button>
            {c.token_source === 'admin' && (askDelete ? (
              <span className="inline-flex items-center gap-1">
                <button className="rounded-full bg-red-600 px-3 py-2 text-xs font-semibold text-white" onClick={remove} disabled={!!busy}>{busy === 'delete' ? <Loader2 className="size-3.5 animate-spin" /> : 'Yakin hapus?'}</button>
                <button className="px-2 text-xs text-muted" onClick={() => setAskDelete(false)}>Batal</button>
              </span>
            ) : <button className="btn-ghost text-red-700" onClick={() => setAskDelete(true)}>Hapus token</button>)}
          </div>
        </div>
      )}
      {!c.has_token && <p className="mt-3 text-xs text-muted">Booking online: <b>{c.booking_enabled ? 'aktif' : 'mati'}</b> · status booking yang dikirim: <b>{c.booking_status}</b></p>}

      {busy === 'auto' && <p className="mt-3 flex items-center gap-2 rounded-xl bg-sky p-3 text-xs text-night-900"><Loader2 className="size-4 animate-spin" /> Memasangkan room & mengambil harga/kalender dari Beds24…</p>}
      {choice && <ManualMatch choices={choice} busy={busy === 'auto'} onSubmit={autoSetup} onCancel={() => setChoice(null)} />}
      {test && test.properties.length > 0 && (
        <div className="mt-3 rounded-xl bg-emerald-50 p-3 text-xs text-emerald-800">
          <p className="font-semibold">Terhubung. Properti di Beds24:</p>
          {test.properties.map((p) => <p key={p.id} className="mt-1">#{p.id} {p.name} · {p.rooms.map((r) => `#${r.id} ${r.name} (${r.qty} unit)`).join(', ')}</p>)}
        </div>
      )}
      {test && test.properties.length === 0 && (
        <div className="mt-3 rounded-xl bg-gold-soft p-3 text-xs text-night-900">
          <p className="font-semibold">Token benar, tapi Beds24 tidak memberikan satu properti pun.</p>
          <p className="mt-1">Biasanya karena saat membuat invite code: izin <b>properties → READ</b> tidak dicentang, pilihan properti tidak mencakup Canggu Loft Studio, atau invite code dibuat dari akun Beds24 yang berbeda (mis. sub-akun). Buat invite code baru lalu klik <b>Ganti token</b>.</p>
        </div>
      )}
    </section>
  )
}

/** Dipakai bila pasangan room tidak bisa ditebak otomatis */
function ManualMatch({ choices, busy, onSubmit, onCancel }) {
  const [pid, setPid] = useState(choices.property_id ?? choices.properties[0]?.id ?? '')
  const [rooms, setRooms] = useState(() => Object.fromEntries(choices.local_rooms.map((r) => [r.id, choices.pairs?.[r.id] ?? ''])))
  const prop = choices.properties.find((p) => String(p.id) === String(pid))
  const ready = prop && choices.local_rooms.every((r) => rooms[r.id]) && new Set(Object.values(rooms).map(String)).size === choices.local_rooms.length
  return (
    <div className="mt-3 space-y-3 rounded-xl bg-gold-soft p-3 text-sm">
      <p className="font-semibold text-night-900">Pilih pasangan di Beds24</p>
      <label className="block"><span className="text-xs text-muted">Properti</span>
        <select className="field mt-1 py-2" value={pid} onChange={(e) => { setPid(e.target.value); setRooms((r) => Object.fromEntries(Object.keys(r).map((k) => [k, '']))) }}>
          {choices.properties.map((p) => <option key={p.id} value={p.id}>#{p.id} {p.name}</option>)}
        </select>
      </label>
      {choices.local_rooms.map((r) => (
        <label key={r.id} className="block"><span className="text-xs text-muted">{r.name} =</span>
          <select className="field mt-1 py-2" value={rooms[r.id]} onChange={(e) => setRooms((s) => ({ ...s, [r.id]: e.target.value }))}>
            <option value="">— pilih room Beds24 —</option>
            {(prop?.rooms || []).map((rt) => <option key={rt.id} value={rt.id}>#{rt.id} {rt.name} · {rt.qty} unit · maks {rt.max} tamu</option>)}
          </select>
        </label>
      ))}
      <div className="flex flex-wrap gap-2">
        <button className="btn-primary" disabled={!ready || busy} onClick={() => onSubmit({ property_id: Number(pid), rooms: Object.fromEntries(Object.entries(rooms).map(([k, v]) => [k, Number(v)])) })}>
          {busy ? <Loader2 className="size-4 animate-spin" /> : null} Simpan & ambil kalender
        </button>
        <button className="btn-ghost" onClick={onCancel}>Nanti saja</button>
      </div>
    </div>
  )
}

function Switch({ label, hint, on, busy, onChange }) {
  return (
    <button type="button" onClick={() => onChange(!on)} disabled={busy} className="flex w-full items-center justify-between gap-3 rounded-xl px-1 py-1 text-left">
      <span><span className="block text-sm font-semibold text-night-900">{label}</span><span className="text-[11px] text-muted">{hint}</span></span>
      <span className={`relative h-6 w-11 shrink-0 rounded-full transition ${on ? 'bg-emerald-500' : 'bg-night-900/20'}`}>
        {busy ? <Loader2 className="absolute left-3.5 top-1 size-4 animate-spin text-white" />
          : <span className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition-all ${on ? 'left-[22px]' : 'left-0.5'}`} />}
      </span>
    </button>
  )
}

function logText(l) {
  const s = l.summary || {}
  if (s.error) return `Gagal: ${s.error}`
  if (l.type === 'calendar') return `Harga & kalender: ${s.rooms ?? 0} loft, ${s.days ?? 0} hari (${fmtDate(s.from)} – ${fmtDate(s.to)})${s.failed?.length ? ` · gagal: ${s.failed.join(', ')}` : ''}`
  if (l.type === 'bookings') return `Booking: ${s.sent ?? 0} terkirim dari ${s.checked ?? 0}${s.failed || s.skipped ? ` · ${(s.failed || 0) + (s.skipped || 0)} gagal` : ''}`
  return 'Tipe room disinkron'
}

function Stat({ n, label, tone }) {
  return <div className="rounded-xl bg-sand-50 p-3"><b className={`block text-2xl ${tone}`}>{n}</b><span className="text-[11px] text-muted">{label}</span></div>
}

/* ------------------------------------------------------------------ Kalender */
const addMonth = (m, d) => { const [y, mo] = m.split('-').map(Number); const x = new Date(y, mo - 1 + d, 1); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}` }
const thisMonth = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` }
const WEEK = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min']

function CalendarTab() {
  const [month, setMonth] = useState(thisMonth())
  const { data, loading, error, reload } = useLoad(() => admin.beds24Calendar(month).then((r) => r.data), [month])
  const label = new Date(month + '-01T00:00:00').toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })
  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button className="btn-ghost size-10 p-0" onClick={() => setMonth(addMonth(month, -1))} aria-label="Bulan sebelumnya"><ChevronLeft className="size-4" /></button>
          <p className="min-w-40 text-center text-lg font-bold capitalize text-night-900">{label}</p>
          <button className="btn-ghost size-10 p-0" onClick={() => setMonth(addMonth(month, 1))} aria-label="Bulan berikutnya"><ChevronRight className="size-4" /></button>
          {month !== thisMonth() && <button className="text-sm font-semibold text-gold-700 hover:underline" onClick={() => setMonth(thisMonth())}>Hari ini</button>}
        </div>
        <SyncCalendarButton onDone={reload} />
      </div>
      <PriceFieldCard onSaved={reload} />
      <Legend />
      {loading && !data && <Loading />}
      {error && <LoadError error={error} onRetry={reload} />}
      {data && (
        <div className={`space-y-6 ${loading ? 'opacity-60' : ''}`}>
          {data.rooms.map((r) => <RoomMonth key={r.id} room={r} from={data.from} to={data.to} />)}
        </div>
      )}
    </div>
  )
}

/**
 * Pilih baris harga Beds24 yang dipakai website.
 * Di Beds24 (Prices → Daily Prices) tiap room bisa punya beberapa baris, mis. "OTA Price" dan "Website Price".
 * API Beds24 menamainya price1, price2, … tanpa nama, jadi admin memilih dengan mencocokkan angkanya.
 */
function PriceFieldCard({ onSaved }) {
  const toast = useToast()
  const { data, loading, error, reload } = useLoad(() => admin.beds24PriceFields().then((r) => r.data), [])
  const [busy, setBusy] = useState('')
  const save = async (field) => {
    setBusy(field)
    try {
      const r = await admin.beds24SavePriceField(field)
      toast(`Website sekarang memakai ${field === 'price1' ? 'harga baris 1' : 'harga baris ' + field.slice(5)}. Kalender diperbarui (${r.done.rooms} loft, ${r.done.days} hari).`)
      reload(); onSaved?.()
    } catch (e) { toast(e.message, 'error') } finally { setBusy('') }
  }
  if (loading && !data) return <div className="card mb-5 p-5"><Loading /></div>
  if (error) return <div className="mb-5"><LoadError error={error} onRetry={reload} /></div>
  if (!data?.fields?.length) return null
  // saran: baris dengan harga terendah (Website Price biasanya lebih murah dari OTA Price)
  const total = (f) => data.rooms.reduce((a, r) => a + (r.columns[f] || 0), 0)
  const suggest = [...data.fields].sort((a, b) => total(a) - total(b))[0]
  return (
    <section className="card mb-6 p-5">
      <h3 className="text-base font-bold text-night-900">Harga yang dipakai website</h3>
      <p className="mt-1 text-sm text-muted">
        Beds24 punya beberapa baris harga per room (Prices → Daily Prices), mis. <b>OTA Price</b> dan <b>Website Price</b>.
        Pilih kolom yang angkanya sama dengan <b>Website Price</b> di Beds24 untuk hari ini ({fmtDate(data.date)}).
      </p>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[520px] text-sm">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wide text-muted">
              <th className="py-2 pr-4 font-semibold">Room</th>
              {data.fields.map((f) => <th key={f} className="px-3 py-2 text-right font-semibold">Baris {f.slice(5)}</th>)}
            </tr>
          </thead>
          <tbody>
            {data.rooms.map((r) => (
              <tr key={r.id} className="border-t border-night-900/8">
                <td className="py-2.5 pr-4 font-semibold text-night-900">{r.name}</td>
                {data.fields.map((f) => (
                  <td key={f} className={`px-3 py-2.5 text-right tabular-nums ${f === data.field ? 'font-bold text-night-900' : 'text-muted'}`}>{rp(r.columns[f])}</td>
                ))}
              </tr>
            ))}
            <tr className="border-t border-night-900/8">
              <td className="pt-3 pr-4 text-xs text-muted">Pakai baris ini</td>
              {data.fields.map((f) => (
                <td key={f} className="px-3 pt-3 text-right">
                  {f === data.field
                    ? <Badge tone="green">Dipakai</Badge>
                    : <button className={f === suggest ? 'btn-primary h-9 px-3 text-xs' : 'btn-ghost h-9 px-3 text-xs'} disabled={!!busy} onClick={() => save(f)}>
                        {busy === f ? <Loader2 className="size-4 animate-spin" /> : 'Pakai'}{f === suggest && busy !== f ? ' (Website Price?)' : ''}
                      </button>}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  )
}

function Legend() {
  return (
    <div className="mb-5 flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted">
      <span className="flex items-center gap-1.5"><i className="size-3 rounded bg-white ring-1 ring-night-900/15" /> Tersedia (harga · unit)</span>
      <span className="flex items-center gap-1.5"><i className="size-3 rounded bg-red-50 ring-1 ring-red-200" /> Penuh / tutup</span>
      <span className="flex items-center gap-1.5"><i className="size-3 rounded bg-sand-100" /> Belum ada data</span>
      <span className="flex items-center gap-1.5"><i className="size-2 rounded-full bg-gold-500" /> Ada booking website</span>
      <span className="flex items-center gap-1.5"><b className="text-night-900">min 3</b> = minimal menginap</span>
    </div>
  )
}

function RoomMonth({ room, from, to }) {
  const first = new Date(from + 'T00:00:00')
  const lead = (first.getDay() + 6) % 7
  const daysIn = Number(to.slice(8, 10))
  const today = new Date().toISOString().slice(0, 10)
  const cells = [...Array(lead).fill(null), ...Array.from({ length: daysIn }, (_, i) => `${from.slice(0, 8)}${String(i + 1).padStart(2, '0')}`)]
  const prices = Object.values(room.days).map((d) => d.price).filter(Boolean)
  return (
    <section className="card p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-bold text-night-900">{room.name} {room.beds24_room_id ? <Badge>#{room.beds24_room_id}</Badge> : <Badge tone="red">Belum ada ID Beds24</Badge>}</h3>
        {prices.length > 0 && <p className="text-xs text-muted">Harga bulan ini: {rp(Math.min(...prices))} – {rp(Math.max(...prices))} · {room.quantity} unit</p>}
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-muted">{WEEK.map((w) => <span key={w} className="py-1">{w}</span>)}</div>
      <div className="grid grid-cols-7 gap-1">
        {cells.map((date, i) => {
          if (!date) return <span key={'x' + i} />
          const d = room.days[date]
          const web = room.web[date] || []
          const full = d && (d.closed || d.units === 0 || !d.price)
          const past = date < today
          return (
            <div key={date} title={web.map((w) => `${w.code} · ${w.guest} · ${SYNC[w.sync]?.[0] || w.sync}`).join('\n') || undefined}
              className={`relative min-h-[64px] rounded-lg p-1.5 text-left text-[11px] leading-tight ${!d ? 'bg-sand-100 text-muted' : full ? 'bg-red-50 text-red-700 ring-1 ring-red-200' : 'bg-white ring-1 ring-night-900/10'} ${past ? 'opacity-45' : ''} ${date === today ? 'ring-2 !ring-night-900' : ''}`}>
              <span className="font-bold text-night-900">{Number(date.slice(8))}</span>
              {d && (
                <>
                  <span className="mt-0.5 block font-semibold">{d.closed ? 'Tutup' : d.price ? k(d.price) : '–'}</span>
                  <span className="block text-muted">{d.units == null ? '' : `${d.units} unit`}{d.min_stay > 1 ? ` · min ${d.min_stay}` : ''}</span>
                </>
              )}
              {web.length > 0 && <span className="absolute right-1.5 top-1.5 grid min-w-4 place-items-center rounded-full bg-gold-500 px-1 text-[9px] font-bold text-white">{web.length}</span>}
            </div>
          )
        })}
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ Booking */
const FILTERS = [['todo', 'Belum terkirim'], ['failed', 'Gagal'], ['sent', 'Terkirim'], ['all', 'Semua']]

function BookingsTab() {
  const toast = useToast()
  const [filter, setFilter] = useState('todo')
  const { data, loading, error, reload } = useLoad(() => admin.beds24Bookings(filter).then((r) => r.data), [filter])
  const [busy, setBusy] = useState(null)
  const send = async (id) => {
    setBusy(id ?? 'all')
    try {
      const d = (await admin.beds24SendBookings(id)).done
      if (!d.checked) toast('Tidak ada booking yang perlu dikirim')
      else if (d.sent === d.checked) toast(d.checked === 1 ? 'Booking terkirim ke Beds24' : `${d.sent} booking terkirim ke Beds24`)
      else toast(`${d.sent} terkirim, ${d.failed + d.skipped} gagal. Lihat pesan error di daftar.`, 'error')
      reload()
    } catch (e) { toast(e.message, 'error') } finally { setBusy(null) }
  }
  const todo = (data || []).filter((b) => b.can_send).length
  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {FILTERS.map(([kk, l]) => (
            <button key={kk} onClick={() => setFilter(kk)} className={`rounded-full px-3.5 py-1.5 text-sm font-semibold ${filter === kk ? 'bg-night-900 text-white' : 'bg-white text-night-900 ring-1 ring-night-900/12'}`}>{l}</button>
          ))}
        </div>
        <button className="btn-primary" onClick={() => send()} disabled={!!busy || !todo}>
          {busy === 'all' ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />} Kirim semua yang belum ({todo})
        </button>
      </div>
      {loading && !data && <Loading />}
      {error && <LoadError error={error} onRetry={reload} />}
      {data && !data.length && <div className="card p-8 text-center text-sm text-muted">{filter === 'todo' ? 'Semua booking sudah terkirim ke Beds24.' : 'Tidak ada booking.'}</div>}
      {data && data.length > 0 && (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[860px] text-sm">
            <thead className="bg-sand-50 text-left text-xs text-muted">
              <tr><th className="px-4 py-2.5">Kode</th><th className="px-3">Tamu</th><th className="px-3">Loft</th><th className="px-3">Tanggal</th><th className="px-3">Total</th><th className="px-3">Beds24</th><th className="px-3" /></tr>
            </thead>
            <tbody>
              {data.map((b) => {
                const [label, tone] = SYNC[b.beds24_sync] || [b.beds24_sync, 'gray']
                return (
                  <tr key={b.id} className="border-t border-night-900/6 align-top">
                    <td className="px-4 py-3"><b className="text-night-900">{b.booking_code}</b><span className="block text-[11px] text-muted">{fmtDateTime(b.created_at)}</span></td>
                    <td className="px-3 py-3">{b.guest_first_name} {b.guest_last_name}<span className="block text-[11px] text-muted">{b.guest_email}</span></td>
                    <td className="px-3 py-3">{b.room}{!b.beds24_room_id && <span className="block text-[11px] text-red-600">Belum ada ID Beds24</span>}</td>
                    <td className="px-3 py-3 whitespace-nowrap">{fmtDate(b.check_in)} – {fmtDate(b.check_out)}<span className="block text-[11px] text-muted">{b.nights} malam · {b.adults + b.children} tamu</span></td>
                    <td className="px-3 py-3 whitespace-nowrap">{rp(b.total)}</td>
                    <td className="px-3 py-3">
                      <Badge tone={b.status === 'cancelled' ? 'gray' : tone}>{b.status === 'cancelled' ? 'Dibatalkan' : label}</Badge>
                      {b.beds24_booking_id && <span className="mt-1 block text-[11px] text-muted">ID {b.beds24_booking_id}</span>}
                      {b.beds24_sync !== 'sent' && b.beds24_response && <span className="mt-1 block max-w-60 text-[11px] text-red-600">{b.beds24_response}</span>}
                    </td>
                    <td className="px-3 py-3 text-right">
                      {b.can_send && (
                        <button className="btn-ghost px-3 py-1.5 text-xs" onClick={() => send(b.id)} disabled={!!busy}>
                          {busy === b.id ? <Loader2 className="size-3.5 animate-spin" /> : <Send className="size-3.5" />} {b.beds24_sync === 'failed' ? 'Kirim ulang' : 'Kirim'}
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-4 flex items-start gap-2 text-xs text-muted"><CalendarDays className="mt-0.5 size-4 shrink-0" /> Booking yang sudah terkirim tidak akan dikirim dua kali. Konfirmasi, ubah tanggal, dan pembatalan dilakukan di Beds24.</p>
    </div>
  )
}
