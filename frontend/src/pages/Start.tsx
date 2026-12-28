import { Link } from 'react-router-dom'
import NameBox from '../components/NameBox'

const EXAMPLE = [
  { name: '정수기', sub: '엄마집 · 2027년 1월 20일', left: '23일 남음', soon: true },
  { name: '인터넷', sub: '우리집 · 2027년 9월 2일', left: '8개월 남음' },
  { name: '휴대폰', sub: '아들 · 2028년 12월 28일', left: '2년 남음' },
]

export default function Start() {
  return (
    <div className="mx-auto max-w-lg px-5 pt-10 pb-10">
      <p className="mb-5 text-lg font-bold">만기톡</p>
      <h1 className="text-[2.125rem] leading-[1.25] font-bold tracking-[-0.02em]">
        2년 뒤에 끝나는 약정,<br /><span className="text-red">잊어도 알려드려요</span>
      </h1>
      <p className="mt-4 mb-6 text-[1.0625rem]">우리집, 엄마집, 아들 것까지 이름만 적어 두세요. 무료예요.</p>
      <NameBox />
      <section className="-mx-5 pt-10" aria-label="예시">
        <h2 className="border-b border-ink px-5 pb-2 text-lg font-bold">이렇게 모여요 <span className="text-base font-normal text-ink2">예시</span></h2>
        <ul>
          {EXAMPLE.map((x) => (
            <li key={x.name} className="flex min-h-17 items-center gap-4 border-b border-line px-5 py-3">
              <span className="min-w-0 flex-1"><b className="block text-[1.0625rem]">{x.name}</b><span className="text-ink2">{x.sub}</span></span>
              <span className={x.soon ? 'font-bold text-red' : ''}>{x.left}</span>
            </li>
          ))}
        </ul>
      </section>
      <p className="pt-6"><Link to="/login" className="inline-flex min-h-11 items-center font-bold underline underline-offset-4">이미 쓰고 있어요</Link></p>
    </div>
  )
}
