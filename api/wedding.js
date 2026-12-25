import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import { createJson, getJson, putJson, readIndex, writeIndex } from './jsonStore.js'

const MEMORY_STORE = new Map()
const TMP_FILE = process.env.VERCEL
  ? '/tmp/wedding-api-store.json'
  : path.join(process.cwd(), '.local-api-data', 'weddings.json')

function getR2Config() {
  const accountId = (process.env.R2_ACCOUNT_ID || process.env.CLOUDFLARE_R2_ACCOUNT_ID || process.env.CLOUDFLARE_ACCOUNT_ID || '').trim()
  const accessKeyId = (process.env.R2_ACCESS_KEY_ID || process.env.CLOUDFLARE_R2_ACCESS_KEY_ID || '').trim()
  const secretAccessKey = (process.env.R2_SECRET_ACCESS_KEY || process.env.CLOUDFLARE_R2_SECRET_ACCESS_KEY || '').trim()
  const bucket = (process.env.R2_BUCKET || process.env.R2_BUCKET_NAME || process.env.CLOUDFLARE_R2_BUCKET || 'wedding-data').trim()
  const endpointRaw = (process.env.R2_ENDPOINT || (accountId ? `https://${accountId}.r2.cloudflarestorage.com` : '')).trim().replace(/\/$/, '')
  if (!endpointRaw || !accessKeyId || !secretAccessKey || !bucket) return null
  const url = new URL(endpointRaw)
  return { host: url.host, origin: url.origin, accessKeyId, secretAccessKey, bucket }
}

function sha256Hex(data) {
  return crypto.createHash('sha256').update(data).digest('hex')
}

function hmacSha256(key, data) {
  return crypto.createHmac('sha256', key).update(data).digest()
}

function encodeRfc3986(str) {
  return encodeURIComponent(str).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase())
}

async function r2Request(r2, { method = 'GET', key = '', query = {}, body = '', contentType = '' }) {
  const now = new Date()
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '')
  const dateStamp = amzDate.slice(0, 8)
  const region = 'auto'
  const service = 's3'

  const encodedKey = key ? '/' + key.split('/').map(encodeRfc3986).join('/') : ''
  const canonicalUri = `/${encodeRfc3986(r2.bucket)}${encodedKey}`

  const queryEntries = Object.entries(query)
    .filter(([, v]) => v !== undefined && v !== null)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  const canonicalQuery = queryEntries
    .map(([k, v]) => `${encodeRfc3986(k)}=${encodeRfc3986(String(v))}`)
    .join('&')

  const payloadHash = sha256Hex(body)
  const headersToSign = {
    host: r2.host,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
  }
  if (contentType) headersToSign['content-type'] = contentType

  const sortedHeaderKeys = Object.keys(headersToSign).sort()
  const canonicalHeaders = sortedHeaderKeys.map((k) => `${k}:${headersToSign[k]}\n`).join('')
  const signedHeaders = sortedHeaderKeys.join(';')

  const canonicalRequest = [
    method,
    canonicalUri,
    canonicalQuery,
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n')

  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, credentialScope, sha256Hex(canonicalRequest)].join('\n')

  const kDate = hmacSha256(`AWS4${r2.secretAccessKey}`, dateStamp)
  const kRegion = hmacSha256(kDate, region)
  const kService = hmacSha256(kRegion, service)
  const kSigning = hmacSha256(kService, 'aws4_request')
  const signature = crypto.createHmac('sha256', kSigning).update(stringToSign).digest('hex')

  const authorization = `AWS4-HMAC-SHA256 Credential=${r2.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`

  const url = `${r2.origin}${canonicalUri}${canonicalQuery ? `?${canonicalQuery}` : ''}`
  const fetchHeaders = { ...headersToSign, authorization }
  delete fetchHeaders.host

  return fetch(url, {
    method,
    headers: fetchHeaders,
    body: method === 'GET' || method === 'HEAD' ? undefined : body,
  })
}

