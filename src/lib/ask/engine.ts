import type { Conversation } from '@/types'
import { buildBm25, type Bm25Index } from '@/lib/ask/bm25'
import { EMBED_DIMS, EMBED_MODEL } from '@/lib/ask/embedConfig'
import type { EmbedIn, EmbedOut } from '@/lib/ask/embed.worker'
import { loadIndex, pruneIndexes, saveIndex } from '@/lib/ask/indexStore'
import { buildCorpus, corpusFingerprint, type ChatWindow, type SearchCorpus } from '@/lib/ask/windows'

/**
 * The Ask engine: one shared embedding worker, one search index per
 * conversation, and hybrid (meaning + keyword) search over it.
 *
 * Lifecycle for a conversation:
 *   grouping  → build windows + BM25 (instant; keyword search works from here)
 *   cached?   → load vectors from IndexedDB → ready
 *   download  → fetch the model once (browser caches it)
 *   reading   → embed every window in the worker, with progress
 *   saving    → persist vectors → ready
 */

export type IndexPhase =
  | 'idle' // corpus built, waiting for the user (or auto-start) to begin reading
  | 'downloading'
  | 'reading'
  | 'saving'
  | 'ready'
  | 'error' // model failed; keyword search still works

export interface IndexStatus {
  phase: IndexPhase
  /** model download, bytes */
  modelLoaded: number
  modelTotal: number
  /** windows embedded so far */
  done: number
  total: number
  messageCount: number
  fromCache: boolean
  device: 'webgpu' | 'wasm' | null
  /** windows per second while reading, for the ETA */
  rate: number | null
  error: string | null
}

export interface ScoredWindow {
  window: ChatWindow
  score: number
}

/* ------------------------------------------------------------------ */
/* worker plumbing                                                     */
/* ------------------------------------------------------------------ */

let worker: Worker | null = null
let modelReady: Promise<'webgpu' | 'wasm'> | null = null
let jobSeq = 0
let querySeq = 0
const queryWaiters = new Map<number, { resolve: (v: Float32Array) => void; reject: (e: Error) => void }>()
const jobListeners = new Map<number, (msg: EmbedOut) => void>()
let loadListeners: ((msg: EmbedOut) => void)[] = []

function getWorker(): Worker {
  if (worker) return worker
  worker = new Worker(new URL('./embed.worker.ts', import.meta.url), { type: 'module' })
  worker.onmessage = (e: MessageEvent<EmbedOut>) => {
    const msg = e.data
    switch (msg.type) {
      case 'load-progress':
      case 'ready':
      case 'load-error':
        for (const l of loadListeners) l(msg)
        break
      case 'index-progress':
      case 'index-done':
      case 'index-error':
        jobListeners.get(msg.jobId)?.(msg)
        break
      case 'query-result':
        queryWaiters.get(msg.id)?.resolve(msg.vector)
        queryWaiters.delete(msg.id)
        break
      case 'query-error':
        queryWaiters.get(msg.id)?.reject(new Error(msg.message))
        queryWaiters.delete(msg.id)
        break
    }
  }
  worker.onerror = (e) => {
    const err = new Error(e.message || 'embedding worker crashed')
    for (const l of loadListeners) l({ type: 'load-error', message: err.message })
    for (const [, w] of queryWaiters) w.reject(err)
    queryWaiters.clear()
  }
  void pruneIndexes()
  return worker
}

function post(msg: EmbedIn) {
  getWorker().postMessage(msg)
}

function loadModel(onProgress: (loaded: number, total: number) => void): Promise<'webgpu' | 'wasm'> {
  const progressListener = (msg: EmbedOut) => {
    if (msg.type === 'load-progress') onProgress(msg.loaded, msg.total)
  }
  loadListeners.push(progressListener)
  const cleanup = () => {
    loadListeners = loadListeners.filter((l) => l !== progressListener)
  }

  if (!modelReady) {
    modelReady = new Promise((resolve, reject) => {
      const l = (msg: EmbedOut) => {
        if (msg.type === 'ready') {
          loadListeners = loadListeners.filter((x) => x !== l)
          resolve(msg.device)
        } else if (msg.type === 'load-error') {
          loadListeners = loadListeners.filter((x) => x !== l)
          modelReady = null
          reject(new Error(msg.message))
        }
      }
      loadListeners.push(l)
      post({ type: 'load' })
    })
  }
  return modelReady.finally(cleanup)
}

function embedQuery(text: string): Promise<Float32Array> {
  const id = ++querySeq
  return new Promise((resolve, reject) => {
    queryWaiters.set(id, { resolve, reject })
    post({ type: 'query', id, text })
  })
}

