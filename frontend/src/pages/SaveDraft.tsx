import { useCallback, useEffect, useRef, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useToast } from '../components/Toast'
import { ErrorNote, Loading } from '../components/ui'
import { errorText, itemApi } from '../lib/api'
import { clearDraft, readDraft } from '../lib/draft'

/** 가입 전에 적은 것을 저장하고 목록으로 보낸다. */
export default function SaveDraft() {
  const [draft] = useState(readDraft)
  const [error, setError] = useState('')
  const started = useRef(false)
  const navigate = useNavigate()
  const { showToast } = useToast()

  const save = useCallback(async () => {
    if (!draft) return
    setError('')
    try {
      await itemApi.create(draft)
      clearDraft()
      showToast('저장했어요')
      navigate('/', { replace: true })
    } catch (e) {
      setError(errorText(e, '저장하지 못했어요. 적은 내용은 그대로 있어요.'))
    }
  }, [draft, navigate, showToast])

  useEffect(() => {
    if (started.current) return
    started.current = true
    void save()
  }, [save])

  if (!draft) return <Navigate to="/" replace />
  if (!error) return <Loading />
  return (
    <div className="mx-auto max-w-md space-y-4 px-5 pt-16">
      <ErrorNote>{error}</ErrorNote>
      <button type="button" className="btn btn-main" onClick={save}>다시 저장하기</button>
    </div>
  )
}
