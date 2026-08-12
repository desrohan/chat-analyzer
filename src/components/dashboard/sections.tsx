import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { Analysis } from '@/lib/metrics'
import { fmtDuration } from '@/lib/metrics'
import {
  Card,
  EmptyState,
  PersonDot,
  Section,
  StatCard,
  fmtNum,
  personColor,
  tooltipStyle,
} from '@/components/dashboard/cards'

const GRID = 'rgba(255,255,255,0.06)'

/* ------------------------------------------------------------------ */
/* Overview                                                            */
/* ------------------------------------------------------------------ */
export function OverviewSection({ a }: { a: Analysis }) {
  return (
    <Section
      id="overview"
      title="Overview"
      subtitle="The headline numbers for this conversation. Everything below digs into one slice of these."
    >
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Total messages" value={fmtNum(a.totalMessages)} sub={`${a.messagesPerDay} per day on average`} />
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
              ? `${a.momentum.pctChange >= 0 ? '+' : ''}${a.momentum.pctChange}% messages vs the previous 30 days`
              : 'Not enough data to compare months yet'
          }
          accent={
            a.momentum?.label === 'Growing'
              ? '#4ade80'
              : a.momentum?.label === 'Fading'
                ? '#f87171'
                : '#8b7cf5'
          }
        />
        <StatCard
          label="Engagement match"
          value={a.matchScore != null ? `${a.matchScore}%` : '—'}
          sub="How balanced reply speed, initiations and double texts are"
          accent="#8b7cf5"
        />
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <Card>
          <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#63636e]">First message</p>
          {a.firstMessage ? (
            <>
              <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-[#d4d4dc]">
                “{a.firstMessage.text ?? 'Media message'}”
              </p>
              <p className="mt-2 text-xs text-[#63636e]">
                {a.firstMessage.sender}, {new Date(a.firstMessage.timestamp).toLocaleDateString()}
              </p>
            </>
          ) : (
            <p className="mt-2 text-sm text-[#63636e]">No messages in this range.</p>
          )}
        </Card>
        <Card>
          <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#63636e]">Busiest day ever</p>
          {a.busiestDay ? (
            <>
              <p className="tnum mt-2 text-[28px] font-bold leading-none text-[#f2f2f5]">
                {fmtNum(a.busiestDay.count)} <span className="text-sm font-medium text-[#63636e]">messages</span>
              </p>
              <p className="mt-2 text-xs text-[#63636e]">{a.busiestDay.day}</p>
            </>
          ) : (
            <p className="mt-2 text-sm text-[#63636e]">—</p>
          )}
          {a.longestSession && (
            <p className="mt-3 border-t border-white/[0.07] pt-3 text-xs leading-relaxed text-[#63636e]">
              Longest marathon session: <b className="text-[#a1a1ab]">{fmtNum(a.longestSession.messages)} messages</b>{' '}
              over {a.longestSession.hours}h, {a.longestSession.start}
            </p>
          )}
        </Card>
      </div>
    </Section>
  )
}

