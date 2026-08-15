import { useState } from 'react'
import { ArrowRight, BookOpen, Lock } from 'lucide-react'
import type { ChatContext, Conversation } from '@/types'
import type { IngestProgress } from '@/lib/parse/ingest'
import { ingestFilesInWorker } from '@/lib/parse/ingestClient'
import { generateDemoConversation, generateDemoGroup } from '@/lib/demo'
import { messageCountBucket, track } from '@/lib/analytics'
import Dropzone from '@/components/Dropzone'
import GuideDialog from '@/components/GuideDialog'
import SessionSetup from '@/components/SessionSetup'
import ContextPicker from '@/components/ContextPicker'
import Dashboard from '@/components/dashboard/Dashboard'
import '../App.css'

interface LoadedState {
  conversations: Conversation[]
  warnings: string[]
}

const FEATURES: [string, string][] = [
  ['The Report (AI narrative)', 'An optional AI-written story of your chat — diagnosis, historical moments, rivalries, verdict. Opt-in; sends sampled excerpts to our server.'],
  ['Streaks and silences', 'Consecutive-day runs, the gaps between them, and who broke each gap.'],
  ['Reply-speed science', 'Median response time per person, and how it drifts month to month.'],
  ['Double texting', 'Who follows up before getting a reply, counted and plotted over time.'],
  ['Sentiment and effort', 'Positivity trends, compliments, apologies, and questions asked.'],
  ['Word clouds and emojis', 'Signature vocabulary per person, plus the emojis they lean on.'],
  ['PDF report', 'A clean multi-page A4 export with every chart explained in plain language.'],
]

export default function Home() {
  const [loaded, setLoaded] = useState<LoadedState | null>(null)
  const [session, setSession] = useState<Conversation[] | null>(null)
  const [chatContext, setChatContext] = useState<ChatContext | null>(null)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState<IngestProgress | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [guideOpen, setGuideOpen] = useState(false)

  async function handleFiles(files: FileList) {
    setBusy(true)
    setError(null)
    setProgress(null)
    try {
      const result = await ingestFilesInWorker(Array.from(files), setProgress)
      setLoaded(result)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not parse those files.')
    } finally {
      setBusy(false)
      setProgress(null)
    }
  }

  function loadDemo() {
    setError(null)
    setLoaded({ conversations: [generateDemoConversation(), generateDemoGroup()], warnings: [] })
  }

  if (loaded && session && chatContext) {
    return (
      <>
        <Dashboard
          conversations={session}
          warnings={loaded.warnings}
          initialContext={chatContext}
          onReset={() => {
            setLoaded(null)
            setSession(null)
            setChatContext(null)
          }}
          onOpenGuide={() => setGuideOpen(true)}
        />
        <GuideDialog open={guideOpen} onOpenChange={setGuideOpen} />
      </>
    )
  }

  if (loaded && session) {
    return (
      <ContextPicker
        participantCount={session[0]?.participants.length ?? 2}
        onSelect={setChatContext}
        onBack={() => setSession(null)}
      />
    )
  }

  if (loaded) {
    return (
      <SessionSetup
        conversations={loaded.conversations}
        onContinue={(convs) => {
          for (const c of convs) {
            track('chat_analyzed', {
              platform: c.platform,
              message_count: messageCountBucket(c.messages.length),
              participants: c.participants.length,
            })
          }
          setSession(convs)
        }}
        onBack={() => setLoaded(null)}
      />
    )
  }

  return (
    <div className="grain min-h-[100dvh]">
      {/* minimal top nav */}
      <header className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-sm bg-[#8b7cf5]" />
          <span className="text-sm font-bold tracking-tight text-[#f2f2f5]">Chat Analyzer</span>
        </div>
        <button onClick={() => setGuideOpen(true)} className="btn btn-secondary !px-3 !py-1.5 text-xs">
          <BookOpen className="h-3.5 w-3.5" strokeWidth={1.75} /> Export guide
        </button>
      </header>

      <main className="mx-auto max-w-5xl px-4">
        {/* hero: headline max 2 lines, subtext max 20 words, one primary action */}
        <section className="pt-16 text-center sm:pt-20">
          <p className="mx-auto mb-6 w-fit rounded-full border border-[#8b7cf5]/30 bg-[#8b7cf5]/10 px-4 py-1.5 text-xs font-medium text-[#c7bdfc]">
            Free during beta — AI reports launch at ₹299 on Aug 23
          </p>
          <h1 className="mx-auto max-w-3xl text-balance text-4xl font-bold leading-[1.08] tracking-[-0.02em] text-[#f2f2f5] sm:text-5xl">
            Your chats, turned into honest statistics
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-pretty text-base leading-relaxed text-[#a1a1ab]">
            Drop an Instagram or WhatsApp export. Get 30+ relationship analytics computed on your
            device — plus an optional AI-written narrative report.
          </p>

          <div className="mx-auto mt-10 max-w-2xl">
            <Dropzone busy={busy} progress={progress} onFiles={handleFiles} />
            {error && (
              <p className="mt-3 rounded-xl border border-[#d95555]/25 bg-[#d95555]/10 px-4 py-3 text-left text-sm leading-relaxed text-[#f0a8a8]">
                {error}
              </p>
            )}
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button onClick={loadDemo} className="btn btn-primary">
              Try the demo <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
            </button>
            <button onClick={() => setGuideOpen(true)} className="btn btn-secondary">
              How do I get my data?
            </button>
          </div>

          <p className="mt-5 flex items-center justify-center gap-1.5 text-xs text-[#63636e]">
            <Lock className="h-3 w-3" strokeWidth={1.75} />
            No accounts, no paywall — the analytics never leave your device
          </p>
        </section>

        {/* feature list: divided rows, not identical cards */}
        <section className="mx-auto mt-24 max-w-3xl pb-24 sm:mt-32">
          <h2 className="text-xl font-semibold tracking-tight text-[#f2f2f5]">What you will see</h2>
          <div className="mt-6 divide-y divide-white/[0.07] border-y border-white/[0.07]">
            {FEATURES.map(([title, desc]) => (
              <div key={title} className="grid gap-1 py-4 sm:grid-cols-[220px_1fr] sm:gap-6">
                <p className="text-sm font-semibold text-[#f2f2f5]">{title}</p>
                <p className="text-sm leading-relaxed text-[#a1a1ab]">{desc}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <GuideDialog open={guideOpen} onOpenChange={setGuideOpen} />
    </div>
  )
}
