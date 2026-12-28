import { Activity, MessageSquareText, Smile, Timer } from 'lucide-react'
import type { StatsTab } from '@/lib/findings'

/** The Stats page's topics, in order. */
export const STATS_TABS: { id: StatsTab; label: string; short: string; blurb: string; icon: typeof Activity }[] = [
  { id: 'activity', label: 'Activity', short: 'Activity', blurb: 'When you talk, streaks and silences', icon: Activity },
  { id: 'replies', label: 'Replies & effort', short: 'Replies', blurb: 'Reply speed, who starts, who carries it', icon: Timer },
  { id: 'words', label: 'Words & emoji', short: 'Words', blurb: 'Your vocabulary, emojis and links', icon: MessageSquareText },
  { id: 'mood', label: 'Mood', short: 'Mood', blurb: 'Sentiment, late nights and reactions', icon: Smile },
]
