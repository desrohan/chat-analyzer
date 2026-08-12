import type { Analysis, PersonStats } from '@/lib/metrics'
import { fmtDuration } from '@/lib/metrics'

/**
 * Rule-based relationship insight engine.
 * Every score is explainable: it is a plain function of the same metrics the
 * dashboard already shows. No LLM, no network, no guesswork hidden from the user.
 */

export interface Subscore {
  key: string
  label: string
  score: number // 0-100
  weight: number
  explanation: string
}

export interface RelationshipInsights {
  score: number | null
  verdict: string
  verdictLine: string
  subscores: Subscore[]
  narrative: string[]
  strengths: Subscore[]
  watchOuts: Subscore[]
}

const clamp = (v: number, lo = 0, hi = 100) => Math.min(hi, Math.max(lo, v))

/** 100 = perfectly equal, 0 = totally one-sided. */
function balance(x: number, y: number): number {
  if (x + y === 0) return 50
  return clamp((1 - Math.abs(x - y) / (x + y)) * 100)
}

function pct(part: number, whole: number): number {
  return whole === 0 ? 0 : Math.round((part / whole) * 100)
}

/* Grammar helpers so narratives read correctly when a participant is "You". */
const isAre = (n: string) => (n === 'You' ? 'are' : 'is')
/** third-person singular vs base form: vb(name, 'sends', 'send'); accepts PersonStats too */
const vb = (n: string | { name: string }, third: string, base: string) =>
  ((typeof n === 'string' ? n : n.name) === 'You' ? base : third)
const poss = (n: string) => (n === 'You' ? 'Your' : `${n}'s`)

