<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { withBase } from 'vitepress'
import bundledManifest from '../data/vocab-manifest.generated.json'
import { fetchJsonWithTimeout, resolveStaticAssetUrl } from '../utils/fetchJson'
import { readJSON, writeJSON } from '../utils/storage'
import {
  fetchFullVocabBook,
  fetchVocabShard,
  prefetchVocabShard,
  shardCache,
  type VocabBookMeta,
  type VocabCardItem,
  type VocabManifest
} from '../utils/vocabShards'
import {
  applySrsReview,
  formatNextReviewLabel,
  isRecordDue,
  normalizeWordRecord,
  type SrsWordRecord,
  type StoredWordValue,
  type WordStatus
} from '../utils/srs'

export type { VocabCardItem }

type StudyMode = 'flashcard' | 'dictation'
type Accent = 'en-US' | 'en-GB'
type FilterMode = 'unit' | 'due' | 'review'

const UNIT_SIZE = 20
const DEFAULT_SHARD_UNITS = 5
const MAX_SPECIAL_SESSION = 50
const MAX_TARGETED_SHARDS = 5
const LAST_BOOK_KEY = 'english-study-hub:vocab-last-book'
const AUTO_SPEAK_KEY = 'english-study-hub:vocab-auto-speak'
const MIGRATED_TRAINER_KEY = 'english-study-hub:migrated-trainer-v1'
const LEGACY_NOTEBOOK_KEY = 'english-studio:vocab-trainer:notebook'

const props = withDefaults(
  defineProps<{
    /** 指定单本本地词库 JSON 路径；留空时自动加载 /vocab/manifest.json 开启多词书模式 */
    src?: string
    /** 直接内联传入单词数组 */
    items?: VocabCardItem[]
    /** 可选标题 */
    title?: string
    /** 可选自定义存储键 */
    storageKey?: string
    /** 默认词书 ID（仅多词书模式生效） */
    defaultBook?: string
    /** 默认发音口音 */
    defaultAccent?: Accent
  }>(),
  {
    src: '',
    items: () => [],
    title: '',
    storageKey: '',
    defaultBook: 'cet6-core',
    defaultAccent: 'en-US'
  }
)

const isInlineMode = computed(() => !props.src && (props.items?.length ?? 0) > 0)
const isMultiBookMode = computed(() => !props.src && !isInlineMode.value)

const mounted = ref(false)
const loading = ref(false)
const loadError = ref('')

const manifestBooks = ref<VocabBookMeta[]>((bundledManifest.books ?? []) as VocabBookMeta[])
const activeBookId = ref(props.defaultBook)
/** 使用 shallowRef 避免对数千词条做深度响应式代理，保持 iPhone Safari 顺畅 */
const loadedFullItems = shallowRef<VocabCardItem[]>([])
const loadedBookShards = shallowRef<Map<number, VocabCardItem[]>>(new Map())
const activeUnit = ref(1)

const mode = ref<StudyMode>('flashcard')
const accent = ref<Accent>(props.defaultAccent)
const autoSpeak = ref(false)
const filterMode = ref<FilterMode>('unit')
const flipped = ref(false)
const currentIndex = ref(0)
const shuffleSeed = ref(0)
const nowTs = ref(0)

const statusMap = ref<Record<string, StoredWordValue>>({})

const spellInput = ref('')
const spellSubmitted = ref(false)
const spellPassed = ref(false)
const spellInputRef = ref<HTMLInputElement | null>(null)

const isSpeaking = ref(false)
const speechSupported = ref(false)
const toast = ref('')

let activeAudio: HTMLAudioElement | null = null
let toastTimer: ReturnType<typeof setTimeout> | undefined
let prefetchTimer: ReturnType<typeof setTimeout> | undefined
let activeFetchController: AbortController | null = null
let fetchSeq = 0
const FETCH_TIMEOUT_MS = 10_000

const activeBookMeta = computed<VocabBookMeta | null>(
  () => manifestBooks.value.find((b) => b.id === activeBookId.value) ?? manifestBooks.value[0] ?? null
)

const activeUnitSize = computed(() => activeBookMeta.value?.unitSize || UNIT_SIZE)
const activeShardUnits = computed(() => activeBookMeta.value?.shardUnits || DEFAULT_SHARD_UNITS)

const resolvedStorageKey = computed(() => {
  if (props.storageKey) return `english-study-hub:vocab-card:${props.storageKey}`
  if (isMultiBookMode.value) return `english-study-hub:vocab-card:${activeBookId.value}`
  if (props.src) return `english-study-hub:vocab-card:${props.src}`
  return 'english-study-hub:vocab-card:inline'
})

const allEntries = computed<VocabCardItem[]>(() => {
  if (isInlineMode.value) return props.items ?? []
  return loadedFullItems.value
})

/** 已加载词条的按词键索引（来自全书或当前已缓存分片），供生词本/到期检索 */
const indexedLoadedPool = computed<VocabCardItem[]>(() => {
  if (allEntries.value.length > 0) return allEntries.value
  const merged: VocabCardItem[] = []
  const sortedKeys = Array.from(loadedBookShards.value.keys()).sort((a, b) => a - b)
  for (const k of sortedKeys) {
    const chunk = loadedBookShards.value.get(k)
    if (chunk) merged.push(...chunk)
  }
  return merged
})

const totalEntriesCount = computed(() => {
  if (isInlineMode.value) return props.items?.length ?? 0
  if (isMultiBookMode.value && activeBookMeta.value) return activeBookMeta.value.count
  return allEntries.value.length
})

const totalUnits = computed(() => Math.max(1, Math.ceil(totalEntriesCount.value / activeUnitSize.value)))

const unitOptions = computed(() => {
  const total = totalEntriesCount.value
  const units = totalUnits.value
  const uSize = activeUnitSize.value
  const list: Array<{ unit: number; label: string }> = []
  for (let u = 1; u <= units; u += 1) {
    const start = (u - 1) * uSize + 1
    const end = Math.min(total, u * uSize)
    list.push({ unit: u, label: `Unit ${u}（${start}–${end}）` })
  }
  return list
})

function wordKey(item: VocabCardItem): string {
  return item.word.trim().toLowerCase()
}

function stripLeadingPos(text: string, pos?: string): string {
  const cleanPos = (pos ?? '').trim()
  const cleanText = text.trim()
  if (!cleanPos || !cleanText) return cleanText
  if (cleanText.startsWith(`${cleanPos} `) || (cleanPos.endsWith('.') && cleanText.startsWith(cleanPos))) {
    const rest = cleanText.slice(cleanPos.length).trim()
    if (rest) return rest
  }
  return cleanText
}

function getMeaning(item: VocabCardItem | null): string {
  if (!item) return ''
  return stripLeadingPos(item.zh || item.meaning || '', item.pos)
}

function getExampleEn(item: VocabCardItem | null): string {
  if (!item) return ''
  return item.exampleEn || item.example || ''
}

function getExampleZh(item: VocabCardItem | null): string {
  if (!item) return ''
  return item.exampleZh || item.exampleCn || ''
}

function getRecordByKey(key: string): SrsWordRecord | null {
  return normalizeWordRecord(statusMap.value[key])
}

function getRecord(item: VocabCardItem): SrsWordRecord | null {
  return getRecordByKey(wordKey(item))
}

