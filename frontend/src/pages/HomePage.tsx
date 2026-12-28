import { useCallback, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import AlertNudge from '../components/AlertNudge'
import Layout from '../components/Layout'
import NameBox from '../components/NameBox'
import OwnerPicks from '../components/OwnerPicks'
import { LoadFailed, Loading } from '../components/ui'
import { itemApi } from '../lib/api'
import type { Item } from '../lib/api'
import { monthDay, won } from '../lib/format'

const fullDay = (iso: string) => `${iso.slice(0, 4)}년 ${monthDay(iso)}`

function Row({ i }: { i: Item }) {
  const when = i.end_date ? fullDay(i.end_date) : i.next_payment_date ? monthDay(i.next_payment_date) : ''
  const soon = i.status === '임박' || i.status === '지남'
  return (
    <li className="border-b border-line">
      <Link to={`/items/${i.id}`} className="flex min-h-17 items-center gap-4 px-5 py-3 hover:bg-field">
        <span className="min-w-0 flex-1">
          <b className="block truncate text-[1.0625rem]">{i.display_name}</b>
          <span className="text-ink2">{[i.owner_label, when].filter(Boolean).join(' · ')}</span>
        </span>
        <span className="shrink-0 text-right">
          <span className={`block ${soon ? 'font-bold text-red' : ''}`}>{i.left_label}</span>
          {i.current_fee !== null && <span className="num block text-ink2">{won(i.current_fee)}{i.pay_cycle === 'yearly' && ' / 년'}</span>}
        </span>
      </Link>
    </li>
  )
}

export default function HomePage() {
  const [params, setParams] = useSearchParams()
  const [items, setItems] = useState<Item[] | null>(null)
  const [saved, setSaved] = useState(0)
  const [failed, setFailed] = useState(false)
  const load = useCallback(() => itemApi.list()
    .then((r) => { setItems(r.data); setFailed(false) })
    .catch(() => setFailed(true)), [])
  useEffect(() => {
    void load()
    itemApi.savings().then((r) => setSaved(r.data.total_saving_annual)).catch(() => {})
  }, [load])

  if (failed) return <Layout><LoadFailed onRetry={load} /></Layout>
  if (!items) return <Layout><Loading /></Layout>

  const owners = [...new Set(items.map((i) => i.owner_label).filter((o) => o !== null))]
  const owner = owners.find((o) => o === params.get('o')) ?? null
  const shown = owner ? items.filter((i) => i.owner_label === owner) : items
  // 끝나는 날은 서버가 가까운 순서로 준다. 결제일은 다음 결제가 가까운 순서.
  const ending = shown.filter((i) => i.end_date)
  const paying = shown.filter((i) => !i.end_date)
    .sort((a, b) => (a.next_payment_date ?? '9').localeCompare(b.next_payment_date ?? '9'))

  return (
    <Layout>
      <header className="px-5 pt-7 pb-4">
        <h1 className="mb-4 text-2xl font-bold">{items.length ? '무엇을 더 챙길까요?' : '무엇을 챙길까요?'}</h1>
        <NameBox owner={owner} />
      </header>
      <OwnerPicks owners={owners} value={owner} onChange={(o) => setParams(o ? { o } : {}, { replace: true })} />
      {items.length > 0 && <AlertNudge />}
      {items.length === 0 && <p className="px-5 text-ink2">이름을 적고 끝나는 날을 정하면 여기에 가까운 순서로 모여요.</p>}
      {ending.length > 0 && (
        <section className="pt-4">
          <h2 className="border-b border-ink px-5 pb-2 text-lg font-bold">곧 끝나는 순서</h2>
          <ul>{ending.map((i) => <Row key={i.id} i={i} />)}</ul>
        </section>
      )}
      {paying.length > 0 && (
        <section className="pt-8">
          <h2 className="border-b border-ink px-5 pb-2 text-lg font-bold">결제되는 것</h2>
          <ul>{paying.map((i) => <Row key={i.id} i={i} />)}</ul>
        </section>
      )}
      {saved > 0 && <p className="px-5 pt-6">약정을 바꿔서 1년에 <b>{won(saved)}</b> 아끼고 있어요.</p>}
    </Layout>
  )
}
