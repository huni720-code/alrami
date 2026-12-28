import { pushApi } from './api'

export type PushState =
  | 'on'           // 이 기기에서 켜짐
  | 'off'          // 켤 수 있음
  | 'blocked'      // 사용자가 브라우저에서 차단함
  | 'needs-install' // 아이폰: 홈 화면에 추가해야 함
  | 'unsupported'  // 카카오톡 안에서 연 창 등
  | 'not-ready'    // 서버에 키가 없음

function isIos() {
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}
const isInstalled = () => matchMedia('(display-mode: standalone)').matches

export async function getPushState(): Promise<PushState> {
  const { data } = await pushApi.status()
  if (!data.available) return 'not-ready'
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    return isIos() && !isInstalled() ? 'needs-install' : 'unsupported'
  }
  if (Notification.permission === 'denied') return 'blocked'
  const reg = await navigator.serviceWorker.getRegistration()
  const sub = await reg?.pushManager.getSubscription()
  if (!sub || Notification.permission !== 'granted') return 'off'
  // 계정을 바꿨거나 서버가 이 기기를 잊었을 수 있어 열 때마다 다시 알려 준다.
  await pushApi.subscribe(sub.toJSON())
  return 'on'
}

function decodeKey(base64url: string) {
  const base64 = base64url.replace(/-/g, '+').replace(/_/g, '/')
  return Uint8Array.from(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')), (c) => c.charCodeAt(0))
}

/** 반드시 버튼을 누른 직후에 부른다. 그래야 브라우저가 허용 창을 띄운다. */
export async function turnOnPush(): Promise<PushState> {
  if ((await Notification.requestPermission()) !== 'granted') {
    return Notification.permission === 'denied' ? 'blocked' : 'off'
  }
  const { data } = await pushApi.status()
  if (!data.public_key) return 'not-ready'
  await navigator.serviceWorker.register('/sw.js')
  const reg = await navigator.serviceWorker.ready
  const options = { userVisibleOnly: true, applicationServerKey: decodeKey(data.public_key) }
  let sub: PushSubscription
  try {
    sub = await reg.pushManager.subscribe(options)
  } catch (err) {
    // 서버 키가 바뀐 경우: 예전 구독을 지우고 다시
    const old = await reg.pushManager.getSubscription()
    if (!old) throw err
    await old.unsubscribe()
    sub = await reg.pushManager.subscribe(options)
  }
  await pushApi.subscribe(sub.toJSON())
  return 'on'
}

export async function turnOffPush() {
  const reg = await navigator.serviceWorker?.getRegistration()
  const sub = await reg?.pushManager?.getSubscription()
  if (!sub) return
  await pushApi.unsubscribe(sub.endpoint)
  await sub.unsubscribe()
}