function getStatus(item: VocabCardItem): WordStatus | null {
  return getRecord(item)?.status ?? null
}

/**
 * 统计口径：多词书模式直接统计 localStorage 记录（无需拉取 1.6MB 全量词书），
 * 单书 / 内联模式则与当前词条集合取交集。
 */
const bookMasteredCount = computed(() => {
  if (isMultiBookMode.value) {
    let count = 0
    for (const raw of Object.values(statusMap.value)) {
      if (normalizeWordRecord(raw)?.status === 'mastered') count += 1
    }
    return count
  }
  let count = 0
  for (const item of allEntries.value) {
    if (getStatus(item) === 'mastered') count += 1
  }
  return count
})

const bookReviewCount = computed(() => {
  if (isMultiBookMode.value) {
    let count = 0
    for (const raw of Object.values(statusMap.value)) {
      if (normalizeWordRecord(raw)?.status === 'review') count += 1
    }
    return count
  }
  let count = 0
  for (const item of allEntries.value) {
    if (getStatus(item) === 'review') count += 1
  }
  return count
})

const bookDueCount = computed(() => {
  if (!mounted.value) return 0
  if (isMultiBookMode.value) {
    let count = 0
    for (const raw of Object.values(statusMap.value)) {
      if (isRecordDue(normalizeWordRecord(raw), nowTs.value)) count += 1
    }
    return count
  }
  let count = 0
  for (const item of allEntries.value) {
    if (isRecordDue(getRecord(item), nowTs.value)) count += 1
  }
  return count
})

const currentShardIndex = computed(() =>
  Math.floor((Math.max(1, activeUnit.value) - 1) / activeShardUnits.value)
)

const unitSlice = computed<VocabCardItem[]>(() => {
  const uSize = activeUnitSize.value
  if (allEntries.value.length > 0) {
    if (allEntries.value.length <= uSize) return allEntries.value
    const start = (activeUnit.value - 1) * uSize
    return allEntries.value.slice(start, start + uSize)
  }
  const shardItems = loadedBookShards.value.get(currentShardIndex.value) ?? []
  if (!shardItems.length) return []
  const localUnit = (Math.max(1, activeUnit.value) - 1) % activeShardUnits.value
  const start = localUnit * uSize
  return shardItems.slice(start, start + uSize)
})

const deck = computed<VocabCardItem[]>(() => {
  let list: VocabCardItem[]
  if (filterMode.value === 'review') {
    list = indexedLoadedPool.value
      .filter((item) => getStatus(item) === 'review')
      .slice(0, MAX_SPECIAL_SESSION)
  } else if (filterMode.value === 'due') {
    list = indexedLoadedPool.value
      .filter((item) => isRecordDue(getRecord(item), nowTs.value))
      .slice(0, MAX_SPECIAL_SESSION)
  } else {
    list = unitSlice.value
  }

  if (!shuffleSeed.value) return list
  const copy = [...list]
  let state = shuffleSeed.value
  const rand = () => {
    state = (state * 1_664_525 + 1_013_904_223) % 4_294_967_296
    return state / 4_294_967_296
  }
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j]!, copy[i]!]
  }
  return copy
})

const unitMasteredCount = computed(() => {
  let count = 0
  for (const item of deck.value) {
    if (getStatus(item) === 'mastered') count += 1
  }
  return count
})

const progressPct = computed(() =>
  deck.value.length ? Math.round(((currentIndex.value + 1) / deck.value.length) * 100) : 0
)

const current = computed<VocabCardItem | null>(() => deck.value[currentIndex.value] ?? null)
const currentRecord = computed<SrsWordRecord | null>(() =>
  current.value ? getRecord(current.value) : null
)
const currentStatus = computed<WordStatus | null>(() => currentRecord.value?.status ?? null)
const currentSrsLabel = computed(() =>
  mounted.value ? formatNextReviewLabel(currentRecord.value, nowTs.value) : ''
)

const normalizedTyped = computed(() => spellInput.value.trim().toLowerCase())
const normalizedAnswer = computed(() => current.value?.word.trim().toLowerCase() ?? '')

const liveMatchState = computed<'idle' | 'typing' | 'exact' | 'mismatch'>(() => {
  const typed = normalizedTyped.value
  const answer = normalizedAnswer.value
  if (!typed) return 'idle'
  if (typed === answer) return 'exact'
  if (answer.startsWith(typed)) return 'typing'
  return 'mismatch'
})

const letterFeedback = computed(() => {
  const answer = current.value?.word ?? ''
  const typed = spellInput.value.trim()
  return Array.from(answer).map((char, idx) => ({
    char,
    ok: (typed[idx] ?? '').toLowerCase() === char.toLowerCase()
  }))
})

function showToast(message: string): void {
  toast.value = message
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    toast.value = ''
  }, 2200)
}

function persistStatus(): void {
  writeJSON(resolvedStorageKey.value, statusMap.value)
}

function resetCardInteraction(): void {
  flipped.value = false
  spellInput.value = ''
  spellSubmitted.value = false
  spellPassed.value = false
}

function maybeAutoSpeak(): void {
  if (!autoSpeak.value || !current.value) return
  nextTick(() => playPronunciation())
}

function setWordStatus(status: WordStatus): void {
  if (!current.value) return
  const now = Date.now()
  nowTs.value = now
  const key = wordKey(current.value)
  const prev = normalizeWordRecord(statusMap.value[key])
  const unitForWord = filterMode.value === 'unit' ? activeUnit.value : undefined
  const { record, intervalDays } = applySrsReview(prev, status === 'mastered', now, unitForWord)

  statusMap.value = { ...statusMap.value, [key]: record }
  persistStatus()
  showToast(
    status === 'mastered'
      ? `已掌握 · ${intervalDays} 天后复习`
      : '已加入生词本'
  )

  if ((filterMode.value === 'review' || filterMode.value === 'due') && status === 'mastered') {
    if (currentIndex.value >= deck.value.length) {
      currentIndex.value = Math.max(0, deck.value.length - 1)
    }
    resetCardInteraction()
    maybeAutoSpeak()
  } else {
    go(1)
  }
}

function go(step: number): void {
  if (!deck.value.length) return
  stopAudio()
  currentIndex.value = (currentIndex.value + step + deck.value.length) % deck.value.length
  resetCardInteraction()
  if (mode.value === 'dictation') {
    nextTick(() => spellInputRef.value?.focus())
  }
  maybeAutoSpeak()
}

function switchMode(next: StudyMode): void {
  if (mode.value === next) return
  mode.value = next
  resetCardInteraction()
  if (next === 'dictation') {
    nextTick(() => spellInputRef.value?.focus())
  }
}

async function setFilter(next: FilterMode): Promise<void> {
  filterMode.value = next
  currentIndex.value = 0
  resetCardInteraction()
  if (next === 'review' || next === 'due') {
    const keys = collectStatusKeys(next)
    await ensureTargetWordsLoaded(keys)
  }
}

