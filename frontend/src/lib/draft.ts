import type { ItemInput } from './api'

// 가입하기 전에 적은 것. 가입·로그인을 마치면 /save 에서 그대로 저장한다.
// 카카오 로그인처럼 다른 사이트에 다녀와도 남도록 이 탭에만 둔다.
const KEY = 'draft_item'

export const keepDraft = (data: ItemInput) => sessionStorage.setItem(KEY, JSON.stringify(data))
export const clearDraft = () => sessionStorage.removeItem(KEY)
export function readDraft(): ItemInput | null {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? 'null')
  } catch {
    return null
  }
}
export const afterAuth = () => (readDraft() ? '/save' : '/')
