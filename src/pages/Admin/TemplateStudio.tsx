import { useState, useRef, useId, useEffect } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  Upload,
  Image as ImageIcon,
  Save,
  Eye,
  Sparkles,
  Trash2,
  ExternalLink,
  Music,
  Palette,
  LayoutTemplate,
  Heart,
  Calendar,
  CreditCard,
  RefreshCw,
  X,
  CheckCircle2,
  FolderUp,
  Smartphone,
  Monitor,
  Star,
  FileDown,
  Layers,
  Share2,
  Cloud,
  AlertCircle,
  Check,
} from 'lucide-react'
import { templateOptions, themes } from '../../themes'
import { compressImage, uploadImageToCloud } from '../../services/storage/StorageService'
import { storeApi, useStore } from '../../services/wedding/store'
import type { BankAccount, Photo, ThemeId, Wedding, WeddingSettings } from '../../types'
import { formatBytes, packToUrlSafe, uid } from '../../utils'
import { WeddingRenderer } from '../../templates/WeddingRenderer'
import { getSupabaseCredentials, isSupabaseConfigured, saveSupabaseCredentials } from '../../services/supabase/client'
import { syncService } from '../../services/supabase/syncService'

// Danh sách bài hát đám cưới mẫu chất lượng
const PRESET_SONGS = [
  { name: 'Váy Cưới (Mặc định)', url: '/music/vay-cuoi.mp3' },
  { name: 'Beautiful In White – Shane Filan', url: 'https://cdn.pixabay.com/download/audio/2022/05/16/audio_c9794cb1a3.mp3?filename=wedding-love-112194.mp3' },
  { name: 'A Thousand Years (Acoustic Piano)', url: 'https://cdn.pixabay.com/download/audio/2022/02/07/audio_d0a13f69d2.mp3?filename=romantic-wedding-103328.mp3' },
  { name: 'Until I Found You (Romantic)', url: 'https://cdn.pixabay.com/download/audio/2021/11/01/audio_0066b57954.mp3?filename=inspiring-cinematic-ambient-116199.mp3' },
]

// Bộ ảnh mẫu cưới chất lượng cao để làm demo template
const SAMPLE_WEDDING_PHOTOS = [
  'https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1511285560929-80b456fea0bc?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1583939003579-730e3918a45a?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1465495976277-4387d4b0b4c6?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1520854221256-17451cc331bf?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1606800052052-a08af7148866?auto=format&fit=crop&w=1200&q=80',
]

export function TemplateStudio() {
  const { weddingId } = useParams()
  const navigate = useNavigate()
  const { db } = useStore()

  // Tìm wedding theo weddingId hoặc chọn wedding đầu tiên
  const currentWedding = weddingId
    ? db.weddings.find((w) => w.id === weddingId)
    : db.weddings[0]

  if (!currentWedding) {
    return (
      <div className="min-h-screen bg-[#f8f5ef] p-8 flex items-center justify-center">
        <div className="bg-white p-8 rounded-2xl shadow-sm max-w-md text-center">
          <p className="text-4xl mb-4">💒</p>
          <h2 className="serif text-2xl text-[#450b14] font-bold">Chưa có dự án thiệp cưới</h2>
          <p className="text-sm text-stone-600 mt-2">Hãy tạo mới một dự án để bắt đầu quản trị và thiết lập template.</p>
          <button
            onClick={() => {
              const newW = storeApi.createWedding('user-demo', {
                groom: { name: 'Đặng Hoàng Long', shortName: 'Hoàng Long', showBirthDate: true, showFamily: true },
                bride: { name: 'Vũ Bảo Ngọc', shortName: 'Bảo Ngọc', showBirthDate: true, showFamily: true },
              })
              navigate(`/admin/weddings/${newW.id}/template-studio`)
            }}
            className="mt-6 bg-[#450b14] text-amber-100 px-6 py-2.5 rounded-xl text-xs uppercase tracking-wider font-semibold hover:bg-[#5c101d] transition-all"
          >
            + Tạo Template Mẫu Mới
          </button>
        </div>
      </div>
    )
  }

  return <TemplateStudioInner key={currentWedding.id} wedding={currentWedding} />
}

