/** 우리집·엄마집·아들처럼 나눠 볼 때. 적어 둔 집이나 사람이 없으면 나오지 않는다. */
export default function OwnerPicks({ owners, value, onChange }: {
  owners: string[]
  value: string | null
  onChange: (owner: string | null) => void
}) {
  if (!owners.length) return null
  return (
    <div role="group" aria-label="누구 것을 볼까요" className="flex gap-2 overflow-x-auto px-5 pt-1 pb-4">
      {[null, ...owners].map((o) => (
        <button key={o ?? ''} type="button" className="pick shrink-0" aria-pressed={value === o} onClick={() => onChange(o)}>{o ?? '전체'}</button>
      ))}
    </div>
  )
}
