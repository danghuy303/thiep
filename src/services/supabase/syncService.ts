import { supabase, isSupabaseConfigured } from './client'
import { uploadImageToCloud } from '../storage/StorageService'
import type { AppDatabase, WeddingPack, Rsvp } from '../../types'

let storeBridge: {
  applyPack: (pack: WeddingPack) => void
  pack: (weddingId: string) => WeddingPack | null
} | null = null

async function uploadIfDataUrl(url: string | undefined, name: string, weddingId: string): Promise<{ url: string; changed: boolean }> {
  if (!url || !url.startsWith('data:image/')) return { url: url || '', changed: false }
  const uploaded = await uploadImageToCloud(url, name, weddingId)
  return { url: uploaded, changed: uploaded !== url }
}

async function ensureCloudImages(pack: WeddingPack): Promise<{ pack: WeddingPack; changed: boolean }> {
  const weddingId = pack.wedding.id
  let changed = false

  const hero = await uploadIfDataUrl(pack.wedding.heroImage, 'hero.webp', weddingId)
  if (hero.changed) changed = true
  const cover = await uploadIfDataUrl(pack.wedding.coverImage, 'cover.webp', weddingId)
  if (cover.changed) changed = true
  const groomAvatar = await uploadIfDataUrl(pack.wedding.groom?.avatar, 'groom-avatar.webp', weddingId)
  if (groomAvatar.changed) changed = true
  const brideAvatar = await uploadIfDataUrl(pack.wedding.bride?.avatar, 'bride-avatar.webp', weddingId)
  if (brideAvatar.changed) changed = true

  const photos = await Promise.all(
    (pack.photos || []).map(async (p, idx) => {
      const res = await uploadIfDataUrl(p.url, p.alt || `photo-${idx + 1}.webp`, weddingId)
      if (res.changed) changed = true
      return res.changed ? { ...p, url: res.url } : p
    })
  )

  const bankAccounts = await Promise.all(
    (pack.bankAccounts || []).map(async (b, idx) => {
      const res = await uploadIfDataUrl(b.qrImage, `qr-${idx + 1}.webp`, weddingId)
      if (res.changed) changed = true
      return res.changed ? { ...b, qrImage: res.url } : b
    })
  )

  const events = await Promise.all(
    (pack.events || []).map(async (e, idx) => {
      const res = await uploadIfDataUrl(e.image, `event-${idx + 1}.webp`, weddingId)
      if (res.changed) changed = true
      return res.changed ? { ...e, image: res.url } : e
    })
  )

  const loveStory = await Promise.all(
    (pack.loveStory || []).map(async (s, idx) => {
      const res = await uploadIfDataUrl(s.image, `story-${idx + 1}.webp`, weddingId)
      if (res.changed) changed = true
      return res.changed ? { ...s, image: res.url } : s
    })
  )

  if (!changed) return { pack, changed: false }

  return {
    changed: true,
    pack: {
      ...pack,
      wedding: {
        ...pack.wedding,
        heroImage: hero.url,
        coverImage: cover.url,
        groom: { ...pack.wedding.groom, avatar: groomAvatar.url || pack.wedding.groom?.avatar },
        bride: { ...pack.wedding.bride, avatar: brideAvatar.url || pack.wedding.bride?.avatar },
      },
      photos,
      bankAccounts,
      events,
      loveStory,
    },
  }
}

async function syncChildTableIds(table: string, weddingId: string, keepIds: string[]) {
  if (!supabase) return
  try {
    if (keepIds.length === 0) {
      await supabase.from(table).delete().eq('wedding_id', weddingId)
    } else {
      const { data: existing } = await supabase.from(table).select('id').eq('wedding_id', weddingId)
      const keepSet = new Set(keepIds)
      const toDelete = (existing || []).map((r: any) => r.id).filter((id: string) => !keepSet.has(id))
      if (toDelete.length > 0) {
        await supabase.from(table).delete().in('id', toDelete)
      }
    }
  } catch (err) {
    console.warn(`Sync cleanup warning on ${table}:`, err)
  }
}

const assetUrlCache = new Map<string, Promise<string>>()

