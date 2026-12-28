import { Navigate, useNavigate } from 'react-router'
import { useSession } from '@/lib/session'
import { messageCountBucket, track } from '@/lib/analytics'
import SessionSetup from '@/components/SessionSetup'

/** /chats: review the parsed chats, combine threads, pick one. */
export default function Setup() {
  const { loaded, setLoaded, setSession } = useSession()
  const navigate = useNavigate()
  if (!loaded) return <Navigate to="/" replace />
  return (
    <SessionSetup
      conversations={loaded.conversations}
      onContinue={(convs) => {
        for (const c of convs) {
          track('chat_analyzed', {
            platform: c.platform,
            message_count: messageCountBucket(c.messages.length),
            participants: c.participants.length,
          })
        }
        setSession(convs)
        navigate('/chats/type')
      }}
      onBack={() => {
        setLoaded(null)
        navigate('/')
      }}
    />
  )
}
