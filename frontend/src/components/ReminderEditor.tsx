import { Plus, X } from 'lucide-react'
import { useState } from 'react'
import type { Anchor, Kind, Reminder } from '../lib/api'
import { anchorLabel, daysBeforeLabel, timeLabel } from '../lib/format'

const TIMES = Array.from({ length: 48 }, (_, i) => `${String(i >> 1).padStart(2, '0')}:${i % 2 ? '30' : '00'}`)
const MAX = 10

/** 며칠 전인지 숫자로 바로 적는다. 0은 그날. */
function DaysField({ value, onChange, label }: { value: number; onChange: (n: number) => void; label: string }) {
  const [text, setText] = useState(String(value))
  // 예전 버전에서 만든 '지난 뒤' 알림
  if (value < 0) return <span className="flex min-h-13 items-center px-1">{daysBeforeLabel(value)}</span>
  return (
    <span className="flex items-center gap-2">
      <input className="field w-18! px-2! text-center" inputMode="numeric" aria-label={`${label}, 며칠 전`} value={text}
        onFocus={(e) => e.target.select()}
        onChange={(e) => {
          const t = e.target.value.replace(/\D/g, '').slice(0, 3)
          setText(t)
          if (t !== '') onChange(Math.min(365, Number(t)))
        }}
        onBlur={() => setText(String(value))} />
      <span className="whitespace-nowrap">{value === 0 ? '그날' : '일 전'}</span>
    </span>
  )
}

/** 줄을 지워도 입력 칸 상태가 옆줄로 옮겨 가지 않게 고유 번호를 붙인다. */
export type ReminderRow = Reminder & { key: string }

export default function ReminderEditor({ kind, anchors, value, onChange }: {
  kind: Kind
  anchors: Anchor[]
  value: ReminderRow[]
  onChange: (r: ReminderRow[]) => void
}) {
  const patch = (i: number, p: Partial<Reminder>) => onChange(value.map((r, j) => (j === i ? { ...r, ...p } : r)))

  const add = () => {
    const anchor = anchors[0]
    const used = new Set(value.filter((r) => r.anchor === anchor).map((r) => r.days_before))
    const days = [7, 1, 0, 30, 3, 14, 60].find((d) => !used.has(d)) ?? 7
    onChange([...value, { key: `new-${Date.now()}`, anchor, days_before: days, at_time: '09:00', is_on: true }])
  }

  return (
    <div>
      {value.length === 0 && <p className="mb-3 text-ink2">알림 없이 적어만 둬요.</p>}
      <ul className="space-y-3">
        {value.map((r, i) => anchors.includes(r.anchor) && (
          <li key={r.key} className="flex items-start gap-1 rounded-lg bg-yellowwash py-3 pr-1 pl-3">
            <div className="grid min-w-0 flex-1 gap-2">
              {anchors.length > 1 && (
                <select className="field" aria-label={`알림 ${i + 1}, 무엇을 기준으로`} value={r.anchor} onChange={(e) => patch(i, { anchor: e.target.value as Anchor })}>
                  {anchors.map((a) => <option key={a} value={a}>{anchorLabel(a, kind)}</option>)}
                </select>
              )}
              <div className="flex flex-wrap items-center gap-3">
              <DaysField label={`알림 ${i + 1}`} value={r.days_before} onChange={(days_before) => patch(i, { days_before })} />
              <select className="field w-auto! min-w-0 flex-1 basis-32" aria-label={`알림 ${i + 1}, 몇 시`} value={r.at_time} onChange={(e) => patch(i, { at_time: e.target.value })}>
                {TIMES.map((t) => <option key={t} value={t}>{timeLabel(t)}</option>)}
              </select>
              </div>
            </div>
            <button type="button" aria-label={`알림 ${i + 1} 지우기`} className="flex size-11 shrink-0 items-center justify-center"
              onClick={() => onChange(value.filter((_, j) => j !== i))}>
              <X size={20} />
            </button>
          </li>
        ))}
      </ul>
      {anchors.length > 0 && value.length < MAX && (
        <button type="button" className="btn btn-line mt-3" onClick={add}><Plus size={20} aria-hidden />알림 하나 더</button>
      )}
    </div>
  )
}
