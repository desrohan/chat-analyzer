import { useEffect, useMemo, useState } from 'react'
import {
  Activity,
  ArrowLeft,
  BarChart3,
  BookOpen,
  FileDown,
  Flame,
  Ghost,
  HeartPulse,
  LayoutDashboard,
  Link2,
  Loader2,
  MessageCircleQuestion,
  MessageSquareText,
  Newspaper,
  Scale,
  Smile,
} from 'lucide-react'
import type { ChatContext, Conversation, Platform } from '@/types'
import { computeAnalysis } from '@/lib/metrics'
import { computeInsights } from '@/lib/insights'
import { generatePdfReport } from '@/lib/pdf/report'
import { track } from '@/lib/analytics'
import type { NarrativeReport } from '@/lib/llm/schema'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { CompatibilitySection } from '@/components/dashboard/Compatibility'
import { ReportSection } from '@/components/dashboard/ReportSection'
import { AskSection, type AskTurnState } from '@/components/dashboard/ask/AskSection'
import { askAvailable } from '@/lib/ask/client'
import {
  ActivitySection,
  EmojisSection,
  EngagementSection,
  InsightsSection,
  LinksSection,
  OverviewSection,
  RatiosSection,
  SentimentSection,
  StreaksSection,
  WordsSection,
} from '@/components/dashboard/sections'

const DAY = 86_400_000

