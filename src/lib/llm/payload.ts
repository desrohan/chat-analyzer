import type { ChatContext, Conversation, Platform, UnifiedMessage } from '@/types'
import type { Analysis, PersonStats } from '@/lib/metrics'
import type { RelationshipInsights } from '@/lib/insights'

/**
 * Builds the exact JSON sent to the LLM proxy. Two parts:
 *  1. Facts — every computed metric + the rule-based insights (the LLM may
 *     quote numbers ONLY from here; this keeps the narrative honest).
 *  2. Excerpts — small, labeled windows of real messages sampled around the
 *     moments the metrics flag as interesting (busiest day, dry spells,
 *     late-night runs, signature phrases…). This is what lets the report
 *     quote real evidence without uploading the whole chat.
 */

const MAX_MSG_CHARS = 200
const MAX_EXCERPT_MESSAGES = 40

export interface PayloadMessage {
  sender: string
  timestamp: number
  type: UnifiedMessage['type']
  text?: string
  reactions?: { actor: string; emoji: string }[]
}

export interface SampledExcerpt {
  label: string
  messages: PayloadMessage[]
}

export interface ReportPayload {
  chatContext: ChatContext
  platform: Platform
  /** the platforms mixed into a merged conversation (platform === 'merged') */
  combinedPlatforms?: Platform[]
  conversationTitle: string
  participants: { name: string; stats: PersonStats }[]
  totals: {
    messages: number
    days: number
    messagesPerDay: number
    firstMessageAt: number | null
    busiestDay: Analysis['busiestDay']
    longestSession: Analysis['longestSession']
    momentum: Analysis['momentum']
    streaks: Analysis['streaks']
    matchScore: number | null
    topLinks: Analysis['topLinks']
    sentimentWords: Analysis['sentimentWords']
  }
  insights: RelationshipInsights
  timelines: {
    replyTrend: Analysis['replyTrend']
    sentimentTrend: Analysis['sentimentTrend']
    doubleTextTimeline: Analysis['doubleTextTimeline']
  }
  excerpts: SampledExcerpt[]
}

function toPayloadMessage(m: UnifiedMessage): PayloadMessage {
  const out: PayloadMessage = { sender: m.sender, timestamp: m.timestamp, type: m.type }
  if (m.text) out.text = m.text.length > MAX_MSG_CHARS ? `${m.text.slice(0, MAX_MSG_CHARS)}…` : m.text
  if (m.reactions?.length) out.reactions = m.reactions
  return out
}

function clip(messages: UnifiedMessage[]): PayloadMessage[] {
  return messages.slice(0, MAX_EXCERPT_MESSAGES).map(toPayloadMessage)
}

const DAY = 86_400_000

