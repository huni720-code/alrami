import { useEffect, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { PasswordInput } from '../components/AuthPage'
import Layout from '../components/Layout'
import { useToast } from '../components/Toast'
import { ErrorNote, Field, Switch } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import api, { calendarApi, errorText, pushApi, userApi } from '../lib/api'
import { getPushState, turnOffPush, turnOnPush } from '../lib/push'
import type { PushState } from '../lib/push'

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="px-5 pt-9">
      <h2 className="mb-1 border-b border-ink pb-2 text-lg font-bold">{title}</h2>
      {children}
    </section>
  )
}

const PUSH_HELP: Partial<Record<PushState, string>> = {
  blocked: '브라우저에서 알림을 막아 두었어요. 주소창 왼쪽 아이콘을 누르고 알림을 허용한 뒤 다시 열어 주세요.',
  'needs-install': '아이폰은 홈 화면에 추가해야 알림이 와요. 사파리 아래쪽 공유 버튼을 누르고 ‘홈 화면에 추가’를 고른 다음, 새로 생긴 만기톡을 열어 켜 주세요.',
  unsupported: '이 창에서는 알림을 켤 수 없어요. 크롬이나 삼성 인터넷, 사파리에서 열어 주세요.',
  'not-ready': '휴대폰 알림은 준비 중이에요. 아래 휴대폰 달력 연결을 켜면 지금도 알림을 받을 수 있어요.',
}

function PushRow() {
  const [state, setState] = useState<PushState | null>(null)
  const [busy, setBusy] = useState(false)
  const { showToast } = useToast()
  useEffect(() => { getPushState().then(setState).catch(() => setState('unsupported')) }, [])

  const toggle = async (on: boolean) => {
    setBusy(true)
    try {
      if (on) {
        const next = await turnOnPush()
        setState(next)
        if (next === 'on') {
          showToast('알림을 켰어요')
          await pushApi.test()
        }
      } else {
        await turnOffPush()
        setState('off')
        showToast('이 기기의 알림을 껐어요')
      }
    } catch (e) {
      showToast(errorText(e, '알림 설정을 바꾸지 못했어요'), 'error')
    } finally {
      setBusy(false)
    }
  }
  const test = async () => {
    setBusy(true)
    try {
      await pushApi.test()
      showToast('방금 보냈어요. 화면 위를 보세요')
    } catch (e) {
      showToast(errorText(e, '보내지 못했어요'), 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="border-b border-line py-3">
      <div className="flex items-center justify-between gap-3">
        <span><b>이 기기로 알림 받기</b><br /><span className="text-ink2">항목마다 정한 시각에 와요.</span></span>
        <Switch label="이 기기로 알림 받기" on={state === 'on'} onChange={toggle} disabled={busy || (state !== 'on' && state !== 'off')} />
      </div>
      {state && PUSH_HELP[state] && <p className="mt-2 rounded-lg bg-field p-4">{PUSH_HELP[state]}</p>}
      {state === 'on' && (
        <button type="button" className="min-h-11 underline underline-offset-4" onClick={test} disabled={busy}>시험 알림 보내기</button>
      )}
    </div>
  )
}

function FeedRow() {
  const [token, setToken] = useState<string | null | undefined>(undefined)
  const { showToast } = useToast()
  useEffect(() => { calendarApi.feed().then((r) => setToken(r.data.token)).catch(() => {}) }, [])
  const toggle = async (on: boolean) => {
    try {
      if (on) setToken((await calendarApi.feedOn()).data.token)
      else { await calendarApi.feedOff(); setToken(null) }
    } catch (e) {
      showToast(errorText(e, '바꾸지 못했어요'), 'error')
    }
  }
  const url = token ? new URL(`${api.defaults.baseURL}/calendar/feed/${token}.ics`, window.location.origin).href : ''
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      showToast('주소를 복사했어요')
    } catch {
      showToast('복사하지 못했어요. 주소를 길게 눌러 복사해 주세요', 'error')
    }
  }
  return (
    <div className="border-b border-line py-3">
      <div className="flex items-center justify-between gap-3">
        <span><b>휴대폰 달력에도 보이기</b><br /><span className="text-ink2">여기 적은 날이 휴대폰 기본 달력에 함께 나와요.</span></span>
        <Switch label="휴대폰 달력에도 보이기" on={!!token} onChange={toggle} disabled={token === undefined} />
      </div>
      {token && (
        <div className="mt-2 space-y-3 rounded-lg bg-field p-4">
          <p>아이폰은 아래 버튼을 누르고 ‘구독’을 고르세요. 추가할 때 ‘알림 제거’를 꺼야 정한 시각에 알림도 와요.</p>
          <a href={url.replace(/^https?:/, 'webcal:')} className="btn btn-ink">아이폰 달력에 더하기</a>
          <p>안드로이드는 PC에서 구글 캘린더를 열고 ‘다른 캘린더 추가 → URL로 추가’에 아래 주소를 붙여 넣으세요. 구글 캘린더에는 날짜만 나오고 알림은 오지 않아요.</p>
          <p className="text-sm break-all select-all">{url}</p>
          <button type="button" className="btn btn-line" onClick={copy}>주소 복사</button>
          <p className="text-sm text-ink2">이 주소를 아는 사람은 내 달력을 볼 수 있어요. 껐다 켜면 주소가 바뀌어요.</p>
        </div>
      )}
    </div>
  )
}

