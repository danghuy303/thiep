import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { themes } from '../../themes'
import { storeApi, useStore } from '../../services/wedding/store'
import { WeddingRenderer } from '../../templates/WeddingRenderer'
import { slugifyVi, unpackFromUrlSafe } from '../../utils'
import { syncService } from '../../services/supabase/syncService'
import type { Guest, WeddingPack } from '../../types'

export function WeddingPage({ preview = false }: { preview?: boolean }) {
  const { slug, guestSlug, weddingId } = useParams()
  const [searchParams] = useSearchParams()
  const toParam = searchParams.get('to') || searchParams.get('guest') || searchParams.get('k')
  const prefixParam = searchParams.get('prefix')
  const { db } = useStore()
  const [cloudLoading, setCloudLoading] = useState(false)
  const [cloudAttempted, setCloudAttempted] = useState(false)

  // 1. Kiểm tra nếu link chứa gói dữ liệu nén (#share=... hoặc ?share=...)
  useEffect(() => {
    const hash = window.location.hash
    let shareStr = searchParams.get('share')
    if (!shareStr && hash.includes('share=')) {
      const match = hash.match(/share=([^&]+)/)
      if (match) shareStr = match[1]
    }

    if (shareStr) {
      unpackFromUrlSafe<WeddingPack>(shareStr).then((pack) => {
        if (pack && pack.wedding) {
          storeApi.applyPack(pack)
          // Xóa hash dài trên thanh địa chỉ để link trông ngắn gọn, sạch đẹp
          const cleanUrl = window.location.pathname
          window.history.replaceState(null, '', cleanUrl)
        }
      })
    }
  }, [searchParams])

  const matchedWedding = weddingId
    ? db.weddings.find((w) => w.id === weddingId)
    : slug
      ? db.weddings.find((w) => w.slug === slug)
      : undefined
  const wedding = matchedWedding || db.weddings[0]

  // 2. Luôn đồng bộ bản mới nhất từ Supabase khi mở thiệp (kể cả khi đã có cache trong localStorage)
  useEffect(() => {
    if (preview || cloudAttempted) return
    if (!syncService.isConfigured()) {
      setCloudAttempted(true)
      return
    }

    const lookupKey = slug || weddingId
    if (!matchedWedding) {
      setCloudLoading(true)
    }

    const pullPromise = lookupKey
      ? syncService.pullWedding(lookupKey).then((found) => {
          if (!found) return syncService.pullAll()
          return found
        })
      : syncService.pullAll()

    pullPromise
      .catch((err) => console.warn('Cloud pull lỗi:', err))
      .finally(() => {
        setCloudLoading(false)
        setCloudAttempted(true)
      })
  }, [preview, matchedWedding, slug, weddingId, cloudAttempted])

  useEffect(() => {
    if (!wedding) return
    const settings = db.settings.find((s) => s.weddingId === wedding.id)
    document.title = settings?.seoTitle || `${wedding.groom.shortName} & ${wedding.bride.shortName} – Wedding Invitation`
    const desc = settings?.seoDescription || wedding.description
    setMeta('description', desc)
    setMeta('og:title', document.title, 'property')
    setMeta('og:description', desc, 'property')
    setMeta('og:image', wedding.heroImage, 'property')
  }, [wedding, db.settings])

  if (cloudLoading) {
    return (
      <div className="min-h-dvh grid place-items-center paper-bg">
        <div className="text-center">
          <div className="animate-spin inline-block w-8 h-8 border-4 border-[var(--primary)] border-t-transparent rounded-full mb-4"></div>
          <p className="text-sm text-[var(--muted)]">Đang tải thiệp cưới...</p>
        </div>
      </div>
    )
  }

  if (!wedding) {
    return (
      <div className="min-h-dvh grid place-items-center paper-bg px-6 text-center">
        <div className="max-w-md bg-white p-8 rounded-2xl shadow-sm border border-stone-200">
          <p className="text-4xl mb-3">💌</p>
          <h2 className="serif text-2xl text-[#450b14] font-bold">Không tìm thấy thiệp cưới</h2>
          <p className="mt-2 text-sm text-[var(--muted)]">
            Đường link này chưa có dữ liệu trên thiết bị của bạn hoặc chưa được đồng bộ lên Cloud Database.
          </p>
          <div className="mt-6 flex flex-col gap-2">
            <Link
              to="/"
              className="bg-[#450b14] text-amber-100 px-5 py-2.5 rounded-xl text-xs uppercase tracking-wider font-semibold hover:bg-[#5c101d] transition-colors"
            >
              Về trang chủ xem danh sách thiệp
            </Link>
            <Link
              to="/admin/template-studio"
              className="border border-[#450b14] text-[#450b14] px-5 py-2.5 rounded-xl text-xs uppercase tracking-wider font-semibold hover:bg-stone-50 transition-colors"
            >
              Vào quản trị Template Studio
            </Link>
          </div>
        </div>
      </div>
    )
  }

  if (!preview && wedding.status !== 'PUBLISHED') {
    return (
      <div className="min-h-dvh grid place-items-center paper-bg text-center px-6">
        <div>
          <p className="serif text-3xl">Thiệp đang được hoàn thiện</p>
          <p className="mt-2 text-sm text-[var(--muted)]">Wedding này chưa được publish.</p>
        </div>
      </div>
    )
  }

  // Resolve guest: either from database by slug, or from URL ?to= / ?guest= param, or friendly slug fallback
  let resolvedGuest: Guest | null = null
  if (guestSlug) {
    const matched = db.guests.find(
      (g) =>
        g.weddingId === wedding.id &&
        (g.slug === guestSlug || slugifyVi(g.name) === guestSlug || slugifyVi(g.displayName) === guestSlug),
    )
    if (matched) {
      resolvedGuest = matched
    } else {
      const decoded = decodeURIComponent(guestSlug).replace(/-/g, ' ')
      let formatted = decoded
        .split(' ')
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' ')
      // Tự động chuyển các tiền tố xưng hô phổ biến sang tiếng Việt có dấu chuẩn đẹp
      formatted = formatted
        .replace(/^Ban\b/i, 'Bạn')
        .replace(/^Bac\b/i, 'Bác')
        .replace(/^Chu\b/i, 'Chú')
        .replace(/^Co\b/i, 'Cô')
        .replace(/^Thay\b/i, 'Thầy')

      resolvedGuest = {
        id: `url-${guestSlug}`,
        weddingId: wedding.id,
        name: formatted,
        displayName: formatted,
        slug: guestSlug,
        numberOfGuests: 1,
        relationship: 'Khách quý',
        status: 'opened',
        createdAt: new Date().toISOString(),
      }
    }
  } else if (toParam && toParam.trim()) {
    const trimmed = toParam.trim()
    resolvedGuest = {
      id: `param-${slugifyVi(trimmed)}`,
      weddingId: wedding.id,
      name: trimmed,
      displayName: trimmed,
      prefix: prefixParam ? prefixParam.trim() : undefined,
      slug: slugifyVi(trimmed),
      numberOfGuests: 1,
      relationship: 'Khách quý',
      status: 'opened',
      createdAt: new Date().toISOString(),
    }
  }

  const pack = {
    wedding,
    events: db.events.filter((e) => e.weddingId === wedding.id).sort((a, b) => a.order - b.order),
    photos: db.photos.filter((p) => p.weddingId === wedding.id).sort((a, b) => a.order - b.order),
    loveStory: db.loveStories.filter((s) => s.weddingId === wedding.id).sort((a, b) => a.order - b.order),
    wishes: db.wishes.filter((w) => w.weddingId === wedding.id),
    bankAccounts: db.bankAccounts.filter((b) => b.weddingId === wedding.id),
    settings: db.settings.find((s) => s.weddingId === wedding.id)!,
    guest: resolvedGuest,
    theme: themes[wedding.themeId],
    preview,
  }

  return <WeddingRenderer {...pack} />
}