async function changeUnit(unit: number): Promise<void> {
  const clamped = Math.max(1, Math.min(totalUnits.value, unit))
  activeUnit.value = clamped
  filterMode.value = 'unit'
  currentIndex.value = 0
  shuffleSeed.value = 0
  resetCardInteraction()
  if (isMultiBookMode.value) {
    writeJSON(`english-study-hub:vocab-last-unit:${activeBookId.value}`, clamped)
    if (activeBookMeta.value && loadedFullItems.value.length === 0) {
      const targetShard = Math.floor((clamped - 1) / activeShardUnits.value)
      await loadShardForBook(activeBookMeta.value, targetShard)
    }
  }
  maybeAutoSpeak()
}

function shuffleDeck(): void {
  shuffleSeed.value = Date.now()
  currentIndex.value = 0
  resetCardInteraction()
  showToast('已乱序当前单元')
}

function toggleAutoSpeak(): void {
  autoSpeak.value = !autoSpeak.value
  writeJSON(AUTO_SPEAK_KEY, autoSpeak.value)
  showToast(autoSpeak.value ? '已开启自动朗读' : '已关闭自动朗读')
  if (autoSpeak.value) {
    playPronunciation()
  } else {
    stopAudio()
  }
}

function checkDictation(): void {
  if (!current.value) return
  if (spellSubmitted.value) {
    go(1)
    return
  }
  const typed = normalizedTyped.value
  if (!typed) {
    spellInputRef.value?.focus()
    return
  }
  const now = Date.now()
  nowTs.value = now
  const key = wordKey(current.value)
  const prev = normalizeWordRecord(statusMap.value[key])

  spellSubmitted.value = true
  const ok = typed === normalizedAnswer.value
  spellPassed.value = ok
  const unitForWord = filterMode.value === 'unit' ? activeUnit.value : undefined
  const { record } = applySrsReview(prev, ok, now, unitForWord)
  statusMap.value = { ...statusMap.value, [key]: record }
  persistStatus()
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
  isSpeaking.value = false
}

function pickLocalAudio(item: VocabCardItem): string {
  if (accent.value === 'en-GB' && item.audioUk) return item.audioUk
  if (accent.value === 'en-US' && item.audioUs) return item.audioUs
  return item.audio || item.audioUs || item.audioUk || ''
}

function speakWithTTS(text: string): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    isSpeaking.value = false
    return
  }
  window.speechSynthesis.cancel()
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.lang = accent.value
  utterance.rate = 0.92
  const voices = window.speechSynthesis.getVoices()
  const exact = voices.find((v) => v.lang.toLowerCase() === accent.value.toLowerCase())
  const fallback = voices.find((v) => v.lang.toLowerCase().startsWith('en'))
  if (exact) utterance.voice = exact
  else if (fallback) utterance.voice = fallback

  isSpeaking.value = true
  utterance.onend = () => {
    isSpeaking.value = false
  }
  utterance.onerror = () => {
    isSpeaking.value = false
  }
  window.speechSynthesis.speak(utterance)
}

function playPronunciation(textOverride?: string): void {
  if (!current.value || typeof window === 'undefined') return
  stopAudio()
  if (textOverride) {
    speakWithTTS(textOverride)
    return
  }
  const localPath = pickLocalAudio(current.value)
  if (localPath) {
    const resolved = localPath.startsWith('http') ? localPath : withBase(localPath)
    const audio = new Audio(resolved)
    activeAudio = audio
    isSpeaking.value = true
    audio.onended = () => {
      isSpeaking.value = false
    }
    audio.onerror = () => {
      activeAudio = null
      speakWithTTS(current.value!.word)
    }
    audio.play().catch(() => {
      activeAudio = null
      speakWithTTS(current.value!.word)
    })
    return
  }
  speakWithTTS(current.value.word)
}

function scheduleNextShardPrefetch(book: VocabBookMeta, shardIdx: number): void {
  if (prefetchTimer) {
    clearTimeout(prefetchTimer)
    prefetchTimer = undefined
  }
  if (!book.shardDir || !book.shards || shardIdx + 1 >= book.shards) return
  prefetchTimer = setTimeout(() => {
    prefetchVocabShard(book.id, shardIdx + 1, book.shardDir!)
  }, 1200)
}

async function loadShardForBook(
  book: VocabBookMeta,
  shardIdx: number,
  forceReload = false
): Promise<void> {
  if (!book.shardDir) {
    await loadFullBookFromPath(book.path, forceReload)
    return
  }

  loadError.value = ''
  const cacheKey = `${book.id}:${shardIdx}`
  if (!forceReload) {
    const cached = shardCache.get(cacheKey)
    if (cached) {
      const nextMap = new Map(loadedBookShards.value)
      nextMap.set(shardIdx, cached)
      loadedBookShards.value = nextMap
      scheduleNextShardPrefetch(book, shardIdx)
      return
    }
  }

  if (activeFetchController) {
    activeFetchController.abort()
    activeFetchController = null
  }
  const currentSeq = ++fetchSeq
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null
  activeFetchController = controller

  loading.value = true
  try {
    const valid = await fetchVocabShard(book.id, shardIdx, book.shardDir, {
      signal: controller?.signal,
      forceReload
    })
    if (currentSeq !== fetchSeq) return
    const nextMap = new Map(loadedBookShards.value)
    nextMap.set(shardIdx, valid)
    loadedBookShards.value = nextMap
    scheduleNextShardPrefetch(book, shardIdx)
  } catch (err) {
    if (currentSeq !== fetchSeq) return
    if (err instanceof Error && err.name === 'AbortError') return
    loadError.value =
      err instanceof Error ? err.message : `无法加载词书分片 ${book.shardDir}/${shardIdx}.json（网络异常）`
  } finally {
    if (currentSeq === fetchSeq) {
      loading.value = false
      if (activeFetchController === controller) {
        activeFetchController = null
      }
    }
  }
}

async function loadFullBookFromPath(path: string, forceReload = false): Promise<void> {
  loadError.value = ''
  if (activeFetchController) {
    activeFetchController.abort()
    activeFetchController = null
  }
  const currentSeq = ++fetchSeq
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null
  activeFetchController = controller

  loading.value = true
  try {
    const valid = await fetchFullVocabBook(path, {
      signal: controller?.signal,
      forceReload
    })
    if (currentSeq !== fetchSeq) return
    loadedFullItems.value = valid
    currentIndex.value = 0
    resetCardInteraction()
  } catch (err) {
    if (currentSeq !== fetchSeq) return
    if (err instanceof Error && err.name === 'AbortError') return
    loadError.value =
      err instanceof Error ? err.message : `无法加载词书 ${resolveStaticAssetUrl(path)}（网络异常）`
    loadedFullItems.value = []
  } finally {
    if (currentSeq === fetchSeq) {
      loading.value = false
      if (activeFetchController === controller) {
        activeFetchController = null
      }
    }
  }
}

function collectStatusKeys(kind: 'review' | 'due'): string[] {
  const keys: string[] = []
  for (const [k, raw] of Object.entries(statusMap.value)) {
    const rec = normalizeWordRecord(raw)
    if (!rec) continue
    if (kind === 'review' && rec.status === 'review') keys.push(k)
    else if (kind === 'due' && isRecordDue(rec, nowTs.value)) keys.push(k)
  }
  return keys
}

