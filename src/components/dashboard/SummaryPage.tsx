import { useMemo, useState } from 'react'
import { ArrowRight, ArrowUp, Newspaper } from 'lucide-react'
import type { Conversation } from '@/types'
import type { Analysis } from '@/lib/metrics'
import type { RelationshipInsights } from '@/lib/insights'
import { computeFindings, type Finding, type StatsTab } from '@/lib/findings'
import { QUICK_PRESETS } from '@/lib/ask/presets'
import { sendToAsk } from '@/lib/ask/events'
import { personColor } from '@/components/dashboard/cards'
import { ChatCover } from '@/components/dashboard/ChatCover'
import { CompatibilitySection } from '@/components/dashboard/Compatibility'
import { useInView } from '@/hooks/use-in-view'

function FindingVisual({ f, people }: { f: Finding; people: string[] }) {
  const color = (name: string) => personColor(Math.max(0, people.indexOf(name)))
  const v = f.visual
  if (!v) return null
  if (v.kind === 'split')
    return (
      <div>
        <div className="flex h-1.5 gap-0.5 overflow-hidden rounded-full">
          {v.parts.map((p) => (
            <span key={p.name} style={{ width: `${p.value}%`, background: color(p.name) }} />
          ))}
        </div>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11.5px] text-[#71717a]">
          {v.parts.map((p) => (
            <span key={p.name} className="tnum">
              <span style={{ color: color(p.name) }}>●</span> {p.name} {p.value}%
            </span>
          ))}
        </div>
      </div>
    )
  if (v.kind === 'bars') {
    const max = Math.max(...v.parts.map((p) => p.value))
    return (
      <div className="space-y-2">
        {v.parts.map((p) => (
          <div key={p.name} className="flex items-center gap-3 text-[11.5px]">
            <span className="w-16 truncate text-[#71717a]">{p.name}</span>
            <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.05]">
              <span className="block h-full rounded-full" style={{ width: `${(p.value / max) * 100}%`, background: color(p.name) }} />
            </span>
            <span className="tnum w-12 text-right text-[#a1a1aa]">{p.label}</span>
          </div>
        ))}
      </div>
    )
  }
  if (v.kind === 'hours')
    return (
      <div className="flex h-12 items-end gap-[2px]">
        {v.values.map((x, h) => (
          <span
            key={h}
            className="flex-1 rounded-[1.5px]"
            style={{ height: `${Math.max(6, x * 100)}%`, background: h === v.peak ? '#8b7cf5' : 'rgba(255,255,255,0.12)' }}
          />
        ))}
      </div>
    )
  return (
    <div className="space-y-1.5">
      {v.parts.map((p) => (
        <p key={p.name} className="truncate text-[12.5px]">
          <span className="mr-2 text-[#71717a]">{p.name}</span>
          {p.words.map((w, i) => (
            <span key={w} style={{ color: color(p.name), opacity: 1 - i * 0.15 }} className="mr-2">
              {w}
            </span>
          ))}
        </p>
      ))}
    </div>
  )
}

