import { fetchJsonWithTimeout, resolveStaticAssetUrl } from './fetchJson'

export interface VocabCardItem {
  word: string
  phonetic?: string
  pos?: string
  zh?: string
  meaning?: string
  exampleEn?: string
  example?: string
  exampleZh?: string
  exampleCn?: string
  audio?: string
  audioUs?: string
  audioUk?: string
  tags?: string[]
}

export interface VocabBookMeta {
  id: string
  name: string
  shortName?: string
  category: string
  description?: string
  count: number
  unitSize?: number
  units: number
  shardUnits?: number
  shardSize?: number
  shards?: number
  shardDir?: string
  path: string
}

export interface VocabManifest {
  unitSize?: number
  shardUnits?: number
  shardSize?: number
  books: VocabBookMeta[]
}

const FETCH_TIMEOUT_MS = 10_000

/** 全局内存缓存：VocabCard 与 BilingualSearch 例句懒加载共享，避免重复请求 */
export const shardCache = new Map<string, VocabCardItem[]>()
export const fullBookCache = new Map<string, VocabCardItem[]>()
const inflightShards = new Map<string, Promise<VocabCardItem[]>>()

export function validateVocabEntries(data: unknown, url: string): VocabCardItem[] {
  if (!Array.isArray(data)) throw new Error(`词库 JSON 格式无效（路径：${url}）`)
  const valid = data.filter(
    (entry): entry is VocabCardItem =>
      Boolean(
        entry &&
          typeof entry === 'object' &&
          ('word' in entry || 'en' in entry) &&
          ('zh' in entry || 'meaning' in entry)
      )
  )
  if (!valid.length) throw new Error(`词书内容为空（路径：${url}）`)
  return valid
}

export async function fetchVocabShard(
  bookId: string,
  shardIdx: number,
  shardDir: string,
  options: { signal?: AbortSignal; forceReload?: boolean } = {}
): Promise<VocabCardItem[]> {
  const cacheKey = `${bookId}:${shardIdx}`
  if (!options.forceReload) {
    const cached = shardCache.get(cacheKey)
    if (cached) return cached
    const pending = inflightShards.get(cacheKey)
    if (pending) return pending
  }

  const shardPath = resolveStaticAssetUrl(`${shardDir}/${shardIdx}.json`)
  const task = fetchJsonWithTimeout<unknown>(shardPath, {
    timeoutMs: FETCH_TIMEOUT_MS,
    signal: options.signal,
    bustCache: options.forceReload
  })
    .then(({ data, url }) => {
      const valid = validateVocabEntries(data, url)
      shardCache.set(cacheKey, valid)
      return valid
    })
    .finally(() => {
      if (inflightShards.get(cacheKey) === task) {
        inflightShards.delete(cacheKey)
      }
    })

  if (!options.forceReload) {
    inflightShards.set(cacheKey, task)
  }
  return task
}

export function prefetchVocabShard(bookId: string, shardIdx: number, shardDir: string): void {
  if (typeof window === 'undefined') return
  const nav = navigator as Navigator & { connection?: { saveData?: boolean } }
  if (nav.connection?.saveData) return
  const cacheKey = `${bookId}:${shardIdx}`
  if (shardCache.has(cacheKey) || inflightShards.has(cacheKey)) return
  void fetchVocabShard(bookId, shardIdx, shardDir).catch(() => undefined)
}

export async function fetchFullVocabBook(
  rawPath: string,
  options: { signal?: AbortSignal; forceReload?: boolean } = {}
): Promise<VocabCardItem[]> {
  const normalizedPath = resolveStaticAssetUrl(rawPath)
  if (!options.forceReload) {
    const cached = fullBookCache.get(normalizedPath)
    if (cached) return cached
  }
  const { data, url } = await fetchJsonWithTimeout<unknown>(normalizedPath, {
    timeoutMs: FETCH_TIMEOUT_MS,
    signal: options.signal,
    bustCache: options.forceReload
  })
  const valid = validateVocabEntries(data, url)
  fullBookCache.set(normalizedPath, valid)
  return valid
}
