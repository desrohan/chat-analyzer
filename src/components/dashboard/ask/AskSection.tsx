import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, ArrowUp, Gift, MapPinned, MessageCircleQuestion, RotateCw, Trash2 } from 'lucide-react'
import type { ChatContext, Conversation } from '@/types'
import { computeAnalysis } from '@/lib/metrics'
import { computeInsights } from '@/lib/insights'
import { getChatIndex, prefersSavingData, type IndexStatus } from '@/lib/ask/engine'
import { clearAllIndexes } from '@/lib/ask/indexStore'
import { buildAskPayload, retrieve } from '@/lib/ask/payload'
import {
  FREEFORM_BUDGET,
  GIFT_PRESET,
  QUICK_PRESETS,
  TRIP_PRESET,
  fill,
  freeformProbes,
  type AskMode,
  type Preset,
  type Probe,
} from '@/lib/ask/presets'
import { AskError, askChat, type AskErrorKind } from '@/lib/ask/client'
import type { AskAnswer } from '@/lib/ask/schema'
import { track } from '@/lib/analytics'
import { ReadingCard } from '@/components/dashboard/ask/ReadingCard'
import { AnswerView } from '@/components/dashboard/ask/AnswerView'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'

export interface AskTurnState {
  id: number
  /** kept so a failed turn can be retried exactly */
  req: AskRequest
  question: string
  mode: AskMode
  status: 'pending' | 'done' | 'error'
  stage?: 'searching' | 'writing'
  answer?: AskAnswer
  error?: AskErrorKind
  retrieval?: 'hybrid' | 'keyword'
  sent?: number
}

export interface AskRequest {
  question: string
  mode: AskMode
  probes: Probe[]
  budget: number
  target?: string
  presetId: string
}

let turnSeq = 0

const ERROR_TEXT: Record<AskErrorKind, string> = {
  rate_limited: 'Too many questions in a row. Wait a minute and try again.',
  offline: 'Could not reach the server. Check your connection.',
  failed: 'The answer could not be written this time. Try again.',
  not_configured: 'Ask is not available on this deployment right now.',
}

function useChatIndex(conv: Conversation) {
  const index = useMemo(() => getChatIndex(conv), [conv])
  const [status, setStatus] = useState<IndexStatus>(index.status)
  useEffect(() => {
    const unsub = index.subscribe(setStatus)
    void index.tryCache().then((hit) => {
      // big download: don't start it by ourselves on a metered connection
      if (!hit && !prefersSavingData()) void index.build()
    })
    return () => {
      unsub()
      index.pause()
    }
  }, [index])
  return { index, status }
}

function PendingTurn({ stage, moments, keywordOnly }: { stage: 'searching' | 'writing'; moments: number; keywordOnly: boolean }) {
  return (
    <div className="flex items-center gap-3 text-[13px] text-[#a1a1ab]">
      <span className="think-dots" aria-hidden>
        <span />
        <span />
        <span />
      </span>
      <span key={stage} className="line-swap">
        {stage === 'searching'
          ? `Searching ${moments.toLocaleString()} moments ${keywordOnly ? 'by keyword' : 'by meaning and keyword'}…`
          : 'Reading what came up and writing the answer…'}
      </span>
    </div>
  )
}

