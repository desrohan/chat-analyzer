import path from "path"
import react from "@vitejs/plugin-react"
import { defineConfig, loadEnv, type Connect, type Plugin } from "vite"
import { inspectAttr } from 'kimi-plugin-inspect-react'

/**
 * Dev-only: serve the serverless functions in `api/` through the Vite dev
 * server, so `npm run dev` behaves like `vercel dev` without the CLI.
 * Production still uses Vercel's native /api handling.
 */
function apiDevPlugin(): Plugin {
  return {
    name: 'api-dev-server',
    configureServer(server) {
      // make .env values visible to the serverless handlers (Vite only
      // exposes VITE_* to the client bundle by default)
      const env = loadEnv(server.config.mode, server.config.root, '')
      for (const [k, v] of Object.entries(env)) {
        if (!(k in process.env)) process.env[k] = v
      }

      for (const route of ['report', 'ask']) server.middlewares.use(`/api/${route}`, (req, res) => {
        void (async () => {
          try {
            const { default: handler } = (await server.ssrLoadModule(`/api/${route}.ts`)) as {
              default: (
                req: {
                  method?: string
                  headers: Record<string, string | string[] | undefined>
                  body?: unknown
                },
                res: {
                  setHeader(name: string, value: string): unknown
                  status(code: number): unknown
                  json(body: unknown): unknown
                },
              ) => Promise<unknown>
            }
            const chunks: Buffer[] = []
            for await (const chunk of req as Connect.IncomingMessage) {
              chunks.push(chunk as Buffer)
            }
            // mimic Vercel's Node runtime: JSON bodies arrive pre-parsed
            const raw = Buffer.concat(chunks).toString('utf8')
            let body: unknown = raw || undefined
            if (raw && (req.headers['content-type'] ?? '').includes('application/json')) {
              try {
                body = JSON.parse(raw)
              } catch {
                body = raw
              }
            }
            await handler(
              { method: req.method, headers: req.headers, body },
              {
                setHeader: (name, value) => res.setHeader(name, value),
                status(code) {
                  res.statusCode = code
                  return this
                },
                json(payload) {
                  res.setHeader('content-type', 'application/json')
                  res.end(JSON.stringify(payload))
                },
              },
            )
          } catch (e) {
            res.statusCode = 500
            res.setHeader('content-type', 'application/json')
            res.end(JSON.stringify({ error: 'dev_server_error', detail: String(e) }))
          }
        })()
      })
    },
  }
}

/**
 * Cross-origin isolation lets the in-browser embedding model use several CPU
 * threads (SharedArrayBuffer). "credentialless" keeps third-party scripts
 * and images working without CORP headers. Mirrored in vercel.json.
 */
const ISOLATION_HEADERS = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'credentialless',
}

// https://vite.dev/config/
export default defineConfig({
  base: './',
  plugins: [inspectAttr(), react(), apiDevPlugin()],
  server: {
    port: 3000,
    headers: ISOLATION_HEADERS,
  },
  preview: { headers: ISOLATION_HEADERS },
  // the embedding worker imports transformers.js; let it ship its own ONNX runtime as-is
  worker: { format: 'es' },
  optimizeDeps: { exclude: ['@huggingface/transformers'] },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
