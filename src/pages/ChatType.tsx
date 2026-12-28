import { Navigate, useNavigate } from 'react-router'
import { useSession } from '@/lib/session'
import ContextPicker from '@/components/ContextPicker'

/** /chats/type: what kind of chat this is (tunes the Report and Ask). */
export default function ChatType() {
  const { loaded, session, setChatContext } = useSession()
  const navigate = useNavigate()
  if (!loaded) return <Navigate to="/" replace />
  if (!session) return <Navigate to="/chats" replace />
  return (
    <ContextPicker
      participantCount={session[0]?.participants.length ?? 2}
      onSelect={(ctx) => {
        setChatContext(ctx)
        navigate('/summary')
      }}
      onBack={() => navigate('/chats')}
    />
  )
}
