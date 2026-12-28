import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { authApi, errorText } from '../lib/api'
import { PasswordInput } from './AuthPage'
import { ErrorNote, Field } from './ui'

export default function SignUpForm({ submitLabel, onDone }: { submitLabel: string; onDone: () => void }) {
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const { login } = useAuth()

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (password.length < 8) { setError('비밀번호를 8자 이상으로 적어 주세요.'); return }
    setError('')
    setBusy(true)
    try {
      await authApi.register({ phone, password })
      const res = await authApi.login({ identifier: phone, password })
      await login(res.data.access_token)
      onDone()
    } catch (err) {
      setError(errorText(err, '가입하지 못했어요. 적은 내용을 확인해 주세요.'))
      setBusy(false)
    }
  }

  return (
    <>
      <form onSubmit={submit} className="space-y-5">
        <Field label="전화번호" htmlFor="rg-ph" hint="로그인할 때 아이디로 써요.">
          <input id="rg-ph" type="tel" inputMode="numeric" className="field" required autoComplete="tel-national" placeholder="01012345678"
            value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 11))} />
        </Field>
        <Field label="비밀번호" htmlFor="rg-pw" hint="8자 이상"><PasswordInput id="rg-pw" isNew value={password} onChange={setPassword} /></Field>
        <ErrorNote>{error}</ErrorNote>
        <button type="submit" className="btn btn-main" disabled={busy}>{busy ? '저장하는 중' : submitLabel}</button>
      </form>
      <p className="mt-4">
        <Link to="/login" className="inline-flex min-h-11 items-center underline underline-offset-4">이미 가입했어요</Link>
      </p>
      <p className="mt-2 text-sm text-ink2">
        가입하면 <Link to="/terms" className="underline underline-offset-4">이용약관</Link>과{' '}
        <Link to="/privacy" className="underline underline-offset-4">개인정보처리방침</Link>에 동의하는 것으로 봐요.
      </p>
    </>
  )
}
