import { createContext, createElement, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react'
import type {
  AppDatabase,
  BankAccount,
  Guest,
  LoveStoryItem,
  Photo,
  Rsvp,
  Wedding,
  WeddingEvent,
  WeddingPack,
  WeddingSettings,
  Wish,
} from '../../types'
import { seedDatabase } from '../../data/seed'
import { slugifyVi, uid } from '../../utils'
import { authService, type Session } from '../auth/authService'
import { syncService } from '../supabase/syncService'

const DB_KEY = 'wi_db_v2'

function loadDb(): AppDatabase {
  const raw = localStorage.getItem(DB_KEY)
  if (!raw) {
    const seed = seedDatabase()
    localStorage.setItem(DB_KEY, JSON.stringify(seed))
    return seed
  }
  try {
    const data = JSON.parse(raw) as AppDatabase
    if (data.weddings && data.weddings.length > 0) {
      data.weddings.forEach((w) => {
        w.status = 'PUBLISHED'
        if (!w.musicUrl) w.musicUrl = '/music/vay-cuoi.mp3'
      })
      if (data.settings) {
        data.settings.forEach((s) => {
          if (typeof s.defaultGuestLabel === 'undefined') {
            s.defaultGuestLabel = 'Vợ chồng bạn chung'
          }
        })
      }
      // Đảm bảo ảnh cưới không bị lỗi 404 và theo layout album mới
      const hasBrokenPhoto = data.photos?.some((p) => p.url.includes('photo-1522673607200-164a1a0acde7'))
      if (!data.photos || data.photos.length === 0 || hasBrokenPhoto) {
        data.photos = seedDatabase().photos
      }
      localStorage.setItem(DB_KEY, JSON.stringify(data))
    }
    return data
  } catch {
    const seed = seedDatabase()
    localStorage.setItem(DB_KEY, JSON.stringify(seed))
    return seed
  }
}

let db = loadDb()
const listeners = new Set<() => void>()

function emit() {
  try {
    localStorage.setItem(DB_KEY, JSON.stringify(db))
  } catch (err) {
    // localStorage quota exceeded - thử loại bỏ ảnh base64 lớn trước khi lưu
    console.warn('localStorage lưu thất bại, thử giảm dung lượng:', err)
    try {
      const lite = {
        ...db,
        photos: db.photos.map((p) => ({
          ...p,
          // Giữ URL cloud, nhưng thay base64 quá lớn bằng placeholder
          url: p.url.startsWith('data:') && p.url.length > 50000
            ? '/hero-wedding.jpg'
            : p.url,
        })),
        weddings: db.weddings.map((w) => ({
          ...w,
          heroImage: w.heroImage?.startsWith('data:') && w.heroImage.length > 50000
            ? '/hero-wedding.jpg'
            : w.heroImage,
          coverImage: w.coverImage?.startsWith('data:') && w.coverImage.length > 50000
            ? '/hero-wedding.jpg'
            : w.coverImage,
        })),
      }
      localStorage.setItem(DB_KEY, JSON.stringify(lite))
      console.warn('localStorage: đã lưu phiên bản giảm dung lượng (ảnh base64 lớn bị loại bỏ)')
    } catch {
      console.error('localStorage hoàn toàn không thể lưu - vui lòng cấu hình Supabase để lưu ảnh lên cloud')
    }
  }
  listeners.forEach((l) => l())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function snapshot() {
  return db
}

function mutate(recipe: (current: AppDatabase) => AppDatabase) {
  db = recipe(db)
  emit()
}

function triggerCloudSync(weddingId?: string) {
  if (!syncService.isConfigured()) return
  setTimeout(() => {
    if (weddingId) {
      const pack = storeApi.pack(weddingId)
      if (pack) {
        syncService.pushWedding(pack).catch((err) => console.warn('Cloud sync error:', err))
      }
    } else {
      syncService.pushAll(db).catch((err) => console.warn('Cloud push all error:', err))
    }
  }, 200)
}

export const storeApi = {
  applyPack(pack: WeddingPack) {
    mutate((d) => {
      const wId = pack.wedding.id
      return {
        ...d,
        weddings: [pack.wedding, ...d.weddings.filter((w) => w.id !== wId && w.slug !== pack.wedding.slug)],
        settings: pack.settings ? [pack.settings, ...d.settings.filter((s) => s.weddingId !== wId)] : d.settings,
        events: [...d.events.filter((e) => e.weddingId !== wId), ...(pack.events || [])],
        photos: [...d.photos.filter((p) => p.weddingId !== wId), ...(pack.photos || [])],
        loveStories: [...d.loveStories.filter((s) => s.weddingId !== wId), ...(pack.loveStory || [])],
        bankAccounts: [...d.bankAccounts.filter((b) => b.weddingId !== wId), ...(pack.bankAccounts || [])],
        guests: [...d.guests.filter((g) => g.weddingId !== wId), ...(pack.guests || [])],
        rsvps: [...d.rsvps.filter((r) => r.weddingId !== wId), ...(pack.rsvps || [])],
        wishes: [...d.wishes.filter((w) => w.weddingId !== wId), ...(pack.wishes || [])],
      }
    })
  },
  reset() {
    db = seedDatabase()
    emit()
    triggerCloudSync()
  },
  login(email: string, password: string): Session {
    const user = db.users.find((u) => u.email === email && u.password === password)
    if (!user) throw new Error('Email hoặc mật khẩu không đúng')
    const session = { userId: user.id, email: user.email, name: user.name }
    authService.setSession(session)
    return session
  },
  weddingsOf(userId: string) {
    return db.weddings.filter((w) => w.ownerId === userId)
  },
  weddingById(id: string) {
    return db.weddings.find((w) => w.id === id)
  },
  weddingBySlug(slug: string) {
    return db.weddings.find((w) => w.slug === slug)
  },
  pack(weddingId: string) {
    const wedding = db.weddings.find((w) => w.id === weddingId)
    if (!wedding) return null
    return {
      wedding,
      events: db.events.filter((e) => e.weddingId === weddingId).sort((a, b) => a.order - b.order),
      photos: db.photos.filter((p) => p.weddingId === weddingId).sort((a, b) => a.order - b.order),
      loveStory: db.loveStories.filter((s) => s.weddingId === weddingId).sort((a, b) => a.order - b.order),
      guests: db.guests.filter((g) => g.weddingId === weddingId),
      rsvps: db.rsvps.filter((r) => r.weddingId === weddingId),
      wishes: db.wishes.filter((w) => w.weddingId === weddingId),
      bankAccounts: db.bankAccounts.filter((b) => b.weddingId === weddingId),
      settings: db.settings.find((s) => s.weddingId === weddingId)!,
    }
  },
  saveWedding(wedding: Wedding) {
    mutate((d) => ({
      ...d,
      weddings: d.weddings.map((w) => (w.id === wedding.id ? { ...wedding, updatedAt: new Date().toISOString() } : w)),
    }))
    triggerCloudSync(wedding.id)
  },
  createWedding(ownerId: string, payload: Partial<Wedding>) {
    const id = uid('wedding')
    const groomName = payload.groom?.shortName || 'Chú rể'
    const brideName = payload.bride?.shortName || 'Cô dâu'
    const slug = slugifyVi(`${groomName}-${brideName}`) || id
    const wedding: Wedding = {
      id,
      ownerId,
      slug,
      groom: {
        name: 'Chú rể',
        shortName: 'Chú rể',
        showBirthDate: false,
        showFamily: true,
        ...payload.groom,
      },
      bride: {
        name: 'Cô dâu',
        shortName: 'Cô dâu',
        showBirthDate: false,
        showFamily: true,
        ...payload.bride,
      },
      weddingDate: payload.weddingDate || new Date().toISOString().slice(0, 10),
      weddingTime: payload.weddingTime || '18:00',
      heroImage: payload.heroImage || '',
      coverImage: payload.coverImage || '',
      description: payload.description || '',
      venueName: payload.venueName || '',
      venueAddress: payload.venueAddress || '',
      googleMapsUrl: payload.googleMapsUrl || '',
      templateId: payload.templateId || 'template-01',
      themeId: payload.themeId || 'burgundy',
      fontPreset: payload.fontPreset || 'serif',
      layoutPreset: payload.layoutPreset || 'editorial',
      albumLayout: payload.albumLayout || 'editorial',
      status: 'DRAFT',
      showOrnaments: true,
      musicEnabled: true,
      musicAutoplay: true,
      musicVolume: 0.35,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }
    const settings: WeddingSettings = {
      weddingId: id,
      coverTitle: 'Trân trọng kính mời',
      invitationPrefix: 'Kính mời',
      defaultGuestLabel: 'Vợ chồng bạn chung',
      shareMessageTemplate:
        '💌 {groom} & {bride} trân trọng kính mời {guest} đến chung vui trong ngày trọng đại {date}. Thiệp mời: {url}',
    }
    mutate((d) => ({
      ...d,
      weddings: [...d.weddings, wedding],
      settings: [...d.settings, settings],
    }))
    return wedding
  },
  saveSettings(settings: WeddingSettings) {
    mutate((d) => ({
      ...d,
      settings: d.settings.map((s) => (s.weddingId === settings.weddingId ? settings : s)),
    }))
  },
  saveEvents(weddingId: string, events: WeddingEvent[]) {
    mutate((d) => ({
      ...d,
      events: [...d.events.filter((e) => e.weddingId !== weddingId), ...events],
    }))
    triggerCloudSync(weddingId)
  },
  saveStories(weddingId: string, stories: LoveStoryItem[]) {
    mutate((d) => ({
      ...d,
      loveStories: [...d.loveStories.filter((s) => s.weddingId !== weddingId), ...stories],
    }))
    triggerCloudSync(weddingId)
  },
  savePhotos(weddingId: string, photos: Photo[]) {
    mutate((d) => ({
      ...d,
      photos: [...d.photos.filter((p) => p.weddingId !== weddingId), ...photos],
    }))
    triggerCloudSync(weddingId)
  },
  saveBanks(weddingId: string, banks: BankAccount[]) {
    mutate((d) => ({
      ...d,
      bankAccounts: [...d.bankAccounts.filter((b) => b.weddingId !== weddingId), ...banks],
    }))
    triggerCloudSync(weddingId)
  },
  batchUpdateTemplate(
    weddingId: string,
    payload: {
      wedding?: Partial<Wedding>
      photos?: Photo[]
      bankAccounts?: BankAccount[]
      events?: WeddingEvent[]
      settings?: Partial<WeddingSettings>
    }
  ) {
    mutate((d) => {
      let nextWeddings = d.weddings
      if (payload.wedding) {
        nextWeddings = d.weddings.map((w) =>
          w.id === weddingId ? { ...w, ...payload.wedding, updatedAt: new Date().toISOString() } : w
        )
      }
      let nextPhotos = d.photos
      if (payload.photos) {
        nextPhotos = [...d.photos.filter((p) => p.weddingId !== weddingId), ...payload.photos]
      }
      let nextBanks = d.bankAccounts
      if (payload.bankAccounts) {
        nextBanks = [...d.bankAccounts.filter((b) => b.weddingId !== weddingId), ...payload.bankAccounts]
      }
      let nextEvents = d.events
      if (payload.events) {
        nextEvents = [...d.events.filter((e) => e.weddingId !== weddingId), ...payload.events]
      }
      let nextSettings = d.settings
      if (payload.settings) {
        nextSettings = d.settings.map((s) =>
          s.weddingId === weddingId ? { ...s, ...payload.settings } : s
        )
      }
      return {
        ...d,
        weddings: nextWeddings,
        photos: nextPhotos,
        bankAccounts: nextBanks,
        events: nextEvents,
        settings: nextSettings,
      }
    })
    triggerCloudSync(weddingId)
  },
  upsertGuest(guest: Guest) {
    mutate((d) => {
      const exists = d.guests.some((g) => g.id === guest.id)
      return {
        ...d,
        guests: exists ? d.guests.map((g) => (g.id === guest.id ? guest : g)) : [...d.guests, guest],
      }
    })
  },
  deleteGuest(id: string) {
    mutate((d) => ({ ...d, guests: d.guests.filter((g) => g.id !== id) }))
  },
  importGuests(
    weddingId: string,
    rows: Array<{ name: string; displayName?: string; prefix?: string; numberOfGuests?: number; relationship?: string }>,
  ) {
    const existing = db.guests.filter((g) => g.weddingId === weddingId).map((g) => g.slug)
    const created: Guest[] = rows.map((row) => {
      const base = slugifyVi(row.displayName || row.name) || uid('g')
      const slug = uniqueSlug(existing, base)
      existing.push(slug)
      return {
        id: uid('guest'),
        weddingId,
        name: row.name,
        displayName: row.displayName || row.name,
        prefix: row.prefix,
        slug,
        numberOfGuests: row.numberOfGuests || 1,
        relationship: row.relationship || 'Khách mời',
        status: 'pending',
        createdAt: new Date().toISOString(),
      }
    })
    mutate((d) => ({ ...d, guests: [...d.guests, ...created] }))
    return created
  },
  addRsvp(rsvp: Rsvp) {
    mutate((d) => ({ ...d, rsvps: [rsvp, ...d.rsvps] }))
  },
  addWish(wish: Wish) {
    mutate((d) => ({ ...d, wishes: [wish, ...d.wishes] }))
  },
  mergeWishes(weddingId: string, incoming: Wish[]) {
    mutate((d) => {
      const other = d.wishes.filter((w) => w.weddingId !== weddingId)
      const current = d.wishes.filter((w) => w.weddingId === weddingId)
      const currentIds = new Set(current.map((w) => w.id))
      const combined = [...current]
      for (const inc of incoming) {
        if (!currentIds.has(inc.id)) {
          combined.push(inc)
          currentIds.add(inc.id)
        }
      }
      combined.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      return { ...d, wishes: [...combined, ...other] }
    })
  },
  updateWish(wish: Wish) {
    mutate((d) => ({ ...d, wishes: d.wishes.map((w) => (w.id === wish.id ? wish : w)) }))
  },
  deleteWish(id: string) {
    mutate((d) => ({ ...d, wishes: d.wishes.filter((w) => w.id !== id) }))
  },
}

function uniqueSlug(existing: string[], base: string) {
  let slug = base || uid('khach')
  let i = 2
  while (existing.includes(slug)) {
    slug = `${base}-${i}`
    i += 1
  }
  return slug
}

const StoreContext = createContext({ db, api: storeApi })

export function StoreProvider({ children }: { children: ReactNode }) {
  const current = useSyncExternalStore(subscribe, snapshot, snapshot)
  const value = useMemo(() => ({ db: current, api: storeApi }), [current])

  // Khởi tạo bridge cho syncService để có thể applyPack khi pull từ cloud
  useEffect(() => {
    syncService.initStoreBridge({
      applyPack: storeApi.applyPack.bind(storeApi),
      pack: storeApi.pack.bind(storeApi),
    })

    // Auto-pull dữ liệu từ Supabase khi khởi động (đồng bộ thiết bị mới)
    if (syncService.isConfigured()) {
      syncService.pullAll().catch((err) => console.warn('Auto-pull lỗi:', err))
    }
  }, [])

  return createElement(StoreContext.Provider, { value }, children)
}

export function useStore() {
  return useContext(StoreContext)
}
