import { useMemo, useState } from 'react'
import { RotateCcw, Sparkles } from 'lucide-react'
import type { Analysis } from '@/lib/metrics'
import { fmtDuration } from '@/lib/metrics'
import { AvatarStack } from '@/components/dashboard/Avatar'
import { personColor } from '@/components/dashboard/cards'
import { CountUp } from '@/components/CountUp'

/**
 * The landing page's opening scene, built from the demo chat's real data.
 * Plays once: messages arrive, turn into a heatmap and numbers, then Ask
 * answers a question. It never loops (motion shows a change of state);
 * "Replay" re-runs it on request.
 */

const BUBBLES: { from: 0 | 1; text: string }[] = [
  { from: 1, text: 'morning sunshine ☀️ i dreamed about the beach again' },
  { from: 0, text: 'ok ok hear me out… road trip in december?' },
  { from: 1, text: 'DECEMBER ROAD TRIP YES 😍 where are we going?' },
  { from: 0, text: 'you always know how to make me smile 🥰' },
]

const T_BUBBLE = 250
const T_GAP = 380
const T_DATA = T_BUBBLE + BUBBLES.length * T_GAP + 300
const T_ASK = T_DATA + 1700

export function HeroScene({ a, title }: { a: Analysis; title: string }) {
  const [run, setRun] = useState(0)
  const names = a.people.map((p) => p.name)
  const you = a.people.find((p) => p.name === 'You') ?? a.people[0]

  const cells = useMemo(() => {
    const max = a.heatmapMax || 1
    return a.heatmap.flatMap((row, r) =>
      row.map((v, h) => ({
        key: `${r}-${h}`,
        color: v === 0 ? 'rgba(255,255,255,0.04)' : `rgba(139,124,245,${0.12 + (v / max) * 0.85})`,
        delay: T_DATA + h * 22 + r * 14,
      })),
    )
  }, [a])

  const vars = (d: number) => ({ '--d': `${d}ms` }) as React.CSSProperties

  return (
    <div key={run} className="relative mx-auto w-full max-w-[540px] lg:mr-0">
      <div className="overflow-hidden rounded-2xl border border-white/[0.09] bg-[#121218] shadow-[0_30px_80px_-20px_rgba(5,5,10,0.9)]">
        {/* window header */}
        <div className="flex items-center gap-3 border-b border-white/[0.07] px-4 py-3">
          <AvatarStack names={names} size={26} />
          <div className="min-w-0">
            <p className="truncate text-[13px] font-semibold text-[#f2f2f5]">{title}</p>
            <p className="tnum text-[11px] text-[#63636e]">Instagram · {a.totalMessages.toLocaleString()} messages</p>
          </div>
          <span className="relative ml-auto hidden h-5 w-44 shrink-0 text-right text-[11px] sm:block">
            <span className="scene-out absolute inset-0 text-[#c7bdfc]" style={vars(T_DATA + 1200)}>
              Reading on device
            </span>
            <span className="scene-pop absolute inset-0 text-[#4ade80]" style={vars(T_DATA + 1250)}>
              Done, nothing uploaded
            </span>
          </span>
        </div>

        {/* 1: the raw chat */}
        <div className="space-y-2 px-4 pb-3 pt-4">
          {BUBBLES.map((b, i) => (
            <div key={i} className={`flex ${b.from === 0 ? 'justify-end' : 'justify-start'}`}>
              <p
                className="scene-pop max-w-[78%] rounded-2xl px-3 py-1.5 text-[12.5px] leading-snug text-[#e4e4ea]"
                style={{
                  ...vars(T_BUBBLE + i * T_GAP),
                  background: b.from === 0 ? 'rgba(139,124,245,0.16)' : 'rgba(232,180,79,0.12)',
                  borderBottomRightRadius: b.from === 0 ? 6 : undefined,
                  borderBottomLeftRadius: b.from === 1 ? 6 : undefined,
                }}
              >
                {b.text}
              </p>
            </div>
          ))}
        </div>

        {/* 2: the same chat, as data */}
        <div className="border-t border-white/[0.07] px-4 pb-4 pt-3">
          <div className="mb-4 grid grid-cols-3 gap-px overflow-hidden rounded-xl border border-white/[0.07] bg-white/[0.07]">
            {[
              { label: 'Messages', value: a.totalMessages.toLocaleString('en-US') },
              { label: 'Longest streak', value: a.streaks.longest ? `${a.streaks.longest.days} days` : '—' },
              { label: 'Your reply time', value: you?.medianReplyMs != null ? fmtDuration(you.medianReplyMs) : '—' },
            ].map((k, i) => (
              <div key={k.label} className="scene-pop bg-[#121218] px-3 py-2.5" style={vars(T_DATA + 300 + i * 120)}>
                <p className="text-[10.5px] text-[#63636e]">{k.label}</p>
                <p className="tnum mt-1 text-[19px] font-semibold leading-none tracking-[-0.02em] text-[#f2f2f5]">
                  <CountUp value={k.value} delay={T_DATA + 300 + i * 120} duration={1100} />
                </p>
              </div>
            ))}
          </div>
          <p className="scene-pop mb-2.5 flex items-center justify-between text-[11px] text-[#63636e]" style={vars(T_DATA - 100)}>
            <span>When you talk, hour by weekday</span>
            <span>12am to 11pm</span>
          </p>
          <div className="grid gap-[2px]" style={{ gridTemplateColumns: 'repeat(24, minmax(0, 1fr))' }}>
            {cells.map((c) => (
              <span
                key={c.key}
                className="scene-cell aspect-square rounded-[2px]"
                style={{ ...vars(c.delay), '--c': c.color } as React.CSSProperties}
              />
            ))}
          </div>

        </div>
      </div>

      {/* 3: a question answered, floating over the panel */}
      <div
        className="scene-pop relative z-10 -mt-8 ml-6 mr-2 rounded-2xl border border-white/[0.1] bg-[#17171f] p-4 shadow-[0_24px_60px_-12px_rgba(5,5,10,0.95)] sm:-ml-6 sm:mr-20 lg:-ml-4"
        style={vars(T_ASK)}
      >
        <p className="flex items-center gap-1.5 text-[11px] font-medium text-[#c7bdfc]">
          <Sparkles className="h-3 w-3" strokeWidth={1.75} /> Ask your chat
        </p>
        <p className="mt-2 text-[13.5px] font-medium text-[#f2f2f5]">What should I get Rhea for her birthday?</p>
        <p className="mt-2 text-[13px] leading-relaxed text-[#a1a1ab]">
          <b className="font-semibold text-[#f2f2f5]">A coastal weekend away.</b> She keeps coming back to the beach, and the
          December road trip keeps coming up.
        </p>
        <figure className="mt-2.5 border-l-2 pl-2.5" style={{ borderColor: personColor(1) }}>
          <blockquote className="text-[12px] text-[#d4d4dc]">morning sunshine ☀️ i dreamed about the beach again</blockquote>
          <figcaption className="text-[10.5px] text-[#63636e]">Rhea 🌸</figcaption>
        </figure>
      </div>

      <button
        onClick={() => setRun((r) => r + 1)}
        className="scene-pop absolute -bottom-7 right-2 inline-flex items-center gap-1.5 text-[11px] text-[#4a4a55] transition-colors hover:text-[#a1a1ab]"
        style={vars(T_ASK + 600)}
      >
        <RotateCcw className="h-3 w-3" strokeWidth={1.75} /> Replay
      </button>
    </div>
  )
}
