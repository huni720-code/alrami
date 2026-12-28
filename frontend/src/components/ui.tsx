import type { ReactNode } from 'react'
import { ChevronLeft } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'

export function Loading() {
  return <p className="px-5 py-16 text-center text-ink2" role="status">불러오는 중</p>
}

export function LoadFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="mx-auto max-w-md px-5 py-16 text-center" role="alert">
      <p className="mb-5">불러오지 못했어요. 인터넷 연결을 확인해 주세요.</p>
      <button type="button" className="btn btn-line" onClick={onRetry}>다시 불러오기</button>
    </div>
  )
}

export function BackBar({ title, fallback = '/', tone = '' }: { title?: string; fallback?: string; tone?: string }) {
  const navigate = useNavigate()
  const { key } = useLocation()
  // 알림을 눌러 바로 들어온 경우엔 뒤로 갈 곳이 없다.
  const goBack = () => (key === 'default' ? navigate(fallback, { replace: true }) : navigate(-1))
  return (
    <div className={`band ${tone} flex min-h-14 items-center gap-1 px-2`}>
      <button type="button" onClick={goBack} aria-label="뒤로" className="flex size-11 items-center justify-center">
        <ChevronLeft size={26} />
      </button>
      {title && <h1 className="text-lg font-bold">{title}</h1>}
    </div>
  )
}

export function Field({ label, hint, htmlFor, children }: { label: string; hint?: string; htmlFor?: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1.5 block font-bold">{label}</label>
      {children}
      {hint && <p className="mt-1.5 text-sm text-ink2">{hint}</p>}
    </div>
  )
}

/** thirds면 한 줄에 셋씩 같은 너비로 맞춘다. */
export function Picks<T extends string | number>({ label, options, value, onChange, thirds = false }: {
  label: string
  options: { value: T; label: string }[]
  value: T | null
  onChange: (v: T) => void
  thirds?: boolean
}) {
  return (
    <div role="group" aria-label={label} className={thirds ? 'grid grid-cols-3 gap-2' : 'flex flex-wrap gap-2'}>
      {options.map((o) => (
        <button key={o.value} type="button" className="pick" aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Switch({ on, onChange, label, disabled }: { on: boolean; onChange: (on: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled}
      onClick={() => onChange(!on)}
      className="flex h-11 w-14 shrink-0 items-center justify-center disabled:opacity-50"
    >
      <span className={`flex h-7 w-12 items-center rounded-full p-0.5 transition-colors ${on ? 'bg-blue' : 'bg-[#8d9194]'}`}>
        <span className={`size-6 rounded-full bg-white transition-transform ${on ? 'translate-x-5' : ''}`} />
      </span>
    </button>
  )
}

export function ErrorNote({ children }: { children: ReactNode }) {
  if (!children) return null
  return <p role="alert" className="rounded-lg bg-redwash px-4 py-3 text-red">{children}</p>
}
