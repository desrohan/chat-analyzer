import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { ArrowRight, BookOpen, EyeOff, HardDrive, Lock, Sparkles } from 'lucide-react'
import { computeAnalysis } from '@/lib/metrics'
import { computeInsights } from '@/lib/insights'
import { HeroScene } from '@/components/landing/HeroScene'
import { FeatureBento } from '@/components/landing/FeatureBento'
import { useInView } from '@/hooks/use-in-view'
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

const MORE: [string, string][] = [
  ['Double texting', 'Who follows up before getting a reply, month by month.'],
  ['Ghost radar', 'Who starts conversations after long silences.'],
  ['Sentiment', 'Positivity, compliments, apologies and questions asked.'],
  ['Emojis and links', 'The emojis you lean on and the sites you share.'],
  ['Combined chats', 'Merge Instagram and WhatsApp into one timeline.'],
  ['PDF export', 'A clean A4 report with every chart explained.'],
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

function Reveal({ children, className }: { children: React.ReactNode; className?: string }) {
  const { ref, inView } = useInView<HTMLDivElement>()
  return (
    <div ref={ref} data-in={inView} className={`reveal ${className ?? ''}`}>
      {children}
    </div>
  )
}

export default function Home() {
  const [loaded, setLoaded] = useState<LoadedState | null>(null)
  const [session, setSession] = useState<Conversation[] | null>(null)
  const [chatContext, setChatContext] = useState<ChatContext | null>(null)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState<IngestProgress | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [guideOpen, setGuideOpen] = useState(false)
  // each step of the flow starts at the top of the page
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [loaded, session, chatContext])

  // the landing visuals are computed from the demo chat, live, not screenshots
  const demo = useMemo(() => {
    const conv = generateDemoConversation()
    const a = computeAnalysis(conv.messages)
    return { conv, a, insights: computeInsights(a) }
  }, [])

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
      <header className="sticky top-0 z-20 border-b border-white/[0.07] bg-[#09090b]">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-5">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#8b7cf5]" />
            <span className="text-sm font-bold tracking-tight text-[#f2f2f5]">Chat Analyzer</span>
          </div>
          <nav className="hidden items-center gap-6 text-[13px] text-[#80808b] md:flex">
            <a href="#how" className="transition-colors hover:text-[#f2f2f5]">How it works</a>
            <a href="#features" className="transition-colors hover:text-[#f2f2f5]">Features</a>
            <a href="#privacy" className="transition-colors hover:text-[#f2f2f5]">Privacy</a>
            <a href="#faq" className="transition-colors hover:text-[#f2f2f5]">Questions</a>
          </nav>
          <div className="flex items-center gap-2">
            <button onClick={() => setGuideOpen(true)} className="btn btn-secondary hidden !px-3 !py-1.5 text-xs sm:inline-flex">
              <BookOpen className="h-3.5 w-3.5" strokeWidth={1.75} /> Export guide
            </button>
            <button onClick={loadDemo} className="btn btn-primary !px-3 !py-1.5 text-xs">
              Try demo <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-[1] mx-auto max-w-6xl px-5">
        {/* hero: the promise on the left, the product doing it on the right */}
        <section className="grid items-center gap-16 pb-10 pt-14 sm:pt-20 lg:grid-cols-[1fr_1.02fr] lg:gap-12">
          <div className="rise-in">
            <p className="inline-flex items-center gap-2 rounded-full border border-white/[0.09] bg-[#111113] py-1 pl-1 pr-3 text-xs text-[#a1a1ab]">
              <span className="rounded-full bg-[#8b7cf5] px-2 py-0.5 text-[11px] font-semibold text-white">New</span>
              Ask your chat anything. Free during beta.
            </p>
            <h1 className="display mt-6 text-balance text-[48px] leading-[1.02] text-[#f2f2f5] sm:text-[64px]">
              Everything your chats have been saying.
            </h1>
            <p className="mt-5 max-w-[46ch] text-pretty text-[17px] leading-relaxed text-[#a1a1ab]">
              Drop an Instagram or WhatsApp export. Get 30+ relationship analytics computed on your device, an AI-written
              story, and honest answers to the questions you actually have.
            </p>

            <div className="mt-8 max-w-[560px]">
              <Dropzone busy={busy} progress={progress} onFiles={handleFiles} />
              {error && (
                <p className="mt-3 rounded-xl border border-[#d95555]/25 bg-[#d95555]/10 px-4 py-3 text-sm leading-relaxed text-[#f0a8a8]">
                  {error}
                </p>
              )}
            </div>

            <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#63636e]">
              <span className="flex items-center gap-1.5">
                <Lock className="h-3 w-3" strokeWidth={1.75} /> The analytics never leave your device
              </span>
              <button onClick={loadDemo} className="text-[#c7bdfc] transition-colors hover:text-[#f2f2f5]">
                No export handy? Open the demo chat
              </button>
            </p>
          </div>

          <div className="pb-8 lg:pb-0">
            <HeroScene a={demo.a} title={demo.conv.title} />
          </div>
        </section>

        {/* proof strip */}
        <Reveal className="mt-16">
          <div className="panel-grid grid-cols-2 md:grid-cols-4">
            {[
              ['30+', 'analytics per chat'],
              ['0', 'messages uploaded for the dashboard'],
              ['2', 'platforms, merged into one timeline'],
              ['100', 'languages understood by Ask'],
            ].map(([n, label]) => (
              <div key={label} className="px-5 py-5">
                <p className="display tnum text-[34px] leading-none text-[#f2f2f5]">{n}</p>
                <p className="mt-2 text-[13px] text-[#80808b]">{label}</p>
              </div>
            ))}
          </div>
        </Reveal>

        {/* how it works */}
        <Reveal className="mx-auto mt-28 sm:mt-36">
          <section id="how" className="scroll-mt-24">
            <p className="text-[13px] text-[#8b7cf5]">How it works</p>
            <h2 className="display mt-2 max-w-[20ch] text-[38px] leading-[1.1] text-[#f2f2f5]">
              Three steps, and your chat never leaves the room.
            </h2>
            <div className="panel-grid mt-10 sm:grid-cols-3">
              {STEPS.map(([title, desc], i) => (
                <div key={title} className="p-6">
                  <p className="display tnum text-[40px] leading-none text-[#34343a]">0{i + 1}</p>
                  <p className="mt-6 text-[15px] font-semibold text-[#f2f2f5]">{title}</p>
                  <p className="mt-2 text-sm leading-relaxed text-[#80808b]">{desc}</p>
                </div>
              ))}
            </div>
          </section>
        </Reveal>

        {/* features: real visuals from the demo chat */}
        <section id="features" className="mt-28 scroll-mt-24 sm:mt-36">
          <Reveal>
            <p className="text-[13px] text-[#8b7cf5]">What you will see</p>
            <h2 className="display mt-2 max-w-[22ch] text-[38px] leading-[1.1] text-[#f2f2f5]">
              Not a chart dump. A close reading of the two of you.
            </h2>
            <p className="mt-3 max-w-[60ch] text-sm leading-relaxed text-[#80808b]">
              Every tile below is computed live from the built-in demo chat, the same way yours will be.
            </p>
          </Reveal>
          <div className="mt-10">
            <FeatureBento a={demo.a} insights={demo.insights} />
          </div>
          <Reveal className="mt-6">
            <div className="grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
              {MORE.map(([t, d]) => (
                <div key={t} className="flex gap-3">
                  <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-[#8b7cf5]" />
                  <p className="text-[13px] leading-relaxed text-[#80808b]">
                    <span className="font-medium text-[#d4d4dc]">{t}.</span> {d}
                  </p>
                </div>
              ))}
            </div>
          </Reveal>
        </section>

        {/* privacy */}
        <Reveal className="mt-28 sm:mt-36">
          <section id="privacy" className="scroll-mt-24 grid gap-12 lg:grid-cols-[1fr_1.3fr]">
            <div>
              <p className="text-[13px] text-[#8b7cf5]">Privacy</p>
              <h2 className="display mt-2 text-[38px] leading-[1.1] text-[#f2f2f5]">
                Built for secrets you would never upload.
              </h2>
              <p className="mt-4 max-w-[42ch] text-sm leading-relaxed text-[#80808b]">
                Your chats are the most personal data you own. So the default is simple: they stay with you.{' '}
                <Link to="/privacy" className="text-[#c7bdfc] hover:text-[#f2f2f5]">
                  Read the privacy policy
                </Link>
              </p>
            </div>
            <div className="panel-grid sm:grid-cols-2">
              {SECURITY.map(([Icon, title, desc]) => (
                <div key={title} className="p-6">
                  <Icon className="h-4 w-4 text-[#8b7cf5]" strokeWidth={1.75} />
                  <p className="mt-4 text-sm font-semibold text-[#f2f2f5]">{title}</p>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-[#80808b]">{desc}</p>
                </div>
              ))}
            </div>
          </section>
        </Reveal>

        {/* FAQ */}
        <Reveal className="mt-28 sm:mt-36">
          <section id="faq" className="scroll-mt-24 grid gap-10 lg:grid-cols-[1fr_1.6fr]">
            <div>
              <p className="text-[13px] text-[#8b7cf5]">Questions</p>
              <h2 className="display mt-2 text-[38px] leading-[1.1] text-[#f2f2f5]">Asked and answered.</h2>
            </div>
            <Accordion type="single" collapsible className="border-t border-white/[0.07]">
              {FAQS.map(([q, a], i) => (
                <AccordionItem key={q} value={`q${i}`} className="border-white/[0.07]">
                  <AccordionTrigger className="py-4 text-left text-[15px] font-medium text-[#f2f2f5] hover:no-underline">
                    {q}
                  </AccordionTrigger>
                  <AccordionContent className="max-w-[62ch] text-sm leading-relaxed text-[#a1a1ab]">{a}</AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </section>
        </Reveal>

        {/* final CTA */}
        <Reveal className="mt-28 pb-28 sm:mt-36">
          <section className="rounded-3xl border border-white/[0.07] bg-[#111113] px-6 py-16 text-center sm:py-20">
            <h2 className="display mx-auto max-w-[18ch] text-balance text-[40px] leading-[1.08] text-[#f2f2f5] sm:text-[52px]">
              See what your chats have been hiding.
            </h2>
            <p className="mx-auto mt-4 max-w-md text-sm leading-relaxed text-[#80808b]">
              No sign-up, no upload. Try it on the demo chat, or drop your own export.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-2.5">
              <button onClick={loadDemo} className="btn btn-primary">
                Try the demo <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
              </button>
              <button onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} className="btn btn-secondary">
                Drop my export
              </button>
            </div>
          </section>
        </Reveal>
      </main>

      <footer className="relative z-[1] border-t border-white/[0.07]">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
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
