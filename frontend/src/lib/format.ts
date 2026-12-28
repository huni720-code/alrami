import type { Anchor, CalendarEvent, Item, Reminder } from './api'

// 표시용 변환만. 날짜·금액 계산은 백엔드가 한다.

const WEEK = ['일', '월', '화', '수', '목', '금', '토']

function parts(iso: string) {
  const [y, m, d] = iso.split('-').map(Number)
  return { y, m, d }
}

export function weekdayIndex(iso: string) {
  const { y, m, d } = parts(iso)
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay()
}
export const weekday = (iso: string) => WEEK[weekdayIndex(iso)]

export function monthDay(iso: string) {
  const { m, d } = parts(iso)
  return `${m}월 ${d}일`
}
export function fullDate(iso: string) {
  return `${parts(iso).y}년 ${monthDay(iso)} ${weekday(iso)}요일`
}

export const won = (n: number) => `${n.toLocaleString('ko-KR')}원`

export function daysLeft(n: number) {
  if (n === 0) return '오늘'
  if (n === 1) return '내일'
  return n > 0 ? `${n}일 남음` : `${-n}일 지남`
}

export function timeLabel(hhmm: string) {
  const [h, m] = hhmm.split(':').map(Number)
  const half = h < 12 ? '오전' : '오후'
  return `${half} ${h % 12 || 12}시${m ? ` ${m}분` : ''}`
}

export const DAY_PRESETS = [0, 1, 3, 7, 14, 30, 60, -7]

export function daysBeforeLabel(n: number) {
  const named: Record<number, string> = { 0: '당일', 1: '하루 전', 7: '일주일 전', 30: '30일 전', 60: '60일 전', [-7]: '지나고 일주일 뒤' }
  return named[n] ?? (n > 0 ? `${n}일 전` : `지나고 ${-n}일 뒤`)
}

export function anchorLabel(anchor: Anchor, kind: Item['kind']) {
  if (anchor === 'pay') return '결제일'
  if (anchor === 'promo') return '할인 끝나는 날'
  return kind === 'etc' ? '그날' : '끝나는 날'
}

export function reminderLabel(r: Reminder, kind: Item['kind']) {
  return `${anchorLabel(r.anchor, kind)} ${daysBeforeLabel(r.days_before)}, ${timeLabel(r.at_time)}`
}

export function eventLabel(e: CalendarEvent) {
  if (e.type === 'end') return e.kind === 'etc' ? '챙길 날' : '끝나는 날'
  if (e.type === 'promo') return e.amount !== null ? `할인 끝, 이후 ${won(e.amount)}` : '할인 끝'
  return e.amount !== null ? won(e.amount) : '결제'
}
