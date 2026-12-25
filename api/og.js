import fs from 'node:fs/promises'
import path from 'node:path'
import { DEFAULT_OG, OG_OVERRIDES_BY_SLUG, SITE_NAME, SITE_URL } from './ogConfig.js'
import { getPack } from './wedding.js'

const RESERVED_PREFIXES = new Set(['admin', 'preview', 'api', 'assets', 'images', 'music', 'w', 'wedding'])

let cachedTemplateHtml = null

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function getOrigin(req) {
  const protoHeader = req.headers?.['x-forwarded-proto']
  const hostHeader = req.headers?.['x-forwarded-host'] || req.headers?.host
  if (hostHeader) {
    const proto = typeof protoHeader === 'string' && protoHeader ? protoHeader.split(',')[0].trim() : 'https'
    const host = String(hostHeader).split(',')[0].trim()
    return `${proto}://${host}`
  }
  return SITE_URL
}

function normalizePathname(rawPath) {
  if (!rawPath) return '/'
  const clean = String(rawPath).split('?')[0].split('#')[0]
  return clean.startsWith('/') ? clean : `/${clean}`
}

function extractSlugFromPath(pathname) {
  const parts = pathname.split('/').filter(Boolean)
  if (parts.length === 0) return null

  if ((parts[0] === 'w' || parts[0] === 'wedding') && parts[1]) {
    return decodeURIComponent(parts[1])
  }

  if (!RESERVED_PREFIXES.has(parts[0])) {
    return decodeURIComponent(parts[0])
  }

  return null
}

