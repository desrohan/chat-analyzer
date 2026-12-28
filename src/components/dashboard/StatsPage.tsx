import type { Analysis } from '@/lib/metrics'
import type { StatsTab } from '@/lib/findings'
import { STATS_TABS } from '@/lib/statsTabs'
import {
  ActivitySection,
  EmojisSection,
  EngagementSection,
  InsightsSection,
  LinksSection,
  RatiosSection,
  SentimentSection,
  StreaksSection,
  WordsSection,
} from '@/components/dashboard/sections'


export function StatsPage({
  a,
  tab,
  onTab,
  rangeControl,
}: {
  a: Analysis
  tab: StatsTab
  onTab: (t: StatsTab) => void
  rangeControl: React.ReactNode
}) {
  const people = a.people.map((p) => p.name)
  return (
    <div>
      <div className="mb-8 flex items-start justify-between gap-4">
        <div>
          <h1 className="display text-[32px] leading-tight text-[#fafafa]">Stats</h1>
          <p className="mt-1.5 text-[14px] text-[#8b8b94]">Every number behind the summary, one topic at a time.</p>
        </div>
        {/* on phones the range lives here; on larger screens it is in the app bar */}
        <div className="shrink-0 pt-1 md:hidden">{rangeControl}</div>
      </div>

      {/* topic switcher: four equal columns on phones (always fits), a row of pills above that */}
      <div className="sticky top-[53px] z-10 -mx-4 mb-10 border-b border-white/[0.07] bg-[#09090b] px-4 py-2 sm:-mx-8 sm:px-8">
        <div role="tablist" aria-label="Stats topics" className="grid grid-cols-4 gap-1 md:flex md:gap-1">
          {STATS_TABS.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => {
                onTab(t.id)
                window.scrollTo({ top: 0 })
              }}
              data-on={tab === t.id}
              className="stats-tab"
            >
              <t.icon className="h-4 w-4 md:h-3.5 md:w-3.5" strokeWidth={1.75} />
              <span className="md:hidden">{t.short}</span>
              <span className="hidden md:inline">{t.label}</span>
            </button>
          ))}
        </div>
      </div>

      <div key={tab} className="rise-in space-y-16">
        {tab === 'activity' && (
          <>
            <ActivitySection a={a} people={people} />
            <StreaksSection a={a} />
          </>
        )}
        {tab === 'replies' && (
          <>
            <EngagementSection a={a} people={people} />
            <RatiosSection a={a} />
          </>
        )}
        {tab === 'words' && (
          <>
            <WordsSection a={a} />
            <EmojisSection a={a} />
            <LinksSection a={a} />
          </>
        )}
        {tab === 'mood' && (
          <>
            <SentimentSection a={a} people={people} />
            <InsightsSection a={a} />
          </>
        )}
      </div>
    </div>
  )
}