async function r2GetJson(r2, key) {
  const res = await r2Request(r2, { method: 'GET', key })
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`R2 GET ${key} failed (${res.status})`)
  return res.json()
}

async function r2PutJson(r2, key, data) {
  const body = JSON.stringify(data)
  const res = await r2Request(r2, {
    method: 'PUT',
    key,
    body,
    contentType: 'application/json; charset=utf-8',
  })
  if (!res.ok) {
    const errText = await res.text().catch(() => '')
    throw new Error(`R2 PUT ${key} failed (${res.status}): ${errText.slice(0, 120)}`)
  }
}

async function r2ListKeys(r2, prefix) {
  const res = await r2Request(r2, {
    method: 'GET',
    query: { 'list-type': '2', prefix },
  })
  if (!res.ok) throw new Error(`R2 list failed (${res.status})`)
  const xml = await res.text()
  const keys = []
  const re = /<Key>([^<]+)<\/Key>/g
  let m
  while ((m = re.exec(xml)) !== null) {
    keys.push(m[1])
  }
  return keys
}

function getKvConfig() {
  let url = (process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '').trim().replace(/\/$/, '')
  let token = (process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '').trim()
  if (!url || !token) {
    for (const [k, v] of Object.entries(process.env)) {
      if (!v) continue
      if (!url && (k.endsWith('_KV_REST_API_URL') || k.endsWith('_REDIS_REST_URL'))) url = v.trim().replace(/\/$/, '')
      if (!token && (k.endsWith('_KV_REST_API_TOKEN') || k.endsWith('_REDIS_REST_TOKEN'))) token = v.trim()
    }
  }
  return url && token ? { url, token } : null
}

function getSupabaseConfig() {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim().replace(/\/$/, '')
  const key = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    ''
  ).trim()
  return url && key && url.startsWith('http') ? { url, key } : null
}

function getBlobToken() {
  if (process.env.BLOB_READ_WRITE_TOKEN) return process.env.BLOB_READ_WRITE_TOKEN.trim()
  for (const [k, v] of Object.entries(process.env)) {
    if (k.endsWith('_READ_WRITE_TOKEN') && v) return v.trim()
  }
  return null
}

async function kvCommand(kv, args) {
  const res = await fetch(kv.url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${kv.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(args),
  })
  if (!res.ok) throw new Error(`KV error ${res.status}`)
  const data = await res.json()
  return data.result
}

async function readTmpStore() {
  try {
    const raw = await fs.readFile(TMP_FILE, 'utf8')
    const parsed = JSON.parse(raw)
    if (parsed && typeof parsed === 'object') {
      for (const [k, v] of Object.entries(parsed)) {
        MEMORY_STORE.set(k, v)
      }
    }
  } catch {
    // ignore if file does not exist yet
  }
}

async function writeTmpStore() {
  try {
    await fs.mkdir(path.dirname(TMP_FILE), { recursive: true })
    await fs.writeFile(TMP_FILE, JSON.stringify(Object.fromEntries(MEMORY_STORE.entries())), 'utf8')
  } catch {
    // ignore write failures in read-only environments
  }
}

