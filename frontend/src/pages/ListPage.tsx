import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Layout from '../components/Layout'
import { LoadFailed, Loading } from '../components/ui'
import { itemApi } from '../lib/api'
import type { Item, Kind } from '../lib/api'
import { daysLeft, monthDay, won } from '../lib/format'

const GROUPS: { kind: Kind; title: string }[] = [
  { kind: 'contract', title: '약정' }, { kind: 'subscription', title: '구독' }, { kind: 'etc', title: '그 밖의 날' },
]

function detail(i: Item) {
  if (i.kind === 'subscription') return i.next_payment_date ? `다음 결제 ${monthDay(i.next_payment_date)}` : ''
  if (!i.end_date) return ''
  return `${i.end_date.slice(0, 4)}년 ${monthDay(i.end_date)}${i.accuracy === 'estimated' ? '쯤' : ''}`
}

export default function ListPage() {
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

  return (
    <Layout>
      <header className="px-5 pt-7">
        <h1 className="text-2xl font-bold">적어 둔 것 {items.length > 0 && <span className="num">{items.length}</span>}</h1>
        {saved > 0 && <p className="mt-1">약정을 바꿔서 1년에 <b>{won(saved)}</b> 아끼고 있어요.</p>}
      </header>
      {items.length === 0 && (
        <div className="px-5 pt-4">
          <p className="mb-5">아직 적어 둔 것이 없어요. 약정, 구독, 챙겨야 할 날을 한곳에 모아 두세요.</p>
          <Link to="/add" className="btn btn-ink">첫 줄 적기</Link>
        </div>
      )}
      {GROUPS.map(({ kind, title }) => {
        const group = items.filter((i) => i.kind === kind)
        if (!group.length) return null
        return (
          <section key={kind} className="pt-7">
            <h2 className="border-b border-ink px-5 pb-2 text-lg font-bold">{title}</h2>
            <ul>
              {group.map((i) => (
                <li key={i.id} className="border-b border-line">
                  <Link to={`/items/${i.id}`} className="flex min-h-17 items-center gap-4 px-5 py-3 hover:bg-field">
                    <span className="min-w-0 flex-1">
                      <b className="block truncate text-[1.0625rem]">{i.display_name}</b>
                      <span className="text-ink2">{detail(i)}</span>
                    </span>
                    <span className="shrink-0 text-right">
                      {i.dday !== null && (
                        <span className={`block ${i.status === '임박' || i.status === '지남' ? 'font-bold text-red' : ''}`}>{daysLeft(i.dday)}</span>
                      )}
                      {i.current_fee !== null && (
                        <span className={`num block ${i.dday === null ? 'font-bold' : 'text-ink2'}`}>
                          {won(i.current_fee)}{i.pay_cycle === 'yearly' && ' / 년'}
                        </span>
                      )}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )
      })}
    </Layout>
  )
}
