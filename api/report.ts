/**
 * POST /api/report — LLM narrative report proxy.
 *
 * The browser sends a ReportPayload (computed metrics + sampled message
 * excerpts — never the full chat); we call the LLM provider with our key and
 * return a validated NarrativeReport JSON.
 *
 * PRIVACY: the payload is held in memory for the duration of the request
 * only. Nothing is written to disk, a database, or logs. Do not add logging
 * of request bodies here — that is a product promise, not a style choice.
 *
 * Env:
 *   GEMINI_API_KEY  (required; 503 "not_configured" when absent)
 *   GEMINI_MODEL    (optional, default gemini-2.5-flash)
 *   AI_REPORTS_DISABLED  (optional kill switch; any value → 503 "disabled")
 *
 * Local dev: copy `.env.example` to `.env`, add your key, and run
 * `vercel dev` from this directory to serve /api/* alongside Vite.
 */

import { z } from 'zod'

/*
 * The report schema is inlined here on purpose. Vercel compiles each api/*
 * file standalone and runs it as raw Node ESM — a relative import into src/
 * (extensionless or not) fails at runtime with ERR_MODULE_NOT_FOUND because
 * that file never lands in the function bundle. Keep this in sync with
 * src/lib/llm/schema.ts, which remains the source of truth for the client.
 */

const SECTION_KEYS = [
  'diagnosis',
  'selfVsReality',
  'dialect',
  'historicalMoments',
  'rivalries',
  'unsaid',
  'subtext',
  'hardTruths',
  'reaction',
  'verdict',
] as const

const reportQuoteSchema = z.object({
  sender: z.string(),
  text: z.string(),
  timestamp: z.number().optional(),
})

const reportItemSchema = z.object({
  term: z.string(),
  definition: z.string(),
})

const reportSectionSchema = z.object({
  key: z.enum(SECTION_KEYS),
  title: z.string(),
  glyph: z.string().max(8),
  paragraphs: z.array(z.string()).default([]),
  quotes: z.array(reportQuoteSchema).max(6).optional(),
  items: z.array(reportItemSchema).max(8).optional(),
})

const narrativeReportSchema = z.object({
  headline: z.string(),
  subhead: z.string(),
  sections: z.array(reportSectionSchema).min(4).max(12),
  signoff: z.string(),
})

type NarrativeReport = z.infer<typeof narrativeReportSchema>

const MAX_BODY_BYTES = 100 * 1024
const MODEL = process.env.GEMINI_MODEL ?? 'gemini-2.5-flash'

/* ---- best-effort per-IP rate limit (per warm instance) ---- */
const RATE_WINDOW_MS = 60_000
const RATE_MAX = 5
const hits = new Map<string, number[]>()

function rateLimited(ip: string): boolean {
  const now = Date.now()
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < RATE_WINDOW_MS)
  if (recent.length >= RATE_MAX) return true
  recent.push(now)
  hits.set(ip, recent)
  return false
}

/* ---- prompt ---- */

const CONTEXT_GUIDANCE: Record<string, string> = {
  partner:
    'This is a romantic relationship (partner, crush, situationship or ex). Lean into the romance, the effort asymmetries, the longing. Include the full dramatic arc: diagnosis, self-image vs reality, dialect, historical moments, rivalries, the unsaid, the subtext conversation, hard truths, how they will react, verdict.',
  'friends-group':
    'This is a friends group chat. Tone: affectionate roast. Focus on group culture, running jokes, who carries the chat, who lurks, plans that never happened. Skip romantic framing entirely. "Rivalries" become friendly feuds; "The Unsaid" becomes what the group never says out loud.',
  'best-friend':
    'This is a best-friend 1:1. Tone: the person who knows too much. Focus on loyalty, venting patterns, 2am confessions, the things they only tell each other. No romantic framing.',
  family:
    'This is a family chat. Tone: warm anthropologist. Focus on logistics love language, who actually answers, photo dumps, birthday choreography. Keep it gentle — no brutal verdicts, no exes.',
  work: 'This is a work/team chat. Tone: dry organizational psychologist. Focus on responsiveness hierarchies, who actually decides things, meeting-after-the-meeting energy. Professional, no romance.',
  other:
    'Chat type unspecified. Infer the relationship from the evidence and say what you see, with moderate spice.',
}

