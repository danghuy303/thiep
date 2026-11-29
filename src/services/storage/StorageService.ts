import { supabase, isSupabaseConfigured } from '../supabase/client'

export async function compressImage(
  file: File,
  maxSize = 1600,
  quality = 0.78
): Promise<{
  dataUrl: string
  width: number
  height: number
  bytes: number
  name: string
}> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height))
  const width = Math.round(bitmap.width * scale)
  const height = Math.round(bitmap.height * scale)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Không thể nén ảnh')
  ctx.drawImage(bitmap, 0, 0, width, height)
  const dataUrl = canvas.toDataURL('image/webp', quality)
  const bytes = Math.round((dataUrl.length * 3) / 4)
  return { dataUrl, width, height, bytes, name: file.name }
}

/**
 * Upload một ảnh lên Supabase Storage bucket "wedding-images".
 * Nếu Supabase chưa cấu hình, trả về dataUrl gốc.
 * @returns URL công khai của ảnh trên Supabase, hoặc dataUrl nếu chưa cấu hình.
 */
export async function uploadImageToCloud(
  dataUrl: string,
  fileName: string,
  weddingId: string
): Promise<string> {
  if (!supabase || !isSupabaseConfigured()) return dataUrl

  try {
    // Convert dataUrl → Blob
    const res = await fetch(dataUrl)
    const blob = await res.blob()

    // Đường dẫn file trong bucket: wedding-images/{weddingId}/{timestamp}-{fileName}
    const ext = blob.type.includes('webp') ? 'webp' : 'jpg'
    const safeName = fileName.replace(/[^a-z0-9.\-_]/gi, '_').replace(/\.[^/.]+$/, '')
    const path = `${weddingId}/${Date.now()}-${safeName}.${ext}`

    const { error } = await supabase.storage
      .from('wedding-images')
      .upload(path, blob, {
        contentType: blob.type,
        upsert: false,
      })

    if (error) {
      console.warn('Upload ảnh lên Supabase Storage thất bại:', error.message)
      return dataUrl // fallback: giữ base64
    }

    const { data: publicData } = supabase.storage
      .from('wedding-images')
      .getPublicUrl(path)

    return publicData?.publicUrl ?? dataUrl
  } catch (err) {
    console.warn('Lỗi uploadImageToCloud:', err)
    return dataUrl
  }
}
