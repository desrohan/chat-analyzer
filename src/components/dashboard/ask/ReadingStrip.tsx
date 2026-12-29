import { useEffect, useMemo, useState } from 'react'
import type { Conversation } from '@/types'
import { getChatIndex, type ChatIndex, type IndexStatus } from '@/lib/ask/engine'
import { EMBED_DOWNLOAD_MB } from '@/lib/ask/embedConfig'
import { personColor } from '@/components/dashboard/cards'

/**
 * Watch a chat's reading status without starting or pausing anything
 * (the Ask page owns the reading; this only displays it).
 */
// eslint-disable-next-line react-refresh/only-export-components
export function useIndexStatus(conv: Conversation): { index: ChatIndex; status: IndexStatus } {
  const index = useMemo(() => getChatIndex(conv), [conv])
  const [status, setStatus] = useState<IndexStatus>(index.status)
  useEffect(() => index.subscribe(setStatus), [index])
  return { index, status }
}

function monthLabel(ts: number) {
  return new Date(ts).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
}

/**
 * A compact memory map: the chat as a strip of squares in time order, tinted
 * by who talked most, lighting up as the device reads it. Used on Summary and
 * on phones, where the full reading card would take too much room.
 */
export function ReadingStrip({
  index,
  status,
  people,
  cols = 28,
  rows = 6,
  onStart,
}: {
  index: ChatIndex
  status: IndexStatus
  people: string[]
  cols?: number
  rows?: number
  onStart?: () => void
}) {
  const { corpus } = index
  const n = corpus.windows.length
  const cells = useMemo(() => {
    const count = Math.min(n, cols * rows)
    return Array.from({ length: count }, (_, i) => {
      const from = Math.floor((i * n) / count)
      const to = Math.floor(((i + 1) * n) / count)
      const tally = new Map<string, number>()
      for (let w = from; w < to; w++) tally.set(corpus.windows[w].dominant, (tally.get(corpus.windows[w].dominant) ?? 0) + 1)
      let who = ''
      let best = -1
      for (const [k, v] of tally) if (v > best) [who, best] = [k, v]
      return { to, color: personColor(Math.max(0, people.indexOf(who))) }
    })
  }, [corpus, n, cols, rows, people])

  if (n === 0) return null

  const ready = status.phase === 'ready'
  const downloading = status.phase === 'downloading'
  const idle = status.phase === 'idle' || status.phase === 'error'
  const done = ready ? n : status.phase === 'reading' || status.phase === 'saving' ? status.done : 0
  const head = status.phase === 'reading' ? cells.findIndex((c) => c.to > done) : -1
  const pct = downloading
    ? status.modelTotal
      ? Math.round((status.modelLoaded / status.modelTotal) * 100)
      : 0
    : Math.round((done / n) * 100)
  const headTs = status.phase === 'reading' && done < n ? corpus.messages[corpus.windows[done].start].timestamp : null

  const label = ready
    ? 'Read the whole chat. Search by meaning is on.'
    : downloading
      ? 'Getting the reading model'
      : status.phase === 'saving'
        ? 'Saving on this device'
        : headTs
          ? `Reading ${monthLabel(headTs)}`
          : status.phase === 'error'
            ? 'Search by meaning could not start'
            : status.phase === 'idle'
              ? 'Search by meaning is off'
              : 'Reading your chat'
  const sub = ready
    ? `${n.toLocaleString()} moments read on this device`
    : downloading
      ? `About ${EMBED_DOWNLOAD_MB} MB, once. Nothing from your chat is uploaded.`
      : idle
        ? 'Questions still work with exact-word search.'
        : 'On your device, nothing uploaded. You can ask already.'

  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <p className="min-w-0 truncate text-[13px] font-medium text-[#fafafa]">{label}</p>
        {idle && onStart ? (
          <button onClick={onStart} className="shrink-0 text-[12.5px] font-medium text-[#c7bdfc] hover:text-[#fafafa]">
            {status.phase === 'error' ? 'Try again' : 'Start'}
          </button>
        ) : (
          !ready && <span className="tnum shrink-0 text-[12.5px] text-[#a1a1aa]">{pct}%</span>
        )}
      </div>
      <div
        className="memory-grid mt-3"
        style={{ gridTemplateColumns: `repeat(${Math.min(cols, cells.length)}, minmax(0, 1fr))`, gap: 2 }}
        data-waiting={downloading ? '1' : '0'}
        aria-hidden
      >
        {cells.map((c, i) => {
          const lit = c.to <= done
          return (
            <span
              key={i}
              className="memory-cell"
              data-head={i === head ? '1' : '0'}
              style={
                {
                  background: lit || i === head ? c.color : undefined,
                  opacity: lit ? 0.88 : undefined,
                  '--d': `${((i % cols) + Math.floor(i / cols)) * 50}ms`,
                } as React.CSSProperties
              }
            />
          )
        })}
      </div>
      <p className="mt-2.5 text-[12px] leading-relaxed text-[#71717a]">{sub}</p>
    </div>
  )
}
