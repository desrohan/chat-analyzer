import type { ChatContext, Conversation, Platform, UnifiedMessage } from '@/types'
import type { Analysis } from '@/lib/metrics'
import type { RelationshipInsights } from '@/lib/insights'
import type { ChatIndex } from '@/lib/ask/engine'
import type { ChatWindow } from '@/lib/ask/windows'
import { fill, type AskMode, type Probe } from '@/lib/ask/presets'

/**
 * Builds the JSON sent to /api/ask. Like the narrative report, it carries
 * computed facts (the only numbers the model may quote) plus a small set of
 * real messages, here chosen by search for this specific question instead of
 * sampled at fixed moments. Never the whole chat.
 */

const MAX_MSG_CHARS = 240

export interface AskMessage {
  sender: string
  timestamp: number
  text: string
}

export interface AskExcerpt {
  label: string
  messages: AskMessage[]
}

export interface AskTurn {
  question: string
  answer: string
}

export interface AskPayload {
  mode: AskMode
  question: string
  /** the person a gift is for */
  target?: string
  chatContext: ChatContext
  platform: Platform
  conversationTitle: string
  participants: Record<string, string | number | null | { word?: string; emoji?: string; count: number }[]>[]
  facts: Record<string, unknown>
  /** earlier turns of this thread, for follow-up questions */
  history: AskTurn[]
  /** 'hybrid' once the embedding index is ready, 'keyword' while it is still reading */
  retrieval: 'hybrid' | 'keyword'
  excerpts: AskExcerpt[]
}

function toAskMessage(m: UnifiedMessage): AskMessage {
  const t = m.text!.replace(/\s+/g, ' ').trim()
  return {
    sender: m.sender,
    timestamp: m.timestamp,
    text: t.length > MAX_MSG_CHARS ? `${t.slice(0, MAX_MSG_CHARS)}…` : t,
  }
}

const minutes = (ms: number | null) => (ms == null ? null : Math.round(ms / 6_000) / 10)

function compactPeople(a: Analysis) {
  const totalInit = a.people.reduce((s, p) => s + p.initiations, 0)
  return a.people.map((p) => ({
    name: p.name,
    messages: p.messages,
    sharePct: a.totalMessages ? Math.round((p.messages / a.totalMessages) * 100) : 0,
    initiations: p.initiations,
    initiationPct: totalInit ? Math.round((p.initiations / totalInit) * 100) : 0,
    medianReplyMinutes: minutes(p.medianReplyMs),
    doubleTexts: p.doubleTexts,
    questionsAsked: p.questions,
    compliments: p.compliments,
    apologies: p.apologies,
    lateNightPct: p.lateNightPct,
    positivityPct: p.positivityPct,
    avgWordsPerMsg: p.avgWordsPerMsg,
    reactionsGiven: p.reactionsGiven,
    reactionsReceived: p.reactionsReceived,
    topWords: p.topWords.slice(0, 10),
    topEmojis: p.topEmojis.slice(0, 5),
  }))
}

function facts(a: Analysis, insights: RelationshipInsights, conv: Conversation) {
  const msgs = conv.messages
  return {
    totalMessages: a.totalMessages,
    daysOfHistory: a.totalDays,
    messagesPerDay: a.messagesPerDay,
    firstMessageDate: msgs.length ? new Date(msgs[0].timestamp).toISOString().slice(0, 10) : null,
    lastMessageDate: msgs.length ? new Date(msgs[msgs.length - 1].timestamp).toISOString().slice(0, 10) : null,
    busiestDay: a.busiestDay,
    longestStreak: a.streaks.longest,
    currentStreakDays: a.streaks.current,
    longestSilence: a.streaks.longestDry,
    momentum: a.momentum,
    topLinkDomains: a.topLinks.slice(0, 6),
    compatibility:
      insights.score == null
        ? null
        : { score: insights.score, verdict: insights.verdict, notes: insights.narrative.slice(0, 4) },
  }
}

/** Run every probe, then fill the message budget round-robin so each probe gets a fair share. */
export async function retrieve(
  index: ChatIndex,
  probes: Probe[],
  budget: number,
  target?: string,
): Promise<AskExcerpt[]> {
  const { messages } = index.corpus
  const name = target ?? 'them'
  const targetFilter = target
    ? (w: ChatWindow) => {
        for (let i = w.start; i <= w.end; i++) if (messages[i].sender === target) return true
        return false
      }
    : undefined

  const ranked: { label: string; windows: ChatWindow[] }[] = []
  for (const p of probes) {
    const label = fill(p.label, name)
    if (p.kind === 'openers') ranked.push({ label, windows: index.openers(24) })
    else if (p.kind === 'spread') ranked.push({ label, windows: index.spread(40) })
    else {
      const hits = await index.search({
        query: fill(p.query, name),
        keywords: p.keywords,
        patterns: p.patterns,
        patternSender: p.targetOnly ? target : undefined,
        filter: p.targetOnly ? targetFilter : undefined,
        limit: 24,
      })
      ranked.push({ label, windows: hits.map((h) => h.window) })
    }
  }

  const used = new Set<number>()
  const picked = ranked.map(() => [] as ChatWindow[])
  let spent = 0
  let progressed = true
  const cursor = ranked.map(() => 0)
  while (spent < budget && progressed) {
    progressed = false
    for (let p = 0; p < ranked.length && spent < budget; p++) {
      const list = ranked[p].windows
      while (cursor[p] < list.length && used.has(list[cursor[p]].idx)) cursor[p]++
      if (cursor[p] >= list.length) continue
      const w = list[cursor[p]++]
      used.add(w.idx)
      picked[p].push(w)
      spent += w.end - w.start + 1
      progressed = true
    }
  }

  return ranked
    .map((r, p) => ({
      label: r.label,
      messages: picked[p]
        .sort((x, y) => x.start - y.start)
        .flatMap((w) => messages.slice(w.start, w.end + 1).map(toAskMessage)),
    }))
    .filter((e) => e.messages.length > 0)
}

export function buildAskPayload(args: {
  mode: AskMode
  question: string
  target?: string
  conv: Conversation
  analysis: Analysis
  insights: RelationshipInsights
  chatContext: ChatContext
  history: AskTurn[]
  retrieval: 'hybrid' | 'keyword'
  excerpts: AskExcerpt[]
}): AskPayload {
  return {
    mode: args.mode,
    question: args.question,
    ...(args.target ? { target: args.target } : {}),
    chatContext: args.chatContext,
    platform: args.conv.platform,
    conversationTitle: args.conv.title,
    participants: compactPeople(args.analysis),
    facts: facts(args.analysis, args.insights, args.conv),
    history: args.history.slice(-4).map((t) => ({
      question: t.question,
      answer: t.answer.length > 700 ? `${t.answer.slice(0, 700)}…` : t.answer,
    })),
    retrieval: args.retrieval,
    excerpts: args.excerpts,
  }
}
