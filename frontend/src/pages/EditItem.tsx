import { useNavigate, useParams } from 'react-router-dom'
import ItemForm from '../components/ItemForm'
import { useToast } from '../components/Toast'
import { BackBar, LoadFailed, Loading } from '../components/ui'
import { itemApi } from '../lib/api'
import { useItem } from '../lib/useItem'

export default function EditItem() {
  const id = Number(useParams().id)
  const { item, state, load } = useItem(id)
  const navigate = useNavigate()
  const { showToast } = useToast()
  return (
    <div className="mx-auto max-w-lg">
      <BackBar title="고치기" fallback={`/items/${id}`} />
      {state === 'loading' && <Loading />}
      {state === 'failed' && <LoadFailed onRetry={load} />}
      {state === 'missing' && <p className="px-5 py-10">지웠거나 없는 항목이에요.</p>}
      {item && (
        <ItemForm
          defaults={{ kind: item.kind, category: item.category, item }}
          submitLabel="저장"
          onSubmit={async (data) => {
            await itemApi.update(id, data)
            showToast('저장했어요')
            navigate(-1)
          }}
        />
      )}
    </div>
  )
}
