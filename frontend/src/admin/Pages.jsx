import { useState } from 'react'
import { Mail, Pencil, Plus } from 'lucide-react'
import { admin } from './adminApi'
import { Badge, Field, fmtDateTime, Loading, LoadError, PageHeader, useLoad, useToast } from './ui'
import { useAdmin } from './AdminApp'
// Admin selalu berbahasa Indonesia, tidak ikut pilihan bahasa tamu
const rupiah = (n) => (n == null ? '-' : 'Rp' + Number(n).toLocaleString('id-ID'))
const tgl = (d) => new Date(d + 'T00:00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })
const periode = (a, b) => (!a && !b ? 'Tanpa batas waktu' : !a ? `s/d ${tgl(b)}` : !b ? `Mulai ${tgl(a)}` : `${tgl(a)} – ${tgl(b)}`)

// ---------------------------------------------------------------- Promo
const EMPTY_PROMO = { title: '', title_en: '', description: '', description_en: '', code: '', discount_type: 'percent', discount_value: 10, property_id: '', min_nights: 1, start_date: '', end_date: '', is_featured: 0, is_active: 1 }

export function Promotions() {
  const { user } = useAdmin()
  const owner = user.role === 'owner'
  const { data, loading, error, reload } = useLoad(() => admin.promotions())
  const [edit, setEdit] = useState(null)
  if (loading) return <Loading />
  if (error) return <LoadError error={error} onRetry={reload} />
  const today = new Date().toISOString().slice(0, 10)
  const state = (p) => !Number(p.is_active) ? ['Nonaktif', 'gray'] : p.end_date && p.end_date < today ? ['Berakhir', 'red'] : p.start_date && p.start_date > today ? ['Terjadwal', 'gold'] : ['Berjalan', 'green']

  return (
    <div>
      <PageHeader title="Promo" sub={owner ? 'Promo tampil di website & dihitung otomatis saat booking.' : 'Hanya owner yang bisa membuat & mengubah promo.'}>
        {owner && !edit && <button className="btn-primary" onClick={() => setEdit(EMPTY_PROMO)}><Plus className="size-4" /> Promo baru</button>}
      </PageHeader>
      {edit && <PromoForm promo={edit} properties={data.properties} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload() }} />}
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="bg-sand-50 text-left text-xs font-semibold text-muted">
            <tr><th className="p-3">Promo</th><th className="p-3">Kode</th><th className="p-3">Diskon</th><th className="p-3">Berlaku</th><th className="p-3">Status</th><th className="p-3" /></tr>
          </thead>
          <tbody className="divide-y divide-night-900/5">
            {data.data.map((p) => {
              const [label, tone] = state(p)
              return (
                <tr key={p.id}>
                  <td className="p-3"><p className="font-semibold text-night-900">{p.title}</p><p className="text-xs text-muted">{p.property_name || 'Semua properti'} · min {p.min_nights} malam</p></td>
                  <td className="p-3">{p.code ? <code className="rounded bg-sand-100 px-1.5 py-0.5 text-xs font-bold">{p.code}</code> : <span className="text-xs text-muted">otomatis</span>}</td>
                  <td className="p-3 font-semibold">{p.discount_type === 'percent' ? `${p.discount_value}%` : rupiah(p.discount_value)}</td>
                  <td className="p-3 text-xs text-muted">{periode(p.start_date, p.end_date)}</td>
                  <td className="p-3"><Badge tone={tone}>{label}</Badge></td>
                  <td className="p-3 text-right">{owner && <button className="rounded-full p-2 hover:bg-sand-100" title="Ubah" onClick={() => { setEdit({ ...EMPTY_PROMO, ...p }); window.scrollTo(0, 0) }}><Pencil className="size-4" /></button>}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function PromoForm({ promo, properties, onClose, onSaved }) {
  const toast = useToast()
  const [f, setF] = useState(Object.fromEntries(Object.keys(EMPTY_PROMO).concat(promo.id ? ['id'] : []).map((k) => [k, promo[k] ?? ''])))
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.type === 'checkbox' ? (e.target.checked ? 1 : 0) : e.target.value }))
  async function save(e) {
    e.preventDefault()
    setBusy(true)
    try { await admin.savePromotion(f); toast('Promo disimpan'); onSaved() } catch (err) { toast(err.message, 'error') } finally { setBusy(false) }
  }
  return (
    <form onSubmit={save} className="card mb-6 space-y-4 p-5">
      <h3 className="font-bold text-night-900">{f.id ? 'Ubah promo' : 'Promo baru'}</h3>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Judul (ID)"><input required className="field" value={f.title} onChange={set('title')} /></Field>
        <Field label="Judul (EN)"><input className="field" value={f.title_en} onChange={set('title_en')} /></Field>
        <Field label="Keterangan (ID)"><textarea rows={2} className="field" value={f.description} onChange={set('description')} /></Field>
        <Field label="Keterangan (EN)"><textarea rows={2} className="field" value={f.description_en} onChange={set('description_en')} /></Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
        <Field label="Kode" hint="Kosong = otomatis"><input className="field uppercase" value={f.code} onChange={set('code')} /></Field>
        <Field label="Jenis"><select className="field" value={f.discount_type} onChange={set('discount_type')}><option value="percent">Persen</option><option value="fixed">Nominal (Rp)</option></select></Field>
        <Field label={f.discount_type === 'percent' ? 'Diskon (%)' : 'Diskon (Rp)'}><input required type="number" min="1" max={f.discount_type === 'percent' ? 50 : undefined} className="field" value={f.discount_value} onChange={set('discount_value')} /></Field>
        <Field label="Min. malam"><input type="number" min="1" className="field" value={f.min_nights} onChange={set('min_nights')} /></Field>
        <Field label="Mulai"><input type="date" className="field" value={f.start_date} onChange={set('start_date')} /></Field>
        <Field label="Selesai"><input type="date" className="field" value={f.end_date} onChange={set('end_date')} /></Field>
      </div>
      <div className="flex flex-wrap items-end gap-5">
        <Field label="Berlaku untuk" className="w-64">
          <select className="field" value={f.property_id} onChange={set('property_id')}>
            <option value="">Semua properti</option>
            {properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </Field>
        <label className="inline-flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-[#a87c1c]" checked={!!Number(f.is_active)} onChange={set('is_active')} /> Aktif</label>
        <label className="inline-flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-[#a87c1c]" checked={!!Number(f.is_featured)} onChange={set('is_featured')} /> Tampil di beranda</label>
      </div>
      <div className="flex gap-2"><button className="btn-primary" disabled={busy}>Simpan promo</button><button type="button" className="btn-ghost" onClick={onClose}>Batal</button></div>
    </form>
  )
}

// ---------------------------------------------------------------- Booking
export function Bookings() {
  const [cancel, setCancel] = useState(false)
  const { data, loading, error, reload } = useLoad(() => admin.bookings({ cancel: cancel ? 1 : '' }), [cancel])
  const sync = { sent: ['Masuk Beds24', 'green'], failed: ['Gagal ke Beds24', 'red'], pending: ['Menunggu', 'gold'], skipped: ['Tanpa Beds24', 'gray'] }
  return (
    <div>
      <PageHeader title="Booking masuk" sub="Hanya untuk dilihat. Konfirmasi, ubah, dan pembatalan dilakukan di Beds24.">
        <div className="flex rounded-full bg-white p-1 ring-1 ring-night-900/8">
          {[[false, 'Semua'], [true, 'Minta dibatalkan']].map(([v, l]) => (
            <button key={l} onClick={() => setCancel(v)} className={`rounded-full px-4 py-1.5 text-sm font-semibold ${cancel === v ? 'bg-night-900 text-white' : 'text-night-800'}`}>{l}</button>
          ))}
        </div>
      </PageHeader>
      {loading ? <Loading /> : error ? <LoadError error={error} onRetry={reload} /> : data.data.length === 0 ? (
        <p className="card p-8 text-center text-sm text-muted">Belum ada booking.</p>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[860px] text-sm">
            <thead className="bg-sand-50 text-left text-xs font-semibold text-muted">
              <tr><th className="p-3">Kode</th><th className="p-3">Tamu</th><th className="p-3">Properti / kamar</th><th className="p-3">Tanggal</th><th className="p-3">Total</th><th className="p-3">Beds24</th></tr>
            </thead>
            <tbody className="divide-y divide-night-900/5 align-top">
              {data.data.map((b) => {
                const [sl, st] = sync[b.beds24_sync] || [b.beds24_sync || '–', 'gray']
                return (
                  <tr key={b.id} className={b.cancel_requested_at ? 'bg-red-50/50' : ''}>
                    <td className="p-3"><code className="font-bold">{b.booking_code}</code><p className="mt-1 text-[11px] text-muted">{fmtDateTime(b.created_at)}</p></td>
                    <td className="p-3">
                      <p className="font-semibold text-night-900">{b.guest_first_name} {b.guest_last_name} <span className="text-[10px] uppercase text-muted">{b.lang}</span></p>
                      <p className="text-xs text-muted">{b.guest_email}<br />{b.guest_phone}</p>
                      {b.special_request && <p className="mt-1 text-xs italic text-night-800">“{b.special_request}”</p>}
                      {b.cancel_requested_at && <p className="mt-2 rounded-lg bg-red-100 px-2 py-1 text-xs text-red-800"><b>Minta batal</b> {fmtDateTime(b.cancel_requested_at)}{b.cancel_reason ? `: ${b.cancel_reason}` : ''}</p>}
                    </td>
                    <td className="p-3"><p className="font-medium">{b.property}</p><p className="text-xs text-muted">{b.room}</p></td>
                    <td className="p-3 text-xs">{b.check_in} → {b.check_out}<br /><span className="text-muted">{b.nights} malam · {b.adults} dewasa{Number(b.children) ? ` · ${b.children} anak` : ''}</span></td>
                    <td className="p-3 font-semibold">{rupiah(b.total)}<p className="mt-1"><Badge>{b.status}</Badge></p></td>
                    <td className="p-3"><Badge tone={st}>{sl}</Badge>{b.beds24_booking_id && <p className="mt-1 text-[11px] text-muted">#{b.beds24_booking_id}</p>}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------- Pesan
export function Messages() {
  const { data, loading, error, reload, setData } = useLoad(() => admin.messages())
  if (loading) return <Loading />
  if (error) return <LoadError error={error} onRetry={reload} />
  const unread = data.data.filter((m) => !Number(m.is_read)).length
  async function read(m) {
    await admin.readMessage(m.id).catch(() => {})
    setData((d) => ({ ...d, data: d.data.map((x) => (x.id === m.id ? { ...x, is_read: 1 } : x)) }))
  }
  return (
    <div>
      <PageHeader title="Pesan kontak" sub={`${data.data.length} pesan · ${unread} belum dibaca`} />
      {data.data.length === 0 ? <p className="card p-8 text-center text-sm text-muted">Belum ada pesan.</p> : (
        <ul className="space-y-3">
          {data.data.map((m) => (
            <li key={m.id} className={`card p-4 ${Number(m.is_read) ? 'opacity-75' : 'ring-2 ring-gold-500/40'}`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-night-900">{m.name} {!Number(m.is_read) && <Badge tone="gold">Baru</Badge>}</p>
                  <p className="text-xs text-muted">{m.email}{m.phone ? ` · ${m.phone}` : ''} · {fmtDateTime(m.created_at)}</p>
                </div>
                <div className="flex gap-2">
                  <a className="btn-ghost !px-3 !py-1.5 text-xs" href={`mailto:${m.email}`}><Mail className="size-3.5" /> Balas</a>
                  {!Number(m.is_read) && <button className="btn-ghost !px-3 !py-1.5 text-xs" onClick={() => read(m)}>Tandai dibaca</button>}
                </div>
              </div>
              <p className="mt-3 whitespace-pre-line text-sm text-night-800">{m.message}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

// ---------------------------------------------------------------- Akun staf (owner)
export function StaffUsers() {
  const { user } = useAdmin()
  const { data, loading, error, reload } = useLoad(() => admin.users())
  const [edit, setEdit] = useState(null)
  if (loading) return <Loading />
  if (error) return <LoadError error={error} onRetry={reload} />
  return (
    <div>
      <PageHeader title="Akun staf" sub="Editor: foto, teks, fasilitas, area. Owner: semua, termasuk harga, promo & akun staf.">
        {!edit && <button className="btn-primary" onClick={() => setEdit({ name: '', email: '', role: 'editor', is_active: 1, password: '' })}><Plus className="size-4" /> Tambah staf</button>}
      </PageHeader>
      {edit && <UserForm u={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload() }} />}
      <div className="card divide-y divide-night-900/5">
        {data.data.map((u) => (
          <div key={u.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <p className="font-semibold text-night-900">{u.name} {Number(u.id) === user.id && <span className="text-xs text-muted">(Anda)</span>}</p>
              <p className="text-xs text-muted">{u.email} · login terakhir {fmtDateTime(u.last_login_at)}</p>
            </div>
            <div className="flex items-center gap-2">
              <Badge tone={u.role === 'owner' ? 'dark' : 'gray'}>{u.role}</Badge>
              {!Number(u.is_active) && <Badge tone="red">Nonaktif</Badge>}
              <button className="rounded-full p-2 hover:bg-sand-100" title="Ubah" onClick={() => setEdit({ ...u, password: '' })}><Pencil className="size-4" /></button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function UserForm({ u, onClose, onSaved }) {
  const toast = useToast()
  const [f, setF] = useState(u)
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.type === 'checkbox' ? (e.target.checked ? 1 : 0) : e.target.value }))
  async function save(e) {
    e.preventDefault()
    setBusy(true)
    try { await admin.saveUser(f); toast('Akun staf disimpan'); onSaved() } catch (err) { toast(err.message, 'error') } finally { setBusy(false) }
  }
  return (
    <form onSubmit={save} className="card mb-6 space-y-4 p-5">
      <h3 className="font-bold text-night-900">{f.id ? `Ubah akun ${u.name}` : 'Staf baru'}</h3>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Nama"><input required className="field" value={f.name} onChange={set('name')} /></Field>
        <Field label="Email"><input required type="email" className="field" value={f.email} onChange={set('email')} disabled={!!f.id} /></Field>
        <Field label="Peran"><select className="field" value={f.role} onChange={set('role')}><option value="editor">Editor (konten)</option><option value="owner">Owner (semua)</option></select></Field>
        <Field label={f.id ? 'Password baru (opsional)' : 'Password'} hint="Minimal 10 karakter. Berikan ke staf secara langsung, jangan lewat grup chat.">
          <input type="password" required={!f.id} minLength={10} className="field" value={f.password} onChange={set('password')} autoComplete="new-password" />
        </Field>
      </div>
      <label className="inline-flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-[#a87c1c]" checked={!!Number(f.is_active)} onChange={set('is_active')} /> Aktif (bisa login)</label>
      <div className="flex gap-2"><button className="btn-primary" disabled={busy}>Simpan</button><button type="button" className="btn-ghost" onClick={onClose}>Batal</button></div>
    </form>
  )
}

// ---------------------------------------------------------------- Catatan perubahan (owner)
const ACTIONS = {
  'auth.login': 'Login', 'auth.setup': 'Membuat akun owner', 'auth.password': 'Ganti password',
  'photo.upload': 'Upload foto', 'photo.delete': 'Hapus foto', 'photo.order': 'Ubah urutan foto', 'photo.cover': 'Ganti foto sampul', 'photo.caption': 'Ubah keterangan foto',
  'property.update': 'Ubah properti', 'room.update': 'Ubah kamar', 'area.update': 'Ubah area', 'area.photo': 'Ganti foto area',
  'amenity.save': 'Simpan fasilitas', 'promotion.save': 'Simpan promo', 'user.save': 'Simpan akun staf',
}
export function AuditLog() {
  const { data, loading, error, reload } = useLoad(() => admin.audit())
  if (loading) return <Loading />
  if (error) return <LoadError error={error} onRetry={reload} />
  return (
    <div>
      <PageHeader title="Catatan perubahan" sub="300 aktivitas terakhir di admin website" />
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="bg-sand-50 text-left text-xs font-semibold text-muted"><tr><th className="p-3">Waktu</th><th className="p-3">Staf</th><th className="p-3">Aktivitas</th><th className="p-3">Detail</th></tr></thead>
          <tbody className="divide-y divide-night-900/5">
            {data.data.map((r) => {
              let d = ''
              try { const j = JSON.parse(r.details || 'null'); d = j?.fields ? j.fields.join(', ') : j?.count ? `${j.count} foto` : '' } catch { /* abaikan */ }
              return (
                <tr key={r.id}>
                  <td className="whitespace-nowrap p-3 text-xs text-muted">{fmtDateTime(r.created_at)}</td>
                  <td className="p-3 font-medium">{r.user_name}</td>
                  <td className="p-3">{ACTIONS[r.action] || r.action} <span className="text-xs text-muted">{r.entity} #{r.entity_id}</span></td>
                  <td className="p-3 text-xs text-muted">{d}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- Password saya
export function Account() {
  const toast = useToast()
  const [f, setF] = useState({ current: '', new: '', again: '' })
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }))
  async function save(e) {
    e.preventDefault()
    if (f.new !== f.again) return toast('Password baru dan ulangi password tidak sama.', 'error')
    setBusy(true)
    try { await admin.changePassword({ current: f.current, new: f.new }); toast('Password diganti'); setF({ current: '', new: '', again: '' }) } catch (err) { toast(err.message, 'error') } finally { setBusy(false) }
  }
  return (
    <div className="max-w-md">
      <PageHeader title="Password saya" />
      <form onSubmit={save} className="card space-y-4 p-5">
        <Field label="Password sekarang"><input required type="password" className="field" value={f.current} onChange={set('current')} autoComplete="current-password" /></Field>
        <Field label="Password baru" hint="Minimal 10 karakter"><input required minLength={10} type="password" className="field" value={f.new} onChange={set('new')} autoComplete="new-password" /></Field>
        <Field label="Ulangi password baru"><input required type="password" className="field" value={f.again} onChange={set('again')} autoComplete="new-password" /></Field>
        <button className="btn-primary" disabled={busy}>Ganti password</button>
      </form>
    </div>
  )
}
