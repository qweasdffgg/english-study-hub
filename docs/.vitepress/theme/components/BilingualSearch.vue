<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { useRouter, withBase } from 'vitepress'
import { fetchJsonWithTimeout, resolveStaticAssetUrl } from '../utils/fetchJson'

export interface BilingualEntry {
  id: string
  kind: 'vocab' | 'sentence' | 'note'
  en: string
  zh: string
  phonetic?: string
  pos?: string
  exampleEn?: string
  exampleZh?: string
  sourceTitle: string
  url: string
  audio?: string
  tags?: string[]
}

interface IndexedEntry extends BilingualEntry {
  _en: string
  _zh: string
  _exEn: string
  _exZh: string
  _meta: string
}

type CompactIndexRow = [
  number,
  string,
  string,
  number,
  number,
  number[]?,
  number?,
  string?,
  string?,
  string?,
  string?
]

interface BilingualIndexPayloadV1 {
  v?: 1
  generatedAt?: string
  items?: BilingualEntry[]
}

interface BilingualIndexPayloadV2 {
  v: 2
  generatedAt?: string
  u: string[]
  s: string[]
  t: string[]
  p: string[]
  r: CompactIndexRow[]
}

type BilingualIndexPayload = BilingualIndexPayloadV1 | BilingualIndexPayloadV2

interface HighlightSegment {
  text: string
  hit: boolean
}

type FilterTab = 'all' | 'vocab' | 'sentence' | 'note'
type Accent = 'en-US' | 'en-GB'

const INDEX_ASSET_PATH = '/bilingual-index.json'
const FETCH_TIMEOUT_MS = 10_000
const SEARCH_DEBOUNCE_MS = 300
const MAX_RENDER_RESULTS = 30

const KIND_BY_CODE: ReadonlyArray<BilingualEntry['kind']> = ['vocab', 'sentence', 'note']

/** 跨组件实例共享（顶栏与首页内联搜索框共享同一份已解析索引，避免重复拉取） */
let sharedIndexedEntries: IndexedEntry[] | null = null

/** 懒初始化中文分词器，严格 try/catch 兼容各版本 iOS Safari */
let segmenterChecked = false
let cachedZhSegmenter: { segment: (input: string) => Iterable<{ segment: string; isWordLike?: boolean }> } | null =
  null

function getZhSegmenter() {
  if (segmenterChecked) return cachedZhSegmenter
  segmenterChecked = true
  try {
    const intlAny = Intl as unknown as {
      Segmenter?: new (
        locale: string,
        opts: { granularity: 'word' }
      ) => { segment: (input: string) => Iterable<{ segment: string; isWordLike?: boolean }> }
    }
    if (typeof Intl !== 'undefined' && typeof intlAny.Segmenter === 'function') {
      cachedZhSegmenter = new intlAny.Segmenter('zh-CN', { granularity: 'word' })
    }
  } catch {
    cachedZhSegmenter = null
  }
  return cachedZhSegmenter
}

function toIndexedEntry(item: BilingualEntry): IndexedEntry {
  const en = item.en || ''
  const zh = item.zh || ''
  const exampleEn = item.exampleEn || ''
  const exampleZh = item.exampleZh || ''
  const tags = Array.isArray(item.tags) ? item.tags : []
  return {
    ...item,
    tags,
    _en: en.toLowerCase(),
    _zh: zh.toLowerCase(),
    _exEn: exampleEn.toLowerCase(),
    _exZh: exampleZh.toLowerCase(),
    _meta: `${tags.join(' ')} ${item.sourceTitle || ''}`.toLowerCase()
  }
}

