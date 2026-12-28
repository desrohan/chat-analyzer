import { useEffect, useMemo, useState } from 'react'
import {
  BarChart3,
  BookOpen,
  ChevronsUpDown,
  FileDown,
  LayoutGrid,
  Loader2,
  MessageCircleQuestion,
  Newspaper,
  Plus,
  Search,
} from 'lucide-react'
import type { ChatContext, Conversation, Platform } from '@/types'
import { computeAnalysis } from '@/lib/metrics'
import { computeInsights } from '@/lib/insights'
import { generatePdfReport } from '@/lib/pdf/report'
import { track } from '@/lib/analytics'
import type { NarrativeReport } from '@/lib/llm/schema'
import type { StatsTab } from '@/lib/findings'
import { askAvailable } from '@/lib/ask/client'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ReportSection } from '@/components/dashboard/ReportSection'
import { CommandMenu } from '@/components/dashboard/CommandMenu'
import { SummaryPage } from '@/components/dashboard/SummaryPage'
import { StatsPage } from '@/components/dashboard/StatsPage'
import { STATS_TABS } from '@/lib/statsTabs'
import { AvatarStack } from '@/components/dashboard/Avatar'
import { AskSection, type AskTurnState } from '@/components/dashboard/ask/AskSection'

const DAY = 86_400_000

type Page = 'summary' | 'ask' | 'report' | 'stats'

const PAGES: { id: Page; label: string; icon: typeof LayoutGrid }[] = [
  { id: 'summary', label: 'Summary', icon: LayoutGrid },
  { id: 'ask', label: 'Ask', icon: MessageCircleQuestion },
  { id: 'report', label: 'Report', icon: Newspaper },
  { id: 'stats', label: 'Stats', icon: BarChart3 },
]

type RangeKey = 'all' | '30' | '90' | '365'
const RANGE_LABELS: Record<RangeKey, string> = {
  all: 'All time',
  '365': 'Last year',
  '90': 'Last 90 days',
  '30': 'Last 30 days',
}

const PLATFORM_LABEL: Record<Platform, string> = {
  instagram: 'Instagram',
  whatsapp: 'WhatsApp',
  merged: 'Instagram + WhatsApp',
}