export function computeInsights(a: Analysis): RelationshipInsights {
  const empty: RelationshipInsights = {
    score: null,
    verdict: 'Not enough data',
    verdictLine: 'This conversation needs more history before a compatibility read is fair.',
    subscores: [],
    narrative: [],
    strengths: [],
    watchOuts: [],
  }
  // A compatibility read only makes sense for 1:1 chats with real history.
  if (a.people.length !== 2 || a.totalMessages < 100) return empty

  const [x, y] = a.people as [PersonStats, PersonStats]

  /* ----- subscores ----- */
  const subscores: Subscore[] = []

  const vol = balance(x.messages, y.messages)
  subscores.push({
    key: 'volume',
    label: 'Give and take',
    score: vol,
    weight: 0.15,
    explanation: `${x.name} ${vb(x, 'sends', 'send')} ${pct(x.messages, a.totalMessages)}% of messages, ${
      y.name
    } ${vb(y, 'sends', 'send')} ${pct(y.messages, a.totalMessages)}%. The closer to even, the healthier the balance.`,
  })

  const reply =
    x.medianReplyMs != null && y.medianReplyMs != null
      ? balance(x.medianReplyMs, y.medianReplyMs)
      : 50
  subscores.push({
    key: 'reply',
    label: 'Attention match',
    score: reply,
    weight: 0.2,
    explanation: `${x.name} typically ${vb(x, 'replies', 'reply')} in ${fmtDuration(
      x.medianReplyMs,
    )}, ${y.name} in ${fmtDuration(
      y.medianReplyMs,
    )}. Matching reply speeds usually means matching priorities.`,
  })

  const init = balance(x.initiations, y.initiations)
  subscores.push({
    key: 'initiative',
    label: 'Who reaches out',
    score: init,
    weight: 0.15,
    explanation: `${x.name} ${vb(x, 'starts', 'start')} ${pct(
      x.initiations,
      x.initiations + y.initiations,
    )}% of conversations, ${y.name} ${vb(y, 'starts', 'start')} ${pct(
      y.initiations,
      x.initiations + y.initiations,
    )}%. Reaching out is effort; it should flow both ways.`,
  })

  const dt = balance(x.doubleTexts, y.doubleTexts)
  subscores.push({
    key: 'doubletext',
    label: 'Patience symmetry',
    score: dt,
    weight: 0.1,
    explanation: `Double texts: ${x.name} ${vb(x, 'has', 'have')} ${x.doubleTexts.toLocaleString(
      'en-US',
    )}, ${y.name} ${vb(y, 'has', 'have')} ${y.doubleTexts.toLocaleString(
      'en-US',
    )}. When only one person double-texts, they are usually the one waiting.`,
  })

  const posX = x.positivityPct ?? 50
  const posY = y.positivityPct ?? 50
  const warmth = clamp((posX + posY) / 2)
  subscores.push({
    key: 'warmth',
    label: 'Emotional warmth',
    score: warmth,
    weight: 0.15,
    explanation: `${poss(x.name)} messages lean ${Math.round(posX)}% positive, ${poss(
      y.name,
    ).toLowerCase()} lean ${Math.round(posY)}%. Warmth is the emotional temperature of the chat.`,
  })

  const consistency = clamp(
    (a.daily.length / Math.max(1, a.totalDays)) * 100 * 0.7 +
      Math.min(30, a.streaks.longest?.days ?? 0) * (30 / 30) * 0.3,
  )
  subscores.push({
    key: 'consistency',
    label: 'Consistency',
    score: consistency,
    weight: 0.15,
    explanation: `You talked on ${a.daily.length} of ${a.totalDays} days, with a best streak of ${
      a.streaks.longest?.days ?? 0
    } days. Consistency beats intensity for long-term bonds.`,
  })

  const effort = clamp(
    (balance(x.questions, y.questions) + balance(x.avgWordsPerMsg, y.avgWordsPerMsg)) / 2,
  )
  subscores.push({
    key: 'effort',
    label: 'Conversational effort',
    score: effort,
    weight: 0.1,
    explanation: `${x.name} ${vb(x.name, 'asks', 'ask')} ${x.questions.toLocaleString(
      'en-US',
    )} questions and ${vb(x.name, 'writes', 'write')} ${x.avgWordsPerMsg.toFixed(
      1,
    )} words per message; ${y.name} ${vb(y.name, 'asks', 'ask')} ${y.questions.toLocaleString(
      'en-US',
    )} and ${vb(y.name, 'writes', 'write')} ${y.avgWordsPerMsg.toFixed(
      1,
    )}. Questions and longer messages are signs of investment.`,
  })

  /* ----- composite ----- */
  const score = Math.round(subscores.reduce((acc, s) => acc + s.score * s.weight, 0))

  const verdict =
    score >= 85
      ? 'Rare sync'
      : score >= 70
        ? 'Strong rhythm'
        : score >= 55
          ? 'Complementary, but uneven'
          : score >= 40
            ? 'One-sided tilt'
            : 'Drifting apart'
  const verdictLine =
    score >= 85
      ? 'You two move like one conversation, not two people taking turns.'
      : score >= 70
        ? 'A healthy, mostly balanced dynamic with only small asymmetries.'
        : score >= 55
          ? 'The bond is real, but some kinds of effort flow mostly one way.'
          : score >= 40
            ? 'One of you is carrying noticeably more of this relationship.'
            : 'The data shows a wide and growing imbalance in effort and attention.'

  const sorted = [...subscores].sort((p, q) => q.score - p.score)
  const strengths = sorted.slice(0, 2)
  const watchOuts = sorted.slice(-2).reverse()

  /* ----- narrative ----- */
  const narrative: string[] = []

  const faster = x.medianReplyMs! <= y.medianReplyMs! ? x : y
  const slower = faster === x ? y : x
  const initiator = x.initiations >= y.initiations ? x : y
  narrative.push(
    `${x.name} and ${y.name} have exchanged ${a.totalMessages.toLocaleString('en-US')} messages over ${
      a.totalDays
    } days, about ${a.messagesPerDay} a day. ${faster.name} ${isAre(
      faster.name,
    )} the quicker replier (${fmtDuration(faster.medianReplyMs)} median versus ${fmtDuration(
      slower.medianReplyMs,
    )}), and ${initiator.name} more often ${vb(initiator.name, 'starts', 'start')} things after a silence.`,
  )

  narrative.push(
    `Where you shine: ${strengths[0].label.toLowerCase()} (${Math.round(
      strengths[0].score,
    )}/100) and ${strengths[1].label.toLowerCase()} (${Math.round(
      strengths[1].score,
    )}/100). ${strengths[0].explanation}`,
  )

  narrative.push(
    `Where to pay attention: ${watchOuts[0].label.toLowerCase()} (${Math.round(
      watchOuts[0].score,
    )}/100) and ${watchOuts[1].label.toLowerCase()} (${Math.round(
      watchOuts[1].score,
    )}/100). ${watchOuts[0].explanation}`,
  )

  const bits: string[] = []
  if (a.momentum) {
    bits.push(
      a.momentum.label === 'Growing'
        ? `the last 30 days are up ${a.momentum.pctChange}% on the previous 30, so this is an upward chapter`
        : a.momentum.label === 'Fading'
          ? `volume is down ${Math.abs(a.momentum.pctChange)}% versus the previous 30 days, a cooling phase worth noticing`
          : 'the pace has been steady over the last two months',
    )
  }
  if (a.streaks.longestDry && a.streaks.longestDry.days >= 7) {
    bits.push(
      `the longest silence lasted ${a.streaks.longestDry.days} days and was broken by ${
        a.streaks.longestDry.brokenBy ?? 'one of you'
      }`,
    )
  }
  if (x.lateNightPct >= 10 || y.lateNightPct >= 10) {
    const owl = x.lateNightPct >= y.lateNightPct ? x : y
    bits.push(
      `${owl.name} ${vb(owl.name, 'sends', 'send')} ${owl.lateNightPct.toFixed(0)}% of messages after midnight`,
    )
  }
  if (bits.length > 0) {
    narrative.push(`Zooming out: ${bits.join(', and ')}.`)
  }

  return { score, verdict, verdictLine, subscores, narrative, strengths, watchOuts }
}