function resolveAbsoluteImageUrl(imagePath, origin) {
  const fallback = `${origin}${DEFAULT_OG.image}`
  if (!imagePath || typeof imagePath !== 'string') return fallback

  const trimmed = imagePath.trim()
  if (!trimmed || trimmed.startsWith('data:') || trimmed === '/hero-wedding.jpg') return fallback
  if (/^https?:\/\//i.test(trimmed)) return trimmed

  return `${origin}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`
}

function formatDateVi(dateStr) {
  if (!dateStr || typeof dateStr !== 'string') return ''
  const isoMatch = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (isoMatch) {
    return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`
  }
  return dateStr
}

async function resolveMetadata(pathname, origin) {
  const slug = extractSlugFromPath(pathname)
  const canonicalUrl = `${origin}${pathname === '/' ? '/' : pathname}`

  let meta = {
    title: DEFAULT_OG.title,
    description: DEFAULT_OG.description,
    image: resolveAbsoluteImageUrl(DEFAULT_OG.image, origin),
    imageWidth: DEFAULT_OG.imageWidth,
    imageHeight: DEFAULT_OG.imageHeight,
    imageAlt: DEFAULT_OG.imageAlt,
    url: canonicalUrl,
    type: 'website',
    siteName: SITE_NAME,
  }

  if (!slug) return meta

  const override = OG_OVERRIDES_BY_SLUG[slug]
  if (override) {
    const dateLabel = formatDateVi(override.weddingDate)
    meta = {
      ...meta,
      title: override.title || meta.title,
      description: override.description || meta.description,
      image: resolveAbsoluteImageUrl(override.image || DEFAULT_OG.image, origin),
      imageWidth: override.imageWidth || DEFAULT_OG.imageWidth,
      imageHeight: override.imageHeight || DEFAULT_OG.imageHeight,
      imageAlt: override.imageAlt || override.title || meta.imageAlt,
      ...(dateLabel && !override.title?.includes(dateLabel) ? {} : {}),
    }
    return meta
  }

  try {
    const timeoutPromise = new Promise((resolve) => setTimeout(() => resolve(null), 2500))
    const result = await Promise.race([getPack(slug), timeoutPromise])
    const pack = result?.packs?.[0]
    const wedding = pack?.wedding

    if (wedding) {
      const coupleName =
        wedding.groom?.shortName && wedding.bride?.shortName
          ? `${wedding.groom.shortName} & ${wedding.bride.shortName}`
          : wedding.groom?.name && wedding.bride?.name
            ? `${wedding.groom.name} & ${wedding.bride.name}`
            : ''
      const dateLabel = formatDateVi(wedding.weddingDate)
      const seoTitle =
        pack.settings?.seoTitle ||
        (coupleName
          ? `Thiệp Mời Cưới ${coupleName}${dateLabel ? ` (${dateLabel})` : ''}`
          : DEFAULT_OG.title)
      const seoDescription =
        pack.settings?.seoDescription ||
        wedding.description ||
        (coupleName
          ? `Trân trọng kính mời bạn đến chung vui trong ngày trọng đại của ${coupleName}${dateLabel ? ` vào ngày ${dateLabel}` : ''}.`
          : DEFAULT_OG.description)
      const rawImage = wedding.coverImage || wedding.heroImage

      meta = {
        ...meta,
        title: seoTitle,
        description: seoDescription,
        image: resolveAbsoluteImageUrl(rawImage, origin),
        imageAlt: coupleName ? `Thiệp mời cưới ${coupleName}` : meta.imageAlt,
      }
    }
  } catch (err) {
    console.warn('OG metadata lookup fallback:', err?.message || err)
  }

  return meta
}

async function loadBaseHtml(origin) {
  if (cachedTemplateHtml) return cachedTemplateHtml

  const candidates = [
    path.join(process.cwd(), 'dist', 'index.html'),
    path.join(process.cwd(), 'index.html'),
  ]

  for (const filePath of candidates) {
    try {
      const html = await fs.readFile(filePath, 'utf8')
      if (html && html.includes('<head>')) {
        if (filePath.endsWith(path.join('dist', 'index.html'))) {
          cachedTemplateHtml = html
        }
        return html
      }
    } catch {
      // Try next candidate
    }
  }

  try {
    const res = await fetch(`${origin}/index.html`)
    if (res.ok) {
      const html = await res.text()
      cachedTemplateHtml = html
      return html
    }
  } catch {
    // Ignore and use minimal fallback below
  }

  return `<!doctype html>
<html lang="vi">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(DEFAULT_OG.title)}</title>
  </head>
  <body>
    <div id="root"></div>
  </body>
</html>`
}

function buildMetaTagsBlock(meta) {
  return [
    `<title>${escapeHtml(meta.title)}</title>`,
    `<meta name="description" content="${escapeHtml(meta.description)}" />`,
    `<meta property="og:type" content="${escapeHtml(meta.type)}" />`,
    `<meta property="og:site_name" content="${escapeHtml(meta.siteName)}" />`,
    `<meta property="og:url" content="${escapeHtml(meta.url)}" />`,
    `<meta property="og:title" content="${escapeHtml(meta.title)}" />`,
    `<meta property="og:description" content="${escapeHtml(meta.description)}" />`,
    `<meta property="og:image" content="${escapeHtml(meta.image)}" />`,
    `<meta property="og:image:width" content="${escapeHtml(meta.imageWidth)}" />`,
    `<meta property="og:image:height" content="${escapeHtml(meta.imageHeight)}" />`,
    `<meta property="og:image:alt" content="${escapeHtml(meta.imageAlt)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${escapeHtml(meta.title)}" />`,
    `<meta name="twitter:description" content="${escapeHtml(meta.description)}" />`,
    `<meta name="twitter:image" content="${escapeHtml(meta.image)}" />`,
  ].join('\n    ')
}

function injectMetadataIntoHtml(html, meta) {
  let cleaned = html
    .replace(/<title>[\s\S]*?<\/title>/gi, '')
    .replace(/<meta\s+name="(?:description|twitter:[^"]+)"[^>]*\/?>/gi, '')
    .replace(/<meta\s+property="og:[^"]+"[^>]*\/?>/gi, '')
    .replace(/<!--\s*(?:Open Graph|Twitter Card)[^>]*-->/gi, '')

  const metaBlock = buildMetaTagsBlock(meta)
  if (cleaned.includes('</head>')) {
    return cleaned.replace('</head>', `    ${metaBlock}\n  </head>`)
  }
  return cleaned.replace('<head>', `<head>\n    ${metaBlock}`)
}

export default async function handler(req, res) {
  try {
    const origin = getOrigin(req)
    const rawPath = typeof req.query?.path === 'string' ? req.query.path : req.url || '/'
    const pathname = normalizePathname(rawPath)

    const [baseHtml, meta] = await Promise.all([
      loadBaseHtml(origin),
      resolveMetadata(pathname, origin),
    ])

    const finalHtml = injectMetadataIntoHtml(baseHtml, meta)

    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=60, stale-while-revalidate=300')
    return res.status(200).send(finalHtml)
  } catch (err) {
    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    return res.status(500).send(`<!doctype html><html lang="vi"><head><meta charset="UTF-8"><title>${escapeHtml(DEFAULT_OG.title)}</title></head><body><div id="root"></div></body></html>`)
  }
}
