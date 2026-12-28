import { useState } from 'react'
import { ChevronLeft } from 'lucide-react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import ItemForm from '../components/ItemForm'
import SignUpForm from '../components/SignUpForm'
import { useToast } from '../components/Toast'
import { BackBar, Loading } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { itemApi } from '../lib/api'
import type { ItemInput } from '../lib/api'
import { clearDraft, keepDraft } from '../lib/draft'

export default function AddItem() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { showToast } = useToast()
  const { user, loading } = useAuth()
  const [pending, setPending] = useState<ItemInput | null>(null)
  const rawDate = params.get('date')
  if (loading) return <Loading />

  const submit = async (data: ItemInput) => {
    if (!user) {
      keepDraft(data)
      setPending(data)
      window.scrollTo(0, 0)
      return
    }
    await itemApi.create(data)
    showToast('저장했어요')
    navigate('/', { replace: true })
  }

  return (
    <div className="mx-auto max-w-lg">
      {/* 가입 화면에서 돌아와도 적던 내용이 남도록 입력 화면은 숨기기만 한다. */}
      <div hidden={pending !== null}>
        <BackBar title="적기" />
        <ItemForm
          defaults={{
            name: params.get('name')?.slice(0, 30),
            date: rawDate && /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : undefined,
          }}
          submitLabel="저장"
          onSubmit={submit}
        />
      </div>
      {pending && (
        <>
        <div className="band flex min-h-14 items-center px-2">
          <button type="button" className="flex min-h-11 items-center gap-1 px-1 text-lg font-bold" onClick={() => { clearDraft(); setPending(null) }}>
            <ChevronLeft size={26} aria-hidden />적던 내용 고치기
          </button>
        </div>
        <main className="px-5 pt-7 pb-12">
          <h1 className="text-[1.75rem] leading-tight font-bold">거의 다 됐어요</h1>
          <p className="mt-2 mb-7 text-[1.0625rem]">
            <b>{pending.name}</b> 알림을 보내려면 가입이 필요해요. 적은 내용은 그대로 저장돼요.
          </p>
          <SignUpForm submitLabel="가입하고 저장" onDone={() => navigate('/save', { replace: true })} />
        </main>
        </>
      )}
    </div>
  )
}