function decodeIndexPayload(data: BilingualIndexPayload): IndexedEntry[] {
  if (!data || typeof data !== 'object') {
    throw new Error('索引数据结构无效（非 JSON 对象）')
  }

  if ('v' in data && data.v === 2 && Array.isArray((data as BilingualIndexPayloadV2).r)) {
    const v2 = data as BilingualIndexPayloadV2
    const urls = Array.isArray(v2.u) ? v2.u : []
    const sources = Array.isArray(v2.s) ? v2.s : []
    const tagsTable = Array.isArray(v2.t) ? v2.t : []
    const poses = Array.isArray(v2.p) ? v2.p : []
    const out: IndexedEntry[] = new Array(v2.r.length)

    for (let i = 0; i < v2.r.length; i += 1) {
      const row = v2.r[i]!
      const kind = KIND_BY_CODE[row[0]] ?? 'vocab'
      const en = row[1] || ''
      const zh = row[2] || ''
      const url = urls[row[3]] || '/'
      const sourceTitle = sources[row[4]] || '英语自习室'
      const rawTagIdxs = Array.isArray(row[5]) ? row[5] : []
      const tags: string[] = []
      for (let j = 0; j < rawTagIdxs.length; j += 1) {
        const tag = tagsTable[rawTagIdxs[j]!]
        if (tag) tags.push(tag)
      }
      const posIdx = typeof row[6] === 'number' ? row[6] : -1
      const pos = posIdx >= 0 ? poses[posIdx] || '' : ''
      const phonetic = row[7] || ''
      const exampleEn = row[8] || ''
      const exampleZh = row[9] || ''
      const audio = row[10] || ''

      out[i] = {
        id: `b${i + 1}`,
        kind,
        en,
        zh,
        url,
        sourceTitle,
        tags,
        pos: pos || undefined,
        phonetic: phonetic || undefined,
        exampleEn: exampleEn || undefined,
        exampleZh: exampleZh || undefined,
        audio: audio || undefined,
        _en: en.toLowerCase(),
        _zh: zh.toLowerCase(),
        _exEn: exampleEn.toLowerCase(),
        _exZh: exampleZh.toLowerCase(),
        _meta: `${tags.join(' ')} ${sourceTitle}`.toLowerCase()
      }
    }
    return out
  }

  const v1 = data as BilingualIndexPayloadV1
  if (Array.isArray(v1.items)) {
    return v1.items.map(toIndexedEntry)
  }

  throw new Error('索引缺少有效词条字段（v2.r 或 v1.items）')
}

const props = withDefaults(
  defineProps<{
    /** 在 Markdown 正文内渲染为大号搜索入口条，默认为导航栏紧凑按钮 */
    inline?: boolean
  }>(),
  { inline: false }
)

const QUICK_QUERIES = ['sustainable', '可持续', '韧性', '隐私', 'scrutinize', 'remote work']

const router = useRouter()

const mounted = ref(false)
const isOpen = ref(false)
const loading = ref(false)
const loadError = ref('')
/** 使用 shallowRef 避免 Vue 3 对近万条索引对象做深度响应式代理，大幅降低 iOS Safari 内存与卡顿 */
const entries = shallowRef<IndexedEntry[]>(sharedIndexedEntries ?? [])
const indexLoaded = ref(Boolean(sharedIndexedEntries && sharedIndexedEntries.length > 0))

const query = ref('')
const debouncedQuery = ref('')
const activeTab = ref<FilterTab>('all')
const accent = ref<Accent>('en-US')
const speakingId = ref('')
const speechSupported = ref(false)

const inputRef = ref<HTMLInputElement | null>(null)
let activeAudio: HTMLAudioElement | null = null
let debounceTimer: ReturnType<typeof setTimeout> | undefined
let activeFetchController: AbortController | null = null
let fetchSeq = 0

watch(query, (val) => {
  if (debounceTimer) clearTimeout(debounceTimer)
  if (!val.trim()) {
    debouncedQuery.value = ''
    return
  }
  debounceTimer = setTimeout(() => {
    debouncedQuery.value = val
  }, SEARCH_DEBOUNCE_MS)
})

function applyImmediateQuery(val: string): void {
  if (debounceTimer) clearTimeout(debounceTimer)
  query.value = val
  debouncedQuery.value = val
}

const trimmedQuery = computed(() => debouncedQuery.value.trim())

const queryDirection = computed<'idle' | 'zh' | 'en' | 'mixed'>(() => {
  const q = trimmedQuery.value
  if (!q) return 'idle'
  const hasZh = /[\u3400-\u4dbf\u4e00-\u9fff]/.test(q)
  const hasEn = /[A-Za-z]/.test(q)
  if (hasZh && hasEn) return 'mixed'
  if (hasZh) return 'zh'
  return 'en'
})

const directionLabel = computed(() => {
  if (queryDirection.value === 'zh') return '中 → 英检索'
  if (queryDirection.value === 'en') return '英 → 中检索'
  if (queryDirection.value === 'mixed') return '中英混合检索'
  return '支持中文释义 / 英文词句双向检索'
})

const queryTokens = computed<string[]>(() => {
  const q = trimmedQuery.value.toLowerCase()
  if (!q) return []
  const parts = q.split(/\s+/).filter(Boolean)
  const tokens = new Set<string>(parts)

  const seg = getZhSegmenter()
  if (seg) {
    try {
      for (const part of parts) {
        if (/[\u3400-\u4dbf\u4e00-\u9fff]/.test(part) && part.length > 2) {
          for (const item of seg.segment(part)) {
            if (item.isWordLike && item.segment.length >= 1) {
              tokens.add(item.segment)
            }
          }
        }
      }
    } catch {
      // iOS Safari 旧版分词降级为完整短语匹配
    }
  }

  return Array.from(tokens).sort((a, b) => b.length - a.length)
})

