import type { UnifiedMessage } from '@/types'
import {
  APOLOGY_PATTERNS,
  COMPLIMENT_PATTERNS,
  scoreText,
} from '@/lib/sentiment'

const DAY = 86_400_000
const HOUR = 3_600_000
const SESSION_GAP = 8 * HOUR // messages within 8h = same conversation session
/** Turn gaps under this mean both people are present — not a "reply" in the away sense. */
const LIVE_TURN_MAX = 5 * 60_000
/** Gaps beyond this are a new conversation, not a reply to the last message. */
const REPLY_WINDOW_MAX = 24 * HOUR

const STOPWORDS = new Set(
  'the a an and or but if then else for to of in on at is are was were be been being i you he she it we they me him her us them my your his its our their this that these those with as by from up about into over after not no yes so do does did done have has had having will would can could should may might must shall am im ive id youre youve youll hes shes dont doesnt didnt wont wouldnt cant couldnt shouldnt isnt arent wasnt werent havent hasnt hadnt oh ok okay yeah yep nah hmm uh um like just really very too also still even now here there when what which who whom whose why how all any both each few more most other some such only own same than too very out off again once because until while during before between through above below under its it\'s don don\'t didn\'t can\'t won\'t isn\'t u ur ya coz cuz lol lmao haha hahaha hehe got get go going went come came know think see look want say said tell told let lets make made take took one two much many well good gonna wanna gotta thing things way tbh ngl fr rn bc bcs fr fr'.split(
    /\s+/,
  ),
)

const EMOJI_RE =
  /(\u00a9|\u00ae|[\u2000-\u3300]|\uD83C[\uDF00-\uDFFF]|\uD83D[\uDC00-\uDE4F\uDE80-\uDEFF]|\uD83E[\uDD00-\uDDFF])/g

export interface PersonStats {
  name: string
  messages: number
  words: number
  chars: number
  media: number
  voice: number
  links: number
  questions: number
  avgWordsPerMsg: number
  avgCharsPerMsg: number
  doubleTexts: number
  initiations: number
  lateNightMsgs: number
  lateNightPct: number
  /** median time to reply when the other person was away (gap 5min–24h) */
  medianReplyMs: number | null
  meanReplyMs: number | null
  /** median turn gap when both are clearly online (gap < 5min) — "live pace" */
  medianLiveMs: number | null
  apologies: number
  compliments: number
  reactionsGiven: number
  reactionsReceived: number
  positivityPct: number | null
  topEmojis: { emoji: string; count: number }[]
  topWords: { word: string; count: number }[]
}

export interface DayCount {
  day: string // YYYY-MM-DD
  [person: string]: number | string
}

export interface Analysis {
  people: PersonStats[]
  totalMessages: number
  totalDays: number
  firstMessage: UnifiedMessage | null
  busiestDay: { day: string; count: number } | null
  /** daily volume keyed per person */
  daily: DayCount[]
  /** 7 (rows, Mon-first) x 24 grid */
  heatmap: number[][]
  heatmapMax: number
  streaks: {
    longest: { days: number; start: string; end: string } | null
    current: number
    longestDry: { days: number; start: string; end: string; brokenBy: string | null } | null
    drySpells: { days: number; start: string; end: string; brokenBy: string | null }[]
  }
  doubleTextTimeline: { month: string; [person: string]: number | string }[]
  replyTrend: { month: string; [person: string]: number | string }[]
  /** monthly message volume per person */
  volumeTrend: { month: string; [person: string]: number | string }[]
  sentimentTrend: { month: string; [person: string]: number | string }[]
  sentimentWords: {
    person: string
    word: string
    count: number
    intensity: number
    polarity: 'positive' | 'negative'
  }[]
  topLinks: { domain: string; count: number }[]
  matchScore: number | null
  momentum: {
    label: 'Growing' | 'Stable' | 'Fading'
    pctChange: number
    last30: number
    prev30: number
  } | null
  longestSession: { messages: number; start: string; hours: number } | null
  messagesPerDay: number
}

