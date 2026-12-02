import { useMemo, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, BedDouble, ExternalLink, Images, Info, Lock, Plus, Sparkles } from 'lucide-react'
import { admin } from './adminApi'
import { Badge, Field, Loading, LoadError, PageHeader, SaveBar, useLoad, useToast } from './ui'
import PhotoManager from './PhotoManager'
import AmenityIcon, { ICON_NAMES } from '../components/AmenityIcon'
import { useAdmin } from './AdminApp'

const TABS = [
  { key: 'foto', label: 'Foto', icon: Images },
  { key: 'info', label: 'Info & deskripsi', icon: Info },
  { key: 'kamar', label: 'Room', icon: BedDouble },
  { key: 'fasilitas', label: 'Fasilitas', icon: Sparkles },
]

const PROP_FIELDS = ['name', 'type', 'area_id', 'bedrooms', 'bathrooms', 'max_guests', 'base_price', 'check_in_time', 'check_out_time',
  'address', 'latitude', 'longitude', 'short_description', 'short_description_en', 'description', 'description_en',
  'is_featured', 'is_active', 'sort_order', 'beds24_property_id']
const OWNER_PROP = ['name', 'max_guests', 'base_price', 'is_active', 'beds24_property_id']

const ROOM_FIELDS = ['name', 'name_en', 'description', 'description_en', 'bed_type', 'size_sqm', 'max_guests', 'quantity',
  'base_price', 'weekend_price', 'is_active', 'sort_order', 'beds24_room_id', 'cover_image']
const OWNER_ROOM = ['name', 'max_guests', 'quantity', 'base_price', 'weekend_price', 'is_active', 'beds24_room_id']

const pickForm = (row, fields) => Object.fromEntries(fields.map((f) => [f, row[f] ?? '']))
const diff = (a, b) => Object.fromEntries(Object.entries(a).filter(([k, v]) => String(v ?? '') !== String(b[k] ?? '')))

export default function PropertyEdit() {
  const { id } = useParams()
  const [sp, setSp] = useSearchParams()
  const tab = sp.get('tab') || 'foto'
  const { data, loading, error, reload } = useLoad(() => admin.property(id), [id])

  if (loading && !data) return <Loading />
  if (error) return <LoadError error={error} onRetry={reload} />
  const p = data.data

  return (
    <div>
      <Link to="/admin" className="mb-3 inline-flex items-center gap-1 text-sm font-medium text-muted hover:text-night-900"><ArrowLeft className="size-4" /> Semua room</Link>
      <PageHeader title={p.name} sub={<>/{p.slug} {!Number(p.is_active) && <Badge tone="red">Nonaktif</Badge>}</>}>
        <a href="/lofts" target="_blank" rel="noreferrer" className="btn-ghost"><ExternalLink className="size-4" /> Lihat di website</a>
      </PageHeader>

      <div className="mb-6 flex gap-1 overflow-x-auto rounded-full bg-white p-1 ring-1 ring-night-900/8">
        {TABS.map((t) => (
          <button key={t.key} onClick={() => setSp({ tab: t.key }, { replace: true })}
            className={`inline-flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition ${tab === t.key ? 'bg-night-900 text-white' : 'text-night-800 hover:bg-sand-100'}`}>
            <t.icon className="size-4" /> {t.label}
            {t.key === 'foto' && <span className={`rounded-full px-1.5 text-[11px] ${tab === t.key ? 'bg-white/15' : 'bg-sand-100'}`}>{p.images.length}</span>}
          </button>
        ))}
      </div>

      {tab === 'foto' && <PhotoManager propertyId={p.id} images={p.images} cover={p.cover_image} onChanged={reload} />}
      {tab === 'info' && <InfoForm key={p.updated_at} p={p} onSaved={reload} />}
      {tab === 'kamar' && <Rooms p={p} amenities={data.amenities} onSaved={reload} />}
      {tab === 'fasilitas' && <PropertyAmenities key={p.amenity_ids.join()} p={p} amenities={data.amenities} onSaved={reload} />}
    </div>
  )
}