function scoreEntry(entry: IndexedEntry, qLower: string, tokens: string[]): number {
  let score = 0

  if (entry._en === qLower) score += 160
  else if (entry._en.startsWith(qLower)) score += 110
  else if (entry._en.includes(qLower)) score += 72

  if (entry._zh === qLower) score += 145
  else if (entry._zh.includes(qLower)) score += 88

  if (score === 0) {
    if (entry._exEn.includes(qLower)) score += 40
    if (entry._exZh.includes(qLower)) score += 44
    if (entry._meta.includes(qLower)) score += 24
  }

  if (score === 0 && tokens.length > 1) {
    let matchedTokens = 0
    for (let i = 0; i < tokens.length; i += 1) {
      const tok = tokens[i]!
      if (
        entry._en.includes(tok) ||
        entry._zh.includes(tok) ||
        entry._exEn.includes(tok) ||
        entry._exZh.includes(tok)
      ) {
        matchedTokens += 1
      }
    }
    if (matchedTokens === tokens.length) score += 55
    else if (matchedTokens > 0) score += matchedTokens * 14
  }

  if (score > 0 && entry.kind === 'vocab') score += 4
  return score
}

const matchedAll = computed<IndexedEntry[]>(() => {
  const list = entries.value
  const qLower = trimmedQuery.value.toLowerCase()
  if (!qLower) return list

  const tokens = queryTokens.value
  const scored: Array<{ entry: IndexedEntry; score: number }> = []
  for (let i = 0; i < list.length; i += 1) {
    const entry = list[i]!
    const s = scoreEntry(entry, qLower, tokens)
    if (s > 0) scored.push({ entry, score: s })
  }
  scored.sort((a, b) => b.score - a.score)
  return scored.map((item) => item.entry)
})

const tabCounts = computed(() => {
  const list = matchedAll.value
  let vocab = 0
  let sentence = 0
  let note = 0
  for (let i = 0; i < list.length; i += 1) {
    const k = list[i]!.kind
    if (k === 'vocab') vocab += 1
    else if (k === 'sentence') sentence += 1
    else note += 1
  }
  return {
    all: list.length,
    vocab,
    sentence,
    note
  }
})

const filteredTotal = computed(() => {
  if (activeTab.value === 'all') return matchedAll.value.length
  return tabCounts.value[activeTab.value]
})

const filteredResults = computed<IndexedEntry[]>(() => {
  const list = matchedAll.value
  if (activeTab.value === 'all') {
    return list.slice(0, MAX_RENDER_RESULTS)
  }
  const out: IndexedEntry[] = []
  for (let i = 0; i < list.length && out.length < MAX_RENDER_RESULTS; i += 1) {
    if (list[i]!.kind === activeTab.value) {
      out.push(list[i]!)
    }
  }
  return out
})

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** 每次查询仅编译一次基础标准正则（无后行断言等 Safari 兼容风险），避免列表渲染期重复构造 RegExp */
const highlightMatcher = computed<{ regex: RegExp | null; lowerSet: Set<string> }>(() => {
  const q = trimmedQuery.value
  if (!q) return { regex: null, lowerSet: new Set<string>() }

  const rawPatterns = Array.from(new Set([q, ...queryTokens.value]))
    .filter((p) => p.length > 0)
    .sort((a, b) => b.length - a.length)
    .slice(0, 12)

  if (!rawPatterns.length) return { regex: null, lowerSet: new Set<string>() }

  const lowerSet = new Set(rawPatterns.map((p) => p.toLowerCase()))
  try {
    const pattern = rawPatterns.map(escapeRegExp).join('|')
    return { regex: new RegExp(`(${pattern})`, 'gi'), lowerSet }
  } catch {
    return { regex: null, lowerSet }
  }
})

function highlightText(text: string): HighlightSegment[] {
  if (!text) return []
  const { regex, lowerSet } = highlightMatcher.value
  if (!regex) return [{ text, hit: false }]

  try {
    const parts = text.split(regex)
    const result: HighlightSegment[] = []
    for (let i = 0; i < parts.length; i += 1) {
      const part = parts[i]
      if (!part) continue
      result.push({
        text: part,
        hit: lowerSet.has(part.toLowerCase())
      })
    }
    return result
  } catch {
    return [{ text, hit: false }]
  }
}