export function SummaryPage({
  conv,
  a,
  insights,
  rangeLabel,
  askOn,
  hasReport,
  onOpenStats,
  onOpenReport,
  rangeControl,
}: {
  conv: Conversation
  a: Analysis
  insights: RelationshipInsights
  rangeLabel: string
  askOn: boolean
  hasReport: boolean
  onOpenStats: (tab: StatsTab) => void
  onOpenReport: () => void
  /** shown on phones only; larger screens have it in the app bar */
  rangeControl: React.ReactNode
}) {
  const findings = useMemo(() => computeFindings(a), [a])
  const people = a.people.map((p) => p.name)
  const [q, setQ] = useState('')
  const { ref, inView } = useInView<HTMLDivElement>()

  return (
    <div className="space-y-14">
      <div>
        <div className="-mt-2 mb-4 flex justify-end md:hidden">{rangeControl}</div>
        <ChatCover conv={conv} a={a} rangeLabel={rangeLabel} />
      </div>

      {/* findings */}
      <section ref={ref} data-in={inView} className="reveal space-y-4">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="display text-[22px] text-[#fafafa]">What stands out</h2>
            <p className="mt-1 text-[13px] text-[#71717a]">The patterns worth knowing, each one computed from the numbers below.</p>
          </div>
          <button onClick={() => onOpenStats('activity')} className="hidden shrink-0 items-center gap-1.5 text-[13px] text-[#a1a1aa] transition-colors hover:text-[#fafafa] sm:inline-flex">
            All stats <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
          </button>
        </div>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {findings.map((f) => (
            <button key={f.id} onClick={() => onOpenStats(f.tab)} className="finding group">
              <p className="text-[12px] text-[#71717a]">{f.eyebrow}</p>
              <p className="mt-1.5 text-[17px] font-semibold leading-snug tracking-[-0.02em] text-[#fafafa]">{f.headline}</p>
              <p className="mt-2 text-[13px] leading-relaxed text-[#8b8b94]">{f.detail}</p>
              <div className="mt-auto pt-5">
                <FindingVisual f={f} people={people} />
              </div>
              <ArrowRight className="finding-arrow" strokeWidth={1.75} />
            </button>
          ))}
        </div>
      </section>

      {/* next steps: ask, or read the story */}
      <section className="grid gap-3 lg:grid-cols-[1.5fr_1fr]">
        {askOn && (
          <div className="rounded-2xl border border-white/[0.08] bg-[#111113] p-6">
            <h2 className="text-[17px] font-semibold tracking-[-0.02em] text-[#fafafa]">Ask your chat</h2>
            <p className="mt-1 text-[13px] text-[#8b8b94]">Gift ideas, trip plans, or the question you have been wondering about.</p>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                if (q.trim()) sendToAsk({ text: q.trim() })
                setQ('')
              }}
              className="mt-4 flex items-center gap-2 rounded-xl border border-white/[0.08] bg-[#09090b] p-1.5 pl-3.5 focus-within:border-[#8b7cf5]/60"
            >
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="What does she talk about when she is happy?"
                className="h-9 flex-1 bg-transparent text-sm text-[#fafafa] outline-none placeholder:text-[#52525b]"
              />
              <button type="submit" disabled={!q.trim()} aria-label="Ask" className="btn btn-primary h-9 w-9 justify-center !p-0 disabled:opacity-40">
                <ArrowUp className="h-4 w-4" strokeWidth={2} />
              </button>
            </form>
            <div className="mt-3 flex flex-wrap gap-1.5">
              <button onClick={() => sendToAsk({ preset: 'gift' })} className="ask-chip">Find a gift</button>
              <button onClick={() => sendToAsk({ preset: 'trip' })} className="ask-chip">Plan a trip</button>
              {QUICK_PRESETS.slice(0, 2).map((p) => (
                <button key={p.id} onClick={() => sendToAsk({ preset: p.id })} className="ask-chip">
                  {p.title}
                </button>
              ))}
            </div>
          </div>
        )}
        <button
          onClick={onOpenReport}
          className="finding group !min-h-0 justify-between"
        >
          <div>
            <Newspaper className="h-4 w-4 text-[#8b7cf5]" strokeWidth={1.75} />
            <h2 className="mt-4 text-[17px] font-semibold tracking-[-0.02em] text-[#fafafa]">
              {hasReport ? 'Read your Report' : 'Get the full story'}
            </h2>
            <p className="mt-1 text-[13px] leading-relaxed text-[#8b8b94]">
              {hasReport
                ? 'Your AI-written story of this chat is ready.'
                : 'An AI-written read of the two of you: the moments, the patterns, the verdict.'}
            </p>
          </div>
          <span className="mt-6 inline-flex items-center gap-1.5 text-[13px] font-medium text-[#c7bdfc]">
            {hasReport ? 'Open the Report' : 'Write it'} <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
          </span>
        </button>
      </section>

      <CompatibilitySection insights={insights} />
    </div>
  )
}
