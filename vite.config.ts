import { defineConfig, type Connect } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'
import weddingHandler from './api/wedding.js'

function adaptApiResponse(res: Connect.ServerResponse) {
  const nodeRes = res as Connect.ServerResponse & {
    status?: (code: number) => { json: (payload: unknown) => void; send: (body: unknown) => void; end: () => void }
  }
  if (typeof nodeRes.status === 'function') return nodeRes
  nodeRes.status = (code: number) => {
    nodeRes.statusCode = code
    return {
      json(payload: unknown) {
        if (!nodeRes.getHeader('Content-Type')) nodeRes.setHeader('Content-Type', 'application/json; charset=utf-8')
        nodeRes.end(JSON.stringify(payload))
      },
      send(body: unknown) {
        nodeRes.end(body as never)
      },
      end() {
        nodeRes.end()
      },
    }
  }
  return nodeRes
}

function weddingApiPlugin() {
  const attach = (server: { middlewares: Connect.Server }) => {
    server.middlewares.use('/api/wedding', (req, res, next) => {
      const url = new URL(req.url || '/', 'http://localhost')
      const query: Record<string, string> = {}
      url.searchParams.forEach((value, key) => {
        query[key] = value
      })
      const nodeReq = req as Connect.IncomingMessage & { query?: Record<string, string>; body?: unknown }
      nodeReq.query = query
      const nodeRes = adaptApiResponse(res)
      const send = () => {
        Promise.resolve(weddingHandler(nodeReq, nodeRes)).catch(next)
      }
      if (req.method === 'POST' || req.method === 'PUT') {
        const chunks: Buffer[] = []
        req.on('data', (chunk) => chunks.push(Buffer.from(chunk)))
        req.on('end', () => {
          try {
            const raw = Buffer.concat(chunks).toString('utf8')
            nodeReq.body = raw ? JSON.parse(raw) : {}
          } catch {
            nodeRes.status(400).json({ ok: false, error: 'Invalid JSON' })
            return
          }
          send()
        })
        req.on('error', next)
        return
      }
      send()
    })
  }
  return {
    name: 'wedding-api',
    configureServer: attach,
    configurePreviewServer: attach,
  }
}

export default defineConfig({
  plugins: [weddingApiPlugin(), react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
})
