import { withBase } from 'vitepress'

export interface FetchJsonOptions {
  /** 单次请求（含响应体读取）超时时间，默认 10 秒 */
  timeoutMs?: number
  /** 外部可选的取消信号（用于组件卸载或快速切换时中断旧请求） */
  signal?: AbortSignal
  /** 重试时附带时间戳绕过中间缓存 */
  bustCache?: boolean
}

/**
 * 规范化静态资源路径，适配 Cloudflare Pages 根路径及任意深层子路由，
 * 避免相对路径在子路由下 404 或出现双斜杠。
 */
export function resolveStaticAssetUrl(rawPath: string): string {
  const trimmed = String(rawPath ?? '').trim()
  if (!trimmed) return withBase('/')
  if (/^https?:\/\//i.test(trimmed)) return trimmed
  const normalized = '/' + trimmed.replace(/^\/+/, '')
  const resolved = withBase(normalized)
  return resolved.replace(/\/{2,}/g, '/')
}

/**
 * 带 10 秒超时中断（AbortController + 读取阶段兜底竞态）、HTTP 状态检测、
 * HTML 404 防护与详尽中文报错信息的纯静态 JSON 拉取器（兼容各版本 iOS Safari）。
 */
export async function fetchJsonWithTimeout<T>(
  rawPath: string,
  options: FetchJsonOptions = {}
): Promise<{ data: T; url: string }> {
  const timeoutMs = options.timeoutMs ?? 10_000
  const baseUrl = resolveStaticAssetUrl(rawPath)
  const requestUrl = options.bustCache
    ? `${baseUrl}${baseUrl.includes('?') ? '&' : '?'}t=${Date.now()}`
    : baseUrl

  if (typeof window === 'undefined' || typeof fetch !== 'function') {
    throw new Error(`当前运行环境不支持 fetch（路径：${baseUrl}）`)
  }

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null
  let timedOut = false
  let externalAborted = false
  let timer: ReturnType<typeof setTimeout> | undefined

  const onExternalAbort = (): void => {
    externalAborted = true
    controller?.abort()
  }

  if (options.signal) {
    if (options.signal.aborted) {
      const abortErr = new Error('请求已取消')
      abortErr.name = 'AbortError'
      throw abortErr
    }
    options.signal.addEventListener('abort', onExternalAbort, { once: true })
  }

  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      timedOut = true
      controller?.abort()
      const err = new Error(
        `加载超时（超过 ${Math.round(timeoutMs / 1000)} 秒未完成，路径：${baseUrl}）。请检查当前网络后点击重试。`
      )
      err.name = 'TimeoutError'
      reject(err)
    }, timeoutMs)
  })

  try {
    const fetchTask = (async (): Promise<{ data: T; url: string }> => {
      const res = await fetch(requestUrl, {
        method: 'GET',
        signal: controller?.signal,
        cache: options.bustCache ? 'no-store' : 'default',
        headers: {
          Accept: 'application/json, text/plain, */*'
        }
      })

      if (!res.ok) {
        throw new Error(
          `静态资源请求失败（HTTP ${res.status}${res.statusText ? ' ' + res.statusText : ''}，路径：${baseUrl}）`
        )
      }

      const contentType = (res.headers.get('content-type') || '').toLowerCase()
      const text = await res.text()
      const head = text.slice(0, 64).trimStart()

      if (contentType.includes('text/html') || head.startsWith('<!') || head.startsWith('<html')) {
        throw new Error(
          `路径 ${baseUrl} 返回了 HTML 页面而非 JSON 数据（可能资源未部署或路径 404）。`
        )
      }

      if (!head) {
        throw new Error(`路径 ${baseUrl} 返回空内容，无法解析 JSON。`)
      }

      try {
        const parsed = JSON.parse(text) as T
        return { data: parsed, url: baseUrl }
      } catch (parseErr) {
        const detail = parseErr instanceof Error ? parseErr.message : String(parseErr)
        throw new Error(`JSON 解析失败（${baseUrl}）：${detail}`)
      }
    })()

    return await Promise.race([fetchTask, timeoutPromise])
  } catch (err) {
    if (timedOut) {
      throw new Error(
        `加载超时（超过 ${Math.round(timeoutMs / 1000)} 秒未响应，路径：${baseUrl}）。请检查网络后重试。`
      )
    }
    if (externalAborted || (err instanceof Error && err.name === 'AbortError')) {
      const abortErr = new Error('请求已取消')
      abortErr.name = 'AbortError'
      throw abortErr
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      throw new Error(`当前设备处于离线状态，无法加载 ${baseUrl}。联网后请重试。`)
    }
    if (err instanceof Error) {
      if (/failed to fetch|load failed|networkerror/i.test(err.message)) {
        throw new Error(`网络连接异常（${err.message}，路径：${baseUrl}），请稍后重试。`)
      }
      throw err
    }
    throw new Error(`加载异常（路径：${baseUrl}）：${String(err)}`)
  } finally {
    if (timer !== undefined) clearTimeout(timer)
    if (options.signal) {
      options.signal.removeEventListener('abort', onExternalAbort)
    }
  }
}
