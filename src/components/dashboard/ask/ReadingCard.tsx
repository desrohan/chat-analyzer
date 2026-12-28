import { useEffect, useMemo, useState } from 'react'
import { Check, Cpu, Download, HardDrive, Layers, RotateCw } from 'lucide-react'
import type { ChatIndex, IndexStatus } from '@/lib/ask/engine'
import { EMBED_DOWNLOAD_MB } from '@/lib/ask/embedConfig'
import { personColor } from '@/components/dashboard/cards'
import { cn } from '@/lib/utils'

const WIDE_COLS = 26
const COMPACT_COLS = 18

const EXPLAINERS: Record<'downloading' | 'reading', string[]> = {
  downloading: [
    'Fetching a small language model that runs inside your browser. This happens once; next time it loads from cache.',
    'Nothing from your chat is uploaded while this runs. The model comes to your data, not the other way round.',
    'Keyword search already works, so you can ask a question now. Answers get sharper once reading finishes.',
  ],
  reading: [
    'Each moment becomes 384 numbers that capture what it means, so “craving momos” and “starving for dumplings” land close together.',
    'Mixed languages and slang are fine. The model was trained on about 100 languages.',
    'This all runs on your device. Your messages are not uploaded while it reads.',
    'You can already ask. Until reading finishes, answers use exact-word search only.',
    'When it is done, the result is saved on this device, so reopening this chat is instant.',
  ],
}

function fmtMB(bytes: number) {
  return `${Math.round(bytes / 1_048_576)} MB`
}

function fmtEta(secs: number) {
  if (!Number.isFinite(secs) || secs <= 0) return null
  if (secs < 45) return 'Less than a minute left'
  const m = Math.round(secs / 60)
  return m <= 1 ? 'About a minute left' : `About ${m} minutes left`
}

function monthLabel(ts: number) {
  return new Date(ts).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
}

function Stage({
  icon: Icon,
  label,
  detail,
  state,
}: {
  icon: typeof Download
  label: string
  detail?: string
  state: 'done' | 'active' | 'todo'
}) {
  return (
    <li className="flex items-start gap-3">
      <span
        className={cn(
          'mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[11px] transition-colors duration-300',
          state === 'done' && 'border-[#4ade80]/30 bg-[#4ade80]/10 text-[#4ade80]',
          state === 'active' && 'border-[#8b7cf5]/40 bg-[#8b7cf5]/15 text-[#c7bdfc]',
          state === 'todo' && 'border-white/[0.08] text-[#4a4a55]',
        )}
      >
        {state === 'done' ? <Check className="h-3 w-3" strokeWidth={2.25} /> : <Icon className="h-3 w-3" strokeWidth={1.75} />}
      </span>
      <div className="min-w-0">
        <p className={cn('text-[13px] font-medium', state === 'todo' ? 'text-[#63636e]' : 'text-[#e4e4ea]')}>{label}</p>
        {detail && <p className="tnum mt-0.5 text-xs text-[#63636e]">{detail}</p>}
      </div>
    </li>
  )
}

