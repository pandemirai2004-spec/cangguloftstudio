import { useState } from 'react'
import { AlertTriangle, CheckCircle2, Loader2, RefreshCw } from 'lucide-react'
import { admin } from './adminApi'
import { Badge, LoadError, PageHeader, useToast } from './ui'

/**
 * Sinkron Beds24 (khusus owner).
 * Beds24 = pemilik daftar kamar, jumlah unit, kapasitas. Halaman ini menyalinnya ke website.
 * Alur: Cek perbedaan (tidak mengubah apa pun) → Terapkan.
 */
const ACTION = {
  link: ['Diberi ID Beds24', 'gold'],
  ok: ['Sudah cocok', 'green'],
  missing: ['Tidak ada di website', 'red'],
  pair: ['Dipasangkan', 'gold'],
  create: ['Dibuat baru', 'gold'],
  update: ['Disamakan', 'gold'],
}
const FIELD = { quantity: 'unit', max_guests: 'maks tamu', is_active: 'aktif', property_id: 'properti', beds24_room_id: 'ID Beds24', base_price: 'harga mulai' }
const rp = (n) => 'Rp ' + Number(n || 0).toLocaleString('id-ID')
const val = (k, v) => (k === 'base_price' ? rp(v) : v)

function Changes({ changes }) {
  return Object.entries(changes || {}).filter(([k]) => k !== 'beds24_room_id').map(([k, [a, b]]) => (
    <p key={k} className="mt-1 text-[11px] text-muted">{FIELD[k] || k}: {val(k, a)} → {val(k, b)}</p>
  ))
}

