import type { Conversation, UnifiedMessage } from '@/types'
import { fixMojibake } from '@/lib/mojibake'
import { dedupeMessages } from '@/lib/parse/merge'

/** Loose shapes of Instagram export message JSON (multiple schema versions). */
interface IgRawMessage {
  sender_name?: string
  timestamp_ms?: number
  timestamp?: number // seconds, older schema
  content?: string
  type?: string
  is_unsent?: boolean
  photos?: unknown[]
  videos?: unknown[]
  audio_files?: unknown[]
  share?: { link?: string; share_text?: string }
  call_duration?: number
  reactions?: { reaction?: string; actor?: string }[]
}

interface IgRawThread {
  participants?: ({ name?: string } | string)[]
  messages?: IgRawMessage[]
  title?: string
  thread_path?: string
}

export function looksLikeInstagramJson(text: string): boolean {
  return (
    text.includes('"sender_name"') &&
    (text.includes('"timestamp_ms"') || text.includes('"participants"'))
  )
}

function classifyMessage(m: IgRawMessage): UnifiedMessage['type'] {
  if (m.call_duration != null) return 'call'
  const t = (m.type || '').toLowerCase()
  if (t === 'animatedstickers' || t === 'sticker') return 'sticker'
  if (m.audio_files?.length) return 'voice'
  if (m.photos?.length || m.videos?.length || t === 'media') return 'media'
  if (m.share?.link) return 'link'
  if (m.content && /https?:\/\//i.test(m.content)) return 'link'
  return 'text'
}

/**
 * Parse one Instagram `message_*.json` file's text into messages.
 * Returns messages (unsorted) and participant names.
 */
export function parseInstagramJson(text: string): {
  participants: string[]
  messages: UnifiedMessage[]
} {
  const raw = JSON.parse(text) as IgRawThread
  const participants = (raw.participants ?? [])
    .map((p) => (typeof p === 'string' ? p : p.name))
    .filter((n): n is string => !!n)
    .map(fixMojibake)

  const messages: UnifiedMessage[] = []
  for (const m of raw.messages ?? []) {
    if (m.is_unsent) continue
    const sender = m.sender_name ? fixMojibake(m.sender_name) : 'Unknown'
    const ts = m.timestamp_ms ?? (m.timestamp != null ? m.timestamp * 1000 : undefined)
    if (ts == null || Number.isNaN(ts)) continue

    const content = m.content ? fixMojibake(m.content) : undefined
    const type = classifyMessage(m)
    messages.push({
      sender,
      timestamp: ts,
      type,
      text: content ?? m.share?.share_text,
      duration: m.call_duration,
      source: 'instagram',
      reactions: m.reactions
        ?.filter((r) => r.reaction && r.actor)
        .map((r) => ({ actor: fixMojibake(r.actor!), emoji: fixMojibake(r.reaction!) })),
    })
  }
  return { participants, messages }
}

/**
 * Merge multiple message_1.json / message_2.json … chunks that belong to the
 * same thread into a single Conversation. `files` is ordered chunk texts.
 */
export function buildInstagramConversation(
  id: string,
  title: string,
  chunkTexts: string[],
): Conversation {
  const all: UnifiedMessage[] = []
  let participants: string[] = []
  for (const t of chunkTexts) {
    const parsed = parseInstagramJson(t)
    all.push(...parsed.messages)
    if (parsed.participants.length > participants.length)
      participants = parsed.participants
  }
  // chunks can overlap (date-range-split exports) — dedupe before sorting
  const messages = dedupeMessages(all)
  const senders = new Set(messages.map((m) => m.sender))
  for (const s of senders) if (!participants.includes(s)) participants.push(s)
  return { id, title, platform: 'instagram', participants, messages }
}
