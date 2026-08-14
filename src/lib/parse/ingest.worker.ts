import { ingestFiles } from '@/lib/parse/ingest'
import type { IngestProgress } from '@/lib/parse/ingest'
import type { IngestResult } from '@/types'

/** Messages posted from the worker to the page. */
export type WorkerOut =
  | ({ type: 'progress' } & IngestProgress)
  | { type: 'result'; result: IngestResult }
  | { type: 'error'; message: string }

const ctx = self as unknown as {
  onmessage: ((e: MessageEvent<File[]>) => void) | null
  postMessage: (msg: WorkerOut) => void
}

ctx.onmessage = async (e) => {
  try {
    const result = await ingestFiles(e.data, (p) =>
      ctx.postMessage({ type: 'progress', ...p }),
    )
    ctx.postMessage({ type: 'result', result })
  } catch (err) {
    ctx.postMessage({
      type: 'error',
      message: err instanceof Error ? err.message : 'Could not parse those files.',
    })
  }
}