async function ensureTargetWordsLoaded(targetKeys: string[]): Promise<void> {
  if (!isMultiBookMode.value || !activeBookMeta.value) return
  if (loadedFullItems.value.length > 0) return
  if (!targetKeys.length) return

  const book = activeBookMeta.value
  const loadedSet = new Set(indexedLoadedPool.value.map(wordKey))
  const missingKeys = targetKeys.filter((k) => !loadedSet.has(k))
  if (!missingKeys.length) return

  if (book.shardDir) {
    const sUnits = book.shardUnits || DEFAULT_SHARD_UNITS
    const shardSet = new Set<number>()
    let hasUnknownUnit = false

    for (const key of missingKeys) {
      const rec = getRecordByKey(key)
      if (!rec?.unit) {
        hasUnknownUnit = true
        break
      }
      shardSet.add(Math.floor((rec.unit - 1) / sUnits))
    }

    if (!hasUnknownUnit && shardSet.size > 0 && shardSet.size <= MAX_TARGETED_SHARDS) {
      const neededShards = Array.from(shardSet).filter((s) => !loadedBookShards.value.has(s))
      if (!neededShards.length) return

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
        const results = await Promise.all(
          neededShards.map(async (s) => ({
            shardIdx: s,
            items: await fetchVocabShard(book.id, s, book.shardDir!, { signal: controller?.signal })
          }))
        )
        if (currentSeq !== fetchSeq) return
        const nextMap = new Map(loadedBookShards.value)
        for (const res of results) {
          nextMap.set(res.shardIdx, res.items)
        }
        loadedBookShards.value = nextMap
        return
      } catch (err) {
        if (currentSeq !== fetchSeq) return
        if (err instanceof Error && err.name === 'AbortError') return
        loadError.value = err instanceof Error ? err.message : '加载复习分片失败，请重试。'
        return
      } finally {
        if (currentSeq === fetchSeq) {
          loading.value = false
          if (activeFetchController === controller) {
            activeFetchController = null
          }
        }
      }
    }
  }

  await loadFullBookFromPath(book.path, false)
}

function focusWordInDeck(targetWord?: string): void {
  if (!targetWord || !deck.value.length) return
  const needle = targetWord.trim().toLowerCase()
  if (!needle) return
  const idx = deck.value.findIndex((item) => wordKey(item) === needle)
  if (idx >= 0) {
    currentIndex.value = idx
    resetCardInteraction()
  }
}

async function selectBook(
  bookId: string,
  preferredUnit?: number,
  forceReload = false,
  targetWord?: string
): Promise<void> {
  const target = manifestBooks.value.find((b) => b.id === bookId) ?? manifestBooks.value[0]
  if (!target) return
  stopAudio()
  if (prefetchTimer) {
    clearTimeout(prefetchTimer)
    prefetchTimer = undefined
  }
  activeBookId.value = target.id
  writeJSON(LAST_BOOK_KEY, target.id)
  statusMap.value = readJSON<Record<string, StoredWordValue>>(
    `english-study-hub:vocab-card:${target.id}`,
    {}
  )

  loadedFullItems.value = []
  loadedBookShards.value = new Map()
  shuffleSeed.value = 0

  const maxUnits = Math.max(1, Math.ceil(target.count / (target.unitSize || UNIT_SIZE)))
  const savedUnit = readJSON<number>(`english-study-hub:vocab-last-unit:${target.id}`, 1)
  const resolvedUnit = Math.max(1, Math.min(maxUnits, (preferredUnit ?? savedUnit) || 1))
  activeUnit.value = resolvedUnit
  currentIndex.value = 0
  resetCardInteraction()

  const neededSpecialKeys =
    filterMode.value === 'due' || filterMode.value === 'review'
      ? collectStatusKeys(filterMode.value)
      : []

  if (target.shardDir) {
    if (filterMode.value === 'unit' || neededSpecialKeys.length === 0) {
      const sUnits = target.shardUnits || DEFAULT_SHARD_UNITS
      const shardIdx = Math.floor((resolvedUnit - 1) / sUnits)
      await loadShardForBook(target, shardIdx, forceReload)
    } else {
      await ensureTargetWordsLoaded(neededSpecialKeys)
    }
  } else {
    await loadFullBookFromPath(target.path, forceReload)
  }

  if (targetWord) {
    focusWordInDeck(targetWord)
  }
}

async function initFromQueryAndSaved(forceReload = false): Promise<void> {
  const params = new URLSearchParams(window.location.search)
  const queryBook = params.get('book')
  const queryUnit = Number(params.get('unit') || '0')
  const queryFilter = params.get('filter')
  const queryWord = params.get('word') || ''

  if (queryFilter === 'due') filterMode.value = 'due'
  else if (queryFilter === 'review') filterMode.value = 'review'

  const savedBook = readJSON<string>(LAST_BOOK_KEY, props.defaultBook)
  const initialBook =
    (queryBook && manifestBooks.value.some((b) => b.id === queryBook) ? queryBook : null) ||
    (manifestBooks.value.some((b) => b.id === savedBook) ? savedBook : manifestBooks.value[0]!.id)

  await selectBook(
    initialBook,
    queryUnit > 0 ? queryUnit : undefined,
    forceReload,
    queryWord || undefined
  )
}

async function loadManifestAndInit(forceReload = false): Promise<void> {
  if (!forceReload && manifestBooks.value.length > 0) {
    await initFromQueryAndSaved(false)
    return
  }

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
    const { data: manifest } = await fetchJsonWithTimeout<VocabManifest>('/vocab/manifest.json', {
      timeoutMs: FETCH_TIMEOUT_MS,
      signal: controller?.signal,
      bustCache: forceReload
    })
    if (currentSeq !== fetchSeq) return
    manifestBooks.value = Array.isArray(manifest.books) ? manifest.books : []
    if (!manifestBooks.value.length) {
      loadError.value = '未找到词书清单，请将 JSON 词书放入 docs/public/vocab/ 后重新构建。'
      return
    }

    await initFromQueryAndSaved(forceReload)
  } catch (err) {
    if (currentSeq !== fetchSeq) return
    if (err instanceof Error && err.name === 'AbortError') return
    loadError.value =
      err instanceof Error ? err.message : '无法加载词书清单（请检查网络或重新构建）'
  } finally {
    if (currentSeq === fetchSeq) {
      loading.value = false
      if (activeFetchController === controller) {
        activeFetchController = null
      }
    }
  }
}

function retryLoad(): void {
  if (isMultiBookMode.value) {
    if (manifestBooks.value.length && activeBookMeta.value) {
      void selectBook(activeBookMeta.value.id, activeUnit.value, true)
    } else {
      void loadManifestAndInit(true)
    }
  } else if (props.src) {
    void loadFullBookFromPath(props.src, true)
  }
}

