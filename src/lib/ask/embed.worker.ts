/**
 * Embedding worker: runs a small multilingual sentence-embedding model
 * entirely in the browser (transformers.js + ONNX Runtime Web), off the
 * main thread so the dashboard never freezes.
 *
 * PRIVACY: message text enters this worker and leaves only as vectors. The
 * only network traffic is the one-time model download (model weights from
 * the Hugging Face Hub, runtime from a CDN), which the browser then caches.
 */

import { env, pipeline, type FeatureExtractionPipeline } from '@huggingface/transformers'
import { EMBED_DIMS, EMBED_MODEL } from '@/lib/ask/embedConfig'

export type EmbedIn =
  | { type: 'load' }
  | { type: 'index'; jobId: number; texts: string[] }
  | { type: 'cancel'; jobId: number }
  | { type: 'query'; id: number; text: string }

export type EmbedOut =
  | { type: 'load-progress'; loaded: number; total: number }
  | { type: 'ready'; device: 'webgpu' | 'wasm' }
  | { type: 'load-error'; message: string }
  | { type: 'index-progress'; jobId: number; done: number; total: number }
  | { type: 'index-done'; jobId: number; vectors: Float32Array }
  | { type: 'index-error'; jobId: number; message: string }
  | { type: 'query-result'; id: number; vector: Float32Array }
  | { type: 'query-error'; id: number; message: string }

const ctx = self as unknown as {
  onmessage: ((e: MessageEvent<EmbedIn>) => void) | null
  postMessage: (msg: EmbedOut, transfer?: Transferable[]) => void
}

// Self-hosted ONNX Runtime (no third-party CDN). The asyncify build is needed
// for WebGPU; browsers without WebGPU get the smaller plain build.
import ortAsyncifyMjs from '../../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.asyncify.mjs?url'
import ortAsyncifyWasm from '../../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.asyncify.wasm?url'
import ortPlainMjs from '../../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs?url'
import ortPlainWasm from '../../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm?url'

env.allowLocalModels = false
if (env.backends.onnx.wasm) {
  const gpu = 'gpu' in navigator
  // Multi-threaded WASM needs cross-origin isolation (COOP/COEP headers, see
  // vercel.json). Without it the runtime falls back to one thread.
  if (self.crossOriginIsolated) {
    env.backends.onnx.wasm.numThreads = Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 2) - 1))
  }
  env.backends.onnx.wasm.wasmPaths = gpu
    ? { mjs: ortAsyncifyMjs, wasm: ortAsyncifyWasm }
    : { mjs: ortPlainMjs, wasm: ortPlainWasm }
}

let extractor: FeatureExtractionPipeline | null = null
let loading: Promise<FeatureExtractionPipeline> | null = null
let device: 'webgpu' | 'wasm' = 'wasm'
const cancelled = new Set<number>()

/* One inference at a time: ONNX sessions do not like concurrent runs. */
let chain: Promise<unknown> = Promise.resolve()
function exclusive<T>(fn: () => Promise<T>): Promise<T> {
  const next = chain.then(fn, fn)
  chain = next.catch(() => undefined)
  return next
}

async function hasWebGpuF16(): Promise<boolean> {
  const gpu = (navigator as Navigator & { gpu?: { requestAdapter(): Promise<{ features: Set<string> } | null> } }).gpu
  if (!gpu) return false
  try {
    const adapter = await gpu.requestAdapter()
    return !!adapter && adapter.features.has('shader-f16')
  } catch {
    return false
  }
}

function load(): Promise<FeatureExtractionPipeline> {
  if (extractor) return Promise.resolve(extractor)
  if (loading) return loading

  const progress_callback = (p: { status: string; loaded?: number; total?: number }) => {
    if (p.status === 'progress_total' && p.total) {
      ctx.postMessage({ type: 'load-progress', loaded: p.loaded ?? 0, total: p.total })
    }
  }

  loading = (async () => {
    // WebGPU (fast) when the GPU can do fp16; otherwise 8-bit weights on WASM.
    if (await hasWebGpuF16()) {
      try {
        const pipe = (await pipeline('feature-extraction', EMBED_MODEL, {
          device: 'webgpu',
          dtype: 'fp16',
          progress_callback,
        })) as FeatureExtractionPipeline
        // smoke test: some drivers advertise WebGPU but fail on first run
        await pipe(['query: test'], { pooling: 'mean', normalize: true })
        device = 'webgpu'
        return (extractor = pipe)
      } catch {
        /* fall through to WASM */
      }
    }
    const pipe = (await pipeline('feature-extraction', EMBED_MODEL, {
      device: 'wasm',
      dtype: 'q8',
      progress_callback,
    })) as FeatureExtractionPipeline
    device = 'wasm'
    return (extractor = pipe)
  })()

  loading.catch(() => {
    loading = null
  })
  return loading
}

async function embed(texts: string[]): Promise<Float32Array> {
  const pipe = await load()
  const out = await exclusive(() => pipe(texts, { pooling: 'mean', normalize: true }))
  return out.data as Float32Array
}

/** Windows are read in time-ordered blocks so progress (and the map) moves through the chat in order. */
const BLOCK = 256

async function runIndex(jobId: number, texts: string[]) {
  const batch = device === 'webgpu' ? 48 : 16
  const vectors = new Float32Array(texts.length * EMBED_DIMS)
  let done = 0
  for (let b = 0; b < texts.length; b += BLOCK) {
    // Inside a block, batch similar lengths together: a batch is padded to its
    // longest text, so mixing "ok" with a paragraph wastes most of the work.
    const order = Array.from({ length: Math.min(BLOCK, texts.length - b) }, (_, k) => b + k).sort(
      (x, y) => texts[x].length - texts[y].length,
    )
    for (let i = 0; i < order.length; i += batch) {
      if (cancelled.has(jobId)) {
        cancelled.delete(jobId)
        return
      }
      const ids = order.slice(i, i + batch)
      // E5 models are trained with these prefixes; leaving them off hurts recall.
      const data = await embed(ids.map((id) => `passage: ${texts[id]}`))
      ids.forEach((id, k) => vectors.set(data.subarray(k * EMBED_DIMS, (k + 1) * EMBED_DIMS), id * EMBED_DIMS))
      done += ids.length
      ctx.postMessage({ type: 'index-progress', jobId, done, total: texts.length })
    }
  }
  ctx.postMessage({ type: 'index-done', jobId, vectors }, [vectors.buffer])
}

ctx.onmessage = (e) => {
  const msg = e.data
  switch (msg.type) {
    case 'load':
      load().then(
        () => ctx.postMessage({ type: 'ready', device }),
        (err: unknown) =>
          ctx.postMessage({ type: 'load-error', message: err instanceof Error ? err.message : String(err) }),
      )
      break
    case 'cancel':
      cancelled.add(msg.jobId)
      break
    case 'index':
      runIndex(msg.jobId, msg.texts).catch((err: unknown) =>
        ctx.postMessage({
          type: 'index-error',
          jobId: msg.jobId,
          message: err instanceof Error ? err.message : String(err),
        }),
      )
      break
    case 'query':
      embed([`query: ${msg.text}`]).then(
        (data) => {
          const vector = data.slice(0, EMBED_DIMS)
          ctx.postMessage({ type: 'query-result', id: msg.id, vector }, [vector.buffer])
        },
        (err: unknown) =>
          ctx.postMessage({
            type: 'query-error',
            id: msg.id,
            message: err instanceof Error ? err.message : String(err),
          }),
      )
      break
  }
}
