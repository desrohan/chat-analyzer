import type { AskAnswer, AskIdea, AskQuote } from '@/lib/ask/schema'
import type { AskMode } from '@/lib/ask/presets'
import { RichText } from '@/components/dashboard/ReportSection'
import { MessageText } from '@/components/MessageText'
import { personColor } from '@/components/dashboard/cards'

const CONFIDENCE: Record<AskAnswer['confidence'], { label: string; color: string }> = {
  high: { label: 'Strong evidence', color: '#4ade80' },
  medium: { label: 'Some evidence', color: '#fbbf24' },
  low: { label: 'Thin evidence', color: '#63636e' },
}

const IDEA_GROUPS: Record<AskMode, Record<AskIdea['kind'], string>> = {
  gift: { mentioned: 'They said it themselves', inferred: 'Inferred from what they love' },
  trip: { mentioned: 'Places that came up', inferred: 'Fits how you travel' },
  freeform: { mentioned: 'From the chat', inferred: 'Suggestions' },
}

const quoteKey = (q: AskQuote) => `${q.sender}|${q.text.trim().toLowerCase()}`

function fmtWhen(ts?: number) {
  if (ts == null) return null
  return new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

/** A light, inline quote: a colored rule, the words, and who said them when. */
function Evidence({ q, people }: { q: AskQuote; people: string[] }) {
  const color = personColor(Math.max(0, people.indexOf(q.sender)))
  return (
    <figure className="min-w-0 border-l-2 py-0.5 pl-3" style={{ borderColor: color }}>
      <blockquote className="text-[13px] leading-relaxed text-[#d4d4dc]">
        <MessageText text={q.text} />
      </blockquote>
      <figcaption className="mt-0.5 text-[11px] text-[#63636e]">
        <span style={{ color }}>{q.sender}</span>
        {q.timestamp != null && <span> · {fmtWhen(q.timestamp)}</span>}
      </figcaption>
    </figure>
  )
}

function Label({ children }: { children: React.ReactNode }) {
  return <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#63636e]">{children}</p>
}

export function AnswerView({
  answer,
  mode,
  people,
  retrieval,
  sent,
  onFollowUp,
}: {
  answer: AskAnswer
  mode: AskMode
  people: string[]
  retrieval: 'hybrid' | 'keyword'
  sent: number
  onFollowUp: (q: string) => void
}) {
  const conf = CONFIDENCE[answer.confidence]
  const groups = (['mentioned', 'inferred'] as const)
    .map((kind) => ({ kind, items: answer.ideas.filter((i) => i.kind === kind) }))
    .filter((g) => g.items.length > 0)
  // quotes already shown under an idea are not repeated below
  const shown = new Set(answer.ideas.flatMap((i) => i.evidence.map(quoteKey)))
  const extraEvidence = answer.evidence.filter((q) => !shown.has(quoteKey(q)))
  let rank = 0

  return (
    <div className="rise-in min-w-0 space-y-6 [overflow-wrap:anywhere]">
      <div className="space-y-3">
        {answer.answer
          .split(/\n{2,}/)
          .filter(Boolean)
          .map((p, i) => (
            <p key={i} className="text-[15px] leading-[1.7] text-[#d4d4dc]">
              <RichText text={p} />
            </p>
          ))}
      </div>

      {groups.map((g) => (
        <div key={g.kind}>
          <Label>{IDEA_GROUPS[mode][g.kind]}</Label>
          <ol className="divide-y divide-white/[0.06] border-y border-white/[0.06]">
            {g.items.map((idea, i) => (
              <li key={i} className="grid gap-x-4 gap-y-2 py-4 sm:grid-cols-[28px_1fr_minmax(0,0.9fr)]">
                <span className="tnum text-[13px] font-semibold text-[#4a4a55]">{String(++rank).padStart(2, '0')}</span>
                <div>
                  <p className="text-[15px] font-semibold leading-snug text-[#f2f2f5]">{idea.title}</p>
                  <p className="mt-1 text-[13px] leading-relaxed text-[#a1a1ab]">
                    <RichText text={idea.why} />
                  </p>
                </div>
                {idea.evidence.length > 0 && (
                  <div className="space-y-2.5 sm:pt-0.5">
                    {idea.evidence.map((q, j) => (
                      <Evidence key={j} q={q} people={people} />
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ol>
        </div>
      ))}

      {extraEvidence.length > 0 && (
        <div>
          <Label>From the chat</Label>
          <div className="grid gap-3 sm:grid-cols-2">
            {extraEvidence.map((q, i) => (
              <Evidence key={i} q={q} people={people} />
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#63636e]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 rounded-full" style={{ background: conf.color }} />
          {conf.label}
        </span>
        <span>{retrieval === 'hybrid' ? 'Searched by meaning and keyword' : 'Keyword search only'}</span>
        <span className="tnum">{sent} messages sent</span>
      </div>
      {answer.caveat && <p className="-mt-3 text-xs leading-relaxed text-[#63636e]">{answer.caveat}</p>}

      {answer.followUps.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {answer.followUps.map((f) => (
            <button key={f} onClick={() => onFollowUp(f)} className="ask-chip">
              {f}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