function fmtDay(ts: number): string {
  const d = new Date(ts)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`
}

function fmtMonth(ts: number): string {
  const d = new Date(ts)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

function median(values: number[]): number | null {
  if (values.length === 0) return null
  const s = [...values].sort((a, b) => a - b)
  const mid = Math.floor(s.length / 2)
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[^\p{L}\p{N}'\s]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOPWORDS.has(w) && !/^\d+$/.test(w))
}

/** Bot/system actors that appear in exports but are not real participants. */
export const SYSTEM_ACTORS = new Set(['Meta AI', 'Instagram', 'WhatsApp'])

export function computeAnalysis(allMessages: UnifiedMessage[]): Analysis {
  const messages = allMessages.filter(
    (m) => m.type !== 'system' && !SYSTEM_ACTORS.has(m.sender),
  )
  const people = new Map<string, PersonStats>()
  const get = (name: string): PersonStats => {
    let p = people.get(name)
    if (!p) {
      p = {
        name, messages: 0, words: 0, chars: 0, media: 0, voice: 0, links: 0,
        questions: 0, avgWordsPerMsg: 0, avgCharsPerMsg: 0, doubleTexts: 0,
        initiations: 0, lateNightMsgs: 0, lateNightPct: 0, medianReplyMs: null,
        meanReplyMs: null, medianLiveMs: null, apologies: 0, compliments: 0, reactionsGiven: 0,
        reactionsReceived: 0, positivityPct: null, topEmojis: [], topWords: [],
      }
      people.set(name, p)
    }
    return p
  }

  const dailyMap = new Map<string, Map<string, number>>()
  const heatmap = Array.from({ length: 7 }, () => new Array<number>(24).fill(0))
  const replyLatencies = new Map<string, number[]>() // "away" replies: 5min–24h
  const liveTurns = new Map<string, number[]>() // live volleys: < 5min
  const replyByMonth = new Map<string, Map<string, number[]>>()
  const sentimentByMonth = new Map<string, Map<string, { pos: number; neg: number }>>()
  const sentimentWordAgg = new Map<string, Map<string, { count: number; total: number }>>()
  const emojiCounts = new Map<string, Map<string, number>>()
  const wordCounts = new Map<string, Map<string, number>>()
  const linkDomains = new Map<string, number>()
  const doubleTextByMonth = new Map<string, Map<string, number>>()
  const volumeByMonth = new Map<string, Map<string, number>>()
  const monthOf = (ts: number) => fmtMonth(ts)
  const dayOf = (ts: number) => fmtDay(ts)

  let prev: UnifiedMessage | null = null
  let sessionStarter: string | null = null
  let longestSession = { messages: 0, start: 0, end: 0 }
  let curSession = { messages: 0, start: 0 }
  const sentimentTotals = new Map<string, { pos: number; neg: number }>()

  for (const m of messages) {
    const p = get(m.sender)
    p.messages++

    // volume
    const day = dayOf(m.timestamp)
    if (!dailyMap.has(day)) dailyMap.set(day, new Map())
    const dm = dailyMap.get(day)!
    dm.set(m.sender, (dm.get(m.sender) ?? 0) + 1)
    const volMonth = monthOf(m.timestamp)
    if (!volumeByMonth.has(volMonth)) volumeByMonth.set(volMonth, new Map())
    const vm = volumeByMonth.get(volMonth)!
    vm.set(m.sender, (vm.get(m.sender) ?? 0) + 1)

    // heatmap (Mon=0)
    const d = new Date(m.timestamp)
    const dow = (d.getDay() + 6) % 7
    heatmap[dow][d.getHours()]++

    // sessions / initiations
    if (!prev || m.timestamp - prev.timestamp > SESSION_GAP) {
      p.initiations++
      sessionStarter = m.sender
      if (curSession.messages > longestSession.messages) {
        longestSession = { ...curSession, end: prev?.timestamp ?? m.timestamp }
      }
      curSession = { messages: 0, start: m.timestamp }
    }
    curSession.messages++
    void sessionStarter

    // double text: same sender as previous message
    if (prev && prev.sender === m.sender) {
      p.doubleTexts++
      const mo = monthOf(m.timestamp)
      if (!doubleTextByMonth.has(mo)) doubleTextByMonth.set(mo, new Map())
      const mm = doubleTextByMonth.get(mo)!
      mm.set(m.sender, (mm.get(m.sender) ?? 0) + 1)
    }

    // reply latency: sender changes. Split by gap size — sub-5-minute turns
    // are live conversation (both online), not "replies"; gaps over 24h are a
    // new conversation, not a response to the last message.
    if (prev && prev.sender !== m.sender && prev.type !== 'system') {
      const delta = m.timestamp - prev.timestamp
      if (delta >= 0 && delta < LIVE_TURN_MAX) {
        if (!liveTurns.has(m.sender)) liveTurns.set(m.sender, [])
        liveTurns.get(m.sender)!.push(delta)
      } else if (delta >= LIVE_TURN_MAX && delta <= REPLY_WINDOW_MAX) {
        if (!replyLatencies.has(m.sender)) replyLatencies.set(m.sender, [])
        replyLatencies.get(m.sender)!.push(delta)
        const mo = monthOf(m.timestamp)
        if (!replyByMonth.has(mo)) replyByMonth.set(mo, new Map())
        const mm = replyByMonth.get(mo)!
        if (!mm.has(m.sender)) mm.set(m.sender, [])
        mm.get(m.sender)!.push(delta)
      }
    }

    // late night 0-5am
    if (d.getHours() < 5) p.lateNightMsgs++

    // content stats
    if (m.type === 'media') p.media++
    if (m.type === 'voice') p.voice++
    if (m.type === 'link') {
      p.links++
      const urls = m.text?.match(/https?:\/\/[^\s]+/gi) ?? []
      for (const u of urls) {
        try {
          const host = new URL(u).hostname.replace(/^www\./, '')
          linkDomains.set(host, (linkDomains.get(host) ?? 0) + 1)
        } catch {
          /* ignore malformed */
        }
      }
    }

    const msgText = m.text
    if (msgText) {
      const words = msgText.split(/\s+/).filter(Boolean)
      p.words += words.length
      p.chars += msgText.length
      if (msgText.includes('?')) p.questions++
      if (APOLOGY_PATTERNS.test(msgText)) p.apologies++
      if (COMPLIMENT_PATTERNS.some((r) => r.test(msgText))) p.compliments++

      // sentiment
      const s = scoreText(msgText)
      const st = sentimentTotals.get(m.sender) ?? { pos: 0, neg: 0 }
      for (const [w, c] of s.posHits) {
        const weight = Math.abs(scoreText(w).score) || 1
        st.pos += c * weight
        const agg = sentimentWordAgg.get(m.sender) ?? new Map()
        const cur = agg.get(w) ?? { count: 0, total: 0 }
        cur.count += c
        cur.total += c * weight
        agg.set(w, cur)
        sentimentWordAgg.set(m.sender, agg)
      }
      for (const [w, c] of s.negHits) {
        const weight = Math.abs(scoreText(w).score) || 1
        st.neg += c * weight
        const agg = sentimentWordAgg.get(m.sender) ?? new Map()
        const cur = agg.get(w) ?? { count: 0, total: 0 }
        cur.count += c
        cur.total -= c * weight
        agg.set(w, cur)
        sentimentWordAgg.set(m.sender, agg)
      }
      sentimentTotals.set(m.sender, st)

      const mo = monthOf(m.timestamp)
      if (!sentimentByMonth.has(mo)) sentimentByMonth.set(mo, new Map())
      const sm = sentimentByMonth.get(mo)!
      const smt = sm.get(m.sender) ?? { pos: 0, neg: 0 }
      smt.pos += s.score > 0 ? s.score : 0
      smt.neg += s.score < 0 ? -s.score : 0
      sm.set(m.sender, smt)

      // emoji
      const emojis = msgText.match(EMOJI_RE)
      if (emojis) {
        const ec = emojiCounts.get(m.sender) ?? new Map()
        for (const e of emojis) ec.set(e, (ec.get(e) ?? 0) + 1)
        emojiCounts.set(m.sender, ec)
      }

      // words
      const wc = wordCounts.get(m.sender) ?? new Map()
      for (const w of tokenize(msgText)) wc.set(w, (wc.get(w) ?? 0) + 1)
      wordCounts.set(m.sender, wc)
    }

    // reactions
    for (const r of m.reactions ?? []) {
      if (SYSTEM_ACTORS.has(r.actor)) continue
      get(r.actor).reactionsGiven++
      p.reactionsReceived++
    }

    prev = m
  }
  if (curSession.messages > longestSession.messages) {
    longestSession = { ...curSession, end: prev?.timestamp ?? 0 }
  }

  // finalize per-person stats
  for (const p of people.values()) {
    p.avgWordsPerMsg = p.messages ? p.words / p.messages : 0
    p.avgCharsPerMsg = p.messages ? p.chars / p.messages : 0
    p.lateNightPct = p.messages ? (p.lateNightMsgs / p.messages) * 100 : 0
    const lat = replyLatencies.get(p.name) ?? []
    p.medianReplyMs = median(lat)
    p.meanReplyMs = lat.length ? lat.reduce((a, b) => a + b, 0) / lat.length : null
    p.medianLiveMs = median(liveTurns.get(p.name) ?? [])
    const st = sentimentTotals.get(p.name)
    if (st && st.pos + st.neg > 0) p.positivityPct = (st.pos / (st.pos + st.neg)) * 100
    const ec = emojiCounts.get(p.name)
    p.topEmojis = ec
      ? [...ec.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12)
          .map(([emoji, count]) => ({ emoji, count }))
      : []
    const wc = wordCounts.get(p.name)
    p.topWords = wc
      ? [...wc.entries()].sort((a, b) => b[1] - a[1]).slice(0, 40)
          .map(([word, count]) => ({ word, count }))
      : []
  }

  // daily series
  const peopleNames = [...people.keys()]
  const daily: DayCount[] = [...dailyMap.keys()].sort().map((day) => {
    const row: DayCount = { day }
    const dm = dailyMap.get(day)!
    for (const n of peopleNames) row[n] = dm.get(n) ?? 0
    return row
  })

  // streaks
  const activeDays = [...dailyMap.keys()].sort()
  let longest: Analysis['streaks']['longest'] = null
  let curStart: string | null = null
  let curLen = 0
  let prevDay: string | null = null
  const drySpells: Analysis['streaks']['drySpells'] = []
  let dryStart: string | null = null

  for (const day of activeDays) {
    if (prevDay) {
      const gap = Math.round((new Date(day).getTime() - new Date(prevDay).getTime()) / DAY)
      if (gap === 1) {
        curLen++
      } else {
        if (curLen > 0 && (!longest || curLen > longest.days))
          longest = { days: curLen, start: curStart!, end: prevDay }
        if (gap > 2) {
          if (dryStart === null) dryStart = prevDay
          // find who broke the spell = first sender on 'day'
          const firstMsg = messages.find((m) => dayOf(m.timestamp) === day)
          drySpells.push({
            days: gap - 1,
            start: prevDay,
            end: day,
            brokenBy: firstMsg?.sender ?? null,
          })
        }
        curStart = day
        curLen = 1
      }
    } else {
      curStart = day
      curLen = 1
    }
    prevDay = day
  }
  if (curLen > 0 && (!longest || curLen > longest.days))
    longest = { days: curLen, start: curStart!, end: prevDay! }
  void dryStart

  drySpells.sort((a, b) => b.days - a.days)
  const lastDay = activeDays[activeDays.length - 1]
  const today = fmtDay(Date.now())
  const daysSinceLast = lastDay
    ? Math.round((new Date(today).getTime() - new Date(lastDay).getTime()) / DAY)
    : Infinity
  let current = 0
  if (daysSinceLast <= 1) {
    current = 1
    for (let i = activeDays.length - 2; i >= 0; i--) {
      const gap = Math.round(
        (new Date(activeDays[i + 1]).getTime() - new Date(activeDays[i]).getTime()) / DAY,
      )
      if (gap === 1) current++
      else break
    }
  }

  // monthly timelines
  const months = [...new Set(messages.map((m) => monthOf(m.timestamp)))].sort()
  const doubleTextTimeline = months.map((mo) => {
    const row: { month: string; [k: string]: number | string } = { month: mo }
    const mm = doubleTextByMonth.get(mo)
    for (const n of peopleNames) row[n] = mm?.get(n) ?? 0
    return row
  })
  const replyTrend = months.map((mo) => {
    const row: { month: string; [k: string]: number | string } = { month: mo }
    const mm = replyByMonth.get(mo)
    for (const n of peopleNames) {
      const lat = mm?.get(n) ?? []
      row[n] = lat.length ? Math.round(median(lat)! / 60000) : 0 // median minutes
    }
    return row
  })
  const volumeTrend = months.map((mo) => {
    const row: { month: string; [k: string]: number | string } = { month: mo }
    const vm = volumeByMonth.get(mo)
    for (const n of peopleNames) row[n] = vm?.get(n) ?? 0
    return row
  })
  const sentimentTrend = months.map((mo) => {
    const row: { month: string; [k: string]: number | string } = { month: mo }
    const sm = sentimentByMonth.get(mo)
    for (const n of peopleNames) {
      const v = sm?.get(n)
      row[n] = v && v.pos + v.neg > 0 ? Math.round((v.pos / (v.pos + v.neg)) * 100) : 0
    }
    return row
  })

  // sentiment words (top by |total|)
  const sentimentWords: Analysis['sentimentWords'] = []
  for (const [person, agg] of sentimentWordAgg) {
    const top = [...agg.entries()]
      .sort((a, b) => Math.abs(b[1].total) - Math.abs(a[1].total))
      .slice(0, 10)
    for (const [word, v] of top) {
      sentimentWords.push({
        person,
        word,
        count: v.count,
        intensity: Math.abs(v.total) / v.count,
        polarity: v.total >= 0 ? 'positive' : 'negative',
      })
    }
  }

  // busiest day
  let busiestDay: Analysis['busiestDay'] = null
  for (const row of daily) {
    const total = peopleNames.reduce((acc, n) => acc + (row[n] as number), 0)
    if (!busiestDay || total > busiestDay.count) busiestDay = { day: row.day, count: total }
  }

  // momentum: last 30d vs previous 30d
  let momentum: Analysis['momentum'] = null
  if (messages.length > 50) {
    const now = messages[messages.length - 1].timestamp
    const last30 = messages.filter((m) => now - m.timestamp <= 30 * DAY).length
    const prev30 = messages.filter(
      (m) => now - m.timestamp > 30 * DAY && now - m.timestamp <= 60 * DAY,
    ).length
    if (prev30 > 0 || last30 > 0) {
      const pct = prev30 === 0 ? 100 : ((last30 - prev30) / prev30) * 100
      momentum = {
        label: pct > 15 ? 'Growing' : pct < -15 ? 'Fading' : 'Stable',
        pctChange: Math.round(pct),
        last30,
        prev30,
      }
    }
  }

  // engagement match score (1:1 only): balance of delay, double-text, initiation
  let matchScore: number | null = null
  if (peopleNames.length === 2) {
    const [a, b] = [people.get(peopleNames[0])!, people.get(peopleNames[1])!]
    const balance = (x: number, y: number) =>
      x + y === 0 ? 0.5 : 1 - Math.abs(x - y) / (x + y)
    const delayBal =
      a.medianReplyMs != null && b.medianReplyMs != null
        ? balance(a.medianReplyMs, b.medianReplyMs)
        : 0.5
    const score =
      (delayBal + balance(a.doubleTexts, b.doubleTexts) + balance(a.initiations, b.initiations)) /
      3
    matchScore = Math.round(score * 100)
  }

  const totalDays =
    messages.length > 1
      ? Math.max(1, Math.round((messages[messages.length - 1].timestamp - messages[0].timestamp) / DAY))
      : 1

  const heatmapMax = Math.max(...heatmap.flat(), 1)

  return {
    people: [...people.values()].sort((a, b) => b.messages - a.messages),
    totalMessages: messages.length,
    totalDays,
    firstMessage: messages[0] ?? null,
    busiestDay,
    daily,
    heatmap,
    heatmapMax,
    streaks: {
      longest,
      current,
      longestDry: drySpells[0] ?? null,
      drySpells: drySpells.slice(0, 5),
    },
    doubleTextTimeline,
    replyTrend,
    volumeTrend,
    sentimentTrend,
    sentimentWords,
    topLinks: [...linkDomains.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([domain, count]) => ({ domain, count })),
    matchScore,
    momentum,
    longestSession:
      longestSession.messages > 0
        ? {
            messages: longestSession.messages,
            start: new Date(longestSession.start).toLocaleString(),
            hours:
              Math.round(
                (((longestSession.end ?? longestSession.start) - longestSession.start) / HOUR) * 10,
              ) / 10,
          }
        : null,
    messagesPerDay: Math.round((messages.length / totalDays) * 10) / 10,
  }
}

/** Human-friendly duration like "4 min", "3 h", "2 d". */
export function fmtDuration(ms: number | null): string {
  if (ms == null) return '—'
  if (ms < 60_000) return `${Math.round(ms / 1000)} s`
  if (ms < HOUR) return `${Math.round(ms / 60_000)} min`
  if (ms < DAY) return `${(ms / HOUR).toFixed(1)} h`
  return `${Math.round(ms / DAY)} d`
}