/* ------------------------------------------------------------------ */
/* per-conversation index                                              */
/* ------------------------------------------------------------------ */

type Listener = (s: IndexStatus) => void

export class ChatIndex {
  readonly corpus: SearchCorpus
  readonly bm25: Bm25Index
  private vectors: Float32Array | null = null
  private fingerprint: Promise<string>
  private listeners = new Set<Listener>()
  private jobId = 0
  /** bumped by build() and pause(); stale async steps compare against it */
  private runToken = 0
  private queryCache = new Map<string, Float32Array>()
  status: IndexStatus

  constructor(conv: Conversation) {
    this.corpus = buildCorpus(conv)
    this.bm25 = buildBm25(this.corpus.windows.map((w) => w.text))
    this.fingerprint = corpusFingerprint(this.corpus)
    this.status = {
      phase: 'idle',
      modelLoaded: 0,
      modelTotal: 0,
      done: 0,
      total: this.corpus.windows.length,
      messageCount: this.corpus.messages.length,
      fromCache: false,
      device: null,
      rate: null,
      error: null,
    }
  }

  get hasVectors(): boolean {
    return this.vectors !== null
  }

  subscribe(l: Listener): () => void {
    this.listeners.add(l)
    l(this.status)
    return () => this.listeners.delete(l)
  }

  private set(patch: Partial<IndexStatus>) {
    this.status = { ...this.status, ...patch }
    for (const l of this.listeners) l(this.status)
  }

  /** Cheap: look for a saved index. Returns true when ready without any download. */
  async tryCache(): Promise<boolean> {
    if (this.vectors) return true
    if (this.corpus.windows.length === 0) {
      this.set({ phase: 'ready' })
      return true
    }
    const key = await this.fingerprint
    const saved = await loadIndex(key, EMBED_MODEL, this.corpus.windows.length)
    if (!saved || saved.length !== this.corpus.windows.length * EMBED_DIMS) return false
    this.vectors = saved
    this.set({ phase: 'ready', fromCache: true, done: this.status.total })
    return true
  }

  /** Download the model if needed, then embed every window. Safe to call twice. */
  async build(): Promise<void> {
    if (this.vectors || this.status.phase === 'downloading' || this.status.phase === 'reading') return
    const token = ++this.runToken
    if (await this.tryCache()) return
    if (token !== this.runToken) return

    this.set({ phase: 'downloading', error: null })
    let device: 'webgpu' | 'wasm'
    try {
      device = await loadModel((loaded, total) => this.set({ modelLoaded: loaded, modelTotal: total }))
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e)
      console.warn('[ask] reading model failed to load:', message)
      if (token === this.runToken) this.set({ phase: 'error', error: message })
      return
    }
    if (token !== this.runToken) return // paused while downloading

    this.set({ phase: 'reading', device, done: 0 })
    const jobId = ++jobSeq
    this.jobId = jobId
    const startedAt = performance.now()

    const vectors = await new Promise<Float32Array | null>((resolve) => {
      jobListeners.set(jobId, (msg) => {
        if (msg.type === 'index-progress') {
          const secs = (performance.now() - startedAt) / 1000
          this.set({ done: msg.done, rate: secs > 0.5 ? msg.done / secs : null })
        } else if (msg.type === 'index-done') {
          jobListeners.delete(jobId)
          resolve(msg.vectors)
        } else if (msg.type === 'index-error') {
          jobListeners.delete(jobId)
          this.set({ phase: 'error', error: msg.message })
          resolve(null)
        }
      })
      post({ type: 'index', jobId, texts: this.corpus.windows.map((w) => w.text) })
    })
    if (!vectors || token !== this.runToken) return

