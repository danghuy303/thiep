export function slugifyVi(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
}

export function uid(prefix = 'id'): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`
}

export function appUrl(): string {
  return (import.meta.env.VITE_APP_URL as string | undefined)?.replace(/\/$/, '') || window.location.origin
}

export function guestInviteUrl(weddingSlug: string, guestSlug?: string): string {
  const base = `${appUrl()}/w/${weddingSlug}`
  return guestSlug ? `${base}/${guestSlug}` : base
}

export function formatWeddingDate(iso: string, locale = 'vi-VN'): string {
  const d = new Date(`${iso}T00:00:00`)
  return d.toLocaleDateString(locale, { day: '2-digit', month: '2-digit', year: 'numeric' })
}

export function formatLongDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00`)
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' }).toUpperCase()
}

export function weekdayVi(iso: string): string {
  const map = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy']
  return map[new Date(`${iso}T00:00:00`).getDay()] ?? ''
}

export function buildShareMessage(template: string, vars: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => vars[key] ?? '')
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ')
}

export function extractYouTubeId(url?: string): string | null {
  if (!url) return null
  const regExp = /(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/
  const match = url.match(regExp)
  return match && match[1] ? match[1] : null
}

export function extractGoogleDriveId(url?: string): string | null {
  if (!url) return null
  const match = url.match(/drive\.google\.com\/(?:file\/d\/([a-zA-Z0-9_-]+)|open\?id=([a-zA-Z0-9_-]+)|uc\?id=([a-zA-Z0-9_-]+))/)
  return (match && (match[1] || match[2] || match[3])) || null
}

export const WEDDING_MUSIC_PRESETS = [
  { name: 'Váy Cưới (Bản hát lời chuẩn)', url: '/music/vay-cuoi.mp3' },
  { name: 'I Do - 911 (YouTube Link)', url: 'https://www.youtube.com/watch?v=1b5xG4L8h4g' },
  { name: 'Until I Found You - Stephen Sanchez', url: 'https://www.youtube.com/watch?v=GxldQ9eX2wo' },
  { name: 'Beautiful In White - Shane Filan', url: 'https://www.youtube.com/watch?v=XRuDQ6aYeD0' },
  { name: 'Ngày Đầu Tiên - Đức Phúc', url: 'https://www.youtube.com/watch?v=r0X6XzW-m-8' },
  { name: 'Ánh Nắng Của Anh - Đức Phúc', url: 'https://www.youtube.com/watch?v=FDnmc7wH1F8' },
]

export function getDirectAudioUrl(url?: string): string {
  if (!url || !url.trim() || url === '/music/vay-cuoi.mp3') return '/music/vay-cuoi.mp3?v=2'
  const u = url.trim()

  // Google Drive share link
  const driveId = extractGoogleDriveId(u)
  if (driveId) {
    return `https://docs.google.com/uc?export=download&id=${driveId}`
  }

  // Dropbox link
  if (u.includes('dropbox.com')) {
    return u.replace('dl=0', 'raw=1')
  }

  // YouTube link should be handled by embedded player, fallback url for audio tag
  if (extractYouTubeId(u)) {
    return ''
  }

  // ZingMP3 / Nhaccuatui web pages
  const lower = u.toLowerCase()
  if (
    lower.includes('zingmp3.vn') ||
    lower.includes('nhaccuatui.com') ||
    lower.endsWith('.html') ||
    lower.endsWith('.htm')
  ) {
    return '/music/vay-cuoi.mp3?v=2'
  }

  return u
}

/**
 * Nén gói dữ liệu thiệp cưới thành chuỗi mã hóa an toàn cho URL (URL-safe)
 * Giúp chia sẻ thiệp trực tiếp sang máy khác mà không cần cấu hình server.
 */
export async function packToUrlSafe(data: unknown): Promise<string> {
  const json = JSON.stringify(data)
  try {
    if (typeof CompressionStream !== 'undefined') {
      const stream = new Blob([json]).stream().pipeThrough(new CompressionStream('gzip'))
      const buffer = await new Response(stream).arrayBuffer()
      const bytes = new Uint8Array(buffer)
      let binary = ''
      for (let i = 0; i < bytes.length; i++) {
        binary += String.fromCharCode(bytes[i])
      }
      return 'gz.' + btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
    }
  } catch (e) {
    console.warn('Gzip compression fallback:', e)
  }
  // Fallback base64
  return 'b64.' + btoa(encodeURIComponent(json)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/**
 * Giải nén chuỗi URL-safe trở lại thành dữ liệu thiệp cưới JSON
 */
export async function unpackFromUrlSafe<T = any>(str: string): Promise<T | null> {
  try {
    if (str.startsWith('gz.')) {
      const clean = str.slice(3).replace(/-/g, '+').replace(/_/g, '/')
      const padded = clean + '='.repeat((4 - (clean.length % 4)) % 4)
      const binary = atob(padded)
      const bytes = new Uint8Array(binary.length)
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i)
      }
      if (typeof DecompressionStream !== 'undefined') {
        const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
        const text = await new Response(stream).text()
        return JSON.parse(text)
      }
    } else if (str.startsWith('b64.')) {
      const clean = str.slice(4).replace(/-/g, '+').replace(/_/g, '/')
      const padded = clean + '='.repeat((4 - (clean.length % 4)) % 4)
      const decoded = decodeURIComponent(atob(padded))
      return JSON.parse(decoded)
    } else {
      const clean = str.replace(/-/g, '+').replace(/_/g, '/')
      const padded = clean + '='.repeat((4 - (clean.length % 4)) % 4)
      const decoded = decodeURIComponent(atob(padded))
      return JSON.parse(decoded)
    }
  } catch (e) {
    console.warn('Giải nén dữ liệu URL thất bại:', e)
  }
  return null
}