export function ReadingCard({
  index,
  status,
  people,
  onStart,
  compact = false,
}: {
  index: ChatIndex
  status: IndexStatus
  people: string[]
  onStart: () => void
  /** narrow layout for the Ask page's side rail */
  compact?: boolean
}) {
  const { corpus } = index
  const n = corpus.windows.length
  const COLS = compact ? COMPACT_COLS : WIDE_COLS
  const MAX_CELLS = COLS * (compact ? 10 : 12)

  /* the map: each cell is a stretch of the chat in time order, tinted by who talked most */
  const cells = useMemo(() => {
    const count = Math.min(n, MAX_CELLS)
    return Array.from({ length: count }, (_, i) => {
      const from = Math.floor((i * n) / count)
      const to = Math.floor(((i + 1) * n) / count)
      const tally = new Map<string, number>()
      for (let w = from; w < to; w++) {
        const d = corpus.windows[w].dominant
        tally.set(d, (tally.get(d) ?? 0) + 1)
      }
      let who = ''
      let best = -1
      for (const [k, v] of tally) if (v > best) [who, best] = [k, v]
      return { from, to, color: personColor(Math.max(0, people.indexOf(who))) }
    })
  }, [corpus, n, people, MAX_CELLS])

  const span = useMemo(() => {
    if (corpus.messages.length === 0) return null
    return {
      first: monthLabel(corpus.messages[0].timestamp),
      last: monthLabel(corpus.messages[corpus.messages.length - 1].timestamp),
    }
  }, [corpus])

  /* rotate the explainer line while work is happening */
  const busy = status.phase === 'downloading' || status.phase === 'reading'
  const [line, setLine] = useState(0)
  useEffect(() => {
    if (!busy) return
    const t = setInterval(() => setLine((i) => i + 1), 5200)
    return () => clearInterval(t)
  }, [busy])

  /* play the "settle" flourish once when reading finishes in this session, then go compact */
  const [justFinished, setJustFinished] = useState(false)
  const [prevPhase, setPrevPhase] = useState(status.phase)
  if (prevPhase !== status.phase) {
    setPrevPhase(status.phase)
    if (status.phase === 'ready' && (prevPhase === 'reading' || prevPhase === 'saving')) setJustFinished(true)
  }
  useEffect(() => {
    if (!justFinished) return
    const t = setTimeout(() => setJustFinished(false), 2600)
    return () => clearTimeout(t)
  }, [justFinished])

  if (n === 0) return null

  /* ---- compact states (the panel header carries the "ready" chip) ---- */
  if (status.phase === 'ready' && !justFinished) return null

  if (status.phase === 'idle' || status.phase === 'error') {
    const failed = status.phase === 'error'
    return (
      <div className={compact ? 'flex flex-col gap-3 p-4' : 'flex flex-col gap-3 border-b border-white/[0.07] px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6'}>
        <p className="max-w-2xl text-[13px] leading-relaxed text-[#a1a1ab]">
          <span className="font-medium text-[#e4e4ea]">
            {failed ? 'Search by meaning could not start in this browser. ' : 'Search by meaning is off. '}
          </span>
          {failed
            ? 'Questions still work with exact-word search. Try again, or use a recent Chrome, Edge or Safari.'
            : `A small model (about ${EMBED_DOWNLOAD_MB} MB, downloaded once) reads the chat on your device so answers find things by meaning, not just exact words.`}
        </p>
        <button onClick={onStart} className="btn btn-secondary shrink-0 justify-center !px-3 !py-1.5 text-xs">
          {failed ? <RotateCw className="h-3.5 w-3.5" strokeWidth={1.75} /> : <Download className="h-3.5 w-3.5" strokeWidth={1.75} />}
          {failed ? 'Try again' : 'Start reading'}
        </button>
      </div>
    )
  }

  /* ---- the full reading view ---- */
  const downloading = status.phase === 'downloading'
  const doneWindows = justFinished ? n : status.done
  const headCell = status.phase === 'reading' ? cells.findIndex((c) => c.to > doneWindows) : -1
  const pct = downloading
    ? status.modelTotal
      ? Math.round((status.modelLoaded / status.modelTotal) * 100)
      : 0
    : Math.round((doneWindows / n) * 100)
  const headTs =
    status.phase === 'reading' && doneWindows < n ? corpus.messages[corpus.windows[doneWindows].start].timestamp : null
  const eta = status.phase === 'reading' && status.rate ? fmtEta((n - doneWindows) / status.rate) : null
  const lines = EXPLAINERS[downloading ? 'downloading' : 'reading']
  const explainer = lines[line % lines.length]

  const title = justFinished
    ? 'Finished reading your chat'
    : downloading
      ? 'Getting the reading model'
      : status.phase === 'saving'
        ? 'Saving on this device'
        : headTs
          ? `Reading ${monthLabel(headTs)}`
          : 'Reading your chat'

  return (
    <div className="rise-in border-b border-white/[0.07]">
      <div className={compact ? 'grid gap-5 p-4' : 'grid gap-6 p-5 sm:p-6 lg:grid-cols-[1fr_260px]'}>
        {/* map */}
        <div className="min-w-0">
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-sm font-semibold text-[#f2f2f5]">{title}</p>
            <p className="tnum text-xs text-[#a1a1ab]">{pct}%</p>
          </div>
          <div className="ask-bar mt-3">
            <span style={{ width: `${pct}%` }} />
          </div>

          <div
            className="memory-grid mt-5"
            style={{ gridTemplateColumns: `repeat(${Math.min(COLS, cells.length)}, minmax(0, 1fr))` }}
            data-waiting={downloading ? '1' : '0'}
            data-done={justFinished ? '1' : '0'}
            aria-hidden
          >
            {cells.map((c, i) => {
              const lit = c.to <= doneWindows
              const row = Math.floor(i / COLS)
              const col = i % COLS
              return (
                <span
                  key={i}
                  className="memory-cell"
                  data-lit={lit ? '1' : '0'}
                  data-head={i === headCell ? '1' : '0'}
                  style={
                    {
                      background: lit || i === headCell ? c.color : undefined,
                      opacity: lit ? 0.9 : i === headCell ? 1 : undefined,
                      '--d': `${(row + col) * (justFinished ? 12 : 60)}ms`,
                    } as React.CSSProperties
                  }
                />
              )
            })}
          </div>
          {span && (
            <div className="mt-2 flex justify-between text-[11px] text-[#4a4a55]">
              <span>{span.first}</span>
              <span>{span.last}</span>
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1">
            {people.slice(0, 6).map((p, i) => (
              <span key={p} className="flex items-center gap-1.5 text-[11px] text-[#a1a1ab]">
                <span className="h-2 w-2 rounded-sm" style={{ background: personColor(i) }} />
                {p}
              </span>
            ))}
            {!compact && <span className="text-[11px] text-[#52525b]">Each square is a stretch of the chat, colored by who talked most.</span>}
          </div>
        </div>

        {/* stages */}
        <div className={compact ? 'border-t border-white/[0.07] pt-4' : 'lg:border-l lg:border-white/[0.07] lg:pl-6'}>
          <ol className="space-y-3.5">
            <Stage
              icon={Download}
              label="Get the reading model"
              detail={
                downloading
                  ? status.modelTotal
                    ? `${fmtMB(status.modelLoaded)} of ${fmtMB(status.modelTotal)}, once only`
                    : 'Connecting…'
                  : status.device === 'webgpu'
                    ? 'Running on your graphics chip'
                    : 'Running on your processor'
              }
              state={downloading ? 'active' : 'done'}
            />
            <Stage
              icon={Layers}
              label="Group messages into moments"
              detail={`${status.messageCount.toLocaleString()} messages into ${n.toLocaleString()} moments`}
              state="done"
            />
            <Stage
              icon={Cpu}
              label="Read every moment"
              detail={
                status.phase === 'reading'
                  ? `${doneWindows.toLocaleString()} of ${n.toLocaleString()}${eta ? ` · ${eta}` : ''}`
                  : downloading
                    ? 'Starts after the download'
                    : `${n.toLocaleString()} read`
              }
              state={status.phase === 'reading' ? 'active' : downloading ? 'todo' : 'done'}
            />
            <Stage
              icon={HardDrive}
              label="Save on this device"
              detail="So reopening this chat is instant"
              state={justFinished ? 'done' : status.phase === 'saving' ? 'active' : 'todo'}
            />
          </ol>
        </div>
      </div>

      {!justFinished && (
        <div className="border-t border-white/[0.05] px-5 py-3 sm:px-6">
          <p key={explainer} className="line-swap text-xs leading-relaxed text-[#a1a1ab]">
            {explainer}
          </p>
        </div>
      )}
    </div>
  )
}