export function AskSection({
  conv,
  chatContext,
  turns,
  onTurns,
  consent,
  onConsent,
}: {
  conv: Conversation
  chatContext: ChatContext
  turns: AskTurnState[]
  onTurns: (fn: (prev: AskTurnState[]) => AskTurnState[]) => void
  consent: boolean
  onConsent: () => void
}) {
  const { index, status } = useChatIndex(conv)
  const [draft, setDraft] = useState('')
  const [pending, setPending] = useState<AskRequest | null>(null)
  const [cleared, setCleared] = useState(false)
  const busy = turns.some((t) => t.status === 'pending')
  const threadEnd = useRef<HTMLDivElement>(null)

  // Ask always looks at the whole chat, whatever range the dashboard shows.
  const full = useMemo(() => {
    const analysis = computeAnalysis(conv.messages)
    return { analysis, insights: computeInsights(analysis) }
  }, [conv])
  const people = full.analysis.people.map((p) => p.name)
  const giftCandidates = useMemo(() => {
    const others = people.filter((p) => p !== 'You')
    return others.length ? others : people
  }, [people])

  // gift and trip are just preset questions, so they sit with the other starters
  const starters = [
    ...giftCandidates.slice(0, 3).map((name) => ({
      key: `gift-${name}`,
      label: `Find a gift for ${name}`,
      icon: Gift,
      run: () => request(fromPreset(GIFT_PRESET, name)),
    })),
    { key: 'trip', label: 'Plan a trip together', icon: MapPinned, run: () => request(fromPreset(TRIP_PRESET)) },
    ...QUICK_PRESETS.map((p) => ({ key: p.id, label: p.title, icon: MessageCircleQuestion, run: () => request(fromPreset(p)) })),
  ]

  useEffect(() => {
    if (turns.length) threadEnd.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [turns.length])

  function fromPreset(p: Preset, target?: string): AskRequest {
    return {
      question: fill(p.question, target ?? 'them'),
      mode: p.mode,
      probes: p.probes,
      budget: p.budget,
      target,
      presetId: p.id,
    }
  }

  function fromText(text: string): AskRequest {
    const prev = [...turns].reverse().find((t) => t.status === 'done')
    return {
      question: text,
      mode: 'freeform',
      probes: freeformProbes(text, prev?.question),
      budget: FREEFORM_BUDGET,
      presetId: 'freeform',
    }
  }

  function request(req: AskRequest) {
    if (busy) return
    if (!consent) {
      setPending(req)
      return
    }
    void run(req)
  }

  async function run(req: AskRequest) {
    const id = ++turnSeq
    const keywordOnly = !index.hasVectors
    const retrieval = keywordOnly ? 'keyword' : 'hybrid'
    const history = turns
      .filter((t) => t.status === 'done' && t.answer)
      .map((t) => ({ question: t.question, answer: t.answer!.answer }))
    onTurns((prev) => [...prev, { id, req, question: req.question, mode: req.mode, status: 'pending', stage: 'searching' }])
    const update = (patch: Partial<AskTurnState>) =>
      onTurns((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)))

    try {
      const excerpts = await retrieve(index, req.probes, req.budget, req.target)
      const sent = excerpts.reduce((s, e) => s + e.messages.length, 0)
      update({ stage: 'writing', sent, retrieval })
      const payload = buildAskPayload({
        mode: req.mode,
        question: req.question,
        target: req.target,
        conv,
        analysis: full.analysis,
        insights: full.insights,
        chatContext,
        history,
        retrieval,
        excerpts,
      })
      const answer = await askChat(payload)
      update({ status: 'done', answer })
      track('ask_answered', { preset: req.presetId, retrieval, confidence: answer.confidence })
    } catch (e) {
      const kind = e instanceof AskError ? e.kind : 'failed'
      update({ status: 'error', error: kind })
      track('ask_failed', { preset: req.presetId, kind })
    }
  }

  // the ⌘K menu can start a question from anywhere on the page
  const runFromMenu = useRef<(d: { preset?: string; text?: string }) => void>(() => {})
  runFromMenu.current = (d) => {
    if (d.text) return request(fromText(d.text))
    const preset =
      d.preset === 'gift' ? GIFT_PRESET : d.preset === 'trip' ? TRIP_PRESET : QUICK_PRESETS.find((p) => p.id === d.preset)
    if (preset) request(fromPreset(preset, preset === GIFT_PRESET ? giftCandidates[0] : undefined))
  }
  useEffect(() => {
    const on = (e: Event) => runFromMenu.current((e as CustomEvent).detail)
    window.addEventListener('ask:run', on)
    return () => window.removeEventListener('ask:run', on)
  }, [])

  function submitDraft() {
    const q = draft.trim()
    if (!q || busy) return
    setDraft('')
    request(fromText(q))
  }

  function retry(turn: AskTurnState) {
    onTurns((prev) => prev.filter((t) => t.id !== turn.id))
    request(turn.req)
  }

  const chip = statusChip(status, index.corpus.windows.length)
  const forget = (
    <button
      onClick={() => {
        void clearAllIndexes()
        setCleared(true)
      }}
      disabled={cleared}
      className="inline-flex items-center gap-1.5 text-[12px] text-[#71717a] transition-colors hover:text-[#fafafa] disabled:hover:text-[#71717a]"
    >
      <Trash2 className="h-3 w-3" strokeWidth={1.75} />
      {cleared ? 'Removed from this device' : 'Forget saved reading'}
    </button>
  )

  return (
    <section id="ask" className="rise-in">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="display text-[32px] leading-tight text-[#fafafa]">Ask your chat</h1>
          <p className="mt-1.5 max-w-[62ch] text-[14px] text-[#8b8b94]">
            Your device searches the whole chat and sends only the messages that matter for your question. Never the whole chat.
          </p>
        </div>
        <span className="hidden items-center gap-2 rounded-full border border-white/[0.08] bg-[#111113] px-3 py-1.5 text-[12px] text-[#a1a1aa] lg:inline-flex">
          <span className="relative flex h-2 w-2">
            {chip.live && <span className="absolute inset-0 rounded-full opacity-60 motion-safe:animate-ping" style={{ background: chip.color }} />}
            <span className="relative h-2 w-2 rounded-full" style={{ background: chip.color }} />
          </span>
          <span className="tnum">{chip.label}</span>
        </span>
      </div>

      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
        {/* conversation */}
        <div className="min-w-0">
          {(status.phase === 'downloading' || status.phase === 'reading' || status.phase === 'saving' || status.phase === 'idle' || status.phase === 'error') && (
            <MobileReading status={status} onStart={() => void index.build()} />
          )}

          {turns.length === 0 ? (
            <div className="rounded-2xl border border-white/[0.08] bg-[#111113] p-5 sm:p-8">
              <p className="text-[17px] font-semibold tracking-[-0.02em] text-[#fafafa]">Start with a question</p>
              <p className="mt-1 text-[13px] text-[#8b8b94]">Or pick one of these. Answers quote the messages they are based on.</p>
              <div className="mt-5 grid gap-2 sm:mt-6 sm:grid-cols-2">
                {starters.map((st) => (
                  <button key={st.key} onClick={st.run} disabled={busy} className="suggestion">
                    <st.icon className="h-4 w-4 shrink-0 text-[#71717a]" strokeWidth={1.75} />
                    <span>{st.label}</span>
                    <ArrowRight className="ml-auto h-3.5 w-3.5 shrink-0 text-[#3f3f46]" strokeWidth={1.75} />
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-10">
              {turns.map((t) => (
                <div key={t.id} className="space-y-5">
                  <div className="flex justify-end">
                    <p className="max-w-[85%] rounded-2xl rounded-br-md bg-[#27272a] px-4 py-2.5 text-[14px] leading-relaxed text-[#fafafa] [overflow-wrap:anywhere]">
                      {t.question}
                    </p>
                  </div>
                  <div>
                    {t.status === 'pending' && (
                      <PendingTurn stage={t.stage ?? 'searching'} moments={index.corpus.windows.length} keywordOnly={!index.hasVectors} />
                    )}
                    {t.status === 'error' && (
                      <div className="flex flex-wrap items-center gap-3">
                        <p className="text-[13px] text-[#f0a8a8]">{ERROR_TEXT[t.error ?? 'failed']}</p>
                        <button onClick={() => retry(t)} disabled={busy} className="btn btn-secondary !px-3 !py-1.5 text-xs">
                          <RotateCw className="h-3.5 w-3.5" strokeWidth={1.75} /> Try again
                        </button>
                      </div>
                    )}
                    {t.status === 'done' && t.answer && (
                      <AnswerView
                        answer={t.answer}
                        mode={t.mode}
                        people={people}
                        retrieval={t.retrieval ?? 'keyword'}
                        sent={t.sent ?? 0}
                        onFollowUp={(q) => request(fromText(q))}
                      />
                    )}
                  </div>
                </div>
              ))}
              <div ref={threadEnd} />
            </div>
          )}

          {/* composer: pinned to the bottom of the screen while you scroll the thread */}
          <div className="sticky bottom-[68px] z-10 -mx-2 mt-8 bg-[#09090b] px-2 pb-2 pt-3 md:bottom-0 md:pb-5">
            {turns.length > 0 && (
              <div className="no-scrollbar -mx-1 mb-2 flex gap-1.5 overflow-x-auto px-1 pb-0.5">
                {starters.map((st) => (
                  <button key={st.key} onClick={st.run} disabled={busy} className="ask-chip inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap bg-[#111113]">
                    <st.icon className="h-3.5 w-3.5 text-[#71717a]" strokeWidth={1.75} />
                    {st.label}
                  </button>
                ))}
              </div>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault()
                submitDraft()
              }}
              className="flex items-end gap-2 rounded-2xl border border-white/[0.1] bg-[#18181b] p-2 pl-4 shadow-[0_16px_40px_-12px_rgba(0,0,0,0.9)] transition-colors focus-within:border-[#8b7cf5]/60"
            >
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    submitDraft()
                  }
                }}
                rows={1}
                maxLength={300}
                aria-label="Ask a question about this chat"
                placeholder={turns.length ? 'Ask a follow-up' : 'Ask anything about this chat'}
                className="max-h-32 min-h-[40px] flex-1 resize-none bg-transparent py-2.5 text-[14.5px] text-[#fafafa] placeholder:text-[#52525b] focus:outline-none"
              />
              <button type="submit" disabled={!draft.trim() || busy} aria-label="Ask" className="btn btn-primary h-10 w-10 shrink-0 justify-center !p-0 disabled:opacity-40">
                <ArrowUp className="h-4 w-4" strokeWidth={2} />
              </button>
            </form>
          </div>
          <p className="mt-3 text-[11.5px] leading-relaxed text-[#52525b]">
            Each question sends up to {GIFT_PRESET.budget} matching messages and your chat statistics to the AI. Nothing is stored.
            Answers describe patterns in the chat, not what anyone feels.
          </p>
        </div>

        {/* rail: reading status */}
        <aside className="hidden lg:sticky lg:top-[76px] lg:block">
          <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#111113]">
            <ReadingCard index={index} status={status} people={people} onStart={() => void index.build()} compact />
            {status.phase === 'ready' && (
              <div className="p-4">
                <p className="text-[12.5px] leading-relaxed text-[#8b8b94]">
                  Read {index.corpus.windows.length.toLocaleString()} moments from {status.messageCount.toLocaleString()} messages
                  {status.fromCache ? ', loaded from this device.' : ', on this device.'}
                </p>
                <div className="mt-3">{forget}</div>
              </div>
            )}
          </div>
        </aside>
      </div>

      <AlertDialog open={pending !== null} onOpenChange={(o) => !o && setPending(null)}>
        <AlertDialogContent className="border-white/[0.08] bg-[#111113] text-[#fafafa]">
          <AlertDialogHeader>
            <AlertDialogTitle>Send matching messages to the AI?</AlertDialogTitle>
            <AlertDialogDescription className="leading-relaxed text-[#a1a1aa]">
              Your device searches the whole chat and picks the messages that matter for your question, usually 90 to
              160 of them. Those, plus your chat statistics, go to our server and on to the AI provider to write the
              answer. <b className="text-[#d4d4d8]">Nothing is stored or logged.</b> The search itself, and everything
              else on this page, stays on your device.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="btn btn-secondary border-white/[0.08]">Not now</AlertDialogCancel>
            <AlertDialogAction
              className="btn btn-primary"
              onClick={() => {
                const req = pending
                setPending(null)
                onConsent()
                if (req) void run(req)
              }}
            >
              Send and answer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  )
}

