import { TONE } from '../lib/tone'
import type { Tone } from '../lib/tone'

/** 달력에서 뜯어 낸 듯한 날짜 칸. 색으로 얼마나 가까운지 알아본다. */
export default function DateTile({ iso, tone, withYear = false }: { iso: string; tone: Tone; withYear?: boolean }) {
  const [y, m, d] = iso.split('-').map(Number)
  return (
    <span className={`flex w-15 shrink-0 flex-col items-center rounded-lg py-1.5 ${TONE[tone].tile}`}>
      <span className="text-[0.8125rem] leading-tight">{withYear ? `${y}년` : `${m}월`}</span>
      <span className="num text-xl leading-tight font-bold">{withYear ? `${m}.${d}` : d}</span>
    </span>
  )
}
