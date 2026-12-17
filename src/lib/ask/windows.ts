import type { Conversation, UnifiedMessage } from '@/types'

/**
 * "Moments": short runs of back-and-forth grouped into one searchable unit.
 *
 * Single messages ("lol", "same", "ok") carry no meaning alone, so we embed
 * and keyword-index windows of a few consecutive messages instead. That gives
 * every unit enough context to be findable, and turns 50k messages into a
 * few thousand units, which keeps in-browser indexing fast.
 *
 * Windowing is deterministic: the same conversation always produces the same
 * windows, so a saved embedding index can be matched back to them by count.
 */

/** Bump when the windowing rules change, so saved indexes are rebuilt. */
export const WINDOW_VERSION = 1

const MAX_WINDOW_MESSAGES = 8
const MAX_WINDOW_CHARS = 520
/** A pause this long starts a new moment even if the window is not full. */
const BREAK_GAP_MS = 45 * 60_000
const MAX_MSG_CHARS = 280

export interface ChatWindow {
  /** position in the windows array */
  idx: number
  /** inclusive range into `SearchCorpus.messages` */
  start: number
  end: number
  /** the person who sent the most messages in this window */
  dominant: string
  /** the text that gets embedded and keyword-indexed */
  text: string
}

export interface SearchCorpus {
  /** text-bearing messages only, ascending by time */
  messages: UnifiedMessage[]
  windows: ChatWindow[]
}

function isSearchable(m: UnifiedMessage): boolean {
  if (m.type === 'system' || m.type === 'call') return false
  return !!m.text && m.text.trim().length > 0
}

function lineFor(m: UnifiedMessage): string {
  const t = m.text!.replace(/\s+/g, ' ').trim()
  return `${m.sender}: ${t.length > MAX_MSG_CHARS ? `${t.slice(0, MAX_MSG_CHARS)}…` : t}`
}

export function buildCorpus(conv: Conversation): SearchCorpus {
  const messages = conv.messages.filter(isSearchable)
  const windows: ChatWindow[] = []

  let start = 0
  let chars = 0
  const flush = (endExclusive: number) => {
    if (endExclusive <= start) return
    const slice = messages.slice(start, endExclusive)
    const counts = new Map<string, number>()
    for (const m of slice) counts.set(m.sender, (counts.get(m.sender) ?? 0) + 1)
    let dominant = slice[0].sender
    let best = 0
    for (const [k, v] of counts) {
      if (v > best) {
        best = v
        dominant = k
      }
    }
    windows.push({
      idx: windows.length,
      start,
      end: endExclusive - 1,
      dominant,
      text: slice.map(lineFor).join('\n'),
    })
  }

  for (let i = 0; i < messages.length; i++) {
    const m = messages[i]
    const len = Math.min(m.text!.length, MAX_MSG_CHARS) + m.sender.length + 2
    const size = i - start
    const gap = i > start ? m.timestamp - messages[i - 1].timestamp : 0
    if (size > 0 && (size >= MAX_WINDOW_MESSAGES || chars + len > MAX_WINDOW_CHARS || gap > BREAK_GAP_MS)) {
      flush(i)
      start = i
      chars = 0
    }
    chars += len
  }
  flush(messages.length)

  return { messages, windows }
}

/**
 * Stable fingerprint of a conversation's searchable content. Used as the key
 * for the saved index; contains no message text or names (it is a SHA-256).
 */
export async function corpusFingerprint(corpus: SearchCorpus): Promise<string> {
  const parts: string[] = [`v${WINDOW_VERSION}`, String(corpus.windows.length)]
  // timestamps + text lengths identify the chat without spelling it out
  for (const m of corpus.messages) parts.push(`${m.timestamp}:${m.text?.length ?? 0}`)
  const data = new TextEncoder().encode(parts.join('|'))
  if (globalThis.crypto?.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', data)
    return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
  }
  // non-secure context fallback: FNV-1a, good enough for a cache key
  let h = 0x811c9dc5
  for (const b of data) {
    h ^= b
    h = Math.imul(h, 0x01000193)
  }
  return `fnv-${(h >>> 0).toString(16)}-${data.length}`
}
