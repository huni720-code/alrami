import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { AuthPage, PasswordInput } from '../components/AuthPage'
import { ErrorNote, Field } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { authApi, errorText } from '../lib/api'
import { afterAuth } from '../lib/draft'

const KAKAO_CLIENT_ID = import.meta.env.VITE_KAKAO_CLIENT_ID
const KAKAO_REDIRECT_URI = import.meta.env.VITE_KAKAO_REDIRECT_URI

export default function Login() {
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const { login } = useAuth()
  const navigate = useNavigate()
  const message = (useLocation().state as { message?: string } | null)?.message

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      const res = await authApi.login({ identifier, password })
      await login(res.data.access_token)
      navigate(afterAuth(), { replace: true })
    } catch (err) {
      setError(errorText(err, '로그인하지 못했어요. 잠시 뒤 다시 해 주세요.'))
      setBusy(false)
    }
  }

  const kakao = () => {
    const redirect = encodeURIComponent(`${KAKAO_REDIRECT_URI}?provider=kakao`)
    window.location.href = `https://kauth.kakao.com/oauth/authorize?client_id=${KAKAO_CLIENT_ID}&redirect_uri=${redirect}&response_type=code&scope=account_email,phone_number`
  }

  return (
    <AuthPage title="로그인">
      {message && <p role="status" className="mb-5 rounded-lg bg-bluewash px-4 py-3">{message}</p>}
      <form onSubmit={submit} className="space-y-5">
        <Field label="전화번호 또는 이메일" htmlFor="li-id">
          <input id="li-id" className="field" value={identifier} onChange={(e) => setIdentifier(e.target.value)} required autoComplete="username" />
        </Field>
        <Field label="비밀번호" htmlFor="li-pw"><PasswordInput id="li-pw" value={password} onChange={setPassword} /></Field>
        <ErrorNote>{error}</ErrorNote>
        <button type="submit" className="btn btn-main" disabled={busy}>{busy ? '여는 중' : '로그인'}</button>
      </form>
      {KAKAO_CLIENT_ID && (
        <button type="button" className="btn mt-3 bg-[#fee500] text-[#191600]" onClick={kakao}>카카오로 로그인</button>
      )}
      <p className="mt-6 flex justify-between">
        <Link to="/register" className="flex min-h-11 items-center underline underline-offset-4">새로 가입</Link>
        <Link to="/forgot" className="flex min-h-11 items-center underline underline-offset-4">비밀번호를 잊었어요</Link>
      </p>
    </AuthPage>
  )
}
