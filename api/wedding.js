import fs from 'node:fs/promises'
import path from 'node:path'

const MEMORY_STORE = new Map()
const TMP_FILE = process.env.VERCEL
  ? '/tmp/wedding-api-store.json'
  : path.join(process.cwd(), '.local-api-data', 'weddings.json')

function getKvConfig() {
  const url = (process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '').trim().replace(/\/$/, '')
  const token = (process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '').trim()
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
  return (process.env.BLOB_READ_WRITE_TOKEN || '').trim() || null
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

  // 1. Upstash / Vercel KV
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

  // 4. Local/tmp fallback
  await readTmpStore()
  MEMORY_STORE.set(`id:${wedding.id}`, nextPack)
  MEMORY_STORE.set(`slug:${wedding.slug}`, nextPack)
  await writeTmpStore()
  return { persistent: !process.env.VERCEL, backend: process.env.VERCEL ? 'ephemeral-tmp' : 'local-file', updatedAt: now }
}

async function getPack(slugOrId) {
  // 1. Upstash / Vercel KV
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

  // 4. Local/tmp fallback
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
      const slug = typeof req.query?.slug === 'string' ? req.query.slug : undefined
      const id = typeof req.query?.id === 'string' ? req.query.id : undefined
      const result = await getPack(slug || id)
      return res.status(200).json({ ok: true, ...result })
    }

    if (req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body
      const pack = body?.pack || body
      const result = await savePack(pack)
      return res.status(200).json({ ok: true, ...result })
    }

    return res.status(405).json({ ok: false, error: 'Method not allowed' })
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || 'Internal error' })
  }
}
