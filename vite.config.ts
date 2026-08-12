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

      server.middlewares.use('/api/report', (req, res) => {
        void (async () => {
          try {
            const { default: handler } = (await server.ssrLoadModule('/api/report.ts')) as {
              default: (request: Request) => Promise<Response>
            }
            const chunks: Buffer[] = []
            for await (const chunk of req as Connect.IncomingMessage) {
              chunks.push(chunk as Buffer)
            }
            const request = new Request(`http://localhost${req.url ?? '/api/report'}`, {
              method: req.method ?? 'GET',
              headers: { 'content-type': req.headers['content-type'] ?? 'application/json' },
              body: req.method === 'GET' || req.method === 'HEAD' ? undefined : Buffer.concat(chunks),
            })
            const response = await handler(request)
            res.statusCode = response.status
            response.headers.forEach((value, key) => res.setHeader(key, value))
            res.end(Buffer.from(await response.arrayBuffer()))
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

// https://vite.dev/config/
export default defineConfig({
  base: './',
  plugins: [inspectAttr(), react(), apiDevPlugin()],
  server: {
    port: 3000,
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