async function ensureIndexLoaded(forceReload = false): Promise<void> {
  if (typeof window === 'undefined') return

  if (!forceReload && sharedIndexedEntries && sharedIndexedEntries.length > 0) {
    entries.value = sharedIndexedEntries
    indexLoaded.value = true
    loadError.value = ''
    loading.value = false
    return
  }

  if (!forceReload && (indexLoaded.value || loading.value)) return

  if (activeFetchController) {
    activeFetchController.abort()
    activeFetchController = null
  }

  const currentSeq = ++fetchSeq
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null
  activeFetchController = controller

  loading.value = true
  loadError.value = ''

  try {
    const { data, url } = await fetchJsonWithTimeout<BilingualIndexPayload>(INDEX_ASSET_PATH, {
      timeoutMs: FETCH_TIMEOUT_MS,
      signal: controller?.signal,
      bustCache: forceReload
    })

    if (currentSeq !== fetchSeq) return

    const decoded = decodeIndexPayload(data)
    if (!decoded.length) {
      throw new Error(`索引文件为空（路径：${url}），请重新构建站点。`)
    }

    sharedIndexedEntries = decoded
    entries.value = decoded
    indexLoaded.value = true
    loadError.value = ''
  } catch (err) {
    if (currentSeq !== fetchSeq) return
    if (err instanceof Error && err.name === 'AbortError') return

    const detail = err instanceof Error ? err.message : String(err)
    loadError.value = detail || `索引加载失败（路径：${resolveStaticAssetUrl(INDEX_ASSET_PATH)}）`
  } finally {
    if (currentSeq === fetchSeq) {
      loading.value = false
      if (activeFetchController === controller) {
        activeFetchController = null
      }
    }
  }
}

function openModal(): void {
  isOpen.value = true
  void ensureIndexLoaded(false)
  nextTick(() => {
    inputRef.value?.focus()
  })
}

function closeModal(): void {
  stopAudio()
  isOpen.value = false
}

function stopAudio(): void {
  if (activeAudio) {
    activeAudio.pause()
    activeAudio.currentTime = 0
    activeAudio = null
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel()
  }
  speakingId.value = ''
}

function speakTTS(text: string, id: string): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    speakingId.value = ''
    return
  }
  window.speechSynthesis.cancel()
  const utter = new SpeechSynthesisUtterance(text)
  utter.lang = accent.value
  utter.rate = 0.92
  const voices = window.speechSynthesis.getVoices()
  const exact = voices.find((v) => v.lang.toLowerCase() === accent.value.toLowerCase())
  const fallback = voices.find((v) => v.lang.toLowerCase().startsWith('en'))
  if (exact) utter.voice = exact
  else if (fallback) utter.voice = fallback

  speakingId.value = id
  utter.onend = () => {
    speakingId.value = ''
  }
  utter.onerror = () => {
    speakingId.value = ''
  }
  window.speechSynthesis.speak(utter)
}

function playEntryAudio(entry: BilingualEntry, speakExample = false): void {
  if (typeof window === 'undefined') return
  const targetId = speakExample ? `${entry.id}:ex` : entry.id
  if (speakingId.value === targetId) {
    stopAudio()
    return
  }
  stopAudio()

  if (!speakExample && entry.audio) {
    const src = resolveStaticAssetUrl(entry.audio)
    const audio = new Audio(src)
    activeAudio = audio
    speakingId.value = targetId
    audio.onended = () => {
      speakingId.value = ''
    }
    audio.onerror = () => {
      activeAudio = null
      speakTTS(entry.en, targetId)
    }
    audio.play().catch(() => {
      activeAudio = null
      speakTTS(entry.en, targetId)
    })
    return
  }

  speakTTS(speakExample ? entry.exampleEn || entry.en : entry.en, targetId)
}

function navigateToNote(url: string, event: MouseEvent): void {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  event.preventDefault()
  closeModal()
  router.go(withBase(url))
}

function onGlobalKeydown(event: KeyboardEvent): void {
  if (event.altKey && !event.ctrlKey && !event.metaKey && (event.code === 'KeyS' || event.key.toLowerCase() === 's')) {
    event.preventDefault()
    if (isOpen.value) closeModal()
    else openModal()
    return
  }
  if (event.key === 'Escape' && isOpen.value) {
    event.preventDefault()
    closeModal()
  }
}

watch(isOpen, (open) => {
  if (typeof document === 'undefined') return
  document.body.style.overflow = open ? 'hidden' : ''
})

onMounted(() => {
  mounted.value = true
  speechSupported.value = 'speechSynthesis' in window
  window.addEventListener('keydown', onGlobalKeydown)
})

onBeforeUnmount(() => {
  stopAudio()
  if (debounceTimer) clearTimeout(debounceTimer)
  if (activeFetchController) {
    activeFetchController.abort()
    activeFetchController = null
  }
  loading.value = false
  if (typeof document !== 'undefined') {
    document.body.style.overflow = ''
  }
  if (typeof window !== 'undefined') {
    window.removeEventListener('keydown', onGlobalKeydown)
  }
})
</script>

