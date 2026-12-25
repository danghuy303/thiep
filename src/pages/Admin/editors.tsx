import { useState, useRef, useEffect, type ReactNode } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import type { BankAccount, Guest, LoveStoryItem, Photo, ThemeId, Wedding, WeddingEvent, WeddingSettings } from '../../types'
import { templateOptions, themes } from '../../themes'
import { compressImage, uploadImageToCloud } from '../../services/storage/StorageService'
import { storeApi, useStore } from '../../services/wedding/store'
import { buildShareMessage, extractYouTubeId, formatBytes, formatWeddingDate, getDirectAudioUrl, guestInviteUrl, slugifyVi, uid, WEDDING_MUSIC_PRESETS } from '../../utils'
import { Check, Copy, Download, Edit2, ExternalLink, FileSpreadsheet, Pause, Play, Plus, RefreshCw, Search, Trash2, Upload, Volume2, X } from 'lucide-react'
import { fetchOnlineWishes, isCloudConfigured } from '../../services/wedding/wishService'

function useOwnedWedding() {
  const { weddingId } = useParams()
  const { db } = useStore()
  const wedding = weddingId ? db.weddings.find((w) => w.id === weddingId) : db.weddings[0]
  return { db, wedding }
}

export function WeddingHome() {
  const { db, wedding } = useOwnedWedding()
  if (!wedding) return <Navigate to="/admin" />
  const guests = db.guests.filter((g) => g.weddingId === wedding.id)
  const rsvps = db.rsvps.filter((r) => r.weddingId === wedding.id)
  const yes = rsvps.filter((r) => r.attendance === 'yes')
  const no = rsvps.filter((r) => r.attendance === 'no')
  const cards = [
    ['Cô dâu', wedding.bride.shortName],
    ['Chú rể', wedding.groom.shortName],
    ['Ngày cưới', formatWeddingDate(wedding.weddingDate)],
    ['Khách mời', String(guests.length)],
    ['Album ảnh', String(db.photos.filter((p) => p.weddingId === wedding.id).length)],
    ['Xác nhận RSVP', `${yes.length} tham dự · ${no.length} vắng`],
    ['Lời chúc', String(db.wishes.filter((w) => w.weddingId === wedding.id).length)],
    ['Trạng thái thiệp', wedding.status],
  ]
  return (
    <div>
      <Header wedding={wedding} />
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-6">
        {cards.map(([k, v]) => (
          <div key={k} className="bg-white p-5 rounded-xl border border-stone-200 shadow-sm">
            <p className="text-xs font-bold uppercase tracking-wider text-[#7a5a60]">{k}</p>
            <p className="serif text-2xl mt-2 text-[#450b14] font-medium">{v}</p>
          </div>
        ))}
      </div>

      <div className="mt-8 bg-white p-6 rounded-xl border border-stone-200 shadow-sm space-y-4">
        <h3 className="serif text-2xl text-[#450b14]">Lối tắt chỉnh sửa nhanh</h3>
        <div className="flex flex-wrap gap-3">
          <Link to={`/admin/weddings/${wedding.id}/template-studio`} className="bg-[#450b14] text-amber-100 px-5 py-2.5 rounded-lg text-xs font-sans uppercase tracking-wider font-bold shadow-md hover:bg-[#5c101d] transition-all">
            ⚡ Template Studio (Upload Mẫu Toàn Diện)
          </Link>
          <Link to={`/admin/weddings/${wedding.id}/couple`} className="bg-stone-100 text-stone-800 border border-stone-300 px-5 py-2.5 rounded-lg text-xs font-sans uppercase tracking-wider font-semibold shadow-sm hover:bg-stone-200 transition-colors">
            ✏️ Sửa thông tin & Upload ảnh thiệp
          </Link>
          <Link to={`/admin/weddings/${wedding.id}/album`} className="bg-amber-100 text-[#450b14] border border-amber-300 px-5 py-2.5 rounded-lg text-xs font-sans uppercase tracking-wider font-semibold shadow-sm hover:bg-amber-200 transition-colors">
            🖼️ Thêm ảnh vào Album
          </Link>
          <Link to={`/admin/weddings/${wedding.id}/gift`} className="bg-stone-100 text-stone-800 border border-stone-300 px-5 py-2.5 rounded-lg text-xs font-sans uppercase tracking-wider font-semibold shadow-sm hover:bg-stone-200 transition-colors">
            💳 Ngân hàng & QR Mừng cưới
          </Link>
          <Link to={`/w/${wedding.slug}`} target="_blank" className="border border-[#450b14] text-[#450b14] px-5 py-2.5 rounded-lg text-xs font-sans uppercase tracking-wider font-semibold hover:bg-[#450b14] hover:text-amber-100 transition-colors">
            🔗 Xem trang thiệp Public
          </Link>
        </div>
      </div>
    </div>
  )
}

export function CoupleEditor() {
  const { wedding } = useOwnedWedding()
  if (!wedding) return <Navigate to="/admin" />
  return (
    <EditorForm wedding={wedding}>
      {(draft, set) => (
        <div className="space-y-8">
          {/* SECTION 1: CÔ DÂU & CHÚ RỂ */}
          <div>
            <h2 className="serif text-2xl text-[#450b14] border-b pb-2 mb-4">1. Thông tin Cô Dâu & Chú Rể</h2>
            <div className="grid md:grid-cols-2 gap-6">
              <PersonFields title="Chú Rể (Nhà Trai)" person={draft.groom} onChange={(groom) => set({ ...draft, groom })} />
              <PersonFields title="Cô Dâu (Nhà Gái)" person={draft.bride} onChange={(bride) => set({ ...draft, bride })} />
            </div>
          </div>

          {/* SECTION 2: HÌNH ẢNH CHÍNH */}
          <div>
            <h2 className="serif text-2xl text-[#450b14] border-b pb-2 mb-4">2. Upload Hình Ảnh Thiệp & Bao Thư</h2>
            <div className="grid md:grid-cols-2 gap-6">
              <ImageField
                label="📸 Ảnh cưới trong bao thư (SAVE THE DATE - Hiển thị nhô ra khỏi phong bao)"
                value={draft.heroImage || draft.coverImage}
                onChange={(heroImage) => set({ ...draft, heroImage, coverImage: draft.coverImage || heroImage })}
              />
              <ImageField
                label="🖼️ Avatar Bìa Thiệp (Cover Image - Hiển thị bên phải bìa thiệp ngoài)"
                value={draft.coverImage || draft.heroImage}
                onChange={(coverImage) => set({ ...draft, coverImage })}
              />
            </div>
          </div>

          {/* SECTION 3: THỜI GIAN & ĐỊA ĐIỂM */}
          <div>
            <h2 className="serif text-2xl text-[#450b14] border-b pb-2 mb-4">3. Thời Gian & Địa Điểm Tổ Chức</h2>
            <div className="grid md:grid-cols-2 gap-4">
              <Field label="Ngày cưới (Dương lịch)" type="date" value={draft.weddingDate} onChange={(weddingDate) => set({ ...draft, weddingDate })} />
              <Field label="Giờ tổ chức chính" value={draft.weddingTime} onChange={(weddingTime) => set({ ...draft, weddingTime })} />
              <Field label="Ngày âm lịch (Ví dụ: Tức ngày 15 tháng 11 năm Ất Tỵ)" value={draft.lunarDate || ''} onChange={(lunarDate) => set({ ...draft, lunarDate })} />
              <Field label="Tên trung tâm / địa điểm tiệc" value={draft.venueName} onChange={(venueName) => set({ ...draft, venueName })} />
              <div className="md:col-span-2">
                <Field label="Địa chỉ chi tiết" value={draft.venueAddress} onChange={(venueAddress) => set({ ...draft, venueAddress })} />
              </div>
              <div className="md:col-span-2">
                <Field label="Đường dẫn Google Maps (Chỉ đường)" value={draft.googleMapsUrl} onChange={(googleMapsUrl) => set({ ...draft, googleMapsUrl })} />
              </div>
              <div className="md:col-span-2">
                <Field label="Lời ngỏ / Mô tả ngắn" value={draft.description} onChange={(description) => set({ ...draft, description })} />
              </div>
            </div>
          </div>
        </div>
      )}
    </EditorForm>
  )
}

