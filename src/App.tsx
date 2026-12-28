import { useEffect } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router'
import { SessionProvider } from '@/lib/session'
import Home from './pages/Home'
import Privacy from './pages/Privacy'
import Setup from './pages/Setup'
import ChatType from './pages/ChatType'
import Workspace from './pages/Workspace'

/** Every new screen starts at the top. */
function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  return null
}

export default function App() {
  return (
    <SessionProvider>
      <ScrollToTop />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/chats" element={<Setup />} />
        <Route path="/chats/type" element={<ChatType />} />
        <Route element={<Workspace />}>
          <Route path="/summary" element={null} />
          <Route path="/ask" element={null} />
          <Route path="/report" element={null} />
          <Route path="/stats" element={<Navigate to="/stats/activity" replace />} />
          <Route path="/stats/:tab" element={null} />
        </Route>
        <Route path="/privacy" element={<Privacy />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </SessionProvider>
  )
}
