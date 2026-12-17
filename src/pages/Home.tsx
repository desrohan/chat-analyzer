import { useState } from 'react'
import { Link } from 'react-router'
import { ArrowRight, BookOpen, EyeOff, HardDrive, Lock, Sparkles } from 'lucide-react'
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
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'
import '../App.css'

interface LoadedState {
  conversations: Conversation[]
  warnings: string[]
}

const STEPS: [string, string][] = [
  ['Export your chat', 'Instagram: Accounts Center, download your information as JSON. WhatsApp: chat settings, export chat. The built-in guide walks you through it.'],
  ['Drop it in', 'The ZIP, loose message files, or a whole folder. We figure out the format, the platform, and the people.'],
  ['See everything', 'A full analytics dashboard in seconds, plus an optional AI-written narrative report of your relationship.'],
]

const FEATURES: [string, string][] = [
  ['The Report (AI narrative)', 'An optional AI-written story of your chat: the diagnosis, historical moments, rivalries, the unsaid, and a verdict. Opt-in; sends sampled excerpts to our server.'],
  ['Ask your chat', 'Ask anything: what to get them for their birthday, where to go on a trip, why you always text first. Your device searches the whole chat and sends only the messages that match. Opt-in.'],
  ['Streaks and silences', 'Consecutive-day runs, the gaps between them, and who broke each gap.'],
  ['Reply-speed science', 'Median response time per person, and how it drifts month to month.'],
  ['Double texting', 'Who follows up before getting a reply, counted and plotted over time.'],
  ['Ghost radar and initiations', 'Who starts conversations after long silences, and who lets them die.'],
  ['Sentiment and effort', 'Positivity trends, compliments, apologies, and questions asked.'],
  ['Word clouds and emojis', 'Signature vocabulary per person, plus the emojis they lean on.'],
  ['Late-night index', 'When each of you actually talks, hour by hour, including the 2am confessions.'],
  ['PDF report', 'A clean multi-page A4 export with every chart explained in plain language.'],
]

const SECURITY: [typeof HardDrive, string, string][] = [
  [HardDrive, 'Analyzed on your device', 'Parsing and every statistic run in your browser. For the analytics dashboard, your messages never touch a server.'],
  [EyeOff, 'No accounts, no profiles', 'No sign-up, no email, no password. There is no account to hack because there is no account.'],
  [Lock, 'Nothing stored on our side', 'We keep no copy of your messages, on any server, anywhere. Ask saves its search index only in your own browser, and you can clear it.'],
  [Sparkles, 'AI features are opt-in', 'Only if you ask for the report or a question, a limited set of messages goes to our AI provider, held in memory for the request and never stored.'],
]