/** "#stats/words" → { page: 'stats', tab: 'words' } */
function readHash(): { page: Page; tab: StatsTab } {
  const [p, t] = window.location.hash.replace('#', '').split('/')
  const page = (PAGES.some((x) => x.id === p) ? p : 'summary') as Page
  const tab = (STATS_TABS.some((x) => x.id === t) ? t : 'activity') as StatsTab
  return { page, tab }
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
  const [menuOpen, setMenuOpen] = useState(false)
  // relationship type is session-wide: switching conversations keeps it
  const [chatContext, setChatContext] = useState<ChatContext>(initialContext)
  // per-conversation generated narrative; consent is session-wide
  const [reports, setReports] = useState<Record<string, NarrativeReport>>({})
  const [reportConsent, setReportConsent] = useState(false)
  // Ask: per-conversation threads, session-wide consent, hidden when the endpoint is off
  const [askThreads, setAskThreads] = useState<Record<string, AskTurnState[]>>({})
  const [askConsent, setAskConsent] = useState(false)
  const [askOn, setAskOn] = useState(false)

  /* page lives in the URL hash so Back and refresh behave */
  const [{ page, tab }, setNav] = useState(readHash)
  const go = (next: Page, nextTab: StatsTab = tab) => {
    const hash = next === 'stats' ? `#stats/${nextTab}` : `#${next}`
    if (window.location.hash !== hash) window.history.pushState(null, '', hash)
    setNav({ page: next, tab: nextTab })
    window.scrollTo({ top: 0 })
  }
  useEffect(() => {
    const on = () => setNav(readHash())
    window.addEventListener('popstate', on)
    return () => window.removeEventListener('popstate', on)
  }, [])

  useEffect(() => {
    let live = true
    void askAvailable().then((ok) => live && setAskOn(ok))
    return () => {
      live = false
    }
  }, [])

  // anything that starts a question (Summary card, ⌘K) brings you to Ask
  useEffect(() => {
    const on = () => {
      if (window.location.hash !== '#ask') window.history.pushState(null, '', '#ask')
      setNav((n) => ({ ...n, page: 'ask' }))
      window.scrollTo({ top: 0 })
    }
    window.addEventListener('ask:run', on)
    return () => window.removeEventListener('ask:run', on)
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

  const pages = PAGES.filter((p) => p.id !== 'ask' || askOn)
  const showRange = page === 'summary' || page === 'stats'

  const rangeControl = (
    <Select value={range} onValueChange={(v) => setRange(v as RangeKey)}>
      <SelectTrigger className="h-8 w-[124px] rounded-lg border-white/[0.08] bg-[#111113] text-[13px] text-[#d4d4d8]">
        <SelectValue />
      </SelectTrigger>
      <SelectContent className="border-white/[0.08] bg-[#18181b] text-[#fafafa]">
        {(Object.keys(RANGE_LABELS) as RangeKey[]).map((k) => (
          <SelectItem key={k} value={k}>
            {RANGE_LABELS[k]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )

  return (
    <div className="min-h-screen bg-[#09090b]">
      {/* app bar */}
      <header className="sticky top-0 z-20 border-b border-white/[0.07] bg-[#09090b]">
        <div className="mx-auto flex h-[52px] max-w-[1280px] items-center gap-3 px-4 sm:px-8">
          <button
            onClick={onReset}
            title="New analysis"
            aria-label="New analysis"
            className="group flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] text-[#a1a1aa] transition-colors hover:border-white/[0.16] hover:text-[#fafafa]"
          >
            <span className="h-2.5 w-2.5 rounded-[3px] bg-[#8b7cf5] group-hover:hidden" />
            <Plus className="hidden h-4 w-4 group-hover:block" strokeWidth={1.75} />
          </button>

          {/* chat switcher */}
          <Select value={convId} onValueChange={setConvId}>
            <SelectTrigger
              aria-label="Switch chat"
              className="h-9 min-w-0 max-w-[260px] gap-2 rounded-lg border-transparent bg-transparent px-2 text-[13.5px] font-medium text-[#fafafa] hover:bg-white/[0.04] [&>svg:last-child]:hidden"
            >
              <AvatarStack names={conv.participants} size={22} max={3} />
              <span className="truncate">{conv.title}</span>
              <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-[#71717a]" strokeWidth={1.75} />
            </SelectTrigger>
            <SelectContent className="border-white/[0.08] bg-[#18181b] text-[#fafafa]">
              {conversations.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  <span className="flex items-center gap-2">
                    <span className="truncate">{c.title}</span>
                    <span className="tnum text-xs text-[#71717a]">
                      {PLATFORM_LABEL[c.platform]} · {c.messages.length.toLocaleString()}
                    </span>
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <span className="hidden h-5 w-px bg-white/[0.08] md:block" />

          <nav className="hidden items-center gap-6 md:flex" aria-label="Pages">
            {pages.map((p) => (
              <button key={p.id} onClick={() => go(p.id)} data-active={page === p.id} className="tab">
                {p.label}
              </button>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-2">
            {showRange && <div className="hidden md:block">{rangeControl}</div>}
            <button
              onClick={() => setMenuOpen(true)}
              className="flex h-8 items-center gap-2 rounded-lg border border-white/[0.08] bg-[#111113] px-2.5 text-[13px] text-[#71717a] transition-colors hover:border-white/[0.16] hover:text-[#d4d4d8] lg:w-56"
              aria-label="Search or ask"
            >
              <Search className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span className="hidden lg:inline">{askOn ? 'Jump or ask anything' : 'Jump to anything'}</span>
              <span className="kbd ml-auto hidden lg:inline">⌘K</span>
            </button>
            <button
              onClick={exportPdf}
              disabled={exporting}
              title="Export PDF"
              aria-label="Export PDF"
              className="flex h-8 items-center gap-2 rounded-lg border border-white/[0.08] px-2.5 text-[13px] text-[#d4d4d8] transition-colors hover:border-white/[0.16] hover:text-[#fafafa] disabled:opacity-60"
            >
              {exporting ? <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} /> : <FileDown className="h-3.5 w-3.5" strokeWidth={1.75} />}
              <span className="hidden sm:inline">{exporting ? 'Building' : 'Export'}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1120px] px-4 pb-32 pt-10 sm:px-8 md:pb-24">
        {warnings.length > 0 && page === 'summary' && (
          <div className="mb-8 rounded-xl border border-[#b98a2e]/25 bg-[#b98a2e]/10 px-4 py-3 text-xs leading-relaxed text-[#e8c98a]">
            {warnings.map((w, i) => (
              <p key={i}>{w}</p>
            ))}
          </div>
        )}

        {page === 'summary' && (
          <SummaryPage
            conv={conv}
            a={analysis}
            insights={insights}
            rangeLabel={RANGE_LABELS[range]}
            askOn={askOn}
            hasReport={narrative != null}
            onOpenStats={(t) => go('stats', t)}
            onOpenReport={() => go('report')}
          />
        )}

        {/* Ask stays mounted so reading continues and the thread survives page switches */}
        {askOn && (
          <div hidden={page !== 'ask'}>
            <AskSection
              conv={conv}
              chatContext={chatContext}
              turns={askThreads[conv.id] ?? []}
              onTurns={(fn) => setAskThreads((m) => ({ ...m, [conv.id]: fn(m[conv.id] ?? []) }))}
              consent={askConsent}
              onConsent={() => setAskConsent(true)}
            />
          </div>
        )}

        {page === 'report' && (
          <div>
            <div className="mb-8">
              <h1 className="display text-[32px] leading-tight text-[#fafafa]">Report</h1>
              <p className="mt-1.5 max-w-[62ch] text-[14px] text-[#8b8b94]">
                An AI-written story of this chat: the moments that mattered, the patterns nobody says out loud, and a verdict.
              </p>
            </div>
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
          </div>
        )}

        {page === 'stats' && <StatsPage a={analysis} tab={tab} onTab={(t) => go('stats', t)} rangeControl={rangeControl} />}
      </main>

      {/* phone: bottom tab bar */}
      <nav
        aria-label="Pages"
        className="fixed inset-x-0 bottom-0 z-20 flex border-t border-white/[0.08] bg-[#09090b] pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {pages.map((p) => (
          <button key={p.id} onClick={() => go(p.id)} data-active={page === p.id} className="bottom-tab">
            <p.icon className="h-[18px] w-[18px]" strokeWidth={1.75} />
            {p.label}
          </button>
        ))}
      </nav>

      <CommandMenu
        open={menuOpen}
        onOpenChange={setMenuOpen}
        nav={[
          ...pages.map((p) => ({ id: p.id, label: p.label, icon: p.icon, go: () => go(p.id) })),
          ...STATS_TABS.map((t) => ({ id: `stats-${t.id}`, label: `Stats: ${t.label}`, icon: t.icon, go: () => go('stats', t.id) })),
        ]}
        conversations={conversations}
        currentId={conv.id}
        askOn={askOn}
        onConversation={setConvId}
        onExport={() => void exportPdf()}
        onReset={onReset}
        onGuide={onOpenGuide}
      />
      <button onClick={onOpenGuide} className="sr-only">
        <BookOpen /> Export guide
      </button>
    </div>
  )
}
