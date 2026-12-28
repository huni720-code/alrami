// 알림만 맡는다. 화면은 저장해 두지 않아서 늘 최신 버전이 열린다.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))

self.addEventListener('push', (e) => {
  let data = {}
  try { data = e.data.json() } catch { /* 본문이 없어도 알림은 띄워야 한다 */ }
  e.waitUntil(self.registration.showNotification(data.title || '만기톡', {
    body: data.body || '달력에 적어 둔 날이 다가왔어요.',
    icon: '/icon-192.png',
    data: { path: data.path || '/calendar' },
  }))
})

self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const url = new URL(e.notification.data.path, self.location.origin).href
  e.waitUntil((async () => {
    const tabs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const tab of tabs) {
      try {
        await tab.navigate(url)
        return await tab.focus()
      } catch { /* 이 탭을 옮길 수 없으면 다음 탭 */ }
    }
    return self.clients.openWindow(url)
  })())
})
