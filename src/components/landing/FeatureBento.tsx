import { useMemo } from 'react'
import type { Analysis } from '@/lib/metrics'
import { fmtDuration } from '@/lib/metrics'
import type { RelationshipInsights } from '@/lib/insights'
import { personColor } from '@/components/dashboard/cards'
import { useInView } from '@/hooks/use-in-view'
import { CountUp } from '@/components/CountUp'

/** Every visual here is computed from the built-in demo chat, not drawn by hand. */

const DAY = 86_400_000
const key = (ts: number) => {
  const d = new Date(ts)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function Tile({ className, title, text, children }: { className?: string; title: string; text: string; children: React.ReactNode }) {
  return (
    <div className={`bento ${className ?? ''}`}>
      <h3>{title}</h3>
      <p>{text}</p>
      <div className="bento-visual">{children}</div>
    </div>
  )
}

export function FeatureBento({ a, insights }: { a: Analysis; insights: RelationshipInsights }) {
  const { ref, inView } = useInView<HTMLDivElement>()
  const [p0, p1] = a.people

  /* last 12 weeks of activity, oldest first */
  const streak = useMemo(() => {
    const counts = new Map(a.daily.map((d) => [d.day, a.people.reduce((s, p) => s + (Number(d[p.name]) || 0), 0)]))
    if (a.daily.length === 0) return Array.from({ length: 84 }, () => 0)
    // parse as a local date so the day keys line up in every time zone
    const [y, m, d] = a.daily[a.daily.length - 1].day.split('-').map(Number)
    const last = new Date(y, m - 1, d, 12).getTime()
    const max = Math.max(1, ...counts.values())
    return Array.from({ length: 84 }, (_, i) => {
      const n = counts.get(key(last - (83 - i) * DAY)) ?? 0
      return n === 0 ? 0 : 0.2 + (n / max) * 0.8
    })
  }, [a])

  const hours = useMemo(() => {
    const totals = Array.from({ length: 24 }, (_, h) => a.heatmap.reduce((s, row) => s + row[h], 0))
    const max = Math.max(1, ...totals)
    return totals.map((t) => t / max)
  }, [a])

  const you = a.people.find((p) => p.name === 'You') ?? p0
  const initTotal = (p0?.initiations ?? 0) + (p1?.initiations ?? 0)
  const youInit = you && initTotal ? Math.round((you.initiations / initTotal) * 100) : 0
  const replies = a.people.slice(0, 2).map((p) => p.medianReplyMs ?? 0)
  const slowest = Math.max(1, ...replies)

  return (
    <div ref={ref} data-in={inView} className="reveal panel-grid grid-cols-1 md:grid-cols-6">
      {/* Ask: the new headline feature */}
      <Tile
        className="md:col-span-4"
        title="Ask your chat anything"
        text="Gift ideas, trip plans, why you always text first. Your device searches the whole chat by meaning and sends only what matters."
      >
        <div className="space-y-2.5">
          <div className="flex justify-end">
            <p className="rounded-2xl rounded-br-md bg-[#8b7cf5] px-3.5 py-1.5 text-[13px] text-white">
              Why am I always the one to start the chat?
            </p>
          </div>
          <p className="max-w-[52ch] text-[13.5px] leading-relaxed text-[#c9c9d1]">
            You start <b className="font-semibold text-[#f2f2f5]">{youInit}%</b> of conversations after a silence, and you reply in{' '}
            {you?.medianReplyMs != null ? fmtDuration(you.medianReplyMs) : 'minutes'} on average. Here are the moments that show it.
          </p>
          <div className="flex flex-wrap gap-1.5 pt-1">
            {['What should I get her?', 'Where should we go?', 'Do they like me?'].map((q) => (
              <span key={q} className="ask-chip">{q}</span>
            ))}
          </div>
        </div>
      </Tile>

      {/* The Report */}
      <Tile className="md:col-span-2" title="The Report" text="An AI-written story of the chat, opt-in.">
        <ol className="display space-y-1 text-[17px] text-[#d4d4dc]">
          {['The diagnosis', 'Historical moments', 'The unsaid', 'The verdict'].map((t, i) => (
            <li key={t} className="flex items-baseline gap-3">
              <span className="tnum text-[11px] text-[#4a4a55]" style={{ fontFamily: 'Outfit Variable' }}>
                {['I', 'II', 'III', 'IV'][i]}
              </span>
              {t}
            </li>
          ))}
        </ol>
      </Tile>

      {/* Reply speed */}
      <Tile className="md:col-span-2" title="Reply speed" text="Median time to answer, per person.">
        <div className="space-y-3">
          {a.people.slice(0, 2).map((p, i) => (
            <div key={p.name}>
              <div className="flex items-baseline justify-between text-[12px]">
                <span className="text-[#a1a1ab]">{p.name}</span>
                <span className="tnum text-[20px] font-semibold tracking-[-0.02em] text-[#f2f2f5]">
                  {p.medianReplyMs != null ? <CountUp value={fmtDuration(p.medianReplyMs)} /> : '—'}
                </span>
              </div>
              <div className="mt-1 h-1 overflow-hidden rounded-full bg-white/[0.06]">
                <div
                  className="h-full rounded-full transition-[width] duration-1000 ease-out"
                  style={{ width: inView ? `${(replies[i] / slowest) * 100}%` : '0%', background: personColor(i) }}
                />
              </div>
            </div>
          ))}
        </div>
      </Tile>

      {/* Streaks */}
      <Tile className="md:col-span-2" title="Streaks and silences" text="Every day you talked, and who broke each gap.">
        <div className="grid grid-flow-col grid-rows-7 gap-[3px]">
          {streak.map((v, i) => (
            <span
              key={i}
              className="aspect-square rounded-[2px] transition-colors duration-700"
              style={{
                background: inView && v > 0 ? `rgba(232,180,79,${v})` : 'rgba(255,255,255,0.05)',
                transitionDelay: `${i * 8}ms`,
              }}
            />
          ))}
        </div>
      </Tile>

      {/* Late night */}
      <Tile className="md:col-span-2" title="Late-night index" text="The hours you actually talk, 2am confessions included.">
        <div className="flex h-20 items-end gap-[3px]">
          {hours.map((v, h) => (
            <span
              key={h}
              className="flex-1 rounded-t-[2px] transition-[height] duration-700 ease-out"
              style={{
                height: inView ? `${Math.max(4, v * 100)}%` : '4%',
                background: h < 5 ? '#8b7cf5' : 'rgba(255,255,255,0.14)',
                transitionDelay: `${h * 20}ms`,
              }}
            />
          ))}
        </div>
        <div className="mt-1.5 flex justify-between text-[10px] text-[#4a4a55]">
          <span>12am</span>
          <span>12pm</span>
          <span>11pm</span>
        </div>
      </Tile>

      {/* Word clouds */}
      <Tile className="md:col-span-3" title="Your dialect" text="The words each of you reaches for, with filler filtered out.">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          {a.people.slice(0, 2).flatMap((p, i) =>
            p.topWords.slice(0, 7).map((w, j) => (
              <span
                key={`${p.name}-${w.word}`}
                style={{ color: personColor(i), fontSize: 13 + (7 - j) * 2.2, opacity: 0.5 + (7 - j) * 0.07 }}
              >
                {w.word}
              </span>
            )),
          )}
        </div>
      </Tile>

      {/* Compatibility */}
      <Tile className="md:col-span-3" title="Compatibility" text="Seven balances of effort and warmth, each one explained.">
        <div className="flex items-center gap-5">
          <div className="relative h-20 w-20 shrink-0">
            <svg viewBox="0 0 80 80" className="h-full w-full -rotate-90">
              <circle cx="40" cy="40" r="32" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="6" />
              <circle
                cx="40"
                cy="40"
                r="32"
                fill="none"
                stroke="#8b7cf5"
                strokeWidth="6"
                strokeLinecap="round"
                strokeDasharray={`${inView ? ((insights.score ?? 0) / 100) * 201 : 0} 201`}
                className="transition-[stroke-dasharray] duration-1000 ease-out"
              />
            </svg>
            <span className="tnum absolute inset-0 flex items-center justify-center text-xl font-semibold text-[#f2f2f5]">
              {insights.score != null ? <CountUp value={String(insights.score)} /> : '—'}
            </span>
          </div>
          <div className="min-w-0 space-y-1.5">
            {insights.subscores.slice(0, 3).map((s) => (
              <div key={s.key} className="flex items-center gap-2 text-[12px]">
                <span className="w-32 truncate text-[#a1a1ab]">{s.label}</span>
                <span className="h-1 w-20 overflow-hidden rounded-full bg-white/[0.06]">
                  <span className="block h-full rounded-full bg-[#4ec9a0]" style={{ width: `${s.score}%` }} />
                </span>
              </div>
            ))}
          </div>
        </div>
      </Tile>
    </div>
  )
}
