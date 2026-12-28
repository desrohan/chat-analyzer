import { useState } from 'react'
import { ArrowLeft, ArrowRight, Briefcase, CircleHelp, Heart, HeartHandshake, House, Users } from 'lucide-react'
import type { ChatContext } from '@/types'
import { CONTEXT_OPTIONS, defaultContextFor } from '@/lib/chatContext'

const ICONS: Record<ChatContext, typeof Heart> = {
  partner: Heart,
  'friends-group': Users,
  'best-friend': HeartHandshake,
  family: House,
  work: Briefcase,
  other: CircleHelp,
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
      <main className="relative z-[1] mx-auto flex min-h-[100dvh] max-w-3xl flex-col px-5 py-10 sm:py-14">
        <div className="flex items-center justify-between">
          <button onClick={onBack} className="btn btn-secondary !px-3 !py-1.5 text-xs">
            <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} /> Back
          </button>
          <p className="tnum text-xs text-[#63636e]">Step 2 of 2</p>
        </div>

        <div className="rise-in mt-12">
          <h1 className="display text-[40px] leading-[1.05] text-[#f2f2f5] sm:text-[48px]">
            What kind of chat is this?
          </h1>
          <p className="mt-3 max-w-[52ch] text-[15px] leading-relaxed text-[#a1a1ab]">
            This tunes the AI report and the answers in Ask. A family chat deserves a different read than a
            situationship. You can change it later.
          </p>
        </div>

        <div role="radiogroup" className="panel-grid rise-in mt-10 sm:grid-cols-2">
          {CONTEXT_OPTIONS.map((opt) => {
            const Icon = ICONS[opt.value]
            const active = selected === opt.value
            return (
              <button
                key={opt.value}
                role="radio"
                aria-checked={active}
                data-selected={active}
                onClick={() => setSelected(opt.value)}
                onDoubleClick={() => onSelect(opt.value)}
                className="select-tile"
              >
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                    active ? 'border-[#8b7cf5]/50 bg-[#8b7cf5]/15 text-[#c7bdfc]' : 'border-white/[0.08] text-[#80808b]'
                  }`}
                >
                  <Icon className="h-[18px] w-[18px]" strokeWidth={1.75} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-[#f2f2f5]">{opt.label}</span>
                  <span className="mt-0.5 block truncate text-xs text-[#63636e]">{opt.sub}</span>
                </span>
                <span
                  className={`h-4 w-4 shrink-0 rounded-full border transition-all ${
                    active ? 'border-[5px] border-[#8b7cf5]' : 'border-white/[0.18]'
                  }`}
                />
              </button>
            )
          })}
        </div>

        <div className="mt-8 flex items-center gap-4">
          <button onClick={() => onSelect(selected)} className="btn btn-primary">
            Open the dashboard <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
          </button>
          <p className="text-xs text-[#4a4a55]">Everything so far happened on your device.</p>
        </div>
      </main>
    </div>
  )
}
