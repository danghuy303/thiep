const BASE = 'https://superjsonblob.com/api/jsonBlob'
export const INDEX_ID = 'af9a5f0b-c107-4140-b663-f69e026cbc56'

async function readError(res) {
  try {
    return await res.text()
  } catch {
    return ''
  }
}

export async function createJson(value) {
  const res = await fetch(BASE, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify(value),
  })
  if (!res.ok) throw new Error(`json store create ${res.status} ${await readError(res)}`)
  const json = await res.json()
  if (!json?.id) throw new Error('json store create missing id')
  return json.id
}

export async function putJson(id, value) {
  const res = await fetch(`${BASE}/${id}`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify(value),
  })
  if (!res.ok) throw new Error(`json store put ${res.status} ${await readError(res)}`)
}

export async function getJson(id) {
  const res = await fetch(`${BASE}/${id}`, {
    headers: { accept: 'application/json' },
    cache: 'no-store',
  })
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`json store get ${res.status} ${await readError(res)}`)
  return res.json()
}

export async function readIndex() {
  const index = await getJson(INDEX_ID)
  if (!index || typeof index !== 'object' || !index.byId || typeof index.byId !== 'object') {
    return { byId: {} }
  }
  return index
}

export async function writeIndex(index) {
  await putJson(INDEX_ID, { byId: index.byId || {} })
}
