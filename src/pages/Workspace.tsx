import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router'
import { useSession } from '@/lib/session'
import Dashboard from '@/components/dashboard/Dashboard'
import GuideDialog from '@/components/GuideDialog'

/**
 * Layout route for /summary, /ask, /report and /stats/:tab. It stays mounted
 * while you move between them, so Ask keeps reading and threads survive.
 */
export default function Workspace() {
  const { loaded, session, chatContext, reset } = useSession()
  const navigate = useNavigate()
  const [guideOpen, setGuideOpen] = useState(false)
  if (!loaded || !session || !chatContext) return <Navigate to="/" replace />
  return (
    <>
      <Dashboard
        conversations={session}
        warnings={loaded.warnings}
        initialContext={chatContext}
        onReset={() => {
          reset()
          navigate('/')
        }}
        onOpenGuide={() => setGuideOpen(true)}
      />
      <GuideDialog open={guideOpen} onOpenChange={setGuideOpen} />
    </>
  )
}