<template>
  <div class="bs-trigger-wrap" :class="{ 'is-inline': props.inline }">
    <button
      type="button"
      class="bs-trigger"
      :class="{ 'bs-trigger--inline': props.inline }"
      aria-label="打开全站中英互搜（快捷键 Alt + S）"
      @click="openModal"
    >
      <span class="bs-trigger-left">
        <span class="bs-trigger-icon" aria-hidden="true">⌕</span>
        <span class="bs-trigger-label">{{ props.inline ? '搜索单词、中文释义、例句或笔记…' : '中英互搜' }}</span>
      </span>
      <kbd class="bs-kbd">Alt+S</kbd>
    </button>
  </div>

  <ClientOnly>
    <Teleport to="body">
      <div
        v-if="isOpen"
        class="bs-backdrop"
        role="dialog"
        aria-modal="true"
        aria-label="中英双语词典与例句速查台"
        @click.self="closeModal"
      >
        <div class="bs-modal">
          <header class="bs-modal-head">
            <div class="bs-search-box">
              <span class="bs-search-icon" aria-hidden="true">🔍</span>
              <input
                ref="inputRef"
                v-model="query"
                type="search"
                class="bs-input"
                placeholder="输入英文单词、中文释义或真题关键词…"
                autocomplete="off"
                autocorrect="off"
                autocapitalize="off"
                spellcheck="false"
              />
              <button
                v-if="query"
                type="button"
                class="bs-clear-btn"
                aria-label="清空输入"
                @click="applyImmediateQuery('')"
              >
                ✕
              </button>
            </div>

            <button
              type="button"
              class="bs-close-btn"
              aria-label="关闭搜索台"
              @click="closeModal"
            >
              关闭
            </button>
          </header>

          <div class="bs-subbar">
            <div class="bs-tabs" role="tablist" aria-label="结果分类">
              <button
                type="button"
                role="tab"
                :aria-selected="activeTab === 'all'"
                :class="{ 'is-active': activeTab === 'all' }"
                @click="activeTab = 'all'"
              >
                全部 <span>{{ tabCounts.all }}</span>
              </button>
              <button
                type="button"
                role="tab"
                :aria-selected="activeTab === 'vocab'"
                :class="{ 'is-active': activeTab === 'vocab' }"
                @click="activeTab = 'vocab'"
              >
                词汇 <span>{{ tabCounts.vocab }}</span>
              </button>
              <button
                type="button"
                role="tab"
                :aria-selected="activeTab === 'sentence'"
                :class="{ 'is-active': activeTab === 'sentence' }"
                @click="activeTab = 'sentence'"
              >
                例句 <span>{{ tabCounts.sentence }}</span>
              </button>
              <button
                type="button"
                role="tab"
                :aria-selected="activeTab === 'note'"
                :class="{ 'is-active': activeTab === 'note' }"
                @click="activeTab = 'note'"
              >
                笔记 <span>{{ tabCounts.note }}</span>
              </button>
            </div>

            <div class="bs-subbar-right">
              <span class="bs-dir-badge" :class="`is-${queryDirection}`">{{ directionLabel }}</span>
              <button
                type="button"
                class="bs-accent-btn"
                title="切换发音口音"
                @click="accent = accent === 'en-US' ? 'en-GB' : 'en-US'"
              >
                {{ accent === 'en-US' ? '美音 US' : '英音 UK' }}
              </button>
            </div>
          </div>

          <div v-if="!trimmedQuery" class="bs-quick-row">
            <span class="bs-quick-label">试试搜：</span>
            <button
              v-for="word in QUICK_QUERIES"
              :key="word"
              type="button"
              class="bs-quick-chip"
              @click="applyImmediateQuery(word)"
            >
              {{ word }}
            </button>
          </div>

          <div class="bs-body">
            <div v-if="loading" class="bs-empty">
              <p>正在加载本地双语索引…</p>
              <p class="bs-empty-sub">若超过 10 秒未响应将自动中止并提示原因</p>
            </div>
            <div v-else-if="loadError" class="bs-empty bs-empty--err" role="alert">
              <p class="bs-err-msg">{{ loadError }}</p>
              <button
                type="button"
                class="bs-retry-btn"
                @click="ensureIndexLoaded(true)"
              >
                ↻ 重试加载索引
              </button>
            </div>
            <div v-else-if="!filteredResults.length" class="bs-empty">
              <p>未找到与「<strong>{{ trimmedQuery }}</strong>」匹配的双语词条或例句。</p>
              <p class="bs-empty-sub">可以试试更短的关键词，或切换回「全部」标签。</p>
            </div>

            <ul v-else class="bs-list">
              <li v-for="item in filteredResults" :key="item.id" class="bs-card">
                <div class="bs-card-top">
                  <div class="bs-card-badges">
                    <span class="bs-kind" :class="`is-${item.kind}`">
                      {{ item.kind === 'vocab' ? '词汇' : item.kind === 'sentence' ? '例句' : '笔记' }}
                    </span>
                    <span v-if="item.pos && item.kind !== 'note'" class="bs-pos">{{ item.pos }}</span>
                    <span v-if="item.phonetic" class="en-phonetic">{{ item.phonetic }}</span>
                  </div>

                  <div class="bs-card-actions">
                    <button
                      v-if="item.kind !== 'note'"
                      type="button"
                      class="bs-speak"
                      :class="{ 'is-playing': speakingId === item.id }"
                      :disabled="!mounted || (!speechSupported && !item.audio)"
                      @click="playEntryAudio(item, false)"
                    >
                      {{ speakingId === item.id ? '⏹ 停止' : '🔊 发音' }}
                    </button>
                    <a
                      :href="withBase(item.url)"
                      class="bs-jump"
                      @click="navigateToNote(item.url, $event)"
                    >
                      {{ item.kind === 'note' ? '前往页面 ↗' : '原笔记 ↗' }}
                    </a>
                  </div>
                </div>

                <p class="bs-en" :class="{ 'is-word': item.kind === 'vocab' }">
                  <template v-for="(seg, idx) in highlightText(item.en)" :key="idx">
                    <mark v-if="seg.hit" class="bs-hit">{{ seg.text }}</mark>
                    <template v-else>{{ seg.text }}</template>
                  </template>
                </p>

                <p class="bs-zh">
                  <template v-for="(seg, idx) in highlightText(item.zh)" :key="idx">
                    <mark v-if="seg.hit" class="bs-hit">{{ seg.text }}</mark>
                    <template v-else>{{ seg.text }}</template>
                  </template>
                </p>

                <div
                  v-if="item.kind === 'vocab' && (item.exampleEn || item.exampleZh)"
                  class="bs-example"
                >
                  <div class="bs-example-bar">
                    <span>语境例句</span>
                    <button
                      v-if="item.exampleEn"
                      type="button"
                      class="bs-ex-speak"
                      :disabled="!mounted || !speechSupported"
                      @click="playEntryAudio(item, true)"
                    >
                      {{ speakingId === `${item.id}:ex` ? '⏹ 停止' : '🔊 读例句' }}
                    </button>
                  </div>
                  <p v-if="item.exampleEn" class="bs-example-en">
                    <template v-for="(seg, idx) in highlightText(item.exampleEn)" :key="idx">
                      <mark v-if="seg.hit" class="bs-hit">{{ seg.text }}</mark>
                      <template v-else>{{ seg.text }}</template>
                    </template>
                  </p>
                  <p v-if="item.exampleZh" class="bs-example-zh">
                    <template v-for="(seg, idx) in highlightText(item.exampleZh)" :key="idx">
                      <mark v-if="seg.hit" class="bs-hit">{{ seg.text }}</mark>
                      <template v-else>{{ seg.text }}</template>
                    </template>
                  </p>
                </div>

                <footer class="bs-card-foot">
                  <span class="bs-source">来源：{{ item.sourceTitle }}</span>
                  <div v-if="item.tags?.length" class="bs-tags">
                    <span v-for="t in item.tags.slice(0, 4)" :key="t" class="bs-tag">{{ t }}</span>
                  </div>
                </footer>
              </li>
            </ul>
          </div>

          <footer class="bs-modal-foot">
            <span>
              <template v-if="trimmedQuery && filteredTotal > MAX_RENDER_RESULTS">
                显示最匹配的前 {{ MAX_RENDER_RESULTS }} 条（共命中 {{ filteredTotal }} 条）
              </template>
              <template v-else>
                本地静态索引 · 共 {{ entries.length }} 条
              </template>
            </span>
            <span class="bs-foot-hint">快捷键 <code>Alt + S</code> / <code>Esc</code></span>
          </footer>
        </div>
      </div>
    </Teleport>
  </ClientOnly>
