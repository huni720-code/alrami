import { Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { LoadFailed, Loading } from './ui'

export default function ProtectedRoute({ children, adminOnly = false }: { children: React.ReactNode; adminOnly?: boolean }) {
  const { user, loading, offline } = useAuth()
  if (loading) return <Loading />
  if (offline && !user) return <LoadFailed onRetry={() => window.location.reload()} />
  if (!user) return <Navigate to="/start" replace />
  if (adminOnly && !user.is_admin) return <Navigate to="/calendar" replace />
  return <>{children}</>
}
