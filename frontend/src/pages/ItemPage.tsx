import { useEffect, useState } from 'react'
import { ExternalLink } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import AlertNudge from '../components/AlertNudge'
import { useToast } from '../components/Toast'
import { BackBar, ErrorNote, Field, LoadFailed, Loading, Picks, Switch } from '../components/ui'
import { errorText, itemApi, offerApi } from '../lib/api'
import type { Item, Offer } from '../lib/api'
import { fullDate, reminderLabel, won } from '../lib/format'
import { useItem } from '../lib/useItem'

const TERMS = [12, 24, 36].map((m) => ({ value: m, label: `${m / 12}년` }))

function headline(item: Item) {
  if (item.dday === null) {
    return item.next_payment_date ? `다음 결제는 ${fullDate(item.next_payment_date)}` : ''
  }
  const d = item.dday
  if (item.kind === 'etc') return d > 0 ? `${d}일 남았어요` : d === 0 ? '오늘이에요' : `${-d}일 지났어요`
  return d > 0 ? `끝나기까지 ${d}일` : d === 0 ? '오늘 끝나요' : `끝난 지 ${-d}일 됐어요`
}

function Facts({ item }: { item: Item }) {
  const rows: [string, string][] = []
  if (item.end_date) rows.push([item.kind === 'etc' ? '날짜' : '끝나는 날', fullDate(item.end_date) + (item.accuracy === 'estimated' ? '쯤 (추정)' : '')])
  if (item.provider) rows.push(['회사', item.provider])
  if (item.current_fee !== null) {
    const day = item.pay_day ? `${item.pay_day}일` : ''
    const cycle = item.pay_cycle === 'yearly' ? `매년 ${item.pay_month ? `${item.pay_month}월 ` : ''}${day}` : `매달 ${day}`
    rows.push(['금액', `${cycle.trim()} ${won(item.current_fee)}`])
  } else if (item.pay_day) {
    rows.push(['결제일', item.pay_cycle === 'yearly' ? `매년 ${item.pay_month}월 ${item.pay_day}일` : `매달 ${item.pay_day}일`])
  }
  if (item.promo_end_date) {
    rows.push(['할인', `${fullDate(item.promo_end_date)}까지${item.fee_after_promo !== null ? `, 그 뒤로 ${won(item.fee_after_promo)}` : ''}`])
  }
  if (item.memo) rows.push(['메모', item.memo])
  return (
    <dl className="border-t border-ink">
      {rows.map(([k, v]) => (
        <div key={k} className="flex gap-4 border-b border-line py-3.5">
          <dt className="w-20 shrink-0 text-ink2">{k}</dt>
          <dd className="min-w-0 flex-1 whitespace-pre-line">{v}</dd>
        </div>
      ))}
    </dl>
  )
}

function RenewForm({ item, onDone, onCancel }: { item: Item; onDone: (i: Item, saving: number | null) => void; onCancel: () => void }) {
  const [provider, setProvider] = useState(item.provider)
  const [start, setStart] = useState('')
  const [term, setTerm] = useState<number | null>(null)
  const [fee, setFee] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const save = async () => {
    if (!start || !term) { setError('새로 가입한 날과 약정 기간을 골라 주세요.'); return }
    setBusy(true)
    setError('')
    try {
      const { data } = await itemApi.renew(item.id, {
        provider: provider.trim(), start_date: start, term_months: term, ...(fee ? { monthly_fee: Number(fee) } : {}),
      })
      onDone(data.contract, data.saving_annual)
    } catch (e) {
      setError(errorText(e, '저장하지 못했어요. 다시 눌러 주세요.'))
      setBusy(false)
    }
  }
  return (
    <div className="space-y-5 pt-2">
      <Field label="새로 가입한 날" htmlFor="rn-start"><input id="rn-start" type="date" className="field" value={start} onChange={(e) => setStart(e.target.value)} /></Field>
      <div><p className="mb-1.5 font-bold">약정 기간</p><Picks label="약정 기간" options={TERMS} value={term} onChange={setTerm} /></div>
      <Field label="회사" htmlFor="rn-provider"><input id="rn-provider" className="field" maxLength={20} value={provider} onChange={(e) => setProvider(e.target.value)} /></Field>
      <Field label={item.pay_cycle === 'yearly' ? '새 금액 (1년)' : '새 금액 (한 달)'} htmlFor="rn-fee" hint="적으면 전보다 얼마를 아끼는지 알려드려요.">
        <input id="rn-fee" className="field num" inputMode="numeric" value={fee && Number(fee).toLocaleString('ko-KR')} onChange={(e) => setFee(e.target.value.replace(/\D/g, '').slice(0, 8))} />
      </Field>
      <ErrorNote>{error}</ErrorNote>
      <div className="flex gap-2">
        <button type="button" className="btn btn-line" onClick={onCancel}>취소</button>
        <button type="button" className="btn btn-ink" disabled={busy} onClick={save}>{busy ? '저장하는 중' : '이어 적기'}</button>
      </div>
    </div>
  )
}

