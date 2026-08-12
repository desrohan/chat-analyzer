import type { ChatContext } from '@/types'

export const CONTEXT_OPTIONS: {
  value: ChatContext
  emoji: string
  label: string
  sub: string
}[] = [
  { value: 'partner', emoji: '💌', label: 'Partner or crush', sub: 'Girlfriend, boyfriend, situationship, ex…' },
  { value: 'friends-group', emoji: '😂', label: 'Friends group', sub: 'The chat where every bit becomes culture…' },
  { value: 'best-friend', emoji: '🫶', label: 'Best friend', sub: 'The one person who knows too much…' },
  { value: 'family', emoji: '🏠', label: 'Family chat', sub: 'Parents, siblings, cousins, logistics…' },
  { value: 'work', emoji: '📋', label: 'Work / team', sub: 'Project chat, startup team, work crew…' },
  { value: 'other', emoji: '🤷', label: 'Other', sub: 'Any chat you are curious about…' },
]

/** Pick a sensible default: 1:1 chats lean partner, groups lean friends-group. */
export function defaultContextFor(participantCount: number): ChatContext {
  return participantCount === 2 ? 'partner' : 'friends-group'
}
