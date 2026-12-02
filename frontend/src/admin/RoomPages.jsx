import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, BedDouble, Camera, ChevronRight, ExternalLink, ImageOff, Images, Info, Sparkles, Users } from 'lucide-react'
import { admin } from './adminApi'
import { Badge, Loading, LoadError, PageHeader, useLoad } from './ui'
import PhotoManager from './PhotoManager'
import { RoomCard } from './PropertyEdit'

/**
 * Canggu Loft Studio hanya punya 1 properti dengan 2 tipe room,
 * jadi halaman utama admin langsung menampilkan daftar room.
 * Info properti (deskripsi, jam check-in, fasilitas umum) tetap bisa dibuka lewat kartu "Info properti".
 */
const rupiah = (n) => (n == null || n === '' ? '-' : 'Rp' + Number(n).toLocaleString('id-ID'))

/** Ambil properti pertama beserta room & fotonya */
function useMainProperty() {
  return useLoad(async () => {
    const list = (await admin.properties()).data
    const main = list.find((p) => Number(p.is_active)) || list[0]
    if (!main) throw new Error('Belum ada properti di database. Import database/schema.sql dulu.')
    return admin.property(main.id)
  })
}

export function RoomList() {
  const { data, loading, error, reload } = useMainProperty()
  if (loading && !data) return <Loading />
  if (error) return <LoadError error={error} onRetry={reload} />
  const p = data.data
  const noPhoto = p.rooms.filter((r) => !r.cover_image).length

  return (
    <div>
      <PageHeader title="Room & foto" sub={`${p.name} · ${p.rooms.length} tipe room${noPhoto ? ` · ${noPhoto} belum punya foto sampul` : ''}`}>
        <a href="/lofts" target="_blank" rel="noreferrer" className="btn-ghost"><ExternalLink className="size-4" /> Lihat di website</a>
      </PageHeader>

      <ul className="grid gap-5 md:grid-cols-2">
        {p.rooms.map((r) => {
          const cover = p.images.find((i) => i.url === r.cover_image)
          return (
            <li key={r.id}>
              <Link to={`/admin/room/${r.id}`} className="card group block overflow-hidden transition hover:-translate-y-0.5 hover:shadow-lg">
                <div className="relative aspect-[16/9] bg-sand-100">
                  {r.cover_image
                    ? <img src={cover?.thumb_url || r.cover_image} alt="" className="h-full w-full object-cover" loading="lazy" />
                    : <span className="grid h-full place-items-center text-muted"><ImageOff className="size-7" /></span>}
                  <div className="absolute left-3 top-3 flex gap-1.5">
                    {!Number(r.is_active) && <Badge tone="red">Nonaktif</Badge>}
                    {r.beds24_room_id ? <Badge>Beds24 #{r.beds24_room_id}</Badge> : <Badge tone="red">Belum ada ID Beds24</Badge>}
                  </div>
                  {!r.cover_image && (
                    <span className="absolute bottom-3 right-3 inline-flex items-center gap-1 rounded-full bg-red-600 px-2.5 py-1 text-xs font-bold text-white">
                      <Camera className="size-3.5" /> Belum ada foto sampul
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between gap-3 p-5">
                  <div className="min-w-0">
                    <p className="truncate text-lg font-bold text-night-900">{r.name}</p>
                    <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
                      <span><b className="text-night-900">{rupiah(r.base_price)}</b> / malam</span>
                      <span className="flex items-center gap-1"><BedDouble className="size-4" /> {r.quantity} unit</span>
                      <span className="flex items-center gap-1"><Users className="size-4" /> maks. {r.max_guests} tamu</span>
                      {r.size_sqm ? <span>{r.size_sqm} m²</span> : null}
                    </p>
                  </div>
                  <ChevronRight className="size-5 shrink-0 text-muted transition group-hover:translate-x-0.5 group-hover:text-night-900" />
                </div>
              </Link>
            </li>
          )
        })}
      </ul>

      <section className="card mt-8 p-5">
        <h2 className="font-bold text-night-900">Info properti</h2>
        <p className="mt-1 text-sm text-muted">Berlaku untuk semua room: semua foto, deskripsi, alamat, jam check-in/out, dan fasilitas umum (kolam, taman, parkir).</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link to={`/admin/properti/${p.id}?tab=foto`} className="btn-ghost"><Images className="size-4" /> Semua foto ({p.images.length})</Link>
          <Link to={`/admin/properti/${p.id}?tab=info`} className="btn-ghost"><Info className="size-4" /> Info & deskripsi</Link>
          <Link to={`/admin/properti/${p.id}?tab=fasilitas`} className="btn-ghost"><Sparkles className="size-4" /> Fasilitas umum</Link>
        </div>
      </section>
    </div>
  )
}

export function RoomEdit() {
  const { id } = useParams()
  const { data, loading, error, reload } = useMainProperty()
  if (loading && !data) return <Loading />
  if (error) return <LoadError error={error} onRetry={reload} />
  const p = data.data
  const room = p.rooms.find((r) => String(r.id) === String(id))
  if (!room) return <LoadError error={{ message: 'Room tidak ditemukan.' }} />
  const others = p.rooms.filter((r) => r.id !== room.id)

  return (
    <div>
      <Link to="/admin" className="mb-3 inline-flex items-center gap-1 text-sm font-medium text-muted hover:text-night-900"><ArrowLeft className="size-4" /> Semua room</Link>
      <PageHeader title={room.name} sub={<>{p.name} {!Number(room.is_active) && <Badge tone="red">Nonaktif</Badge>}</>}>
        {others.map((o) => <Link key={o.id} to={`/admin/room/${o.id}`} className="btn-ghost">{o.name} <ChevronRight className="size-4" /></Link>)}
      </PageHeader>

      <RoomCard key={room.id + ':' + room.amenity_ids.join() + ':' + room.cover_image} room={room} images={p.images} amenities={data.amenities} onSaved={reload} />

      <section className="mt-8">
        <h2 className="text-lg font-bold text-night-900">Foto room ini</h2>
        <p className="mb-4 mt-1 text-sm text-muted">
          Foto di sini tampil di bagian <b>"Pilih loft Anda"</b> di beranda dan di halaman Loft, khusus untuk <b>{room.name}</b>.
          Urutan: foto bintang (utama) = foto besar, lalu 2 foto berikutnya = foto kecil di kanan.
          Upload 3 foto supaya kolase terisi penuh (1–2 foto juga bisa, tampilan menyesuaikan).
        </p>
        <PhotoManager
          key={room.id}
          propertyId={p.id}
          roomId={room.id}
          images={p.images.filter((im) => im.room_id === room.id)}
          cover={room.cover_image}
          onCover={(ph) => admin.updateRoom(room.id, { cover_image: ph.url })}
          onChanged={reload}
        />
        <p className="mt-6 text-sm text-muted">
          Foto umum (kolam, taman, eksterior) ada di <Link to={`/admin/properti/${p.id}?tab=foto`} className="font-semibold text-night-900 underline">Semua foto properti</Link>.
        </p>
      </section>
    </div>
  )
}