export function AlbumEditor() {
  const { db, wedding } = useOwnedWedding()
  const [uploading, setUploading] = useState(false)
  if (!wedding) return <Navigate to="/admin" />
  const photos = db.photos.filter((p) => p.weddingId === wedding.id).sort((a, b) => a.order - b.order)

  const addFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return
    setUploading(true)
    try {
      const added: Photo[] = []
      for (const file of Array.from(files)) {
        const compressed = await compressImage(file)
        const finalUrl = await uploadImageToCloud(compressed.dataUrl, file.name, wedding.id)
        added.push({
          id: uid('photo'),
          weddingId: wedding.id,
          url: finalUrl,
          alt: file.name,
          width: compressed.width,
          height: compressed.height,
          sizeLabel: `${compressed.width}×${compressed.height}`,
          bytes: compressed.bytes,
          order: photos.length + added.length + 1,
          isCover: false,
          category: 'album',
        })
      }
      storeApi.savePhotos(wedding.id, [...photos, ...added])
    } finally {
      setUploading(false)
    }
  }

  return (
    <div>
      <Header wedding={wedding} title="Album Ảnh Cưới" />
      <label className="mt-4 block border-2 border-dashed border-amber-800/30 p-8 text-center bg-white rounded-xl cursor-pointer hover:bg-amber-50/50 transition-colors">
        <span className="text-2xl block mb-2">{uploading ? '⏳' : '📸'}</span>
        <span className="font-semibold text-[#450b14]">
          {uploading ? 'Đang nén và đồng bộ ảnh lên Cloud...' : 'Bấm vào đây hoặc Kéo thả ảnh để Upload vào Album'}
        </span>
        <span className="block text-xs text-[var(--muted)] mt-1">(Ảnh sẽ tự động được nén và đồng bộ lên Supabase)</span>
        <input type="file" accept="image/*" multiple disabled={uploading} className="hidden" onChange={(e) => void addFiles(e.target.files)} />
      </label>
      <div className="mt-6 grid sm:grid-cols-2 md:grid-cols-3 gap-4">
        {photos.map((p, i) => (
          <div key={p.id} className="bg-white p-3 rounded-xl border border-stone-200 shadow-sm flex flex-col justify-between">
            <img src={p.url} alt="" className="w-full h-44 object-cover rounded-lg bg-stone-200" />
            <div className="mt-2 text-xs">
              <p className="font-medium truncate">{p.alt}</p>
              <p className="text-[10px] text-[var(--muted)]">
                {p.sizeLabel} · {formatBytes(p.bytes)}
              </p>
            </div>
            <div className="mt-3 pt-2 border-t flex justify-between items-center text-xs">
              <button
                className={`text-xs px-2.5 py-1 rounded font-medium transition-colors ${
                  p.url === wedding.coverImage || p.isCover
                    ? 'bg-[#450b14] text-amber-100'
                    : 'bg-stone-100 hover:bg-stone-200 text-stone-700'
                }`}
                onClick={() => {
                  const next = photos.map((x, idx) => (idx === i ? { ...x, isCover: true } : { ...x, isCover: false }))
                  storeApi.savePhotos(wedding.id, next)
                  storeApi.saveWedding({ ...wedding, coverImage: p.url })
                }}
              >
                {p.url === wedding.coverImage || p.isCover ? '★ Đang làm Bìa' : 'Đặt làm Bìa'}
              </button>
              <div className="flex gap-2">
                <button disabled={i === 0} onClick={() => movePhoto(photos, i, -1, wedding.id)} className="disabled:opacity-30">
                  ←
                </button>
                <button disabled={i === photos.length - 1} onClick={() => movePhoto(photos, i, 1, wedding.id)} className="disabled:opacity-30">
                  →
                </button>
                <button className="text-red-700 font-bold ml-1" onClick={() => storeApi.savePhotos(wedding.id, photos.filter((x) => x.id !== p.id))}>
                  ✕
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function movePhoto(photos: Photo[], index: number, dir: number, weddingId: string) {
  const next = [...photos]
  const target = index + dir
  if (target < 0 || target >= next.length) return
  const temp = next[index]
  next[index] = next[target]
  next[target] = temp
  const reordered = next.map((p, idx) => ({ ...p, order: idx + 1 }))
  storeApi.savePhotos(weddingId, reordered)
}

export function StoryEditor() {
  const { db, wedding } = useOwnedWedding()
  if (!wedding) return <Navigate to="/admin" />
  const story = db.loveStories.filter((s) => s.weddingId === wedding.id).sort((a, b) => a.order - b.order)
  return (
    <div>
      <Header wedding={wedding} title="Love Story" />
      <div className="mt-4 space-y-4">
        {story.map((item, i) => (
          <div key={item.id} className="bg-white p-4 rounded-xl border border-stone-200 shadow-sm space-y-3">
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="Năm" value={item.year} onChange={(year) => updateStory(story, i, { ...item, year }, wedding.id)} />
              <Field label="Tiêu đề" value={item.title} onChange={(title) => updateStory(story, i, { ...item, title }, wedding.id)} />
            </div>
            <Field label="Nội dung kỷ niệm" value={item.content} onChange={(content) => updateStory(story, i, { ...item, content }, wedding.id)} />
            <ImageField label="Ảnh kỷ niệm" value={item.image || ''} onChange={(image) => updateStory(story, i, { ...item, image }, wedding.id)} />
            <button className="text-xs text-red-700 font-semibold" onClick={() => storeApi.saveStories(wedding.id, story.filter((_, idx) => idx !== i))}>
              Xóa kỷ niệm này
            </button>
          </div>
        ))}
        <button
          className="bg-[#450b14] text-amber-100 px-4 py-2 rounded-lg text-xs font-sans uppercase tracking-wider font-semibold"
          onClick={() =>
            storeApi.saveStories(wedding.id, [
              ...story,
              { id: uid('story'), weddingId: wedding.id, year: '2024', title: 'Kỷ niệm mới', content: '', order: story.length + 1 },
            ])
          }
        >
          + Thêm cột mốc kỷ niệm
        </button>
      </div>
    </div>
  )
}

function updateStory(list: LoveStoryItem[], index: number, item: LoveStoryItem, weddingId: string) {
  const next = [...list]
  next[index] = item
  storeApi.saveStories(weddingId, next)
}

export function EventsEditor() {
  const { db, wedding } = useOwnedWedding()
  if (!wedding) return <Navigate to="/admin" />
  const events = db.events.filter((e) => e.weddingId === wedding.id).sort((a, b) => a.order - b.order)
  return (
    <div>
      <Header wedding={wedding} title="Sự kiện Lễ Cưới & Tiệc Cưới" />
      <div className="mt-4 space-y-6">
        {events.map((ev, i) => (
          <div key={ev.id} className="bg-white p-5 rounded-xl border border-stone-200 shadow-sm space-y-3">
            <h3 className="serif text-xl text-[#450b14] font-medium">{ev.title}</h3>
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="Tên sự kiện" value={ev.title} onChange={(title) => updateEvent(events, i, { ...ev, title }, wedding.id)} />
              <Field label="Ngày cử hành" type="date" value={ev.date} onChange={(date) => updateEvent(events, i, { ...ev, date }, wedding.id)} />
              <Field label="Giờ bắt đầu" value={ev.time} onChange={(time) => updateEvent(events, i, { ...ev, time }, wedding.id)} />
              <Field label="Địa chỉ tổ chức" value={ev.address} onChange={(address) => updateEvent(events, i, { ...ev, address }, wedding.id)} />
              <div className="sm:col-span-2">
                <Field label="Mô tả phụ (Ví dụ: Đón khách 17:30 · Khai tiệc 18:00)" value={ev.description || ''} onChange={(description) => updateEvent(events, i, { ...ev, description }, wedding.id)} />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function updateEvent(list: WeddingEvent[], index: number, item: WeddingEvent, weddingId: string) {
  const next = [...list]
  next[index] = item
  storeApi.saveEvents(weddingId, next)
}

export function GuestsEditor() {
  const { db, wedding } = useOwnedWedding()
  if (!wedding) return <Navigate to="/admin" />
  const guests = db.guests.filter((g) => g.weddingId === wedding.id)
  const settings = db.settings.find((s) => s.weddingId === wedding.id)

  const [search, setSearch] = useState('')
  const [showAddForm, setShowAddForm] = useState(false)
  const [showBulkModal, setShowBulkModal] = useState(false)
  const [editingGuest, setEditingGuest] = useState<Guest | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null)
  const [copiedAll, setCopiedAll] = useState(false)

  // Single Guest Form State
  const [formName, setFormName] = useState('')
  const [formPrefix, setFormPrefix] = useState('')
  const [formRelation, setFormRelation] = useState('Bạn bè')
  const [formCount, setFormCount] = useState(1)

  // Bulk Import State
  const [bulkText, setBulkText] = useState('')
  const fileInputRef = useRef<HTMLInputElement>(null)

  const openEdit = (g: Guest) => {
    setEditingGuest(g)
    setFormName(g.displayName || g.name)
    setFormPrefix(g.prefix || '')
    setFormRelation(g.relationship || 'Bạn bè')
    setFormCount(g.numberOfGuests || 1)
    setShowAddForm(true)
  }

  const resetForm = () => {
    setEditingGuest(null)
    setFormName('')
    setFormPrefix('')
    setFormRelation('Bạn bè')
    setFormCount(1)
    setShowAddForm(false)
  }

  const saveSingleGuest = () => {
    if (!formName.trim()) return
    const trimmed = formName.trim()
    const baseSlug = slugifyVi(trimmed) || uid('g')

    if (editingGuest) {
      storeApi.upsertGuest({
        ...editingGuest,
        name: trimmed,
        displayName: trimmed,
        prefix: formPrefix.trim() || undefined,
        relationship: formRelation.trim(),
        numberOfGuests: formCount || 1,
      })
    } else {
      const newGuest: Guest = {
        id: uid('guest'),
        weddingId: wedding.id,
        name: trimmed,
        displayName: trimmed,
        prefix: formPrefix.trim() || undefined,
        slug: baseSlug,
        numberOfGuests: formCount || 1,
        relationship: formRelation.trim() || 'Bạn bè',
        status: 'pending',
        createdAt: new Date().toISOString(),
      }
      storeApi.upsertGuest(newGuest)
    }
    resetForm()
  }

  const handleBulkImport = () => {
    if (!bulkText.trim()) return
    const lines = bulkText.split('\n').map((l) => l.trim()).filter(Boolean)
    const rows = lines.map((line) => {
      // Allow format: Name | Prefix | Relationship or CSV format
      const parts = line.split(/[|,\t]/).map((p) => p.trim())
      const name = parts[0] || ''
      const prefix = parts[1] || ''
      const relationship = parts[2] || 'Bạn bè'
      return {
        name,
        displayName: name,
        prefix: prefix || undefined,
        relationship: relationship || 'Bạn bè',
        numberOfGuests: 1,
      }
    }).filter((r) => r.name.length > 0)

    if (rows.length > 0) {
      storeApi.importGuests(wedding.id, rows)
      setBulkText('')
      setShowBulkModal(false)
    }
  }

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = (evt) => {
      const content = evt.target?.result as string
      if (content) {
        setBulkText(content)
      }
    }
    reader.readAsText(file)
  }

  const copyGuestLink = (g: Guest) => {
    const url = guestInviteUrl(wedding.slug, g.slug)
    void navigator.clipboard.writeText(url)
    setCopiedId(g.id)
    setTimeout(() => setCopiedId(null), 2000)
  }

  const copyGuestMessage = (g: Guest) => {
    const url = guestInviteUrl(wedding.slug, g.slug)
    const template =
      settings?.shareMessageTemplate ||
      '💌 {groom} & {bride} trân trọng kính mời {guest} đến chung vui trong ngày trọng đại {date}. Xem thiệp cưới tại: {url}'
    const msg = buildShareMessage(template, {
      groom: wedding.groom.shortName,
      bride: wedding.bride.shortName,
      guest: g.displayName || g.name,
      date: formatWeddingDate(wedding.weddingDate),
      url,
    })
    void navigator.clipboard.writeText(msg)
    setCopiedMsgId(g.id)
    setTimeout(() => setCopiedMsgId(null), 2000)
  }

  const copyAllLinks = () => {
    const text = guests
      .map((g) => `${g.displayName || g.name}: ${guestInviteUrl(wedding.slug, g.slug)}`)
      .join('\n')
    void navigator.clipboard.writeText(text)
    setCopiedAll(true)
    setTimeout(() => setCopiedAll(false), 2000)
  }

  const exportCsv = () => {
    const template =
      settings?.shareMessageTemplate ||
      '💌 {groom} & {bride} trân trọng kính mời {guest} đến chung vui trong ngày trọng đại {date}. Xem thiệp cưới tại: {url}'
    const rows = [
      ['Họ tên / Danh xưng', 'Tiền tố xưng hô', 'Nhóm khách', 'Link thiệp mời', 'Tin nhắn gửi Zalo/SMS'],
      ...guests.map((g) => {
        const url = guestInviteUrl(wedding.slug, g.slug)
        const msg = buildShareMessage(template, {
          groom: wedding.groom.shortName,
          bride: wedding.bride.shortName,
          guest: g.displayName || g.name,
          date: formatWeddingDate(wedding.weddingDate),
          url,
        })
        return [g.displayName || g.name, g.prefix || 'Kính mời', g.relationship || 'Bạn bè', url, msg]
      }),
    ]
    const csvContent =
      '\uFEFF' +
      rows
        .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
        .join('\n')
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = `danh-sach-khach-moi-${wedding.slug}.csv`
    link.click()
  }

  const filtered = guests.filter(
    (g) =>
      g.name.toLowerCase().includes(search.toLowerCase()) ||
      g.displayName.toLowerCase().includes(search.toLowerCase()) ||
      (g.relationship && g.relationship.toLowerCase().includes(search.toLowerCase())),
  )

  return (
    <div>
      <Header wedding={wedding} title="Danh sách & Xuất Link Khách Mời" />

      {/* STATS & ACTION BAR */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-xl border border-stone-200 shadow-sm">
        <div className="flex items-center gap-4">
          <div>
            <span className="text-xs uppercase text-[#7a5a60] font-bold block">Tổng số khách</span>
            <span className="text-xl font-bold text-[#450b14]">{guests.length} khách mời</span>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => {
              resetForm()
              setShowAddForm(true)
            }}
            className="flex items-center gap-1.5 bg-[#450b14] hover:bg-[#5c101d] text-amber-100 px-3.5 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all shadow-sm"
          >
            <Plus size={15} /> Thêm khách mời
          </button>
          <button
            onClick={() => setShowBulkModal(true)}
            className="flex items-center gap-1.5 bg-amber-50 hover:bg-amber-100 text-[#450b14] border border-amber-300 px-3.5 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all shadow-sm"
          >
            <Upload size={15} /> Nhập hàng loạt (CSV/Bảng)
          </button>
          <button
            onClick={exportCsv}
            disabled={guests.length === 0}
            className="flex items-center gap-1.5 bg-stone-100 hover:bg-stone-200 text-stone-800 border border-stone-300 px-3.5 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all shadow-sm disabled:opacity-50"
          >
            <Download size={15} /> Xuất file Excel (CSV)
          </button>
          <button
            onClick={copyAllLinks}
            disabled={guests.length === 0}
            className="flex items-center gap-1.5 bg-stone-100 hover:bg-stone-200 text-stone-800 border border-stone-300 px-3.5 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all shadow-sm disabled:opacity-50"
          >
            {copiedAll ? <Check size={15} className="text-green-600" /> : <Copy size={15} />}
            {copiedAll ? 'Đã chép toàn bộ link!' : 'Copy danh sách link'}
          </button>
        </div>
      </div>

      {/* QUICK TIP BANNER */}
      <div className="mt-3 bg-amber-50/80 border border-amber-200 rounded-xl p-3 text-xs text-amber-900 leading-relaxed flex items-start gap-2">
        <span className="text-base leading-none">💡</span>
        <div>
          <strong>Mẹo gửi link nhanh không cần tạo trước:</strong> Bạn có thể gửi trực tiếp link kèm tên bất kỳ vào đuôi, ví dụ:{' '}
          <code className="bg-amber-200/60 px-1.5 py-0.5 rounded font-mono font-semibold text-[#450b14]">
            {window.location.origin}/w/{wedding.slug}?to=Bạn Huệ
          </code>{' '}
          hoặc{' '}
          <code className="bg-amber-200/60 px-1.5 py-0.5 rounded font-mono font-semibold text-[#450b14]">
            ?to=Em và người thương
          </code>
          . Thiệp sẽ tự động hiển thị đúng tên người đó trên bìa và sổ lưu bút!
        </div>
      </div>

      {/* ADD / EDIT SINGLE GUEST FORM */}
      {showAddForm && (
        <div className="mt-4 bg-white p-5 rounded-xl border border-amber-300 shadow-md">
          <div className="flex justify-between items-center mb-4 border-b pb-2">
            <h3 className="serif text-lg font-bold text-[#450b14]">
              {editingGuest ? 'Chỉnh sửa khách mời' : 'Thêm khách mời mới'}
            </h3>
            <button onClick={resetForm} className="text-stone-400 hover:text-stone-700">
              <X size={18} />
            </button>
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Tên khách mời / Danh xưng hiển thị *
              </label>
              <input
                className="w-full border border-stone-300 rounded-lg px-3 py-2 text-sm outline-none focus:border-[#450b14]"
                placeholder="Ví dụ: Bạn Huệ, Em và người thương, Gia đình anh Nam..."
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                autoFocus
              />
              <p className="text-[11px] text-stone-500 mt-1">
                Tên này sẽ hiển thị trang trọng dưới chữ KÍNH MỜI trên bìa thiệp.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Tiền tố xưng hô (Tùy chọn)
              </label>
              <input
                className="w-full border border-stone-300 rounded-lg px-3 py-2 text-sm outline-none focus:border-[#450b14]"
                placeholder="VD: Kính mời, Thân mời..."
                value={formPrefix}
                onChange={(e) => setFormPrefix(e.target.value)}
              />
              <p className="text-[11px] text-stone-500 mt-1">
                Để trống sẽ dùng mặc định ({settings?.invitationPrefix || 'KÍNH MỜI'}).
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">Nhóm quan hệ</label>
              <input
                className="w-full border border-stone-300 rounded-lg px-3 py-2 text-sm outline-none focus:border-[#450b14]"
                placeholder="Bạn cô dâu, Bạn chú rể, Họ hàng..."
                value={formRelation}
                onChange={(e) => setFormRelation(e.target.value)}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">Số lượng khách dự kiến</label>
              <input
                type="number"
                min={1}
                className="w-full border border-stone-300 rounded-lg px-3 py-2 text-sm outline-none focus:border-[#450b14]"
                value={formCount}
                onChange={(e) => setFormCount(Number(e.target.value))}
              />
            </div>
          </div>

          <div className="mt-4 flex justify-end gap-2">
            <button
              onClick={resetForm}
              className="px-4 py-2 text-xs font-semibold text-stone-600 hover:bg-stone-100 rounded-lg"
            >
              Hủy
            </button>
            <button
              onClick={saveSingleGuest}
              className="bg-[#450b14] hover:bg-[#5c101d] text-amber-100 px-5 py-2 text-xs font-semibold uppercase tracking-wider rounded-lg shadow-sm"
            >
              {editingGuest ? 'Cập nhật' : 'Thêm vào danh sách'}
            </button>
          </div>
        </div>
      )}

      {/* BULK IMPORT MODAL */}
      {showBulkModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl space-y-4">
            <div className="flex justify-between items-center border-b pb-3">
              <h3 className="serif text-xl font-bold text-[#450b14]">Nhập danh sách khách hàng loạt</h3>
              <button onClick={() => setShowBulkModal(false)} className="text-stone-400 hover:text-stone-700">
                <X size={20} />
              </button>
            </div>

            <div className="text-xs text-stone-600 space-y-1">
              <p>
                <strong>Cách 1:</strong> Dán danh sách tên vào ô bên dưới, mỗi người 1 dòng.
              </p>
              <p>
                <strong>Cách 2:</strong> Định dạng chi tiết theo cột (cách nhau bởi dấu phẩy <code>,</code> hoặc thanh đứng <code>|</code>):
                <br />
                <code>Tên khách mời | Tiền tố | Nhóm quan hệ</code>
              </p>
            </div>

            <textarea
              className="w-full h-44 border border-stone-300 rounded-xl p-3 text-sm font-mono outline-none focus:border-[#450b14]"
              placeholder={`Bạn Huệ\nEm và người thương | Thân mời | Bạn cô dâu\nGia đình anh Nam | Kính mời | Kính mời | Bạn chú rể`}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
            />

            <div className="flex justify-between items-center pt-2">
              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,.txt"
                  className="hidden"
                  onChange={handleFileUpload}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="text-xs text-stone-700 hover:text-[#450b14] font-medium flex items-center gap-1.5 underline"
                >
                  <FileSpreadsheet size={15} /> Tải lên từ file .CSV / .TXT
                </button>
              </div>

              <div className="flex gap-2">
                <button
                  onClick={() => setShowBulkModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-stone-600 hover:bg-stone-100 rounded-lg"
                >
                  Đóng
                </button>
                <button
                  onClick={handleBulkImport}
                  disabled={!bulkText.trim()}
                  className="bg-[#450b14] hover:bg-[#5c101d] text-amber-100 px-5 py-2 text-xs font-semibold uppercase tracking-wider rounded-lg shadow-sm disabled:opacity-50"
                >
                  Xác nhận thêm
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SEARCH & TABLE LIST */}
      <div className="mt-4 bg-white rounded-xl border border-stone-200 shadow-sm overflow-hidden">
        <div className="p-3 border-b flex items-center gap-2 bg-stone-50/50">
          <Search size={16} className="text-stone-400" />
          <input
            className="flex-1 bg-transparent text-sm outline-none"
            placeholder="Tìm kiếm khách mời theo tên hoặc nhóm quan hệ..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {search && (
            <button onClick={() => setSearch('')} className="text-xs text-stone-400 hover:text-stone-600">
              Xóa lọc
            </button>
          )}
        </div>

        {filtered.length === 0 ? (
          <div className="p-8 text-center text-stone-500 text-sm">
            {search ? 'Không tìm thấy khách mời nào phù hợp.' : 'Chưa có khách mời nào. Hãy nhấn "+ Thêm khách mời" hoặc "Nhập hàng loạt".'}
          </div>
        ) : (
          <div className="divide-y divide-stone-100 text-sm">
            {filtered.map((g) => {
              return (
                <div key={g.id} className="p-3.5 hover:bg-amber-50/20 flex flex-wrap items-center justify-between gap-3 transition-colors">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-stone-900 text-base">
                        {g.displayName || g.name}
                      </span>
                      {g.prefix && (
                        <span className="text-[10px] bg-stone-100 text-stone-600 px-1.5 py-0.5 rounded font-mono uppercase">
                          {g.prefix}
                        </span>
                      )}
                      <span className="text-xs text-[#7a5a60] bg-amber-50 border border-amber-200/60 px-2 py-0.5 rounded-full font-medium">
                        {g.relationship || 'Khách mời'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-stone-500 font-mono">
                      <span>/w/{wedding.slug}/{g.slug}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {/* COPY LINK BUTTON */}
                    <button
                      onClick={() => copyGuestLink(g)}
                      className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white hover:bg-stone-50 text-xs font-medium text-stone-700 shadow-2xs transition-colors"
                      title="Sao chép link gửi thiệp"
                    >
                      {copiedId === g.id ? <Check size={14} className="text-green-600" /> : <Copy size={14} />}
                      <span>{copiedId === g.id ? 'Đã copy!' : 'Copy Link'}</span>
                    </button>

                    {/* COPY ZALO MESSAGE BUTTON */}
                    <button
                      onClick={() => copyGuestMessage(g)}
                      className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-200 bg-amber-50/60 hover:bg-amber-100 text-xs font-medium text-[#450b14] shadow-2xs transition-colors"
                      title="Sao chép tin nhắn mời mẫu kèm link gửi qua Zalo/Facebook"
                    >
                      {copiedMsgId === g.id ? <Check size={14} className="text-green-600" /> : <Copy size={14} />}
                      <span>{copiedMsgId === g.id ? 'Đã chép tin nhắn!' : 'Tin nhắn Zalo'}</span>
                    </button>

                    {/* PREVIEW LINK BUTTON */}
                    <Link
                      to={`/w/${wedding.slug}/${g.slug}`}
                      target="_blank"
                      className="p-1.5 rounded-lg border border-stone-200 hover:bg-stone-100 text-stone-600 transition-colors"
                      title="Mở xem thiệp của khách này"
                    >
                      <ExternalLink size={15} />
                    </Link>

                    {/* EDIT BUTTON */}
                    <button
                      onClick={() => openEdit(g)}
                      className="p-1.5 rounded-lg border border-stone-200 hover:bg-stone-100 text-stone-600 transition-colors"
                      title="Chỉnh sửa tên & thông tin"
                    >
                      <Edit2 size={15} />
                    </button>

                    {/* DELETE BUTTON */}
                    <button
                      onClick={() => {
                        if (confirm(`Bạn có chắc muốn xóa khách "${g.displayName || g.name}" không?`)) {
                          storeApi.deleteGuest(g.id)
                        }
                      }}
                      className="p-1.5 rounded-lg border border-red-100 text-red-600 hover:bg-red-50 transition-colors"
                      title="Xóa khách"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}

export function RsvpAdmin() {
  const { db, wedding } = useOwnedWedding()
  if (!wedding) return <Navigate to="/admin" />
  const rsvps = db.rsvps.filter((r) => r.weddingId === wedding.id)
  return (
    <div>
      <Header wedding={wedding} title="Xác nhận tham dự (RSVP)" />
      <div className="mt-4 space-y-3">
        {rsvps.map((r) => (
          <div key={r.id} className="bg-white p-4 rounded-xl border border-stone-200 shadow-sm flex justify-between items-center">
            <div>
              <p className="font-bold">{r.name}</p>
              <p className="text-xs text-[var(--muted)]">Số người tham dự: {r.numberOfGuests}</p>
            </div>
            <span className={`px-3 py-1 rounded-full text-xs font-semibold ${r.attendance === 'yes' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
              {r.attendance === 'yes' ? 'Tham dự' : 'Không thể đến'}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

export function WishesAdmin() {
  const { db, wedding } = useOwnedWedding()
  if (!wedding) return <Navigate to="/admin" />
  const wishes = db.wishes.filter((w) => w.weddingId === wedding.id)
  const cloudActive = isCloudConfigured()
  const [syncing, setSyncing] = useState(false)

  const handleSync = async () => {
    setSyncing(true)
    try {
      await fetchOnlineWishes(wedding.id)
    } finally {
      setSyncing(false)
    }
  }

  return (
    <div>
      <Header wedding={wedding} title="Lời chúc Sổ Lưu Bút" />

      {/* CLOUD STATUS & SYNC BUTTON */}
      <div className="mt-4 p-4 rounded-xl border border-stone-200 bg-white shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span
            className={`w-3 h-3 rounded-full ${
              cloudActive ? 'bg-green-500 animate-pulse' : 'bg-amber-400'
            }`}
          />
          <div>
            <p className="text-xs font-bold text-stone-900">
              {cloudActive ? 'Đang đồng bộ trực tuyến với Supabase' : 'Chế độ lưu trữ cục bộ (Local Mode)'}
            </p>
            <p className="text-[11px] text-stone-500">
              {cloudActive
                ? 'Mọi lời chúc khách gửi qua internet sẽ được đồng bộ tức thì cho tất cả mọi người.'
                : 'Để khách mời từ máy khác cũng thấy lời chúc của nhau, bạn có thể điền VITE_SUPABASE_URL & KEY vào file .env.'}
            </p>
          </div>
        </div>

        {cloudActive && (
          <button
            onClick={handleSync}
            disabled={syncing}
            className="flex items-center gap-1.5 text-xs bg-stone-100 hover:bg-stone-200 text-stone-700 px-3 py-1.5 rounded-lg border border-stone-300 font-semibold transition-all disabled:opacity-50"
          >
            <RefreshCw size={13} className={syncing ? 'animate-spin' : ''} />
            {syncing ? 'Đang tải lời chúc...' : 'Đồng bộ từ máy chủ'}
          </button>
        )}
      </div>

      {/* WISHES LIST */}
      <div className="mt-4 space-y-3">
        {wishes.length === 0 ? (
          <div className="bg-white p-8 rounded-xl border border-stone-200 text-center text-sm text-stone-500">
            Chưa có lời chúc nào trong Sổ lưu bút.
          </div>
        ) : (
          wishes.map((w) => (
            <div key={w.id} className="bg-white p-4 rounded-xl border border-stone-200 shadow-sm space-y-2">
              <p className="serif italic text-stone-800 text-sm leading-relaxed">“{w.message}”</p>
              <div className="flex justify-between items-center text-xs text-[var(--muted)] pt-1 border-t border-stone-100">
                <span className="font-bold text-[#450b14]">— {w.name}</span>
                <div className="flex items-center gap-3">
                  <span className="text-[11px] text-stone-400">
                    {new Date(w.createdAt).toLocaleDateString('vi-VN')}
                  </span>
                  <button
                    className="text-red-700 font-semibold hover:underline"
                    onClick={() => {
                      if (confirm(`Bạn có chắc muốn xóa lời chúc của "${w.name}"?`)) {
                        storeApi.deleteWish(w.id)
                      }
                    }}
                  >
                    Xóa
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  )
}

export function GiftAdmin() {
  const { db, wedding } = useOwnedWedding()
  if (!wedding) return <Navigate to="/admin" />
  const banks = db.bankAccounts.filter((b) => b.weddingId === wedding.id)
  return (
    <div>
      <Header wedding={wedding} title="Thông tin Mừng cưới & Mã QR" />
      <div className="mt-4 space-y-4">
        {banks.map((b, i) => (
          <div key={b.id} className="bg-white p-5 rounded-xl border border-stone-200 shadow-sm space-y-3">
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="Tên ngân hàng" value={b.bankName} onChange={(bankName) => updateBank(banks, i, { ...b, bankName }, wedding.id)} />
              <Field label="Tên chủ tài khoản" value={b.accountName} onChange={(accountName) => updateBank(banks, i, { ...b, accountName }, wedding.id)} />
              <Field label="Số tài khoản" value={b.accountNumber} onChange={(accountNumber) => updateBank(banks, i, { ...b, accountNumber }, wedding.id)} />
            </div>
            <ImageField label="Mã QR Chuyển Khoản" value={b.qrImage || ''} onChange={(qrImage) => updateBank(banks, i, { ...b, qrImage }, wedding.id)} />
            <button className="text-xs text-red-700 font-semibold" onClick={() => storeApi.saveBanks(wedding.id, banks.filter((_, idx) => idx !== i))}>
              Xóa tài khoản này
            </button>
          </div>
        ))}
        <button
          className="bg-[#450b14] text-amber-100 px-4 py-2 rounded-lg text-xs font-sans uppercase tracking-wider font-semibold"
          onClick={() =>
            storeApi.saveBanks(wedding.id, [
              ...banks,
              { id: uid('bank'), weddingId: wedding.id, bankName: 'Vietcombank', accountName: wedding.groom.name, accountNumber: '0123456789', forPerson: 'both' },
            ])
          }
        >
          + Thêm tài khoản ngân hàng
        </button>
      </div>
    </div>
  )
}

function updateBank(list: BankAccount[], index: number, item: BankAccount, weddingId: string) {
  const next = [...list]
  next[index] = item
  storeApi.saveBanks(weddingId, next)
}

export function TemplateAdmin() {
  const { wedding } = useOwnedWedding()
  if (!wedding) return <Navigate to="/admin" />
  return (
    <div>
      <Header wedding={wedding} title="Chọn Template" />
      <div className="grid sm:grid-cols-2 gap-4 mt-4">
        {templateOptions.map((t) => (
          <button
            key={t.id}
            className={`p-5 text-left rounded-xl border bg-white shadow-sm transition-all ${wedding.templateId === t.id ? 'border-[#450b14] ring-2 ring-[#450b14]/20' : 'border-stone-200'}`}
            onClick={() => storeApi.saveWedding({ ...wedding, templateId: t.id })}
          >
            <h3 className="serif text-xl font-bold">{t.name}</h3>
          </button>
        ))}
      </div>
    </div>
  )
}

export function ThemeAdmin() {
  const { wedding } = useOwnedWedding()
  if (!wedding) return <Navigate to="/admin" />
  return (
    <div>
      <Header wedding={wedding} title="Màu sắc Theme" />
      <div className="grid sm:grid-cols-3 gap-4 mt-4">
        {Object.entries(themes).map(([id, t]) => (
          <button
            key={id}
            className={`p-4 rounded-xl border bg-white shadow-sm text-left ${wedding.themeId === id ? 'border-[#450b14] ring-2 ring-[#450b14]/20' : 'border-stone-200'}`}
            onClick={() => storeApi.saveWedding({ ...wedding, themeId: id as ThemeId })}
          >
            <div className="flex gap-2 mb-2">
              <span className="w-5 h-5 rounded-full" style={{ background: t.primary }} />
              <span className="w-5 h-5 rounded-full" style={{ background: t.secondary }} />
              <span className="w-5 h-5 rounded-full" style={{ background: t.background }} />
            </div>
            <p className="serif font-semibold">{t.name}</p>
          </button>
        ))}
      </div>
    </div>
  )
}

export function SettingsAdmin() {
  const { db, wedding } = useOwnedWedding()
  if (!wedding) return <Navigate to="/admin" />
  const settings = db.settings.find((s) => s.weddingId === wedding.id)!
  const saveS = (s: WeddingSettings) => storeApi.saveSettings(s)

  const [testPlaying, setTestPlaying] = useState(false)
  const testAudioRef = useRef<HTMLAudioElement | null>(null)

  useEffect(() => {
    return () => {
      if (testAudioRef.current) {
        testAudioRef.current.pause()
        testAudioRef.current = null
      }
    }
  }, [])

  const toggleTestPlay = () => {
    if (testPlaying) {
      testAudioRef.current?.pause()
      setTestPlaying(false)
    } else {
      const url = getDirectAudioUrl(wedding.musicUrl)
      if (!url) {
        alert('Vui lòng nhập link MP3 hoặc chọn bài hát có sẵn để nghe thử.')
        return
      }
      if (testAudioRef.current) {
        testAudioRef.current.pause()
      }
      const audio = new Audio(url)
      testAudioRef.current = audio
      audio.volume = wedding.musicVolume ?? 0.5
      void audio.play().then(() => setTestPlaying(true)).catch(() => {
        alert('Không thể phát link này trực tiếp. Vui lòng kiểm tra lại link hoặc chọn bài hát mẫu có sẵn.')
        setTestPlaying(false)
      })
      audio.onended = () => setTestPlaying(false)
    }
  }

  return (
    <div>
      <Header wedding={wedding} title="Cài đặt thiệp & Nhạc nền" />
      <div className="bg-white p-5 rounded-xl border border-stone-200 shadow-sm mt-4 space-y-5">
        <Field label="Slug URL thiệp" value={wedding.slug} onChange={(slug) => storeApi.saveWedding({ ...wedding, slug: slugifyVi(slug) })} />
        <Field label="Lời xưng hô / Tiêu đề kính mời (VD: Kính mời, Trân trọng kính mời)" value={settings.invitationPrefix || ''} onChange={(invitationPrefix) => saveS({ ...settings, invitationPrefix })} />
        <Field label="Tên khách mời mặc định (khi mở link chung không có tên riêng)" value={settings.defaultGuestLabel || ''} onChange={(defaultGuestLabel) => saveS({ ...settings, defaultGuestLabel })} />
        <Field label="Tiêu đề bìa thiệp (Cover)" value={settings.coverTitle} onChange={(coverTitle) => saveS({ ...settings, coverTitle })} />

        {/* CÀI ĐẶT NHẠC NỀN */}
        <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/40 space-y-3">
          <div className="flex justify-between items-center">
            <h3 className="serif text-lg font-bold text-[#450b14] flex items-center gap-2">
              <Volume2 size={18} /> Cài đặt Nhạc Nền Thiệp Cưới
            </h3>
            {wedding.musicUrl && !extractYouTubeId(wedding.musicUrl) && (
              <button
                type="button"
                onClick={toggleTestPlay}
                className="flex items-center gap-1.5 text-xs bg-white border border-amber-300 px-3 py-1.5 rounded-lg text-[#450b14] font-semibold hover:bg-amber-100 transition-colors shadow-2xs"
              >
                {testPlaying ? <Pause size={14} className="text-amber-800" /> : <Play size={14} className="text-amber-800" />}
                {testPlaying ? 'Tạm dừng nghe thử' : 'Nghe thử nhạc'}
              </button>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">
              Chọn nhanh bài hát cưới phổ biến:
            </label>
            <select
              className="w-full border border-stone-300 rounded-lg px-3 py-2 text-sm bg-white outline-none focus:border-[#450b14]"
              value={wedding.musicUrl || '/music/vay-cuoi.mp3'}
              onChange={(e) => {
                if (testPlaying) {
                  testAudioRef.current?.pause()
                  setTestPlaying(false)
                }
                storeApi.saveWedding({ ...wedding, musicUrl: e.target.value, musicEnabled: true })
              }}
            >
              {WEDDING_MUSIC_PRESETS.map((p) => (
                <option key={p.url} value={p.url}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <Field
              label="Hoặc dán Link nhạc riêng của bạn (MP3, Google Drive, YouTube):"
              value={wedding.musicUrl || ''}
              onChange={(musicUrl) => storeApi.saveWedding({ ...wedding, musicUrl, musicEnabled: true })}
            />
            <div className="text-[11px] text-stone-600 mt-2 space-y-1 bg-white/80 p-2.5 rounded-lg border border-stone-200">
              <p>
                <strong>Hỗ trợ:</strong>
              </p>
              <ul className="list-disc pl-4 space-y-0.5">
                <li>Link file MP3 trực tiếp (VD: <code>https://domain.com/nhac.mp3</code> hoặc <code>/music/vay-cuoi.mp3</code>)</li>
                <li>Link chia sẻ <strong>Google Drive</strong> (hệ thống tự động chuyển đổi thành luồng phát trực tiếp)</li>
                <li>Link video <strong>YouTube</strong> (hệ thống nhúng trình phát ẩn tự phát khi mở thiệp)</li>
                <li>Link chia sẻ <strong>Dropbox</strong></li>
              </ul>
              <p className="text-[#8c2432] italic">
                * Lưu ý: Không dùng link trang web HTML ZingMP3 vì ZingMP3 chặn không cho phép website bên ngoài phát bài hát.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-4 pt-1">
            <label className="flex items-center gap-2 text-xs font-semibold text-stone-800">
              <input
                type="checkbox"
                checked={wedding.musicEnabled ?? true}
                onChange={(e) => storeApi.saveWedding({ ...wedding, musicEnabled: e.target.checked })}
              />{' '}
              Kích hoạt nhạc nền
            </label>
            <label className="flex items-center gap-2 text-xs font-semibold text-stone-800">
              <input
                type="checkbox"
                checked={wedding.musicAutoplay ?? true}
                onChange={(e) => storeApi.saveWedding({ ...wedding, musicAutoplay: e.target.checked })}
              />{' '}
              Tự động phát khi bấm "Mở thiệp"
            </label>
          </div>
        </div>

        {/* XUẤT SAO LƯU DỮ LIỆU ĐỂ DEPLOY / LƯU TRỮ */}
        <div className="p-4 rounded-xl border border-stone-200 bg-stone-50/70 space-y-2">
          <h3 className="serif text-base font-bold text-stone-800">
            📦 Sao lưu dữ liệu Database (JSON)
          </h3>
          <p className="text-xs text-stone-600 leading-relaxed">
            Các chỉnh sửa trên máy bạn đang được lưu tại trình duyệt này (LocalStorage). Bạn có thể tải file sao lưu toàn bộ cơ sở dữ liệu hiện tại (thông tin cưới, album, khách mời, lời chúc) để lưu trữ hoặc chuyển sang máy khác:
          </p>
          <div className="pt-1">
            <button
              type="button"
              onClick={() => {
                const blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' })
                const a = document.createElement('a')
                a.href = URL.createObjectURL(blob)
                a.download = `wedding-database-${wedding.slug}.json`
                a.click()
              }}
              className="text-xs bg-white border border-stone-300 hover:bg-stone-100 text-stone-800 px-3.5 py-2 rounded-lg font-semibold transition-colors flex items-center gap-1.5 shadow-2xs"
            >
              <Download size={14} /> Tải toàn bộ Database hiện tại (.JSON)
            </button>
          </div>
        </div>

        <div className="pt-4 border-t">
          <button className="text-xs text-red-700 font-bold underline" onClick={() => storeApi.reset()}>
            Reset dữ liệu về mặc định demo
          </button>
        </div>
      </div>
    </div>
  )
}

function Header({ wedding, title }: { wedding: Wedding; title?: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <p className="text-xs tracking-widest uppercase text-[var(--muted)]">{title || 'Tổng quan'}</p>
        <h1 className="serif text-3xl text-[#450b14] font-medium">
          {wedding.groom.shortName} & {wedding.bride.shortName}
        </h1>
      </div>
      <div className="flex gap-2 text-xs uppercase tracking-widest font-semibold">
        <Link className="border border-stone-300 bg-white px-3.5 py-2 rounded-lg hover:bg-stone-50" to={`/preview/${wedding.id}`} target="_blank">
          👁️ Xem trước
        </Link>
        <Link className="border border-stone-300 bg-white px-3.5 py-2 rounded-lg hover:bg-stone-50" to={`/w/${wedding.slug}`} target="_blank">
          🔗 Public link
        </Link>
        <button
          className="bg-[#450b14] text-amber-100 px-4 py-2 rounded-lg hover:bg-[#5c101d]"
          onClick={() => storeApi.saveWedding({ ...wedding, status: wedding.status === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED' })}
        >
          {wedding.status === 'PUBLISHED' ? 'Đã Xuất Bản (Published)' : 'Đang Bản Nháp (Draft)'}
        </button>
      </div>
    </div>
  )
}

function EditorForm({
  wedding,
  children,
}: {
  wedding: Wedding
  children: (draft: Wedding, set: (w: Wedding) => void) => ReactNode
}) {
  const [draft, setDraft] = useState(wedding)
  const [saved, setSaved] = useState(false)
  return (
    <div>
      <Header wedding={wedding} title="Thông tin Cô dâu & Chú rể" />
      <div className="bg-white p-6 mt-4 rounded-xl border border-stone-200 shadow-sm">{children(draft, setDraft)}</div>
      <div className="flex items-center gap-3 mt-6">
        <button
          className="bg-[#450b14] hover:bg-[#5c101d] text-amber-100 px-6 py-3 rounded-xl text-xs font-sans tracking-widest uppercase font-semibold shadow-md transition-all"
          onClick={() => {
            storeApi.saveWedding(draft)
            setSaved(true)
            setTimeout(() => setSaved(false), 3000)
          }}
        >
          💾 Lưu thay đổi
        </button>
        {saved && <span className="text-xs text-green-700 font-bold">✓ Đã lưu thành công!</span>}
        <Link className="border border-stone-300 bg-white px-5 py-3 rounded-xl text-xs uppercase font-semibold text-stone-700 hover:bg-stone-50" to={`/w/${wedding.slug}`} target="_blank">
          Xem kết quả công khai
        </Link>
      </div>
    </div>
  )
}

function PersonFields({
  title,
  person,
  onChange,
}: {
  title: string
  person: Wedding['groom']
  onChange: (p: Wedding['groom']) => void
}) {
  return (
    <div className="space-y-3 bg-stone-50 p-4 rounded-xl border border-stone-200">
      <h3 className="serif text-xl text-[#450b14] font-medium border-b pb-1.5">{title}</h3>
      <Field label="Họ tên đầy đủ" value={person.name} onChange={(name) => onChange({ ...person, name })} />
      <Field label="Tên gọi ngắn" value={person.shortName} onChange={(shortName) => onChange({ ...person, shortName })} />
      <Field label="Tên Bố" value={person.father || ''} onChange={(father) => onChange({ ...person, father })} />
      <Field label="Tên Mẹ" value={person.mother || ''} onChange={(mother) => onChange({ ...person, mother })} />
      <Field label="Tên gia đình" value={person.family || ''} onChange={(family) => onChange({ ...person, family })} />
      <ImageField label="Ảnh đại diện Avatar" value={person.avatar || ''} onChange={(avatar) => onChange({ ...person, avatar })} />
    </div>
  )
}

function Field({
  label,
  value,
  onChange,
  type = 'text',
}: {
  label: string
  value: string
  onChange: (v: string) => void
  type?: string
}) {
  return (
    <label className="block text-sm">
      <span className="text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1 block">{label}</span>
      <input
        className="w-full border border-stone-300 rounded-lg px-3 py-2 text-sm bg-white outline-none focus:border-[#450b14] focus:ring-1 focus:ring-[#450b14]"
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  )
}

function ImageField({ label, value, onChange, weddingId }: { label: string; value: string; onChange: (v: string) => void; weddingId?: string }) {
  const { weddingId: routeWeddingId } = useParams()
  const { db } = useStore()
  const [uploading, setUploading] = useState(false)
  const resolvedWeddingId = weddingId || routeWeddingId || db.weddings[0]?.id || 'default'

  return (
    <div className="space-y-1.5 border border-stone-200 p-3.5 rounded-xl bg-stone-50/50">
      <span className="text-xs font-semibold uppercase tracking-wider text-[#450b14] block">{label}</span>
      {value && (
        <div className="relative w-32 h-32 rounded-lg overflow-hidden border border-stone-300 shadow-sm my-2 bg-stone-200">
          <img src={value} alt={label} className="w-full h-full object-cover" />
        </div>
      )}
      <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
        <label className="cursor-pointer bg-[#450b14] hover:bg-[#5c101d] text-amber-100 text-xs py-2.5 px-4 rounded-lg font-semibold tracking-wider uppercase inline-flex items-center justify-center gap-1.5 shadow-sm transition-colors">
          {uploading ? '⏳ Đang tải...' : '📷 Upload từ máy tính'}
          <input
            type="file"
            accept="image/*"
            disabled={uploading}
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (!file) return
              setUploading(true)
              void compressImage(file)
                .then((r) => uploadImageToCloud(r.dataUrl, file.name, resolvedWeddingId))
                .then((finalUrl) => onChange(finalUrl))
                .finally(() => setUploading(false))
            }}
          />
        </label>
        <input
          className="flex-1 border border-stone-300 rounded-lg px-3 py-2 text-xs bg-white focus:outline-none focus:border-[#450b14]"
          placeholder="Hoặc dán link ảnh URL..."
          value={value.startsWith('data:') ? '[Đã nén & lưu ảnh upload trực tiếp]' : value}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
    </div>
  )
}