function TextSizeRow() {
  const [large, setLarge] = useState(document.documentElement.dataset.text === 'large')
  const toggle = (on: boolean) => {
    setLarge(on)
    if (on) document.documentElement.dataset.text = 'large'
    else delete document.documentElement.dataset.text
    localStorage.setItem('text_size', on ? 'large' : 'normal')
  }
  return (
    <div className="flex items-center justify-between border-b border-line py-3">
      <b>글자 크게 보기</b><Switch label="글자 크게 보기" on={large} onChange={toggle} />
    </div>
  )
}

function ClaimForm() {
  const { refreshUser } = useAuth()
  const { showToast } = useToast()
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (password.length < 8) { setError('비밀번호를 8자 이상으로 적어 주세요.'); return }
    setBusy(true)
    setError('')
    try {
      await userApi.claim({ phone, password })
      await refreshUser()
      showToast('이제 다른 휴대폰에서도 열 수 있어요')
    } catch (err) {
      setError(errorText(err, '저장하지 못했어요. 다시 해 주세요.'))
      setBusy(false)
    }
  }
  return (
    <form onSubmit={submit} className="space-y-5 pt-3">
      <p>지금은 이 휴대폰에서만 열려요. 전화번호를 적어 두면 휴대폰을 바꿔도 달력이 그대로 남아요.</p>
      <Field label="전화번호" htmlFor="cl-ph">
        <input id="cl-ph" type="tel" inputMode="numeric" className="field" required autoComplete="tel-national" placeholder="01012345678"
          value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 11))} />
      </Field>
      <Field label="비밀번호 정하기" htmlFor="cl-pw" hint="8자 이상"><PasswordInput id="cl-pw" isNew value={password} onChange={setPassword} /></Field>
      <ErrorNote>{error}</ErrorNote>
      <button type="submit" className="btn btn-ink" disabled={busy}>{busy ? '저장하는 중' : '내 달력 보관하기'}</button>
    </form>
  )
}

function EditableRow({ label, value, type = 'text', onSave }: { label: string; value: string; type?: string; onSave: (v: string) => Promise<unknown> }) {
  const [draft, setDraft] = useState<string | null>(null)
  const [error, setError] = useState('')
  if (draft === null) {
    return (
      <button type="button" className="flex min-h-14 w-full items-center gap-3 border-b border-line text-left" onClick={() => setDraft(value)}>
        <span className="w-20 shrink-0 text-ink2">{label}</span><span className="flex-1 truncate">{value || '없음'}</span>
        <span className="underline underline-offset-4">바꾸기</span>
      </button>
    )
  }
  const save = async (e: FormEvent) => {
    e.preventDefault()
    try {
      await onSave(draft.trim())
      setDraft(null)
      setError('')
    } catch (err) {
      setError(errorText(err, '저장하지 못했어요.'))
    }
  }
  return (
    <form onSubmit={save} className="space-y-3 border-b border-line py-4">
      <Field label={label} htmlFor={`st-${label}`}>
        <input id={`st-${label}`} type={type} className="field" required maxLength={20} value={draft} autoFocus onChange={(e) => setDraft(e.target.value)} />
      </Field>
      <ErrorNote>{error}</ErrorNote>
      <div className="flex gap-2">
        <button type="button" className="btn btn-line" onClick={() => { setDraft(null); setError('') }}>취소</button>
        <button type="submit" className="btn btn-ink">저장</button>
      </div>
    </form>
  )
}

