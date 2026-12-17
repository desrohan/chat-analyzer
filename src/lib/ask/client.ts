import { askAnswerSchema, type AskAnswer } from '@/lib/ask/schema'
import type { AskPayload } from '@/lib/ask/payload'

export type AskErrorKind = 'not_configured' | 'rate_limited' | 'offline' | 'failed'

export class AskError extends Error {
  kind: AskErrorKind
  constructor(kind: AskErrorKind, message: string) {
    super(message)
    this.kind = kind
  }
}

/** GET /api/ask answers 200 when the feature is live on this deployment. */
export async function askAvailable(): Promise<boolean> {
  try {
    const res = await fetch('/api/ask', { method: 'GET' })
    return res.ok
  } catch {
    return false
  }
}

export async function askChat(payload: AskPayload): Promise<AskAnswer> {
  let res: Response
  try {
    res = await fetch('/api/ask', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    })
  } catch {
    throw new AskError('offline', 'Could not reach the server.')
  }

  if (!res.ok) {
    let code = ''
    try {
      code = ((await res.json()) as { error?: string }).error ?? ''
    } catch {
      /* non-JSON body */
    }
    if (res.status === 404 || code === 'not_configured' || code === 'disabled' || res.status === 503)
      throw new AskError('not_configured', 'Ask is not available on this deployment.')
    if (code === 'rate_limited' || res.status === 429)
      throw new AskError('rate_limited', 'Too many questions in a row. Wait a minute and try again.')
    throw new AskError('failed', 'The answer could not be written. Try again.')
  }

  const parsed = askAnswerSchema.safeParse(await res.json())
  if (!parsed.success) throw new AskError('failed', 'The answer came back malformed.')
  return parsed.data
}
