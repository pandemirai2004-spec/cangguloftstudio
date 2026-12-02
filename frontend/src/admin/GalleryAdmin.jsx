import { useEffect, useRef, useState } from 'react'
import { AlertCircle, ArrowLeft, ArrowRight, Check, GripVertical, Home, ImagePlus, LayoutGrid, Loader2, Trash2, UploadCloud } from 'lucide-react'
import { admin, shrinkImage } from './adminApi'
import { ConfirmButton, LoadError, Loading, PageHeader, useLoad, useToast } from './ui'

/**
 * Admin → Galeri: foto suasana untuk galeri website di beranda & halaman /galeri.
 * Upload banyak foto, urutkan (seret / panah), keterangan ID/EN, kaitkan ke properti, sembunyikan, hapus.
 */
export default function GalleryAdmin() {
  const toast = useToast()
  const { data, loading, error, reload } = useLoad(() => admin.gallery())
  const [list, setList] = useState([])
  const [queue, setQueue] = useState([])
  const [over, setOver] = useState(false)
  const [dragId, setDragId] = useState(null)
  const input = useRef(null)
  const busy = queue.some((q) => q.status !== 'done' && q.status !== 'error')

  useEffect(() => { if (data) setList(data.data) }, [data])
  useEffect(() => {
    if (!busy) return
    const h = (e) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', h)
    return () => window.removeEventListener('beforeunload', h)
  }, [busy])

  if (loading && !data) return <Loading />
  if (error) return <LoadError error={error} onRetry={reload} />
  const props = data.properties || []

  async function addFiles(fileList) {
    const files = [...fileList].filter((f) => f.type.startsWith('image/') || /\.(heic|heif)$/i.test(f.name))
    if (!files.length) return toast('Pilih file foto (JPG, PNG, atau WebP).', 'error')
    const items = files.map((f) => ({ key: Math.random().toString(36).slice(2), name: f.name, status: 'wait', progress: 0 }))
    setQueue((q) => [...q.filter((x) => x.status !== 'done'), ...items])
    const set = (key, patch) => setQueue((q) => q.map((x) => (x.key === key ? { ...x, ...patch } : x)))
    let ok = 0
    for (let i = 0; i < files.length; i++) {
      const { key } = items[i]
      try {
        set(key, { status: 'shrink' })
        const file = await shrinkImage(files[i])
        set(key, { status: 'upload' })
        const fd = new FormData()
        fd.append('photos[]', file)
        const res = await admin.galleryUpload(fd, (p) => set(key, { progress: p }))
        if (res.errors?.length) throw new Error(res.errors[0].error)
        set(key, { status: 'done', progress: 1 })
        ok++
      } catch (e) {
        set(key, { status: 'error', error: e.message })
      }
    }
    if (ok) { toast(`${ok} foto berhasil diupload`); await reload() }
    setTimeout(() => setQueue((q) => q.filter((x) => x.status !== 'done')), 1500)
  }

  async function saveOrder(next) {
    const prev = list
    setList(next)
    try { await admin.galleryOrder(next.map((x) => x.id)) } catch (e) { setList(prev); toast(e.message, 'error') }
  }
  function move(idx, dir) {
    const to = idx + dir
    if (to < 0 || to >= list.length) return
    const next = [...list]
    ;[next[idx], next[to]] = [next[to], next[idx]]
    saveOrder(next)
  }
  function dropOn(targetId) {
    if (dragId == null || dragId === targetId) return
    const next = [...list]
    const [it] = next.splice(next.findIndex((x) => x.id === dragId), 1)
    next.splice(next.findIndex((x) => x.id === targetId), 0, it)
    setDragId(null)
    saveOrder(next)
  }
  async function update(ph, patch, msg) {
    try {
      await admin.galleryUpdate(ph.id, patch)
      setList((l) => l.map((x) => (x.id === ph.id ? { ...x, ...patch } : x)))
      if (msg) toast(msg)
    } catch (e) { toast(e.message, 'error') }
  }
  async function remove(ph) {
    try { await admin.galleryDelete(ph.id); toast('Foto dihapus'); await reload() } catch (e) { toast(e.message, 'error') }
  }

  const HOME_SLOTS = 11
  const homeCount = list.filter((x) => Number(x.is_active ?? 1) && Number(x.show_home ?? 1)).length
  const pageCount = list.filter((x) => Number(x.is_active ?? 1) && Number(x.show_page ?? 1)).length
  // nomor urut di beranda (hanya foto yang dicentang Beranda)
  let hn = 0
  const homeNo = Object.fromEntries(list.map((x) => [x.id, Number(x.is_active ?? 1) && Number(x.show_home ?? 1) ? ++hn : null]))

  return (
    <div>
      <PageHeader title="Galeri" sub="Foto untuk galeri website. Centang Beranda untuk kolase di beranda (11 foto), dan Halaman Galeri untuk halaman yang terbuka saat “Lihat semua foto” diklik (jumlahnya bebas)." />

      <div className="mb-5 grid gap-3 sm:grid-cols-2">
        <div className={`rounded-2xl p-4 ring-1 ${homeCount > HOME_SLOTS ? 'bg-red-50 ring-red-200' : 'bg-white ring-night-900/8'}`}>
          <p className="flex items-center gap-2 text-sm font-bold text-night-900"><Home className="size-4 text-gold-700" /> Beranda: {Math.min(homeCount, HOME_SLOTS)} / {HOME_SLOTS} slot</p>
          <p className="mt-1 text-xs text-muted">
            {homeCount > HOME_SLOTS ? `${homeCount - HOME_SLOTS} foto terakhir yang dicentang Beranda tidak muat. Hapus centang atau ubah urutan.`
              : homeCount < HOME_SLOTS ? `${HOME_SLOTS - homeCount} slot sisa otomatis diisi foto properti, supaya kolase tetap penuh.`
              : 'Kolase beranda penuh dengan foto pilihan Anda.'}
          </p>
        </div>
        <div className="rounded-2xl bg-white p-4 ring-1 ring-night-900/8">
          <p className="flex items-center gap-2 text-sm font-bold text-night-900"><LayoutGrid className="size-4 text-gold-700" /> Halaman Galeri: {pageCount} foto</p>
          <p className="mt-1 text-xs text-muted">Tampil lebih dulu di /galeri, lalu disusul semua foto properti.</p>
        </div>
      </div>

      <div
        onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setOver(true) } }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { if (!e.dataTransfer.files.length) return; e.preventDefault(); setOver(false); addFiles(e.dataTransfer.files) }}
        onClick={() => input.current?.click()}
        role="button" tabIndex={0}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && input.current?.click()}
        className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-6 py-8 text-center transition ${over ? 'border-gold-600 bg-gold-soft' : 'border-night-900/15 bg-white hover:border-gold-600'}`}
      >
        <UploadCloud className="size-8 text-gold-700" />
        <p className="text-sm font-semibold text-night-900">Seret foto ke sini, atau klik untuk memilih</p>
        <p className="text-xs text-muted">Bisa banyak foto sekaligus · JPG, PNG, WebP · foto otomatis dikecilkan &amp; dioptimalkan</p>
        <input ref={input} type="file" accept="image/*,.heic,.heif" multiple hidden onChange={(e) => { addFiles(e.target.files); e.target.value = '' }} />
      </div>

      {queue.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {queue.map((q) => (
            <li key={q.key} className="flex items-center gap-3 rounded-xl bg-white px-3 py-2 text-xs ring-1 ring-night-900/8">
              {q.status === 'error' ? <AlertCircle className="size-4 shrink-0 text-red-600" /> : q.status === 'done' ? <ImagePlus className="size-4 shrink-0 text-emerald-600" /> : <Loader2 className="size-4 shrink-0 animate-spin text-gold-700" />}
              <span className="min-w-0 flex-1 truncate font-medium text-night-900">{q.name}</span>
              {q.status === 'error' ? <span className="text-red-600">{q.error}</span> : (
                <span className="flex w-36 items-center gap-2 text-muted">
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-sand-100"><span className="block h-full bg-gold-500 transition-all" style={{ width: `${Math.round((q.status === 'done' ? 1 : q.progress) * 100)}%` }} /></span>
                  {{ wait: 'antre', shrink: 'siapkan', upload: `${Math.round(q.progress * 100)}%`, done: 'selesai' }[q.status]}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}

      {list.length === 0 ? (
        <p className="mt-6 rounded-2xl bg-sand-100 p-6 text-center text-sm text-muted">Belum ada foto galeri. Sampai ada foto di sini, galeri website memakai foto-foto properti.</p>
      ) : (
        <>
          <p className="mt-6 text-xs text-muted"><b className="text-night-900">{list.length} foto.</b> Urutan di sini = urutan di galeri. Seret foto untuk memindah, atau pakai tombol panah. Foto tanpa centang sama sekali tidak tampil di website.</p>
          <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
            {list.map((ph, i) => {
              const live = Number(ph.is_active ?? 1) === 1
              const home = live && Number(ph.show_home ?? 1) === 1
              const page = live && Number(ph.show_page ?? 1) === 1
              const on = home || page
              const overflow = home && homeNo[ph.id] > HOME_SLOTS
              return (
                <li key={ph.id} draggable
                  onDragStart={(e) => { setDragId(ph.id); e.dataTransfer.effectAllowed = 'move' }}
                  onDragEnd={() => setDragId(null)}
                  onDragOver={(e) => dragId != null && e.preventDefault()}
                  onDrop={(e) => { if (dragId == null) return; e.preventDefault(); e.stopPropagation(); dropOn(ph.id) }}
                  className={`group overflow-hidden rounded-2xl bg-white ring-1 ring-night-900/8 transition ${dragId === ph.id ? 'opacity-40' : ''}`}>
                  <div className="relative aspect-[4/3] bg-sand-100">
                    <img src={ph.thumb_url || ph.url} alt={ph.caption || ''} loading="lazy" draggable={false} className={`h-full w-full object-cover ${on ? '' : 'opacity-35 grayscale'}`} />
                    <span className="absolute left-2 top-2 rounded-full bg-night-950/70 px-2 py-0.5 text-[11px] font-bold text-white">{i + 1}</span>
                    <GripVertical className="absolute right-2 top-2 size-5 cursor-grab rounded bg-white/80 p-0.5 text-night-800 opacity-0 transition group-hover:opacity-100" />
                    {!on && <span className="absolute bottom-2 left-2 rounded-full bg-night-950/80 px-2 py-0.5 text-[11px] font-semibold text-white">Tidak tampil</span>}
                    {home && <span className={`absolute bottom-2 right-2 rounded-full px-2 py-0.5 text-[11px] font-bold ${overflow ? 'bg-red-600 text-white' : 'bg-gold-500 text-night-950'}`}>{overflow ? 'Tidak muat di beranda' : `Beranda #${homeNo[ph.id]}`}</span>}
                  </div>
                  <div className="space-y-2 p-2.5">
                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      <Toggle on={home} icon={Home} label="Beranda" onClick={() => update(ph, home ? { show_home: 0 } : { show_home: 1, is_active: 1 }, home ? 'Dihapus dari beranda' : 'Ditambahkan ke beranda')} />
                      <Toggle on={page} icon={LayoutGrid} label="Hal. Galeri" onClick={() => update(ph, page ? { show_page: 0 } : { show_page: 1, is_active: 1 }, page ? 'Dihapus dari halaman galeri' : 'Ditambahkan ke halaman galeri')} />
                    </div>
                    <TextSave label="Keterangan (ID)" value={ph.caption} onSave={(v) => update(ph, { caption: v }, 'Keterangan disimpan')} />
                    <TextSave label="Caption (EN)" value={ph.caption_en} onSave={(v) => update(ph, { caption_en: v }, 'Caption disimpan')} />
                    <label className="block">
                      <span className="sr-only">Properti terkait</span>
                      <select className="field !py-1.5 !text-xs" value={ph.property_id || ''} onChange={(e) => update(ph, { property_id: e.target.value ? Number(e.target.value) : null }, 'Properti terkait disimpan')}>
                        <option value="">Tanpa properti (foto suasana)</option>
                        {props.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                      </select>
                    </label>
                    <div className="flex items-center justify-between gap-1">
                      <div className="flex gap-1">
                        <IconBtn label="Geser ke kiri" disabled={i === 0} onClick={() => move(i, -1)}><ArrowLeft className="size-4" /></IconBtn>
                        <IconBtn label="Geser ke kanan" disabled={i === list.length - 1} onClick={() => move(i, 1)}><ArrowRight className="size-4" /></IconBtn>
                      </div>
                      <ConfirmButton title="Hapus foto" confirmText="Hapus" className="rounded-full p-1.5 text-muted hover:bg-red-50 hover:text-red-600" onConfirm={() => remove(ph)}>
                        <Trash2 className="size-4" />
                      </ConfirmButton>
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
        </>
      )}
    </div>
  )
}