const FAQS: [string, string][] = [
  ['Is it really free?', 'Yes. Every analytic on the dashboard is free, forever. During the beta the AI narrative report is free too. Pricing for the report launches Aug 23, and the analytics stay free.'],
  ['Do you store my messages?', 'No. Your export is parsed in your browser and the statistics are computed on your device. If you request the AI report, a small sample of excerpts is sent to our AI provider to write it, held in memory for that request only, and never stored.'],
  ['Where do I get my chat export?', 'For Instagram: Accounts Center, then "Download your information", choose JSON. For WhatsApp: open the chat, tap the name, then "Export chat". The in-app guide has the full walkthrough for both.'],
  ['Which platforms are supported?', 'Instagram and WhatsApp exports, as a ZIP, loose message files, or a whole folder. Group chats and one-to-one chats both work.'],
  ['What does the AI report actually do?', 'It reads your computed stats plus a few hundred sampled messages and writes a narrative: the dynamic between you, the moments that mattered, the patterns nobody says out loud, and a verdict.'],
  ['How does Ask your chat work?', 'A small model downloads once and reads your chat inside your browser, so it can find messages by meaning, not just exact words. When you ask something, it picks the messages that matter and only those go to the AI. Reading takes a minute or two for most chats, and keyword search works while it runs.'],
  ['What changes on Aug 23?', 'The beta ends and the AI report becomes a paid feature. Everything else, the full analytics dashboard, stays free.'],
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
      {/* sticky top nav */}
      <header className="sticky top-0 z-20 border-b border-white/[0.07] bg-[#0b0b0f]">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#8b7cf5]" />
            <span className="text-sm font-bold tracking-tight text-[#f2f2f5]">Chat Analyzer</span>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => setGuideOpen(true)} className="btn btn-secondary !px-3 !py-1.5 text-xs">
              <BookOpen className="h-3.5 w-3.5" strokeWidth={1.75} /> Export guide
            </button>
            <button onClick={loadDemo} className="btn btn-primary !px-3 !py-1.5 text-xs">
              Try demo <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4">
        {/* hero: headline max 2 lines, subtext max 20 words, one primary action */}
        <section className="pt-16 text-center sm:pt-20">
          <p className="mx-auto mb-6 w-fit rounded-full border border-[#8b7cf5]/30 bg-[#8b7cf5]/10 px-4 py-1.5 text-xs font-medium text-[#c7bdfc]">
            Free during beta  ·  Pricing launches Aug 23
          </p>
          <h1 className="mx-auto max-w-3xl text-balance text-4xl font-bold leading-[1.08] tracking-[-0.02em] text-[#f2f2f5] sm:text-5xl">
            Your chats, turned into honest statistics
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-pretty text-base leading-relaxed text-[#a1a1ab]">
            Drop an Instagram or WhatsApp export. Get 30+ relationship analytics computed on your
            device, plus an optional AI-written narrative report.
          </p>

          <div className="mx-auto mt-10 max-w-2xl">
            <Dropzone busy={busy} progress={progress} onFiles={handleFiles} />
            {error && (
              <p className="mt-3 rounded-xl border border-[#d95555]/25 bg-[#d95555]/10 px-4 py-3 text-left text-sm leading-relaxed text-[#f0a8a8]">
                {error}
              </p>
            )}
          </div>

          <p className="mt-5 flex items-center justify-center gap-1.5 text-xs text-[#63636e]">
            <Lock className="h-3 w-3" strokeWidth={1.75} />
            No accounts, no paywall. The analytics never leave your device.
          </p>
        </section>

        {/* how it works: one hairline grid, verb labels */}
        <section className="mx-auto mt-24 max-w-3xl sm:mt-32">
          <h2 className="text-xl font-semibold tracking-tight text-[#f2f2f5]">How it works</h2>
          <div className="mt-6 grid gap-px overflow-hidden rounded-2xl border border-white/[0.07] bg-white/[0.07] sm:grid-cols-3">
            {STEPS.map(([title, desc]) => (
              <div key={title} className="bg-[#121218] p-5">
                <p className="text-sm font-semibold text-[#f2f2f5]">{title}</p>
                <p className="mt-2 text-sm leading-relaxed text-[#a1a1ab]">{desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* feature list: divided rows, not identical cards */}
        <section className="mx-auto mt-24 max-w-3xl sm:mt-32">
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

        {/* real product screenshot from the demo chat */}
        <section className="mx-auto mt-24 max-w-4xl sm:mt-32">
          <h2 className="text-xl font-semibold tracking-tight text-[#f2f2f5]">See it in action</h2>
          <div className="surface mt-6 overflow-hidden rounded-2xl">
            <img
              src="/demo-charts.png"
              alt="The Chat Analyzer dashboard: monthly message trends per person and an hour-by-weekday activity heatmap"
              className="block w-full"
              loading="lazy"
            />
          </div>
          <p className="mt-3 text-xs text-[#63636e]">
            The real dashboard, rendered from the built-in demo chat.
          </p>
        </section>

        {/* security: split statement + fact grid */}
        <section className="mx-auto mt-24 max-w-3xl sm:mt-32">
          <div className="grid gap-10 sm:grid-cols-[1fr_1.4fr] sm:gap-12">
            <div>
              <h2 className="text-xl font-semibold tracking-tight text-[#f2f2f5]">
                Built for secrets you would never upload
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[#a1a1ab]">
                Your chats are the most personal data you own. So the default is simple: they stay
                with you.
              </p>
            </div>
            <div className="grid gap-6 sm:grid-cols-2">
              {SECURITY.map(([Icon, title, desc]) => (
                <div key={title}>
                  <Icon className="h-4 w-4 text-[#8b7cf5]" strokeWidth={1.75} />
                  <p className="mt-2.5 text-sm font-semibold text-[#f2f2f5]">{title}</p>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#a1a1ab]">{desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section className="mx-auto mt-24 max-w-3xl sm:mt-32">
          <h2 className="text-xl font-semibold tracking-tight text-[#f2f2f5]">Questions</h2>
          <Accordion type="single" collapsible className="mt-4">
            {FAQS.map(([q, a], i) => (
              <AccordionItem key={q} value={`q${i}`} className="border-white/[0.07]">
                <AccordionTrigger className="text-left text-sm font-semibold text-[#f2f2f5] hover:no-underline">
                  {q}
                </AccordionTrigger>
                <AccordionContent className="text-sm leading-relaxed text-[#a1a1ab]">
                  {a}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </section>

        {/* final CTA */}
        <section className="mx-auto mt-24 max-w-3xl pb-24 text-center sm:mt-32">
          <h2 className="text-2xl font-bold tracking-[-0.02em] text-[#f2f2f5]">
            See what your chats have been hiding
          </h2>
          <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-[#a1a1ab]">
            No sign-up. Try it on the demo chat, or drop your own export above.
          </p>
          <button onClick={loadDemo} className="btn btn-primary mt-6">
            Try the demo <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </section>
      </main>

      <footer className="border-t border-white/[0.07]">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-sm bg-[#8b7cf5]" />
            <span className="text-xs font-semibold text-[#a1a1ab]">Chat Analyzer</span>
          </div>
          <Link to="/privacy" className="text-xs text-[#63636e] transition-colors hover:text-[#f2f2f5]">
            Privacy policy
          </Link>
        </div>
      </footer>

      <GuideDialog open={guideOpen} onOpenChange={setGuideOpen} />
    </div>
  )
}
