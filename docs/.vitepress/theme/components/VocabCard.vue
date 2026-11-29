<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { withBase } from 'vitepress'
import { fetchJsonWithTimeout, resolveStaticAssetUrl } from '../utils/fetchJson'
import { readJSON, writeJSON } from '../utils/storage'
import {
  applySrsReview,
  formatNextReviewLabel,
  isRecordDue,
  normalizeWordRecord,
  type SrsWordRecord,
  type StoredWordValue,
  type WordStatus
} from '../utils/srs'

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

interface VocabBookMeta {
  id: string
  name: string
  shortName?: string
  category: string
  description?: string
  count: number
  unitSize?: number
  units: number
  path: string
}

interface VocabManifest {
  unitSize?: number
  books: VocabBookMeta[]
}

type StudyMode = 'flashcard' | 'dictation'
type Accent = 'en-US' | 'en-GB'
type FilterMode = 'unit' | 'due' | 'review'

const UNIT_SIZE = 20
const MAX_SPECIAL_SESSION = 50
const LAST_BOOK_KEY = 'english-study-hub:vocab-last-book'

/** 按需加载的内存缓存，切回已打开过的词书无需重复网络请求 */
const bookCache = new Map<string, VocabCardItem[]>()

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

const manifestBooks = ref<VocabBookMeta[]>([])
const activeBookId = ref(props.defaultBook)
/** 使用 shallowRef 避免对数千词条做深度响应式代理，保持 iPhone Safari 顺畅 */
const loadedBookItems = shallowRef<VocabCardItem[]>([])
const activeUnit = ref(1)

const mode = ref<StudyMode>('flashcard')
const accent = ref<Accent>(props.defaultAccent)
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
let activeFetchController: AbortController | null = null
let fetchSeq = 0
const FETCH_TIMEOUT_MS = 10_000

const activeBookMeta = computed<VocabBookMeta | null>(
  () => manifestBooks.value.find((b) => b.id === activeBookId.value) ?? manifestBooks.value[0] ?? null
)

const resolvedStorageKey = computed(() => {
  if (props.storageKey) return `english-study-hub:vocab-card:${props.storageKey}`
  if (isMultiBookMode.value) return `english-study-hub:vocab-card:${activeBookId.value}`
  if (props.src) return `english-study-hub:vocab-card:${props.src}`
  return 'english-study-hub:vocab-card:inline'
})

const allEntries = computed<VocabCardItem[]>(() => {
  if (isInlineMode.value) return props.items ?? []
  return loadedBookItems.value
})

const totalUnits = computed(() => Math.max(1, Math.ceil(allEntries.value.length / UNIT_SIZE)))

const unitOptions = computed(() => {
  const total = allEntries.value.length
  const units = totalUnits.value
  const list: Array<{ unit: number; label: string }> = []
  for (let u = 1; u <= units; u += 1) {
    const start = (u - 1) * UNIT_SIZE + 1
    const end = Math.min(total, u * UNIT_SIZE)
    list.push({ unit: u, label: `Unit ${u}（${start}–${end}）` })
  }
  return list
})

function wordKey(item: VocabCardItem): string {
  return item.word.trim().toLowerCase()
}

function getMeaning(item: VocabCardItem | null): string {
  if (!item) return ''
  return item.zh || item.meaning || ''
}

function getExampleEn(item: VocabCardItem | null): string {
  if (!item) return ''
  return item.exampleEn || item.example || ''
}

function getExampleZh(item: VocabCardItem | null): string {
  if (!item) return ''
  return item.exampleZh || item.exampleCn || ''
}

function getRecord(item: VocabCardItem): SrsWordRecord | null {
  return normalizeWordRecord(statusMap.value[wordKey(item)])
}

function getStatus(item: VocabCardItem): WordStatus | null {
  return getRecord(item)?.status ?? null
}

const bookMasteredCount = computed(() => {
  let count = 0
  for (const item of allEntries.value) {
    if (getStatus(item) === 'mastered') count += 1
  }
  return count
})

const bookReviewCount = computed(() => {
  let count = 0
  for (const item of allEntries.value) {
    if (getStatus(item) === 'review') count += 1
  }
  return count
})

const bookDueCount = computed(() => {
  if (!mounted.value) return 0
  let count = 0
  for (const item of allEntries.value) {
    if (isRecordDue(getRecord(item), nowTs.value)) count += 1
  }
  return count
})

const unitSlice = computed<VocabCardItem[]>(() => {
  if (allEntries.value.length <= UNIT_SIZE) return allEntries.value
  const start = (activeUnit.value - 1) * UNIT_SIZE
  return allEntries.value.slice(start, start + UNIT_SIZE)
})

