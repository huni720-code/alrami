import { useState } from 'react'
import type { ReactNode } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { BackBar } from './ui'

export function AuthPage({ title, back = '/start', children }: { title: string; back?: string; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-md pb-12">
      <BackBar fallback={back} />
      <main className="px-5 pt-4">
        <h1 className="mb-7 text-[1.75rem] leading-tight font-bold">{title}</h1>
        {children}
      </main>
    </div>
  )
}

export function PasswordInput({ id, value, onChange, isNew = false }: { id: string; value: string; onChange: (v: string) => void; isNew?: boolean }) {
  const [show, setShow] = useState(false)
  return (
    <span className="relative block">
      <input id={id} type={show ? 'text' : 'password'} className="field pr-12" value={value} required
        autoComplete={isNew ? 'new-password' : 'current-password'} onChange={(e) => onChange(e.target.value)} />
      <button type="button" aria-label={show ? '비밀번호 숨기기' : '비밀번호 보기'} onClick={() => setShow(!show)}
        className="absolute inset-y-0 right-0 flex w-12 items-center justify-center">
        {show ? <EyeOff size={20} /> : <Eye size={20} />}
      </button>
    </span>
  )
}