function migrateLegacyTrainerNotebook(): void {
  if (typeof window === 'undefined') return
  if (readJSON<boolean>(MIGRATED_TRAINER_KEY, false)) return

  const legacy = readJSON<string[]>(LEGACY_NOTEBOOK_KEY, [])
  if (Array.isArray(legacy) && legacy.length > 0) {
    const now = Date.now()
    const buckets: Record<string, string[]> = {
      'cet6-core': [],
      'kaoyan-core': []
    }
    for (const rawKey of legacy) {
      if (typeof rawKey !== 'string') continue
      const colonIdx = rawKey.indexOf(':')
      if (colonIdx <= 0) continue
      const bank = rawKey.slice(0, colonIdx).trim()
      const word = rawKey.slice(colonIdx + 1).trim().toLowerCase()
      if (!word) continue
      const bookId = bank === 'kaoyan' ? 'kaoyan-core' : 'cet6-core'
      buckets[bookId]!.push(word)
    }
    for (const [bookId, wordsList] of Object.entries(buckets)) {
      if (!wordsList.length) continue
      const key = `english-study-hub:vocab-card:${bookId}`
      const map = readJSON<Record<string, StoredWordValue>>(key, {})
      let changed = false
      for (const w of wordsList) {
        if (!map[w]) {
          map[w] = { status: 'review', stage: 0, nextReviewAt: now, reviews: 1, updatedAt: now }
          changed = true
        }
      }
      if (changed) writeJSON(key, map)
    }
  }
  writeJSON(MIGRATED_TRAINER_KEY, true)
}