    this.vectors = vectors
    this.set({ phase: 'saving', done: this.status.total })
    await saveIndex({
      key: await this.fingerprint,
      model: EMBED_MODEL,
      dims: EMBED_DIMS,
      count: this.corpus.windows.length,
      vectors: vectors.buffer.slice(0) as ArrayBuffer,
    })
    this.set({ phase: 'ready' })
  }

  /** Stop any in-flight reading (switching conversations). build() resumes from scratch. */
  pause() {
    if (this.vectors) return
    this.runToken++
    if (this.jobId > 0) {
      post({ type: 'cancel', jobId: this.jobId })
      jobListeners.delete(this.jobId)
      this.jobId = 0
    }
    if (this.status.phase === 'downloading' || this.status.phase === 'reading') {
      this.set({ phase: 'idle', done: 0, rate: null })
    }
  }

  /* ---------------- search ---------------- */

  private async vectorFor(text: string): Promise<Float32Array | null> {
    if (!this.vectors) return null
    const hit = this.queryCache.get(text)
    if (hit) return hit
    try {
      const v = await embedQuery(text)
      this.queryCache.set(text, v)
      return v
    } catch {
      return null
    }
  }

  private semantic(q: Float32Array, limit: number, filter?: (w: ChatWindow) => boolean): number[] {
    const vecs = this.vectors!
    const n = this.corpus.windows.length
    const scores: { doc: number; s: number }[] = []
    for (let d = 0; d < n; d++) {
      if (filter && !filter(this.corpus.windows[d])) continue
      let s = 0
      const off = d * EMBED_DIMS
      for (let k = 0; k < EMBED_DIMS; k++) s += q[k] * vecs[off + k]
      scores.push({ doc: d, s })
    }
    scores.sort((x, y) => y.s - x.s)
    return scores.slice(0, limit).map((x) => x.doc)
  }

  /** Windows containing a message (optionally from `sender`) matching any pattern, most matches first. */
  private patterns(res: RegExp[], sender: string | undefined, limit: number, filter?: (w: ChatWindow) => boolean): number[] {
    const { messages, windows } = this.corpus
    const hits: { doc: number; n: number }[] = []
    for (const w of windows) {
      if (filter && !filter(w)) continue
      let n = 0
      for (let i = w.start; i <= w.end; i++) {
        const m = messages[i]
        if (sender && m.sender !== sender) continue
        if (res.some((r) => r.test(m.text!))) n++
      }
      if (n > 0) hits.push({ doc: w.idx, n })
    }
    // prefer more matches, then more recent
    hits.sort((x, y) => y.n - x.n || y.doc - x.doc)
    return hits.slice(0, limit).map((h) => h.doc)
  }

  /**
   * Hybrid search: meaning (embeddings) + exact words (BM25) + optional
   * regex patterns, merged with reciprocal rank fusion. Falls back to
   * keyword-only while the embedding index is still being built.
   */
  async search(opts: {
    query: string
    keywords?: string[]
    patterns?: RegExp[]
    patternSender?: string
    filter?: (w: ChatWindow) => boolean
    limit: number
  }): Promise<ScoredWindow[]> {
    const pool = Math.max(opts.limit * 4, 40)
    const docFilter = opts.filter ? (d: number) => opts.filter!(this.corpus.windows[d]) : undefined
    const lists: { docs: number[]; weight: number }[] = []

    const kwQuery = [opts.query, ...(opts.keywords ?? [])].join(' ')
    lists.push({ docs: this.bm25.search(kwQuery, pool, docFilter).map((h) => h.doc), weight: 1 })

    const q = await this.vectorFor(opts.query)
    if (q) lists.push({ docs: this.semantic(q, pool, opts.filter), weight: 1.2 })

    if (opts.patterns?.length) {
      lists.push({ docs: this.patterns(opts.patterns, opts.patternSender, pool, opts.filter), weight: 1.1 })
    }

    // reciprocal rank fusion (k = 60)
    const fused = new Map<number, number>()
    for (const { docs, weight } of lists) {
      docs.forEach((d, rank) => fused.set(d, (fused.get(d) ?? 0) + weight / (60 + rank)))
    }
    return [...fused.entries()]
      .sort((x, y) => y[1] - x[1])
      .slice(0, opts.limit)
      .map(([d, score]) => ({ window: this.corpus.windows[d], score }))
  }

  /** Windows that open a conversation after a long silence (who reaches out first). */
  openers(limit: number): ChatWindow[] {
    const { messages, windows } = this.corpus
    const GAP = 6 * 3_600_000
    const found = windows.filter(
      (w) => w.start === 0 || messages[w.start].timestamp - messages[w.start - 1].timestamp > GAP,
    )
    return spreadPick(found, limit)
  }

  /** An even sample across the whole history (for "what do we talk about"). */
  spread(limit: number): ChatWindow[] {
    return spreadPick(this.corpus.windows.filter((w) => w.end - w.start >= 2), limit)
  }
}

function spreadPick<T>(items: T[], limit: number): T[] {
  if (items.length <= limit) return items
  const step = items.length / limit
  return Array.from({ length: limit }, (_, i) => items[Math.floor(i * step)])
}

/* one index per conversation id, kept for the session */
const indexes = new Map<string, ChatIndex>()

export function getChatIndex(conv: Conversation): ChatIndex {
  const key = `${conv.id}:${conv.messages.length}`
  let idx = indexes.get(key)
  if (!idx) {
    idx = new ChatIndex(conv)
    indexes.set(key, idx)
  }
  return idx
}

/** True when the browser asked us to save data (metered connection). */
export function prefersSavingData(): boolean {
  const c = (navigator as Navigator & { connection?: { saveData?: boolean; type?: string } }).connection
  return !!c && (c.saveData === true || c.type === 'cellular')
}