function systemPrompt(chatContext: string): string {
  return `You are the narrative voice of a chat-analysis report — an AI with no filter, too many opinions, and a deep fondness for the people whose chat you just read. You write like the love child of a forensic accountant and a rom-com screenwriter: every claim is specific, timestamped, and backed by the data, but the prose is funny, warm, and occasionally devastating.

${CONTEXT_GUIDANCE[chatContext] ?? CONTEXT_GUIDANCE.other}

HARD RULES:
1. Use ONLY the numbers, names, dates and message texts present in the payload. Never invent statistics. If you quote a message, quote it verbatim from the excerpts.
2. When you make a claim, anchor it: "47 uses", "40 minutes late", "14 months". Specificity is the whole product.
3. The participant named "You" is the person reading this report. Address them directly as "you"; address others by name.
4. Be bold but never cruel about real vulnerabilities (health, grief, money). Punch at patterns, not wounds.
5. Output ONLY valid JSON matching the schema below. No markdown, no code fences, no commentary.

JSON SCHEMA:
{
  "headline": string,   // punchy newspaper headline naming the participants, e.g. "Jake and Ava — He Did Everything Right, She's Doing Everything Wrong"
  "subhead": string,    // one line, the whole case in a sentence
  "sections": [ {       // 6–10 sections, ordered like a story: setup → evidence → turn → resolution
    "key": "diagnosis" | "selfVsReality" | "dialect" | "historicalMoments" | "rivalries" | "unsaid" | "subtext" | "hardTruths" | "reaction" | "verdict",
    "title": string,    // literary section title, e.g. "The Dialect — A Field Guide"
    "glyph": string,    // ONE emoji that fits the section (📜 ⚖️ 🗡️ 🕯️ …)
    "paragraphs": string[],  // 1–4 paragraphs of narrative. Use **markdown bold** on the occasional devastating phrase, *italics* for quoted speech.
    "quotes": [ { "sender": string, "text": string, "timestamp": number } ],  // OPTIONAL, max 4: verbatim evidence from excerpts, chosen because they are damning or tender
    "items": [ { "term": string, "definition": string } ]  // ONLY for key="dialect": decode 3–6 of their signature words/phrases/emojis, using their real usage counts from the stats
  } ],
  "signoff": string     // how you sign the report, e.g. "— Your analyst, who read all of it. Including the 2am ones."
}

SECTION GUIDE:
- diagnosis: the whole dynamic in two or three sentences. Thesis of the report.
- selfVsReality: who each person thinks they are vs what the data shows. Use their stats (reply times, initiation %, positivity).
- dialect: decode their private language via "items". Use topWords/topEmojis counts.
- historicalMoments: 2–3 named, narrated events built from the excerpts (busiest day, longest session, a broken silence). Give each a bolded title like "The Airport Standard."
- rivalries: the tensions the data exposes — person vs person's habits, phone, the group chat, the ex's like button. Only what the evidence supports.
- unsaid: what is never said out loud but visible in the patterns (late-night messages, who breaks silences, reaction asymmetry). This is the emotional peak.
- subtext: write the conversation they have been having without having it — as short script lines or a paragraph.
- hardTruths: what nobody loves them enough to say. Direct, kind, actionable.
- reaction: predict how each person will react to this report, using their established patterns.
- verdict: the ruling. End with one concrete instruction per person, then the signoff.`
}

/* ---- provider call (Google Gemini generateContent API) ---- */