</template>

<style scoped>
.bs-trigger-wrap {
  display: inline-flex;
  align-items: center;
  margin-left: 10px;
}

.bs-trigger-wrap.is-inline {
  display: flex;
  margin: 0;
  width: 100%;
}

.bs-trigger {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 34px;
  padding: 0 11px;
  border-radius: 999px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-2);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  transition: border-color 0.2s, background-color 0.2s, color 0.2s;
}

.bs-trigger-left {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.bs-trigger:hover {
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-text-1);
}

.bs-trigger--inline {
  width: 100%;
  height: 52px;
  padding: 0 18px;
  border-radius: 14px;
  background: var(--study-surface-elevated);
  justify-content: space-between;
  font-size: 15px;
  color: var(--vp-c-text-3);
  box-shadow: var(--study-shadow-sm);
}

.bs-trigger--inline:hover {
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-text-2);
}

.bs-trigger-icon {
  color: var(--vp-c-text-3);
  font-size: 16px;
  line-height: 1;
}

.bs-kbd {
  font-family: var(--en-mono-font);
  font-size: 11px;
  padding: 1px 6px;
  border-radius: 5px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg);
  color: var(--vp-c-text-3);
}

@media (max-width: 960px) {
  .bs-kbd {
    display: none;
  }
}

@media (max-width: 640px) {
  .bs-trigger-wrap:not(.is-inline) {
    margin-left: 6px;
  }

  .bs-trigger:not(.bs-trigger--inline) {
    padding: 0 9px;
    font-size: 12.5px;
  }
}

