import { useEffect, useState } from 'react'
import { BellOff, ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { calendarApi } from '../lib/api'
import { getPushState } from '../lib/push'

/** 알림을 받을 길이 하나도 없을 때만 보인다. 적어 두기만 하고 알림이 안 오는 일이 없게. */
export default function AlertNudge() {
  const [show, setShow] = useState(false)
  useEffect(() => {
    let alive = true
    Promise.all([getPushState(), calendarApi.feed()])
      .then(([push, feed]) => { if (alive) setShow(push !== 'on' && !feed.data.token) })
      .catch(() => {})
    return () => { alive = false }
  }, [])
  if (!show) return null
  return (
    <Link to="/settings" className="mx-5 my-4 flex min-h-13 items-center gap-3 rounded-lg bg-yellowwash px-4 py-2.5">
      <BellOff size={20} className="shrink-0 text-amber" aria-hidden />
      <span className="flex-1"><b>알림이 꺼져 있어요.</b> 켜야 정한 시간에 알려드려요.</span>
      <ChevronRight size={20} className="shrink-0" aria-hidden />
    </Link>
  )
}
