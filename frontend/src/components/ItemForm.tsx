import { useEffect, useId, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { errorText, itemApi } from '../lib/api'
import type { Anchor, Item, ItemInput, Reminder } from '../lib/api'
import { fullDate } from '../lib/format'
import ReminderEditor from './ReminderEditor'
import type { ReminderRow } from './ReminderEditor'
import { ErrorNote, Field, Picks } from './ui'

type Mode = 'end' | 'monthly' | 'yearly'
const MODES: { value: Mode; label: string }[] = [
  { value: 'end', label: '끝나는 날' }, { value: 'monthly', label: '매달 결제일' }, { value: 'yearly', label: '매년 결제일' },
]
const PICK_DATE = 0
const TERMS = [...[1, 2, 3, 4, 5].map((y) => ({ value: y * 12, label: `${y}년 뒤` })), { value: PICK_DATE, label: '날짜 고르기' }]
const DAYS = Array.from({ length: 31 }, (_, i) => i + 1)
const MONTHS = DAYS.slice(0, 12)

export interface ItemDefaults { name?: string; date?: string; item?: Item }

const localToday = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const reminder = (anchor: Anchor, days_before: number): Reminder => ({ anchor, days_before, at_time: '09:00', is_on: true })
const startingReminders = (mode: Mode) => (mode === 'end' ? [reminder('end', 30), reminder('end', 7)] : [reminder('pay', 1)])
const withKeys = (list: Reminder[]): ReminderRow[] => list.map((r, i) => ({ ...r, key: `${r.anchor}${i}` }))

export default function ItemForm({ defaults, submitLabel, onSubmit }: {
  defaults: ItemDefaults
  submitLabel: string
  onSubmit: (data: ItemInput) => Promise<void>
}) {
  const { item } = defaults
  const uid = useId()
  const id = (s: string) => `${uid}-${s}`
  const errorRef = useRef<HTMLDivElement>(null)

  const [name, setName] = useState(item?.display_name ?? defaults.name ?? '')
  const [mode, setMode] = useState<Mode>(item?.kind === 'subscription' ? item.pay_cycle : 'end')
  const [term, setTerm] = useState<number | null>(() => {
    if (item?.end_date) return item.start_date && TERMS.some((t) => t.value === item.term_months) ? item.term_months : PICK_DATE
    return defaults.date ? PICK_DATE : null
  })
  const [start, setStart] = useState(item?.start_date ?? localToday())
  const [endDate, setEndDate] = useState(item?.end_date ?? defaults.date ?? '')
  const [guess, setGuess] = useState<string | null>(null)
  const [reminders, setReminders] = useState<ReminderRow[]>(() => withKeys(item?.reminders ?? startingReminders(mode)))
  const [payDay, setPayDay] = useState(item?.pay_day?.toString() ?? '')
  const [payMonth, setPayMonth] = useState(item?.pay_month?.toString() ?? '')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const ends = mode === 'end'
  const byTerm = ends && term !== null && term !== PICK_DATE

  // 날짜는 서버가 계산한다.
  useEffect(() => {
    if (!byTerm || !start) return
    let alive = true
    itemApi.estimate(start, term)
      .then((r) => { if (alive) setGuess(r.data.end_date) })
      .catch(() => { if (alive) setGuess(null) })
    return () => { alive = false }
  }, [byTerm, start, term])

  // 예전에 결제일까지 적어 둔 약정은 결제일 알림도 그대로 둔다.
  const keepsPay = ends && !!item?.pay_day && item.kind !== 'subscription'
  const anchors: Anchor[] = ends ? (keepsPay ? ['end', 'pay'] : ['end']) : ['pay']

  const changeMode = (next: Mode) => {
    if ((next === 'end') !== ends) setReminders(withKeys(startingReminders(next)))
    if (next !== 'end' && !payDay && defaults.date) {
      setPayDay(String(Number(defaults.date.slice(8))))
      setPayMonth(String(Number(defaults.date.slice(5, 7))))
    }
    setMode(next)
    setError('')
  }

  const problem = () => {
    if (!name.trim()) return '이름을 적어 주세요.'
    if (ends && term === null) return '언제 끝나는지 골라 주세요.'
    if (ends && (byTerm ? !start : !endDate)) return byTerm ? '시작한 날을 골라 주세요.' : '끝나는 날을 골라 주세요.'
    if (!ends && !payDay) return '결제일을 골라 주세요.'
    if (mode === 'yearly' && !payMonth) return '몇 월에 결제되는지 골라 주세요.'
    return ''
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    const issue = problem()
    setError(issue)
    if (issue) {
      requestAnimationFrame(() => errorRef.current?.scrollIntoView({ block: 'center' }))
      return
    }
    const kind = !ends ? 'subscription' : item && item.kind !== 'subscription' ? item.kind : 'contract'
    const data: ItemInput = {
      kind, category: item && item.kind === kind ? item.category : ends ? '약정' : '구독', name: name.trim(),
      reminders: reminders.filter((r) => anchors.includes(r.anchor))
        .map(({ anchor, days_before, at_time, is_on }) => ({ anchor, days_before, at_time, is_on })),
      start_date: byTerm ? start : null, term_months: byTerm ? term : null, end_date: ends && !byTerm ? endDate : null, accuracy: 'confirmed',
      ...(keepsPay ? {} : {
        pay_cycle: mode === 'yearly' ? 'yearly' : 'monthly',
        pay_day: ends ? null : Number(payDay), pay_month: mode === 'yearly' ? Number(payMonth) : null,
      }),
    }
    setBusy(true)
    try {
      await onSubmit(data)
    } catch (err) {
      setError(errorText(err, '저장하지 못했어요. 적은 내용을 확인해 주세요.'))
    }
    setBusy(false)
  }

  const payWhen = (
    <div className="flex gap-3">
      {mode === 'yearly' && (
        <div className="flex-1">
          <Field label="결제하는 달" htmlFor={id('pm')}>
            <select id={id('pm')} className="field" value={payMonth} onChange={(e) => setPayMonth(e.target.value)}>
              <option value="">고르기</option>
              {MONTHS.map((m) => <option key={m} value={m}>{m}월</option>)}
            </select>
          </Field>
        </div>
      )}
      <div className="flex-1">
        <Field label="결제일" htmlFor={id('pd')}>
          <select id={id('pd')} className="field" value={payDay} onChange={(e) => setPayDay(e.target.value)}>
            <option value="">고르기</option>
            {DAYS.map((d) => <option key={d} value={d}>{d === 31 ? '31일 (말일)' : `${d}일`}</option>)}
          </select>
        </Field>
      </div>
    </div>
  )
  return (
    <form onSubmit={submit} onChange={() => setError('')} noValidate className="space-y-9 px-5 pt-6 pb-8">
      <Field label="이름" htmlFor={id('name')}>
        <input id={id('name')} className="field text-xl font-bold" maxLength={30} placeholder="예: 엄마집 인터넷" value={name}
          autoFocus={!item && !defaults.name} onChange={(e) => setName(e.target.value)} />
      </Field>

      <fieldset className="space-y-4">
        <legend className="mb-1.5 font-bold">언제를 챙길까요?</legend>
        <Picks thirds label="어떤 날인지" options={MODES} value={mode} onChange={changeMode} />
        {ends ? (
          <>
            <div className="border-t border-line pt-4"><Picks thirds label="언제 끝나는지" options={TERMS} value={term} onChange={(t) => { setTerm(t); setError('') }} /></div>
            {byTerm && (
              <>
                <Field label="시작한 날" htmlFor={id('start')}>
                  <input id={id('start')} type="date" className="field" value={start} onChange={(e) => setStart(e.target.value)} />
                </Field>
                {guess && start && <p aria-live="polite"><b className="text-red">{fullDate(guess)}</b>에 끝나요.</p>}
              </>
            )}
            {term === PICK_DATE && <input type="date" aria-label="끝나는 날" className="field" value={endDate} onChange={(e) => setEndDate(e.target.value)} />}
          </>
        ) : payWhen}
      </fieldset>

      <fieldset>
        <legend className="mb-1.5 font-bold">며칠 전에 알려드릴까요?</legend>
        <ReminderEditor kind={item?.kind ?? 'contract'} anchors={anchors} value={reminders} onChange={setReminders} />
      </fieldset>

      <div ref={errorRef} className="space-y-3">
        <ErrorNote>{error}</ErrorNote>
        <button type="submit" className="btn btn-main" disabled={busy}>{busy ? '저장하는 중' : submitLabel}</button>
      </div>
    </form>
  )
}