export default function Beds24Sync({ embedded = false }) {
  const toast = useToast()
  const [plan, setPlan] = useState(null)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState(null)
  const [confirm, setConfirm] = useState(false)

  async function check() {
    setBusy('check')
    setError(null)
    setConfirm(false)
    try {
      setPlan((await admin.beds24Preview()).data)
    } catch (e) {
      setError(e)
    } finally {
      setBusy('')
    }
  }

  async function apply() {
    setBusy('apply')
    try {
      const r = await admin.beds24Apply()
      const d = r.done
      toast(`Selesai: ${d.linked} properti diberi ID, ${d.paired} kamar dipasangkan, ${d.created} dibuat, ${d.updated} disamakan, ${d.deactivated} dinonaktifkan, ${d.prices ?? 0} harga properti diperbarui`)
      setPlan((await admin.beds24Preview()).data)
    } catch (e) {
      toast(e.message, 'error')
    } finally {
      setBusy('')
      setConfirm(false)
    }
  }

  const changedRooms = plan ? plan.rooms.filter((r) => r.action !== 'ok') : []
  const okRooms = plan ? plan.rooms.filter((r) => r.action === 'ok') : []

  return (
    <div>
      <PageHeader
        title={embedded ? 'Tipe room & ID Beds24' : 'Sinkron Beds24'}
        sub="Langkah pertama: menyamakan daftar loft, jumlah unit, kapasitas, dan ID Beds24. Foto, deskripsi, dan fasilitas tidak diubah. Tidak ada yang ditulis ke Beds24."
      >
        <button className="btn-primary" onClick={check} disabled={!!busy}>
          {busy === 'check' ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />} Cek perbedaan
        </button>
      </PageHeader>

      {error && <LoadError error={error} onRetry={check} />}

      {!plan && !error && (
        <p className="card p-8 text-center text-sm text-muted">Klik <b>Cek perbedaan</b> untuk membandingkan data website dengan Beds24. Tombol ini belum mengubah apa pun.</p>
      )}

      {plan && (
        <div className="space-y-6">
          <div className={`card flex flex-wrap items-center justify-between gap-3 p-5 ${plan.changes ? 'ring-2 ring-gold-500/50' : ''}`}>
            <div className="flex items-center gap-3">
              {plan.changes ? <AlertTriangle className="size-6 text-gold-700" /> : <CheckCircle2 className="size-6 text-emerald-600" />}
              <div>
                <p className="font-bold text-night-900">{plan.changes ? `${plan.changes} perubahan akan diterapkan` : 'Website sudah sama dengan Beds24'}</p>
                <p className="text-xs text-muted">{plan.properties.length} properti dan {plan.rooms.length} tipe kamar di Beds24</p>
              </div>
            </div>
            {plan.changes > 0 && (
              confirm ? (
                <div className="flex items-center gap-2">
                  <span className="text-sm text-night-800">Yakin terapkan?</span>
                  <button className="btn-accent" onClick={apply} disabled={!!busy}>{busy === 'apply' && <Loader2 className="size-4 animate-spin" />} Ya, terapkan</button>
                  <button className="btn-ghost" onClick={() => setConfirm(false)} disabled={!!busy}>Batal</button>
                </div>
              ) : (
                <button className="btn-accent" onClick={() => setConfirm(true)} disabled={!!busy}>Terapkan {plan.changes} perubahan</button>
              )
            )}
          </div>

          {plan.prices && (plan.prices.failed.length > 0 || plan.prices.found === 0) && (
            <p className="card border border-gold-500/40 p-4 text-sm text-night-800">
              <AlertTriangle className="mr-1 inline size-4 text-gold-700" />
              {plan.prices.found === 0
                ? 'Harga dari kalender Beds24 tidak terbaca, jadi harga "mulai dari" di website tidak diubah. Data kamar lain tetap bisa diterapkan.'
                : `Harga kalender tidak terbaca untuk: ${plan.prices.failed.join(', ')}. Harga properti itu tidak diubah.`}
            </p>
          )}

          <Section title="Properti">
            {plan.prices && <p className="mb-2 text-xs text-muted">Harga kamar = harga per malam untuk <b>malam ini ({plan.prices.from})</b> persis seperti di kalender Beds24. Bila malam ini kosong, dipakai tanggal terdekat yang ada harganya. Harga properti = harga kamar termurah. Harga juga diperbarui otomatis setiap hari bila Cron Job sudah dipasang.</p>}
            <Table head={['Properti di Beds24', 'ID Beds24', 'Di website', 'Status']}>
              {plan.properties.map((p) => (
                <tr key={p.beds24_property_id}>
                  <td className="p-3 font-medium">{p.name}</td>
                  <td className="p-3 text-xs text-muted">{p.beds24_property_id}</td>
                  <td className="p-3 text-xs">{p.local_name || '–'}</td>
                  <td className="p-3"><Status a={p.action} /><Changes changes={p.changes} /></td>
                </tr>
              ))}
            </Table>
            {plan.properties.some((p) => p.action === 'missing') && (
              <p className="mt-2 text-xs text-muted">Properti berstatus merah belum ada di website (nama tidak sama persis). Kamarnya tidak ikut disalin.</p>
            )}
          </Section>

          {changedRooms.length > 0 && (
            <Section title={`Kamar yang berubah (${changedRooms.length})`}>
              <Table head={['Properti', 'Kamar (nama di Beds24)', 'Unit', 'Maks tamu', 'Harga mulai', 'Status']}>
                {changedRooms.map((r) => (
                  <tr key={r.beds24_room_id}>
                    <td className="p-3 text-xs text-muted">{r.property}</td>
                    <td className="p-3"><p className="font-medium">{r.name}</p>{r.local_name && r.local_name !== r.name && <p className="text-xs text-muted">di website: {r.local_name}</p>}</td>
                    <td className="p-3">{r.quantity}</td>
                    <td className="p-3">{r.max_guests}</td>
                    <td className="p-3 whitespace-nowrap">{r.price ? rp(r.price) : <span className="text-xs text-muted">tidak terbaca</span>}</td>
                    <td className="p-3">
                      <Status a={r.action} />
                      <Changes changes={r.changes} />
                    </td>
                  </tr>
                ))}
              </Table>
            </Section>
          )}

          {plan.deactivate.length > 0 && (
            <Section title={`Kamar website yang akan dinonaktifkan (${plan.deactivate.length})`}>
              <p className="mb-2 text-xs text-muted">Kamar ini tidak ada di Beds24, jadi tidak bisa dibooking. Kamar tidak dihapus: foto dan teksnya tetap tersimpan dan bisa diaktifkan lagi di halaman properti.</p>
              <Table head={['Properti', 'Kamar di website']}>
                {plan.deactivate.map((d) => (
                  <tr key={d.local_room_id}><td className="p-3 text-xs text-muted">{d.property}</td><td className="p-3 font-medium">{d.name}</td></tr>
                ))}
              </Table>
            </Section>
          )}

          {plan.local_only.length > 0 && (
            <Section title="Properti website tanpa pasangan di Beds24">
              <p className="mb-2 text-xs text-muted">Hanya info, tidak diubah. Kalau ini properti contoh, nonaktifkan di Properti → Info → Aktif.</p>
              <Table head={['Properti di website', 'Status']}>
                {plan.local_only.map((p) => (
                  <tr key={p.local_id}><td className="p-3 font-medium">{p.name}</td><td className="p-3">{p.is_active ? <Badge tone="red">Masih tampil di website</Badge> : <Badge>Nonaktif</Badge>}</td></tr>
                ))}
              </Table>
            </Section>
          )}

          {okRooms.length > 0 && (
            <details className="card p-4 text-sm">
              <summary className="cursor-pointer font-semibold text-night-900">Kamar yang sudah cocok ({okRooms.length})</summary>
              <ul className="mt-3 grid gap-1 text-xs text-muted sm:grid-cols-2">
                {okRooms.map((r) => <li key={r.beds24_room_id}>{r.property} · {r.local_name || r.name} · {r.quantity} unit · maks {r.max_guests}{r.price ? ` · mulai ${rp(r.price)}` : ''}</li>)}
              </ul>
            </details>
          )}
        </div>
      )}
    </div>
  )
}

function Status({ a }) {
  const [label, tone] = ACTION[a] || [a, 'gray']
  return <Badge tone={tone}>{label}</Badge>
}

function Section({ title, children }) {
  return (
    <section>
      <h3 className="mb-2 font-bold text-night-900">{title}</h3>
      {children}
    </section>
  )
}

function Table({ head, children }) {
  return (
    <div className="card overflow-x-auto">
      <table className="w-full min-w-[560px] text-sm">
        <thead className="bg-sand-50 text-left text-xs font-semibold text-muted">
          <tr>{head.map((h) => <th key={h} className="p-3">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-night-900/5">{children}</tbody>
      </table>
    </div>
  )
}
