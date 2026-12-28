import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AuthPage, PasswordInput } from '../components/AuthPage'
import { ErrorNote, Field } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { authApi, errorText } from '../lib/api'

export default function Register() {
  const [phone, setPhone] = useState('')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const { login } = useAuth()
  const navigate = useNavigate()

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (password.length < 8) { setError('비밀번호를 8자 이상으로 적어 주세요.'); return }
    setError('')
    setBusy(true)
    try {
      await authApi.register({ phone, username, password })
      const res = await authApi.login({ identifier: phone, password })
      await login(res.data.access_token)
      navigate('/calendar', { replace: true })
    } catch (err) {
      setError(errorText(err, '가입하지 못했어요. 적은 내용을 확인해 주세요.'))
      setBusy(false)
    }
  }

  return (
    <AuthPage title="새로 가입" back="/login">
      <form onSubmit={submit} className="space-y-5">
        <Field label="전화번호" htmlFor="rg-ph" hint="로그인할 때 아이디로 써요.">
          <input id="rg-ph" type="tel" inputMode="numeric" className="field" required autoComplete="tel-national" placeholder="01012345678"
            value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 11))} />
        </Field>
        <Field label="이름" htmlFor="rg-nm">
          <input id="rg-nm" className="field" required maxLength={20} autoComplete="name" value={username} onChange={(e) => setUsername(e.target.value)} />
        </Field>
        <Field label="비밀번호" htmlFor="rg-pw" hint="8자 이상"><PasswordInput id="rg-pw" isNew value={password} onChange={setPassword} /></Field>
        <ErrorNote>{error}</ErrorNote>
        <button type="submit" className="btn btn-ink" disabled={busy}>{busy ? '가입하는 중' : '가입하기'}</button>
      </form>
      <p className="mt-5 text-sm text-ink2">
        가입하면 <Link to="/terms" className="underline underline-offset-4">이용약관</Link>과{' '}
        <Link to="/privacy" className="underline underline-offset-4">개인정보처리방침</Link>에 동의하는 것으로 봐요.
      </p>
    </AuthPage>
  )
}
