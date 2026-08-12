import { useState } from 'react'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import type { ChatContext } from '@/types'

export const CONTEXT_OPTIONS: {
  value: ChatContext
  emoji: string
  label: string
  sub: string
}[] = [
  { value: 'partner', emoji: '💌', label: 'Partner or crush', sub: 'Girlfriend, boyfriend, situationship, ex…' },
  { value: 'friends-group', emoji: '😂', label: 'Friends group', sub: 'The chat where every bit becomes culture…' },
  { value: 'best-friend', emoji: '🫶', label: 'Best friend', sub: 'The one person who knows too much…' },
  { value: 'family', emoji: '🏠', label: 'Family chat', sub: 'Parents, siblings, cousins, logistics…' },
  { value: 'work', emoji: '📋', label: 'Work / team', sub: 'Project chat, startup team, work crew…' },
  { value: 'other', emoji: '🤷', label: 'Other', sub: 'Any chat you are curious about…' },
]

export const CONTEXT_LABELS: Record<ChatContext, string> = Object.fromEntries(
  CONTEXT_OPTIONS.map((o) => [o.value, o.label]),
) as Record<ChatContext, string>

/** Pick a sensible default: 1:1 chats lean partner, groups lean friends-group. */
export function defaultContextFor(participantCount: number): ChatContext {
  return participantCount === 2 ? 'partner' : 'friends-group'
}

export default function ContextPicker({
  participantCount,
  onSelect,
  onBack,
}: {
  participantCount: number
  onSelect: (ctx: ChatContext) => void
  onBack: () => void
}) {
  const [selected, setSelected] = useState<ChatContext>(defaultContextFor(participantCount))

  return (
    <div className="grain min-h-[100dvh]">
      <main className="mx-auto flex min-h-[100dvh] max-w-xl flex-col px-4 py-10 sm:py-14">
        <button
          onClick={onBack}
          className="btn btn-secondary !px-3 !py-1.5 self-start text-xs"
        >
          <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} /> Back
        </button>

        <h1 className="mt-10 text-3xl font-bold leading-tight tracking-[-0.02em] text-[#f2f2f5] sm:text-4xl">
          Which chat is this?
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[#a1a1ab]">
          This tunes the AI narrative report — a family chat gets a different read than a situationship.
        </p>

        <div className="mt-8 space-y-3">
          {CONTEXT_OPTIONS.map((opt) => {
            const active = selected === opt.value
            return (
              <button
                key={opt.value}
                onClick={() => setSelected(opt.value)}
                className={`flex w-full items-center gap-4 rounded-2xl border px-4 py-3.5 text-left transition-all duration-150 ${
                  active
                    ? 'border-[#8b7cf5] bg-[#8b7cf5]/[0.08]'
                    : 'border-white/[0.09] bg-[#121218] hover:border-white/[0.16]'
                }`}
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/[0.05] text-xl">
                  {opt.emoji}
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-[#f2f2f5]">{opt.label}</span>
                  <span className="block truncate text-xs text-[#63636e]">{opt.sub}</span>
                </span>
              </button>
            )
          })}
        </div>

        <button onClick={() => onSelect(selected)} className="btn btn-primary mt-8 self-start">
          Continue <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
        </button>
      </main>
    </div>
  )
}