const NAV = [
  {
    group: null,
    items: [
      { id: 'report', label: 'The Report', icon: Newspaper },
      { id: 'ask', label: 'Ask your chat', icon: MessageCircleQuestion },
      { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    ],
  },
  {
    group: 'Connection',
    items: [{ id: 'compatibility', label: 'Compatibility', icon: HeartPulse }],
  },
  {
    group: 'Statistics',
    items: [
      { id: 'ratios', label: 'Ratios', icon: Scale },
      { id: 'streaks', label: 'Streaks', icon: Flame },
      { id: 'activity', label: 'Activity', icon: Activity },
    ],
  },
  {
    group: 'Contents',
    items: [
      { id: 'words', label: 'Word clouds', icon: MessageSquareText },
      { id: 'emojis', label: 'Emojis', icon: Smile },
      { id: 'links', label: 'Links', icon: Link2 },
    ],
  },
  {
    group: 'Behaviour',
    items: [
      { id: 'engagement', label: 'Engagement', icon: BarChart3 },
      { id: 'sentiment', label: 'Sentiment', icon: HeartPulse },
      { id: 'insights', label: 'Late night & ghost', icon: Ghost },
    ],
  },
]

type RangeKey = 'all' | '30' | '90' | '365'
const RANGE_LABELS: Record<RangeKey, string> = {
  all: 'All time',
  '365': 'Last year',
  '90': 'Last 90 days',
  '30': 'Last 30 days',
}

const PLATFORM_BADGE: Record<Platform, string> = {
  instagram: 'IG',
  whatsapp: 'WA',
  merged: 'IG+WA',
}

export default function Dashboard({
  conversations,
  warnings,
  initialContext,
  onReset,
  onOpenGuide,
}: {
  conversations: Conversation[]
  warnings: string[]
  initialContext: ChatContext
  onReset: () => void
  onOpenGuide: () => void
}) {
  const [convId, setConvId] = useState(conversations[0].id)
  const [range, setRange] = useState<RangeKey>('all')
  const [exporting, setExporting] = useState(false)
  // relationship type is session-wide: switching conversations keeps it
  const [chatContext, setChatContext] = useState<ChatContext>(initialContext)
  // per-conversation generated narrative; consent is session-wide
  const [reports, setReports] = useState<Record<string, NarrativeReport>>({})
  const [reportConsent, setReportConsent] = useState(false)
  // Ask: per-conversation threads, session-wide consent, hidden when the endpoint is off
  const [askThreads, setAskThreads] = useState<Record<string, AskTurnState[]>>({})
  const [askConsent, setAskConsent] = useState(false)
  const [askOn, setAskOn] = useState(false)
  useEffect(() => {
    let live = true
    void askAvailable().then((ok) => live && setAskOn(ok))
    return () => {
      live = false
    }
  }, [])

  const conv = conversations.find((c) => c.id === convId) ?? conversations[0]
  const narrative = reports[conv.id] ?? null

  const filtered = useMemo(() => {
    if (range === 'all' || conv.messages.length === 0) return conv.messages
    const cutoff = conv.messages[conv.messages.length - 1].timestamp - Number(range) * DAY
    return conv.messages.filter((m) => m.timestamp >= cutoff)
  }, [conv, range])

  const analysis = useMemo(() => computeAnalysis(filtered), [filtered])
  const insights = useMemo(() => computeInsights(analysis), [analysis])
  const people = analysis.people.map((p) => p.name)

  async function exportPdf() {
    setExporting(true)
    try {
      // let the button paint its loading state before the synchronous build
      await new Promise((res) => setTimeout(res, 50))
      generatePdfReport({
        a: analysis,
        insights,
        conversationTitle: conv.title,
        platform: conv.platform,
        rangeLabel: RANGE_LABELS[range],
        narrative: narrative ?? undefined,
      })
      track('pdf_downloaded', { platform: conv.platform, has_narrative: narrative != null })
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="grain flex min-h-screen">
      {/* sidebar */}
      <aside className="sticky top-0 z-10 hidden h-screen w-60 shrink-0 flex-col border-r border-white/[0.07] bg-[#0e0e13] px-4 py-6 lg:flex">
        <div className="mb-8 flex items-center gap-2 px-1">
          <span className="h-2.5 w-2.5 rounded-sm bg-[#8b7cf5]" />
          <span className="text-sm font-bold tracking-tight text-[#f2f2f5]">Chat Analyzer</span>
        </div>
        <nav className="flex-1 space-y-6 overflow-y-auto">
          {NAV.map((g, gi) => (
            <div key={gi}>
              {g.group && (
                <p className="mb-1.5 px-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#4a4a55]">
                  {g.group}
                </p>
              )}
              <div className="space-y-0.5">
                {g.items.filter((item) => item.id !== 'ask' || askOn).map((item) => (
                  <a key={item.id} href={`#${item.id}`} className="nav-link">
                    <item.icon className="h-3.5 w-3.5" strokeWidth={1.75} />
                    {item.label}
                  </a>
                ))}
              </div>
            </div>
          ))}
        </nav>
        <button onClick={onOpenGuide} className="nav-link mt-4">
          <BookOpen className="h-3.5 w-3.5" strokeWidth={1.75} /> Export guide
        </button>
      </aside>

      {/* main */}
      <main className="min-w-0 flex-1 px-4 py-6 sm:px-8">
        {/* top bar */}
        <div className="sticky top-0 z-10 -mx-4 mb-8 border-b border-white/[0.07] bg-[#0b0b0f]/95 px-4 py-3 sm:-mx-8 sm:px-8">
          <div className="flex flex-wrap items-center gap-2.5">
            <button onClick={onReset} className="btn btn-secondary !px-3 !py-2 text-xs">
              <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} /> New analysis
            </button>
            <Select value={convId} onValueChange={setConvId}>
              <SelectTrigger className="h-9 w-56 rounded-[10px] border-white/[0.09] bg-[#17171f] text-sm text-[#f2f2f5]">
                <SelectValue placeholder="Pick a conversation" />
              </SelectTrigger>
              <SelectContent className="border-white/[0.09] bg-[#17171f] text-[#f2f2f5]">
                {conversations.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    <span className="flex items-center gap-2">
                      <span>{c.title} ({c.messages.length.toLocaleString()})</span>
                      <span className="rounded-full bg-white/[0.08] px-1.5 py-px text-[9px] font-medium uppercase tracking-wide text-[#a1a1ab]">
                        {PLATFORM_BADGE[c.platform]}
                      </span>
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={range} onValueChange={(v) => setRange(v as RangeKey)}>
              <SelectTrigger className="h-9 w-36 rounded-[10px] border-white/[0.09] bg-[#17171f] text-sm text-[#f2f2f5]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="border-white/[0.09] bg-[#17171f] text-[#f2f2f5]">
                {(Object.keys(RANGE_LABELS) as RangeKey[]).map((k) => (
                  <SelectItem key={k} value={k}>{RANGE_LABELS[k]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <button
              onClick={exportPdf}
              disabled={exporting}
              className="btn btn-primary ml-auto !px-3.5 !py-2 text-xs disabled:opacity-60"
            >
              {exporting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} />
              ) : (
                <FileDown className="h-3.5 w-3.5" strokeWidth={1.75} />
              )}
              {exporting ? 'Building report…' : 'Export PDF'}
            </button>
          </div>
        </div>

        {warnings.length > 0 && (
          <div className="mb-6 rounded-xl border border-[#b98a2e]/25 bg-[#b98a2e]/10 px-4 py-3 text-xs leading-relaxed text-[#e8c98a]">
            {warnings.map((w, i) => (
              <p key={i}>{w}</p>
            ))}
          </div>
        )}

        <div className="space-y-14 pb-24">
          <ReportSection
            key={conv.id}
            conv={conv}
            analysis={analysis}
            insights={insights}
            chatContext={chatContext}
            onChatContextChange={setChatContext}
            report={narrative}
            onReport={(r) => setReports((m) => ({ ...m, [conv.id]: r }))}
            consent={reportConsent}
            onConsent={() => setReportConsent(true)}
          />
          {askOn && (
            <AskSection
              conv={conv}
              chatContext={chatContext}
              turns={askThreads[conv.id] ?? []}
              onTurns={(fn) => setAskThreads((m) => ({ ...m, [conv.id]: fn(m[conv.id] ?? []) }))}
              consent={askConsent}
              onConsent={() => setAskConsent(true)}
            />
          )}
          <OverviewSection a={analysis} />
          <CompatibilitySection insights={insights} />
          <RatiosSection a={analysis} />
          <StreaksSection a={analysis} />
          <ActivitySection a={analysis} people={people} />
          <WordsSection a={analysis} />
          <EmojisSection a={analysis} />
          <LinksSection a={analysis} />
          <EngagementSection a={analysis} people={people} />
          <SentimentSection a={analysis} people={people} />
          <InsightsSection a={analysis} />
        </div>
      </main>
    </div>
  )
}
