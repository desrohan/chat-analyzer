import { Link } from 'react-router'
import { ArrowLeft } from 'lucide-react'
import '../App.css'

const SECTIONS: [string, string[]][] = [
  [
    'The short version',
    [
      'Your chat export is parsed and analyzed entirely in your browser. For the analytics dashboard, your messages never leave your device and are never sent to any server.',
      'If you choose to generate the optional AI narrative report, a small sample of message excerpts is sent to our server, forwarded to our AI provider to write the report, held in memory for that request only, and never stored.',
      'If you ask a question in "Ask your chat", your browser searches the chat itself and sends only the messages that match your question (up to about 160) plus your chat statistics, handled the same way: held in memory for that request only, never stored.',
      'We store no messages, no chat exports, and no reports. There are no accounts.',
    ],
  ],
  [
    'What stays on your device',
    [
      'Everything you drop into the app: Instagram export ZIPs, message JSON files, WhatsApp chat text files, and every statistic computed from them. Parsing runs in a Web Worker inside your browser.',
      'Your chat data may be kept in your browser\'s local storage (IndexedDB) so your session survives a refresh. It never syncs anywhere. Clearing your browser data removes it completely.',
      'Ask your chat: a small language model downloaded once from the Hugging Face Hub reads your chat inside your browser to make it searchable by meaning. The result, a list of numbers per stretch of chat (no message text, no names), is saved in IndexedDB so reopening the same chat is instant. It expires after 30 days, and "Forget saved reading" removes it at any time.',
    ],
  ],
  [
    'What leaves your device',
    [
      'AI report (optional, off by default): if you ask for the narrative report, we send computed statistics plus a few hundred sampled message excerpts to our server, which forwards them to Google\'s Gemini API to write the report. The payload is held in memory for the duration of the request and is never written to disk, a database, or logs.',
      'Ask your chat (optional): when you send a question, we send the question, your chat statistics, and the messages your browser matched to it (up to about 160) to our server, which forwards them to Google\'s Gemini API to write the answer. Like the report, the payload is held in memory for the request only and never written to disk, a database, or logs.',
      'Product analytics: we use PostHog (US cloud) to count product usage, such as page views, session length, and events like "a chat was analyzed" or "a report was generated". These events carry coarse metadata only (platform, approximate message-count bucket, participant count). They never include message text, names, or any chat content.',
    ],
  ],
  [
    'What we store',
    [
      'Nothing about your chats. No messages, no exports, no generated reports, no names. During the beta there are no accounts, so there is no personal profile of any kind.',
      'When paid reports launch, this policy will be updated before any account or report storage goes live.',
    ],
  ],
  [
    'Third parties',
    [
      'Google Gemini API writes the AI report from the sampled excerpts, and answers Ask questions from the matched messages, only when you request it.',
      'Hugging Face hosts the reading model your browser downloads for Ask. Only the model files are downloaded; nothing about your chat is sent.',
      'PostHog provides product analytics as described above.',
      'Vercel hosts the site and the report and Ask endpoints.',
    ],
  ],
  [
    'Your choices',
    [
      'Use the analytics dashboard without ever touching the AI report or Ask and nothing but anonymous product analytics leaves your device.',
      'To remove all local data, clear your browser\'s site data. That is the only copy that exists.',
    ],
  ],
  [
    'Changes',
    [
      'If this policy changes, the change will be posted on this page before it takes effect. The beta is run by an independent developer; a contact channel will be published here before the paid launch.',
    ],
  ],
]

export default function Privacy() {
  return (
    <div className="grain min-h-[100dvh]">
      <header className="mx-auto flex h-16 max-w-3xl items-center px-4">
        <Link
          to="/"
          className="btn btn-secondary !px-3 !py-1.5 text-xs"
        >
          <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} /> Back
        </Link>
      </header>

      <main className="relative z-[1] mx-auto max-w-3xl px-4 pb-24 pt-10">
        <h1 className="display text-[44px] leading-[1.05] text-[#f2f2f5]">
          Privacy, in plain words.
        </h1>
        <p className="mt-4 max-w-[58ch] text-[15px] leading-relaxed text-[#a1a1ab]">
          Last updated December 2026. Written in plain language because the whole point is that you
          should actually read it.
        </p>

        <div className="mt-12 border-t border-white/[0.07]">
          {SECTIONS.map(([title, paragraphs]) => (
            <section key={title} className="grid gap-3 border-b border-white/[0.07] py-8 sm:grid-cols-[200px_1fr] sm:gap-8">
              <h2 className="display text-[20px] leading-snug text-[#f2f2f5]">{title}</h2>
              <div className="space-y-3">
                {paragraphs.map((p) => (
                  <p key={p.slice(0, 32)} className="text-sm leading-relaxed text-[#a1a1ab]">
                    {p}
                  </p>
                ))}
              </div>
            </section>
          ))}
        </div>
      </main>
    </div>
  )
}
