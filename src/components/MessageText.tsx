import { Fragment } from 'react'

const URL_RE = /(https?:\/\/[^\s]+)/g

/** "https://www.amazon.in/Tinytotem-Menstrual-Relaxation/dp/B0..." → "amazon.in/Tinytotem-Menstrual-Rel…" */
function shortUrl(raw: string, max = 34): string {
  try {
    const u = new URL(raw)
    const host = u.hostname.replace(/^www\./, '')
    const rest = (u.pathname + u.search).replace(/\/$/, '')
    const full = host + rest
    return full.length > max ? `${full.slice(0, max - 1)}…` : full
  } catch {
    return raw.length > max ? `${raw.slice(0, max - 1)}…` : raw
  }
}

/**
 * A quoted chat message: links are shown short and open in a new tab, and
 * anything else unbreakable (long words, IDs) wraps instead of overflowing.
 */
export function MessageText({ text }: { text: string }) {
  const parts = text.split(URL_RE)
  return (
    <span className="[overflow-wrap:anywhere]">
      {parts.map((p, i) =>
        /^https?:\/\//.test(p) ? (
          <a
            key={i}
            href={p}
            target="_blank"
            rel="noopener noreferrer nofollow"
            title={p}
            className="text-[#c7bdfc] underline decoration-white/20 underline-offset-2 transition-colors hover:text-[#fafafa] hover:decoration-white/50"
          >
            {shortUrl(p)}
          </a>
        ) : (
          <Fragment key={i}>{p}</Fragment>
        ),
      )}
    </span>
  )
}
