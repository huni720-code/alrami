import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import AlertNudge from '../components/AlertNudge'
import DateTile from '../components/DateTile'
import Layout from '../components/Layout'
import NameBox from '../components/NameBox'
import { LoadFailed, Loading } from '../components/ui'
import { itemApi } from '../lib/api'
import type { Item } from '../lib/api'
import { TONE, statusTone } from '../lib/tone'

function Row({ i }: { i: Item }) {
  const tone = statusTone(i.status)
  const date = i.end_date ?? i.next_payment_date
  return (
    <li className="border-b border-line">
      <Link to={`/items/${i.id}`} className="flex min-h-17 items-center gap-4 px-5 py-2.5 hover:bg-field">
        {date && <DateTile iso={date} tone={tone} withYear={!!i.end_date} />}
        <b className="min-w-0 flex-1 truncate text-[1.0625rem]">{i.display_name}</b>
        <span className={`shrink-0 ${TONE[tone].text}`}>{i.left_label}</span>
      </Link>
    </li>
  )
}

export default function HomePage() {
  const [items, setItems] = useState<Item[] | null>(null)
  const [failed, setFailed] = useState(false)
  const load = useCallback(() => itemApi.list()
    .then((r) => { setItems(r.data); setFailed(false) })
    .catch(() => setFailed(true)), [])
  useEffect(() => { void load() }, [load])

  if (failed) return <Layout><LoadFailed onRetry={load} /></Layout>
  if (!items) return <Layout><Loading /></Layout>

  // 끝나는 날은 서버가 가까운 순서로 준다. 결제일은 다음 결제가 가까운 순서.
  const ending = items.filter((i) => i.end_date)
  const paying = items.filter((i) => !i.end_date)
    .sort((a, b) => (a.next_payment_date ?? '9').localeCompare(b.next_payment_date ?? '9'))

  return (
    <Layout>
      <header className="band px-5 pt-7 pb-6">
        <h1 className="mb-4 text-2xl font-bold">{items.length ? '무엇을 더 챙길까요?' : '무엇을 챙길까요?'}</h1>
        <NameBox />
      </header>
      {items.length > 0 && <AlertNudge />}
      {items.length === 0 && <p className="px-5 pt-6 text-ink2">이름을 적고 끝나는 날을 정하면 여기에 가까운 순서로 모여요.</p>}
      {ending.length > 0 && (
        <section className="pt-6">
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
    </Layout>
  )
}
