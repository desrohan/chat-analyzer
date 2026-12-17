/**
 * /api/ask — "Ask your chat" LLM proxy.
 *
 *   GET  → 200 { ok: true } when the feature is live, 503 otherwise
 *          (the client uses this to decide whether to show Ask at all,
 *          before downloading anything).
 *   POST → body is an AskPayload: computed facts + the messages the
 *          browser's own search picked for this question (never the whole
 *          chat). Returns a validated AskAnswer.
 *
 * PRIVACY: the payload is held in memory for the duration of the request
 * only. Nothing is written to disk, a database, or logs. Do not add logging
 * of request bodies here.
 *
 * Env:
 *   GEMINI_API_KEY        required; 503 "not_configured" when absent
 *   GEMINI_MODEL          optional, default gemini-2.5-flash
 *   AI_REPORTS_DISABLED   kill switch for every AI feature
 *   AI_ASK_DISABLED       kill switch for Ask only
 */

import { z } from 'zod'

/* Inlined from src/lib/ask/schema.ts (Vercel functions cannot import src/). Keep in sync. */
const askQuoteSchema = z.object({
  sender: z.string(),
  text: z.string(),
  timestamp: z.number().optional(),
})

const askIdeaSchema = z.object({
  title: z.string(),
  kind: z.enum(['mentioned', 'inferred']),
  why: z.string(),
  evidence: z.array(askQuoteSchema).max(3).default([]),
})

const askAnswerSchema = z.object({
  answer: z.string(),
  confidence: z.enum(['high', 'medium', 'low']),
  ideas: z.array(askIdeaSchema).max(8).default([]),
  evidence: z.array(askQuoteSchema).max(6).default([]),
  caveat: z.string().optional(),
  followUps: z.array(z.string()).max(3).default([]),
})

type AskAnswer = z.infer<typeof askAnswerSchema>
type AskQuote = z.infer<typeof askQuoteSchema>

const MAX_BODY_BYTES = 120 * 1024
const MODEL = process.env.GEMINI_MODEL ?? 'gemini-2.5-flash'

/* ---- best-effort per-IP rate limit (per warm instance) ---- */
const RATE_WINDOW_MS = 60_000
const RATE_MAX = 10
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

const MODE_GUIDANCE: Record<string, string> = {
  gift: `MODE: GIFT FINDER. The user wants a gift for the person named in "target".
- Fill "ideas" with 4 to 8 concrete gift ideas, best first.
- kind "mentioned": the target asked for it, wished for it, or complained about lacking it. Quote the message in "evidence".
- kind "inferred": nothing was asked for directly, so you reasoned from what they love (hobbies, food, music, places, things they shared). Say what you inferred from in "why", and quote 1 or 2 supporting messages.
- Put "mentioned" ideas first. If nothing was mentioned outright, say so plainly in "answer" and give inferred ideas.
- Be specific ("a refill pack for the Kindle they keep saying is dying", not "electronics"). Experiences count as gifts.
- "answer" is a 2 to 3 sentence summary of what this person is into.`,
  trip: `MODE: TRIP PLANNER. The user wants to plan a trip with the people in this chat.
- Fill "ideas" with 3 to 5 destinations or trip types, best first. Use kind "mentioned" when someone in the chat named the place, "inferred" when it fits their stated tastes.
- In each "why", connect it to what the chat shows: places they named, beach vs mountains, budget and time limits, food and activities, past trips they loved or hated.
- If the chat shows limits (money, exams, leave), respect them, e.g. a nearby weekend trip.
- You may suggest well-known real places, but every reason must come from the chat.
- "answer" summarises their travel personality in 2 to 3 sentences.`,
  freeform: `MODE: OPEN QUESTION. Answer the user's question about this chat.
- "ideas" stays empty unless the question asks for suggestions (gifts, plans, date ideas, things to talk about).
- Behaviour questions (who texts first, who replies faster, who puts in more effort) must be answered from the numbers in "participants" and "facts" first, then illustrated with quotes.`,
}

function systemPrompt(mode: string): string {
  return `You answer questions about a real chat between real people, for one of the participants. You are warm, direct and honest, like a perceptive friend who has read the chat closely. You never pretend to know more than the chat shows.

${MODE_GUIDANCE[mode] ?? MODE_GUIDANCE.freeform}

HOW TO READ THE PAYLOAD:
- "participants" and "facts" are computed over the WHOLE chat. They are the only numbers you may quote.
- "excerpts" are messages the user's browser found by searching the chat for this question, grouped under labels that say what each search was looking for. They are a small part of the chat, not all of it.
- "retrieval": "keyword" means only an exact-word search ran (the meaning search was still loading), so evidence may be thinner. Mention this in "caveat" if it limits the answer.
- "history" holds earlier questions and answers in this conversation. Use it for follow-ups.
- The participant named "You" is the person asking. Address them as "you" and others by name.

HARD RULES:
1. Never invent messages, numbers, dates or events. Quotes in "evidence" must be copied verbatim from "excerpts", with the same sender and timestamp.
2. Questions about someone's feelings ("do they like me", "are they mad at me", "do they care"): describe observable patterns (who starts conversations, reply times, warmth, effort, plans made) and what they suggest. Never state another person's feelings as fact, never give a yes/no verdict on them, and say what a chat cannot show (tone, life outside the chat, in-person time). Be kind; the asker may be anxious.
3. Do not diagnose mental health, attachment styles or personality disorders. Do not encourage monitoring, manipulating, guilt-tripping or pressuring anyone. If asked how to manipulate someone, say you will not help with that and offer an honest alternative.
4. If the excerpts do not contain enough to answer, say so in "answer", set confidence "low", and suggest a better question in "followUps". A short honest answer beats a long guess.
5. Plain language. No em dashes, no exclamation marks. "answer" is 1 to 4 short paragraphs separated by blank lines; you may use **bold** for the key phrase.
6. Output ONLY valid JSON matching the schema below. No markdown fences, no commentary.

JSON SCHEMA:
{
  "answer": string,
  "confidence": "high" | "medium" | "low",   // how well the chat supports the answer
  "ideas": [ { "title": string, "kind": "mentioned" | "inferred", "why": string, "evidence": [ { "sender": string, "text": string, "timestamp": number } ] } ],  // max 8, evidence max 3 each
  "evidence": [ { "sender": string, "text": string, "timestamp": number } ],  // max 6, the messages that best support "answer"
  "caveat": string,          // OPTIONAL, one sentence on what this answer cannot know
  "followUps": [ string ]    // 0 to 3 short questions the user might ask next, in their voice
}`
}

