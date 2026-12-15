import { Navigate, Route, Routes } from 'react-router-dom'
import Login from './pages/admin/Login'
import Dashboard from './pages/admin/Dashboard'
import QuizEditor from './pages/admin/QuizEditor'
import GameControl from './pages/admin/GameControl'
import History from './pages/admin/History'
import Join from './pages/play/Join'
import Play from './pages/play/Play'
import { adminToken } from './lib/api'
import type { ReactNode } from 'react'

function RequireAdmin({ children }: { children: ReactNode }) {
  return adminToken.get() ? <>{children}</> : <Navigate to="/admin/login" replace />
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Join />} />
      <Route path="/j/:code" element={<Join />} />
      <Route path="/play/:code" element={<Play />} />
      <Route path="/admin/login" element={<Login />} />
      <Route path="/admin" element={<RequireAdmin><Dashboard /></RequireAdmin>} />
      <Route path="/admin/quizzes/:id" element={<RequireAdmin><QuizEditor /></RequireAdmin>} />
      <Route path="/admin/history" element={<RequireAdmin><History /></RequireAdmin>} />
      <Route path="/admin/sessions/:id" element={<RequireAdmin><GameControl /></RequireAdmin>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
