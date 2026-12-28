import { useEffect, useId, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Phone } from 'lucide-react'
import { errorText, itemApi } from '../lib/api'
import type { Anchor, Item, ItemInput, Kind, ProviderInfo, Reminder } from '../lib/api'
import { fullDate } from '../lib/format'
import { PROVIDERS } from '../lib/presets'
import ReminderEditor from './ReminderEditor'
import type { ReminderRow } from './ReminderEditor'
import { ErrorNote, Field, Picks, Switch } from './ui'

const TERMS = [12, 24, 36, 48, 60].map((m) => ({ value: m, label: `${m / 12}년` }))
const DAYS = Array.from({ length: 31 }, (_, i) => i + 1)
const OTHER = '다른 회사'
const MONTHS = DAYS.slice(0, 12)

export interface ItemDefaults { kind: Kind; category: string; name?: string; date?: string; owner?: string; item?: Item }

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

function startingReminders(kind: Kind): Reminder[] {
  const at = (anchor: Anchor, days_before: number): Reminder => ({ anchor, days_before, at_time: '09:00', is_on: true })
  if (kind === 'contract') return [at('end', 30), at('end', 7)]
  if (kind === 'subscription') return [at('pay', 1)]
  return [at('end', 1)]
}

const COMMON_OWNERS = ['우리집', '엄마집', '아들', '딸']
const NEW_OWNER = '직접 적기'

