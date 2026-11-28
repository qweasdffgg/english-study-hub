/**
 * 英语自习室 · 轻量级 PWA Service Worker（离线可读、不卡更新、兼容 iOS Safari 音频 Range 流）。
 */
const CACHE_NAME = 'english-study-hub-v2'
const PRECACHE_URLS = [
  '/',
  '/manifest.webmanifest',
  '/bilingual-index.json',
  '/vocab/cet6-core.json',
  '/vocab/cet6-unit1.json',
  '/vocab/cet6-unit2.json',
  '/vocab/kaoyan-unit1.json',
  '/vocab/kaoyan-unit2.json',
  '/favicon.svg',
  '/logo.svg'
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS).catch(() => undefined))
      .then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return

  // iOS Safari 播放本地音频会携带 Range 请求头，必须直通网络，避免 206 缓存异常
  if (request.headers.has('range')) return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  // 1. 带内容哈希的构建静态资源：缓存优先，离线秒开
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((res) => {
            if (res && res.status === 200) {
              const copy = res.clone()
              caches.open(CACHE_NAME).then((cache) => cache.put(request, copy))
            }
            return res
          })
      )
    )
    return
  }

  // 2. HTML 导航与本地 JSON 词库/双语索引：网络优先，离线时平滑降级到缓存
  if (
    request.mode === 'navigate' ||
    url.pathname.endsWith('.json') ||
    url.pathname.endsWith('.html')
  ) {
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone()
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy))
          }
          return res
        })
        .catch(() =>
          caches.match(request).then((cached) => cached || caches.match('/'))
        )
    )
    return
  }

  // 3. 图标与轻量静态文件：缓存优先后台刷新
  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone()
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy))
          }
          return res
        })
        .catch(() => cached)
      return cached || networkFetch
    })
  )
})
