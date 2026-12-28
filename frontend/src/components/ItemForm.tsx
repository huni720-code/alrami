import { useEffect, useId, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { ChevronDown, Phone } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { errorText, itemApi } from '../lib/api'
import type { Anchor, Item, ItemInput, ProviderInfo, Reminder } from '../lib/api'
import { fullDate } from '../lib/format'
import ReminderEditor from './ReminderEditor'
import type { ReminderRow } from './ReminderEditor'
import { ErrorNote, Field, Picks, Switch } from './ui'

type Mode = 'end' | 'monthly' | 'yearly'
const MODES: { value: Mode; label: string }[] = [
  { value: 'end', label: '끝나는 날' }, { value: 'monthly', label: '매달 결제일' }, { value: 'yearly', label: '매년 결제일' },
]
const PICK_DATE = 0
const TERMS = [...[1, 2, 3, 4, 5].map((y) => ({ value: y * 12, label: `${y}년 뒤` })), { value: PICK_DATE, label: '날짜 고르기' }]
const DAYS = Array.from({ length: 31 }, (_, i) => i + 1)
const MONTHS = DAYS.slice(0, 12)

export interface ItemDefaults { name?: string; date?: string; owner?: string; item?: Item }

const localToday = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const onlyDigits = (s: string) => s.replace(/\D/g, '').slice(0, 8)
const withComma = (s: string) => (s ? Number(s).toLocaleString('ko-KR') : '')

function MoneyInput({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  return (
    <span className="relative block">
      <input id={id} className="field num pr-10! text-right" inputMode="numeric" placeholder="0"
        value={withComma(value)} onChange={(e) => onChange(onlyDigits(e.target.value))} />
      <span className="absolute inset-y-0 right-3.5 flex items-center" aria-hidden>원</span>
    </span>
  )
}

const reminder = (anchor: Anchor, days_before: number): Reminder => ({ anchor, days_before, at_time: '09:00', is_on: true })
const startingReminders = (mode: Mode) => (mode === 'end' ? [reminder('end', 30), reminder('end', 7)] : [reminder('pay', 1)])
const withKeys = (list: Reminder[]): ReminderRow[] => list.map((r, i) => ({ ...r, key: `${r.anchor}${i}` }))

const COMMON_OWNERS = ['우리집', '엄마집', '아들', '딸']
const NEW_OWNER = '직접 적기'

/** 누구 것인지. 전에 적은 이름이 먼저 나오고, 다시 누르면 지워진다. */
function OwnerField({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  const [mine, setMine] = useState<string[]>([])
  const [typing, setTyping] = useState(false)
  const { user } = useAuth()
  useEffect(() => { if (user) itemApi.owners().then((r) => setMine(r.data)).catch(() => {}) }, [user])
  const options = [...new Set([...mine, ...COMMON_OWNERS, ...(value && !typing ? [value] : [])])]
  return (
    <Field label="누구 것인가요?" htmlFor={typing ? id : undefined} hint="안 골라도 돼요.">
      <Picks label="누구 것인지 고르기" options={[...options, NEW_OWNER].map((o) => ({ value: o, label: o }))} value={typing ? NEW_OWNER : value}
        onChange={(o) => {
          setTyping(o === NEW_OWNER)
          onChange(o === NEW_OWNER || o === value ? '' : o)
        }} />
      {typing && <input id={id} className="field mt-2" maxLength={20} placeholder="예: 할머니 댁" autoFocus value={value} onChange={(e) => onChange(e.target.value)} />}
    </Field>
  )
}

/** 회사 고객센터 안내. 확인된 번호가 있는 회사만 보여준다. */
function AskProvider({ provider }: { provider: string }) {
  const [all, setAll] = useState<ProviderInfo[]>([])
  useEffect(() => { itemApi.providerInfo().then((r) => setAll(r.data)).catch(() => {}) }, [])
  const info = all.find((p) => p.provider === provider || p.provider.startsWith(`${provider}(`))
  const center = info?.center_number?.split('/')[0].trim()
  const phone = center ?? info?.short_number
  if (!info || !phone) return null
  return (
    <div className="rounded-lg bg-field p-4">
      <p>정확한 날은 {provider}에 전화해 “약정 언제 끝나요?”라고 물어보면 알려줘요.</p>
      <a href={`tel:${phone.replace(/-/g, '')}`} className="mt-2 inline-flex min-h-11 items-center gap-2 font-bold underline underline-offset-4">
        <Phone size={18} aria-hidden />{phone}에 전화하기
      </a>
    </div>
  )
}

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
  const [owner, setOwner] = useState(item?.owner_label ?? defaults.owner ?? '')

  const [fee, setFee] = useState(item?.monthly_fee?.toString() ?? '')
  const [endCycle, setEndCycle] = useState<'monthly' | 'yearly'>(item?.pay_cycle ?? 'monthly')
  const [payDay, setPayDay] = useState(item?.pay_day?.toString() ?? '')
  const [payMonth, setPayMonth] = useState(item?.pay_month?.toString() ?? '')
  const [promo, setPromo] = useState(!!item?.promo_end_date)
  const [promoEnd, setPromoEnd] = useState(item?.promo_end_date ?? '')
  const [feeAfter, setFeeAfter] = useState(item?.fee_after_promo?.toString() ?? '')
  const [provider, setProvider] = useState(item?.provider ?? '')
  const [memo, setMemo] = useState(item?.memo ?? '')
  const [more, setMore] = useState(!!item)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const ends = mode === 'end'
  const cycle = ends ? endCycle : mode
  const pays = !!payDay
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

  const anchors: Anchor[] = [...(ends ? ['end' as const] : []), ...(!ends || pays ? ['pay' as const] : []), ...(promo ? ['promo' as const] : [])]

  const changeMode = (next: Mode) => {
    if ((next === 'end') !== ends) setReminders(withKeys([...startingReminders(next), ...reminders.filter((r) => r.anchor === 'promo')]))
    if (next === 'end') {
      if (payDay || fee) setMore(true) // 적어 둔 결제 내용이 안 보이는 채로 저장되지 않게
    } else if (!payDay && defaults.date) {
      setPayDay(String(Number(defaults.date.slice(8))))
      setPayMonth(String(Number(defaults.date.slice(5, 7))))
    }
    setMode(next)
    setError('')
  }
  const togglePromo = (on: boolean) => {
    setPromo(on)
    if (on && !reminders.some((r) => r.anchor === 'promo')) setReminders([...reminders, { ...reminder('promo', 3), key: 'promo' }])
  }

  const problem = () => {
    if (!name.trim()) return '이름을 적어 주세요.'
    if (ends && term === null) return '언제 끝나는지 골라 주세요.'
    if (ends && (byTerm ? !start : !endDate)) return byTerm ? '시작한 날을 골라 주세요.' : '끝나는 날을 골라 주세요.'
    if (!ends && !payDay) return '결제일을 골라 주세요.'
    if ((!ends || pays) && cycle === 'yearly' && !payMonth) return '몇 월에 결제되는지 골라 주세요.'
    if (promo && !promoEnd) return '할인이 끝나는 날을 골라 주세요.'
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
    const num = (s: string) => (s === '' ? null : Number(s))
    const kind = !ends ? 'subscription' : item && item.kind !== 'subscription' ? item.kind : 'contract'
    const data: ItemInput = {
      kind, category: item && item.kind === kind ? item.category : ends ? '약정' : '구독',
      name: name.trim(), owner_label: owner.trim() || null, provider: provider.trim(), memo: memo.trim() || null,
      reminders: reminders.filter((r) => anchors.includes(r.anchor))
        .map(({ anchor, days_before, at_time, is_on }) => ({ anchor, days_before, at_time, is_on })),
      start_date: byTerm ? start : null, term_months: byTerm ? term : null, end_date: ends && !byTerm ? endDate : null, accuracy: 'confirmed',
      monthly_fee: num(fee), pay_cycle: cycle, pay_day: pays ? num(payDay) : null, pay_month: pays && cycle === 'yearly' ? num(payMonth) : null,
      promo_end_date: promo ? promoEnd : null, fee_after_promo: promo ? num(feeAfter) : null,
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
      {cycle === 'yearly' && (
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
  const money = (
    <Field label={promo ? '지금 내는 할인 금액' : '금액'} htmlFor={id('fee')}>
      <MoneyInput id={id('fee')} value={fee} onChange={setFee} />
    </Field>
  )

  return (
    <form onSubmit={submit} onChange={() => setError('')} noValidate className="space-y-9 px-5 pt-3 pb-8">
      <Field label="이름" htmlFor={id('name')}>
        <input id={id('name')} className="field text-xl font-bold" maxLength={30} placeholder="예: 엄마집 인터넷" value={name}
          autoFocus={!item && !defaults.name} onChange={(e) => setName(e.target.value)} />
      </Field>

      <fieldset className="space-y-4">
        <legend className="mb-1.5 font-bold">언제를 챙길까요?</legend>
        <Picks label="어떤 날인지" options={MODES} value={mode} onChange={changeMode} />
        {ends ? (
          <>
            <div className="border-t border-line pt-4"><Picks label="언제 끝나는지" options={TERMS} value={term} onChange={(t) => { setTerm(t); setError('') }} /></div>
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
        ) : <>{payWhen}{money}</>}
      </fieldset>

      <fieldset>
        <legend className="mb-1.5 font-bold">며칠 전에 알려드릴까요?</legend>
        <ReminderEditor kind={item?.kind ?? 'contract'} anchors={anchors} value={reminders} onChange={setReminders} />
      </fieldset>

      <OwnerField id={id('owner')} value={owner} onChange={setOwner} />

      <div>
        <button type="button" aria-expanded={more} onClick={() => setMore(!more)}
          className="flex min-h-13 w-full items-center justify-between border-y border-line text-left">
          <span><b>더 적기</b> <span className="text-ink2">{ends ? '금액, 할인, 회사, 메모' : '할인, 메모'}</span></span>
          <ChevronDown size={20} aria-hidden className={more ? 'rotate-180' : ''} />
        </button>
        {more && (
          <div className="space-y-6 pt-5">
            {ends && (
              <>
                {money}
                <Picks label="결제 주기" value={endCycle} onChange={setEndCycle}
                  options={[{ value: 'monthly', label: '매달' }, { value: 'yearly', label: '1년에 한 번' }]} />
                {payWhen}
              </>
            )}
            <div className="flex items-center justify-between">
              <span><b>지금 할인받고 있어요</b><br /><span className="text-sm text-ink2">할인이 끝나는 날도 알려드려요.</span></span>
              <Switch on={promo} onChange={togglePromo} label="지금 할인받고 있어요" />
            </div>
            {promo && (
              <>
                <Field label="할인이 끝나는 날" htmlFor={id('promo')}>
                  <input id={id('promo')} type="date" className="field" value={promoEnd} onChange={(e) => setPromoEnd(e.target.value)} />
                </Field>
                <Field label="할인이 끝난 뒤 금액" htmlFor={id('after')}>
                  <MoneyInput id={id('after')} value={feeAfter} onChange={setFeeAfter} />
                </Field>
              </>
            )}
            {ends && (
              <>
                <Field label="회사" htmlFor={id('provider')} hint="적으면 약정을 물어볼 고객센터 번호를 찾아 드려요.">
                  <input id={id('provider')} className="field" maxLength={20} placeholder="예: 코웨이" value={provider} onChange={(e) => setProvider(e.target.value)} />
                </Field>
                <AskProvider provider={provider.trim()} />
              </>
            )}
            <Field label="메모" htmlFor={id('memo')} hint="알림에 함께 보여드려요.">
              <textarea id={id('memo')} className="field" rows={2} maxLength={100} placeholder="예: 해지하려면 전화해야 함" value={memo} onChange={(e) => setMemo(e.target.value)} />
            </Field>
          </div>
        )}
      </div>

      <div ref={errorRef} className="space-y-3">
        <ErrorNote>{error}</ErrorNote>
        <button type="submit" className="btn btn-ink" disabled={busy}>{busy ? '저장하는 중' : submitLabel}</button>
      </div>
    </form>
  )
}
