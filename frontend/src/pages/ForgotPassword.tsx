import { useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { AuthPage, PasswordInput } from '../components/AuthPage'
import { ErrorNote, Field } from '../components/ui'
import { authApi, errorText } from '../lib/api'

export default function ForgotPassword() {
  const [sent, setSent] = useState(false)
  const [phone, setPhone] = useState('')
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (sent && password.length < 8) { setError('비밀번호를 8자 이상으로 적어 주세요.'); return }
    setError('')
    setBusy(true)
    try {
      if (sent) {
        await authApi.resetPassword({ phone, code, new_password: password })
        navigate('/login', { replace: true, state: { message: '비밀번호를 바꿨어요. 새 비밀번호로 로그인해 주세요.' } })
        return
      }
      await authApi.forgotPassword({ phone })
      setSent(true)
    } catch (err) {
      setError(errorText(err, '처리하지 못했어요. 잠시 뒤 다시 해 주세요.'))
    }
    setBusy(false)
  }

  return (
    <AuthPage title="비밀번호 다시 정하기" back="/login">
      <form onSubmit={submit} className="space-y-5">
        <Field label="가입한 전화번호" htmlFor="fp-ph">
          <input id="fp-ph" type="tel" inputMode="numeric" className="field" required readOnly={sent} value={phone}
            onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 11))} />
        </Field>
        {sent && (
          <>
            <p role="status" className="rounded-lg bg-bluewash px-4 py-3">가입한 번호라면 인증번호를 문자로 보냈어요. 10분 안에 적어 주세요.</p>
            <Field label="인증번호 6자리" htmlFor="fp-cd">
              <input id="fp-cd" inputMode="numeric" autoComplete="one-time-code" className="field num" required minLength={6} value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} />
            </Field>
            <Field label="새 비밀번호" htmlFor="fp-pw" hint="8자 이상"><PasswordInput id="fp-pw" isNew value={password} onChange={setPassword} /></Field>
          </>
        )}
        <ErrorNote>{error}</ErrorNote>
        <button type="submit" className="btn btn-main" disabled={busy}>{sent ? '비밀번호 바꾸기' : '인증번호 받기'}</button>
      </form>
    </AuthPage>
  )
}