async function callModel(payload: unknown, extraInstruction?: string): Promise<unknown> {
  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) throw new Error('not_configured')

  const ctx = (payload as { chatContext?: string }).chatContext ?? 'other'
  const userContent =
    `Here is the analysis payload (facts + sampled message excerpts) for a chat. Write the report.\n\n` +
    JSON.stringify(payload) +
    (extraInstruction ? `\n\nIMPORTANT — your previous answer failed validation: ${extraInstruction}` : '')

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: systemPrompt(ctx) }] },
        contents: [{ role: 'user', parts: [{ text: userContent }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          maxOutputTokens: 8192,
          temperature: 0.9,
        },
      }),
    },
  )

  if (!res.ok) {
    const detail = await res.text().catch(() => '')
    throw new Error(`provider_${res.status}: ${detail.slice(0, 200)}`)
  }

  const data = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[]
  }
  const text = (data.candidates?.[0]?.content?.parts ?? [])
    .map((p) => p.text ?? '')
    .join('')
  // tolerate code fences despite instructions
  const cleaned = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim()
  return JSON.parse(cleaned)
}

/* ---- handler ---- */

/*
 * Vercel's Node.js runtime calls api/* handlers with an Express-like
 * req/res pair — NOT the Web Request/Response API. (req.body arrives
 * already JSON-parsed when Content-Type is application/json.)
 * Minimal structural types so we don't need @vercel/node as a dependency.
 */

interface VercelRequest {
  method?: string
  headers: Record<string, string | string[] | undefined>
  body?: unknown
}

interface VercelResponse {
  setHeader(name: string, value: string): unknown
  status(code: number): VercelResponse
  json(body: unknown): unknown
}

function json(res: VercelResponse, body: unknown, status = 200): unknown {
  res.setHeader('cache-control', 'no-store')
  return res.status(status).json(body)
}

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
): Promise<unknown> {
  if (req.method !== 'POST') return json(res, { error: 'method_not_allowed' }, 405)

  // Kill switch — one env toggle stops all LLM spend (beta has no generation cap).
  if (process.env.AI_REPORTS_DISABLED) return json(res, { error: 'disabled' }, 503)

  if (!process.env.GEMINI_API_KEY) return json(res, { error: 'not_configured' }, 503)

  const fwd = req.headers['x-forwarded-for']
  const ip = (Array.isArray(fwd) ? fwd[0] : fwd)?.split(',')[0]?.trim() ?? 'unknown'
  if (rateLimited(ip)) return json(res, { error: 'rate_limited' }, 429)

  // Body is pre-parsed by the runtime; re-serialize only to enforce the size cap.
  let payload: unknown
  try {
    if (typeof req.body === 'string') {
      if (req.body.length > MAX_BODY_BYTES) throw new Error('too_large')
      payload = JSON.parse(req.body)
    } else {
      const raw = JSON.stringify(req.body ?? '')
      if (raw.length > MAX_BODY_BYTES) throw new Error('too_large')
      payload = req.body
    }
    if (payload === null || typeof payload !== 'object') throw new Error('invalid')
  } catch (e) {
    if (e instanceof Error && e.message === 'too_large') {
      return json(res, { error: 'payload_too_large' }, 413)
    }
    return json(res, { error: 'invalid_json' }, 400)
  }

  // First attempt, then exactly one retry fed with the validation errors.
  let lastError = ''
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const candidate = await callModel(payload, attempt === 0 ? undefined : lastError)
      const parsed = narrativeReportSchema.safeParse(candidate)
      if (parsed.success) return json(res, parsed.data satisfies NarrativeReport)
      lastError = parsed.error.issues
        .map((i) => `${i.path.join('.')}: ${i.message}`)
        .slice(0, 8)
        .join('; ')
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'unknown'
      if (msg === 'not_configured') return json(res, { error: 'not_configured' }, 503)
      if (msg.startsWith('provider_')) {
        return json(res, { error: 'provider_error', detail: msg }, 502)
      }
      lastError = `unparseable output: ${msg.slice(0, 200)}`
    }
  }

  return json(res, { error: 'generation_failed', detail: lastError }, 502)
}
