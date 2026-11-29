/**
 * 英语自习室 · 轻量级 PWA Service Worker（兼容 iOS Safari，杜绝大体积 JSON 流死锁）。
 */
const CACHE_NAME = 'english-study-hub-v4'
const PRECACHE_URLS = [
  '/',
  '/manifest.webmanifest',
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

  // 关键修复：所有 JSON 索引与词书直通浏览器原生网络与 HTTP Cache-Control，
  // 彻底规避 iOS Safari WebKit 对大响应体 res.clone() + cache.put() 的流死锁与 HTML 误兜底问题。
  if (url.pathname.endsWith('.json')) return

  // 1. 带内容哈希的构建静态资源：缓存优先，离线秒开
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((res) => {
            if (res && res.status === 200) {
              const copy = res.clone()
              event.waitUntil(
                caches
                  .open(CACHE_NAME)
                  .then((cache) => cache.put(request, copy))
                  .catch(() => undefined)
              )
            }
            return res
          })
      )
    )
    return
  }

  // 2. HTML 页面导航：网络优先，离线时平滑降级到缓存
  if (request.mode === 'navigate' || url.pathname.endsWith('.html')) {
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone()
            event.waitUntil(
              caches
                .open(CACHE_NAME)
                .then((cache) => cache.put(request, copy))
                .catch(() => undefined)
            )
          }
          return res
        })
        .catch(() =>
          caches.match(request).then((cached) => cached || caches.match('/'))
        )
    )
    return
  }

  // 3. 轻量图标与清单：缓存优先后台刷新
  if (
    url.pathname.endsWith('.svg') ||
    url.pathname.endsWith('.png') ||
    url.pathname.endsWith('.webmanifest')
  ) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const networkFetch = fetch(request)
          .then((res) => {
            if (res && res.status === 200) {
              const copy = res.clone()
              event.waitUntil(
                caches
                  .open(CACHE_NAME)
                  .then((cache) => cache.put(request, copy))
                  .catch(() => undefined)
              )
            }
            return res
          })
          .catch(() => cached)
        return cached || networkFetch
      })
    )
  }
})