function setMeta(name: string, content: string, attr: 'name' | 'property' = 'name') {
  let el = document.head.querySelector(`meta[${attr}="${name}"]`) as HTMLMetaElement | null
  if (!el) {
    el = document.createElement('meta')
    el.setAttribute(attr, name)
    document.head.appendChild(el)
  }
  el.content = content
}

export function HomePage() {
  const { db } = useStore()
  const [cloudPulled, setCloudPulled] = useState(false)

  // Auto-pull tất cả thiệp từ Supabase khi mở trang chủ (đồng bộ thiết bị)
  useEffect(() => {
    if (cloudPulled) return
    if (!syncService.isConfigured()) {
      setCloudPulled(true)
      return
    }
    syncService
      .pullAll()
      .catch((err) => console.warn('HomePage pullAll lỗi:', err))
      .finally(() => setCloudPulled(true))
  }, [cloudPulled])

  const published = db.weddings.filter((w) => w.status === 'PUBLISHED')
  return (
    <div className="min-h-dvh paper-bg px-6 py-16 text-center">
      <p className="tracking-[0.35em] uppercase text-xs text-[var(--primary)]">Wedding Invitation Platform</p>
      <h1 className="serif text-5xl mt-4">Thiệp cưới online</h1>
      <p className="mt-4 text-[var(--muted)] max-w-lg mx-auto">
        Template cao cấp, quản trị nội dung, và link thiệp cá nhân hóa cho từng khách mời.
      </p>
      <div className="mt-10 flex flex-wrap justify-center gap-4">
        <Link to={published[0] ? `/w/${published[0].slug}` : '/w/minhan-ngocha'} className="bg-[var(--primary)] text-[var(--surface)] px-6 py-3 text-xs tracking-[0.2em] uppercase">
          Xem thiệp demo
        </Link>
        <Link to="/admin/template-studio" className="bg-[#450b14] text-amber-100 border border-amber-400 px-6 py-3 text-xs tracking-[0.2em] uppercase font-bold hover:bg-[#5c101d] transition-colors shadow-sm">
          ⚡ Quản trị Template Mẫu
        </Link>
        <Link to="/admin/login" className="border border-[var(--primary)] px-6 py-3 text-xs tracking-[0.2em] uppercase">
          Đăng nhập Admin
        </Link>
      </div>
      <div className="mt-16 max-w-xl mx-auto space-y-3">
        {published.map((w) => (
          <Link key={w.id} to={`/w/${w.slug}`} className="block bg-[var(--surface)] py-4 px-5">
            <span className="serif text-2xl">
              {w.groom.shortName} & {w.bride.shortName}
            </span>
          </Link>
        ))}
      </div>
    </div>
  )
}
