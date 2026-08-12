import type { RelationshipInsights } from '@/lib/insights'
import { Card, Section } from '@/components/dashboard/cards'

const ACCENT = '#8b7cf5'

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
        <>
          <Card className="flex flex-col items-center gap-2 py-8">
            <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#63636e]">
              Compatibility score
            </p>
            <p className="tnum text-6xl font-bold" style={{ color: ACCENT }}>
              {insights.score}%
            </p>
            <p className="text-base font-semibold text-[#f2f2f5]">{insights.verdict}</p>
            <p className="max-w-md text-center text-xs leading-relaxed text-[#63636e]">
              {insights.verdictLine}
            </p>
          </Card>

          <Card>
            <p className="mb-3 text-[11px] font-medium uppercase tracking-[0.12em] text-[#63636e]">
              The seven balances behind the score
            </p>
            <div className="space-y-3">
              {insights.subscores.map((s) => (
                <div key={s.key} className="group">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#a1a1ab]">
                      {s.label}
                      <span className="ml-1.5 text-[#4a4a55]">{Math.round(s.weight * 100)}% weight</span>
                    </span>
                    <span className="tnum font-semibold text-[#f2f2f5]">{Math.round(s.score)}</span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
                    <div
                      className="h-full rounded-full transition-[width] duration-500"
                      style={{
                        width: `${s.score}%`,
                        background: s.score >= 70 ? '#4ec9a0' : s.score >= 45 ? ACCENT : '#e8b44f',
                      }}
                    />
                  </div>
                  <p className="mt-1 hidden text-xs leading-relaxed text-[#63636e] group-hover:block">
                    {s.explanation}
                  </p>
                </div>
              ))}
            </div>
            <p className="mt-3 text-[11px] text-[#4a4a55]">Hover a balance to see what it measures.</p>
          </Card>

          <Card>
            <p className="mb-3 text-[11px] font-medium uppercase tracking-[0.12em] text-[#63636e]">
              What the data says
            </p>
            <div className="space-y-3">
              {insights.narrative.map((para, i) => (
                <p key={i} className="max-w-[65ch] text-sm leading-relaxed text-[#d4d4dc]">
                  {para}
                </p>
              ))}
            </div>
          </Card>
        </>
      )}
    </Section>
  )
}
