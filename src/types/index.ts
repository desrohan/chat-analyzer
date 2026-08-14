export type Platform = 'instagram' | 'whatsapp' | 'merged'

/** What kind of relationship this chat represents — tunes the AI narrative report. */
export type ChatContext =
  | 'partner'
  | 'friends-group'
  | 'best-friend'
  | 'family'
  | 'work'
  | 'other'

export type MessageType =
  | 'text'
  | 'media'
  | 'voice'
  | 'link'
  | 'call'
  | 'sticker'
  | 'system'

export interface Reaction {
  actor: string
  emoji: string
}

export interface UnifiedMessage {
  sender: string
  /** epoch milliseconds */
  timestamp: number
  type: MessageType
  text?: string
  reactions?: Reaction[]
  /** for calls: seconds */
  duration?: number
  /** platform that produced this message (set by the parsers) */
  source?: Platform
}

export interface Conversation {
  id: string
  title: string
  platform: Platform
  participants: string[]
  messages: UnifiedMessage[] // ascending by timestamp
}

export interface IngestResult {
  conversations: Conversation[]
  warnings: string[]
}

/** Result of content sniffing */
export type SniffResult =
  | { kind: 'instagram-json' }
  | { kind: 'whatsapp-txt' }
  | { kind: 'unknown' }