/** 끝나갈 때만 나오는 선택. 언제 '끝나갈 때'인지는 서버의 status가 정한다. */
function Decide({ item, onChange }: { item: Item; onChange: (i: Item) => void }) {
  const [offers, setOffers] = useState<Offer[]>([])
  const [renewing, setRenewing] = useState(false)
  const [busy, setBusy] = useState(false)
  const { showToast } = useToast()
  useEffect(() => { offerApi.list(item.category).then((r) => setOffers(r.data)).catch(() => {}) }, [item.category])

  const decide = async (decision: 'keep' | null) => {
    setBusy(true)
    try {
      onChange((await itemApi.update(item.id, { decision })).data)
      showToast(decision ? '끝나는 날 알림을 멈췄어요' : '다시 알려드릴게요')
    } catch (e) {
      showToast(errorText(e, '저장하지 못했어요'), 'error')
    } finally {
      setBusy(false)
    }
  }

  if (item.decision === 'keep') {
    return (
      <section className="rounded-lg bg-field p-4">
        <p>그대로 쓰기로 해서 끝나는 날 알림을 멈췄어요.</p>
        <button type="button" disabled={busy} onClick={() => decide(null)} className="min-h-11 font-bold underline underline-offset-4">다시 알림 받기</button>
      </section>
    )
  }
  return (
    <section>
      <h2 className="mb-3 text-lg font-bold">어떻게 할까요?</h2>
      {renewing ? (
        <RenewForm item={item} onCancel={() => setRenewing(false)} onDone={(next, saving) => {
          setRenewing(false)
          onChange(next)
          showToast(saving && saving > 0 ? `1년에 ${won(saving)} 아껴요` : '새 약정으로 이어 적었어요')
        }} />
      ) : (
        <div className="grid gap-2">
          <button type="button" className="btn btn-ink" onClick={() => setRenewing(true)}>새로 약정했어요</button>
          <button type="button" className="btn btn-line" disabled={busy} onClick={() => decide('keep')}>그대로 쓸게요</button>
        </div>
      )}
      {!renewing && offers.length > 0 && (
        <div className="pt-6">
          <h3 className="font-bold">바꾸기 전에 비교해 볼 곳</h3>
          <ul className="mt-1">
            {offers.map((o) => (
              <li key={o.key} className="border-b border-line">
                <a href={o.url} target="_blank" rel="noopener noreferrer" className="flex min-h-14 items-center gap-3 py-2.5"
                  onClick={() => { offerApi.click(item.id, o.key).catch(() => {}) }}>
                  <span className="flex-1"><b>{o.name}</b><br /><span className="text-ink2">{o.description}{o.is_affiliate && ' · 제휴'}</span></span>
                  <ExternalLink size={18} aria-hidden />
                </a>
              </li>
            ))}
          </ul>
          <p className="pt-2 text-sm text-ink2">
            {offers.some((o) => o.is_affiliate) ? '제휴 표시가 있는 곳은 가입하면 만기톡이 수수료를 받아요.' : '만기톡이 수수료를 받지 않는 곳이에요.'}
          </p>
        </div>
      )}
    </section>
  )
}

export default function ItemPage() {
  const id = Number(useParams().id)
  const { item, setItem, state, load } = useItem(id)
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()
  const { showToast } = useToast()

  if (state === 'loading') return <Loading />
  if (state === 'failed') return <LoadFailed onRetry={load} />
  if (!item) return <div className="mx-auto max-w-lg"><BackBar /><p className="px-5 py-10">지웠거나 없는 항목이에요.</p></div>

  const toggle = async (index: number, is_on: boolean) => {
    const before = item
    const reminders = item.reminders.map((r, i) => (i === index ? { ...r, is_on } : r))
    setItem({ ...item, reminders })
    try {
      setItem((await itemApi.update(id, { reminders })).data)
    } catch (e) {
      setItem(before)
      showToast(errorText(e, '저장하지 못했어요'), 'error')
    }
  }
  const remove = async () => {
    setBusy(true)
    try {
      await itemApi.remove(id)
      showToast('지웠어요')
      navigate('/calendar', { replace: true })
    } catch (e) {
      showToast(errorText(e, '지우지 못했어요'), 'error')
      setBusy(false)
    }
  }
  const near = item.kind === 'contract' && item.status !== '여유' && item.status !== null

  return (
    <div className="mx-auto max-w-lg pb-12">
      <BackBar />
      <header className="px-5 pt-2 pb-6">
        <h1 className="text-[1.75rem] leading-tight font-bold">{item.display_name}</h1>
        <p className={`mt-1 text-lg ${near ? 'font-bold text-red' : 'text-ink2'}`}>{headline(item)}</p>
      </header>
      <div className="space-y-9 px-5">
        {near && <Decide item={item} onChange={setItem} />}
        <Facts item={item} />
        <section>
          <h2 className="mb-1 text-lg font-bold">알림</h2>
          {item.reminders.length === 0
            ? <p className="text-ink2">정해 둔 알림이 없어요. 고치기에서 더할 수 있어요.</p>
            : (
              <ul>
                {item.reminders.map((r, i) => (
                  <li key={`${r.anchor}${r.days_before}${r.at_time}`} className="flex min-h-14 items-center justify-between gap-3 border-b border-line">
                    <span className={r.is_on ? '' : 'text-ink2'}>{reminderLabel(r, item.kind)}</span>
                    <Switch on={r.is_on} onChange={(on) => toggle(i, on)} label={reminderLabel(r, item.kind)} />
                  </li>
                ))}
              </ul>
            )}
          <div className="-mx-5"><AlertNudge /></div>
        </section>
        <div className="flex gap-2">
          <button type="button" className="btn btn-line" onClick={() => setConfirming(true)}>지우기</button>
          <Link to={`/items/${id}/edit`} className="btn btn-ink">고치기</Link>
        </div>
        {confirming && (
          <div className="rounded-lg bg-redwash p-4" role="alert">
            <p className="mb-3"><b>{item.display_name}</b>을(를) 달력에서 지울까요? 되돌릴 수 없어요.</p>
            <div className="flex gap-2">
              <button type="button" className="btn btn-line" onClick={() => setConfirming(false)}>그대로 두기</button>
              <button type="button" className="btn btn-red" disabled={busy} onClick={remove}>지우기</button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