function downloadTextFile(filename: string, content: string, mime: string): void {
  if (typeof document === 'undefined') return
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function dateStamp(): string {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

async function collectReviewItemsForExport(): Promise<VocabCardItem[]> {
  const keys = collectStatusKeys('review')
  if (!keys.length) return []
  await ensureTargetWordsLoaded(keys)
  const keySet = new Set(keys)
  const found: VocabCardItem[] = []
  const seen = new Set<string>()
  for (const item of indexedLoadedPool.value) {
    const k = wordKey(item)
    if (keySet.has(k) && !seen.has(k)) {
      seen.add(k)
      found.push(item)
    }
  }
  for (const k of keys) {
    if (!seen.has(k)) {
      found.push({ word: k, zh: '（待补充释义）' })
    }
  }
  return found
}

async function exportReviewMarkdown(): Promise<void> {
  const items = await collectReviewItemsForExport()
  if (!items.length) return
  const bookTitle = activeBookMeta.value?.name || props.title || '生词本'
  const cell = (v: string) => (v || '—').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ')
  const lines = [
    `# ${bookTitle} · 生词本（${dateStamp()}）`,
    '',
    `共 ${items.length} 词`,
    '',
    '| 单词 | 音标 | 词性 | 释义 | 例句 |',
    '| --- | --- | --- | --- | --- |',
    ...items.map(
      (it) =>
        `| **${cell(it.word)}** | ${cell(it.phonetic || '')} | ${cell(it.pos || '')} | ${cell(getMeaning(it))} | ${cell(getExampleEn(it))} |`
    )
  ]
  downloadTextFile(
    `vocab-notebook-${activeBookId.value || 'export'}-${dateStamp()}.md`,
    lines.join('\n') + '\n',
    'text/markdown;charset=utf-8'
  )
  showToast(`已导出 ${items.length} 条生词（Markdown）`)
}

async function exportReviewAnkiTxt(): Promise<void> {
  const items = await collectReviewItemsForExport()
  if (!items.length) return
  const clean = (v: string) => (v || '').replace(/\t/g, ' ').replace(/\r?\n/g, ' ').trim()
  const lines = items.map((it) =>
    [
      clean(it.word),
      clean(it.phonetic || ''),
      clean(it.pos || ''),
      clean(getMeaning(it)),
      clean(getExampleEn(it))
    ].join('\t')
  )
  downloadTextFile(
    `vocab-anki-${activeBookId.value || 'export'}-${dateStamp()}.txt`,
    lines.join('\n') + '\n',
    'text/plain;charset=utf-8'
  )
  showToast(`已导出 ${items.length} 条生词（Anki TXT）`)
}

function onVocabJump(event: Event): void {
  const custom = event as CustomEvent<{ book?: string; unit?: number; word?: string }>
  const detail = custom.detail
  if (!detail || !isMultiBookMode.value) return
  if (detail.book && manifestBooks.value.some((b) => b.id === detail.book)) {
    filterMode.value = 'unit'
    void selectBook(detail.book, detail.unit && detail.unit > 0 ? detail.unit : undefined, false, detail.word)
  } else if (detail.word) {
    focusWordInDeck(detail.word)
  }
}

function onKeydown(event: KeyboardEvent): void {
  if (event.ctrlKey || event.metaKey || event.altKey) return
  if (typeof document !== 'undefined' && document.querySelector('.bs-backdrop')) return
  const target = event.target as HTMLElement | null
  if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return
  if (event.key === 'ArrowRight') go(1)
  else if (event.key === 'ArrowLeft') go(-1)
  else if (event.key === ' ' && mode.value === 'flashcard') {
    event.preventDefault()
    flipped.value = !flipped.value
  } else if (event.key === 'p' || event.key === 'P' || event.key === 's' || event.key === 'S') {
    event.preventDefault()
    playPronunciation()
  }
}

watch(
  () => props.src,
  (nextSrc) => {
    if (mounted.value && nextSrc) {
      statusMap.value = readJSON<Record<string, StoredWordValue>>(resolvedStorageKey.value, {})
      loadFullBookFromPath(nextSrc)
    }
  }
)

watch(
  () => deck.value.length,
  (len) => {
    if (currentIndex.value >= len) {
      currentIndex.value = Math.max(0, len - 1)
    }
  }
)

onMounted(() => {
  mounted.value = true
  nowTs.value = Date.now()
  speechSupported.value = 'speechSynthesis' in window
  autoSpeak.value = readJSON<boolean>(AUTO_SPEAK_KEY, false)
  migrateLegacyTrainerNotebook()

  if (isMultiBookMode.value) {
    loadManifestAndInit()
  } else {
    statusMap.value = readJSON<Record<string, StoredWordValue>>(resolvedStorageKey.value, {})
    const params = new URLSearchParams(window.location.search)
    if (params.get('filter') === 'due') filterMode.value = 'due'
    else if (params.get('filter') === 'review') filterMode.value = 'review'
    if (props.src) loadFullBookFromPath(props.src)
  }

  window.addEventListener('keydown', onKeydown)
  window.addEventListener('esh:vocab-jump', onVocabJump)
})

onBeforeUnmount(() => {
  stopAudio()
  if (toastTimer) clearTimeout(toastTimer)
  if (prefetchTimer) clearTimeout(prefetchTimer)
  if (activeFetchController) {
    activeFetchController.abort()
    activeFetchController = null
  }
  loading.value = false
  if (typeof window !== 'undefined') {
    window.removeEventListener('keydown', onKeydown)
    window.removeEventListener('esh:vocab-jump', onVocabJump)
  }
})
</script>

<template>
  <section class="vc-root" :aria-label="title || activeBookMeta?.name || '背单词'">
    <!-- 顶部控制区：词书选择器 + 20 词单元选择器 -->
    <div v-if="isMultiBookMode || totalUnits > 1" class="vc-selectors">
      <label v-if="isMultiBookMode && manifestBooks.length" class="vc-select-field">
        <span class="vc-select-label">词书</span>
        <select
          class="vc-select"
          :value="activeBookId"
          aria-label="选择单词书"
          @change="selectBook(($event.target as HTMLSelectElement).value)"
        >
          <option v-for="book in manifestBooks" :key="book.id" :value="book.id">
            {{ book.name }}（{{ book.count }} 词）
          </option>
        </select>
      </label>

      <div v-if="totalUnits > 1" class="vc-unit-control">
        <button
          type="button"
          class="vc-icon-btn"
          :disabled="activeUnit <= 1"
          aria-label="上一单元"
          @click="changeUnit(activeUnit - 1)"
        >
          ‹
        </button>
        <select
          class="vc-select vc-select--unit"
          :value="activeUnit"
          aria-label="选择学习单元"
          @change="changeUnit(Number(($event.target as HTMLSelectElement).value))"
        >
          <option v-for="opt in unitOptions" :key="opt.unit" :value="opt.unit">
            {{ opt.label }}
          </option>
        </select>
        <button
          type="button"
          class="vc-icon-btn"
          :disabled="activeUnit >= totalUnits"
          aria-label="下一单元"
          @click="changeUnit(activeUnit + 1)"
        >
          ›
        </button>
      </div>
    </div>

    <!-- 模式与筛选工具栏 -->
    <div class="vc-toolbar">
      <div class="vc-segmented" role="tablist" aria-label="练习模式">
        <button
          type="button"
          role="tab"
          :aria-selected="mode === 'flashcard'"
          :class="{ 'is-active': mode === 'flashcard' }"
          @click="switchMode('flashcard')"
        >
          闪卡
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="mode === 'dictation'"
          :class="{ 'is-active': mode === 'dictation' }"
          @click="switchMode('dictation')"
        >
          默写
        </button>
      </div>

      <div class="vc-filters">
        <button
          type="button"
          class="vc-pill-btn"
          :class="{ 'is-active': filterMode === 'unit' }"
          @click="setFilter('unit')"
        >
          本单元 ({{ unitSlice.length || Math.min(activeUnitSize, Math.max(0, totalEntriesCount - (activeUnit - 1) * activeUnitSize)) }})
        </button>
        <button
          type="button"
          class="vc-pill-btn"
          :class="{ 'is-active': filterMode === 'due' }"
          @click="setFilter('due')"
        >
          今日到期 ({{ bookDueCount }})
        </button>
        <button
          type="button"
          class="vc-pill-btn"
          :class="{ 'is-active': filterMode === 'review' }"
          @click="setFilter('review')"
        >
          生词本 ({{ bookReviewCount }})
        </button>
        <button
          type="button"
          class="vc-pill-btn"
          :class="{ 'is-active': autoSpeak }"
          :aria-pressed="autoSpeak"
          @click="toggleAutoSpeak"
        >
          {{ autoSpeak ? '自动朗读 开' : '自动朗读' }}
        </button>
        <button
          type="button"
          class="vc-pill-btn"
          @click="accent = accent === 'en-US' ? 'en-GB' : 'en-US'"
        >
          {{ accent === 'en-US' ? '美音' : '英音' }}
        </button>
        <button type="button" class="vc-pill-btn" @click="shuffleDeck">乱序</button>
      </div>
    </div>

    <div v-if="loading" class="vc-card vc-skeleton" aria-busy="true" aria-label="正在加载分片词库">
      <div class="vc-skel-top">
        <span class="vc-skel-pill" />
        <span class="vc-skel-pill vc-skel-pill--sm" />
      </div>
      <div class="vc-skel-stage">
        <span class="vc-skel-word" />
        <span class="vc-skel-phonetic" />
        <span class="vc-skel-tip">正在按需加载 100 词超轻分片…</span>
      </div>
    </div>
    <div v-else-if="loadError" class="vc-state vc-state--err" role="alert">
      <p>{{ loadError }}</p>
      <button type="button" class="vc-btn vc-btn--primary" @click="retryLoad">
        ↻ 重试加载
      </button>
    </div>

    <div v-else-if="!deck.length" class="vc-state">
      <p v-if="filterMode === 'due'">本词书今日到期的词已全部复习完毕。</p>
      <p v-else-if="filterMode === 'review'">本词书生词本为空。</p>
      <p v-else>当前词书暂无词条。</p>
      <button v-if="filterMode !== 'unit'" type="button" class="vc-btn vc-btn--primary" @click="setFilter('unit')">
        回到当前单元
      </button>
    </div>

    <template v-else-if="current">
      <!-- 轻进度条 -->
      <div class="vc-meta-row">
        <span class="vc-meta-text">
          {{ currentIndex + 1 }} / {{ deck.length }}
          <span class="vc-meta-sep">·</span>
          本组已掌握 {{ unitMasteredCount }}
          <template v-if="totalEntriesCount > activeUnitSize">
            <span class="vc-meta-sep">·</span>
            全书已掌握 {{ bookMasteredCount }}/{{ totalEntriesCount }}
          </template>
        </span>
        <span
          v-if="currentSrsLabel"
          class="vc-srs-tag"
          :class="currentStatus === 'mastered' && !isRecordDue(currentRecord, nowTs) ? 'is-ok' : 'is-warn'"
        >
          {{ currentSrsLabel }}
        </span>
      </div>

      <div class="vc-progress-track" role="progressbar" :aria-valuenow="progressPct" aria-valuemin="0" aria-valuemax="100">
        <span class="vc-progress-fill" :style="{ width: `${progressPct}%` }" />
      </div>

      <!-- 模式一：闪卡 -->
      <div v-if="mode === 'flashcard'" class="vc-card">
        <div class="vc-card-head">
          <span v-if="current.pos" class="vc-pos">{{ current.pos }}</span>
          <span v-else />
          <button
            type="button"
            class="vc-speak"
            :class="{ 'is-playing': isSpeaking }"
            :disabled="!mounted || (!speechSupported && !pickLocalAudio(current))"
            @click="playPronunciation()"
          >
            🔊 发音
          </button>
        </div>

        <button
          type="button"
          class="vc-stage"
          :aria-expanded="flipped"
          @click="flipped = !flipped"
        >
          <span class="vc-word">{{ current.word }}</span>
          <span v-if="current.phonetic" class="en-phonetic">{{ current.phonetic }}</span>
          <span class="vc-hint">{{ flipped ? '点击收起释义' : '点击或按空格查看释义' }}</span>
        </button>

        <div v-if="flipped" class="vc-reveal">
          <p class="vc-meaning">{{ getMeaning(current) }}</p>
          <div v-if="getExampleEn(current)" class="vc-example">
            <div class="vc-example-top">
              <span>例句</span>
              <button type="button" class="vc-link-btn" @click="playPronunciation(getExampleEn(current))">
                🔊 朗读
              </button>
            </div>
            <p class="vc-ex-en">{{ getExampleEn(current) }}</p>
            <p v-if="getExampleZh(current)" class="vc-ex-zh">{{ getExampleZh(current) }}</p>
          </div>
        </div>
      </div>

      <!-- 模式二：默写 -->
      <div v-else class="vc-card">
        <div class="vc-card-head">
          <span class="vc-meta-inline">
            <span v-if="current.pos" class="vc-pos">{{ current.pos }}</span>
            <span v-if="current.phonetic" class="en-phonetic">{{ current.phonetic }}</span>
          </span>
          <button
            type="button"
            class="vc-speak"
            :class="{ 'is-playing': isSpeaking }"
            :disabled="!mounted || (!speechSupported && !pickLocalAudio(current))"
            @click="playPronunciation()"
          >
            🔊 听音
          </button>
        </div>

        <p class="vc-dict-zh">{{ getMeaning(current) }}</p>

        <form class="vc-spell-form" @submit.prevent="checkDictation">
          <input
            ref="spellInputRef"
            v-model="spellInput"
            type="text"
            class="vc-spell-input"
            :class="`is-${spellSubmitted ? (spellPassed ? 'exact' : 'mismatch') : liveMatchState}`"
            placeholder="输入英文拼写，回车校验…"
            autocomplete="off"
            autocorrect="off"
            autocapitalize="off"
            spellcheck="false"
            @input="spellSubmitted = false"
          />
          <button type="submit" class="vc-btn vc-btn--primary">
            {{ spellSubmitted ? '下一个 →' : '校验' }}
          </button>
        </form>

        <div v-if="spellSubmitted" class="vc-spell-feedback" :class="spellPassed ? 'is-ok' : 'is-warn'">
          <div class="vc-letters">
            <span
              v-for="(item, idx) in letterFeedback"
              :key="idx"
              class="vc-letter"
              :class="item.ok ? 'is-ok' : 'is-miss'"
            >
              {{ item.char }}
            </span>
          </div>
          <p v-if="getExampleEn(current)" class="vc-ex-en">{{ getExampleEn(current) }}</p>
          <p v-if="getExampleZh(current)" class="vc-ex-zh">{{ getExampleZh(current) }}</p>
        </div>
      </div>

      <!-- 底部操作栏 -->
      <footer class="vc-footer">
        <div class="vc-btn-group">
          <button type="button" class="vc-btn" @click="go(-1)">← 上一个</button>
          <button type="button" class="vc-btn" @click="go(1)">下一个 →</button>
        </div>
        <div class="vc-btn-group">
          <button type="button" class="vc-btn vc-btn--warn" @click="setWordStatus('review')">
            不认识 · 加生词
          </button>
          <button type="button" class="vc-btn vc-btn--ok" @click="setWordStatus('mastered')">
            已掌握
          </button>
        </div>
      </footer>

      <div v-if="bookReviewCount > 0" class="vc-export-bar">
        <span class="vc-export-label">生词本导出（{{ bookReviewCount }} 词）</span>
        <div class="vc-export-btns">
          <button type="button" class="vc-pill-btn" @click="exportReviewMarkdown">
            导出 Markdown
          </button>
          <button type="button" class="vc-pill-btn" @click="exportReviewAnkiTxt">
            导出 Anki TXT
          </button>
        </div>
      </div>

      <p class="vc-shortcut-hint" aria-hidden="true">
        快捷键：<code>Space</code> 翻卡 · <code>← / →</code> 切词 · <code>P</code> 朗读
      </p>
    </template>

    <p v-if="toast" class="vc-toast" role="status">{{ toast }}</p>
  </section>
</template>

<style scoped>
.vc-root {
  margin: 20px 0 32px;
}

.vc-selectors {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin-bottom: 14px;
}

.vc-select-field {
  flex: 1 1 240px;
  display: flex;
  align-items: center;
  gap: 8px;
}

.vc-select-label {
  font-size: 13px;
  font-weight: 600;
  color: var(--vp-c-text-3);
  white-space: nowrap;
}

.vc-unit-control {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.vc-select {
  flex: 1;
  min-width: 0;
  min-height: 44px;
  padding: 6px 12px;
  border-radius: 10px;
  border: 1px solid var(--vp-c-divider);
  background: var(--study-surface-elevated);
  color: var(--vp-c-text-1);
  font-size: 14px;
  font-weight: 600;
  outline: none;
  cursor: pointer;
}

.vc-select--unit {
  min-width: 158px;
}

.vc-icon-btn {
  width: 44px;
  min-width: 44px;
  height: 44px;
  border-radius: 10px;
  border: 1px solid var(--vp-c-divider);
  background: var(--study-surface-elevated);
  color: var(--vp-c-text-1);
  font-size: 18px;
  cursor: pointer;
}

.vc-icon-btn:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

.vc-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 16px;
}

.vc-segmented {
  display: inline-flex;
  padding: 3px;
  border-radius: 10px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg-soft);
  gap: 4px;
}

.vc-segmented button {
  min-height: 36px;
  padding: 4px 14px;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: var(--vp-c-text-2);
  font-size: 13.5px;
  font-weight: 600;
  cursor: pointer;
}

.vc-segmented button.is-active {
  background: var(--study-surface-elevated);
  color: var(--vp-c-text-1);
  box-shadow: var(--study-shadow-sm);
}

.vc-filters {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.vc-pill-btn {
  min-height: 38px;
  padding: 4px 12px;
  border-radius: 999px;
  border: 1px solid var(--vp-c-divider);
  background: var(--study-surface-elevated);
  color: var(--vp-c-text-2);
  font-size: 12.5px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  transition: border-color 0.18s ease, color 0.18s ease, background-color 0.18s ease;
}

.vc-pill-btn:hover {
  border-color: var(--vp-c-brand-1);
}

.vc-pill-btn.is-active {
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-soft);
  font-weight: 600;
}

.vc-meta-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 8px;
  font-size: 12.5px;
  color: var(--vp-c-text-3);
  font-variant-numeric: tabular-nums;
}