/* ---------- 弹窗遮罩与容器 ---------- */

.bs-backdrop {
  position: fixed;
  inset: 0;
  z-index: 220;
  background: rgba(15, 23, 42, 0.52);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding: 6vh 16px 24px;
}

.bs-modal {
  width: 100%;
  max-width: 760px;
  max-height: 86vh;
  display: flex;
  flex-direction: column;
  border-radius: 18px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg);
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.28);
  overflow: hidden;
}

.bs-modal-head {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 14px 16px;
  border-bottom: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg-soft);
}

.bs-search-box {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 12px;
  min-height: 44px;
  border-radius: 12px;
  border: 1.5px solid var(--vp-c-brand-1);
  background: var(--vp-c-bg);
}

.bs-search-icon {
  font-size: 15px;
  flex: none;
}

.bs-input {
  flex: 1;
  min-width: 0;
  border: 0;
  background: transparent;
  color: var(--vp-c-text-1);
  font-size: 16px;
  outline: none;
  padding: 8px 0;
  -webkit-appearance: none;
  appearance: none;
}

/* 隐藏 WebKit/Safari 原生 type="search" 清空图标，避免与自定义清空按钮重复 */
.bs-input::-webkit-search-cancel-button,
.bs-input::-webkit-search-decoration,
.bs-input::-webkit-search-results-button,
.bs-input::-webkit-search-results-decoration {
  -webkit-appearance: none;
  appearance: none;
  display: none;
}

.bs-clear-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 36px;
  min-height: 36px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--vp-c-text-3);
  cursor: pointer;
  font-size: 14px;
}

.bs-close-btn {
  flex: none;
  min-height: 44px;
  padding: 0 14px;
  border-radius: 10px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg);
  color: var(--vp-c-text-2);
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
}

.bs-subbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 16px;
  border-bottom: 1px solid var(--vp-c-divider);
}

.bs-tabs {
  display: inline-flex;
  gap: 6px;
}

.bs-tabs button {
  min-height: 36px;
  padding: 4px 12px;
  border-radius: 999px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-2);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.bs-tabs button span {
  font-variant-numeric: tabular-nums;
  opacity: 0.75;
  margin-left: 3px;
}

.bs-tabs button.is-active {
  background: var(--vp-c-brand-1);
  border-color: var(--vp-c-brand-1);
  color: #ffffff;
}

.bs-subbar-right {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.bs-dir-badge {
  font-size: 12px;
  font-weight: 600;
  color: var(--vp-c-text-3);
}

.bs-dir-badge.is-zh,
.bs-dir-badge.is-en,
.bs-dir-badge.is-mixed {
  color: var(--vp-c-brand-1);
}

.bs-accent-btn {
  min-height: 34px;
  padding: 3px 10px;
  border-radius: 8px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-2);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.bs-quick-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  padding: 8px 16px;
  background: var(--vp-c-bg-soft);
  border-bottom: 1px solid var(--vp-c-divider);
}

.bs-quick-label {
  font-size: 12px;
  color: var(--vp-c-text-3);
}

.bs-quick-chip {
  min-height: 30px;
  padding: 2px 10px;
  border-radius: 999px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg);
  color: var(--vp-c-text-2);
  font-size: 12.5px;
  cursor: pointer;
}

.bs-quick-chip:hover {
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-brand-1);
}

.bs-body {
  flex: 1;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
  padding: 14px 16px;
}

.bs-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.bs-card {
  padding: 14px 16px;
  border-radius: 14px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg-soft);
}

.bs-card-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
}

.bs-card-badges {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.bs-kind {
  font-size: 11px;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 6px;
}

.bs-kind.is-vocab {
  background: var(--vp-c-brand-soft);
  color: var(--vp-c-brand-1);
}

.bs-kind.is-sentence {
  background: var(--vp-c-tip-soft);
  color: var(--vp-c-tip-1);
}

.bs-kind.is-note {
  background: var(--vp-c-bg);
  border: 1px solid var(--vp-c-divider);
  color: var(--vp-c-text-2);
}

.bs-pos {
  font-size: 12px;
  font-weight: 700;
  font-style: italic;
  color: var(--vp-c-text-2);
}

.bs-card-actions {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.bs-speak,
.bs-jump {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 36px;
  padding: 4px 11px;
  border-radius: 9px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg);
  color: var(--vp-c-text-1);
  font-size: 12.5px;
  font-weight: 600;
  text-decoration: none;
  cursor: pointer;
}

.bs-speak.is-playing {
  background: var(--vp-c-brand-1);
  border-color: var(--vp-c-brand-1);
  color: #ffffff;
}

.bs-jump {
  color: var(--vp-c-brand-1);
  border-color: var(--vp-c-brand-soft);
}

.bs-en {
  margin: 0 0 6px;
  font-family: var(--en-serif-font);
  font-size: 16px;
  line-height: 1.7;
  color: var(--vp-c-text-1);
  overflow-wrap: anywhere;
  word-break: break-word;
}

.bs-en.is-word {
  font-family: var(--vp-font-family-base);
  font-size: 20px;
  font-weight: 800;
  letter-spacing: -0.01em;
}

.bs-zh {
  margin: 0;
  font-size: 15px;
  line-height: 1.72;
  color: var(--vp-c-text-1);
  overflow-wrap: anywhere;
  word-break: break-word;
}

.bs-hit {
  background: var(--study-mark-bg);
  color: var(--study-mark-text);
  border-bottom: 1.5px solid var(--study-mark-border);
  border-radius: 3px;
  padding: 0 2px;
  font-weight: 700;
}

.bs-example {
  margin-top: 10px;
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--vp-c-bg);
  border-left: 3px solid var(--vp-c-brand-1);
}