/** 누구 것인지. 전에 적은 이름이 먼저 나오고, 다시 누르면 지워진다. */
function OwnerField({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  const [mine, setMine] = useState<string[]>([])
  const [typing, setTyping] = useState(false)
  useEffect(() => { itemApi.owners().then((r) => setMine(r.data)).catch(() => {}) }, [])
  const options = [...new Set([...mine, ...COMMON_OWNERS, ...(value && !typing ? [value] : [])])]
  return (
    <Field label="누구 것인가요?" htmlFor={typing ? id : undefined} hint="적어 두면 달력에서 따로 골라 볼 수 있어요. 안 골라도 돼요.">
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
function AskProvider({ provider, category }: { provider: string; category: string }) {
  const [all, setAll] = useState<ProviderInfo[]>([])
  useEffect(() => { itemApi.providerInfo().then((r) => setAll(r.data)).catch(() => {}) }, [])
  const info = all.find((p) => p.provider === provider || p.provider.startsWith(`${provider}(`))
  const center = info?.center_number?.split('/')[0].trim()
  // 114 같은 짧은 번호는 그 통신사 휴대폰에서만 걸린다.
  const phone = category === '휴대폰' ? info?.short_number ?? center : center ?? info?.short_number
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
  const { kind, category, item } = defaults
  const uid = useId()
  const id = (s: string) => `${uid}-${s}`
  const errorRef = useRef<HTMLDivElement>(null)

  const [name, setName] = useState(item ? item.name ?? '' : defaults.name ?? '')
  const [owner, setOwner] = useState(item?.owner_label ?? defaults.owner ?? '')
  const [provider, setProvider] = useState(item?.provider ?? '')
  const known = PROVIDERS[category] ?? []
  const [otherProvider, setOtherProvider] = useState(known.length === 0 || (!!item?.provider && !known.includes(item.provider)))
  const [dateMode, setDateMode] = useState<'end' | 'start'>(item?.accuracy === 'estimated' && item.start_date ? 'start' : 'end')
  const [endDate, setEndDate] = useState(item ? item.end_date ?? '' : kind === 'subscription' ? '' : defaults.date ?? '')
  const [startMonth, setStartMonth] = useState(item?.start_date?.slice(0, 7) ?? '')
  const [term, setTerm] = useState<number | null>(item?.term_months ?? null)
  const [guess, setGuess] = useState<string | null>(null)

  const [fee, setFee] = useState(item?.monthly_fee?.toString() ?? '')
  const [cycle, setCycle] = useState<'monthly' | 'yearly'>(item?.pay_cycle ?? 'monthly')
  const [payDay, setPayDay] = useState(
    item ? item.pay_day?.toString() ?? '' : kind === 'subscription' && defaults.date ? String(Number(defaults.date.slice(8))) : '')
  const [payMonth, setPayMonth] = useState(
    item ? item.pay_month?.toString() ?? '' : defaults.date ? String(Number(defaults.date.slice(5, 7))) : '')
  const [promo, setPromo] = useState(!!item?.promo_end_date)
  const [promoEnd, setPromoEnd] = useState(item?.promo_end_date ?? '')
  const [feeAfter, setFeeAfter] = useState(item?.fee_after_promo?.toString() ?? '')
  const [memo, setMemo] = useState(item?.memo ?? '')
  const [reminders, setReminders] = useState<ReminderRow[]>(
    () => (item?.reminders ?? startingReminders(kind)).map((r, i) => ({ ...r, key: String(i) })))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const byStart = kind === 'contract' && dateMode === 'start'
  // 날짜는 서버가 계산한다.
  useEffect(() => {
    if (!byStart || !startMonth || !term) return
    let alive = true
    itemApi.estimate(`${startMonth}-01`, term)
      .then((r) => { if (alive) setGuess(r.data.end_date) })
      .catch(() => { if (alive) setGuess(null) })
    return () => { alive = false }
  }, [byStart, startMonth, term])

  const anchors: Anchor[] = []
  if (kind !== 'subscription') anchors.push('end')
  if (kind !== 'etc' && payDay) anchors.push('pay')
  if (kind !== 'etc' && promo) anchors.push('promo')
  // 구독은 결제일을 고르기 전에도 알림을 먼저 정할 수 있게
  if (kind === 'subscription' && !payDay) anchors.unshift('pay')

  const togglePromo = (on: boolean) => {
    setPromo(on)
    if (on && !reminders.some((r) => r.anchor === 'promo')) {
      setReminders([...reminders, { key: 'promo', anchor: 'promo', days_before: 3, at_time: '09:00', is_on: true }])
    }
  }

  const problem = () => {
    if (kind === 'etc' && !name.trim()) return '이름을 적어 주세요.'
    if (byStart ? !startMonth || !term : kind !== 'subscription' && !endDate) {
      return byStart ? '가입한 달과 약정 기간을 골라 주세요.' : kind === 'etc' ? '날짜를 골라 주세요.' : '끝나는 날을 골라 주세요.'
    }
    if (kind === 'subscription' && !payDay) return '결제일을 골라 주세요.'
    if (cycle === 'yearly' && payDay && !payMonth) return '몇 월에 결제되는지 골라 주세요.'
    if (kind !== 'etc' && promo && !promoEnd) return '할인이 끝나는 날을 골라 주세요.'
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
    const data: ItemInput = {
      kind, category, name: name.trim() || null, owner_label: owner.trim() || null, memo: memo.trim() || null,
      reminders: reminders.filter((r) => anchors.includes(r.anchor))
        .map(({ anchor, days_before, at_time, is_on }) => ({ anchor, days_before, at_time, is_on })),
    }
    if (kind === 'contract') {
      data.provider = provider.trim()
      if (byStart) Object.assign(data, { start_date: `${startMonth}-01`, term_months: term, end_date: null, accuracy: 'estimated' })
      else Object.assign(data, { end_date: endDate, accuracy: 'confirmed' })
    }
    if (kind === 'etc') Object.assign(data, { end_date: endDate, accuracy: 'confirmed' })
    if (kind !== 'etc') {
      Object.assign(data, {
        monthly_fee: num(fee), pay_cycle: cycle, pay_day: num(payDay),
        pay_month: cycle === 'yearly' ? num(payMonth) : null,
        promo_end_date: promo ? promoEnd : null, fee_after_promo: promo ? num(feeAfter) : null,
      })
    }
    setBusy(true)
    try {
      await onSubmit(data)
    } catch (err) {
      setError(errorText(err, '저장하지 못했어요. 적은 내용을 확인해 주세요.'))
      setBusy(false)
    }
  }

  const example = kind === 'contract' ? `예: 엄마 ${category}` : kind === 'etc' ? '예: 전세 계약 만료' : `예: 가족 ${category}`

  return (
    <form onSubmit={submit} noValidate className="space-y-9 px-5 pt-3 pb-8">
      <Field label="이름" htmlFor={id('name')} hint={kind === 'etc' ? undefined : '달력과 알림에 이 이름으로 나와요. 비워 두면 알아서 붙여 드려요.'}>
        <input id={id('name')} className="field text-xl font-bold" maxLength={30} placeholder={example} value={name}
          onChange={(e) => setName(e.target.value)} />
      </Field>

      <OwnerField id={id('owner')} value={owner} onChange={setOwner} />

      {kind === 'contract' && (
        <Field label="회사" htmlFor={otherProvider ? id('provider') : undefined}>
          {known.length > 0 && (
            <Picks label="회사 고르기" options={[...known, OTHER].map((p) => ({ value: p, label: p }))} value={otherProvider ? OTHER : provider}
              onChange={(p) => { setOtherProvider(p === OTHER); setProvider(p === OTHER ? '' : p) }} />
          )}
          {otherProvider && (
            <input id={id('provider')} className={`field ${known.length > 0 ? 'mt-2' : ''}`} maxLength={20} aria-label="회사 이름"
              placeholder={known.length > 0 ? '회사 이름 적기' : '예: 삼성화재'} value={provider} onChange={(e) => setProvider(e.target.value)} />
          )}
        </Field>
      )}

      {kind === 'etc' && (
        <Field label="날짜" htmlFor={id('end')}>
          <input id={id('end')} type="date" className="field" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
        </Field>
      )}

      {kind === 'contract' && (
        <fieldset className="space-y-4">
          <legend className="mb-1.5 font-bold">언제 끝나나요?</legend>
          <Picks label="날짜 적는 방법" value={dateMode} onChange={setDateMode}
            options={[{ value: 'end', label: '끝나는 날을 알아요' }, { value: 'start', label: '가입한 때만 알아요' }]} />
          {dateMode === 'end' ? (
            <input type="date" aria-label="끝나는 날" className="field" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          ) : (
            <>
              <Field label="가입한 달" htmlFor={id('start')}>
                <input id={id('start')} type="month" className="field" placeholder="2025-03" value={startMonth} onChange={(e) => setStartMonth(e.target.value)} />
              </Field>
              <div>
                <p className="mb-1.5 font-bold">약정 기간</p>
                <Picks label="약정 기간" options={TERMS} value={term} onChange={setTerm} />
              </div>
              {guess && startMonth && term && (
                <p aria-live="polite"><b className="text-red">{fullDate(guess)}쯤</b> 끝나요. 나중에 정확한 날로 고칠 수 있어요.</p>
              )}
            </>
          )}
          {!item && <AskProvider provider={provider.trim()} category={category} />}
        </fieldset>
      )}

      {kind !== 'etc' && (
        <fieldset className="space-y-4">
          <legend className="mb-1.5 font-bold">얼마씩 나가나요?{kind === 'contract' && <span className="font-normal text-ink2"> (몰라도 돼요)</span>}</legend>
          <Picks label="결제 주기" value={cycle} onChange={setCycle}
            options={[{ value: 'monthly', label: '매달' }, { value: 'yearly', label: '1년에 한 번' }]} />
          <Field label={promo ? '지금 내는 할인 금액' : '금액'} htmlFor={id('fee')}>
            <MoneyInput id={id('fee')} value={fee} onChange={setFee} />
          </Field>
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
                  <option value="">{kind === 'contract' ? '모르겠어요' : '고르기'}</option>
                  {DAYS.map((d) => <option key={d} value={d}>{d === 31 ? '31일 (말일)' : `${d}일`}</option>)}
                </select>
              </Field>
            </div>
          </div>
          <div className="flex items-center justify-between">
            <span><b>지금 할인받고 있어요</b><br /><span className="text-sm text-ink2">첫 달 무료나 프로모션 가격이 끝나는 날도 알려드려요.</span></span>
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
        </fieldset>
      )}

      <fieldset>
        <legend className="mb-1.5 font-bold">언제 알려드릴까요?</legend>
        <ReminderEditor kind={kind} anchors={anchors} value={reminders} onChange={setReminders} />
      </fieldset>

      <Field label="메모" htmlFor={id('memo')} hint="알림에 함께 보여드려요.">
        <textarea id={id('memo')} className="field" rows={2} maxLength={100} placeholder="예: 해지하려면 전화해야 함" value={memo} onChange={(e) => setMemo(e.target.value)} />
      </Field>

      <div ref={errorRef} className="space-y-3">
        <ErrorNote>{error}</ErrorNote>
        <button type="submit" className="btn btn-ink" disabled={busy}>{busy ? '저장하는 중' : submitLabel}</button>
      </div>
    </form>
  )
}
