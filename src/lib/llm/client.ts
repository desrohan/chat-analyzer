import { narrativeReportSchema, type NarrativeReport } from '@/lib/llm/schema'
import type { ReportPayload } from '@/lib/llm/payload'

export type ReportError =
  | 'not_configured' // endpoint exists but has no API key — hide the feature
  | 'rate_limited'
  | 'offline'
  | 'failed'

export class NarrativeReportError extends Error {
  kind: ReportError
  constructor(kind: ReportError, message: string) {
    super(message)
    this.kind = kind
  }
}

export async function generateNarrativeReport(payload: ReportPayload): Promise<NarrativeReport> {
  let res: Response
  try {
    res = await fetch('/api/report', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    })
  } catch {
    throw new NarrativeReportError('offline', 'Could not reach the report server.')
  }

  if (!res.ok) {
    let code = ''
    try {
      code = ((await res.json()) as { error?: string }).error ?? ''
    } catch {
      /* non-JSON error body */
    }
    if (res.status === 404) throw new NarrativeReportError('not_configured', 'Report endpoint not deployed.')
    if (code === 'not_configured' || res.status === 503)
      throw new NarrativeReportError('not_configured', 'The AI report is not configured on this deployment.')
    if (code === 'rate_limited' || res.status === 429)
      throw new NarrativeReportError('rate_limited', 'Too many reports in a row — wait a minute and try again.')
    throw new NarrativeReportError('failed', 'The report could not be generated. Try again.')
  }

  const parsed = narrativeReportSchema.safeParse(await res.json())
  if (!parsed.success) throw new NarrativeReportError('failed', 'The report came back malformed.')
  return parsed.data
}