.bs-example-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11.5px;
  font-weight: 600;
  color: var(--vp-c-text-3);
  margin-bottom: 4px;
}

.bs-ex-speak {
  border: 0;
  background: transparent;
  color: var(--vp-c-brand-1);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  padding: 2px 6px;
}

.bs-example-en {
  margin: 0 0 3px;
  font-family: var(--en-serif-font);
  font-size: 14.5px;
  line-height: 1.65;
  color: var(--vp-c-text-1);
}

.bs-example-zh {
  margin: 0;
  font-size: 13px;
  line-height: 1.6;
  color: var(--vp-c-text-2);
}

.bs-card-foot {
  margin-top: 10px;
  padding-top: 8px;
  border-top: 1px dashed var(--vp-c-divider);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
  color: var(--vp-c-text-3);
}

.bs-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.bs-tag {
  padding: 1px 7px;
  border-radius: 999px;
  background: var(--vp-c-bg);
  border: 1px solid var(--vp-c-divider);
  font-size: 11px;
}

.bs-empty {
  padding: 36px 16px;
  text-align: center;
  color: var(--vp-c-text-2);
  font-size: 14.5px;
}

.bs-empty--err {
  color: var(--study-trap-text);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
}

.bs-err-msg {
  margin: 0;
  max-width: 520px;
  line-height: 1.65;
  word-break: break-word;
}

.bs-retry-btn {
  min-height: 44px;
  padding: 0 18px;
  border-radius: 10px;
  border: 1px solid var(--vp-c-brand-1);
  background: var(--vp-c-brand-1);
  color: #ffffff;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
}

.bs-retry-btn:hover {
  opacity: 0.92;
}

.bs-empty-sub {
  font-size: 13px;
  color: var(--vp-c-text-3);
}

.bs-modal-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 16px;
  border-top: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg-soft);
  font-size: 12px;
  color: var(--vp-c-text-3);
}

.bs-modal-foot code {
  font-family: var(--en-mono-font);
  padding: 1px 5px;
  border-radius: 4px;
  background: var(--vp-c-bg);
  border: 1px solid var(--vp-c-divider);
}

/* ---------- iPhone Safari 与移动端全屏适配 ---------- */

@media (max-width: 768px) {
  .bs-trigger:not(.bs-trigger--inline) {
    height: 44px;
    min-height: 44px;
    padding: 0 12px;
  }

  .bs-backdrop {
    padding: 0;
  }

  .bs-modal {
    max-width: 100%;
    height: 100vh;
    max-height: 100vh;
    height: 100dvh;
    max-height: 100dvh;
    border-radius: 0;
    border: 0;
  }

  .bs-modal-head {
    padding-top: calc(12px + env(safe-area-inset-top, 0px));
  }

  .bs-clear-btn {
    min-width: 44px;
    min-height: 44px;
    margin-right: -8px;
  }

  .bs-tabs {
    flex-wrap: wrap;
    gap: 8px;
  }

  .bs-tabs button {
    min-height: 44px;
    padding: 6px 12px;
  }

  .bs-accent-btn {
    min-height: 44px;
    padding: 6px 12px;
  }

  .bs-quick-row {
    gap: 8px;
  }

  .bs-quick-chip {
    min-height: 44px;
    padding: 6px 14px;
    font-size: 13px;
  }

  .bs-card-actions {
    gap: 8px;
  }

  .bs-speak,
  .bs-jump {
    min-height: 44px;
    padding: 6px 12px;
  }

  .bs-ex-speak {
    min-height: 44px;
    padding: 6px 10px;
  }

  .bs-modal-foot {
    padding-bottom: calc(10px + env(safe-area-inset-bottom, 0px));
  }

  .bs-foot-hint {
    display: none;
  }
}
</style>