async function uploadDataUrlAsset(dataUrl: string): Promise<string> {
  if (!dataUrl.startsWith('data:')) return dataUrl
  const cached = assetUrlCache.get(dataUrl)
  if (cached) return cached
  const pending = (async () => {
    try {
      const res = await fetch('/api/wedding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ asset: dataUrl }),
      })
      if (!res.ok) return dataUrl
      const json = await res.json()
      return typeof json?.url === 'string' ? json.url : dataUrl
    } catch {
      return dataUrl
    }
  })()
  assetUrlCache.set(dataUrl, pending)
  return pending
}

async function externalizeDataUrls(pack: WeddingPack): Promise<WeddingPack> {
  const candidates = [
    pack.wedding.heroImage,
    pack.wedding.coverImage,
    pack.wedding.groom?.avatar,
    pack.wedding.bride?.avatar,
    ...(pack.photos || []).map((p) => p.url),
    ...(pack.bankAccounts || []).map((b) => b.qrImage),
    ...(pack.events || []).map((e) => e.image),
    ...(pack.loveStory || []).map((s) => s.image),
  ].filter((url): url is string => Boolean(url && url.startsWith('data:')))
  const unique = [...new Set(candidates)]
  if (unique.length === 0) return pack

  let cursor = 0
  const workers = Array.from({ length: Math.min(3, unique.length) }, async () => {
    while (cursor < unique.length) {
      const url = unique[cursor]
      cursor += 1
      await uploadDataUrlAsset(url)
    }
  })
  await Promise.all(workers)

  const mapUrl = async (url?: string) => (url && url.startsWith('data:') ? uploadDataUrlAsset(url) : url)

  const [heroImage, coverImage, groomAvatar, brideAvatar, photos, bankAccounts, events, loveStory] = await Promise.all([
    mapUrl(pack.wedding.heroImage),
    mapUrl(pack.wedding.coverImage),
    mapUrl(pack.wedding.groom?.avatar),
    mapUrl(pack.wedding.bride?.avatar),
    Promise.all((pack.photos || []).map(async (p) => ({ ...p, url: (await mapUrl(p.url)) || p.url }))),
    Promise.all((pack.bankAccounts || []).map(async (b) => ({ ...b, qrImage: await mapUrl(b.qrImage) }))),
    Promise.all((pack.events || []).map(async (e) => ({ ...e, image: await mapUrl(e.image) }))),
    Promise.all((pack.loveStory || []).map(async (s) => ({ ...s, image: await mapUrl(s.image) }))),
  ])

  return {
    ...pack,
    wedding: {
      ...pack.wedding,
      heroImage: heroImage || pack.wedding.heroImage,
      coverImage: coverImage || pack.wedding.coverImage,
      groom: { ...pack.wedding.groom, avatar: groomAvatar || pack.wedding.groom?.avatar },
      bride: { ...pack.wedding.bride, avatar: brideAvatar || pack.wedding.bride?.avatar },
    },
    photos,
    bankAccounts,
    events,
    loveStory,
  }
}

function shouldApplyCloudPack(incoming: WeddingPack): boolean {
  if (!storeBridge) return false
  const local = storeBridge.pack(incoming.wedding.id)
  if (!local) return true
  const localTime = local.wedding.updatedAt ? new Date(local.wedding.updatedAt).getTime() : 0
  const cloudTime = incoming.wedding.updatedAt ? new Date(incoming.wedding.updatedAt).getTime() : 0
  if (!localTime || !cloudTime) return true
  return cloudTime >= localTime
}