async function savePack(pack) {
  const wedding = pack?.wedding
  if (!wedding?.id || !wedding?.slug) {
    throw new Error('Missing wedding.id or wedding.slug')
  }
  const now = new Date().toISOString()
  const nextPack = {
    ...pack,
    wedding: {
      ...wedding,
      updatedAt: now,
    },
  }

  // 1. Cloudflare R2 (Free 10GB S3-compatible storage)
  const r2 = getR2Config()
  if (r2) {
    await Promise.all([
      r2PutJson(r2, `weddings/slug/${wedding.slug}.json`, nextPack),
      r2PutJson(r2, `weddings/id/${wedding.id}.json`, nextPack),
    ])
    return { persistent: true, backend: 'cloudflare-r2', updatedAt: now }
  }

  // 2. Upstash / Vercel KV
  const kv = getKvConfig()
  if (kv) {
    const serialized = JSON.stringify(nextPack)
    await kvCommand(kv, ['SET', `wedding:id:${wedding.id}`, serialized])
    await kvCommand(kv, ['SET', `wedding:slug:${wedding.slug}`, serialized])
    await kvCommand(kv, ['SADD', 'wedding:ids', wedding.id])
    return { persistent: true, backend: 'upstash-kv', updatedAt: now }
  }

  // 2. Supabase REST API
  const sb = getSupabaseConfig()
  if (sb) {
    const headers = {
      apikey: sb.key,
      Authorization: `Bearer ${sb.key}`,
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates',
    }
    // Remove stale slug with different wedding_id
    await fetch(
      `${sb.url}/rest/v1/wedding_snapshots?slug=eq.${encodeURIComponent(wedding.slug)}&wedding_id=neq.${encodeURIComponent(wedding.id)}`,
      { method: 'DELETE', headers }
    )
    const upsertRes = await fetch(`${sb.url}/rest/v1/wedding_snapshots?on_conflict=wedding_id`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        wedding_id: wedding.id,
        slug: wedding.slug,
        data: nextPack,
        updated_at: now,
      }),
    })
    if (!upsertRes.ok) {
      throw new Error(`Supabase REST error ${upsertRes.status}`)
    }
    return { persistent: true, backend: 'supabase', updatedAt: now }
  }

  // 3. Vercel Blob
  const blobToken = getBlobToken()
  if (blobToken) {
    const body = JSON.stringify(nextPack)
    const putBySlug = await fetch(`https://blob.vercel-storage.com/weddings/${encodeURIComponent(wedding.slug)}.json`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${blobToken}`,
        'Content-Type': 'application/json',
        'x-add-random-suffix': '0',
      },
      body,
    })
    if (!putBySlug.ok) {
      throw new Error(`Vercel Blob error ${putBySlug.status}`)
    }
    return { persistent: true, backend: 'vercel-blob', updatedAt: now }
  }

  // 4. Shared JSON store — same data for every browser and device, no extra account
  try {
    return await savePackShared(nextPack)
  } catch (err) {
    console.warn('Shared JSON store save failed:', err?.message || err)
  }

  // 5. Local/tmp fallback
  await readTmpStore()
  MEMORY_STORE.set(`id:${wedding.id}`, nextPack)
  MEMORY_STORE.set(`slug:${wedding.slug}`, nextPack)
  await writeTmpStore()
  return { persistent: !process.env.VERCEL, backend: process.env.VERCEL ? 'ephemeral-tmp' : 'local-file', updatedAt: now }
}

async function savePackShared(nextPack) {
  const wedding = nextPack.wedding
  const index = await readIndex()
  const existing = index.byId[wedding.id]
  let blobId = existing?.blobId
  if (blobId) {
    await putJson(blobId, nextPack)
  } else {
    blobId = await createJson(nextPack)
  }
  for (const [id, entry] of Object.entries(index.byId)) {
    if (id !== wedding.id && entry?.slug === wedding.slug) delete index.byId[id]
  }
  index.byId[wedding.id] = {
    slug: wedding.slug,
    blobId,
    updatedAt: wedding.updatedAt,
  }
  await writeIndex(index)
  return { persistent: true, backend: 'shared-json', updatedAt: wedding.updatedAt }
}

async function saveAsset(dataUrl) {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:')) {
    throw new Error('Invalid asset')
  }
  const r2 = getR2Config()
  if (r2) {
    const decoded = decodeDataUrl(dataUrl)
    if (!decoded) throw new Error('Invalid data URL')
    const hash = sha256Hex(decoded.buffer).slice(0, 24)
    const ext = decoded.mime.includes('webp') ? 'webp' : decoded.mime.includes('png') ? 'png' : 'jpg'
    const key = `assets/${hash}.${ext}`
    const putRes = await r2Request(r2, {
      method: 'PUT',
      key,
      body: decoded.buffer,
      contentType: decoded.mime,
    })
    if (!putRes.ok) throw new Error(`R2 asset upload failed (${putRes.status})`)
    return { persistent: true, backend: 'cloudflare-r2', id: key, url: `/api/wedding?asset=${encodeURIComponent(key)}` }
  }
  const id = await createJson({ dataUrl })
  return { persistent: true, backend: 'shared-json', id, url: `/api/wedding?asset=${id}` }
}

function decodeDataUrl(dataUrl) {
  const match = /^data:([^;,]+);base64,([\s\S]+)$/.exec(dataUrl || '')
  if (!match) return null
  return { mime: match[1], buffer: Buffer.from(match[2], 'base64') }
}

async function getPackShared(slugOrId) {
  const index = await readIndex()
  const entries = Object.entries(index.byId || {})
  const matched = slugOrId
    ? entries.filter(([id, entry]) => id === slugOrId || entry?.slug === slugOrId)
    : entries
  const packs = []
  for (const [, entry] of matched) {
    if (!entry?.blobId) continue
    const pack = await getJson(entry.blobId)
    if (pack?.wedding) packs.push(pack)
  }
  return { packs, backend: 'shared-json', persistent: true }
}

export async function getPack(slugOrId) {
  // 1. Cloudflare R2
  const r2 = getR2Config()
  if (r2) {
    if (slugOrId) {
      const bySlug = await r2GetJson(r2, `weddings/slug/${slugOrId}.json`)
      if (bySlug?.wedding) return { packs: [bySlug], backend: 'cloudflare-r2', persistent: true }
      const byId = await r2GetJson(r2, `weddings/id/${slugOrId}.json`)
      if (byId?.wedding) return { packs: [byId], backend: 'cloudflare-r2', persistent: true }
      return { packs: [], backend: 'cloudflare-r2', persistent: true }
    }
    const keys = await r2ListKeys(r2, 'weddings/slug/')
    const packs = (await Promise.all(keys.map((k) => r2GetJson(r2, k)))).filter((p) => p?.wedding)
    return { packs, backend: 'cloudflare-r2', persistent: true }
  }

  // 2. Upstash / Vercel KV
  const kv = getKvConfig()
  if (kv) {
    if (slugOrId) {
      const bySlug = await kvCommand(kv, ['GET', `wedding:slug:${slugOrId}`])
      if (bySlug) return { packs: [JSON.parse(bySlug)], backend: 'upstash-kv', persistent: true }
      const byId = await kvCommand(kv, ['GET', `wedding:id:${slugOrId}`])
      if (byId) return { packs: [JSON.parse(byId)], backend: 'upstash-kv', persistent: true }
      return { packs: [], backend: 'upstash-kv', persistent: true }
    }
    const ids = (await kvCommand(kv, ['SMEMBERS', 'wedding:ids'])) || []
    const packs = []
    for (const id of ids) {
      const raw = await kvCommand(kv, ['GET', `wedding:id:${id}`])
      if (raw) packs.push(JSON.parse(raw))
    }
    return { packs, backend: 'upstash-kv', persistent: true }
  }

  // 2. Supabase REST API
  const sb = getSupabaseConfig()
  if (sb) {
    const headers = {
      apikey: sb.key,
      Authorization: `Bearer ${sb.key}`,
    }
    const query = slugOrId
      ? `or=(slug.eq.${encodeURIComponent(slugOrId)},wedding_id.eq.${encodeURIComponent(slugOrId)})&select=data,updated_at`
      : `select=data,updated_at&order=updated_at.desc`
    const res = await fetch(`${sb.url}/rest/v1/wedding_snapshots?${query}`, { headers })
    if (res.ok) {
      const rows = await res.json()
      const packs = (rows || []).map((r) => ({
        ...r.data,
        wedding: {
          ...r.data.wedding,
          updatedAt: r.updated_at || r.data.wedding?.updatedAt,
        },
      }))
      return { packs, backend: 'supabase', persistent: true }
    }
  }

  // 3. Vercel Blob
  const blobToken = getBlobToken()
  if (blobToken) {
    const listRes = await fetch(
      `https://blob.vercel-storage.com?prefix=${encodeURIComponent('weddings/')}`,
      { headers: { Authorization: `Bearer ${blobToken}` } }
    )
    if (listRes.ok) {
      const listData = await listRes.json()
      const blobs = listData.blobs || []
      const matched = slugOrId
        ? blobs.filter((b) => b.pathname === `weddings/${slugOrId}.json`)
        : blobs
      const packs = []
      for (const b of matched) {
        const itemRes = await fetch(b.url)
        if (itemRes.ok) packs.push(await itemRes.json())
      }
      return { packs, backend: 'vercel-blob', persistent: true }
    }
  }

  // 4. Shared JSON store
  try {
    const shared = await getPackShared(slugOrId)
    if (!slugOrId || shared.packs.length > 0) return shared
  } catch (err) {
    console.warn('Shared JSON store read failed:', err?.message || err)
  }

  // 5. Local/tmp fallback
  await readTmpStore()
  if (slugOrId) {
    const found = MEMORY_STORE.get(`slug:${slugOrId}`) || MEMORY_STORE.get(`id:${slugOrId}`)
    return {
      packs: found ? [found] : [],
      backend: process.env.VERCEL ? 'ephemeral-tmp' : 'local-file',
      persistent: !process.env.VERCEL,
    }
  }
  const seen = new Set()
  const packs = []
  for (const val of MEMORY_STORE.values()) {
    if (val?.wedding?.id && !seen.has(val.wedding.id)) {
      seen.add(val.wedding.id)
      packs.push(val)
    }
  }
  return {
    packs,
    backend: process.env.VERCEL ? 'ephemeral-tmp' : 'local-file',
    persistent: !process.env.VERCEL,
  }
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
  res.setHeader('Cache-Control', 'no-store')

  if (req.method === 'OPTIONS') {
    return res.status(204).end()
  }

  try {
    if (req.method === 'GET') {
      const assetId = typeof req.query?.asset === 'string' ? req.query.asset : undefined
      if (assetId) {
        const r2 = getR2Config()
        if (r2 && assetId.startsWith('assets/')) {
          const r2Res = await r2Request(r2, { method: 'GET', key: assetId })
          if (!r2Res.ok) return res.status(404).json({ ok: false, error: 'Asset not found' })
          const buf = Buffer.from(await r2Res.arrayBuffer())
          res.setHeader('Content-Type', r2Res.headers.get('content-type') || 'image/webp')
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
          return res.status(200).send(buf)
        }
        const doc = await getJson(assetId)
        const decoded = decodeDataUrl(doc?.dataUrl)
        if (!decoded) return res.status(404).json({ ok: false, error: 'Asset not found' })
        res.setHeader('Content-Type', decoded.mime)
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
        return res.status(200).send(decoded.buffer)
      }
      const slug = typeof req.query?.slug === 'string' ? req.query.slug : undefined
      const id = typeof req.query?.id === 'string' ? req.query.id : undefined
      const result = await getPack(slug || id)
      return res.status(200).json({ ok: true, ...result })
    }

    if (req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body
      if (typeof body?.asset === 'string') {
        const result = await saveAsset(body.asset)
        return res.status(200).json({ ok: true, ...result })
      }
      const pack = body?.pack || body
      const result = await savePack(pack)
      return res.status(200).json({ ok: true, ...result })
    }

    return res.status(405).json({ ok: false, error: 'Method not allowed' })
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || 'Internal error' })
  }
}