.vc-meta-sep {
  margin: 0 5px;
}

.vc-srs-tag {
  font-size: 11.5px;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: 999px;
  white-space: nowrap;
  flex-shrink: 0;
}

.vc-srs-tag.is-ok {
  background: var(--study-ok-bg);
  color: var(--study-ok-text);
}

.vc-srs-tag.is-warn {
  background: var(--study-mark-bg);
  color: var(--study-mark-text);
}

.vc-progress-track {
  height: 4px;
  border-radius: 999px;
  background: var(--vp-c-divider);
  overflow: hidden;
  margin-bottom: 16px;
}

.vc-progress-fill {
  display: block;
  height: 100%;
  background: var(--study-gradient-ocean);
  transition: width 0.25s ease;
}

.vc-card {
  padding: 24px;
  border-radius: 18px;
  border: 1px solid var(--vp-c-divider);
  background: var(--study-surface-elevated);
  box-shadow: var(--study-shadow-sm);
}

.vc-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 14px;
}

.vc-meta-inline {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.vc-pos {
  font-size: 12.5px;
  font-weight: 600;
  font-style: italic;
  color: var(--vp-c-text-2);
  background: var(--vp-c-bg-soft);
  padding: 2px 8px;
  border-radius: 6px;
}

.vc-speak {
  min-height: 40px;
  padding: 5px 13px;
  border-radius: 999px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-1);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.vc-speak.is-playing {
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-soft);
}

.vc-stage {
  width: 100%;
  min-height: 174px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 22px 14px;
  border: 1px solid transparent;
  border-radius: 14px;
  background: var(--vp-c-bg-soft);
  cursor: pointer;
  text-align: center;
  transition: border-color 0.2s ease, background-color 0.2s ease;
}

.vc-stage:hover {
  border-color: var(--vp-c-brand-soft);
}

.vc-word {
  font-size: clamp(28px, 5vw, 38px);
  font-weight: 700;
  letter-spacing: -0.02em;
  color: var(--vp-c-text-1);
  line-height: 1.2;
  max-width: 100%;
  overflow-wrap: anywhere;
  word-break: break-word;
}

.vc-hint {
  margin-top: 4px;
  font-size: 12.5px;
  color: var(--vp-c-text-3);
}

.vc-reveal {
  margin-top: 20px;
  padding-top: 18px;
  border-top: 1px solid var(--vp-c-divider);
}

