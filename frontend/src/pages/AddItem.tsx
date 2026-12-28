import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import ItemForm from '../components/ItemForm'
import Layout from '../components/Layout'
import { useToast } from '../components/Toast'
import { BackBar } from '../components/ui'
import { itemApi } from '../lib/api'
import type { Kind } from '../lib/api'
import { monthDay } from '../lib/format'
import { PRESET_GROUPS } from '../lib/presets'

const KINDS: Kind[] = ['contract', 'subscription', 'etc']

export default function AddItem() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { showToast } = useToast()
  const kind = KINDS.find((k) => k === params.get('kind'))
  const category = params.get('category')?.slice(0, 20)
  const owner = params.get('owner')?.slice(0, 20)
  const rawDate = params.get('date')
  const date = rawDate && /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : undefined

  if (kind && category) {
    return (
      <div className="mx-auto max-w-lg">
        <BackBar title={`${category === '기한' ? '날짜' : category} 적기`} fallback="/add" />
        <ItemForm
          defaults={{ kind, category, name: params.get('name')?.slice(0, 30), date, owner }}
          submitLabel="달력에 적기"
          onSubmit={async (data) => {
            const { data: item } = await itemApi.create(data)
            showToast('달력에 적었어요')
            // 방금 적은 날이 보이는 달로 간다.
            const when = item.kind === 'subscription' ? item.next_payment_date : item.end_date
            navigate(when ? `/calendar?m=${when.slice(0, 7)}` : '/calendar', { replace: true })
          }}
        />
      </div>
    )
  }

  return (
    <Layout>
      <div className="px-5 pt-7">
        <h1 className="text-2xl font-bold">{date ? `${monthDay(date)}에 무엇을 적을까요?` : '무엇을 적어 둘까요?'}</h1>
        {PRESET_GROUPS.map((g) => (
          <section key={g.title} className="pt-7">
            <h2 className="border-b border-ink pb-2 text-lg font-bold">{g.title}<span className="ml-2 text-base font-normal text-ink2">{g.hint}</span></h2>
            <ul className="grid grid-cols-2">
              {g.items.map((p) => {
                const q = new URLSearchParams({ kind: p.kind, category: p.category })
                if (p.name) q.set('name', p.name)
                if (date) q.set('date', date)
                if (owner) q.set('owner', owner)
                return (
                  <li key={p.label} className="border-b border-line odd:border-r">
                    <Link to={`/add?${q}`} className="flex min-h-14 items-center px-3 text-[1.0625rem] hover:bg-field">{p.label}</Link>
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
      </div>
    </Layout>
  )
}
