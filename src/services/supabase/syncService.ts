import { supabase, isSupabaseConfigured } from './client'
import type { AppDatabase, WeddingPack, Rsvp } from '../../types'

let storeBridge: {
  applyPack: (pack: WeddingPack) => void
  pack: (weddingId: string) => WeddingPack | null
} | null = null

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

  /**
   * Push a single wedding and its full data to Supabase
   */
  async pushWedding(pack: WeddingPack): Promise<boolean> {
    if (!supabase || !isSupabaseConfigured()) return false

    try {
      const { wedding, settings, events, photos, loveStory, bankAccounts, guests } = pack

      // 1. Save full JSON snapshot for atomic, fail-proof restore across devices
      const { error: snapshotError } = await supabase.from('wedding_snapshots').upsert(
        {
          wedding_id: wedding.id,
          slug: wedding.slug,
          data: pack,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'wedding_id' }
      )
      if (snapshotError) console.warn('Snapshot upsert warning:', snapshotError.message)

      // 2. Upsert structured wedding row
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

      return true
    } catch (err) {
      console.error('Lỗi đẩy dữ liệu lên Supabase:', err)
      return false
    }
  },

  /**
   * Pull a single wedding by slug or ID from Supabase and sync into local Store
   */
  async pullWedding(slugOrId: string): Promise<boolean> {
    if (!supabase || !isSupabaseConfigured() || !storeBridge) return false

    try {
      // Look up snapshot first
      const { data: snapshot } = await supabase
        .from('wedding_snapshots')
        .select('data')
        .or(`slug.eq.${slugOrId},wedding_id.eq.${slugOrId}`)
        .maybeSingle()

      if (snapshot?.data) {
        const pack: WeddingPack = snapshot.data
        storeBridge.applyPack(pack)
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

      storeBridge.applyPack(pack)
      return true
    } catch (err) {
      console.warn('Lỗi kéo dữ liệu từ Supabase:', err)
      return false
    }
  },

  /**
   * Pull all weddings from Supabase into local store
   */
  async pullAll(): Promise<boolean> {
    if (!supabase || !isSupabaseConfigured() || !storeBridge) return false

    try {
      const { data: snapshots } = await supabase.from('wedding_snapshots').select('data')
      if (snapshots && snapshots.length > 0) {
        for (const s of snapshots) {
          if (s.data) {
            storeBridge.applyPack(s.data as WeddingPack)
          }
        }
        return true
      }
      return false
    } catch (err) {
      console.warn('Lỗi pullAll từ Supabase:', err)
      return false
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
