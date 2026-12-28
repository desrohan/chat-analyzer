import type { RelationshipInsights } from '@/lib/insights'
import { Card, Section } from '@/components/dashboard/cards'

const ACCENT = '#8b7cf5'

function barColor(score: number) {
  return score >= 70 ? '#4ec9a0' : score >= 45 ? ACCENT : '#e8b44f'
}

/** A plain ring meter: one solid stroke on a faint track. */
function ScoreRing({ score }: { score: number }) {
  const r = 52
  const c = 2 * Math.PI * r
  return (
    <div className="relative h-36 w-36">
      <svg viewBox="0 0 128 128" className="h-full w-full -rotate-90">
        <circle cx="64" cy="64" r={r} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="8" />
        <circle
          cx="64"
          cy="64"
          r={r}
          fill="none"
          stroke={ACCENT}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={`${(score / 100) * c} ${c}`}
          className="transition-[stroke-dasharray] duration-700"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="tnum text-4xl font-semibold tracking-[-0.03em] text-[#f2f2f5]">{score}</span>
        <span className="text-[11px] text-[#63636e]">out of 100</span>
      </div>
    </div>
  )
}

export function CompatibilitySection({ insights }: { insights: RelationshipInsights }) {
  return (
    <Section
      id="compatibility"
      title="Compatibility"
      subtitle="A transparent read of how evenly effort, attention and warmth are shared. Every point below is computed from the same metrics you see on this page, nothing hidden."
    >
      {insights.score == null ? (
        <Card className="py-8 text-center">
          <p className="text-sm text-[#a1a1ab]">{insights.verdict}</p>
          <p className="mt-1 text-xs text-[#63636e]">{insights.verdictLine}</p>
        </Card>
      ) : (
        <div className="panel-grid lg:grid-cols-[300px_1fr]">
          <div className="flex flex-col items-center justify-center gap-4 p-6 text-center">
            <ScoreRing score={insights.score} />
            <div>
              <p className="text-base font-semibold text-[#f2f2f5]">{insights.verdict}</p>
              <p className="mx-auto mt-1 max-w-[30ch] text-xs leading-relaxed text-[#63636e]">{insights.verdictLine}</p>
            </div>
          </div>

          <div className="p-5 sm:p-6">
            <p className="card-label">The seven balances behind the score</p>
            <p className="card-label-sub">Hover a balance to see what it measures.</p>
            <div className="mt-4 space-y-3.5">
              {insights.subscores.map((s) => (
                <div key={s.key} className="group">
                  <div className="flex items-center justify-between text-[13px]">
                    <span className="text-[#d4d4dc]">
                      {s.label}
                      <span className="ml-1.5 text-xs text-[#4a4a55]">{Math.round(s.weight * 100)}%</span>
                    </span>
                    <span className="tnum font-medium text-[#f2f2f5]">{Math.round(s.score)}</span>
                  </div>
                  <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-white/[0.06]">
                    <div
                      className="h-full rounded-full transition-[width] duration-500"
                      style={{ width: `${s.score}%`, background: barColor(s.score) }}
                    />
                  </div>
                  <p className="mt-1 hidden text-xs leading-relaxed text-[#63636e] group-hover:block">{s.explanation}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="p-5 sm:p-6 lg:col-span-2">
            <p className="card-label">What the data says</p>
            <div className="mt-3 grid gap-x-10 gap-y-3 md:grid-cols-2">
              {insights.narrative.map((para, i) => (
                <p key={i} className="text-sm leading-relaxed text-[#c9c9d1]">
                  {para}
                </p>
              ))}
            </div>
          </div>
        </div>
      )}
    </Section>
  )
}
