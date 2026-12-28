import { createContext, useContext, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { authApi } from '../lib/api'
import type { User } from '../lib/api'

interface AuthContextType {
  user: User | null
  token: string | null
  login: (token: string) => Promise<void>
  logout: () => void
  loading: boolean
  offline: boolean
  refreshUser: () => Promise<void>
}

const AuthContext = createContext<AuthContextType | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [token, setToken] = useState<string | null>(localStorage.getItem('access_token'))
  const [loading, setLoading] = useState(token !== null)
  const [offline, setOffline] = useState(false)
  // login() 내부에서 직접 /me를 호출할 때 useEffect 중복 실행 방지
  const skipEffectRef = useRef(false)

  useEffect(() => {
    if (skipEffectRef.current) {
      skipEffectRef.current = false
      return
    }
    if (token) {
      authApi.me()
        .then((res) => setUser(res.data))
        .catch((err) => {
          // 인터넷이 잠깐 끊긴 것만으로 로그아웃시키지 않는다. 손님 계정은 되찾을 길이 없다.
          if (!err.response || err.response.status >= 500) {
            setOffline(true)
            return
          }
          localStorage.removeItem('access_token')
          setToken(null)
          setUser(null)
        })
        .finally(() => setLoading(false))
    }
  }, [token])

  const login = async (newToken: string) => {
    localStorage.setItem('access_token', newToken)
    skipEffectRef.current = true
    setToken(newToken)
    setUser((await authApi.me()).data)
    setLoading(false)
  }

  const logout = () => {
    localStorage.removeItem('access_token')
    setToken(null)
    setUser(null)
  }

  const refreshUser = async () => {
    setUser((await authApi.me()).data)
  }

  return (
    <AuthContext.Provider value={{ user, token, login, logout, loading, offline, refreshUser }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
