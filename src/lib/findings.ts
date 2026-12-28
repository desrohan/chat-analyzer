import type { Analysis, PersonStats } from '@/lib/metrics'
import { fmtDuration } from '@/lib/metrics'

/**
 * The Summary page's headline findings: short, plain sentences built only
 * from computed numbers. Each one points at the Stats topic that explains it.
 */

export type StatsTab = 'activity' | 'replies' | 'words' | 'mood'

export type FindingVisual =
  | { kind: 'split'; parts: { name: string; value: number }[] } // shares that add to 100
  | { kind: 'bars'; parts: { name: string; value: number; label: string }[] } // compare magnitudes
  | { kind: 'hours'; values: number[]; peak: number } // 24 normalized values
  | { kind: 'words'; parts: { name: string; words: string[] }[] }

export interface Finding {
  id: string
  eyebrow: string
  headline: string
  detail: string
  tab: StatsTab
  visual?: FindingVisual
}

const DAYS = ['Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays', 'Sundays']
const verb = (p: PersonStats | string, third: string, base: string) =>
  (typeof p === 'string' ? p : p.name) === 'You' ? base : third

function hourLabel(h: number) {
  const suffix = h < 12 ? 'am' : 'pm'
  const n = h % 12 === 0 ? 12 : h % 12
  return `${n}${suffix}`
}

export function computeFindings(a: Analysis): Finding[] {
  const out: Finding[] = []
  const people = a.people
  if (a.totalMessages === 0 || people.length === 0) return out

  /* who reaches out first */
  const initTotal = people.reduce((s, p) => s + p.initiations, 0)
  if (initTotal >= 5) {
    const sorted = [...people].sort((x, y) => y.initiations - x.initiations)
    const lead = sorted[0]
    const pct = Math.round((lead.initiations / initTotal) * 100)
    const even = people.length === 2 && pct < 55
    out.push({
      id: 'initiations',
      eyebrow: 'Who reaches out',
      headline: even
        ? 'You take turns starting conversations'
        : `${lead.name} ${verb(lead, 'starts', 'start')} ${pct}% of conversations`,
      detail: `Counted every time someone broke a silence of 6 hours or more. ${initTotal.toLocaleString()} restarts in total.`,
      tab: 'replies',
      visual: {
        kind: 'split',
        parts: people.slice(0, 6).map((p) => ({ name: p.name, value: Math.round((p.initiations / initTotal) * 100) })),
      },
    })
  }

  /* reply speed */
  const timed = people.filter((p) => p.medianReplyMs != null)
  if (timed.length >= 2) {
    const sorted = [...timed].sort((x, y) => x.medianReplyMs! - y.medianReplyMs!)
    const fast = sorted[0]
    const slow = sorted[sorted.length - 1]
    const gap = slow.medianReplyMs! - fast.medianReplyMs!
    out.push({
      id: 'replies',
      eyebrow: 'Reply speed',
      headline:
        gap < 60_000
          ? 'You both reply at the same pace'
          : `${fast.name} ${verb(fast, 'replies', 'reply')} ${fmtDuration(gap)} faster`,
      detail: `Median time to answer after the other person had been away for 5 minutes or more.`,
      tab: 'replies',
      visual: {
        kind: 'bars',
        parts: timed.slice(0, 4).map((p) => ({ name: p.name, value: p.medianReplyMs!, label: fmtDuration(p.medianReplyMs!) })),
      },
    })
  }

  /* when the chat comes alive */
  const hourTotals = Array.from({ length: 24 }, (_, h) => a.heatmap.reduce((s, row) => s + row[h], 0))
  const dayTotals = a.heatmap.map((row) => row.reduce((s, v) => s + v, 0))
  const peakHour = hourTotals.indexOf(Math.max(...hourTotals))
  const peakDay = dayTotals.indexOf(Math.max(...dayTotals))
  const hourMax = Math.max(1, ...hourTotals)
  out.push({
    id: 'peak',
    eyebrow: 'When it happens',
    headline: `Busiest on ${DAYS[peakDay]} around ${hourLabel(peakHour)}`,
    detail: `${Math.round((hourTotals.slice(0, 5).reduce((s, v) => s + v, 0) / a.totalMessages) * 100)}% of all messages were sent between midnight and 5am.`,
    tab: 'activity',
    visual: { kind: 'hours', values: hourTotals.map((v) => v / hourMax), peak: peakHour },
  })

  /* longest silence */
  const dry = a.streaks.longestDry
  if (dry && dry.days >= 2) {
    out.push({
      id: 'silence',
      eyebrow: 'Longest silence',
      headline: `${dry.days} days without a word${dry.brokenBy ? `, until ${dry.brokenBy} broke it` : ''}`,
      detail: `From ${dry.start} to ${dry.end}. The longest streak of daily messages ran ${a.streaks.longest?.days ?? 0} days.`,
      tab: 'activity',
    })
  }

  /* signature words */
  const withWords = people.filter((p) => p.topWords.length > 0).slice(0, 2)
  if (withWords.length > 0) {
    out.push({
      id: 'words',
      eyebrow: 'Your dialect',
      headline:
        withWords.length === 2
          ? `“${withWords[0].topWords[0].word}” versus “${withWords[1].topWords[0].word}”`
          : `“${withWords[0].topWords[0].word}” comes up most`,
      detail: `The word each of you reaches for most, with filler words filtered out.`,
      tab: 'words',
      visual: { kind: 'words', parts: withWords.map((p) => ({ name: p.name, words: p.topWords.slice(0, 5).map((w) => w.word) })) },
    })
  }

  /* double texting */
  const dbl = [...people].sort((x, y) => y.doubleTexts - x.doubleTexts)[0]
  if (dbl && dbl.doubleTexts >= 10) {
    const totalDbl = people.reduce((s, p) => s + p.doubleTexts, 0)
    out.push({
      id: 'double',
      eyebrow: 'Double texts',
      headline: `${dbl.name} ${verb(dbl, 'double-texts', 'double-text')} the most`,
      detail: `${dbl.doubleTexts.toLocaleString()} follow-ups sent before getting a reply, ${Math.round((dbl.doubleTexts / Math.max(1, totalDbl)) * 100)}% of all double texts.`,
      tab: 'replies',
      visual: {
        kind: 'split',
        parts: people.slice(0, 6).map((p) => ({ name: p.name, value: Math.round((p.doubleTexts / Math.max(1, totalDbl)) * 100) })),
      },
    })
  }

  return out
}
