import { Link } from 'react-router-dom'
import DateTile from '../components/DateTile'
import NameBox from '../components/NameBox'
import { TONE } from '../lib/tone'
import type { Tone } from '../lib/tone'

const EXAMPLE: { name: string; date: string; left: string; tone: Tone }[] = [
  { name: '엄마집 정수기', date: '2027-01-20', left: '23일 남음', tone: 'red' },
  { name: '우리집 인터넷', date: '2027-03-02', left: '2개월 남음', tone: 'amber' },
  { name: '아들 휴대폰', date: '2028-12-28', left: '2년 남음', tone: 'green' },
]

export default function Start() {
  return (
    <div className="mx-auto max-w-lg pb-10">
      <header className="band px-5 pt-8 pb-8">
        <p className="mb-5 text-lg font-bold">만기톡</p>
        <h1 className="text-[2.125rem] leading-[1.25] font-bold tracking-[-0.02em]">
          2년 뒤에 끝나는 약정,<br /><span className="text-yellow">잊어도 알려드려요</span>
        </h1>
        <p className="mt-4 mb-6 text-[1.0625rem]">우리집, 엄마집, 아들 것까지 이름만 적어 두세요. 무료예요.</p>
        <NameBox />
      </header>
      <section className="pt-8" aria-label="예시">
        <h2 className="border-b border-ink px-5 pb-2 text-lg font-bold">이렇게 모여요 <span className="text-base font-normal text-ink2">예시</span></h2>
        <ul>
          {EXAMPLE.map((x) => (
            <li key={x.name} className="flex min-h-17 items-center gap-4 border-b border-line px-5 py-2.5">
              <DateTile iso={x.date} tone={x.tone} withYear />
              <b className="min-w-0 flex-1 text-[1.0625rem]">{x.name}</b>
              <span className={TONE[x.tone].text}>{x.left}</span>
            </li>
          ))}
        </ul>
      </section>
      <p className="px-5 pt-6"><Link to="/login" className="inline-flex min-h-11 items-center font-bold underline underline-offset-4">이미 쓰고 있어요</Link></p>
    </div>
  )
}
