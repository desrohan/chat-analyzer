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
      <div className="mb-10">
        <h1 className="display text-[32px] leading-tight text-[#fafafa]">Stats</h1>
        <p className="mt-1.5 text-[14px] text-[#8b8b94]">Every number behind the summary, one topic at a time.</p>
      </div>

      {/* topic switcher: sticks under the app bar */}
      <div className="sticky top-[53px] z-10 -mx-4 mb-10 border-b border-white/[0.07] bg-[#09090b] px-4 sm:-mx-8 sm:px-8">
        <div className="flex items-center gap-4">
          <div className="no-scrollbar flex flex-1 gap-1 overflow-x-auto py-2.5">
            {STATS_TABS.map((t) => (
              <button
                key={t.id}
                onClick={() => {
                  onTab(t.id)
                  window.scrollTo({ top: 0 })
                }}
                data-on={tab === t.id}
                className="stats-tab"
              >
                <t.icon className="h-3.5 w-3.5" strokeWidth={1.75} />
                {t.label}
              </button>
            ))}
          </div>
          <div className="shrink-0 md:hidden">{rangeControl}</div>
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