/** Tombol centang tampil di Beranda / Halaman Galeri */
function Toggle({ on, icon: Icon, label, onClick }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick}
      className={`inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-full px-2 py-1.5 text-[11px] font-semibold ring-1 transition ${on ? 'bg-night-900 text-white ring-night-900' : 'bg-white text-muted ring-night-900/15 hover:text-night-900'}`}>
      {on ? <Check className="size-3.5 text-gold-400" /> : <Icon className="size-3.5" />} {label}
    </button>
  )
}

/** Kolom teks kecil yang tersimpan saat keluar dari kolom (blur) atau Enter */
function TextSave({ label, value, onSave }) {
  const [v, setV] = useState(value || '')
  useEffect(() => setV(value || ''), [value])
  const commit = () => { if ((value || '') !== v.trim()) onSave(v.trim()) }
  return (
    <label className="block">
      <span className="sr-only">{label}</span>
      <input className="field !py-1.5 !text-xs" placeholder={label} maxLength={200} value={v}
        onChange={(e) => setV(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
    </label>
  )
}

function IconBtn({ label, children, ...rest }) {
  return (
    <button type="button" title={label} aria-label={label} className="rounded-full p-1.5 text-night-800 hover:bg-sand-100 disabled:opacity-25" {...rest}>
      {children}
    </button>
  )
}
