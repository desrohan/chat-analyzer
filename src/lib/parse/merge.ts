import type { Conversation, Platform, UnifiedMessage } from '@/types'

/**
 * Merge + dedupe primitives for combining conversations — either the same
 * thread exported in overlapping date-range chunks, or the same relationship
 * continued across Instagram and WhatsApp.
 *
 * UnifiedMessage has no id, so identity is content-based: exports split by
 * date range overlap on identical messages.
 */

export function dedupeKey(m: UnifiedMessage): string {
  return `${m.sender}|${m.timestamp}|${m.type}|${m.text ?? ''}`
}

/** Dedupe + sort ascending by timestamp. Input is not mutated. */
export function dedupeMessages(messages: UnifiedMessage[]): UnifiedMessage[] {
  const seen = new Set<string>()
  const out: UnifiedMessage[] = []
  for (const m of messages) {
    const key = dedupeKey(m)
    if (seen.has(key)) continue
    seen.add(key)
    out.push(m)
  }
  out.sort((a, b) => a.timestamp - b.timestamp)
  return out
}

/**
 * Rewrite sender names (and reaction actors) according to an identity map
 * (old name → new name). Runs BEFORE dedupe so the same human appearing under
 * different names per platform unifies into one person.
 */
export function applyIdentityMap(
  conv: Conversation,
  mapping: Record<string, string>,
): Conversation {
  const mapName = (n: string) => mapping[n] ?? n
  return {
    ...conv,
    participants: [...new Set(conv.participants.map(mapName))],
    messages: conv.messages.map((m) => ({
      ...m,
      sender: mapName(m.sender),
      reactions: m.reactions?.map((r) => ({ ...r, actor: mapName(r.actor) })),
    })),
  }
}

/**
 * Combine conversations into one. Concatenates messages, dedupes, sorts
 * ascending, unions participants. Platform becomes 'merged' when the inputs
 * come from different platforms.
 */
export function mergeConversations(convs: Conversation[], title: string): Conversation {
  const messages = dedupeMessages(convs.flatMap((c) => c.messages))
  const participants: string[] = []
  for (const c of convs)
    for (const p of c.participants) if (!participants.includes(p)) participants.push(p)
  const platforms = new Set(convs.map((c) => c.platform))
  const platform: Platform = platforms.size > 1 ? 'merged' : convs[0].platform
  return {
    id: `merged-${convs.map((c) => c.id).join('__')}`,
    title,
    platform,
    participants,
    messages,
  }
}

/** Short platform tag used in badges and report labels. */
export function platformLabel(p: Platform): string {
  if (p === 'instagram') return 'Instagram'
  if (p === 'whatsapp') return 'WhatsApp'
  return 'Instagram + WhatsApp'
}
