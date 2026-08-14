import type { Conversation, UnifiedMessage } from '@/types'

/**
 * WhatsApp "Export chat" TXT parser.
 *
 * Handles both grammars:
 *   iOS:     [25/12/2023, 14:32:11] Name: message
 *   Android: 25/12/2023, 14:32 - Name: message
 * plus 12h clocks, 2-digit years, locale separators, multi-line messages,
 * system lines, and "media omitted" placeholders.
 */

// Strip invisible LTR/RTL marks WhatsApp sprinkles everywhere.
const clean = (s: string) => s.replace(/[\u200e\u200f\u202a-\u202e]/g, '')

const IOS_LINE =
  /^\[(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2,4}),?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([AP]M)?\]\s?(.*)$/i
const ANDROID_LINE =
  /^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2,4}),?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([AP]M)?\s*[-–]\s+(.*)$/i

const SYSTEM_HINTS = [
  'end-to-end encrypted',
  'created group',
  'changed the group',
  'changed the subject',
  'changed their phone number',
  'added you',
  'you were added',
  'left',
  'removed',
  'changed this chat',
  'security code changed',
  'pinned a message',
  'deleted this message',
  'this message was deleted',
  'missed voice call',
  'missed video call',
]

const MEDIA_RE = /<media omitted>|(image|video|audio|sticker|gif|document|media) omitted|\.(jpg|jpeg|png|mp4|opus|webp|pdf) \(file attached\)/i

interface ParsedLine {
  timestamp: number
  sender: string | null // null = system
  body: string
}

function detectDateOrder(lines: string[]): 'DMY' | 'MDY' {
  // If any first component > 12 → day-first. If any second > 12 → month-first.
  let dayFirst = false
  let monthFirst = false
  for (const line of lines.slice(0, 500)) {
    const m = clean(line).match(IOS_LINE) ?? clean(line).match(ANDROID_LINE)
    if (!m) continue
    const a = parseInt(m[1], 10)
    const b = parseInt(m[2], 10)
    if (a > 12) dayFirst = true
    if (b > 12) monthFirst = true
  }
  if (dayFirst && !monthFirst) return 'DMY'
  if (monthFirst && !dayFirst) return 'MDY'
  return 'DMY' // most exports worldwide are day-first
}

export function looksLikeWhatsAppTxt(text: string): boolean {
  const lines = text.split('\n').slice(0, 30)
  let hits = 0
  for (const l of lines) {
    const c = clean(l)
    if (IOS_LINE.test(c) || ANDROID_LINE.test(c)) hits++
  }
  return hits >= 2
}

export function parseWhatsAppTxt(id: string, title: string, text: string): {
  conversation: Conversation
  warnings: string[]
} {
  const rawLines = text.split(/\r?\n/)
  const order = detectDateOrder(rawLines.map(clean))
  const warnings: string[] = []
  if (order === 'DMY') {
    warnings.push(
      'Dates interpreted as DD/MM (WhatsApp exports are ambiguous). If dates look wrong, the file may be MM/DD.',
    )
  }

  const parsed: ParsedLine[] = []
  let skipped = 0

  for (const rawLine of rawLines) {
    const line = clean(rawLine)
    if (!line.trim()) continue
    const m = line.match(IOS_LINE) ?? line.match(ANDROID_LINE)
    if (m) {
      let [d, mo] =
        order === 'DMY'
          ? [parseInt(m[1], 10), parseInt(m[2], 10)]
          : [parseInt(m[2], 10), parseInt(m[1], 10)]
      let y = parseInt(m[3], 10)
      if (y < 100) y += 2000
      let h = parseInt(m[4], 10)
      const min = parseInt(m[5], 10)
      const sec = m[6] ? parseInt(m[6], 10) : 0
      const ampm = m[7]?.toUpperCase()
      if (ampm === 'PM' && h < 12) h += 12
      if (ampm === 'AM' && h === 12) h = 0
      const rest = m[8] ?? ''
      const timestamp = new Date(y, mo - 1, d, h, min, sec).getTime()
      if (Number.isNaN(timestamp)) {
        skipped++
        continue
      }

      // Split "Name: message" — a colon followed by space within first ~60 chars
      let sender: string | null = null
      let body = rest
      const colonIdx = rest.indexOf(': ')
      if (colonIdx > 0 && colonIdx <= 60) {
        const candidate = rest.slice(0, colonIdx)
        // sender names shouldn't look like times or urls
        if (!/^\d{1,2}:\d{2}/.test(candidate) && !/^https?/.test(candidate)) {
          sender = candidate.trim()
          body = rest.slice(colonIdx + 2)
        }
      }
      parsed.push({ timestamp, sender, body })
    } else if (parsed.length > 0) {
      // multi-line continuation
      parsed[parsed.length - 1].body += '\n' + line
    } else {
      skipped++
    }
  }

  if (skipped > 0) warnings.push(`${skipped} line(s) could not be parsed and were skipped.`)

  const participants: string[] = []
  const seen = new Set<string>()
  const messages: UnifiedMessage[] = []

  for (const p of parsed) {
    if (p.sender === null) {
      const lower = p.body.toLowerCase()
      if (SYSTEM_HINTS.some((h) => lower.includes(h))) continue // drop system noise
      // unknown non-system line without sender → keep as system marker, skip
      continue
    }
    if (!seen.has(p.sender)) {
      seen.add(p.sender)
      participants.push(p.sender)
    }
    const lower = p.body.toLowerCase()
    const isMedia = MEDIA_RE.test(p.body)
    const type: UnifiedMessage['type'] = isMedia
      ? lower.includes('audio') || lower.includes('opus')
        ? 'voice'
        : lower.includes('sticker')
          ? 'sticker'
          : 'media'
      : /https?:\/\//i.test(p.body)
        ? 'link'
        : 'text'
    messages.push({
      sender: p.sender,
      timestamp: p.timestamp,
      type,
      text: isMedia ? undefined : p.body,
      source: 'whatsapp',
    })
  }

  messages.sort((a, b) => a.timestamp - b.timestamp)
  return {
    conversation: {
      id,
      title,
      platform: 'whatsapp',
      participants,
      messages,
    },
    warnings,
  }
}
