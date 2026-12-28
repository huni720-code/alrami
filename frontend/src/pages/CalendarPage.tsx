import { useCallback, useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import AlertNudge from '../components/AlertNudge'
import DateTile from '../components/DateTile'
import Layout from '../components/Layout'
import MonthSheet from '../components/MonthSheet'
import { LoadFailed, Loading } from '../components/ui'
import { calendarApi } from '../lib/api'
import type { CalendarEvent, MonthView } from '../lib/api'
import { eventLabel, monthDay, weekday } from '../lib/format'
import { TONE, eventTone } from '../lib/tone'

function EventRow({ e, withDate }: { e: CalendarEvent; withDate: boolean }) {
  const tone = eventTone(e)
  return (
    <li className="border-b border-line">
      <Link to={`/items/${e.item_id}`} className="flex min-h-16 items-center gap-4 px-5 py-3 hover:bg-field">
        {withDate && <DateTile iso={e.date} tone={tone} />}
        <span className="min-w-0 flex-1">
          <b className="block truncate text-[1.0625rem]">{e.name}</b>
          <span className="text-ink2">{eventLabel(e)}</span>
        </span>
        <span className={`shrink-0 ${TONE[tone].text}`}>{e.left_label}</span>
      </Link>
    </li>
  )
}

// 달 이동은 주소에 담는다. 항목을 보고 뒤로 와도 보던 달이 그대로 있게.
function parseMonth(raw: string | null) {
  const m = raw?.match(/^(\d{4})-(\d{2})$/)
  const now = new Date()
  if (!m || +m[2] < 1 || +m[2] > 12 || +m[1] < 2020 || +m[1] > 2045) return { year: now.getFullYear(), month: now.getMonth() + 1 }
  return { year: +m[1], month: +m[2] }
}

export default function CalendarPage() {
  const [params, setParams] = useSearchParams()
  const { year, month } = parseMonth(params.get('m'))
  const [view, setView] = useState<MonthView | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [selected, setSelected] = useState<string | null>(null)
  const [turn, setTurn] = useState<'next' | 'prev' | null>(null)

  useEffect(() => {
    let alive = true
    calendarApi.month(year, month)
      .then((r) => { if (alive) { setView(r.data); setFailed(false) } })
      .catch(() => { if (alive) setFailed(true) })
    return () => { alive = false }
  }, [year, month, attempt])

  const move = useCallback((step: number) => {
    const index = year * 12 + month - 1 + step
    setTurn(step > 0 ? 'next' : 'prev')
    setSelected(null)
    const m = `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`
    setParams({ m }, { replace: true })
  }, [year, month, setParams])

  if (failed) return <Layout><LoadFailed onRetry={() => { setFailed(false); setAttempt((n) => n + 1) }} /></Layout>
  if (!view) return <Layout><Loading /></Layout>

  const isThisMonth = view.today.startsWith(`${view.year}-${String(view.month).padStart(2, '0')}`)
  const dayEvents = selected ? view.events.filter((e) => e.date === selected) : []
  const holiday = selected ? view.holidays.find((h) => h.date === selected) : undefined
  // 달을 넘긴 뒤 새 달의 자료가 오기 전까지는 이전 장을 그대로 보여준다.
  const sheetKey = `${view.year}-${view.month}`

  return (
    <Layout wide>
      <header className="band flex items-end justify-between gap-3 px-5 pt-5 pb-4">
        <h1 className="flex items-end gap-2">
          <span className="num text-[4.5rem] leading-[0.8] font-bold tracking-[-0.03em]">{view.month}</span>
          <span className="leading-tight font-bold">월<br /><span className="num font-normal text-white">{view.year}</span></span>
        </h1>
        <div className="flex items-center">
          {!isThisMonth && (
            <button type="button" className="min-h-11 px-2 font-bold underline underline-offset-4"
              onClick={() => { setTurn(null); setSelected(null); setParams({}, { replace: true }) }}>
              이번 달
            </button>
          )}
          <button type="button" aria-label="이전 달" onClick={() => move(-1)} className="flex size-11 items-center justify-center"><ChevronLeft /></button>
          <button type="button" aria-label="다음 달" onClick={() => move(1)} className="flex size-11 items-center justify-center"><ChevronRight /></button>
        </div>
      </header>
      <div className="lg:grid lg:grid-cols-[3fr_2fr] lg:gap-10">
        <section aria-label={`${view.year}년 ${view.month}월`}>
          <div className="overflow-hidden px-2">
            <div key={sheetKey} className={turn ? `sheet-${turn}` : ''}>
              <MonthSheet {...view} selected={selected} onSelect={(d) => setSelected((cur) => (cur === d ? null : d))} />
            </div>
          </div>
        </section>

        <div className="lg:pt-6">
          {view.item_count > 0 && <AlertNudge />}

          {selected ? (
            <section className="pt-5" aria-live="polite">
              <h2 className="border-b border-ink px-5 pb-2 text-lg font-bold">
                {monthDay(selected)} {weekday(selected)}요일{holiday && <span className="ml-2 text-base text-red">{holiday.name}</span>}
              </h2>
              {dayEvents.length > 0
                ? <ul>{dayEvents.map((e) => <EventRow key={`${e.type}${e.item_id}`} e={e} withDate={false} />)}</ul>
                : <p className="px-5 py-4 text-ink2">적어 둔 일이 없어요.</p>}
              <div className="px-5 pt-4">
                <Link to={`/add?date=${selected}`} className="btn btn-line">이날에 적기</Link>
              </div>
            </section>
          ) : view.item_count === 0 ? (
            <section className="px-5 pt-7">
              <h2 className="text-xl font-bold">아직 비어 있어요</h2>
              <p className="mt-1 mb-5">휴대폰 약정부터 적어 보세요. 시작한 날과 몇 년짜리인지만 알면 돼요.</p>
              <Link to="/add" className="btn btn-main">첫 줄 적기</Link>
            </section>
          ) : (
            <section className="pt-5">
              <h2 className="border-b border-ink px-5 pb-2 text-lg font-bold">다가오는 일</h2>
              {view.upcoming.length > 0
                ? <ul>{view.upcoming.map((e) => <EventRow key={`${e.type}${e.item_id}${e.date}`} e={e} withDate />)}</ul>
                : <p className="px-5 py-4 text-ink2">두 달 안에는 챙길 일이 없어요.</p>}
            </section>
          )}
        </div>
      </div>
    </Layout>
  )
}