const deck = computed<VocabCardItem[]>(() => {
  let list: VocabCardItem[]
  if (filterMode.value === 'review') {
    list = allEntries.value.filter((item) => getStatus(item) === 'review').slice(0, MAX_SPECIAL_SESSION)
  } else if (filterMode.value === 'due') {
    list = allEntries.value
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
  }, 2000)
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

function setWordStatus(status: WordStatus): void {
  if (!current.value) return
  const now = Date.now()
  nowTs.value = now
  const key = wordKey(current.value)
  const prev = normalizeWordRecord(statusMap.value[key])
  const { record, intervalDays } = applySrsReview(prev, status === 'mastered', now)

  statusMap.value = { ...statusMap.value, [key]: record }
  persistStatus()
  showToast(
    status === 'mastered'
      ? `已掌握 · ${intervalDays} 天后复习`
      : `已加入生词本`
  )

  if ((filterMode.value === 'review' || filterMode.value === 'due') && status === 'mastered') {
    if (currentIndex.value >= deck.value.length) {
      currentIndex.value = Math.max(0, deck.value.length - 1)
    }
    resetCardInteraction()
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
}

function switchMode(next: StudyMode): void {
  if (mode.value === next) return
  mode.value = next
  resetCardInteraction()
  if (next === 'dictation') {
    nextTick(() => spellInputRef.value?.focus())
  }
}

function setFilter(next: FilterMode): void {
  filterMode.value = next
  currentIndex.value = 0
  resetCardInteraction()
}

function changeUnit(unit: number): void {
  const clamped = Math.max(1, Math.min(totalUnits.value, unit))
  activeUnit.value = clamped
  filterMode.value = 'unit'
  currentIndex.value = 0
  shuffleSeed.value = 0
  resetCardInteraction()
  if (isMultiBookMode.value) {
    writeJSON(`english-study-hub:vocab-last-unit:${activeBookId.value}`, clamped)
  }
}

function shuffleDeck(): void {
  shuffleSeed.value = Date.now()
  currentIndex.value = 0
  resetCardInteraction()
  showToast('已乱序当前单元')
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
  const { record } = applySrsReview(prev, ok, now)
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

async function loadBookFromPath(path: string, forceReload = false): Promise<void> {
  loadError.value = ''
  const normalizedPath = resolveStaticAssetUrl(path)
  if (!forceReload) {
    const cached = bookCache.get(normalizedPath)
    if (cached) {
      loadedBookItems.value = cached
      currentIndex.value = 0
      resetCardInteraction()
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
    const { data, url } = await fetchJsonWithTimeout<unknown>(normalizedPath, {
      timeoutMs: FETCH_TIMEOUT_MS,
      signal: controller?.signal,
      bustCache: forceReload
    })
    if (currentSeq !== fetchSeq) return
    if (!Array.isArray(data)) throw new Error(`词库 JSON 格式无效（路径：${url}）`)
    const valid = data.filter(
      (entry): entry is VocabCardItem =>
        Boolean(entry && typeof entry === 'object' && 'word' in entry && ('zh' in entry || 'meaning' in entry))
    )
    if (!valid.length) throw new Error(`词书内容为空（路径：${url}）`)
    bookCache.set(normalizedPath, valid)
    loadedBookItems.value = valid
    currentIndex.value = 0
    resetCardInteraction()
  } catch (err) {
    if (currentSeq !== fetchSeq) return
    if (err instanceof Error && err.name === 'AbortError') return
    loadError.value =
      err instanceof Error ? err.message : `无法加载词书 ${normalizedPath}（网络异常）`
    loadedBookItems.value = []
  } finally {
    if (currentSeq === fetchSeq) {
      loading.value = false
      if (activeFetchController === controller) {
        activeFetchController = null
      }
    }
  }
}

async function selectBook(
  bookId: string,
  preferredUnit?: number,
  forceReload = false
): Promise<void> {
  const target = manifestBooks.value.find((b) => b.id === bookId) ?? manifestBooks.value[0]
  if (!target) return
  stopAudio()
  activeBookId.value = target.id
  writeJSON(LAST_BOOK_KEY, target.id)
  statusMap.value = readJSON<Record<string, StoredWordValue>>(
    `english-study-hub:vocab-card:${target.id}`,
    {}
  )
  await loadBookFromPath(target.path, forceReload)

  const savedUnit = readJSON<number>(`english-study-hub:vocab-last-unit:${target.id}`, 1)
  const nextUnit = preferredUnit ?? savedUnit
  activeUnit.value = Math.max(1, Math.min(totalUnits.value, nextUnit || 1))
  shuffleSeed.value = 0
}

async function loadManifestAndInit(forceReload = false): Promise<void> {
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

    const params = new URLSearchParams(window.location.search)
    const queryBook = params.get('book')
    const queryUnit = Number(params.get('unit') || '0')
    const queryFilter = params.get('filter')

    const savedBook = readJSON<string>(LAST_BOOK_KEY, props.defaultBook)
    const initialBook =
      (queryBook && manifestBooks.value.some((b) => b.id === queryBook) ? queryBook : null) ||
      (manifestBooks.value.some((b) => b.id === savedBook) ? savedBook : manifestBooks.value[0]!.id)

    await selectBook(initialBook, queryUnit > 0 ? queryUnit : undefined, forceReload)
    if (queryFilter === 'due') filterMode.value = 'due'
    else if (queryFilter === 'review') filterMode.value = 'review'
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
    void loadBookFromPath(props.src, true)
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
      loadBookFromPath(nextSrc)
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

  if (isMultiBookMode.value) {
    loadManifestAndInit()
  } else {
    statusMap.value = readJSON<Record<string, StoredWordValue>>(resolvedStorageKey.value, {})
    const params = new URLSearchParams(window.location.search)
    if (params.get('filter') === 'due') filterMode.value = 'due'
    else if (params.get('filter') === 'review') filterMode.value = 'review'
    if (props.src) loadBookFromPath(props.src)
  }

  window.addEventListener('keydown', onKeydown)
})

onBeforeUnmount(() => {
  stopAudio()
  if (toastTimer) clearTimeout(toastTimer)
  if (activeFetchController) {
    activeFetchController.abort()
    activeFetchController = null
  }
  loading.value = false
  if (typeof window !== 'undefined') {
    window.removeEventListener('keydown', onKeydown)
  }
})
</script>

<template>
  <section class="vc-root" :aria-label="title || activeBookMeta?.name || '背单词'">
    <!-- 顶部极简控制区：词书选择器 + 20 词单元选择器 -->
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

    <!-- 极简模式与筛选栏 -->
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
          本单元 ({{ unitSlice.length }})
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
          @click="accent = accent === 'en-US' ? 'en-GB' : 'en-US'"
        >
          {{ accent === 'en-US' ? '美音' : '英音' }}
        </button>
        <button type="button" class="vc-pill-btn" @click="shuffleDeck">乱序</button>
      </div>
    </div>

    <div v-if="loading" class="vc-state">正在按需加载词书…（超时 10 秒自动中止）</div>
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
          <template v-if="allEntries.length > UNIT_SIZE">
            <span class="vc-meta-sep">·</span>
            全书已掌握 {{ bookMasteredCount }}/{{ allEntries.length }}
          </template>
        </span>
        <span v-if="currentSrsLabel" class="vc-srs-tag" :class="currentStatus === 'mastered' && !isRecordDue(currentRecord, nowTs) ? 'is-ok' : 'is-warn'">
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
  gap: 6px;
}

.vc-select {
  flex: 1;
  min-width: 0;
  min-height: 42px;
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
  width: 40px;
  height: 42px;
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
}

.vc-segmented button {
  min-height: 34px;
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
  gap: 6px;
}

.vc-pill-btn {
  min-height: 36px;
  padding: 4px 11px;
  border-radius: 999px;
  border: 1px solid var(--vp-c-divider);
  background: var(--study-surface-elevated);
  color: var(--vp-c-text-2);
  font-size: 12.5px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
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
  background: var(--vp-c-brand-1);
  transition: width 0.25s ease;
}

.vc-card {
  padding: 24px;
  border-radius: 16px;
  border: 1px solid var(--vp-c-divider);
  background: var(--study-surface-elevated);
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
  min-height: 38px;
  padding: 5px 12px;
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
}

.vc-stage {
  width: 100%;
  min-height: 168px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 20px 12px;
  border: 0;
  border-radius: 12px;
  background: var(--vp-c-bg-soft);
  cursor: pointer;
  text-align: center;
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
  line-height: 1.6 !important;
  color: var(--vp-c-text-1);
}

.vc-example {
  padding: 14px 16px;
  border-radius: 12px;
  background: var(--vp-c-bg-soft);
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
}

.vc-ex-zh {
  margin: 0 !important;
  font-size: 13.5px !important;
  line-height: 1.65 !important;
  color: var(--vp-c-text-2);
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
