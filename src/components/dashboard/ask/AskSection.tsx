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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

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
  const [giftFor, setGiftFor] = useState(giftCandidates[0] ?? '')
  useEffect(() => {
    if (!giftCandidates.includes(giftFor)) setGiftFor(giftCandidates[0] ?? '')
  }, [giftCandidates, giftFor])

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
    document.getElementById('ask')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    if (d.text) return request(fromText(d.text))
    const preset =
      d.preset === 'gift' ? GIFT_PRESET : d.preset === 'trip' ? TRIP_PRESET : QUICK_PRESETS.find((p) => p.id === d.preset)
    if (preset) request(fromPreset(preset, preset === GIFT_PRESET ? giftFor : undefined))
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

  return (
    <section id="ask" className="rise-in scroll-mt-24 space-y-4">
      <div>
        <h2 className="display text-[28px] leading-tight text-[#f2f2f5]">Ask your chat</h2>
        <p className="mt-1 max-w-[65ch] text-[13px] leading-relaxed text-[#63636e]">
          Ask anything about this chat. Your device searches all of it and sends only the messages that matter for
          your question to the AI, never the whole chat.
        </p>
      </div>

      <div className="surface overflow-hidden rounded-2xl">
        {/* panel header: what the search can do right now */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-white/[0.07] px-5 py-3 sm:px-6">
          <span className="inline-flex items-center gap-2 text-xs text-[#a1a1ab]">
            <span className="relative flex h-2 w-2">
              {chip.live && <span className="absolute inset-0 motion-safe:animate-ping rounded-full opacity-60" style={{ background: chip.color }} />}
              <span className="relative h-2 w-2 rounded-full" style={{ background: chip.color }} />
            </span>
            <span className="tnum">{chip.label}</span>
          </span>
          {status.phase === 'ready' && index.corpus.windows.length > 0 && (
            <button
              onClick={() => {
                void clearAllIndexes()
                setCleared(true)
              }}
              disabled={cleared}
              className="ml-auto inline-flex items-center gap-1.5 text-[11px] text-[#63636e] transition-colors hover:text-[#f2f2f5] disabled:hover:text-[#63636e]"
            >
              <Trash2 className="h-3 w-3" strokeWidth={1.75} />
              {cleared ? 'Removed from this device' : 'Forget saved reading'}
            </button>
          )}
        </div>

        <ReadingCard index={index} status={status} people={people} onStart={() => void index.build()} />

        {/* the two built-in tools */}
        <div className="grid gap-px border-b border-white/[0.07] bg-white/[0.07] md:grid-cols-2">
          <div className="ask-tool">
            <div className="flex items-center gap-2">
              <Gift className="h-4 w-4 text-[#8b7cf5]" strokeWidth={1.75} />
              <p className="text-sm font-semibold text-[#f2f2f5]">{GIFT_PRESET.title}</p>
            </div>
            <p className="text-[13px] leading-relaxed text-[#a1a1ab]">{GIFT_PRESET.blurb}</p>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              {giftCandidates.length > 1 && (
                <Select value={giftFor} onValueChange={setGiftFor}>
                  <SelectTrigger className="h-8 w-40 rounded-[10px] border-white/[0.09] bg-[#17171f] text-xs text-[#f2f2f5]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="border-white/[0.09] bg-[#17171f] text-[#f2f2f5]">
                    {giftCandidates.map((p) => (
                      <SelectItem key={p} value={p}>
                        For {p}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              <button
                onClick={() => request(fromPreset(GIFT_PRESET, giftFor))}
                disabled={busy || !giftFor}
                className="btn btn-primary !px-3 !py-1.5 text-xs disabled:opacity-50"
              >
                Find a gift for {giftFor} <ArrowRight className="ask-tool-arrow h-3.5 w-3.5" strokeWidth={1.75} />
              </button>
            </div>
          </div>

          <button onClick={() => request(fromPreset(TRIP_PRESET))} disabled={busy} className="ask-tool disabled:opacity-60">
            <div className="flex items-center gap-2">
              <MapPinned className="h-4 w-4 text-[#8b7cf5]" strokeWidth={1.75} />
              <p className="text-sm font-semibold text-[#f2f2f5]">{TRIP_PRESET.title}</p>
            </div>
            <p className="text-[13px] leading-relaxed text-[#a1a1ab]">{TRIP_PRESET.blurb}</p>
            <span className="mt-1 inline-flex items-center gap-1.5 py-1.5 text-xs font-semibold text-[#c7bdfc]">
              Plan a trip <ArrowRight className="ask-tool-arrow h-3.5 w-3.5" strokeWidth={1.75} />
            </span>
          </button>
        </div>

        {/* thread */}
        {turns.length > 0 && (
          <div className="divide-y divide-white/[0.06]">
            {turns.map((t) => (
              <div key={t.id} className="space-y-5 px-5 py-6 sm:px-6">
                <div className="flex justify-end">
                  <p className="max-w-[85%] rounded-2xl rounded-br-md bg-[#8b7cf5] px-4 py-2 text-sm leading-relaxed text-white">
                    {t.question}
                  </p>
                </div>
                <div className="max-w-3xl">
                  {t.status === 'pending' && (
                    <PendingTurn
                      stage={t.stage ?? 'searching'}
                      moments={index.corpus.windows.length}
                      keywordOnly={!index.hasVectors}
                    />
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

        {/* composer */}
        <div className="border-t border-white/[0.07] bg-[#0f0f14] px-5 py-4 sm:px-6">
          {turns.length === 0 && (
            <div className="mb-3 flex flex-wrap gap-2">
              {QUICK_PRESETS.map((p) => (
                <button key={p.id} onClick={() => request(fromPreset(p))} disabled={busy} className="ask-chip">
                  {p.title}
                </button>
              ))}
            </div>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault()
              submitDraft()
            }}
            className="flex items-end gap-2 rounded-xl border border-white/[0.09] bg-[#121218] p-1.5 pl-3 transition-colors focus-within:border-[#8b7cf5]/60"
          >
            <MessageCircleQuestion className="mb-2.5 h-4 w-4 shrink-0 text-[#4a4a55]" strokeWidth={1.75} />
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
              className="max-h-32 min-h-[36px] flex-1 resize-none bg-transparent py-2 text-sm text-[#f2f2f5] placeholder:text-[#4a4a55] focus:outline-none"
            />
            <button
              type="submit"
              disabled={!draft.trim() || busy}
              aria-label="Ask"
              className="btn btn-primary h-9 w-9 shrink-0 justify-center !p-0 disabled:opacity-40"
            >
              <ArrowUp className="h-4 w-4" strokeWidth={2} />
            </button>
          </form>
          <p className="mt-2.5 text-[11px] leading-relaxed text-[#4a4a55]">
            Each question sends up to {GIFT_PRESET.budget} matching messages and your chat statistics to the AI. Nothing
            is stored. Answers describe patterns in the chat, not what anyone feels.
          </p>
        </div>
      </div>

      <AlertDialog open={pending !== null} onOpenChange={(o) => !o && setPending(null)}>
        <AlertDialogContent className="border-white/[0.09] bg-[#121218] text-[#f2f2f5]">
          <AlertDialogHeader>
            <AlertDialogTitle>Send matching messages to the AI?</AlertDialogTitle>
            <AlertDialogDescription className="leading-relaxed text-[#a1a1ab]">
              Your device searches the whole chat and picks the messages that matter for your question, usually 90 to
              160 of them. Those, plus your chat statistics, go to our server and on to the AI provider to write the
              answer. <b className="text-[#d4d4dc]">Nothing is stored or logged.</b> The search itself, and everything
              else on this page, stays on your device.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="btn btn-secondary border-white/[0.09]">Not now</AlertDialogCancel>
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

function statusChip(status: IndexStatus, moments: number): { label: string; color: string; live: boolean } {
  switch (status.phase) {
    case 'ready':
      return {
        label: `Search by meaning ready · ${moments.toLocaleString()} moments${status.fromCache ? ' · loaded from this device' : ''}`,
        color: '#4ade80',
        live: false,
      }
    case 'downloading':
      return { label: 'Getting the reading model · keyword search works now', color: '#8b7cf5', live: true }
    case 'reading':
      return {
        label: `Reading ${Math.round((status.done / Math.max(1, status.total)) * 100)}% · keyword search works now`,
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