/* ------------------------------------------------------------------ */
/* Ratios                                                              */
/* ------------------------------------------------------------------ */
export function RatiosSection({ a }: { a: Analysis }) {
  const data = a.people.map((p) => ({
    name: p.name,
    Messages: p.messages,
    Words: p.words,
    Media: p.media + p.voice,
    Links: p.links,
  }))
  return (
    <Section
      id="ratios"
      title="Ratios"
      subtitle="Who carries the conversation. Bars show total messages per person; the panels break that down into words, media and links."
    >
      <div className="grid gap-3 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={data} barGap={2}>
              <CartesianGrid strokeDasharray="3 3" stroke={GRID} vertical={false} />
              <XAxis dataKey="name" tickLine={false} axisLine={false} />
              <YAxis tickLine={false} axisLine={false} />
              <Tooltip {...tooltipStyle} />
              <Bar dataKey="Messages" radius={[6, 6, 0, 0]}>
                {data.map((_, i) => (
                  <Cell key={i} fill={personColor(i)} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </Card>
        <div className="grid grid-cols-2 gap-3 lg:col-span-2 lg:grid-cols-1">
          {a.people.map((p, i) => (
            <Card key={p.name} className="flex items-center justify-between">
              <div>
                <PersonDot name={p.name} color={personColor(i)} />
                <p className="mt-1.5 text-xs leading-relaxed text-[#63636e]">
                  {fmtNum(p.words)} words · avg {p.avgWordsPerMsg.toFixed(1)} words per message · {fmtNum(p.media + p.voice)} media · {p.links} links
                </p>
              </div>
              <p className="tnum text-xl font-bold" style={{ color: personColor(i) }}>
                {a.totalMessages ? Math.round((p.messages / a.totalMessages) * 100) : 0}%
              </p>
            </Card>
          ))}
        </div>
      </div>
    </Section>
  )
}

/* ------------------------------------------------------------------ */
/* Streaks                                                             */
/* ------------------------------------------------------------------ */
export function StreaksSection({ a }: { a: Analysis }) {
  return (
    <Section
      id="streaks"
      title="Streaks and dry spells"
      subtitle="A streak counts consecutive days with at least one message. Dry spells are the gaps between streaks, and who ended them."
    >
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Longest streak"
          value={a.streaks.longest ? `${a.streaks.longest.days} days` : '—'}
          sub={a.streaks.longest ? `${a.streaks.longest.start} to ${a.streaks.longest.end}` : undefined}
          accent="#e8b44f"
        />
        <StatCard
          label="Current streak"
          value={a.streaks.current > 0 ? `${a.streaks.current} days` : '0'}
          sub={a.streaks.current > 0 ? 'Still going' : 'Broken, send a message to restart it'}
          accent={a.streaks.current > 0 ? '#4ade80' : undefined}
        />
        <StatCard
          label="Longest silence"
          value={a.streaks.longestDry ? `${a.streaks.longestDry.days} days` : '—'}
          sub={
            a.streaks.longestDry
              ? `${a.streaks.longestDry.start} to ${a.streaks.longestDry.end}${a.streaks.longestDry.brokenBy ? `, broken by ${a.streaks.longestDry.brokenBy}` : ''}`
              : 'You have never gone quiet'
          }
          accent="#f87171"
        />
        <StatCard label="Active days" value={fmtNum(a.daily.length)} sub={`out of ${fmtNum(a.totalDays)} days in range`} />
      </div>
      {a.streaks.drySpells.length > 0 && (
        <Card>
          <p className="mb-3 text-[11px] font-medium uppercase tracking-[0.12em] text-[#63636e]">
            Longest silences, ranked
          </p>
          <div className="space-y-2">
            {a.streaks.drySpells.map((d, i) => (
              <div key={i} className="flex items-center justify-between rounded-lg bg-white/[0.04] px-3 py-2 text-xs">
                <span className="tnum text-[#a1a1ab]">{d.start} to {d.end}</span>
                <span className="text-[#63636e]">
                  <b className="font-semibold text-[#f87171]">{d.days} quiet days</b>
                  {d.brokenBy && <>, broken by <b className="font-medium text-[#d4d4dc]">{d.brokenBy}</b></>}
                </span>
              </div>
            ))}
          </div>
        </Card>
      )}
    </Section>
  )
}

/* ------------------------------------------------------------------ */
/* Activity                                                            */
/* ------------------------------------------------------------------ */
const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export function ActivitySection({ a, people }: { a: Analysis; people: string[] }) {
  const series =
    a.daily.length > 400
      ? a.daily.filter((_, i) => i % Math.ceil(a.daily.length / 400) === 0)
      : a.daily

  return (
    <Section
      id="activity"
      title="Activity"
      subtitle="When the conversation actually happens. The trend shows daily volume stacked per person; the heatmap maps hour against weekday."
    >
      <Card>
        <div className="mb-2 flex flex-wrap items-center gap-3">
          <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#63636e]">Message trends</p>
          <span className="flex gap-3">
            {people.map((n, i) => (
              <PersonDot key={n} name={n} color={personColor(i)} />
            ))}
          </span>
        </div>
        {series.length > 1 ? (
          <ResponsiveContainer width="100%" height={240}>
            <AreaChart data={series}>
              <defs>
                {people.map((_, i) => (
                  <linearGradient key={i} id={`grad-${i}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={personColor(i)} stopOpacity={0.45} />
                    <stop offset="100%" stopColor={personColor(i)} stopOpacity={0.03} />
                  </linearGradient>
                ))}
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke={GRID} vertical={false} />
              <XAxis dataKey="day" tickLine={false} axisLine={false} minTickGap={60} />
              <YAxis tickLine={false} axisLine={false} width={32} />
              <Tooltip {...tooltipStyle} />
              {people.map((n, i) => (
                <Area
                  key={n}
                  type="monotone"
                  dataKey={n}
                  stroke={personColor(i)}
                  fill={`url(#grad-${i})`}
                  strokeWidth={1.6}
                  stackId="1"
                />
              ))}
            </AreaChart>
          </ResponsiveContainer>
        ) : (
          <p className="py-8 text-center text-sm text-[#63636e]">Not enough days of data for a trend yet.</p>
        )}
      </Card>

      <Card>
        <p className="mb-3 text-[11px] font-medium uppercase tracking-[0.12em] text-[#63636e]">
          Hour by weekday heatmap <span className="ml-2 normal-case tracking-normal text-[#4a4a55]">(brighter means more messages)</span>
        </p>
        <div className="overflow-x-auto">
          <div className="min-w-[560px]">
            <div className="mb-1 grid" style={{ gridTemplateColumns: '40px repeat(24, 1fr)' }}>
              <span />
              {Array.from({ length: 24 }, (_, h) => (
                <span key={h} className="text-center text-[9px] text-[#4a4a55]">
                  {h % 3 === 0 ? h : ''}
                </span>
              ))}
            </div>
            {a.heatmap.map((row, dow) => (
              <div key={dow} className="mb-[3px] grid gap-[3px]" style={{ gridTemplateColumns: '40px repeat(24, 1fr)' }}>
                <span className="pr-2 text-right text-[10px] leading-4 text-[#63636e]">{DOW[dow]}</span>
                {row.map((v, h) => (
                  <div
                    key={h}
                    className="heat-cell h-4"
                    title={`${DOW[dow]} ${h}:00, ${v} messages`}
                    style={{
                      background: `rgba(139,124,245,${v === 0 ? 0.05 : 0.08 + (v / a.heatmapMax) * 0.85})`,
                    }}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
      </Card>
    </Section>
  )
}

/* ------------------------------------------------------------------ */
/* Words / Emojis / Links                                              */
/* ------------------------------------------------------------------ */
export function WordsSection({ a }: { a: Analysis }) {
  return (
    <Section
      id="words"
      title="Word clouds"
      subtitle="Each person's signature vocabulary. Bigger words are used more often; filler words like “the” and “lol” are filtered out."
    >
      <div className="grid gap-3 lg:grid-cols-2">
        {a.people.map((p, i) => (
          <Card key={p.name}>
            <p className="mb-3"><PersonDot name={p.name} color={personColor(i)} /></p>
            {p.topWords.length > 0 ? (
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1.5">
                {p.topWords.map((w) => {
                  const max = p.topWords[0].count
                  const size = 11 + Math.sqrt(w.count / max) * 20
                  return (
                    <span
                      key={w.word}
                      className="cloud-word"
                      title={`${w.count} times`}
                      style={{
                        fontSize: size,
                        color: personColor(i),
                        opacity: 0.45 + 0.55 * (w.count / max),
                      }}
                    >
                      {w.word}
                    </span>
                  )
                })}
              </div>
            ) : (
              <p className="py-6 text-center text-sm text-[#63636e]">Not enough text to build a cloud.</p>
            )}
          </Card>
        ))}
      </div>
    </Section>
  )
}

export function EmojisSection({ a }: { a: Analysis }) {
  return (
    <Section
      id="emojis"
      title="Emojis"
      subtitle="The emojis each person reaches for most, with usage counts. This is your data, not decoration."
    >
      <div className="grid gap-3 lg:grid-cols-2">
        {a.people.map((p, i) => (
          <Card key={p.name}>
            <p className="mb-3"><PersonDot name={p.name} color={personColor(i)} /></p>
            {p.topEmojis.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {p.topEmojis.map((e) => (
                  <span
                    key={e.emoji}
                    className="flex items-center gap-1.5 rounded-lg bg-white/[0.04] px-3 py-1.5 text-lg"
                    title={`${e.count} times`}
                  >
                    {e.emoji}
                    <span className="tnum text-[10px] text-[#63636e]">{e.count}</span>
                  </span>
                ))}
              </div>
            ) : (
              <p className="py-6 text-center text-sm text-[#63636e]">No emojis found in this range.</p>
            )}
          </Card>
        ))}
      </div>
    </Section>
  )
}

export function LinksSection({ a }: { a: Analysis }) {
  return (
    <Section
      id="links"
      title="Links"
      subtitle="Which sites you share most. Handy for finding that video or playlist you sent months ago."
    >
      {a.topLinks.length > 0 ? (
        <Card>
          <div className="space-y-2.5">
            {a.topLinks.map((l, i) => {
              const max = a.topLinks[0].count
              return (
                <div key={l.domain} className="flex items-center gap-3">
                  <span className="tnum w-6 text-right text-xs text-[#4a4a55]">{i + 1}</span>
                  <div className="flex-1">
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-[#d4d4dc]">{l.domain}</span>
                      <span className="tnum text-xs text-[#63636e]">{l.count}</span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
                      <div
                        className="h-full rounded-full bg-[#8b7cf5]"
                        style={{ width: `${(l.count / max) * 100}%` }}
                      />
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </Card>
      ) : (
        <EmptyState text="No links shared in this range." />
      )}
    </Section>
  )
}

/* ------------------------------------------------------------------ */
/* Engagement                                                          */
/* ------------------------------------------------------------------ */
export function EngagementSection({ a, people }: { a: Analysis; people: string[] }) {
  return (
    <Section
      id="engagement"
      title="Engagement"
      subtitle="Reply speed counts only real replies: the other person was away (5+ minutes) and answered within a day — rapid back-and-forth while you're both online is shown separately as live pace. Initiations count who speaks first after a long silence. A double text is messaging again before getting a reply."
    >
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {a.people.map((p, i) => (
          <StatCard
            key={`lat-${p.name}`}
            label={`${p.name} replies in`}
            value={p.medianReplyMs != null ? fmtDuration(p.medianReplyMs) : '—'}
            sub={
              p.medianLiveMs != null
                ? p.medianLiveMs < 60_000
                  ? 'Instant when you are both online'
                  : `~${fmtDuration(p.medianLiveMs)} when you are both online`
                : 'No live exchanges to measure'
            }
            accent={personColor(i)}
          />
        ))}
        {a.people.map((p, i) => (
          <StatCard
            key={`init-${p.name}`}
            label={`${p.name}, initiations`}
            value={fmtNum(p.initiations)}
            sub={`${p.initiations + (a.people.find((q) => q !== p)?.initiations ?? 0) > 0
              ? Math.round((p.initiations / (p.initiations + (a.people.find((q) => q !== p)?.initiations ?? 0))) * 100)
              : 0}% of conversations started`}
            accent={personColor(i)}
          />
        ))}
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <Card>
          <p className="mb-1 text-[11px] font-medium uppercase tracking-[0.12em] text-[#63636e]">
            Reply time trend
          </p>
          <p className="mb-2 text-xs text-[#4a4a55]">
            Median minutes per month, counting replies after the other person was away 5+ minutes. Rising lines mean slower replies.
          </p>
          {a.replyTrend.length > 1 ? (
            <ResponsiveContainer width="100%" height={220}>
              <LineChart data={a.replyTrend}>
                <CartesianGrid strokeDasharray="3 3" stroke={GRID} vertical={false} />
                <XAxis dataKey="month" tickLine={false} axisLine={false} />
                <YAxis tickLine={false} axisLine={false} width={34} />
                <Tooltip {...tooltipStyle} />
                {people.map((n, i) => (
                  <Line key={n} type="monotone" dataKey={n} stroke={personColor(i)} strokeWidth={2} dot={false} />
                ))}
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <p className="py-8 text-center text-sm text-[#63636e]">Not enough monthly data for a trend.</p>
          )}
        </Card>

        <Card>
          <p className="mb-1 text-[11px] font-medium uppercase tracking-[0.12em] text-[#63636e]">
            Double texts per month
          </p>
          <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1">
            {a.people.map((p, i) => (
              <p key={p.name} className="text-sm text-[#63636e]">
                <b className="tnum text-lg font-bold" style={{ color: personColor(i) }}>
                  {fmtNum(p.doubleTexts)}
                </b>{' '}
                total by {p.name}
              </p>
            ))}
          </div>
          {a.doubleTextTimeline.length > 1 ? (
            <ResponsiveContainer width="100%" height={180}>
              <BarChart data={a.doubleTextTimeline} barGap={1}>
                <CartesianGrid strokeDasharray="3 3" stroke={GRID} vertical={false} />
                <XAxis dataKey="month" tickLine={false} axisLine={false} />
                <YAxis tickLine={false} axisLine={false} width={30} />
                <Tooltip {...tooltipStyle} />
                {people.map((n, i) => (
                  <Bar key={n} dataKey={n} fill={personColor(i)} radius={[3, 3, 0, 0]} stackId="dt" />
                ))}
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <p className="py-6 text-center text-sm text-[#63636e]">Not enough monthly data for a timeline.</p>
          )}
        </Card>
      </div>

      {a.matchScore != null && (
        <Card className="flex flex-col items-center gap-2 py-8">
          <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#63636e]">Engagement match score</p>
          <p className="tnum text-6xl font-bold text-[#8b7cf5]">{a.matchScore}%</p>
          <p className="max-w-md text-center text-xs leading-relaxed text-[#63636e]">
            An average of three balances: reply speed, double texting and who starts conversations.
            100% means perfectly matched energy.
          </p>
        </Card>
      )}
    </Section>
  )
}

/* ------------------------------------------------------------------ */
/* Sentiment                                                           */
/* ------------------------------------------------------------------ */
export function SentimentSection({ a, people }: { a: Analysis; people: string[] }) {
  const wordData = a.sentimentWords.slice(0, 12).map((w) => ({
    name: `${w.word} (${w.person.split(' ')[0]})`,
    value: Math.round(w.count * w.intensity * 10) / 10,
    polarity: w.polarity,
  }))
  return (
    <Section
      id="sentiment"
      title="Sentiment"
      subtitle="Positivity is the share of emotional words that lean positive, from a fixed lexicon. Emoji are deliberately not scored — usage varies too much between people. Read it as a rough direction, not a diagnosis."
    >
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {a.people.map((p, i) => (
          <StatCard
            key={p.name}
            label={`${p.name}, positivity`}
            value={p.positivityPct != null ? `${p.positivityPct.toFixed(0)}%` : '—'}
            sub={`${fmtNum(p.compliments)} compliments · ${fmtNum(p.apologies)} apologies`}
            accent={personColor(i)}
          />
        ))}
        {a.people.slice(0, 2).map((p, i) => (
          <StatCard
            key={`q-${p.name}`}
            label={`${p.name}, questions asked`}
            value={fmtNum(p.questions)}
            sub="A proxy for conversational effort"
            accent={personColor(i)}
          />
        ))}
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <Card>
          <p className="mb-1 text-[11px] font-medium uppercase tracking-[0.12em] text-[#63636e]">
            Sentiment trend
          </p>
          <p className="mb-2 text-xs text-[#4a4a55]">Percent of emotional weight that is positive, per month.</p>
          {a.sentimentTrend.length > 1 ? (
            <ResponsiveContainer width="100%" height={220}>
              <LineChart data={a.sentimentTrend}>
                <CartesianGrid strokeDasharray="3 3" stroke={GRID} vertical={false} />
                <XAxis dataKey="month" tickLine={false} axisLine={false} />
                <YAxis tickLine={false} axisLine={false} width={30} domain={[0, 100]} />
                <Tooltip {...tooltipStyle} />
                {people.map((n, i) => (
                  <Line key={n} type="monotone" dataKey={n} stroke={personColor(i)} strokeWidth={2} dot={false} />
                ))}
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <p className="py-8 text-center text-sm text-[#63636e]">Not enough monthly data for a trend.</p>
          )}
        </Card>

        <Card>
          <p className="mb-1 text-[11px] font-medium uppercase tracking-[0.12em] text-[#63636e]">
            Signature sentiment words
          </p>
          <p className="mb-2 text-xs text-[#4a4a55]">How often a word appears, weighted by how emotional it is.</p>
          {wordData.length > 0 ? (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={wordData} layout="vertical" barCategoryGap={4}>
                <CartesianGrid strokeDasharray="3 3" stroke={GRID} horizontal={false} />
                <XAxis type="number" tickLine={false} axisLine={false} />
                <YAxis type="category" dataKey="name" tickLine={false} axisLine={false} width={110} />
                <Tooltip {...tooltipStyle} />
                <Bar dataKey="value" radius={[0, 4, 4, 0]}>
                  {wordData.map((w, i) => (
                    <Cell key={i} fill={w.polarity === 'positive' ? '#4ec9a0' : '#f87171'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <p className="py-8 text-center text-sm text-[#63636e]">No strong sentiment words detected.</p>
          )}
        </Card>
      </div>
    </Section>
  )
}

/* ------------------------------------------------------------------ */
/* Insights (late night, reactions)                                    */
/* ------------------------------------------------------------------ */
export function InsightsSection({ a }: { a: Analysis }) {
  return (
    <Section
      id="insights"
      title="Late night and reactions"
      subtitle="Night owl share is the percentage of messages sent between midnight and 5am. Reactions count emoji responses given and received."
    >
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {a.people.map((p, i) => (
          <StatCard
            key={`ln-${p.name}`}
            label={`${p.name}, night owl`}
            value={`${p.lateNightPct.toFixed(1)}%`}
            sub={`${fmtNum(p.lateNightMsgs)} messages between midnight and 5am`}
            accent={personColor(i)}
          />
        ))}
        {a.people.slice(0, 2).map((p, i) => (
          <StatCard
            key={`re-${p.name}`}
            label={`${p.name}, reactions`}
            value={`${fmtNum(p.reactionsGiven)} given`}
            sub={`${fmtNum(p.reactionsReceived)} received`}
            accent={personColor(i)}
          />
        ))}
      </div>
    </Section>
  )
}