.vc-meaning {
  margin: 0 0 14px !important;
  font-size: 18px !important;
  font-weight: 600;
  line-height: 1.65 !important;
  color: var(--vp-c-text-1);
  overflow-wrap: anywhere;
}

.vc-example {
  padding: 14px 16px;
  border-radius: 12px;
  background: var(--vp-c-bg-soft);
  border-left: 3px solid var(--vp-c-brand-1);
}

.vc-example-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
  color: var(--vp-c-text-3);
  margin-bottom: 6px;
}

.vc-link-btn {
  border: 0;
  background: transparent;
  color: var(--vp-c-brand-1);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
}

.vc-ex-en {
  margin: 0 0 4px !important;
  font-family: var(--en-serif-font);
  font-size: 16px !important;
  line-height: 1.72 !important;
  color: var(--vp-c-text-1);
  overflow-wrap: anywhere;
}

.vc-ex-zh {
  margin: 0 !important;
  font-size: 13.5px !important;
  line-height: 1.65 !important;
  color: var(--vp-c-text-2);
  overflow-wrap: anywhere;
}

.vc-dict-zh {
  margin: 10px 0 18px !important;
  font-size: 19px !important;
  font-weight: 600;
  line-height: 1.6 !important;
  color: var(--vp-c-text-1);
}

.vc-spell-form {
  display: flex;
  gap: 10px;
}

.vc-spell-input {
  flex: 1;
  min-width: 0;
  min-height: 46px;
  padding: 10px 14px;
  border-radius: 10px;
  border: 1.5px solid var(--vp-c-divider);
  background: var(--vp-c-bg);
  color: var(--vp-c-text-1);
  font-family: var(--en-mono-font);
  font-size: 17px;
  outline: none;
}

.vc-spell-input:focus {
  border-color: var(--vp-c-brand-1);
}

.vc-spell-input.is-exact {
  border-color: var(--study-ok-border);
  background: var(--study-ok-bg);
}

.vc-spell-input.is-mismatch {
  border-color: var(--study-trap-border);
  background: var(--study-trap-bg);
}

.vc-spell-feedback {
  margin-top: 14px;
  padding: 14px;
  border-radius: 12px;
  background: var(--vp-c-bg-soft);
}

.vc-letters {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-bottom: 10px;
}

.vc-letter {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 24px;
  height: 30px;
  padding: 0 5px;
  border-radius: 6px;
  font-family: var(--en-mono-font);
  font-size: 15px;
  font-weight: 700;
}

.vc-letter.is-ok {
  background: var(--study-ok-bg);
  color: var(--study-ok-text);
}

.vc-letter.is-miss {
  background: var(--study-trap-bg);
  color: var(--study-trap-text);
}

.vc-footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-top: 16px;
}

.vc-btn-group {
  display: flex;
  gap: 8px;
}

.vc-btn {
  min-height: 44px;
  padding: 8px 16px;
  border-radius: 10px;
  border: 1px solid var(--vp-c-divider);
  background: var(--study-surface-elevated);
  color: var(--vp-c-text-1);
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  transition: border-color 0.18s ease, transform 0.14s ease;
}

.vc-btn:active {
  transform: scale(0.98);
}

.vc-btn:hover {
  border-color: var(--vp-c-brand-1);
}

.vc-btn--primary {
  background: var(--vp-c-brand-1);
  border-color: var(--vp-c-brand-1);
  color: #ffffff;
}

.vc-btn--ok {
  background: var(--study-ok-bg);
  border-color: var(--study-ok-border);
  color: var(--study-ok-text);
}

.vc-btn--warn {
  background: var(--study-mark-bg);
  border-color: var(--study-mark-border);
  color: var(--study-mark-text);
}

.vc-export-bar {
  margin-top: 14px;
  padding: 12px 14px;
  border-radius: 12px;
  border: 1px dashed var(--vp-c-divider);
  background: var(--vp-c-bg-soft);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.vc-export-label {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--vp-c-text-2);
}

.vc-export-btns {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.vc-state {
  padding: 36px 16px;
  text-align: center;
  color: var(--vp-c-text-2);
  border-radius: 14px;
  border: 1px dashed var(--vp-c-divider);
}

.vc-state--err {
  color: var(--study-trap-text);
}

.vc-skeleton {
  min-height: 292px;
  display: flex;
  flex-direction: column;
}

.vc-skel-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 14px;
}

.vc-skel-pill,
.vc-skel-word,
.vc-skel-phonetic {
  display: inline-block;
  border-radius: 999px;
  background: linear-gradient(90deg, var(--vp-c-bg-soft) 25%, var(--vp-c-divider) 50%, var(--vp-c-bg-soft) 75%);
  background-size: 200% 100%;
  animation: vcShimmer 1.4s infinite linear;
}

.vc-skel-pill {
  width: 54px;
  height: 24px;
}

.vc-skel-pill--sm {
  width: 72px;
  height: 36px;
}

.vc-skel-stage {
  flex: 1;
  min-height: 174px;
  border-radius: 14px;
  background: var(--vp-c-bg-soft);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 22px 14px;
}

.vc-skel-word {
  width: 180px;
  height: 36px;
  border-radius: 10px;
}

.vc-skel-phonetic {
  width: 112px;
  height: 18px;
}

.vc-skel-tip {
  font-size: 12.5px;
  color: var(--vp-c-text-3);
}

@keyframes vcShimmer {
  0% {
    background-position: 200% 0;
  }
  100% {
    background-position: -200% 0;
  }
}

.vc-toast {
  margin: 12px 0 0 !important;
  text-align: center;
  font-size: 13px !important;
  color: var(--vp-c-text-3);
}

.vc-shortcut-hint {
  margin: 12px 0 0 !important;
  text-align: center;
  font-size: 12px !important;
  color: var(--vp-c-text-3);
}

.vc-shortcut-hint code {
  font-family: var(--en-mono-font);
  font-size: 11.5px;
  padding: 1px 5px;
  border-radius: 4px;
  background: var(--vp-c-bg-soft);
  border: 1px solid var(--vp-c-divider);
}

@media (max-width: 768px) {
  .vc-select {
    font-size: 16px;
    min-height: 44px;
  }

  .vc-spell-input {
    font-size: 16px;
    min-height: 46px;
  }

  .vc-icon-btn {
    width: 44px;
    min-width: 44px;
    height: 44px;
  }

  .vc-segmented button {
    min-height: 44px;
    padding: 6px 16px;
  }

  .vc-filters {
    gap: 8px;
  }

  .vc-pill-btn {
    min-height: 44px;
    padding: 6px 14px;
    font-size: 13px;
  }

  .vc-speak {
    min-height: 44px;
    padding: 6px 14px;
  }

  .vc-link-btn {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    padding: 6px 10px;
  }

  .vc-shortcut-hint {
    display: none;
  }
}

@media (max-width: 640px) {
  .vc-card {
    padding: 18px 16px;
  }

  .vc-unit-control {
    width: 100%;
  }

  .vc-spell-form {
    flex-direction: column;
  }

  .vc-footer {
    flex-direction: column;
    align-items: stretch;
  }

  .vc-btn-group {
    display: grid;
    grid-template-columns: 1fr 1fr;
  }
}
</style>
