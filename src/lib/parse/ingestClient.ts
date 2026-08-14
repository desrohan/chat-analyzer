import type { IngestResult } from '@/types'
import type { IngestProgress } from '@/lib/parse/ingest'
import type { WorkerOut } from '@/lib/parse/ingest.worker'

/**
 * Runs `ingestFiles` in a module Web Worker so parsing large exports doesn't
 * freeze the page. File objects structured-clone into the worker; the result
 * clones back.
 */
export function ingestFilesInWorker(
  files: File[],
  onProgress?: (p: IngestProgress) => void,
): Promise<IngestResult> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./ingest.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (e: MessageEvent<WorkerOut>) => {
      const msg = e.data
      if (msg.type === 'progress') {
        onProgress?.(msg)
        return
      }
      worker.terminate()
      if (msg.type === 'result') resolve(msg.result)
      else reject(new Error(msg.message))
    }
    worker.onerror = (e) => {
      worker.terminate()
      reject(new Error(e.message || 'Parsing failed unexpectedly.'))
    }
    worker.postMessage(files)
  })
}
