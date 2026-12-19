import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const STORAGE_KEY_URL = 'wi_supabase_url'
const STORAGE_KEY_KEY = 'wi_supabase_key'

export function getSupabaseCredentials(): { url: string; key: string; isFromEnv: boolean } {
  const envUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim().replace(/\/$/, '') || ''
  const envKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || ''

  if (envUrl && envKey && !envUrl.includes('your-project')) {
    return { url: envUrl, key: envKey, isFromEnv: true }
  }

  try {
    const localUrl = localStorage.getItem(STORAGE_KEY_URL)?.trim().replace(/\/$/, '') || ''
    const localKey = localStorage.getItem(STORAGE_KEY_KEY)?.trim() || ''
    return { url: localUrl, key: localKey, isFromEnv: false }
  } catch {
    return { url: '', key: '', isFromEnv: false }
  }
}

export function saveSupabaseCredentials(url: string, key: string) {
  try {
    if (url) localStorage.setItem(STORAGE_KEY_URL, url.trim().replace(/\/$/, ''))
    else localStorage.removeItem(STORAGE_KEY_URL)

    if (key) localStorage.setItem(STORAGE_KEY_KEY, key.trim())
    else localStorage.removeItem(STORAGE_KEY_KEY)
  } catch (e) {
    console.warn('Lỗi lưu Supabase credentials vào localStorage:', e)
  }
  rebuildClient()
}

let activeClient: SupabaseClient | null = null

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

function rebuildClient(): SupabaseClient | null {
  try {
    const { url, key } = getSupabaseCredentials()
    if (url && key && isValidHttpUrl(url) && !url.includes('your-project')) {
      activeClient = createClient(url, key)
      return activeClient
    }
  } catch (err) {
    console.warn('Supabase client init error:', err)
  }
  activeClient = null
  return null
}

// Khởi tạo ban đầu
rebuildClient()

export const isSupabaseConfigured = (): boolean => {
  const { url, key } = getSupabaseCredentials()
  return Boolean(url && key && isValidHttpUrl(url) && !url.includes('your-project'))
}

export const getSupabase = (): SupabaseClient | null => {
  return activeClient || rebuildClient()
}

/**
 * Proxy supabase client để luôn gọi đến activeClient mới nhất
 */
export const supabase: SupabaseClient = new Proxy({} as SupabaseClient, {
  get(_, prop) {
    const client = getSupabase()
    if (!client) return undefined
    const val = (client as any)[prop]
    return typeof val === 'function' ? val.bind(client) : val
  },
})
