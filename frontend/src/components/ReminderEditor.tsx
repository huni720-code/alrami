import { Plus, X } from 'lucide-react'
import { useState } from 'react'
import type { Anchor, Kind, Reminder } from '../lib/api'
import { DAY_PRESETS, anchorLabel, daysBeforeLabel, timeLabel } from '../lib/format'

const TIMES = Array.from({ length: 48 }, (_, i) => `${String(i >> 1).padStart(2, '0')}:${i % 2 ? '30' : '00'}`)
const MAX = 10

function DaysField({ value, onChange, label }: { value: number; onChange: (n: number) => void; label: string }) {
  const [typing, setTyping] = useState(!DAY_PRESETS.includes(value))
  const [text, setText] = useState(String(value))
  if (typing) {
    return (
      <span className="flex basis-full items-center gap-2">
        <input className="field w-20! text-center" inputMode="numeric" aria-label={`${label}, 며칠 전`} value={text} autoFocus={text === ''}
          onChange={(e) => {
            const t = e.target.value.replace(/\D/g, '').slice(0, 3)
            setText(t)
            if (t !== '') onChange(Math.min(365, Number(t)))
          }}
          onBlur={() => setText(String(value))} />
        <span className="whitespace-nowrap">일 전</span>
        <button type="button" className="ml-auto min-h-11 px-1 text-sm whitespace-nowrap underline underline-offset-4"
          onClick={() => { setTyping(false); if (!DAY_PRESETS.includes(value)) onChange(7) }}>
          고르기
        </button>
      </span>
    )
  }
  return (
    <select className="field w-auto! min-w-0 flex-1 basis-32" aria-label={`${label}, 언제`} value={value}
      onChange={(e) => {
        if (e.target.value === 'custom') { setText(''); setTyping(true) } else onChange(Number(e.target.value))
      }}>
      {DAY_PRESETS.map((d) => <option key={d} value={d}>{daysBeforeLabel(d)}</option>)}
      <option value="custom">며칠 전인지 직접 적기</option>
    </select>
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
      {value.length === 0 && <p className="mb-3 text-ink2">알림 없이 달력에만 적어 둬요.</p>}
      <ul className="space-y-3">
        {value.map((r, i) => anchors.includes(r.anchor) && (
          <li key={r.key} className="flex items-start gap-1 rounded-lg bg-field py-3 pr-1 pl-3">
            <div className="grid min-w-0 flex-1 gap-2">
              {anchors.length > 1 && (
                <select className="field" aria-label={`알림 ${i + 1}, 무엇을 기준으로`} value={r.anchor} onChange={(e) => patch(i, { anchor: e.target.value as Anchor })}>
                  {anchors.map((a) => <option key={a} value={a}>{anchorLabel(a, kind)}</option>)}
                </select>
              )}
              <div className="flex flex-wrap gap-2">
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
