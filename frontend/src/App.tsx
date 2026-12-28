import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import ProtectedRoute from './components/ProtectedRoute'
import { Loading } from './components/ui'
import { useAuth } from './context/AuthContext'
import AddItem from './pages/AddItem'
import CalendarPage from './pages/CalendarPage'
import EditItem from './pages/EditItem'
import ForgotPassword from './pages/ForgotPassword'
import ItemPage from './pages/ItemPage'
import ListPage from './pages/ListPage'
import Login from './pages/Login'
import OAuthCallback from './pages/OAuthCallback'
import Privacy from './pages/Privacy'
import Register from './pages/Register'
import SettingsPage from './pages/SettingsPage'
import Start from './pages/Start'
import Terms from './pages/Terms'

// 관리자 화면은 사용자 휴대폰에 내려보내지 않는다.
const AdminLayout = lazy(() => import('./components/AdminLayout'))
const Overview = lazy(() => import('./pages/admin/Overview'))
const Users = lazy(() => import('./pages/admin/Users'))
const Engine = lazy(() => import('./pages/admin/Engine'))
const Data = lazy(() => import('./pages/admin/Data'))
const Notifications = lazy(() => import('./pages/admin/Notifications'))
const Logs = lazy(() => import('./pages/admin/Logs'))

function Home() {
  const { token, loading } = useAuth()
  if (loading) return <Loading />
  return <Navigate to={token ? '/calendar' : '/start'} replace />
}

const own = (page: React.ReactNode) => <ProtectedRoute>{page}</ProtectedRoute>

export default function App() {
  return (
    <Suspense fallback={<Loading />}>
      <Routes>
        <Route path="/start" element={<Start />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/forgot" element={<ForgotPassword />} />
        <Route path="/oauth/callback" element={<OAuthCallback />} />
        <Route path="/terms" element={<Terms />} />
        <Route path="/privacy" element={<Privacy />} />

        <Route path="/calendar" element={own(<CalendarPage />)} />
        <Route path="/list" element={own(<ListPage />)} />
        <Route path="/add" element={own(<AddItem />)} />
        <Route path="/items/:id" element={own(<ItemPage />)} />
        <Route path="/items/:id/edit" element={own(<EditItem />)} />
        <Route path="/settings" element={own(<SettingsPage />)} />

        <Route path="/admin" element={<ProtectedRoute adminOnly><AdminLayout /></ProtectedRoute>}>
          <Route index element={<Navigate to="overview" replace />} />
          <Route path="overview" element={<Overview />} />
          <Route path="users" element={<Users />} />
          <Route path="engine" element={<Engine />} />
          <Route path="data" element={<Data />} />
          <Route path="notifications" element={<Notifications />} />
          <Route path="logs" element={<Logs />} />
        </Route>

        {/* 예전 알림에 담긴 주소(/dashboard 등)로 들어와도 달력이 열린다 */}
        <Route path="*" element={<Home />} />
      </Routes>
    </Suspense>
  )
}
