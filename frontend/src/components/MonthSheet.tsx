import type { CalendarEvent } from '../lib/api'
import { weekdayIndex } from '../lib/format'
import { TONE, eventTone } from '../lib/tone'

const WEEK = ['일', '월', '화', '수', '목', '금', '토']
const pad = (n: number) => String(n).padStart(2, '0')

export default function MonthSheet({ year, month, today, events, holidays, selected, onSelect }: {
  year: number
  month: number
  today: string
  events: CalendarEvent[]
  holidays: { date: string; name: string }[]
  selected?: string | null
  onSelect?: (date: string) => void
}) {
  const first = `${year}-${pad(month)}-01`
  const lead = weekdayIndex(first)
  const length = new Date(Date.UTC(year, month, 0)).getUTCDate()
  const days = Array.from({ length }, (_, i) => `${year}-${pad(month)}-${pad(i + 1)}`)
  const holiday = new Map(holidays.map((h) => [h.date, h.name]))
  const byDay = new Map<string, CalendarEvent[]>()
  for (const e of events) byDay.set(e.date, [...(byDay.get(e.date) ?? []), e])

  return (
    <div>
      <div className="grid grid-cols-7 border-b-2 border-ink text-center text-sm font-bold" aria-hidden>
        {WEEK.map((w, i) => (
          <div key={w} className={`py-1.5 ${i === 0 ? 'text-red' : i === 6 ? 'text-blue' : ''}`}>{w}</div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {Array.from({ length: lead }, (_, i) => <div key={i} className="border-b border-line" />)}
        {days.map((date, i) => {
          const col = (lead + i) % 7
          const list = byDay.get(date) ?? []
          const off = holiday.get(date)
          const tone = col === 0 || off ? 'text-red' : col === 6 ? 'text-blue' : 'text-ink'
          const isToday = date === today
          const isSelected = date === selected
          const label = [
            `${month}월 ${i + 1}일 ${WEEK[col]}요일`, isToday && '오늘', off, ...list.map((e) => e.name),
          ].filter(Boolean).join(', ')
          const inner = (
            <>
              <span className={`num flex h-7 min-w-7 items-center justify-center text-xl leading-none font-bold ${
                isToday ? 'rounded-full bg-blue px-1 text-white' : tone}`}>
                {i + 1}
              </span>
              <span className="mt-1 flex w-full flex-col gap-0.5">
                {list.slice(0, list.length > 2 ? 1 : 2).map((e) => (
                  <span key={`${e.type}${e.item_id}`}
                    className={`block overflow-hidden rounded-sm px-0.5 text-[0.6875rem] leading-[1.125rem] whitespace-nowrap ${e.type === 'promo' ? 'bg-white font-bold text-red ring-1 ring-inset ring-red' : TONE[eventTone(e)].mark}`}>
                    {e.name}
                  </span>
                ))}
                {list.length > 2 && <span className="text-[0.6875rem] leading-[1.125rem] font-bold">외 {list.length - 1}개</span>}
              </span>
            </>
          )
          const cell = `flex min-h-[4.75rem] min-w-0 flex-col items-center border-b border-line px-px pt-1.5 pb-1 ${
            isSelected ? 'bg-yellowwash' : ''}`
          return onSelect ? (
            <button key={date} type="button" aria-label={label} aria-pressed={isSelected} onClick={() => onSelect(date)} className={cell}>
              {inner}
            </button>
          ) : (
            <div key={date} className={cell}>{inner}</div>
          )
        })}
        {Array.from({ length: (7 - ((lead + length) % 7)) % 7 }, (_, i) => <div key={`end${i}`} className="border-b border-line" />)}
      </div>
    </div>
  )
}
