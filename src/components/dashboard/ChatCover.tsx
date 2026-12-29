import type { Conversation, Platform } from '@/types'
import type { Analysis } from '@/lib/metrics'
import { fmtNum, StatCard } from '@/components/dashboard/cards'
import { AvatarStack } from '@/components/dashboard/Avatar'
import { CountUp } from '@/components/CountUp'
import { MessageText } from '@/components/MessageText'

const PLATFORM: Record<Platform, string> = {
  instagram: 'Instagram',
  whatsapp: 'WhatsApp',
  merged: 'Instagram + WhatsApp',
}

function monthYear(ts: number) {
  return new Date(ts).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
}

/** One plain sentence that sums the chat up, built only from computed numbers. */
function summary(a: Analysis): string {
  if (a.totalMessages === 0) return 'No messages in this range.'
  const parts = [
    `${fmtNum(a.totalMessages)} messages over ${fmtNum(a.totalDays)} days, about ${Math.round(a.messagesPerDay)} a day.`,
  ]
  if (a.people.length === 2) {
    const [x, y] = a.people
    const total = x.initiations + y.initiations
    if (total > 0) {
      const lead = x.initiations >= y.initiations ? x : y
      const pct = Math.round((lead.initiations / total) * 100)
      parts.push(
        pct >= 55
          ? `${lead.name} ${lead.name === 'You' ? 'start' : 'starts'} ${pct}% of conversations.`
          : 'Both of you start conversations about equally.',
      )
    }
  }
  if (a.momentum) {
    parts.push(
      a.momentum.label === 'Growing'
        ? 'Lately it has been picking up.'
        : a.momentum.label === 'Fading'
          ? 'Lately it has gone quieter.'
          : 'Lately the pace has held steady.',
    )
  }
  return parts.join(' ')
}

export function ChatCover({
  conv,
  a,
  rangeLabel,
  children,
}: {
  conv: Conversation
  a: Analysis
  rangeLabel: string
  /** rendered between the summary sentence and the key numbers (the Ask card) */
  children?: React.ReactNode
}) {
  const msgs = conv.messages
  const names = a.people.map((p) => p.name)
  const span = msgs.length ? `${monthYear(msgs[0].timestamp)} to ${monthYear(msgs[msgs.length - 1].timestamp)}` : ''

  return (
    <section id="overview" className="rise-in scroll-mt-24 space-y-6">
      <div>
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-[#80808b]">
          <span className="text-[#a1a1ab]">{PLATFORM[conv.platform]}</span>
          <span className="text-[#34343a]">/</span>
          <span>{span}</span>
          <span className="text-[#34343a]">/</span>
          <span>{rangeLabel}</span>
        </p>
        <h1 className="display mt-3 text-balance text-[34px] leading-[1.05] text-[#fafafa] sm:text-[44px]">
          {conv.title}
        </h1>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <AvatarStack names={names} size={30} />
          <span className="text-sm text-[#a1a1ab]">
            {names.length <= 3 ? names.join(', ') : `${names.slice(0, 3).join(', ')} and ${names.length - 3} more`}
          </span>
        </div>
        <p className="mt-5 max-w-[62ch] text-pretty text-[17px] leading-relaxed text-[#c9c9d1]">{summary(a)}</p>
      </div>

      {children}

      <div className="panel-grid grid-cols-2 lg:grid-cols-4">
        <StatCard label="Messages" value={fmtNum(a.totalMessages)} sub={`${a.messagesPerDay} per day on average`} />
        <StatCard
          label="Longest streak"
          value={a.streaks.longest ? `${a.streaks.longest.days} days` : '—'}
          sub={a.streaks.current > 0 ? `Current streak: ${a.streaks.current} days` : 'No active streak right now'}
          accent="#e8b44f"
        />
        <StatCard
          label="Momentum"
          value={a.momentum?.label ?? '—'}
          sub={
            a.momentum
              ? `${a.momentum.pctChange >= 0 ? '+' : ''}${a.momentum.pctChange}% vs the previous 30 days`
              : 'Not enough data to compare yet'
          }
          accent={a.momentum?.label === 'Growing' ? '#4ade80' : a.momentum?.label === 'Fading' ? '#f87171' : '#8b7cf5'}
        />
        <StatCard
          label="Engagement match"
          value={a.matchScore != null ? `${a.matchScore}%` : '—'}
          sub="How balanced reply speed, initiations and double texts are"
          accent="#8b7cf5"
        />
      </div>

      <div className="panel-grid md:grid-cols-[1.3fr_1fr]">
        <div className="p-5 sm:p-6">
          <p className="card-label">Where it started</p>
          {a.firstMessage ? (
            <>
              <p className="display mt-3 line-clamp-3 text-[22px] leading-snug text-[#e4e4ea]">
                “{a.firstMessage.text ? <MessageText text={a.firstMessage.text} /> : 'Media message'}”
              </p>
              <p className="mt-3 text-xs text-[#63636e]">
                {a.firstMessage.sender},{' '}
                {new Date(a.firstMessage.timestamp).toLocaleDateString('en-US', {
                  month: 'long',
                  day: 'numeric',
                  year: 'numeric',
                })}
              </p>
            </>
          ) : (
            <p className="mt-2 text-sm text-[#63636e]">No messages in this range.</p>
          )}
        </div>
        <div className="p-5 sm:p-6">
          <p className="card-label">Busiest day ever</p>
          {a.busiestDay ? (
            <>
              <p className="tnum mt-3 text-[34px] font-semibold leading-none tracking-[-0.03em] text-[#f2f2f5]">
                <CountUp value={fmtNum(a.busiestDay.count)} />{' '}
                <span className="text-sm font-normal tracking-normal text-[#63636e]">messages</span>
              </p>
              <p className="mt-2 text-xs text-[#63636e]">
                {new Date(a.busiestDay.day).toLocaleDateString('en-US', {
                  weekday: 'long',
                  month: 'long',
                  day: 'numeric',
                  year: 'numeric',
                })}
              </p>
            </>
          ) : (
            <p className="mt-2 text-sm text-[#63636e]">—</p>
          )}
          {a.longestSession && (
            <p className="mt-4 border-t border-white/[0.06] pt-3 text-xs leading-relaxed text-[#63636e]">
              Longest marathon: <b className="font-medium text-[#a1a1ab]">{fmtNum(a.longestSession.messages)} messages</b>{' '}
              over {a.longestSession.hours} hours
            </p>
          )}
        </div>
      </div>
    </section>
  )
}
