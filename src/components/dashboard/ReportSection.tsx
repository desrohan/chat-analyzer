import { useEffect, useMemo, useRef, useState } from 'react'
import { Loader2, RefreshCw, Sparkles } from 'lucide-react'
import type { ChatContext, Conversation } from '@/types'
import type { Analysis } from '@/lib/metrics'
import type { RelationshipInsights } from '@/lib/insights'
import { buildReportPayload } from '@/lib/llm/payload'
import { NarrativeReportError, generateNarrativeReport } from '@/lib/llm/client'
import type { NarrativeReport, NarrativeSection } from '@/lib/llm/schema'
import { CONTEXT_OPTIONS } from '@/lib/chatContext'
import { track } from '@/lib/analytics'
import { personColor } from '@/components/dashboard/cards'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

const LOADING_LINES = [
  'Reading the receipts',
  'Cross-examining the evidence…',
  'Timing the replies…',
  'Decoding the dialect…',
  'Consulting the group chat…',
  'Writing the verdict',
]

/** Render the LLM's inline emphasis — **bold**, *italic*, or <b> — as real markup. */
export function RichText({ text }: { text: string }) {
  const parts = useMemo(() => text.split(/(\*\*[^*]+\*\*|\*[^*\n]+\*|<b>.*?<\/b>)/g), [text])
  return (
    <>
      {parts.map((p, i) => {
        if (p.startsWith('**') && p.endsWith('**') && p.length > 4)
          return (
            <b key={i} className="font-semibold text-[#f2f2f5]">
              {p.slice(2, -2)}
            </b>
          )
        if (p.startsWith('*') && p.endsWith('*') && p.length > 2)
          return (
            <em key={i} className="serif-display text-[#e4e4ea]">
              {p.slice(1, -1)}
            </em>
          )
        if (p.startsWith('<b>') && p.endsWith('</b>'))
          return (
            <b key={i} className="font-semibold text-[#f2f2f5]">
              {p.slice(3, -4)}
            </b>
          )
        return <span key={i}>{p}</span>
      })}
    </>
  )
}

export function QuoteBubble({
  sender,
  text,
  timestamp,
  people,
}: {
  sender: string
  text: string
  timestamp?: number
  people: string[]
}) {
  const color = personColor(Math.max(0, people.indexOf(sender)))
  return (
    <div
      className="max-w-[85%] rounded-xl rounded-bl-sm border border-white/[0.07] bg-[#17171f] px-3.5 py-2.5"
      style={{ borderLeft: `3px solid ${color}` }}
    >
      <p className="text-[11px] font-semibold" style={{ color }}>
        {sender}
        {timestamp != null && (
          <span className="ml-2 font-normal text-[#4a4a55]">
            {new Date(timestamp).toLocaleString('en-US', {
              month: 'short',
              day: 'numeric',
              hour: 'numeric',
              minute: '2-digit',
            })}
          </span>
        )}
      </p>
      <p className="mt-0.5 text-sm leading-relaxed text-[#d4d4dc]">{text}</p>
    </div>
  )
}

