import type { CalendarEvent, Item } from './api'

// 얼마나 가까운지는 서버의 status가 정하고, 여기서는 색만 고른다.
export type Tone = 'red' | 'amber' | 'green' | 'blue'

export const TONE: Record<Tone, { tile: string; text: string; mark: string; band: string }> = {
  red: { tile: 'bg-red text-white', text: 'font-bold text-red', mark: 'bg-red text-white font-bold', band: 'band-red' },
  amber: { tile: 'bg-amberwash text-amber', text: 'font-bold text-amber', mark: 'bg-amber text-white font-bold', band: 'band-amber' },
  green: { tile: 'bg-greenwash text-green', text: 'text-green', mark: 'bg-green text-white font-bold', band: 'band-green' },
  blue: { tile: 'bg-bluewash text-blue', text: 'text-ink2', mark: 'bg-bluewash text-ink', band: '' },
}

export function statusTone(status: Item['status']): Tone {
  if (status === null) return 'blue'
  return status === '여유' ? 'green' : status === '점검' ? 'amber' : 'red'
}
export const eventTone = (e: CalendarEvent): Tone => (e.type === 'promo' ? 'red' : statusTone(e.status))
