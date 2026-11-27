import type { Wish } from '../../types'
import { storeApi } from './store'
import { uid } from '../../utils'

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.replace(/\/$/, '')
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const isCloudConfigured = (): boolean => {
  return Boolean(supabaseUrl && supabaseAnonKey && supabaseUrl.startsWith('http'))
}

export async function fetchOnlineWishes(weddingId: string): Promise<Wish[]> {
  if (!isCloudConfigured() || !supabaseUrl || !supabaseAnonKey) {
    return []
  }

  try {
    const res = await fetch(
      `${supabaseUrl}/rest/v1/wishes?wedding_id=eq.${encodeURIComponent(weddingId)}&order=created_at.desc&select=*`,
      {
        headers: {
          apikey: supabaseAnonKey,
          Authorization: `Bearer ${supabaseAnonKey}`,
        },
      },
    )

    if (!res.ok) {
      console.warn('Could not fetch online wishes:', res.statusText)
      return []
    }

    const rows = await res.json()
    const mapped: Wish[] = rows.map((r: any) => ({
      id: r.id || uid('wish'),
      weddingId: r.wedding_id || weddingId,
      name: r.name || 'Khách mời',
      message: r.message || '',
      visibility: r.visibility || 'visible',
      createdAt: r.created_at || new Date().toISOString(),
    }))

    // Sync into local store so UI updates seamlessly
    if (mapped.length > 0) {
      storeApi.mergeWishes(weddingId, mapped)
    }

    return mapped
  } catch (err) {
    console.warn('Network error fetching online wishes:', err)
    return []
  }
}

export async function submitWish(wish: {
  weddingId: string
  name: string
  message: string
}): Promise<Wish> {
  const newWish: Wish = {
    id: uid('wish'),
    weddingId: wish.weddingId,
    name: wish.name.trim() || 'Khách mời',
    message: wish.message.trim(),
    visibility: 'visible',
    createdAt: new Date().toISOString(),
  }

  // 1. Immediately save locally for instantaneous UI response
  storeApi.addWish(newWish)

  // 2. Sync to Supabase cloud if configured
  if (isCloudConfigured() && supabaseUrl && supabaseAnonKey) {
    try {
      void fetch(`${supabaseUrl}/rest/v1/wishes`, {
        method: 'POST',
        headers: {
          apikey: supabaseAnonKey,
          Authorization: `Bearer ${supabaseAnonKey}`,
          'Content-Type': 'application/json',
          Prefer: 'return=minimal',
        },
        body: JSON.stringify({
          wedding_id: newWish.weddingId,
          name: newWish.name,
          message: newWish.message,
          visibility: newWish.visibility,
        }),
      }).catch((err) => {
        console.warn('Failed to sync wish to cloud database:', err)
      })
    } catch (e) {
      console.warn('Cloud sync error:', e)
    }
  }

  return newWish
}
