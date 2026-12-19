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
import { slugifyVi, uid } from '../../utils'
import { authService, type Session } from '../auth/authService'
import { syncService } from '../supabase/syncService'

const DB_KEY = 'wi_db_v6'

export function createCleanDatabase(): AppDatabase {
  const weddingId = 'wedding-clean'
  const weddingDate = '2026-11-30'
  return {
    users: [
      {
        id: 'user-admin',
        email: 'admin@demo.com',
        name: 'Quản trị viên',
        password: 'admin',
      },
    ],
    weddings: [
      {
        id: weddingId,
        ownerId: 'user-admin',
        slug: 'chu-re-co-dau',
        groom: {
          name: 'Tuấn Huy',
          shortName: 'Tuấn Huy',
          birthDate: '',
          father: '',
          mother: '',
          family: '',
          avatar: '',
          showBirthDate: false,
          showFamily: false,
        },
        bride: {
          name: 'Thanh Huyền',
          shortName: 'Thanh Huyền',
          birthDate: '',
          father: '',
          mother: '',
          family: '',
          avatar: '',
          showBirthDate: false,
          showFamily: false,
        },
        weddingDate,
        weddingTime: '18:00',
        lunarDate: 'Tức ngày 22 tháng 10 năm Bính Ngọ',
        heroImage: '/hero-wedding.jpg',
        coverImage: '/hero-wedding.jpg',
        description: 'Trân trọng kính mời bạn đến chung vui trong ngày hạnh phúc của chúng mình.',
        venueName: 'Tư gia',
        venueAddress: 'Địa chỉ tổ chức tiệc cưới',
        googleMapsUrl: '',
        facebook: '',
        instagram: '',
        templateId: 'template-01',
        themeId: 'burgundy',
        fontPreset: 'serif',
        layoutPreset: 'editorial',
        albumLayout: 'editorial',
        status: 'PUBLISHED',
        showOrnaments: true,
        musicEnabled: true,
        musicAutoplay: true,
        musicVolume: 0.35,
        musicUrl: '/music/vay-cuoi.mp3',
        createdAt: new Date().toISOString(),
        updatedAt: '2020-01-01T00:00:00.000Z',
      },
    ],
    events: [
      {
        id: 'ev-1',
        weddingId,
        title: 'Lễ Thành Hôn',
        date: weddingDate,
        time: '09:00',
        address: 'Tư gia nhà trai',
        description: 'Lễ thành hôn trang trọng tại tư gia.',
        icon: 'home',
        order: 1,
      },
      {
        id: 'ev-2',
        weddingId,
        title: 'Tiệc Cưới',
        date: weddingDate,
        time: '18:00',
        address: 'Trung Tâm Tiệc Cưới',
        description: 'Tiệc cưới thân mật cùng gia đình và bạn bè.',
        icon: 'party',
        order: 2,
      },
    ],
    photos: [
      {
        id: 'photo-1',
        weddingId,
        url: '/images/album/album1.jpg',
        alt: 'Ảnh cưới 1',
        width: 1200,
        height: 800,
        sizeLabel: '1200×800',
        bytes: 235437,
        order: 1,
        isCover: true,
        category: 'album',
      },
      {
        id: 'photo-2',
        weddingId,
        url: '/images/album/album2.jpg',
        alt: 'Ảnh cưới 2',
        width: 1200,
        height: 800,
        sizeLabel: '1200×800',
        bytes: 257916,
        order: 2,
        isCover: false,
        category: 'album',
      },
      {
        id: 'photo-3',
        weddingId,
        url: '/images/album/album3.jpg',
        alt: 'Ảnh cưới 3',
        width: 1200,
        height: 800,
        sizeLabel: '1200×800',
        bytes: 149893,
        order: 3,
        isCover: false,
        category: 'album',
      },
      {
        id: 'photo-4',
        weddingId,
        url: '/images/album/album4.jpg',
        alt: 'Ảnh cưới 4',
        width: 1200,
        height: 800,
        sizeLabel: '1200×800',
        bytes: 203710,
        order: 4,
        isCover: false,
        category: 'album',
      },
      {
        id: 'photo-5',
        weddingId,
        url: '/images/album/album5.jpg',
        alt: 'Ảnh cưới 5',
        width: 1200,
        height: 800,
        sizeLabel: '1200×800',
        bytes: 190274,
        order: 5,
        isCover: false,
        category: 'album',
      },
      {
        id: 'photo-6',
        weddingId,
        url: '/images/album/album6.jpg',
        alt: 'Ảnh cưới 6',
        width: 1200,
        height: 800,
        sizeLabel: '1200×800',
        bytes: 223802,
        order: 6,
        isCover: false,
        category: 'album',
      },
    ],
    loveStories: [],
    bankAccounts: [
      {
        id: 'b1',
        weddingId,
        bankName: 'MB Bank',
        accountName: 'TUAN HUY - THANH HUYEN',
        accountNumber: '',
        qrImage: '',
        forPerson: 'both',
      },
    ],
    guests: [
      {
        id: 'guest-kien',
        weddingId,
        name: 'Bạn Kiên',
        displayName: 'Bạn Kiên',
        slug: 'ban-kien',
        numberOfGuests: 1,
        relationship: 'Bạn bè',
        status: 'pending',
        createdAt: new Date().toISOString(),
      },
    ],
    rsvps: [],
    wishes: [],
    settings: [
      {
        weddingId,
        coverTitle: 'Trân trọng kính mời',
        invitationPrefix: 'Kính mời',
        defaultGuestLabel: 'Vợ chồng bạn chung',
        shareMessageTemplate:
          '💌 {groom} & {bride} trân trọng kính mời {guest} đến chung vui trong ngày trọng đại {date}. Thiệp mời: {url}',
        seoTitle: 'Tuấn Huy & Thanh Huyền – Thiệp Cưới Online',
        seoDescription: 'Trân trọng kính mời bạn đến chung vui trong ngày hạnh phúc của Tuấn Huy & Thanh Huyền.',
      },
    ],
  }
}

