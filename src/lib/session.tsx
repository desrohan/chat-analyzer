import { createContext, useContext, useMemo, useState, type ReactNode } from 'react'
import type { ChatContext, Conversation } from '@/types'

/**
 * The analysis session, shared by every route (/chats, /chats/type, /summary,
 * /ask, /report, /stats/...). It lives in memory only: a refresh drops it and
 * the routes send you back to the start. Nothing is persisted.
 */

export interface LoadedState {
  conversations: Conversation[]
  warnings: string[]
}

interface SessionValue {
  loaded: LoadedState | null
  setLoaded: (l: LoadedState | null) => void
  /** chats chosen in setup; the first one opens first */
  session: Conversation[] | null
  setSession: (s: Conversation[] | null) => void
  chatContext: ChatContext | null
  setChatContext: (c: ChatContext | null) => void
  reset: () => void
}

const Ctx = createContext<SessionValue | null>(null)

export function SessionProvider({ children }: { children: ReactNode }) {
  const [loaded, setLoaded] = useState<LoadedState | null>(null)
  const [session, setSession] = useState<Conversation[] | null>(null)
  const [chatContext, setChatContext] = useState<ChatContext | null>(null)
  const value = useMemo<SessionValue>(
    () => ({
      loaded,
      setLoaded,
      session,
      setSession,
      chatContext,
      setChatContext,
      reset: () => {
        setLoaded(null)
        setSession(null)
        setChatContext(null)
      },
    }),
    [loaded, session, chatContext],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useSession(): SessionValue {
  const v = useContext(Ctx)
  if (!v) throw new Error('useSession must be used inside SessionProvider')
  return v
}