function dayKey(ts: number): string {
  const d = new Date(ts)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Real messages (not system, has text) — the raw material for sampling. */
function usable(conv: Conversation): UnifiedMessage[] {
  return conv.messages.filter((m) => m.type !== 'system')
}

function sampleOpening(msgs: UnifiedMessage[]): SampledExcerpt | null {
  if (msgs.length === 0) return null
  return { label: 'The very first messages of the chat', messages: clip(msgs.slice(0, 15)) }
}

function sampleBusiestDay(msgs: UnifiedMessage[], a: Analysis): SampledExcerpt | null {
  if (!a.busiestDay) return null
  const dayMsgs = msgs.filter((m) => dayKey(m.timestamp) === a.busiestDay!.day)
  if (dayMsgs.length === 0) return null
  return {
    label: `Busiest day ever (${a.busiestDay.day}, ${a.busiestDay.count} messages) — middle of the action`,
    messages: clip(dayMsgs.slice(Math.max(0, Math.floor(dayMsgs.length / 2) - 20))),
  }
}

function sampleLongestSession(msgs: UnifiedMessage[], a: Analysis): SampledExcerpt | null {
  if (!a.longestSession) return null
  const start = new Date(a.longestSession.start).getTime()
  if (Number.isNaN(start)) return null
  const windowMsgs = msgs.filter(
    (m) => m.timestamp >= start && m.timestamp <= start + a.longestSession!.hours * 3_600_000 + 3_600_000,
  )
  if (windowMsgs.length === 0) return null
  const head = windowMsgs.slice(0, 12)
  const tail = windowMsgs.slice(-12)
  return {
    label: `Longest marathon session (${a.longestSession.messages} messages over ${a.longestSession.hours}h) — how it started and how it ended`,
    messages: [...head, ...tail].map(toPayloadMessage),
  }
}

function sampleDrySpells(msgs: UnifiedMessage[], a: Analysis): SampledExcerpt[] {
  const out: SampledExcerpt[] = []
  for (const spell of a.streaks.drySpells.slice(0, 3)) {
    const startTs = new Date(spell.start).getTime()
    const endTs = new Date(spell.end).getTime()
    if (Number.isNaN(startTs) || Number.isNaN(endTs)) continue
    const before = msgs.filter((m) => m.timestamp <= startTs + DAY).slice(-4)
    const after = msgs.filter((m) => m.timestamp >= endTs - DAY && m.timestamp <= endTs + DAY).slice(0, 6)
    if (before.length === 0 && after.length === 0) continue
    out.push({
      label: `A ${spell.days}-day silence (${spell.start} → ${spell.end}), broken by ${spell.brokenBy ?? 'unknown'} — last messages before, first after`,
      messages: [...before, ...after].map(toPayloadMessage),
    })
  }
  return out
}

function sampleLateNight(msgs: UnifiedMessage[]): SampledExcerpt | null {
  const late = msgs.filter((m) => {
    const h = new Date(m.timestamp).getHours()
    return h < 5 && m.text
  })
  if (late.length < 5) return null
  // spread the sample across the whole history instead of one night
  const step = Math.max(1, Math.floor(late.length / 25))
  const picked = late.filter((_, i) => i % step === 0).slice(0, 25)
  return {
    label: 'Messages sent between midnight and 5am, sampled across the whole history',
    messages: picked.map(toPayloadMessage),
  }
}

/** Days with the strongest positive/negative sentiment swing. */
function sampleSentimentExtremes(msgs: UnifiedMessage[], a: Analysis): SampledExcerpt[] {
  if (a.sentimentTrend.length < 2) return []
  const people = a.people.map((p) => p.name)
  const monthScore = a.sentimentTrend.map((row) => ({
    month: row.month,
    avg: people.reduce((acc, n) => acc + (Number(row[n]) || 0), 0) / Math.max(1, people.length),
  }))
  const sorted = [...monthScore].sort((x, y) => y.avg - x.avg)
  const extremes: { month: string; kind: 'Warmest' | 'Coldest' }[] = [
    { month: sorted[0].month, kind: 'Warmest' },
    { month: sorted[sorted.length - 1].month, kind: 'Coldest' },
  ]
  const out: SampledExcerpt[] = []
  for (const { month, kind } of extremes) {
    const monthMsgs = msgs.filter((m) => {
      const d = new Date(m.timestamp)
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` === month && m.text
    })
    if (monthMsgs.length === 0) continue
    const step = Math.max(1, Math.floor(monthMsgs.length / 20))
    out.push({
      label: `${kind} month (${month}) — sampled messages`,
      messages: monthMsgs.filter((_, i) => i % step === 0).slice(0, 20).map(toPayloadMessage),
    })
  }
  return out
}

/** One real example message per signature word/phrase per person (feeds The Dialect). */
function sampleSignaturePhrases(msgs: UnifiedMessage[], a: Analysis): SampledExcerpt | null {
  const picked: PayloadMessage[] = []
  for (const p of a.people) {
    for (const { word } of p.topWords.slice(0, 6)) {
      const example = msgs.find(
        (m) => m.sender === p.name && m.text && m.text.toLowerCase().includes(word.toLowerCase()),
      )
      if (example) picked.push(toPayloadMessage(example))
    }
    for (const { emoji } of p.topEmojis.slice(0, 3)) {
      const example = msgs.find((m) => m.sender === p.name && m.text?.includes(emoji))
      if (example) picked.push(toPayloadMessage(example))
    }
  }
  if (picked.length === 0) return null
  return {
    label: "One real example of each person's signature words and emojis in use",
    messages: picked.slice(0, MAX_EXCERPT_MESSAGES),
  }
}

function sampleMostReacted(msgs: UnifiedMessage[]): SampledExcerpt | null {
  const reacted = msgs
    .filter((m) => m.reactions && m.reactions.length > 0 && m.text)
    .sort((x, y) => (y.reactions?.length ?? 0) - (x.reactions?.length ?? 0))
    .slice(0, 12)
  if (reacted.length < 3) return null
  return { label: 'The most reacted-to messages in the chat', messages: reacted.map(toPayloadMessage) }
}

export function buildReportPayload(
  conv: Conversation,
  a: Analysis,
  insights: RelationshipInsights,
  chatContext: ChatContext,
): ReportPayload {
  const msgs = usable(conv)
  const excerpts = [
    sampleOpening(msgs),
    sampleBusiestDay(msgs, a),
    sampleLongestSession(msgs, a),
    ...sampleDrySpells(msgs, a),
    sampleLateNight(msgs),
    ...sampleSentimentExtremes(msgs, a),
    sampleSignaturePhrases(msgs, a),
    sampleMostReacted(msgs),
  ].filter((e): e is SampledExcerpt => e !== null && e.messages.length > 0)

  return {
    chatContext,
    platform: conv.platform,
    ...(conv.platform === 'merged'
      ? {
          combinedPlatforms: [
            ...new Set(msgs.map((m) => m.source).filter((s): s is Platform => !!s)),
          ],
        }
      : {}),
    conversationTitle: conv.title,
    participants: a.people.map((p) => ({ name: p.name, stats: p })),
    totals: {
      messages: a.totalMessages,
      days: a.totalDays,
      messagesPerDay: a.messagesPerDay,
      firstMessageAt: a.firstMessage?.timestamp ?? null,
      busiestDay: a.busiestDay,
      longestSession: a.longestSession,
      momentum: a.momentum,
      streaks: a.streaks,
      matchScore: a.matchScore,
      topLinks: a.topLinks,
      sentimentWords: a.sentimentWords,
    },
    insights,
    timelines: {
      replyTrend: a.replyTrend,
      sentimentTrend: a.sentimentTrend,
      doubleTextTimeline: a.doubleTextTimeline,
    },
    excerpts,
  }
}
