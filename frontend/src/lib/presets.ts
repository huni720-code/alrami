import type { Kind } from './api'

export interface Preset { kind: Kind; category: string; name?: string; label: string }

const contract = (category: string): Preset => ({ kind: 'contract', category, label: category })
const sub = (label: string, category: string): Preset => ({ kind: 'subscription', category, name: label, label })

export const PRESET_GROUPS: { title: string; hint: string; items: Preset[] }[] = [
  {
    title: '약정', hint: '끝나는 날이 있는 것',
    items: [...['휴대폰', '인터넷', 'TV', '정수기', '비데', '렌탈가전', '보험'].map(contract),
      { kind: 'contract', category: '약정', label: '다른 약정' }],
  },
  {
    title: '구독', hint: '매달 또는 매년 결제되는 것',
    items: [sub('넷플릭스', '영상'), sub('유튜브 프리미엄', '영상'), sub('티빙', '영상'), sub('쿠팡 와우', '쇼핑'),
      sub('네이버플러스', '쇼핑'), sub('멜론', '음악'), sub('챗GPT', 'AI'),
      { kind: 'subscription', category: '구독', label: '다른 구독' }],
  },
  {
    title: '그 밖의 날', hint: '한 번만 챙기면 되는 날',
    items: [
      { kind: 'etc', category: '기한', name: '자동차 검사', label: '자동차 검사' },
      { kind: 'etc', category: '기한', name: '여권 만료', label: '여권 만료' },
      { kind: 'etc', category: '기한', name: '전세 계약 만료', label: '전세 계약' },
      { kind: 'etc', category: '기한', label: '직접 적기' },
    ],
  },
]

export const PROVIDERS: Record<string, string[]> = {
  휴대폰: ['SKT', 'KT', 'LG U+', '알뜰폰'],
  인터넷: ['SKT', 'KT', 'LG U+'],
  TV: ['SKT', 'KT', 'LG U+'],
  정수기: ['코웨이', '청호나이스', 'LG전자', 'SK매직', '쿠쿠'],
  비데: ['코웨이', '청호나이스', 'SK매직', '쿠쿠'],
  렌탈가전: ['코웨이', '청호나이스', 'LG전자', 'SK매직', '쿠쿠'],
}