function loadDb(): AppDatabase {
  const raw = localStorage.getItem(DB_KEY)
  if (!raw) {
    const clean = createCleanDatabase()
    try {
      localStorage.setItem(DB_KEY, JSON.stringify(clean))
    } catch (e) {
      console.warn('Lưu khởi tạo db thất bại:', e)
    }
    return clean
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
    }
    return data
  } catch {
    const clean = createCleanDatabase()
    try {
      localStorage.setItem(DB_KEY, JSON.stringify(clean))
    } catch {}
    return clean
  }
}

let db = loadDb()
const listeners = new Set<() => void>()

function emit() {
  try {
    localStorage.setItem(DB_KEY, JSON.stringify(db))
  } catch (err) {
    console.warn('Cảnh báo: localStorage đã đầy dung lượng. Hãy cấu hình Supabase để lưu ảnh vĩnh viễn trên Cloud:', err)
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

const pendingSyncTimers = new Map<string, ReturnType<typeof setTimeout>>()

function touchWedding(weddings: Wedding[], weddingId: string): Wedding[] {
  const now = new Date().toISOString()
  return weddings.map((w) => (w.id === weddingId ? { ...w, updatedAt: now } : w))
}

function triggerCloudSync(weddingId?: string) {
  const key = weddingId || '__all__'
  const existingTimer = pendingSyncTimers.get(key)
  if (existingTimer) clearTimeout(existingTimer)

  const timer = setTimeout(() => {
    pendingSyncTimers.delete(key)
    if (weddingId) {
      const pack = storeApi.pack(weddingId)
      if (pack) {
        syncService.pushWedding(pack).catch((err) => console.warn('Cloud sync error:', err))
      }
    } else if (syncService.isConfigured()) {
      syncService.pushAll(db).catch((err) => console.warn('Cloud push all error:', err))
    }
  }, 250)
  pendingSyncTimers.set(key, timer)
}

export const storeApi = {
  applyPack(pack: WeddingPack) {
    mutate((d) => {
      const normalizedWedding: Wedding = {
        ...pack.wedding,
        groom: pack.wedding?.groom
          ? {
              ...pack.wedding.groom,
              name: pack.wedding.groom.name || 'Chú rể',
              shortName: pack.wedding.groom.shortName || 'Chú rể',
            }
          : { name: 'Chú rể', shortName: 'Chú rể', showBirthDate: false, showFamily: true },
        bride: pack.wedding?.bride
          ? {
              ...pack.wedding.bride,
              name: pack.wedding.bride.name || 'Cô dâu',
              shortName: pack.wedding.bride.shortName || 'Cô dâu',
            }
          : { name: 'Cô dâu', shortName: 'Cô dâu', showBirthDate: false, showFamily: true },
      }
      const wId = normalizedWedding.id
      return {
        ...d,
        weddings: [normalizedWedding, ...d.weddings.filter((w) => w.id !== wId && w.slug !== normalizedWedding.slug)],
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
    db = createCleanDatabase()
    emit()
    triggerCloudSync()
  },
  resetClean() {
    db = createCleanDatabase()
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
    triggerCloudSync(wedding.id)
    return wedding
  },
  saveSettings(settings: WeddingSettings) {
    mutate((d) => ({
      ...d,
      weddings: touchWedding(d.weddings, settings.weddingId),
      settings: d.settings.map((s) => (s.weddingId === settings.weddingId ? settings : s)),
    }))
    triggerCloudSync(settings.weddingId)
  },
  saveEvents(weddingId: string, events: WeddingEvent[]) {
    mutate((d) => ({
      ...d,
      weddings: touchWedding(d.weddings, weddingId),
      events: [...d.events.filter((e) => e.weddingId !== weddingId), ...events],
    }))
    triggerCloudSync(weddingId)
  },
  saveStories(weddingId: string, stories: LoveStoryItem[]) {
    mutate((d) => ({
      ...d,
      weddings: touchWedding(d.weddings, weddingId),
      loveStories: [...d.loveStories.filter((s) => s.weddingId !== weddingId), ...stories],
    }))
    triggerCloudSync(weddingId)
  },
  savePhotos(weddingId: string, photos: Photo[]) {
    mutate((d) => ({
      ...d,
      weddings: touchWedding(d.weddings, weddingId),
      photos: [...d.photos.filter((p) => p.weddingId !== weddingId), ...photos],
    }))
    triggerCloudSync(weddingId)
  },
  saveBanks(weddingId: string, banks: BankAccount[]) {
    mutate((d) => ({
      ...d,
      weddings: touchWedding(d.weddings, weddingId),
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
        weddings: touchWedding(d.weddings, guest.weddingId),
        guests: exists ? d.guests.map((g) => (g.id === guest.id ? guest : g)) : [...d.guests, guest],
      }
    })
    triggerCloudSync(guest.weddingId)
  },
  deleteGuest(id: string) {
    const target = db.guests.find((g) => g.id === id)
    mutate((d) => ({
      ...d,
      weddings: target ? touchWedding(d.weddings, target.weddingId) : d.weddings,
      guests: d.guests.filter((g) => g.id !== id),
    }))
    if (target) triggerCloudSync(target.weddingId)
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
    mutate((d) => ({
      ...d,
      weddings: touchWedding(d.weddings, weddingId),
      guests: [...d.guests, ...created],
    }))
    triggerCloudSync(weddingId)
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

    // Auto-pull dữ liệu từ Supabase hoặc /api/wedding khi khởi động (đồng bộ thiết bị mới)
    syncService.pullAll().catch((err) => console.warn('Auto-pull lỗi:', err))
  }, [])

  return createElement(StoreContext.Provider, { value }, children)
}

export function useStore() {
  return useContext(StoreContext)
}
