import { useEffect, useRef } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Loading } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import api from '../lib/api'
import { afterAuth } from '../lib/draft'

export default function OAuthCallback() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { login } = useAuth()
  const called = useRef(false)

  useEffect(() => {
    if (called.current) return
    called.current = true
    const code = params.get('code')
    if (!code || params.get('error')) {
      navigate('/login', { replace: true })
      return
    }
    api.post<{ access_token: string }>('/auth/kakao/callback', { code })
      .then((res) => login(res.data.access_token))
      .then(() => navigate(afterAuth(), { replace: true }))
      .catch(() => navigate('/login', { replace: true, state: { message: '카카오 로그인을 마치지 못했어요. 다시 해 주세요.' } }))
  }, [login, navigate, params])

  return <Loading />
}