function OwnerHint() {
  return <span className="ml-1 inline-flex items-center gap-0.5 text-[10px] font-medium text-muted"><Lock className="size-3" /> owner</span>
}

function useForm(initial) {
  const [form, setForm] = useState(initial)
  const [base, setBase] = useState(initial)
  const changes = useMemo(() => diff(form, base), [form, base])
  return {
    form, changes, dirty: Object.keys(changes).length > 0,
    set: (k) => (e) => setForm((f) => ({ ...f, [k]: e?.target ? (e.target.type === 'checkbox' ? (e.target.checked ? 1 : 0) : e.target.value) : e })),
    reset: () => setForm(base),
    commit: () => setBase(form),
  }
}

// ---------------------------------------------------------------- Info
function InfoForm({ p, onSaved }) {
  const { user } = useAdmin()
  const owner = user.role === 'owner'
  const toast = useToast()
  const f = useForm(pickForm(p, PROP_FIELDS))
  const [saving, setSaving] = useState(false)
  const lock = (k) => !owner && OWNER_PROP.includes(k)
  const L = (label, k) => <>{label}{OWNER_PROP.includes(k) && <OwnerHint />}</>

  async function save() {
    setSaving(true)
    try {
      await admin.updateProperty(p.id, f.changes)
      f.commit()
      toast('Info properti disimpan')
      onSaved()
    } catch (e) {
      toast(e.message, 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6">
      <section className="card p-5">
        <h3 className="font-bold text-night-900">Data utama</h3>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label={L('Nama properti', 'name')} className="sm:col-span-2"><input className="field" value={f.form.name} onChange={f.set('name')} disabled={lock('name')} /></Field>
          <Field label="Tipe">
            <select className="field" value={f.form.type} onChange={f.set('type')}>
              {['villa', 'suite', 'studio', 'house', 'apartment'].map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </Field>
          <Field label="Kamar tidur"><input type="number" min="0" className="field" value={f.form.bedrooms} onChange={f.set('bedrooms')} /></Field>
          <Field label="Kamar mandi"><input type="number" min="0" className="field" value={f.form.bathrooms} onChange={f.set('bathrooms')} /></Field>
          <Field label={L('Maks. tamu', 'max_guests')}><input type="number" min="1" className="field" value={f.form.max_guests} onChange={f.set('max_guests')} disabled={lock('max_guests')} /></Field>
          <Field label={L('Harga mulai / malam (Rp)', 'base_price')} hint="Cadangan bila Beds24 tidak terhubung"><input type="number" min="0" step="1000" className="field" value={f.form.base_price} onChange={f.set('base_price')} disabled={lock('base_price')} /></Field>
          <Field label="Check-in"><input className="field" placeholder="14:00" value={f.form.check_in_time} onChange={f.set('check_in_time')} /></Field>
          <Field label="Check-out"><input className="field" placeholder="12:00" value={f.form.check_out_time} onChange={f.set('check_out_time')} /></Field>
          <Field label="Urutan tampil" hint="Angka kecil tampil lebih dulu"><input type="number" className="field" value={f.form.sort_order} onChange={f.set('sort_order')} /></Field>
          <Field label={L('ID properti Beds24', 'beds24_property_id')}><input type="number" className="field" value={f.form.beds24_property_id} onChange={f.set('beds24_property_id')} disabled={lock('beds24_property_id')} /></Field>
        </div>
        <div className="mt-4 flex flex-wrap gap-6">
          <Check label="Tampil di Properti Unggulan (beranda)" checked={!!Number(f.form.is_featured)} onChange={f.set('is_featured')} />
          <Check label={<>Aktif (tampil di website){OWNER_PROP.includes('is_active') && <OwnerHint />}</>} checked={!!Number(f.form.is_active)} onChange={f.set('is_active')} disabled={lock('is_active')} />
        </div>
      </section>

      <section className="card p-5">
        <h3 className="font-bold text-night-900">Lokasi</h3>
        <div className="mt-4 grid gap-4 sm:grid-cols-4">
          <Field label="Alamat" className="sm:col-span-2"><input className="field" value={f.form.address} onChange={f.set('address')} /></Field>
          <Field label="Latitude" hint="Dari Google Maps: klik kanan → salin koordinat"><input className="field" value={f.form.latitude} onChange={f.set('latitude')} /></Field>
          <Field label="Longitude"><input className="field" value={f.form.longitude} onChange={f.set('longitude')} /></Field>
        </div>
      </section>

      <section className="card p-5">
        <h3 className="font-bold text-night-900">Deskripsi</h3>
        <p className="mt-1 text-xs text-muted">Kolom English tampil untuk tamu yang memilih EN. Bila kosong, website menampilkan teks Indonesia.</p>
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <Bilingual label="Deskripsi singkat (kartu properti)" max={300} id={f.form.short_description} en={f.form.short_description_en}
            onId={f.set('short_description')} onEn={f.set('short_description_en')} rows={2} />
          <Bilingual label="Deskripsi lengkap (halaman detail)" id={f.form.description} en={f.form.description_en}
            onId={f.set('description')} onEn={f.set('description_en')} rows={7} />
        </div>
      </section>

      <SaveBar dirty={f.dirty} saving={saving} onSave={save} onReset={f.reset} />
    </div>
  )
}

function Bilingual({ label, id, en, onId, onEn, rows, max }) {
  return (
    <div className="space-y-3 lg:col-span-2 lg:grid lg:grid-cols-2 lg:gap-4 lg:space-y-0">
      <Field label={<>{label} <Badge>ID</Badge></>} hint={max ? `${(id || '').length}/${max}` : null}>
        <textarea className="field" rows={rows} maxLength={max} value={id} onChange={onId} />
      </Field>
      <Field label={<>{label} <Badge tone="gold">EN</Badge></>} hint={max ? `${(en || '').length}/${max}` : null}>
        <textarea className="field" rows={rows} maxLength={max} value={en} onChange={onEn} />
      </Field>
    </div>
  )
}

function Check({ label, ...rest }) {
  return (
    <label className={`inline-flex items-center gap-2 text-sm ${rest.disabled ? 'opacity-60' : 'cursor-pointer'}`}>
      <input type="checkbox" className="size-4 accent-[#a87c1c]" {...rest} /> {label}
    </label>
  )
}

// ---------------------------------------------------------------- Kamar
function Rooms({ p, amenities, onSaved }) {
  const { user } = useAdmin()
  const owner = user.role === 'owner'
  const [adding, setAdding] = useState(false)
  return (
    <div className="space-y-6">
      {owner && (adding
        ? <NewRoomForm p={p} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); onSaved() }} />
        : <button className="btn-primary" onClick={() => setAdding(true)}><Plus className="size-4" /> Tambah kamar</button>)}
      {!p.rooms.length && !adding && (
        <p className="card p-6 text-sm text-muted">
          Belum ada kamar untuk properti ini.{owner ? ' Klik "Tambah kamar" di atas.' : ' Minta owner untuk menambahkan kamar.'}
        </p>
      )}
      {p.rooms.map((r) => <RoomCard key={r.id + ':' + r.amenity_ids.join() + ':' + r.cover_image} room={r} images={p.images} amenities={amenities} onSaved={onSaved} />)}
    </div>
  )
}