function TemplateStudioInner({ wedding }: { wedding: Wedding }) {
  const { db } = useStore()
  const navigate = useNavigate()

  // State các thông tin
  const [draftWedding, setDraftWedding] = useState<Wedding>(wedding)
  const [photos, setPhotos] = useState<Photo[]>(
    db.photos.filter((p) => p.weddingId === wedding.id).sort((a, b) => a.order - b.order)
  )
  const existingBank = db.bankAccounts.find((b) => b.weddingId === wedding.id) || {
    id: uid('bank'),
    weddingId: wedding.id,
    bankName: 'MB Bank',
    accountName: wedding.groom?.name || 'Chú rể',
    accountNumber: '0988888888',
    qrImage: '',
    forPerson: 'both' as const,
  }
  const [bank, setBank] = useState<BankAccount>(existingBank)

  const existingSettings = db.settings.find((s) => s.weddingId === wedding.id) || {
    weddingId: wedding.id,
    coverTitle: 'Trân trọng kính mời',
    invitationPrefix: 'Kính mời',
    defaultGuestLabel: '',
    shareMessageTemplate:
      '💌 {groom} & {bride} trân trọng kính mời {guest} đến chung vui trong ngày trọng đại {date}. Thiệp mời: {url}',
  }
  const [settings, setSettings] = useState<WeddingSettings>(existingSettings)

  // Tự động đồng bộ state cục bộ khi Supabase pull về phiên bản mới hơn
  const lastSyncedRef = useRef<string>(wedding.updatedAt || '')
  useEffect(() => {
    if (wedding.updatedAt && wedding.updatedAt !== lastSyncedRef.current) {
      const incomingTime = new Date(wedding.updatedAt).getTime()
      const currentTime = lastSyncedRef.current ? new Date(lastSyncedRef.current).getTime() : 0
      if (incomingTime > currentTime) {
        lastSyncedRef.current = wedding.updatedAt
        setDraftWedding(wedding)
        setPhotos(db.photos.filter((p) => p.weddingId === wedding.id).sort((a, b) => a.order - b.order))
        const latestBank = db.bankAccounts.find((b) => b.weddingId === wedding.id)
        if (latestBank) setBank(latestBank)
        const latestSettings = db.settings.find((s) => s.weddingId === wedding.id)
        if (latestSettings) setSettings(latestSettings)
      }
    }
  }, [wedding, db.photos, db.bankAccounts, db.settings])

  // Tabs
  const [activeTab, setActiveTab] = useState<'all' | 'info' | 'key-images' | 'album' | 'design'>('all')

  // Notification Toast & Live Preview Modal
  const [saveToast, setSaveToast] = useState<string | null>(null)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [previewDevice, setPreviewDevice] = useState<'mobile' | 'desktop'>('mobile')
  const [uploadingCount, setUploadingCount] = useState(0)

  // Cloud Sync Modal & Share Link States
  const [cloudModalOpen, setCloudModalOpen] = useState(false)
  const [supabaseUrlInput, setSupabaseUrlInput] = useState(getSupabaseCredentials().url)
  const [supabaseKeyInput, setSupabaseKeyInput] = useState(getSupabaseCredentials().key)
  const [syncingCloud, setSyncingCloud] = useState(false)
  const [copyingLink, setCopyingLink] = useState(false)

  // File import ref
  const importFileRef = useRef<HTMLInputElement>(null)

  const triggerToast = (msg: string) => {
    setSaveToast(msg)
    setTimeout(() => setSaveToast(null), 3500)
  }

  // Sao chép link chia sẻ tức thì có mã hóa toàn bộ dữ liệu (Mọi thiết bị đều mở được không cần database)
  const handleCopyShareLink = async () => {
    setCopyingLink(true)
    try {
      const existingEvents = db.events.filter((e) => e.weddingId === wedding.id).sort((a, b) => a.order - b.order)
      const pack = {
        wedding: draftWedding,
        photos,
        bankAccounts: [bank],
        events: existingEvents,
        settings,
        loveStory: db.loveStories.filter((s) => s.weddingId === wedding.id),
        guests: [],
        rsvps: [],
        wishes: [],
      }
      const encoded = await packToUrlSafe(pack)
      const shareUrl = `${window.location.origin}/w/${draftWedding.slug}#share=${encoded}`
      await navigator.clipboard.writeText(shareUrl)
      triggerToast('✓ ĐÃ SAO CHÉP LINK CHIA SẺ! Gửi link này cho bạn bè, mở trên mọi điện thoại & máy tính đều hiển thị thiệp ngay lập tức!')
    } catch (err) {
      console.error('Lỗi copy link chia sẻ:', err)
      triggerToast('❌ Không thể tạo link chia sẻ.')
    } finally {
      setCopyingLink(false)
    }
  }

  // Kết nối và đồng bộ Supabase Cloud
  const handleSaveSupabase = async () => {
    saveSupabaseCredentials(supabaseUrlInput, supabaseKeyInput)
    if (!isSupabaseConfigured()) {
      triggerToast('⚠️ Vui lòng nhập đúng Project URL và Anon Key của Supabase.')
      return
    }

    setSyncingCloud(true)
    try {
      const existingEvents = db.events.filter((e) => e.weddingId === wedding.id).sort((a, b) => a.order - b.order)
      const pack = {
        wedding: draftWedding,
        photos,
        bankAccounts: [bank],
        events: existingEvents,
        settings,
        loveStory: db.loveStories.filter((s) => s.weddingId === wedding.id),
        guests: db.guests.filter((g) => g.weddingId === wedding.id),
        rsvps: db.rsvps.filter((r) => r.weddingId === wedding.id),
        wishes: db.wishes.filter((w) => w.weddingId === wedding.id),
      }
      const ok = await syncService.pushWedding(pack)
      if (ok) {
        triggerToast('✓ Đã kết nối và đẩy toàn bộ dữ liệu thiệp cưới lên Cloud Supabase thành công!')
        setCloudModalOpen(false)
      } else {
        triggerToast('❌ Kết nối Supabase thất bại. Vui lòng kiểm tra lại URL, Key và bảng wedding_snapshots.')
      }
    } catch (e) {
      triggerToast('❌ Có lỗi xảy ra khi đẩy dữ liệu lên Supabase.')
    } finally {
      setSyncingCloud(false)
    }
  }

  // Xóa sạch dữ liệu mẫu cũ để bắt đầu tạo thiệp mới từ đầu (Yêu cầu 3)
  const handleResetClean = () => {
    if (
      !window.confirm(
        '⚠️ BẠN CÓ CHẮC MUỐN XÓA SẠCH TOÀN BỘ DỮ LIỆU CŨ?\n\nTất cả thông tin demo và ảnh mẫu sẽ được dọn sạch để bạn thiết lập thiệp cưới mới từ đầu.'
      )
    ) {
      return
    }
    storeApi.resetClean()
    triggerToast('✓ Đã xóa sạch dữ liệu cũ! Đang làm mới trang...')
    setTimeout(() => {
      window.location.reload()
    }, 600)
  }

  // Lưu toàn bộ dữ liệu mẫu cùng 1 lúc và đồng bộ ngay lên Supabase
  const handleSaveAll = async () => {
    const existingEvents = db.events.filter((e) => e.weddingId === wedding.id).sort((a, b) => a.order - b.order)
    const nextEvents = existingEvents.map((e, idx) => {
      if (idx === 1 || e.order === 2) {
        return {
          ...e,
          date: draftWedding.weddingDate,
          time: draftWedding.weddingTime,
          address: `${draftWedding.venueName} - ${draftWedding.venueAddress}`,
          googleMapsUrl: draftWedding.googleMapsUrl,
        }
      }
      return e
    })

    const updatedWedding: Wedding = {
      ...draftWedding,
      updatedAt: new Date().toISOString(),
    }
    setDraftWedding(updatedWedding)

    storeApi.batchUpdateTemplate(wedding.id, {
      wedding: updatedWedding,
      photos,
      bankAccounts: [bank],
      events: nextEvents.length > 0 ? nextEvents : undefined,
      settings,
    })

    setSyncingCloud(true)
    try {
      const pack = {
        wedding: updatedWedding,
        photos,
        bankAccounts: [bank],
        events: nextEvents,
        settings,
        loveStory: db.loveStories.filter((s) => s.weddingId === wedding.id),
        guests: db.guests.filter((g) => g.weddingId === wedding.id),
        rsvps: db.rsvps.filter((r) => r.weddingId === wedding.id),
        wishes: db.wishes.filter((w) => w.weddingId === wedding.id),
      }
      const res = await syncService.pushWeddingWithStatus(pack)
      if (res.ok && res.persistent) {
        triggerToast(`✓ Đã lưu & đồng bộ bản mới nhất lên Cloud (${res.backend || 'API'}) thành công!`)
      } else if (res.ok && !res.persistent) {
        triggerToast('⚠️ Đã lưu lên API tạm thời. Hãy gắn Cloudflare R2 / Upstash KV / Supabase trên Vercel để lưu vĩnh viễn!')
      } else {
        triggerToast(`⚠️ Đã lưu cục bộ! Lỗi kết nối API từ xa: ${res.error || 'Không rõ nguyên nhân'}`)
      }
    } finally {
      setSyncingCloud(false)
    }
  }

  // Upload nhiều ảnh vào Album cùng lúc
  const handleBatchAlbumUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return
    const fileArr = Array.from(files)
    setUploadingCount(fileArr.length)

    try {
      const added: Photo[] = []
      for (const file of fileArr) {
        const compressed = await compressImage(file)
        // Upload lên Supabase Storage nếu có cấu hình, fallback về base64
        const finalUrl = await uploadImageToCloud(compressed.dataUrl, file.name, wedding.id)
        added.push({
          id: uid('photo'),
          weddingId: wedding.id,
          url: finalUrl,
          alt: file.name.replace(/\.[^/.]+$/, ''),
          width: compressed.width,
          height: compressed.height,
          sizeLabel: `${compressed.width}×${compressed.height}`,
          bytes: compressed.bytes,
          order: photos.length + added.length + 1,
          isCover: photos.length === 0 && added.length === 0,
          category: 'album',
        })
      }
      const nextPhotos = [...photos, ...added]
      setPhotos(nextPhotos)
      storeApi.savePhotos(wedding.id, nextPhotos)
      triggerToast(`✓ Đã upload và tối ưu thành công ${added.length} ảnh vào Album!`)
    } catch {
      triggerToast('❌ Có lỗi xảy ra trong quá trình nén và upload ảnh.')
    } finally {
      setUploadingCount(0)
    }
  }

  // Thêm ảnh mẫu demo cho Album
  const handleAddSamplePhotos = () => {
    const added: Photo[] = SAMPLE_WEDDING_PHOTOS.map((url, idx) => ({
      id: uid('sample-photo'),
      weddingId: wedding.id,
      url,
      alt: `Ảnh cưới mẫu ${photos.length + idx + 1}`,
      width: 1200,
      height: 800,
      sizeLabel: '1200×800',
      bytes: 250000,
      order: photos.length + idx + 1,
      isCover: photos.length === 0 && idx === 0,
      category: 'album',
    }))
    const nextPhotos = [...photos, ...added]
    setPhotos(nextPhotos)
    storeApi.savePhotos(wedding.id, nextPhotos)
    triggerToast(`✓ Đã nạp ${added.length} ảnh cưới mẫu chất lượng cao vào Album!`)
  }

  // Đổi thứ tự ảnh
  const handleMovePhoto = (idx: number, dir: number) => {
    const next = [...photos]
    const target = idx + dir
    if (target < 0 || target >= next.length) return
    const temp = next[idx]
    next[idx] = next[target]
    next[target] = temp
    const reordered = next.map((p, i) => ({ ...p, order: i + 1 }))
    setPhotos(reordered)
    storeApi.savePhotos(wedding.id, reordered)
  }

  // Xóa ảnh khỏi album
  const handleDeletePhoto = (photoId: string) => {
    const next = photos.filter((p) => p.id !== photoId).map((p, i) => ({ ...p, order: i + 1 }))
    setPhotos(next)
    storeApi.savePhotos(wedding.id, next)
  }

  // Đặt làm Cover chính của album & bìa thiệp
  const handleSetCoverPhoto = (photoUrl: string) => {
    const nextPhotos = photos.map((p) => ({ ...p, isCover: p.url === photoUrl }))
    setPhotos(nextPhotos)
    setDraftWedding((w) => ({ ...w, coverImage: photoUrl, heroImage: w.heroImage || photoUrl }))
    storeApi.savePhotos(wedding.id, nextPhotos)
    storeApi.saveWedding({ ...draftWedding, coverImage: photoUrl, heroImage: draftWedding.heroImage || photoUrl })
    triggerToast('✓ Đã đặt ảnh làm Avatar Bìa Thiệp!')
  }

  // Xuất toàn bộ cấu hình Template + danh sách khách mời ra file JSON (đầy đủ WeddingPack)
  const handleExportTemplate = () => {
    const templateData = {
      version: '2.0',
      exportedAt: new Date().toISOString(),
      wedding: draftWedding,
      photos,
      bank,
      bankAccounts: [bank],
      events: db.events.filter((e) => e.weddingId === wedding.id).sort((a, b) => a.order - b.order),
      loveStory: db.loveStories.filter((s) => s.weddingId === wedding.id).sort((a, b) => a.order - b.order),
      guests: db.guests.filter((g) => g.weddingId === wedding.id),
      rsvps: db.rsvps.filter((r) => r.weddingId === wedding.id),
      wishes: db.wishes.filter((w) => w.weddingId === wedding.id),
      settings,
    }
    const blob = new Blob([JSON.stringify(templateData, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `wedding-data.json`
    a.click()
    URL.revokeObjectURL(url)
    triggerToast('✓ Đã xuất toàn bộ dữ liệu thiệp & danh sách khách mời (wedding-data.json)!')
  }

  // Nhập cấu hình Template từ file JSON
  const handleImportTemplate = (file: File) => {
    const reader = new FileReader()
    reader.onload = (e) => {
      try {
        const data = JSON.parse(e.target?.result as string)
        if (data.wedding) {
          const importedWedding: Wedding = {
            ...draftWedding,
            ...data.wedding,
            id: wedding.id,
            ownerId: wedding.ownerId,
          }
          setDraftWedding(importedWedding)
          if (Array.isArray(data.photos)) {
            const importedPhotos = data.photos.map((p: Photo) => ({ ...p, weddingId: wedding.id }))
            setPhotos(importedPhotos)
          }
          if (data.bank) setBank({ ...data.bank, weddingId: wedding.id })
          if (data.settings) setSettings({ ...data.settings, weddingId: wedding.id })

          storeApi.batchUpdateTemplate(wedding.id, {
            wedding: importedWedding,
            photos: data.photos || photos,
            bankAccounts: data.bank ? [data.bank] : [bank],
            settings: data.settings ? data.settings : settings,
          })
          triggerToast('✓ Đã nhập và áp dụng mẫu template từ file JSON!')
        }
      } catch {
        triggerToast('❌ File JSON không hợp lệ!')
      }
    }
    reader.readAsText(file)
  }

  // Nạp lại preset mẫu chuẩn
  const handleResetToPreset = () => {
    if (!window.confirm('Bạn có chắc muốn nạp lại bộ thông tin mẫu chuẩn không? Các dữ liệu đã chỉnh sửa sẽ được thay thế.')) return
    setDraftWedding((prev) => ({
      ...prev,
      groom: {
        name: 'Đặng Hoàng Long',
        shortName: 'Hoàng Long',
        birthDate: '12/08/1996',
        father: 'Đặng Văn Thắng',
        mother: 'Bùi Thị Mai',
        family: 'Đặng Văn Thắng & Bùi Thị Mai',
        avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=800&q=80',
        showBirthDate: true,
        showFamily: true,
      },
      bride: {
        name: 'Vũ Bảo Ngọc',
        shortName: 'Bảo Ngọc',
        birthDate: '21/03/1998',
        father: 'Vũ Đức Trung',
        mother: 'Ngô Thị Hạnh',
        family: 'Vũ Đức Trung & Ngô Thị Hạnh',
        avatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=800&q=80',
        showBirthDate: true,
        showFamily: true,
      },
      weddingDate: '2026-03-28',
      weddingTime: '18:00',
      lunarDate: 'Tức ngày 10 tháng 2 năm Bính Ngọ',
      heroImage: '/hero-wedding.jpg',
      coverImage: '/hero-wedding.jpg',
      venueName: 'Trung Tâm Hội Nghị - Tiệc Cưới Riverside Palace',
      venueAddress: '360D Bến Vân Đồn, Phường 1, Quận 4, TP. Hồ Chí Minh',
      googleMapsUrl: 'https://maps.google.com/?q=Riverside+Palace+Ben+Van+Don',
      description: 'Trân trọng kính mời bạn đến chung vui cùng gia đình chúng tôi trong ngày hạnh phúc.',
      templateId: 'template-01',
      themeId: 'burgundy',
      status: 'PUBLISHED',
      musicUrl: '/music/vay-cuoi.mp3',
      musicEnabled: true,
      musicAutoplay: true,
    }))
    triggerToast('✓ Đã nạp lại dữ liệu template mẫu chuẩn Việt Nam!')
  }

  // Dữ liệu cho Live Preview
  const previewPack = {
    wedding: draftWedding,
    events: db.events
      .filter((e) => e.weddingId === wedding.id)
      .map((e, idx) =>
        idx === 1 || e.order === 2
          ? {
              ...e,
              date: draftWedding.weddingDate,
              time: draftWedding.weddingTime,
              address: `${draftWedding.venueName} - ${draftWedding.venueAddress}`,
            }
          : e
      ),
    photos,
    loveStory: db.loveStories.filter((s) => s.weddingId === wedding.id),
    wishes: db.wishes.filter((w) => w.weddingId === wedding.id),
    bankAccounts: [bank],
    settings,
    guest: null,
    theme: themes[draftWedding.themeId],
    preview: true,
  }

  return (
    <div className="pb-32 font-sans text-stone-900">
      {/* Toast Notification */}
      {saveToast && (
        <div className="fixed top-6 right-6 z-50 bg-[#450b14] text-amber-100 px-5 py-3 rounded-xl shadow-xl flex items-center gap-3 animate-fade-in border border-amber-300/30 text-sm font-medium">
          <CheckCircle2 size={18} className="text-amber-300" />
          <span>{saveToast}</span>
        </div>
      )}

      {/* Top Banner & Header */}
      <div className="bg-gradient-to-r from-[#450b14] via-[#5e1320] to-[#731929] text-white p-6 md:p-8 rounded-2xl shadow-lg border border-amber-900/30">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="bg-amber-400/20 text-amber-200 border border-amber-300/30 text-[11px] font-bold uppercase tracking-widest px-2.5 py-0.5 rounded-full flex items-center gap-1">
                <Sparkles size={12} /> Template Studio
              </span>
              <span className="text-xs text-amber-200/70">· Quản trị nội dung & Upload hình ảnh</span>
            </div>
            <h1 className="serif text-3xl md:text-4xl font-bold text-amber-50 mt-2">
              {draftWedding.groom?.shortName || 'Chú rể'} & {draftWedding.bride?.shortName || 'Cô dâu'}
            </h1>
            <p className="text-xs text-amber-100/70 mt-1 flex items-center gap-2">
              <span>Đường dẫn thiệp: <code className="bg-black/20 px-1.5 py-0.5 rounded text-amber-300">/w/{draftWedding.slug}</code></span>
              <span>·</span>
              <span>Mẫu: <strong className="text-white">{draftWedding.templateId}</strong></span>
              <span>·</span>
              <span>Theme: <strong className="text-white capitalize">{draftWedding.themeId}</strong></span>
            </p>
          </div>

          {/* Quick Action Buttons */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={handleCopyShareLink}
              disabled={copyingLink}
              className="bg-amber-400 hover:bg-amber-300 text-[#450b14] font-bold px-4 py-2.5 rounded-xl text-xs uppercase tracking-wider flex items-center gap-1.5 shadow-md transition-all ring-2 ring-amber-300/40"
              title="Sao chép đường link đặc biệt chứa toàn bộ dữ liệu thiệp để gửi cho khách, mở trên mọi điện thoại đều xem được ngay 100%"
            >
              <Share2 size={15} /> {copyingLink ? 'Đang tạo link...' : '🔗 Copy Link Chia Sẻ (Xem Mọi Máy)'}
            </button>
            <button
              onClick={() => setCloudModalOpen(true)}
              className={`${
                isSupabaseConfigured()
                  ? 'bg-emerald-700/80 hover:bg-emerald-600 text-white border-emerald-400/50'
                  : 'bg-amber-700/80 hover:bg-amber-600 text-amber-100 border-amber-400/40'
              } border px-3.5 py-2.5 rounded-xl text-xs font-semibold tracking-wider uppercase flex items-center gap-1.5 transition-all shadow-sm`}
              title="Cấu hình kết nối Supabase Cloud để lưu trữ online tập trung"
            >
              <Cloud size={15} /> {isSupabaseConfigured() ? '☁️ Cloud: Đã kết nối' : '☁️ Cấu hình Cloud'}
            </button>
            <button
              onClick={() => setPreviewOpen(true)}
              className="bg-white/10 hover:bg-white/20 text-white border border-white/20 px-3.5 py-2.5 rounded-xl text-xs font-semibold tracking-wider uppercase flex items-center gap-1.5 transition-all"
            >
              <Eye size={15} /> Xem trước
            </button>
            <Link
              to={`/w/${draftWedding.slug}`}
              target="_blank"
              className="bg-white/10 hover:bg-white/20 text-white border border-white/20 px-3.5 py-2.5 rounded-xl text-xs font-semibold tracking-wider uppercase flex items-center gap-1.5 transition-all"
            >
              <ExternalLink size={15} /> Link Public
            </Link>
            <button
              onClick={handleSaveAll}
              className="bg-stone-900 hover:bg-black text-amber-200 border border-amber-400/40 font-bold px-4 py-2.5 rounded-xl text-xs uppercase tracking-wider flex items-center gap-1.5 shadow-md transition-all"
            >
              <Save size={15} /> Lưu Template
            </button>
          </div>
        </div>

        {/* Toolbar Secondary: Export / Import / Reset Clean / Preset */}
        <div className="mt-6 pt-5 border-t border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleResetClean}
              className="bg-red-950/60 hover:bg-red-900 text-red-200 border border-red-700/50 px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors font-medium"
              title="Xóa toàn bộ dữ liệu mẫu demo để tạo thiệp mới sạch sẽ từ đầu"
            >
              <Trash2 size={14} /> Xóa sạch dữ liệu & Tạo thiệp mới
            </button>
            <button
              onClick={handleExportTemplate}
              className="bg-white/10 hover:bg-white/20 text-amber-100 px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors"
              title="Xuất dữ liệu template ra file JSON để lưu trữ hoặc chia sẻ"
            >
              <FileDown size={14} /> Xuất file JSON
            </button>
            <label className="cursor-pointer bg-white/10 hover:bg-white/20 text-amber-100 px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors">
              <FolderUp size={14} /> Nhập từ file JSON
              <input
                ref={importFileRef}
                type="file"
                accept=".json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  if (file) handleImportTemplate(file)
                  e.target.value = ''
                }}
              />
            </label>
            <button
              onClick={handleResetToPreset}
              className="bg-white/10 hover:bg-white/20 text-stone-300 px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors"
              title="Nạp lại bộ dữ liệu đám cưới chuẩn Việt Nam mẫu nếu cần tham khảo"
            >
              <RefreshCw size={14} /> Nạp Mẫu Demo
            </button>
          </div>

          {/* Wedding Switcher (nếu có nhiều wedding) */}
          {db.weddings.length > 1 && (
            <div className="flex items-center gap-2 text-stone-200">
              <span>Đổi dự án:</span>
              <select
                className="bg-black/30 border border-white/20 rounded-lg px-2.5 py-1 text-xs text-white outline-none"
                value={wedding.id}
                onChange={(e) => navigate(`/admin/weddings/${e.target.value}/template-studio`)}
              >
                {db.weddings.map((w) => (
                  <option key={w.id} value={w.id} className="text-stone-900">
                    {w.groom?.shortName || 'Chú rể'} & {w.bride?.shortName || 'Cô dâu'} ({w.slug})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </div>

      {/* Tab Navigation Pill Bar */}
      <div className="mt-6 flex flex-wrap gap-2 sticky top-4 z-30 bg-[#f8f5ef]/95 backdrop-blur-md py-2.5 px-3 rounded-2xl border border-stone-200 shadow-sm">
        {[
          { id: 'all', label: '⚡ Toàn bộ (All-in-One)', icon: Layers },
          { id: 'info', label: '📝 Thông tin quan trọng', icon: Heart },
          { id: 'key-images', label: '🖼️ Ảnh chính & Thiệp', icon: ImageIcon },
          { id: 'album', label: `📸 Album ảnh cưới (${photos.length})`, icon: FolderUp },
          { id: 'design', label: '🎨 Giao diện, Theme & Nhạc', icon: Palette },
        ].map((tab) => {
          const Icon = tab.icon
          const isActive = activeTab === tab.id
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold tracking-wide transition-all ${
                isActive
                  ? 'bg-[#450b14] text-amber-100 shadow-md font-bold'
                  : 'bg-white text-stone-700 hover:bg-stone-100 hover:text-[#450b14] border border-stone-200'
              }`}
            >
              <Icon size={14} />
              {tab.label}
            </button>
          )
        })}
      </div>

      {/* MAIN CONTENT PANELS */}
      <div className="mt-6 space-y-8">
        {/* ============================================================ */}
        {/* PHẦN 1: THÔNG TIN QUAN TRỌNG CẶP ĐÔI & TIỆC CƯỚI */}
        {/* ============================================================ */}
        {(activeTab === 'all' || activeTab === 'info') && (
          <section className="bg-white p-6 md:p-8 rounded-2xl border border-stone-200 shadow-sm">
            <div className="flex items-center gap-3 border-b border-stone-100 pb-4 mb-6">
              <span className="w-9 h-9 rounded-xl bg-amber-50 text-[#450b14] flex items-center justify-center font-bold text-lg">
                1
              </span>
              <div>
                <h2 className="serif text-2xl text-[#450b14] font-bold">Thông tin quan trọng Cặp đôi & Tiệc cưới</h2>
                <p className="text-xs text-stone-500">Tên Cô dâu Chú rể, Bố mẹ hai bên, Thời gian & Địa điểm cử hành tiệc cưới</p>
              </div>
            </div>

            {/* CÔ DÂU & CHÚ RỂ */}
            <div className="grid md:grid-cols-2 gap-6">
              {/* CHÚ RỂ */}
              <div className="bg-stone-50 p-5 rounded-2xl border border-stone-200 space-y-4">
                <div className="flex items-center gap-2 text-[#450b14] font-bold text-sm border-b pb-2">
                  <span className="text-lg">🤵</span>
                  <h3>Thông tin Chú Rể (Nhà Trai)</h3>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="col-span-2">
                    <FieldInput
                      label="Họ tên đầy đủ Chú Rể"
                      value={draftWedding.groom.name}
                      onChange={(name) => setDraftWedding({ ...draftWedding, groom: { ...draftWedding.groom, name } })}
                    />
                  </div>
                  <div>
                    <FieldInput
                      label="Tên gọi thân mật (Hiển thị thiệp)"
                      value={draftWedding.groom.shortName}
                      onChange={(shortName) => setDraftWedding({ ...draftWedding, groom: { ...draftWedding.groom, shortName } })}
                    />
                  </div>
                  <div>
                    <FieldInput
                      label="Ngày sinh (tùy chọn)"
                      value={draftWedding.groom.birthDate || ''}
                      onChange={(birthDate) => setDraftWedding({ ...draftWedding, groom: { ...draftWedding.groom, birthDate } })}
                    />
                  </div>
                  <div>
                    <FieldInput
                      label="Họ tên Bố Chú Rể"
                      value={draftWedding.groom.father || ''}
                      onChange={(father) => setDraftWedding({ ...draftWedding, groom: { ...draftWedding.groom, father } })}
                    />
                  </div>
                  <div>
                    <FieldInput
                      label="Họ tên Mẹ Chú Rể"
                      value={draftWedding.groom.mother || ''}
                      onChange={(mother) => setDraftWedding({ ...draftWedding, groom: { ...draftWedding.groom, mother } })}
                    />
                  </div>
                  <div className="col-span-2">
                    <FieldInput
                      label="Đại diện gia đình nhà trai"
                      value={draftWedding.groom.family || ''}
                      placeholder="VD: Ông Đặng Văn Thắng & Bà Bùi Thị Mai"
                      onChange={(family) => setDraftWedding({ ...draftWedding, groom: { ...draftWedding.groom, family } })}
                    />
                  </div>
                </div>
              </div>

              {/* CÔ DÂU */}
              <div className="bg-stone-50 p-5 rounded-2xl border border-stone-200 space-y-4">
                <div className="flex items-center gap-2 text-[#450b14] font-bold text-sm border-b pb-2">
                  <span className="text-lg">👰</span>
                  <h3>Thông tin Cô Dâu (Nhà Gái)</h3>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="col-span-2">
                    <FieldInput
                      label="Họ tên đầy đủ Cô Dâu"
                      value={draftWedding.bride.name}
                      onChange={(name) => setDraftWedding({ ...draftWedding, bride: { ...draftWedding.bride, name } })}
                    />
                  </div>
                  <div>
                    <FieldInput
                      label="Tên gọi thân mật (Hiển thị thiệp)"
                      value={draftWedding.bride.shortName}
                      onChange={(shortName) => setDraftWedding({ ...draftWedding, bride: { ...draftWedding.bride, shortName } })}
                    />
                  </div>
                  <div>
                    <FieldInput
                      label="Ngày sinh (tùy chọn)"
                      value={draftWedding.bride.birthDate || ''}
                      onChange={(birthDate) => setDraftWedding({ ...draftWedding, bride: { ...draftWedding.bride, birthDate } })}
                    />
                  </div>
                  <div>
                    <FieldInput
                      label="Họ tên Bố Cô Dâu"
                      value={draftWedding.bride.father || ''}
                      onChange={(father) => setDraftWedding({ ...draftWedding, bride: { ...draftWedding.bride, father } })}
                    />
                  </div>
                  <div>
                    <FieldInput
                      label="Họ tên Mẹ Cô Dâu"
                      value={draftWedding.bride.mother || ''}
                      onChange={(mother) => setDraftWedding({ ...draftWedding, bride: { ...draftWedding.bride, mother } })}
                    />
                  </div>
                  <div className="col-span-2">
                    <FieldInput
                      label="Đại diện gia đình nhà gái"
                      value={draftWedding.bride.family || ''}
                      placeholder="VD: Ông Vũ Đức Trung & Bà Ngô Thị Hạnh"
                      onChange={(family) => setDraftWedding({ ...draftWedding, bride: { ...draftWedding.bride, family } })}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* THỜI GIAN & ĐỊA ĐIỂM TỔ CHỨC */}
            <div className="mt-6 pt-6 border-t border-stone-200">
              <h3 className="serif text-xl text-[#450b14] font-bold mb-4 flex items-center gap-2">
                <Calendar size={18} /> Thời Gian & Địa Điểm Tiệc Cưới
              </h3>
              <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-4">
                <FieldInput
                  label="Ngày cưới (Dương lịch)"
                  type="date"
                  value={draftWedding.weddingDate}
                  onChange={(weddingDate) => setDraftWedding({ ...draftWedding, weddingDate })}
                />
                <FieldInput
                  label="Giờ tổ chức chính"
                  value={draftWedding.weddingTime}
                  placeholder="VD: 18:00 hoặc 11:30"
                  onChange={(weddingTime) => setDraftWedding({ ...draftWedding, weddingTime })}
                />
                <FieldInput
                  label="Ngày âm lịch tương ứng"
                  value={draftWedding.lunarDate || ''}
                  placeholder="VD: Tức ngày 15 tháng 11 năm Ất Tỵ"
                  onChange={(lunarDate) => setDraftWedding({ ...draftWedding, lunarDate })}
                />
                <div className="sm:col-span-2 md:col-span-3">
                  <FieldInput
                    label="Tên trung tâm tiệc cưới / Nhà hàng"
                    value={draftWedding.venueName}
                    placeholder="VD: Trung Tâm Hội Nghị - Tiệc Cưới Riverside Palace"
                    onChange={(venueName) => setDraftWedding({ ...draftWedding, venueName })}
                  />
                </div>
                <div className="sm:col-span-2 md:col-span-3">
                  <FieldInput
                    label="Địa chỉ chi tiết nơi tổ chức"
                    value={draftWedding.venueAddress}
                    placeholder="VD: 360D Bến Vân Đồn, Phường 1, Quận 4, TP. Hồ Chí Minh"
                    onChange={(venueAddress) => setDraftWedding({ ...draftWedding, venueAddress })}
                  />
                </div>
                <div className="sm:col-span-2 md:col-span-3">
                  <FieldInput
                    label="Đường dẫn Google Maps (Chỉ đường bản đồ)"
                    value={draftWedding.googleMapsUrl}
                    placeholder="VD: https://maps.google.com/?q=Riverside+Palace"
                    onChange={(googleMapsUrl) => setDraftWedding({ ...draftWedding, googleMapsUrl })}
                  />
                </div>
                <div className="sm:col-span-2 md:col-span-3">
                  <FieldInput
                    label="Lời ngỏ / Thông điệp mời cưới"
                    value={draftWedding.description}
                    placeholder="VD: Trân trọng kính mời bạn đến chung vui cùng gia đình chúng tôi trong ngày hạnh phúc."
                    onChange={(description) => setDraftWedding({ ...draftWedding, description })}
                  />
                </div>
              </div>
            </div>

            {/* THÔNG TIN MỪNG CƯỚI / TÀI KHOẢN NGÂN HÀNG */}
            <div className="mt-6 pt-6 border-t border-stone-200">
              <h3 className="serif text-xl text-[#450b14] font-bold mb-4 flex items-center gap-2">
                <CreditCard size={18} /> Thông Tin Mừng Cưới & Tài Khoản Ngân Hàng
              </h3>
              <div className="grid sm:grid-cols-3 gap-4">
                <FieldInput
                  label="Tên Ngân Hàng"
                  value={bank.bankName}
                  placeholder="VD: Vietcombank, MB Bank, Techcombank..."
                  onChange={(bankName) => setBank({ ...bank, bankName })}
                />
                <FieldInput
                  label="Số Tài Khoản"
                  value={bank.accountNumber}
                  placeholder="VD: 0123456789"
                  onChange={(accountNumber) => setBank({ ...bank, accountNumber })}
                />
                <FieldInput
                  label="Tên Chủ Tài Khoản"
                  value={bank.accountName}
                  placeholder="VD: DANG HOANG LONG"
                  onChange={(accountName) => setBank({ ...bank, accountName })}
                />
              </div>
            </div>
          </section>
        )}

        {/* ============================================================ */}
        {/* PHẦN 2: UPLOAD CÁC ẢNH QUAN TRỌNG (FEATURED IMAGES) */}
        {/* ============================================================ */}
        {(activeTab === 'all' || activeTab === 'key-images') && (
          <section className="bg-white p-6 md:p-8 rounded-2xl border border-stone-200 shadow-sm">
            <div className="flex items-center gap-3 border-b border-stone-100 pb-4 mb-6">
              <span className="w-9 h-9 rounded-xl bg-amber-50 text-[#450b14] flex items-center justify-center font-bold text-lg">
                2
              </span>
              <div>
                <h2 className="serif text-2xl text-[#450b14] font-bold">Upload Các Ảnh Quan Trọng Cho Template</h2>
                <p className="text-xs text-stone-500">
                  Upload ảnh thiệp phong thư, ảnh bìa chính, ảnh đại diện cô dâu/chú rể và mã QR mừng cưới
                </p>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {/* 1. ẢNH TRONG PHONG THƯ (SAVE THE DATE) */}
              <SingleImageUploader
                title="💌 Ảnh Phong Bì (Save The Date)"
                description="Hiển thị nhô ra khi khách mở phong bao thiệp cưới"
                value={draftWedding.heroImage || draftWedding.coverImage}
                onChange={(url) => {
                  const next = { ...draftWedding, heroImage: url, coverImage: draftWedding.coverImage || url }
                  setDraftWedding(next)
                  storeApi.saveWedding(next)
                  triggerToast(isSupabaseConfigured() ? '✓ Đã upload Ảnh Phong Bì & đồng bộ Supabase!' : '✓ Đã cập nhật Ảnh Phong Bì!')
                }}
                badge="Rất quan trọng"
                weddingId={wedding.id}
              />

              {/* 2. AVATAR BÌA THIỆP (COVER IMAGE) */}
              <SingleImageUploader
                title="🖼️ Avatar Bìa Thiệp (Cover Image)"
                description="Ảnh chân dung hiển thị bên phải bìa thiệp ngoài & hình đại diện khi share link"
                value={draftWedding.coverImage || draftWedding.heroImage}
                onChange={(url) => {
                  const next = { ...draftWedding, coverImage: url, heroImage: draftWedding.heroImage || url }
                  setDraftWedding(next)
                  storeApi.saveWedding(next)
                  triggerToast(isSupabaseConfigured() ? '✓ Đã upload Avatar Bìa Thiệp & đồng bộ Supabase!' : '✓ Đã cập nhật Avatar Bìa Thiệp!')
                }}
                badge="Bìa thiệp"
                weddingId={wedding.id}
              />

              {/* 3. MÃ QR MỪNG CƯỚI */}
              <SingleImageUploader
                title="💳 Mã QR Mừng Cưới"
                description="Mã QR VietQR để khách tiện quét chuyển khoản mừng cưới"
                value={bank.qrImage || ''}
                onChange={(url) => {
                  const nextBank = { ...bank, qrImage: url }
                  setBank(nextBank)
                  storeApi.saveBanks(wedding.id, [nextBank])
                  triggerToast(isSupabaseConfigured() ? '✓ Đã upload Mã QR & đồng bộ Supabase!' : '✓ Đã cập nhật Mã QR!')
                }}
                badge="Hộp mừng cưới"
                weddingId={wedding.id}
              />

              {/* 4. AVATAR CHÚ RỂ */}
              <SingleImageUploader
                title="🤵 Avatar Chú Rể"
                description="Ảnh chân dung đại diện chú rể trên thiệp"
                value={draftWedding.groom.avatar || ''}
                onChange={(url) => {
                  const next = { ...draftWedding, groom: { ...draftWedding.groom, avatar: url } }
                  setDraftWedding(next)
                  storeApi.saveWedding(next)
                  triggerToast(isSupabaseConfigured() ? '✓ Đã upload Avatar Chú Rể & đồng bộ Supabase!' : '✓ Đã cập nhật Avatar Chú Rể!')
                }}
                weddingId={wedding.id}
              />

              {/* 5. AVATAR CÔ DÂU */}
              <SingleImageUploader
                title="👰 Avatar Cô Dâu"
                description="Ảnh chân dung đại diện cô dâu trên thiệp"
                value={draftWedding.bride.avatar || ''}
                onChange={(url) => {
                  const next = { ...draftWedding, bride: { ...draftWedding.bride, avatar: url } }
                  setDraftWedding(next)
                  storeApi.saveWedding(next)
                  triggerToast(isSupabaseConfigured() ? '✓ Đã upload Avatar Cô Dâu & đồng bộ Supabase!' : '✓ Đã cập nhật Avatar Cô Dâu!')
                }}
                weddingId={wedding.id}
              />
            </div>
          </section>
        )}

        {/* ============================================================ */}
        {/* PHẦN 3: UPLOAD & QUẢN LÝ ALBUM ẢNH CƯỚI (PHOTO ALBUM) */}
        {/* ============================================================ */}
        {(activeTab === 'all' || activeTab === 'album') && (
          <section className="bg-white p-6 md:p-8 rounded-2xl border border-stone-200 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-stone-100 pb-4 mb-6">
              <div className="flex items-center gap-3">
                <span className="w-9 h-9 rounded-xl bg-amber-50 text-[#450b14] flex items-center justify-center font-bold text-lg">
                  3
                </span>
                <div>
                  <h2 className="serif text-2xl text-[#450b14] font-bold">Album Bộ Sưu Tập Ảnh Cưới</h2>
                  <p className="text-xs text-stone-500">
                    Kéo thả nhiều ảnh cùng lúc, tự động nén tối ưu dung lượng WebP
                  </p>
                </div>
              </div>

              {/* Stats & Quick buttons */}
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="bg-stone-100 text-stone-700 px-3 py-1.5 rounded-lg font-medium">
                  Tổng: <strong>{photos.length}</strong> ảnh
                </span>
                <button
                  onClick={handleAddSamplePhotos}
                  className="bg-amber-100 hover:bg-amber-200 text-[#450b14] border border-amber-300 px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1 transition-colors"
                >
                  <Sparkles size={13} /> Thêm 6 ảnh mẫu Demo
                </button>
                {photos.length > 0 && (
                  <button
                    onClick={() => {
                      if (window.confirm('Bạn có chắc muốn xoá toàn bộ ảnh trong album này?')) {
                        setPhotos([])
                        storeApi.savePhotos(wedding.id, [])
                        triggerToast('✓ Đã làm trống album ảnh.')
                      }
                    }}
                    className="text-red-700 hover:bg-red-50 border border-red-200 px-3 py-1.5 rounded-lg font-semibold transition-colors"
                  >
                    Xóa hết
                  </button>
                )}
              </div>
            </div>

            {/* DRAG AND DROP UPLOAD ZONE */}
            <label className="border-2 border-dashed border-[#450b14]/30 hover:border-[#450b14] bg-amber-50/30 hover:bg-amber-50/60 p-8 rounded-2xl flex flex-col items-center justify-center text-center cursor-pointer transition-all group">
              <div className="w-14 h-14 rounded-full bg-white shadow-sm flex items-center justify-center text-2xl group-hover:scale-110 transition-transform mb-3">
                {uploadingCount > 0 ? (
                  <RefreshCw className="animate-spin text-[#450b14]" size={26} />
                ) : (
                  '📸'
                )}
              </div>
              <p className="font-bold text-sm text-[#450b14]">
                {uploadingCount > 0
                  ? `Đang xử lý & nén ${uploadingCount} ảnh... Vui lòng chờ trong giây lát!`
                  : 'Bấm vào đây hoặc Kéo & Thả nhiều ảnh để upload vào Album'}
              </p>
              <p className="text-xs text-stone-500 mt-1">
                Hỗ trợ chọn cùng lúc nhiều file JPG, PNG, WebP (Ảnh sẽ tự động nén dung lượng cao nhẹ nhất)
              </p>
              <input
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                disabled={uploadingCount > 0}
                onChange={(e) => void handleBatchAlbumUpload(e.target.files)}
              />
            </label>

            {/* ALBUM PHOTO GRID */}
            {photos.length === 0 ? (
              <div className="text-center py-12 text-stone-400">
                <p className="text-4xl mb-2">🖼️</p>
                <p className="text-sm font-medium">Chưa có ảnh nào trong album</p>
                <p className="text-xs mt-1">Hãy upload ảnh từ máy hoặc bấm "Thêm 6 ảnh mẫu Demo" ở trên để xem thử giao diện</p>
              </div>
            ) : (
              <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                {photos.map((p, idx) => (
                  <div
                    key={p.id}
                    className="group bg-white rounded-xl border border-stone-200 overflow-hidden shadow-sm flex flex-col justify-between hover:shadow-md transition-all relative"
                  >
                    {/* Image Preview */}
                    <div className="relative aspect-[4/3] bg-stone-100 overflow-hidden">
                      <img src={p.url} alt={p.alt} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                      {p.isCover && (
                        <span className="absolute top-2 left-2 bg-[#450b14] text-amber-100 text-[10px] font-bold px-2 py-0.5 rounded shadow flex items-center gap-1">
                          <Star size={10} fill="currentColor" /> Bìa Album
                        </span>
                      )}
                      <span className="absolute bottom-2 right-2 bg-black/60 text-white text-[10px] px-1.5 py-0.5 rounded backdrop-blur-xs">
                        #{idx + 1}
                      </span>
                    </div>

                    {/* Metadata */}
                    <div className="p-2.5 text-xs">
                      <p className="font-semibold truncate text-stone-800" title={p.alt}>
                        {p.alt || `Ảnh #${idx + 1}`}
                      </p>
                      <p className="text-[10px] text-stone-500 mt-0.5">
                        {p.sizeLabel || ''} · {formatBytes(p.bytes)}
                      </p>
                    </div>

                    {/* Actions */}
                    <div className="p-2 pt-0 flex items-center justify-between border-t border-stone-100 text-xs">
                      <button
                        onClick={() => handleSetCoverPhoto(p.url)}
                        title="Đặt ảnh này làm ảnh bìa thiệp cưới"
                        className={`text-[11px] px-2 py-1 rounded transition-colors ${
                          p.isCover
                            ? 'bg-amber-100 text-[#450b14] font-bold'
                            : 'hover:bg-stone-100 text-stone-600'
                        }`}
                      >
                        {p.isCover ? '✓ Bìa' : 'Đặt bìa'}
                      </button>

                      <div className="flex items-center gap-1">
                        <button
                          disabled={idx === 0}
                          onClick={() => handleMovePhoto(idx, -1)}
                          title="Di chuyển sang trái"
                          className="w-6 h-6 rounded flex items-center justify-center hover:bg-stone-100 disabled:opacity-20"
                        >
                          ←
                        </button>
                        <button
                          disabled={idx === photos.length - 1}
                          onClick={() => handleMovePhoto(idx, 1)}
                          title="Di chuyển sang phải"
                          className="w-6 h-6 rounded flex items-center justify-center hover:bg-stone-100 disabled:opacity-20"
                        >
                          →
                        </button>
                        <button
                          onClick={() => handleDeletePhoto(p.id)}
                          title="Xóa ảnh này"
                          className="w-6 h-6 rounded flex items-center justify-center text-red-700 hover:bg-red-50"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* ============================================================ */}
        {/* PHẦN 4: CHỌN MẪU TEMPLATE, TÔNG MÀU THEME & NHẠC NỀN */}
        {/* ============================================================ */}
        {(activeTab === 'all' || activeTab === 'design') && (
          <section className="bg-white p-6 md:p-8 rounded-2xl border border-stone-200 shadow-sm space-y-8">
            <div className="flex items-center gap-3 border-b border-stone-100 pb-4">
              <span className="w-9 h-9 rounded-xl bg-amber-50 text-[#450b14] flex items-center justify-center font-bold text-lg">
                4
              </span>
              <div>
                <h2 className="serif text-2xl text-[#450b14] font-bold">Cấu Hình Giao Diện Template & Nhạc Nền</h2>
                <p className="text-xs text-stone-500">
                  Lựa chọn mẫu layout thiệp, tông màu chủ đạo và bài hát phát khi mở thiệp
                </p>
              </div>
            </div>

            {/* CHỌN MẪU TEMPLATE */}
            <div>
              <h3 className="serif text-xl text-[#450b14] font-bold mb-3 flex items-center gap-2">
                <LayoutTemplate size={18} /> Chọn Mẫu Thiết Kế (Template)
              </h3>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {templateOptions.map((t) => {
                  const isSelected = draftWedding.templateId === t.id
                  return (
                    <button
                      key={t.id}
                      onClick={() => setDraftWedding({ ...draftWedding, templateId: t.id })}
                      className={`p-5 rounded-2xl text-left border transition-all relative ${
                        isSelected
                          ? 'border-[#450b14] ring-2 ring-[#450b14]/20 bg-amber-50/30'
                          : 'border-stone-200 bg-white hover:border-stone-400'
                      }`}
                    >
                      {isSelected && (
                        <span className="absolute top-3 right-3 bg-[#450b14] text-amber-100 text-[10px] font-bold px-2 py-0.5 rounded-full">
                          Đang chọn
                        </span>
                      )}
                      <p className="text-xs font-bold text-stone-400 uppercase tracking-widest">{t.id}</p>
                      <h4 className="serif text-lg font-bold text-[#450b14] mt-1">{t.name}</h4>
                      <p className="text-xs text-stone-600 mt-1">
                        {t.id === 'template-01' && 'Phong cách Đỏ rượu hiện đại, trang trọng và sang trọng.'}
                        {t.id === 'template-02' && 'Phong cách Tối giản thanh lịch, tinh tế gam màu ngà.'}
                        {t.id === 'template-03' && 'Phong cách Đám cưới truyền thống Việt Nam họa tiết hoa văn.'}
                        {t.id === 'template-04' && 'Phong cách Tạp chí Editorial thời thượng, phá cách.'}
                        {t.id === 'template-05' && 'Phong cách Hoa cỏ Floral lãng mạn, nhẹ nhàng mùa cưới.'}
                      </p>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* CHỌN TÔNG MÀU THEME */}
            <div className="pt-6 border-t border-stone-200">
              <h3 className="serif text-xl text-[#450b14] font-bold mb-3 flex items-center gap-2">
                <Palette size={18} /> Chọn Tông Màu Chủ Đạo (Theme Palette)
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
                {Object.entries(themes).map(([id, t]) => {
                  const isSelected = draftWedding.themeId === id
                  return (
                    <button
                      key={id}
                      onClick={() => setDraftWedding({ ...draftWedding, themeId: id as ThemeId })}
                      className={`p-3.5 rounded-xl border text-center transition-all ${
                        isSelected
                          ? 'border-[#450b14] ring-2 ring-[#450b14]/30 bg-amber-50/50 shadow-sm'
                          : 'border-stone-200 bg-white hover:border-stone-300'
                      }`}
                    >
                      <div className="flex justify-center items-center gap-1.5 mb-2">
                        <span className="w-4 h-4 rounded-full shadow-xs border border-black/10" style={{ background: t.primary }} />
                        <span className="w-4 h-4 rounded-full shadow-xs border border-black/10" style={{ background: t.secondary }} />
                        <span className="w-4 h-4 rounded-full shadow-xs border border-black/10" style={{ background: t.gold }} />
                      </div>
                      <p className="serif font-bold text-sm text-stone-900">{t.name}</p>
                      <p className="text-[10px] text-stone-500 capitalize">{id}</p>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* NHẠC NỀN CƯỚI */}
            <div className="pt-6 border-t border-stone-200">
              <h3 className="serif text-xl text-[#450b14] font-bold mb-3 flex items-center gap-2">
                <Music size={18} /> Nhạc Nền Đám Cưới (Background Audio)
              </h3>
              <div className="space-y-4 max-w-2xl">
                <div className="flex flex-wrap gap-2">
                  {PRESET_SONGS.map((song) => (
                    <button
                      key={song.name}
                      onClick={() => setDraftWedding({ ...draftWedding, musicUrl: song.url, musicEnabled: true })}
                      className={`text-xs px-3 py-1.5 rounded-lg border transition-all ${
                        draftWedding.musicUrl === song.url
                          ? 'bg-[#450b14] text-amber-100 border-[#450b14] font-bold'
                          : 'bg-stone-50 hover:bg-stone-100 text-stone-700 border-stone-200'
                      }`}
                    >
                      🎵 {song.name}
                    </button>
                  ))}
                </div>

                <FieldInput
                  label="Hoặc nhập Link MP3 tuỳ chỉnh (Đường dẫn trực tiếp file .mp3)"
                  value={draftWedding.musicUrl || ''}
                  placeholder="https://yourdomain.com/wedding-song.mp3"
                  onChange={(musicUrl) => setDraftWedding({ ...draftWedding, musicUrl, musicEnabled: true })}
                />

                <div className="flex flex-wrap items-center gap-6 pt-1 text-sm font-medium text-stone-700">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draftWedding.musicEnabled ?? true}
                      onChange={(e) => setDraftWedding({ ...draftWedding, musicEnabled: e.target.checked })}
                      className="w-4 h-4 accent-[#450b14]"
                    />
                    Bật nhạc nền
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draftWedding.musicAutoplay ?? true}
                      onChange={(e) => setDraftWedding({ ...draftWedding, musicAutoplay: e.target.checked })}
                      className="w-4 h-4 accent-[#450b14]"
                    />
                    Tự động phát nhạc khi mở thiệp
                  </label>
                </div>
              </div>
            </div>
          </section>
        )}
      </div>

      {/* ============================================================ */}
      {/* STICKY BOTTOM ACTION BAR */}
      {/* ============================================================ */}
      <div className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-stone-200 py-3.5 px-6 shadow-2xl">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-stone-600">
            <span className="w-2.5 h-2.5 rounded-full bg-green-500 animate-pulse" />
            <span>Đang thiết lập template cho: <strong>{draftWedding.groom?.shortName || 'Chú rể'} & {draftWedding.bride?.shortName || 'Cô dâu'}</strong></span>
          </div>

          <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
            <button
              onClick={() => setPreviewOpen(true)}
              className="border border-stone-300 bg-white hover:bg-stone-50 text-stone-800 px-4 py-2.5 rounded-xl text-xs uppercase tracking-wider font-semibold flex items-center gap-1.5 transition-colors"
            >
              <Eye size={15} /> Xem trước
            </button>
            <button
              onClick={handleSaveAll}
              className="bg-[#450b14] hover:bg-[#5c101d] text-amber-100 px-6 py-2.5 rounded-xl text-xs uppercase tracking-widest font-bold flex items-center gap-2 shadow-lg transition-all"
            >
              <Save size={16} /> Lưu Tất Cả Thay Đổi
            </button>
          </div>
        </div>
      </div>

      {/* ============================================================ */}
      {/* LIVE PREVIEW MODAL / DRAWER */}
      {/* ============================================================ */}
      {previewOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex flex-col items-center justify-center p-2 sm:p-4 animate-fade-in">
          {/* Modal Header Bar */}
          <div className="bg-[#fffaf3] w-full max-w-4xl p-3 rounded-t-2xl border-b flex items-center justify-between shadow-md">
            <div className="flex items-center gap-3">
              <span className="serif text-lg font-bold text-[#450b14]">Xem Trước Thiệp Cưới Trực Tiếp</span>
              <div className="flex items-center gap-1 bg-stone-200 p-0.5 rounded-lg text-xs">
                <button
                  onClick={() => setPreviewDevice('mobile')}
                  className={`px-2.5 py-1 rounded-md flex items-center gap-1 ${
                    previewDevice === 'mobile' ? 'bg-white shadow-xs font-bold text-[#450b14]' : 'text-stone-600'
                  }`}
                >
                  <Smartphone size={13} /> Mobile (390px)
                </button>
                <button
                  onClick={() => setPreviewDevice('desktop')}
                  className={`px-2.5 py-1 rounded-md flex items-center gap-1 ${
                    previewDevice === 'desktop' ? 'bg-white shadow-xs font-bold text-[#450b14]' : 'text-stone-600'
                  }`}
                >
                  <Monitor size={13} /> Desktop
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Link
                to={`/w/${draftWedding.slug}`}
                target="_blank"
                className="text-xs bg-amber-100 text-[#450b14] border border-amber-300 px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1"
              >
                <ExternalLink size={13} /> Mở tab riêng
              </Link>
              <button
                onClick={() => setPreviewOpen(false)}
                className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-stone-200 text-stone-700 font-bold"
              >
                <X size={18} />
              </button>
            </div>
          </div>

          {/* Modal Frame Body */}
          <div className="bg-[#2c1a16] w-full max-w-4xl flex-1 rounded-b-2xl overflow-y-auto flex justify-center p-2 sm:p-6 shadow-2xl">
            <div
              className="bg-white shadow-2xl rounded-xl overflow-hidden transition-all duration-300 h-full max-h-[85vh] overflow-y-auto"
              style={{
                width: previewDevice === 'mobile' ? '390px' : '100%',
                maxWidth: '100%',
              }}
            >
              <WeddingRenderer {...previewPack} />
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* CLOUD DATABASE (SUPABASE) CONFIG MODAL */}
      {/* ============================================================ */}
      {cloudModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl border border-stone-200 overflow-hidden">
            {/* Header */}
            <div className="bg-[#450b14] text-white p-5 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Cloud size={20} className="text-amber-300" />
                <h3 className="serif text-xl font-bold text-amber-50">Cấu hình Supabase Cloud Sync</h3>
              </div>
              <button
                onClick={() => setCloudModalOpen(false)}
                className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/10 text-white/80 hover:text-white"
              >
                <X size={18} />
              </button>
            </div>

            {/* Content */}
            <div className="p-6 space-y-4 text-sm text-stone-700">
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 text-xs text-amber-900 flex items-start gap-2.5">
                <AlertCircle size={18} className="text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">Đồng bộ tự động sang mọi thiết bị:</p>
                  <p className="mt-0.5 text-stone-600">
                    Khi kết nối với Supabase, thiệp cưới của bạn sẽ được lưu online. Bất kỳ ai mở link thiệp từ điện thoại hay máy tính khác đều xem được ngay lập tức!
                  </p>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-stone-600 mb-1">
                  1. Supabase Project URL
                </label>
                <input
                  type="text"
                  placeholder="https://your-project.supabase.co"
                  value={supabaseUrlInput}
                  onChange={(e) => setSupabaseUrlInput(e.target.value)}
                  className="w-full border border-stone-300 rounded-xl px-3.5 py-2 text-xs bg-stone-50 outline-none focus:border-[#450b14] focus:bg-white transition-all font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-stone-600 mb-1">
                  2. Supabase Anon Key (Public API Key)
                </label>
                <input
                  type="password"
                  placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6..."
                  value={supabaseKeyInput}
                  onChange={(e) => setSupabaseKeyInput(e.target.value)}
                  className="w-full border border-stone-300 rounded-xl px-3.5 py-2 text-xs bg-stone-50 outline-none focus:border-[#450b14] focus:bg-white transition-all font-mono"
                />
              </div>

              <div className="bg-stone-50 p-3 rounded-xl border border-stone-200 text-xs text-stone-500">
                <p className="font-semibold text-stone-700">Cách lấy thông tin trong 1 phút:</p>
                <ol className="list-decimal pl-4 mt-1 space-y-0.5">
                  <li>Vào <strong>supabase.com</strong> tạo một Project mới (miễn phí).</li>
                  <li>Vào <strong>Project Settings → API</strong> để copy <strong>Project URL</strong> và <strong>anon key</strong>.</li>
                  <li>Chạy toàn bộ mã trong file <code>supabase/schema.sql</code> tại mục <strong>SQL Editor</strong> trên Supabase.</li>
                </ol>
              </div>
            </div>

            {/* Footer Buttons */}
            <div className="bg-stone-100 px-6 py-4 border-t flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  saveSupabaseCredentials('', '')
                  setSupabaseUrlInput('')
                  setSupabaseKeyInput('')
                  triggerToast('✓ Đã ngắt kết nối Supabase Cloud.')
                  setCloudModalOpen(false)
                }}
                className="text-xs text-red-600 hover:underline"
              >
                Ngắt kết nối
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCloudModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-medium text-stone-600 hover:bg-stone-200 transition-colors"
                >
                  Đóng
                </button>
                <button
                  type="button"
                  onClick={handleSaveSupabase}
                  disabled={syncingCloud}
                  className="bg-[#450b14] hover:bg-[#5c101d] text-amber-100 font-bold px-5 py-2 rounded-xl text-xs uppercase tracking-wider flex items-center gap-1.5 shadow-md transition-all"
                >
                  {syncingCloud ? <RefreshCw size={14} className="animate-spin" /> : <Check size={14} />}
                  {syncingCloud ? 'Đang đẩy dữ liệu...' : 'Lưu & Đẩy Lên Cloud Ngay'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// -------------------------------------------------------------
// Component Field Input Helper
// -------------------------------------------------------------
function FieldInput({
  label,
  value,
  onChange,
  placeholder = '',
  type = 'text',
}: {
  label: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
  type?: string
}) {
  const id = useId()
  return (
    <label htmlFor={id} className="block text-sm">
      <span className="text-[11px] font-bold uppercase tracking-wider text-stone-600 mb-1 block">{label}</span>
      <input
        id={id}
        className="w-full border border-stone-300 rounded-xl px-3.5 py-2 text-sm bg-white outline-none focus:border-[#450b14] focus:ring-2 focus:ring-[#450b14]/10 transition-all placeholder:text-stone-400"
        type={type}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  )
}

// -------------------------------------------------------------
// Component Single Image Uploader
// -------------------------------------------------------------
function SingleImageUploader({
  title,
  description,
  value,
  onChange,
  badge,
  weddingId,
}: {
  title: string
  description: string
  value: string
  onChange: (url: string) => void
  badge?: string
  weddingId?: string
}) {
  const [loading, setLoading] = useState(false)

  const handleFile = async (file: File) => {
    setLoading(true)
    try {
      const compressed = await compressImage(file, 1200, 0.72)
      // Upload lên Supabase Storage nếu có weddingId và cấu hình cloud
      const finalUrl = weddingId
        ? await uploadImageToCloud(compressed.dataUrl, file.name, weddingId)
        : compressed.dataUrl

      // Cảnh báo nếu ảnh vẫn là base64 (không upload được lên cloud)
      if (finalUrl.startsWith('data:') && finalUrl.length > 50000) {
        console.warn('⚠️ Ảnh đang lưu dạng base64 (dung lượng lớn). Cấu hình Supabase để ảnh được lưu lên cloud và đồng bộ tốt hơn.')
      }
      onChange(finalUrl)
    } catch (err) {
      console.error('Lỗi xử lý ảnh:', err)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="bg-stone-50 p-4 rounded-2xl border border-stone-200 flex flex-col justify-between">
      <div>
        <div className="flex items-center justify-between gap-2 mb-1">
          <h4 className="font-bold text-sm text-[#450b14]">{title}</h4>
          {badge && (
            <span className="bg-amber-100 text-[#450b14] text-[10px] font-bold px-2 py-0.5 rounded-full">
              {badge}
            </span>
          )}
        </div>
        <p className="text-[11px] text-stone-500 mb-3">{description}</p>

        {/* Image Preview Box */}
        <div className="relative aspect-[16/10] rounded-xl overflow-hidden bg-stone-200 border border-stone-300 shadow-inner group">
          {value ? (
            <>
              <img src={value} alt={title} className="w-full h-full object-cover" />
              <button
                type="button"
                onClick={() => onChange('')}
                className="absolute top-2 right-2 bg-red-600/80 hover:bg-red-700 text-white w-7 h-7 rounded-lg flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity shadow"
                title="Xóa ảnh này"
              >
                <Trash2 size={13} />
              </button>
            </>
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center text-stone-400 p-4 text-center">
              <ImageIcon size={24} className="mb-1 opacity-50" />
              <span className="text-[11px]">Chưa có ảnh</span>
            </div>
          )}
          {loading && (
            <div className="absolute inset-0 bg-black/50 flex items-center justify-center text-white text-xs font-semibold">
              <RefreshCw className="animate-spin mr-1.5" size={16} /> Đang upload ảnh...
            </div>
          )}
        </div>
      </div>

      {/* Buttons */}
      <div className="mt-3 space-y-2">
        <label className="cursor-pointer bg-[#450b14] hover:bg-[#5c101d] text-amber-100 text-xs py-2 px-3 rounded-xl font-semibold tracking-wider uppercase flex items-center justify-center gap-1.5 shadow-xs transition-colors">
          <Upload size={13} /> Chọn file từ máy tính
          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) void handleFile(file)
            }}
          />
        </label>
        <input
          className="w-full border border-stone-300 rounded-lg px-2.5 py-1.5 text-xs bg-white focus:outline-none focus:border-[#450b14]"
          placeholder="Hoặc dán link ảnh URL..."
          value={value.startsWith('data:') ? '[Ảnh base64 - đang chờ lưu]' : value}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
    </div>
  )
}