/* ---- provider call (Google Gemini generateContent API) ---- */

async function callModel(payload: { mode?: string }, extraInstruction?: string): Promise<unknown> {
  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) throw new Error('not_configured')

  const userContent =
    `Here is the question and the chat material. Answer it.\n\n` +
    JSON.stringify(payload) +
    (extraInstruction ? `\n\nIMPORTANT: your previous answer failed validation: ${extraInstruction}` : '')

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: systemPrompt(payload.mode ?? 'freeform') }] },
        contents: [{ role: 'user', parts: [{ text: userContent }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          maxOutputTokens: 4096,
          temperature: 0.6,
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
  const text = (data.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? '').join('')
  const cleaned = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim()
  return JSON.parse(cleaned)
}

/* ---- evidence check: keep only quotes that really appear in the excerpts ---- */

interface ExcerptMessage {
  sender: string
  timestamp: number
  text: string
}

const norm = (s: string) => s.toLowerCase().replace(/[…\s]+/g, ' ').replace(/["“”'‘’]/g, '').trim()

function verifyQuotes(answer: AskAnswer, payload: { excerpts?: { messages?: ExcerptMessage[] }[] }): AskAnswer {
  const pool: ExcerptMessage[] = (payload.excerpts ?? []).flatMap((e) => e.messages ?? [])
  const fix = (q: AskQuote): AskQuote | null => {
    const nq = norm(q.text)
    if (nq.length < 2) return null
    const match =
      pool.find((m) => m.sender === q.sender && norm(m.text).includes(nq)) ??
      pool.find((m) => norm(m.text).includes(nq))
    // trust our copy of the message, not the model's
    return match ? { sender: match.sender, text: q.text, timestamp: match.timestamp } : null
  }
  const clean = (qs: AskQuote[]) => qs.map(fix).filter((q): q is AskQuote => q !== null)
  return {
    ...answer,
    evidence: clean(answer.evidence),
    ideas: answer.ideas.map((i) => ({ ...i, evidence: clean(i.evidence) })),
  }
}

/* ---- handler (Vercel Node runtime: Express-like req/res) ---- */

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

function disabledReason(): string | null {
  if (process.env.AI_REPORTS_DISABLED || process.env.AI_ASK_DISABLED) return 'disabled'
  if (!process.env.GEMINI_API_KEY) return 'not_configured'
  return null
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<unknown> {
  const off = disabledReason()
  if (req.method === 'GET') return off ? json(res, { error: off }, 503) : json(res, { ok: true })
  if (req.method !== 'POST') return json(res, { error: 'method_not_allowed' }, 405)
  if (off) return json(res, { error: off }, 503)

  const fwd = req.headers['x-forwarded-for']
  const ip = (Array.isArray(fwd) ? fwd[0] : fwd)?.split(',')[0]?.trim() ?? 'unknown'
  if (rateLimited(ip)) return json(res, { error: 'rate_limited' }, 429)

  let payload: { mode?: string; question?: unknown; excerpts?: { messages?: ExcerptMessage[] }[] }
  try {
    const raw = typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? '')
    if (raw.length > MAX_BODY_BYTES) throw new Error('too_large')
    payload = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body as typeof payload)
    if (payload === null || typeof payload !== 'object') throw new Error('invalid')
    if (typeof payload.question !== 'string' || payload.question.length > 600) throw new Error('invalid')
  } catch (e) {
    if (e instanceof Error && e.message === 'too_large') return json(res, { error: 'payload_too_large' }, 413)
    return json(res, { error: 'invalid_json' }, 400)
  }

  let lastError = ''
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const candidate = await callModel(payload, attempt === 0 ? undefined : lastError)
      const parsed = askAnswerSchema.safeParse(candidate)
      if (parsed.success) return json(res, verifyQuotes(parsed.data, payload))
      lastError = parsed.error.issues
        .map((i) => `${i.path.join('.')}: ${i.message}`)
        .slice(0, 8)
        .join('; ')
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'unknown'
      if (msg === 'not_configured') return json(res, { error: 'not_configured' }, 503)
      if (msg.startsWith('provider_')) return json(res, { error: 'provider_error', detail: msg }, 502)
      lastError = `unparseable output: ${msg.slice(0, 200)}`
    }
  }

  return json(res, { error: 'generation_failed', detail: lastError }, 502)
}