function NewRoomForm({ p, onClose, onSaved }) {
  const toast = useToast()
  const [f, setF] = useState({ name: '', name_en: '', bed_type: '', size_sqm: '', max_guests: 2, quantity: 1, base_price: p.base_price || '', weekend_price: '', beds24_room_id: '' })
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }))
  async function save(e) {
    e.preventDefault()
    setBusy(true)
    try {
      await admin.createRoom(p.id, f)
      toast(`Kamar "${f.name}" ditambahkan. Pilih foto & fasilitasnya di bawah.`)
      onSaved()
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }
  return (
    <form onSubmit={save} className="card space-y-4 p-5">
      <div>
        <h3 className="font-bold text-night-900">Kamar baru</h3>
        <p className="mt-1 text-xs text-muted">Setelah dibuat, foto kamar, deskripsi, dan fasilitasnya bisa diatur di kartu kamar.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nama kamar (ID)"><input required minLength={2} className="field" placeholder="mis. Deluxe Pool View" value={f.name} onChange={set('name')} /></Field>
        <Field label="Nama kamar (EN)"><input className="field" value={f.name_en} onChange={set('name_en')} /></Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
        <Field label="Tipe kasur"><input className="field" placeholder="1 King" value={f.bed_type} onChange={set('bed_type')} /></Field>
        <Field label="Luas (m²)"><input type="number" min="0" className="field" value={f.size_sqm} onChange={set('size_sqm')} /></Field>
        <Field label="Maks. tamu"><input required type="number" min="1" className="field" value={f.max_guests} onChange={set('max_guests')} /></Field>
        <Field label="Jumlah unit"><input required type="number" min="1" className="field" value={f.quantity} onChange={set('quantity')} /></Field>
        <Field label="Harga (Rp)"><input required type="number" min="1000" step="1000" className="field" value={f.base_price} onChange={set('base_price')} /></Field>
        <Field label="Akhir pekan" hint="Opsional"><input type="number" min="0" step="1000" className="field" value={f.weekend_price} onChange={set('weekend_price')} /></Field>
      </div>
      <Field label="ID kamar Beds24" hint={p.beds24_property_id ? "Isi bila kamar ini ada di Beds24. Tanpa ID, Sinkron Beds24 bisa menonaktifkannya kalau namanya tidak sama dengan kamar di Beds24." : "Opsional, bisa diisi nanti"} className="sm:w-96"><input type="number" className="field" value={f.beds24_room_id} onChange={set('beds24_room_id')} /></Field>
      <div className="flex gap-2">
        <button className="btn-primary" disabled={busy}><Plus className="size-4" /> Tambah kamar</button>
        <button type="button" className="btn-ghost" onClick={onClose} disabled={busy}>Batal</button>
      </div>
    </form>
  )
}