function NarrativeSectionView({ section, people }: { section: NarrativeSection; people: string[] }) {
  return (
    <div className="pt-10">
      <div className="flex flex-col items-center gap-3 text-center">
        <span className="flex h-11 w-11 items-center justify-center rounded-full border border-white/[0.09] bg-[#17171f] text-lg">
          {section.glyph}
        </span>
        <h3 className="serif-display max-w-lg text-balance text-2xl font-semibold leading-snug text-[#f2f2f5] sm:text-[28px]">
          {section.title}
        </h3>
        <div className="ornament-rule">
          <span className="ornament-diamond" />
        </div>
      </div>

      <div className="mt-6 space-y-4">
        {section.paragraphs.map((p, i) => (
          <p key={i} className="text-[15px] leading-[1.75] text-[#c9c9d1]">
            <RichText text={p} />
          </p>
        ))}

        {section.items && section.items.length > 0 && (
          <ul className="space-y-3.5 border-l-0 pt-1">
            {section.items.map((it, i) => (
              <li key={i} className="text-[15px] leading-[1.7] text-[#c9c9d1]">
                <span className="serif-display font-semibold italic text-[#f2f2f5]">“{it.term}”</span>
                <span className="text-[#8a8a94]"> — </span>
                <RichText text={it.definition} />
              </li>
            ))}
          </ul>
        )}

        {section.quotes && section.quotes.length > 0 && (
          <div className="space-y-2.5 py-2 pl-2">
            {section.quotes.map((q, i) => (
              <QuoteBubble key={i} sender={q.sender} text={q.text} timestamp={q.timestamp} people={people} />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

function ReportBody({ report, people }: { report: NarrativeReport; people: string[] }) {
  return (
    <div className="rise-in mx-auto max-w-2xl">
      <div className="border-b border-white/[0.07] pb-10 pt-4 text-center">
        <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#4a4a55]">
          The full story, as told by the data
        </p>
        <h2 className="serif-display mt-4 text-balance text-3xl font-bold leading-[1.15] text-[#f2f2f5] sm:text-4xl">
          {report.headline}
        </h2>
        <p className="mx-auto mt-3 max-w-xl text-pretty text-sm leading-relaxed text-[#a1a1ab]">
          {report.subhead}
        </p>
      </div>

      {report.sections.map((s) => (
        <NarrativeSectionView key={s.key} section={s} people={people} />
      ))}

      <p className="serif-display mt-12 border-t border-white/[0.07] pt-6 text-center text-sm italic text-[#8a8a94]">
        {report.signoff}
      </p>
    </div>
  )
}

export function ReportSection({
  conv,
  analysis,
  insights,
  chatContext,
  onChatContextChange,
  report,
  onReport,
  consent,
  onConsent,
}: {
  conv: Conversation
  analysis: Analysis
  insights: RelationshipInsights
  chatContext: ChatContext
  onChatContextChange: (ctx: ChatContext) => void
  report: NarrativeReport | null
  onReport: (r: NarrativeReport) => void
  consent: boolean
  onConsent: () => void
}) {
  const [phase, setPhase] = useState<'idle' | 'loading' | 'error'>('idle')
  const [errorKind, setErrorKind] = useState<string | null>(null)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [loadingLine, setLoadingLine] = useState(0)
  const runId = useRef(0)
  const people = analysis.people.map((p) => p.name)

  useEffect(() => {
    if (phase !== 'loading') return
    const t = setInterval(() => setLoadingLine((i) => (i + 1) % LOADING_LINES.length), 2200)
    return () => clearInterval(t)
  }, [phase])

  async function generate() {
    const id = ++runId.current
    setPhase('loading')
    setErrorKind(null)
    try {
      const payload = buildReportPayload(conv, analysis, insights, chatContext)
      const result = await generateNarrativeReport(payload)
      if (runId.current !== id) return
      onReport(result)
      setPhase('idle')
      track('report_generated', { chat_context: chatContext })
    } catch (e) {
      if (runId.current !== id) return
      const kind = e instanceof NarrativeReportError ? e.kind : 'failed'
      setErrorKind(kind)
      setPhase('error')
      track('report_failed', { chat_context: chatContext, kind })
    }
  }

  function handleGenerateClick() {
    if (consent) void generate()
    else setConfirmOpen(true)
  }

  // Endpoint has no key on this deployment — hide the whole feature.
  if (phase === 'error' && errorKind === 'not_configured') return null

  return (
    <section id="report" className="rise-in scroll-mt-24">
      {report ? (
        <div className="surface rounded-2xl px-5 py-10 sm:px-10">
          <ReportBody report={report} people={people} />
          <div className="mt-10 flex justify-center">
            <button
              onClick={handleGenerateClick}
              disabled={phase === 'loading'}
              className="btn btn-secondary !px-3.5 !py-2 text-xs disabled:opacity-60"
            >
              {phase === 'loading' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} />
              )}
              Regenerate
            </button>
          </div>
        </div>
      ) : (
        <div className="panel-grid md:grid-cols-[1.4fr_1fr]">
          <div className="p-6 sm:p-8">
            <p className="flex items-center gap-2 text-[12.5px] font-medium text-[#a1a1ab]">
              <Sparkles className="h-3.5 w-3.5 text-[#8b7cf5]" strokeWidth={1.75} /> AI narrative
            </p>
            <h2 className="serif-display mt-3 text-balance text-[34px] font-semibold leading-[1.1] tracking-[-0.01em] text-[#f2f2f5]">
              The Report
            </h2>
            <p className="mt-3 max-w-md text-pretty text-sm leading-relaxed text-[#a1a1ab]">
              An AI reads your metrics plus a sample of the actual messages and writes the story behind them: the
              diagnosis, the historical moments, the rivalries, the unsaid, and a verdict.
            </p>
            <ul className="mt-5 grid max-w-md grid-cols-2 gap-x-6 gap-y-1.5 text-[13px] text-[#80808b]">
              {['The diagnosis', 'Historical moments', 'Rivalries', 'The unsaid', 'Hard truths', 'The verdict'].map((t) => (
                <li key={t} className="flex items-center gap-2">
                  <span className="h-1 w-1 rounded-full bg-[#4a4a55]" />
                  {t}
                </li>
              ))}
            </ul>
          </div>

          <div className="flex flex-col justify-center gap-3 bg-[#0f0f14] p-6 sm:p-8">
            <label className="text-[12.5px] font-medium text-[#a1a1ab]">Relationship type</label>
            <Select value={chatContext} onValueChange={(v) => onChatContextChange(v as ChatContext)}>
              <SelectTrigger className="h-10 w-full rounded-[10px] border-white/[0.09] bg-[#17171f] text-sm text-[#f2f2f5]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="border-white/[0.09] bg-[#17171f] text-[#f2f2f5]">
                {CONTEXT_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {phase === 'loading' ? (
              <div className="btn btn-primary pointer-events-none justify-center">
                <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />
                <span key={loadingLine} className="line-swap">{LOADING_LINES[loadingLine]}</span>
              </div>
            ) : (
              <button onClick={handleGenerateClick} className="btn btn-primary justify-center">
                <Sparkles className="h-4 w-4" strokeWidth={1.75} /> Generate the full story
              </button>
            )}

            {phase === 'error' && (
              <p className="text-xs leading-relaxed text-[#f0a8a8]">
                {errorKind === 'rate_limited'
                  ? 'Too many reports in a row. Wait a minute and try again.'
                  : errorKind === 'offline'
                    ? 'Could not reach the report server. Check your connection.'
                    : 'The report could not be generated this time. Try again.'}
              </p>
            )}

            <p className="text-[11px] leading-relaxed text-[#4a4a55]">
              Sends your computed stats and sampled message excerpts to our server. Nothing is stored. Everything else
              on this page stays on your device.
            </p>
          </div>
        </div>
      )}

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent className="border-white/[0.09] bg-[#121218] text-[#f2f2f5]">
          <AlertDialogHeader>
            <AlertDialogTitle>Send excerpts to the AI?</AlertDialogTitle>
            <AlertDialogDescription className="leading-relaxed text-[#a1a1ab]">
              To write the narrative, we send your computed stats and a sample of real messages
              (busiest day, late-night runs, signature phrases; a few hundred messages at most) to
              our server, which forwards them to the AI provider.{' '}
              <b className="text-[#d4d4dc]">Nothing is stored or logged.</b> Every other chart on
              this page stays computed on your device.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="btn btn-secondary border-white/[0.09]">
              Not now
            </AlertDialogCancel>
            <AlertDialogAction
              className="btn btn-primary"
              onClick={() => {
                onConsent()
                void generate()
              }}
            >
              Send and write my report
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  )
}
