import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import MonthSheet from '../components/MonthSheet'
import { ErrorNote, Loading } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { authApi, errorText } from '../lib/api'
import type { CalendarEvent } from '../lib/api'

const ex = (day: number, type: CalendarEvent['type'], name: string): CalendarEvent => ({
  date: `2027-03-${String(day).padStart(2, '0')}`, type, item_id: day, kind: 'contract', name, owner: null, category: '', amount: null, days_left: 0,
})
const EXAMPLE = [ex(2, 'pay', '유튜브'), ex(9, 'end', '엄마 폰'), ex(15, 'pay', '넷플릭스'), ex(18, 'promo', '멜론'), ex(25, 'pay', '정수기'), ex(30, 'end', '인터넷')]

export default function Start() {
  const { user, loading, login } = useAuth()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  if (loading) return <Loading />
  if (user && !busy) return <Navigate to="/calendar" replace />

  const start = async () => {
    setBusy(true)
    setError('')
    try {
      const { data } = await authApi.guest()
      await login(data.access_token)
      navigate('/calendar', { replace: true })
    } catch (e) {
      setError(errorText(e, '시작하지 못했어요. 잠시 뒤 다시 눌러 주세요.'))
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-lg pb-10 lg:grid lg:max-w-5xl lg:grid-cols-2 lg:items-center lg:gap-14 lg:pt-14">
      <div className="px-5 pt-10">
        <p className="mb-5 text-lg font-bold">만기톡</p>
        <h1 className="text-[2.125rem] leading-[1.25] font-bold tracking-[-0.02em]">
          약정 끝나는 날,<br />달력에 적어 두면<br /><span className="text-red">미리 알려드려요</span>
        </h1>
        <p className="mt-4 mb-6 text-[1.0625rem]">
          우리집 인터넷, 엄마집 정수기, 아들 휴대폰까지 한곳에 적어요. 이름도 알림 시간도 내 마음대로, 무료로 써요.
        </p>
        <div className="space-y-3">
          <ErrorNote>{error}</ErrorNote>
          <button type="button" className="btn btn-ink" onClick={start} disabled={busy}>{busy ? '달력을 펴는 중' : '가입 없이 시작하기'}</button>
          <Link to="/login" className="btn btn-line">전에 쓰던 달력 열기</Link>
        </div>
      </div>
      <figure className="mt-9 px-2 lg:mt-0">
        <figcaption className="flex items-end justify-between px-3 pb-3">
          <span className="num text-[3.5rem] leading-[0.8] font-bold">3<span className="ml-1 font-sans text-xl">월</span></span>
          <span className="text-sm text-ink2">이렇게 적어 둬요 (예시)</span>
        </figcaption>
        <MonthSheet year={2027} month={3} today="" events={EXAMPLE} holidays={[{ date: '2027-03-01', name: '삼일절' }]} />
      </figure>
      <p className="px-5 pt-6 text-sm text-ink2">
        시작하면 <Link to="/terms" className="underline underline-offset-4">이용약관</Link>과{' '}
        <Link to="/privacy" className="underline underline-offset-4">개인정보처리방침</Link>에 동의하는 것으로 봐요.
      </p>
    </div>
  )
}
