import { supabase, isSupabaseConfigured } from '../supabase/client'

export async function compressImage(
  file: File,
  maxSize = 1200,
  quality = 0.72
): Promise<{
  dataUrl: string
  width: number
  height: number
  bytes: number
  name: string
}> {
  let bitmap: ImageBitmap | HTMLImageElement
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    // Fallback cho trình duyệt di động hoặc định dạng không hỗ trợ ImageBitmap trực tiếp
    bitmap = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = reject
      img.src = URL.createObjectURL(file)
    })
  }

  const origWidth = bitmap.width || (bitmap as any).naturalWidth || 800
  const origHeight = bitmap.height || (bitmap as any).naturalHeight || 600

  const scale = Math.min(1, maxSize / Math.max(origWidth, origHeight))
  const width = Math.round(origWidth * scale)
  const height = Math.round(origHeight * scale)

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Không thể nén ảnh')

  ctx.drawImage(bitmap as any, 0, 0, width, height)

  // Thử xuất webp; nếu thiết bị không hỗ trợ thì xuất jpeg
  let dataUrl = canvas.toDataURL('image/webp', quality)
  if (!dataUrl.startsWith('data:image/webp')) {
    dataUrl = canvas.toDataURL('image/jpeg', quality)
  }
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
