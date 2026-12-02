import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, GripVertical, ImagePlus, Loader2, Star, Trash2, UploadCloud, AlertCircle } from 'lucide-react'
import { admin, shrinkImage } from './adminApi'
import { ConfirmButton, useToast } from './ui'

/**
 * Kelola foto galeri properti:
 * upload banyak foto (seret ke kotak / pilih file), urutkan (seret atau tombol panah),
 * pilih foto sampul (bintang), keterangan foto, hapus.
 */
export default function PhotoManager({ propertyId, images, cover, onChanged, roomId = null, onCover = null }) {
  const toast = useToast()
  const [list, setList] = useState(images)
  const [queue, setQueue] = useState([]) // {key, name, status: wait|shrink|upload|done|error, progress, error}
  const [over, setOver] = useState(false)
  const [dragId, setDragId] = useState(null)
  const input = useRef(null)
  const busy = queue.some((q) => q.status !== 'done' && q.status !== 'error')

  useEffect(() => setList(images), [images])

  // peringatan bila menutup tab saat upload berjalan
  useEffect(() => {
    if (!busy) return
    const h = (e) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', h)
    return () => window.removeEventListener('beforeunload', h)
  }, [busy])

  async function addFiles(fileList) {
    const files = [...fileList].filter((f) => f.type.startsWith('image/') || /\.(heic|heif)$/i.test(f.name))
    if (!files.length) return toast('Pilih file foto (JPG, PNG, atau WebP).', 'error')
    const items = files.map((f) => ({ key: Math.random().toString(36).slice(2), name: f.name, status: 'wait', progress: 0 }))
    setQueue((q) => [...q.filter((x) => x.status !== 'done'), ...items])
    const set = (key, patch) => setQueue((q) => q.map((x) => (x.key === key ? { ...x, ...patch } : x)))

    let ok = 0
    // satu per satu: aman untuk batas upload hosting & progress jelas
    for (let i = 0; i < files.length; i++) {
      const { key } = items[i]
      try {
        set(key, { status: 'shrink' })
        const file = await shrinkImage(files[i])
        set(key, { status: 'upload' })
        const fd = new FormData()
        fd.append('photos[]', file)
        if (roomId) fd.append('room_id', String(roomId))
        const res = await admin.uploadPhotos(propertyId, fd, (p) => set(key, { progress: p }))
        if (res.errors?.length) throw new Error(res.errors[0].error)
        set(key, { status: 'done', progress: 1 })
        ok++
      } catch (e) {
        set(key, { status: 'error', error: e.message })
      }
    }
    if (ok) {
      toast(`${ok} foto berhasil diupload`)
      await onChanged()
    }
    setTimeout(() => setQueue((q) => q.filter((x) => x.status !== 'done')), 1500)
  }

  async function saveOrder(next) {
    const prev = list
    setList(next)
    try {
      await admin.orderPhotos(propertyId, next.map((x) => x.id))
    } catch (e) {
      setList(prev)
      toast(e.message, 'error')
    }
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
    const from = next.findIndex((x) => x.id === dragId)
    const [it] = next.splice(from, 1)
    next.splice(next.findIndex((x) => x.id === targetId), 0, it)
    setDragId(null)
    saveOrder(next)
  }

  async function act(fn, msg) {
    try {
      await fn()
      if (msg) toast(msg)
      await onChanged()
    } catch (e) {
      toast(e.message, 'error')
    }
  }

  return (
    <div>
      {/* Kotak upload */}
      <div
        onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setOver(true) } }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { if (!e.dataTransfer.files.length) return; e.preventDefault(); setOver(false); addFiles(e.dataTransfer.files) }}
        onClick={() => input.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && input.current?.click()}
        className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-6 py-8 text-center transition ${over ? 'border-gold-600 bg-gold-soft' : 'border-night-900/15 bg-white hover:border-gold-600'}`}
      >
        <UploadCloud className="size-8 text-gold-700" />
        <p className="text-sm font-semibold text-night-900">Seret foto ke sini, atau klik untuk memilih</p>
        <p className="text-xs text-muted">Bisa banyak foto sekaligus · JPG, PNG, WebP · foto otomatis dikecilkan & dioptimalkan</p>
        <input ref={input} type="file" accept="image/*,.heic,.heif" multiple hidden onChange={(e) => { addFiles(e.target.files); e.target.value = '' }} />
      </div>

      {/* Antrean upload */}
      {queue.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {queue.map((q) => (
            <li key={q.key} className="flex items-center gap-3 rounded-xl bg-white px-3 py-2 text-xs ring-1 ring-night-900/8">
              {q.status === 'error' ? <AlertCircle className="size-4 shrink-0 text-red-600" /> : q.status === 'done' ? <ImagePlus className="size-4 shrink-0 text-emerald-600" /> : <Loader2 className="size-4 shrink-0 animate-spin text-gold-700" />}
              <span className="min-w-0 flex-1 truncate font-medium text-night-900">{q.name}</span>
              {q.status === 'error' ? (
                <span className="text-red-600">{q.error}</span>
              ) : (
                <span className="flex w-36 items-center gap-2 text-muted">
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-sand-100">
                    <span className="block h-full bg-gold-500 transition-all" style={{ width: `${Math.round((q.status === 'done' ? 1 : q.progress) * 100)}%` }} />
                  </span>
                  {{ wait: 'antre', shrink: 'siapkan', upload: `${Math.round(q.progress * 100)}%`, done: 'selesai' }[q.status]}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}

      {/* Grid foto */}
      {list.length === 0 ? (
        <p className="mt-6 rounded-2xl bg-sand-100 p-6 text-center text-sm text-muted">{roomId ? 'Belum ada foto room ini. Di website tampil kotak kosong "Foto segera hadir" sampai foto diupload di sini.' : 'Belum ada foto. Website menampilkan ilustrasi sampai foto diupload.'}</p>
      ) : (
        <>
          <p className="mt-6 text-xs text-muted">
            <b className="text-night-900">{list.length} foto.</b> Urutan di sini = urutan di website. Seret foto untuk memindah, atau pakai tombol panah. {roomId ? 'Bintang = foto utama room (foto besar di bagian "Pilih loft Anda").' : 'Bintang = foto sampul (tampil di kartu properti).'}
          </p>
          <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
            {list.map((ph, i) => {
              const isCover = ph.url === cover
              return (
                <li
                  key={ph.id}
                  draggable
                  onDragStart={(e) => { setDragId(ph.id); e.dataTransfer.effectAllowed = 'move' }}
                  onDragEnd={() => setDragId(null)}
                  onDragOver={(e) => dragId != null && e.preventDefault()}
                  onDrop={(e) => { if (dragId == null) return; e.preventDefault(); e.stopPropagation(); dropOn(ph.id) }}
                  className={`group overflow-hidden rounded-2xl bg-white ring-1 transition ${isCover ? 'ring-2 ring-gold-500' : 'ring-night-900/8'} ${dragId === ph.id ? 'opacity-40' : ''}`}
                >
                  <div className="relative aspect-[4/3] bg-sand-100">
                    <img src={ph.thumb_url || ph.url} alt={ph.caption || ''} loading="lazy" className="h-full w-full object-cover" draggable={false} />
                    <span className="absolute left-2 top-2 rounded-full bg-night-950/70 px-2 py-0.5 text-[11px] font-bold text-white">{i + 1}</span>
                    <GripVertical className="absolute right-2 top-2 size-5 cursor-grab rounded bg-white/80 p-0.5 text-night-800 opacity-0 transition group-hover:opacity-100" />
                    {isCover && <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-full bg-gold-500 px-2 py-0.5 text-[11px] font-bold text-night-950"><Star className="size-3 fill-current" /> Sampul</span>}
                  </div>
                  <div className="space-y-2 p-2.5">
                    <Caption photo={ph} onSaved={() => toast('Keterangan disimpan')} />
                    <div className="flex items-center justify-between gap-1">
                      <div className="flex gap-1">
                        <IconBtn label="Geser ke kiri" disabled={i === 0} onClick={() => move(i, -1)}><ArrowLeft className="size-4" /></IconBtn>
                        <IconBtn label="Geser ke kanan" disabled={i === list.length - 1} onClick={() => move(i, 1)}><ArrowRight className="size-4" /></IconBtn>
                        {!isCover && (
                          <IconBtn label="Jadikan sampul" onClick={() => act(() => (onCover ? onCover(ph) : admin.photoCover(ph.id)), 'Foto sampul diganti')}><Star className="size-4" /></IconBtn>
                        )}
                      </div>
                      <ConfirmButton title="Hapus foto" confirmText="Hapus" className="rounded-full p-1.5 text-muted hover:bg-red-50 hover:text-red-600"
                        onConfirm={() => act(() => admin.photoDelete(ph.id), 'Foto dihapus')}>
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

function IconBtn({ label, children, ...rest }) {
  return (
    <button type="button" title={label} aria-label={label} className="rounded-full p-1.5 text-night-800 hover:bg-sand-100 disabled:opacity-25" {...rest}>
      {children}
    </button>
  )
}

function Caption({ photo, onSaved }) {
  const [v, setV] = useState(photo.caption || '')
  const [saved, setSaved] = useState(photo.caption || '')
  const [err, setErr] = useState(false)
  async function save() {
    if (saved === v.trim()) return
    try {
      await admin.photoCaption(photo.id, v.trim())
      setSaved(v.trim())
      setErr(false)
      onSaved()
    } catch {
      setErr(true)
    }
  }
  return (
    <input
      value={v}
      maxLength={200}
      onChange={(e) => setV(e.target.value)}
      onBlur={save}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      placeholder="Keterangan (opsional)"
      className={`w-full rounded-lg border px-2 py-1 text-xs outline-none focus:border-gold-700 ${err ? 'border-red-400' : 'border-transparent bg-sand-50 hover:border-night-900/10'}`}
    />
  )
}