export const syncService = {
  initStoreBridge(bridge: {
    applyPack: (pack: WeddingPack) => void
    pack: (weddingId: string) => WeddingPack | null
  }) {
    storeBridge = bridge
  },

  isConfigured(): boolean {
    return isSupabaseConfigured()
  },

  async pushToApi(pack: WeddingPack): Promise<{ ok: boolean; persistent: boolean; backend?: string; error?: string }> {
    try {
      const prepared = await externalizeDataUrls(pack)
      const res = await fetch('/api/wedding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pack: prepared }),
      })
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}))
        return {
          ok: false,
          persistent: false,
          error: errJson?.error || `HTTP ${res.status}`,
        }
      }
      const json = await res.json()
      const ok = Boolean(json?.ok)
      if (ok && storeBridge) {
        storeBridge.applyPack({
          ...prepared,
          wedding: {
            ...prepared.wedding,
            updatedAt: json.updatedAt || prepared.wedding.updatedAt,
          },
        })
      }
      return {
        ok,
        persistent: Boolean(json?.persistent),
        backend: json?.backend,
        error: json?.error,
      }
    } catch (err: any) {
      return { ok: false, persistent: false, error: err?.message || 'Network error' }
    }
  },

  async pullFromApi(slugOrId?: string): Promise<boolean> {
    if (!storeBridge) return false
    try {
      const url = slugOrId ? `/api/wedding?slug=${encodeURIComponent(slugOrId)}` : '/api/wedding'
      const res = await fetch(url, { cache: 'no-store' })
      if (res.ok) {
        const json = await res.json()
        const packs: WeddingPack[] = json?.packs || []
        if (packs.length > 0) {
          for (const pack of packs) {
            if (pack?.wedding && shouldApplyCloudPack(pack)) {
              storeBridge.applyPack(pack)
            }
          }
          return true
        }
      }
    } catch {
      // fall through to static wedding-data.json
    }

    // Fallback: static /wedding-data.json in public/ (100% persistent, zero DB needed)
    try {
      const staticRes = await fetch('/wedding-data.json', { cache: 'no-store' })
      if (!staticRes.ok) return false
      const data = await staticRes.json()
      const packs: WeddingPack[] = Array.isArray(data?.packs)
        ? data.packs
        : data?.wedding
          ? [data]
          : []
      let applied = false
      for (const pack of packs) {
        if (pack?.wedding && (!slugOrId || pack.wedding.slug === slugOrId || pack.wedding.id === slugOrId)) {
          if (shouldApplyCloudPack(pack)) {
            storeBridge.applyPack(pack)
          }
          applied = true
        }
      }
      return applied
    } catch {
      return false
    }
  },

  async pushWeddingWithStatus(rawPack: WeddingPack): Promise<{ ok: boolean; persistent: boolean; backend?: string; error?: string }> {
    if (supabase && isSupabaseConfigured()) {
      this._lastError = undefined
      const ok = await this.pushWedding(rawPack)
      return { ok, persistent: ok, backend: 'supabase', error: ok ? undefined : this._lastError || 'Supabase từ chối ghi dữ liệu' }
    }
    return this.pushToApi(rawPack)
  },

  _lastError: undefined as string | undefined,

  /**
   * Push a single wedding and its full data to Supabase (and /api/wedding fallback)
   */
  async pushWedding(rawPack: WeddingPack): Promise<boolean> {
    if (!supabase || !isSupabaseConfigured()) {
      const apiRes = await this.pushToApi(rawPack)
      return apiRes.ok
    }

    try {
      this._lastError = undefined
      const { pack: cloudPack, changed } = await ensureCloudImages(rawPack)
      const now = new Date().toISOString()
      const pack: WeddingPack = {
        ...cloudPack,
        wedding: {
          ...cloudPack.wedding,
          updatedAt: cloudPack.wedding.updatedAt || now,
        },
      }
      if (changed && storeBridge) {
        storeBridge.applyPack(pack)
      }

      const { wedding, settings, events, photos, loveStory, bankAccounts, guests } = pack

      // 1. Clear any stale snapshot/wedding with the same slug but a different ID (prevents unique slug conflict)
      await supabase.from('wedding_snapshots').delete().eq('slug', wedding.slug).neq('wedding_id', wedding.id)
      await supabase.from('weddings').delete().eq('slug', wedding.slug).neq('id', wedding.id)

      // 2. Save full JSON snapshot for atomic, fail-proof restore across devices
      const { error: snapshotError } = await supabase.from('wedding_snapshots').upsert(
        {
          wedding_id: wedding.id,
          slug: wedding.slug,
          data: pack,
          updated_at: now,
        },
        { onConflict: 'wedding_id' }
      )
      if (snapshotError) {
        this._lastError = snapshotError.message
        console.error('Snapshot upsert error:', snapshotError.message)
        return false
      }

      // 3. Upsert structured wedding row
      await supabase.from('weddings').upsert(
        {
          id: wedding.id,
          owner_id: wedding.ownerId,
          slug: wedding.slug,
          groom: wedding.groom,
          bride: wedding.bride,
          wedding_date: wedding.weddingDate,
          wedding_time: wedding.weddingTime,
          lunar_date: wedding.lunarDate,
          hero_image: wedding.heroImage,
          cover_image: wedding.coverImage,
          description: wedding.description,
          venue_name: wedding.venueName,
          venue_address: wedding.venueAddress,
          google_maps_url: wedding.googleMapsUrl,
          facebook: wedding.facebook,
          instagram: wedding.instagram,
          template_id: wedding.templateId,
          theme_id: wedding.themeId,
          font_preset: wedding.fontPreset,
          layout_preset: wedding.layoutPreset,
          album_layout: wedding.albumLayout,
          status: wedding.status,
          show_ornaments: wedding.showOrnaments,
          music_url: wedding.musicUrl,
          music_enabled: wedding.musicEnabled,
          music_autoplay: wedding.musicAutoplay,
          music_volume: wedding.musicVolume,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' }
      )

      // 3. Upsert settings
      if (settings) {
        await supabase.from('settings').upsert(
          {
            wedding_id: wedding.id,
            cover_title: settings.coverTitle,
            invitation_prefix: settings.invitationPrefix,
            default_guest_label: settings.defaultGuestLabel,
            share_message_template: settings.shareMessageTemplate,
            seo_title: settings.seoTitle,
            seo_description: settings.seoDescription,
          },
          { onConflict: 'wedding_id' }
        )
      }

      // 4. Upsert events
      if (events && events.length > 0) {
        await supabase.from('events').upsert(
          events.map((e) => ({
            id: e.id,
            wedding_id: wedding.id,
            title: e.title,
            date: e.date,
            time: e.time,
            address: e.address,
            description: e.description,
            image: e.image,
            google_maps_url: e.googleMapsUrl,
            icon: e.icon,
            sort_order: e.order,
          })),
          { onConflict: 'id' }
        )
      }

      // 5. Upsert photos
      if (photos && photos.length > 0) {
        await supabase.from('photos').upsert(
          photos.map((p) => ({
            id: p.id,
            wedding_id: wedding.id,
            url: p.url,
            alt: p.alt,
            width: p.width,
            height: p.height,
            size_label: p.sizeLabel,
            bytes: p.bytes,
            sort_order: p.order,
            is_cover: p.isCover,
            category: p.category,
          })),
          { onConflict: 'id' }
        )
      }

      // 6. Upsert stories
      if (loveStory && loveStory.length > 0) {
        await supabase.from('love_stories').upsert(
          loveStory.map((s) => ({
            id: s.id,
            wedding_id: wedding.id,
            year: s.year,
            title: s.title,
            content: s.content,
            image: s.image,
            sort_order: s.order,
          })),
          { onConflict: 'id' }
        )
      }

      // 7. Upsert bank accounts
      if (bankAccounts && bankAccounts.length > 0) {
        await supabase.from('bank_accounts').upsert(
          bankAccounts.map((b) => ({
            id: b.id,
            wedding_id: wedding.id,
            bank_name: b.bankName,
            account_name: b.accountName,
            account_number: b.accountNumber,
            qr_image: b.qrImage,
            for_person: b.forPerson,
          })),
          { onConflict: 'id' }
        )
      }

      // 8. Upsert guests
      if (guests && guests.length > 0) {
        await supabase.from('guests').upsert(
          guests.map((g) => ({
            id: g.id,
            wedding_id: wedding.id,
            name: g.name,
            display_name: g.displayName,
            slug: g.slug,
            prefix: g.prefix,
            number_of_guests: g.numberOfGuests,
            relationship: g.relationship,
            guest_group: g.guestGroup,
            status: g.status,
          })),
          { onConflict: 'id' }
        )
      }

      // 9. Clean up deleted child rows so structured tables stay consistent with snapshot
      await Promise.all([
        syncChildTableIds('events', wedding.id, (events || []).map((e) => e.id)),
        syncChildTableIds('photos', wedding.id, (photos || []).map((p) => p.id)),
        syncChildTableIds('love_stories', wedding.id, (loveStory || []).map((s) => s.id)),
        syncChildTableIds('bank_accounts', wedding.id, (bankAccounts || []).map((b) => b.id)),
        syncChildTableIds('guests', wedding.id, (guests || []).map((g) => g.id)),
      ])

      // Also mirror to /api/wedding (non-blocking)
      void this.pushToApi(pack)

      return true
    } catch (err) {
      console.error('Lỗi đẩy dữ liệu lên Supabase:', err)
      return false
    }
  },

  /**
   * Pull a single wedding by slug or ID from Supabase or /api/wedding and sync into local Store
   */
  async pullWedding(slugOrId: string): Promise<boolean> {
    if (!storeBridge) return false
    if (!supabase || !isSupabaseConfigured()) {
      return this.pullFromApi(slugOrId)
    }

    try {
      // Look up snapshot first
      const { data: snapshot } = await supabase
        .from('wedding_snapshots')
        .select('data, updated_at')
        .or(`slug.eq.${slugOrId},wedding_id.eq.${slugOrId}`)
        .maybeSingle()

      if (snapshot?.data) {
        const rawPack = snapshot.data as WeddingPack
        const pack: WeddingPack = {
          ...rawPack,
          wedding: {
            ...rawPack.wedding,
            updatedAt: snapshot.updated_at || rawPack.wedding.updatedAt,
          },
        }
        if (shouldApplyCloudPack(pack)) {
          storeBridge.applyPack(pack)
        }
        return true
      }

      // Fallback: look up in weddings table
      const { data: weddingRow } = await supabase
        .from('weddings')
        .select('*')
        .or(`slug.eq.${slugOrId},id.eq.${slugOrId}`)
        .maybeSingle()

      if (!weddingRow) return false

      const weddingId = weddingRow.id
      const [
        { data: settingsRow },
        { data: eventRows },
        { data: photoRows },
        { data: storyRows },
        { data: bankRows },
        { data: guestRows },
      ] = await Promise.all([
        supabase.from('settings').select('*').eq('wedding_id', weddingId).maybeSingle(),
        supabase.from('events').select('*').eq('wedding_id', weddingId).order('sort_order', { ascending: true }),
        supabase.from('photos').select('*').eq('wedding_id', weddingId).order('sort_order', { ascending: true }),
        supabase.from('love_stories').select('*').eq('wedding_id', weddingId).order('sort_order', { ascending: true }),
        supabase.from('bank_accounts').select('*').eq('wedding_id', weddingId),
        supabase.from('guests').select('*').eq('wedding_id', weddingId),
      ])

      const pack: WeddingPack = {
        wedding: {
          id: weddingRow.id,
          ownerId: weddingRow.owner_id || 'user-demo',
          slug: weddingRow.slug,
          groom: weddingRow.groom || {},
          bride: weddingRow.bride || {},
          weddingDate: weddingRow.wedding_date || '',
          weddingTime: weddingRow.wedding_time || '18:00',
          lunarDate: weddingRow.lunar_date || '',
          heroImage: weddingRow.hero_image || '',
          coverImage: weddingRow.cover_image || '',
          description: weddingRow.description || '',
          venueName: weddingRow.venue_name || '',
          venueAddress: weddingRow.venue_address || '',
          googleMapsUrl: weddingRow.google_maps_url || '',
          facebook: weddingRow.facebook || '',
          instagram: weddingRow.instagram || '',
          templateId: weddingRow.template_id || 'template-01',
          themeId: weddingRow.theme_id || 'burgundy',
          fontPreset: weddingRow.font_preset || 'serif',
          layoutPreset: weddingRow.layout_preset || 'editorial',
          albumLayout: weddingRow.album_layout || 'editorial',
          status: weddingRow.status || 'PUBLISHED',
          showOrnaments: weddingRow.show_ornaments ?? true,
          musicUrl: weddingRow.music_url || '/music/vay-cuoi.mp3',
          musicEnabled: weddingRow.music_enabled ?? true,
          musicAutoplay: weddingRow.music_autoplay ?? true,
          musicVolume: Number(weddingRow.music_volume) || 0.35,
          createdAt: weddingRow.created_at || new Date().toISOString(),
          updatedAt: weddingRow.updated_at || new Date().toISOString(),
        },
        settings: settingsRow
          ? {
              weddingId,
              coverTitle: settingsRow.cover_title || 'Trân trọng kính mời',
              invitationPrefix: settingsRow.invitation_prefix || 'Kính mời',
              defaultGuestLabel: settingsRow.default_guest_label || 'Vợ chồng bạn chung',
              shareMessageTemplate: settingsRow.share_message_template || '',
              seoTitle: settingsRow.seo_title,
              seoDescription: settingsRow.seo_description,
            }
          : {
              weddingId,
              coverTitle: 'Trân trọng kính mời',
              invitationPrefix: 'Kính mời',
              defaultGuestLabel: 'Vợ chồng bạn chung',
              shareMessageTemplate: '',
            },
        events: (eventRows || []).map((e: any) => ({
          id: e.id,
          weddingId: e.wedding_id,
          title: e.title,
          date: e.date || '',
          time: e.time || '',
          address: e.address || '',
          description: e.description || '',
          image: e.image,
          googleMapsUrl: e.google_maps_url,
          icon: e.icon || 'calendar',
          order: e.sort_order ?? 0,
        })),
        photos: (photoRows || []).map((p: any) => ({
          id: p.id,
          weddingId: p.wedding_id,
          url: p.url,
          alt: p.alt || '',
          width: p.width || 800,
          height: p.height || 600,
          sizeLabel: p.size_label || '',
          bytes: p.bytes || 0,
          order: p.sort_order ?? 0,
          isCover: p.is_cover ?? false,
          category: p.category || 'album',
        })),
        loveStory: (storyRows || []).map((s: any) => ({
          id: s.id,
          weddingId: s.wedding_id,
          year: s.year || '',
          title: s.title || '',
          content: s.content || '',
          image: s.image,
          order: s.sort_order ?? 0,
        })),
        bankAccounts: (bankRows || []).map((b: any) => ({
          id: b.id,
          weddingId: b.wedding_id,
          bankName: b.bank_name || '',
          accountName: b.account_name || '',
          accountNumber: b.account_number || '',
          qrImage: b.qr_image || '',
          forPerson: b.for_person || '',
        })),
        guests: (guestRows || []).map((g: any) => ({
          id: g.id,
          weddingId: g.wedding_id,
          name: g.name,
          displayName: g.display_name,
          slug: g.slug,
          prefix: g.prefix,
          numberOfGuests: g.number_of_guests || 1,
          relationship: g.relationship || 'Khách mời',
          guestGroup: g.guest_group,
          status: g.status || 'pending',
          createdAt: g.created_at || new Date().toISOString(),
        })),
        rsvps: [],
        wishes: [],
      }

      if (shouldApplyCloudPack(pack)) {
        storeBridge.applyPack(pack)
      }
      return true
    } catch (err) {
      console.warn('Lỗi kéo dữ liệu từ Supabase:', err)
      return false
    }
  },

  /**
   * Pull all weddings from Supabase or /api/wedding into local store
   */
  async pullAll(): Promise<boolean> {
    if (!storeBridge) return false
    if (!supabase || !isSupabaseConfigured()) {
      return this.pullFromApi()
    }

    try {
      const { data: snapshots } = await supabase
        .from('wedding_snapshots')
        .select('data, updated_at')
        .order('updated_at', { ascending: false })
      if (snapshots && snapshots.length > 0) {
        for (const s of snapshots) {
          if (s.data) {
            const rawPack = s.data as WeddingPack
            const pack: WeddingPack = {
              ...rawPack,
              wedding: {
                ...rawPack.wedding,
                updatedAt: s.updated_at || rawPack.wedding.updatedAt,
              },
            }
            if (shouldApplyCloudPack(pack)) {
              storeBridge.applyPack(pack)
            }
          }
        }
        return true
      }
      return await this.pullFromApi()
    } catch (err) {
      console.warn('Lỗi pullAll từ Supabase:', err)
      return this.pullFromApi()
    }
  },

  /**
   * Push all current weddings in local database to Supabase (1-click sync)
   */
  async pushAll(db: AppDatabase): Promise<{ success: boolean; count: number }> {
    if (!supabase || !isSupabaseConfigured() || !storeBridge) {
      return { success: false, count: 0 }
    }

    let count = 0
    for (const wedding of db.weddings) {
      const pack = storeBridge.pack(wedding.id)
      if (pack) {
        const ok = await this.pushWedding(pack)
        if (ok) count++
      }
    }
    return { success: count > 0, count }
  },

  /**
   * Submit RSVP to Supabase
   */
  async submitRsvp(rsvp: Rsvp): Promise<boolean> {
    if (!supabase || !isSupabaseConfigured()) return false
    try {
      await supabase.from('rsvps').insert({
        id: rsvp.id,
        wedding_id: rsvp.weddingId,
        guest_id: rsvp.guestId || null,
        name: rsvp.name,
        number_of_guests: rsvp.numberOfGuests,
        attendance: rsvp.attendance,
        message: rsvp.message,
        created_at: rsvp.createdAt,
      })
      return true
    } catch (err) {
      console.warn('Lỗi gửi RSVP lên Supabase:', err)
      return false
    }
  },
}
