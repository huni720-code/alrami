import { useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'

/** 이름만 적으면 나머지를 적는 화면으로 이어진다. */
export default function NameBox({ owner }: { owner?: string | null }) {
  const [name, setName] = useState('')
  const navigate = useNavigate()
  const go = (e: FormEvent) => {
    e.preventDefault()
    const q = new URLSearchParams()
    if (name.trim()) q.set('name', name.trim())
    if (owner) q.set('owner', owner)
    navigate(`/add?${q}`)
  }
  return (
    <form onSubmit={go} className="flex gap-2">
      <input className="field min-w-0 flex-1" aria-label="챙길 것 이름" placeholder="예: 엄마집 인터넷" maxLength={30} enterKeyHint="next"
        value={name} onChange={(e) => setName(e.target.value)} />
      <button type="submit" className="btn btn-ink w-auto! shrink-0 px-6">적기</button>
    </form>
  )
}
