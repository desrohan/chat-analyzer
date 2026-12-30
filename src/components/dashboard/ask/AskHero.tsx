import { useEffect, useState } from 'react'
import { ArrowUp, Gift, MapPinned, Sparkles } from 'lucide-react'
import type { Conversation } from '@/types'
import { sendToAsk } from '@/lib/ask/events'
import { QUICK_PRESETS } from '@/lib/ask/presets'
import { prefersReducedMotion } from '@/hooks/use-in-view'
import { ReadingStrip, useIndexStatus } from '@/components/dashboard/ask/ReadingStrip'

/**
 * The Summary page's way into Ask. It has to be impossible to miss: a big
 * input that cycles through real example questions, the starter questions,
 * and the live reading map so people see the chat being read on their device.
 */
export function AskHero({ conv, people }: { conv: Conversation; people: string[] }) {
  const { index, status } = useIndexStatus(conv)
  const others = people.filter((p) => p !== 'You')
  const them = others.length === 1 ? others[0] : null
  const examples = [
    them ? `What should I get ${them} for their birthday?` : 'What should I get them for their birthday?',
    'Where should we go on our next trip?',
    'Why am I always the one to text first?',
    them ? `What makes ${them} happiest?` : 'What makes them happiest?',
    'What do we talk about most?',
  ]
  const [q, setQ] = useState('')
  const [focused, setFocused] = useState(false)
  const [ex, setEx] = useState(0)
  // rotate the example question only while the field is empty and idle
  useEffect(() => {
    if (q || focused || prefersReducedMotion()) return
    const t = setInterval(() => setEx((i) => (i + 1) % examples.length), 3200)
    return () => clearInterval(t)
  }, [q, focused, examples.length])

  const submit = (text: string) => {
    if (text.trim()) sendToAsk({ text: text.trim() })
    setQ('')
  }

  return (
    <section className="ask-hero rise-in">
      <div className="grid gap-6 p-5 sm:gap-8 sm:p-8 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:gap-12">
        <div className="min-w-0">
          <p className="inline-flex items-center gap-2 rounded-full border border-[#8b7cf5]/30 bg-[#8b7cf5]/10 px-2.5 py-1 text-[12px] font-medium text-[#c7bdfc]">
            <Sparkles className="h-3.5 w-3.5" strokeWidth={1.75} /> New · Ask your chat
          </p>
          <h2 className="mt-4 text-balance text-[26px] font-semibold leading-[1.15] tracking-[-0.03em] text-[#fafafa] sm:text-[30px]">
            {them ? `Ask anything about you and ${them}.` : 'Ask anything about this chat.'}
          </h2>
          <p className="mt-2 max-w-[52ch] text-[14px] leading-relaxed text-[#8b8b94]">
            Gift ideas, trip plans, the question you keep wondering about. Every answer quotes the real messages it is based on.
          </p>

          <form
            onSubmit={(e) => {
              e.preventDefault()
              submit(q)
            }}
            className="mt-6 flex items-center gap-2 rounded-2xl border border-white/[0.12] bg-[#09090b] p-2 pl-4 transition-colors focus-within:border-[#8b7cf5]/70"
          >
            <div className="relative min-w-0 flex-1">
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                aria-label="Ask a question about this chat"
                placeholder={focused ? examples[ex] : ''}
                className="h-11 w-full min-w-0 bg-transparent text-[15px] text-[#fafafa] outline-none placeholder:text-[#52525b]"
              />
              {/* the rotating example sits behind the empty field */}
              {!q && !focused && (
                <span key={ex} aria-hidden className="line-swap pointer-events-none absolute inset-0 flex min-w-0 items-center pr-1">
                  <span className="block min-w-0 truncate text-[15px] text-[#71717a]">{examples[ex]}</span>
                </span>
              )}
            </div>
            <button type="submit" disabled={!q.trim()} aria-label="Ask" className="btn btn-primary h-11 w-11 shrink-0 justify-center !p-0 disabled:opacity-40">
              <ArrowUp className="h-4 w-4" strokeWidth={2} />
            </button>
          </form>

          <div className="mt-3 flex flex-wrap gap-1.5">
            <button onClick={() => sendToAsk({ preset: 'gift' })} className="ask-chip inline-flex items-center gap-1.5">
              <Gift className="h-3.5 w-3.5 text-[#71717a]" strokeWidth={1.75} /> {them ? `Gift for ${them}` : 'Find a gift'}
            </button>
            <button onClick={() => sendToAsk({ preset: 'trip' })} className="ask-chip inline-flex items-center gap-1.5">
              <MapPinned className="h-3.5 w-3.5 text-[#71717a]" strokeWidth={1.75} /> Plan a trip
            </button>
            {QUICK_PRESETS.slice(0, 2).map((p) => (
              <button key={p.id} onClick={() => sendToAsk({ preset: p.id })} className="ask-chip">
                {p.title}
              </button>
            ))}
          </div>
        </div>

        {/* live: the chat being read on this device */}
        <div className="flex min-w-0 flex-col rounded-xl border border-white/[0.07] bg-[#0d0d0f] p-4 sm:p-5">
          <ReadingStrip
            index={index}
            status={status}
            people={people}
            cols={28}
            rows={7}
            onStart={() => void index.build()}
          />
          <ol className="mt-auto hidden space-y-2 border-t border-white/[0.06] pt-4 text-[12.5px] text-[#a1a1aa] lg:block">
            {[
              'Your device searches the whole chat, by meaning and by keyword.',
              'Only the messages that match your question are sent to the AI.',
              'The answer quotes them, so you can check every claim.',
            ].map((t, i) => (
              <li key={t} className="flex gap-3">
                <span className="tnum w-4 shrink-0 text-[#52525b]">{i + 1}</span>
                {t}
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  )
}