/** Phones: a slim progress card instead of the full memory map, so the questions stay in view. */
function MobileReading({ status, onStart }: { status: IndexStatus; onStart: () => void }) {
  const idle = status.phase === 'idle' || status.phase === 'error'
  const pct =
    status.phase === 'downloading'
      ? status.modelTotal
        ? Math.round((status.modelLoaded / status.modelTotal) * 100)
        : 0
      : Math.round((status.done / Math.max(1, status.total)) * 100)
  const label =
    status.phase === 'error'
      ? 'Search by meaning could not start'
      : status.phase === 'idle'
        ? 'Search by meaning is off'
        : status.phase === 'downloading'
          ? 'Getting the reading model'
          : status.phase === 'saving'
            ? 'Saving on this device'
            : 'Reading your chat'
  return (
    <div className="mb-6 rounded-2xl border border-white/[0.08] bg-[#111113] p-4 lg:hidden">
      <div className="flex items-center justify-between gap-3 text-[13px]">
        <span className="font-medium text-[#fafafa]">{label}</span>
        {idle ? (
          <button onClick={onStart} className="btn btn-secondary !px-2.5 !py-1 text-[12px]">
            {status.phase === 'error' ? 'Try again' : 'Start'}
          </button>
        ) : (
          <span className="tnum text-[#a1a1aa]">{pct}%</span>
        )}
      </div>
      {!idle && (
        <div className="ask-bar mt-2.5">
          <span style={{ width: `${pct}%` }} />
        </div>
      )}
      <p className="mt-2 text-[12px] leading-relaxed text-[#71717a]">On your phone, nothing uploaded. You can ask already.</p>
    </div>
  )
}

function statusChip(status: IndexStatus, moments: number): { label: string; color: string; live: boolean } {
  switch (status.phase) {
    case 'ready':
      return {
        label: `Search by meaning ready · ${moments.toLocaleString()} moments`,
        color: '#4ade80',
        live: false,
      }
    case 'downloading':
      return { label: 'Getting the reading model', color: '#8b7cf5', live: true }
    case 'reading':
      return {
        label: `Reading your chat · ${Math.round((status.done / Math.max(1, status.total)) * 100)}%`,
        color: '#8b7cf5',
        live: true,
      }
    case 'saving':
      return { label: 'Saving on this device', color: '#8b7cf5', live: true }
    case 'error':
      return { label: 'Keyword search only', color: '#fbbf24', live: false }
    default:
      return { label: 'Keyword search only', color: '#63636e', live: false }
  }
}