function PasswordRow() {
  const [open, setOpen] = useState(false)
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [error, setError] = useState('')
  const { showToast } = useToast()
  if (!open) {
    return (
      <button type="button" className="flex min-h-14 w-full items-center gap-3 border-b border-line text-left" onClick={() => setOpen(true)}>
        <span className="flex-1">비밀번호</span><span className="underline underline-offset-4">바꾸기</span>
      </button>
    )
  }
  const save = async (e: FormEvent) => {
    e.preventDefault()
    if (next.length < 8) { setError('새 비밀번호를 8자 이상으로 적어 주세요.'); return }
    try {
      await userApi.changePassword({ current_password: current, new_password: next })
      setOpen(false); setCurrent(''); setNext(''); setError('')
      showToast('비밀번호를 바꿨어요')
    } catch (err) {
      setError(errorText(err, '바꾸지 못했어요.'))
    }
  }
  return (
    <form onSubmit={save} className="space-y-4 border-b border-line py-4">
      <Field label="지금 비밀번호" htmlFor="pw-cur"><PasswordInput id="pw-cur" value={current} onChange={setCurrent} /></Field>
      <Field label="새 비밀번호" htmlFor="pw-new" hint="8자 이상"><PasswordInput id="pw-new" isNew value={next} onChange={setNext} /></Field>
      <ErrorNote>{error}</ErrorNote>
      <div className="flex gap-2">
        <button type="button" className="btn btn-line" onClick={() => { setOpen(false); setError('') }}>취소</button>
        <button type="submit" className="btn btn-ink">저장</button>
      </div>
    </form>
  )
}

export default function SettingsPage() {
  const { user, logout, refreshUser } = useAuth()
  const { showToast } = useToast()
  const navigate = useNavigate()
  const [leaving, setLeaving] = useState(false)
  if (!user) return null
  const guest = user.auth_provider === 'guest'

  const leave = async (remove: boolean) => {
    // 이 기기로 남의 알림이 오지 않게 먼저 끈다. 실패해도 나가는 건 막지 않는다.
    await turnOffPush().catch(() => {})
    if (remove) {
      try {
        await userApi.deleteMe()
      } catch (e) {
        showToast(errorText(e, '지우지 못했어요. 잠시 뒤 다시 해 주세요'), 'error')
        return
      }
    }
    logout()
    navigate('/start', { replace: true })
  }
  const saveMe = async (data: { username?: string; phone?: string }) => {
    await userApi.updateMe(data)
    await refreshUser()
    showToast('저장했어요')
  }

  return (
    <Layout>
      <h1 className="px-5 pt-7 text-2xl font-bold">설정</h1>
      <Section title="알림 받는 곳"><PushRow /><FeedRow /></Section>
      <Section title="보기"><TextSizeRow /></Section>
      <Section title={guest ? '내 달력 보관하기' : '내 계정'}>
        {guest ? <ClaimForm /> : (
          <>
            <EditableRow label="이름" value={user.username} onSave={(username) => saveMe({ username })} />
            <EditableRow label="전화번호" type="tel" value={user.phone ?? ''} onSave={(phone) => saveMe({ phone })} />
            {user.auth_provider === 'email' && <PasswordRow />}
            {user.is_admin && <Link to="/admin" className="flex min-h-14 items-center border-b border-line">관리자 화면</Link>}
          </>
        )}
      </Section>
      <div className="px-5 pt-9">
        {!guest && <button type="button" className="btn btn-line" onClick={() => leave(false)}>로그아웃</button>}
        {leaving ? (
          <div className="mt-3 rounded-lg bg-redwash p-4" role="alert">
            <p className="mb-3">적어 둔 것과 알림을 모두 지워요. 되돌릴 수 없어요.</p>
            <div className="flex gap-2">
              <button type="button" className="btn btn-line" onClick={() => setLeaving(false)}>그대로 두기</button>
              <button type="button" className="btn btn-red" onClick={() => leave(true)}>모두 지우기</button>
            </div>
          </div>
        ) : (
          <button type="button" className="mt-2 min-h-11 underline underline-offset-4" onClick={() => setLeaving(true)}>
            {guest ? '달력 모두 지우기' : '탈퇴하고 모두 지우기'}
          </button>
        )}
        <p className="mt-4 flex gap-5 text-ink2">
          <Link to="/terms" className="flex min-h-11 items-center underline underline-offset-4">이용약관</Link>
          <Link to="/privacy" className="flex min-h-11 items-center underline underline-offset-4">개인정보처리방침</Link>
        </p>
      </div>
    </Layout>
  )
}