export function RoomCard({ room, images, amenities, onSaved }) {
  const { user } = useAdmin()
  const owner = user.role === 'owner'
  const toast = useToast()
  const f = useForm({ ...pickForm(room, ROOM_FIELDS), amenity_ids: room.amenity_ids.slice().sort().join(',') })
  const [saving, setSaving] = useState(false)
  const [pick, setPick] = useState(false)
  const lock = (k) => !owner && OWNER_ROOM.includes(k)
  const L = (label, k) => <>{label}{OWNER_ROOM.includes(k) && <OwnerHint />}</>
  const ids = f.form.amenity_ids ? f.form.amenity_ids.split(',').map(Number) : []
  const toggle = (aid) => f.set('amenity_ids')((ids.includes(aid) ? ids.filter((x) => x !== aid) : [...ids, aid]).sort().join(','))
  const coverImg = images.find((i) => i.url === f.form.cover_image)

  async function save() {
    setSaving(true)
    try {
      const { amenity_ids, ...rest } = f.changes
      await admin.updateRoom(room.id, { ...rest, ...(amenity_ids !== undefined ? { amenity_ids: ids } : {}) })
      f.commit()
      toast(`Room "${room.name}" disimpan`)
      onSaved()
    } catch (e) {
      toast(e.message, 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="card overflow-hidden">
      <div className="grid gap-5 p-5 lg:grid-cols-[220px_1fr]">
        <div>
          <span className="label">Foto sampul room</span>
          <button type="button" onClick={() => setPick((v) => !v)} className="relative block aspect-[4/3] w-full overflow-hidden rounded-xl bg-sand-100 ring-1 ring-night-900/8 hover:ring-gold-600">
            {coverImg || f.form.cover_image
              ? <img src={coverImg?.thumb_url || f.form.cover_image} alt="" className="h-full w-full object-cover" />
              : <span className="grid h-full place-items-center px-3 text-center text-xs text-muted">Belum ada foto. Klik untuk memilih dari foto yang sudah di-upload.</span>}
            <span className="absolute bottom-2 right-2 rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-semibold text-night-900">Ganti</span>
          </button>
          {pick && (
            <div className="mt-2 grid max-h-56 grid-cols-3 gap-1.5 overflow-y-auto rounded-xl bg-sand-50 p-1.5">
              {images.length === 0 && <p className="col-span-3 p-2 text-xs text-muted">Upload foto dulu di bagian Foto.</p>}
              {images.map((im) => (
                <button key={im.id} type="button" onClick={() => { f.set('cover_image')(im.url); setPick(false) }}
                  className={`aspect-square overflow-hidden rounded-lg ring-2 ${im.url === f.form.cover_image ? 'ring-gold-500' : 'ring-transparent hover:ring-night-900/30'}`}>
                  <img src={im.thumb_url || im.url} alt="" className="h-full w-full object-cover" loading="lazy" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={L('Nama room (ID)', 'name')}><input className="field" value={f.form.name} onChange={f.set('name')} disabled={lock('name')} /></Field>
            <Field label="Nama room (EN)"><input className="field" value={f.form.name_en} onChange={f.set('name_en')} /></Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
            <Field label="Tipe kasur"><input className="field" placeholder="1 King" value={f.form.bed_type} onChange={f.set('bed_type')} /></Field>
            <Field label="Luas (m²)"><input type="number" className="field" value={f.form.size_sqm} onChange={f.set('size_sqm')} /></Field>
            <Field label={L('Maks. tamu', 'max_guests')}><input type="number" min="1" className="field" value={f.form.max_guests} onChange={f.set('max_guests')} disabled={lock('max_guests')} /></Field>
            <Field label={L('Jumlah unit', 'quantity')}><input type="number" min="0" className="field" value={f.form.quantity} onChange={f.set('quantity')} disabled={lock('quantity')} /></Field>
            <Field label={L('Harga (Rp)', 'base_price')}><input type="number" step="1000" className="field" value={f.form.base_price} onChange={f.set('base_price')} disabled={lock('base_price')} /></Field>
            <Field label={L('Akhir pekan', 'weekend_price')}><input type="number" step="1000" className="field" value={f.form.weekend_price} onChange={f.set('weekend_price')} disabled={lock('weekend_price')} /></Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={<>Deskripsi <Badge>ID</Badge></>}><textarea rows={3} className="field" value={f.form.description} onChange={f.set('description')} /></Field>
            <Field label={<>Deskripsi <Badge tone="gold">EN</Badge></>}><textarea rows={3} className="field" value={f.form.description_en} onChange={f.set('description_en')} /></Field>
          </div>
          <div>
            <span className="label">Fasilitas room (tampil di website untuk room ini)</span>
            <AmenityChips amenities={amenities.filter((a) => a.category === 'room')} selected={ids} onToggle={toggle} />
          </div>
          <div className="flex flex-wrap items-end gap-4">
            <Field label={L('ID room Beds24', 'beds24_room_id')} className="w-44"><input type="number" className="field" value={f.form.beds24_room_id} onChange={f.set('beds24_room_id')} disabled={lock('beds24_room_id')} /></Field>
            <Check label={<>Aktif<OwnerHint /></>} checked={!!Number(f.form.is_active)} onChange={f.set('is_active')} disabled={lock('is_active')} />
          </div>
        </div>
      </div>
      {f.dirty && (
        <div className="flex justify-end gap-2 border-t border-night-900/8 bg-gold-soft/60 px-5 py-3">
          <button className="btn-ghost" onClick={f.reset} disabled={saving}>Batal</button>
          <button className="btn-primary" onClick={save} disabled={saving}>Simpan room</button>
        </div>
      )}
    </section>
  )
}

function AmenityChips({ amenities, selected, onToggle }) {
  return (
    <div className="flex flex-wrap gap-2">
      {amenities.map((a) => {
        const on = selected.includes(Number(a.id))
        return (
          <button key={a.id} type="button" onClick={() => onToggle(Number(a.id))}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition ${on ? 'border-night-900 bg-night-900 text-white' : 'border-night-900/15 bg-white text-night-800 hover:border-night-900/40'}`}>
            <AmenityIcon name={a.icon} className="size-3.5" /> {a.name}
          </button>
        )
      })}
    </div>
  )
}

// ---------------------------------------------------------------- Fasilitas properti
function PropertyAmenities({ p, amenities, onSaved }) {
  const toast = useToast()
  const [sel, setSel] = useState(p.amenity_ids)
  const [saving, setSaving] = useState(false)
  const dirty = sel.slice().sort().join() !== p.amenity_ids.slice().sort().join()
  const toggle = (id) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]))

  async function save() {
    setSaving(true)
    try {
      await admin.updateProperty(p.id, { amenity_ids: sel })
      toast('Fasilitas properti disimpan')
      onSaved()
    } catch (e) {
      toast(e.message, 'error')
    } finally {
      setSaving(false)
    }
  }

  const groups = [['property', 'Fasilitas properti'], ['service', 'Layanan'], ['room', 'Fasilitas kamar (biasanya diatur per kamar)']]
  return (
    <div className="space-y-6">
      {groups.map(([cat, title]) => (
        <section key={cat} className="card p-5">
          <h3 className="mb-3 font-bold text-night-900">{title}</h3>
          <AmenityChips amenities={amenities.filter((a) => a.category === cat)} selected={sel} onToggle={toggle} />
        </section>
      ))}
      <NewAmenity onSaved={onSaved} />
      <SaveBar dirty={dirty} saving={saving} onSave={save} onReset={() => setSel(p.amenity_ids)} />
    </div>
  )
}

function NewAmenity({ onSaved }) {
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [a, setA] = useState({ name: '', name_en: '', icon: 'check', category: 'room' })
  const set = (k) => (e) => setA((s) => ({ ...s, [k]: e.target ? e.target.value : e }))
  async function save(e) {
    e.preventDefault()
    try {
      await admin.saveAmenity(a)
      toast('Fasilitas baru ditambahkan')
      setA({ name: '', name_en: '', icon: 'check', category: a.category })
      setOpen(false)
      onSaved()
    } catch (err) {
      toast(err.message, 'error')
    }
  }
  if (!open) return <button className="btn-ghost" onClick={() => setOpen(true)}><Plus className="size-4" /> Fasilitas baru</button>
  return (
    <form onSubmit={save} className="card space-y-4 p-5">
      <h3 className="font-bold text-night-900">Fasilitas baru</h3>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Nama (ID)"><input required className="field" value={a.name} onChange={set('name')} /></Field>
        <Field label="Nama (EN)"><input className="field" value={a.name_en} onChange={set('name_en')} /></Field>
        <Field label="Jenis">
          <select className="field" value={a.category} onChange={set('category')}>
            <option value="room">Fasilitas kamar</option><option value="property">Fasilitas properti</option><option value="service">Layanan</option>
          </select>
        </Field>
      </div>
      <div>
        <span className="label">Ikon</span>
        <div className="flex flex-wrap gap-1.5">
          {ICON_NAMES.map((n) => (
            <button key={n} type="button" title={n} onClick={() => set('icon')(n)}
              className={`grid size-9 place-items-center rounded-lg border ${a.icon === n ? 'border-night-900 bg-night-900 text-white' : 'border-night-900/10 bg-white hover:border-night-900/40'}`}>
              <AmenityIcon name={n} />
            </button>
          ))}
        </div>
      </div>
      <div className="flex gap-2"><button className="btn-primary">Tambah</button><button type="button" className="btn-ghost" onClick={() => setOpen(false)}>Batal</button></div>
    </form>
  )
}
