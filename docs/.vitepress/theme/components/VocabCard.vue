<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { withBase } from 'vitepress'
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
  meaning: string
  example?: string
  exampleZh?: string
  exampleCn?: string
  /** 本地音频相对路径（位于 docs/public/ 下，例如 /audio/words/sustainable.mp3） */
  audio?: string
  audioUs?: string
  audioUk?: string
  tags?: string[]
}

type StudyMode = 'flashcard' | 'dictation'
type Accent = 'en-US' | 'en-GB'
type FilterMode = 'all' | 'due' | 'review'

const props = withDefaults(
  defineProps<{
    /** 本地 public/ 下的词库 JSON 路径，例如 /vocab/cet6-core.json */
    src?: string
    /** 直接内联传入的单词数组（若与 src 同时存在，优先使用 src 加载结果） */
    items?: VocabCardItem[]
    /** 卡片标题 */
    title?: string
    /** localStorage 持久化隔离键 */
    storageKey?: string
    /** 默认发音口音 */
    defaultAccent?: Accent
  }>(),
  {
    src: '',
    items: () => [],
    title: '单词记忆与听写卡片',
    storageKey: '',
    defaultAccent: 'en-US'
  }
)

const mounted = ref(false)
const loading = ref(false)
const loadError = ref('')
const loadedItems = ref<VocabCardItem[]>([])

const mode = ref<StudyMode>('flashcard')
const accent = ref<Accent>(props.defaultAccent)
const filterMode = ref<FilterMode>('all')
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
const audioSourceTag = ref('')
const toast = ref('')

let activeAudio: HTMLAudioElement | null = null
let toastTimer: ReturnType<typeof setTimeout> | undefined

const resolvedStorageKey = computed(() => {
  const scope = props.storageKey || props.src || 'inline'
  return `english-study-hub:vocab-card:${scope}`
})

const rawEntries = computed<VocabCardItem[]>(() => {
  if (props.src && loadedItems.value.length > 0) return loadedItems.value
  return props.items ?? []
})

function wordKey(item: VocabCardItem): string {
  return item.word.trim().toLowerCase()
}

function getRecord(item: VocabCardItem): SrsWordRecord | null {
  return normalizeWordRecord(statusMap.value[wordKey(item)])
}

function getStatus(item: VocabCardItem): WordStatus | null {
  return getRecord(item)?.status ?? null
}

const masteredCount = computed(
  () => rawEntries.value.filter((item) => getStatus(item) === 'mastered').length
)
const reviewCount = computed(
  () => rawEntries.value.filter((item) => getStatus(item) === 'review').length
)
const dueCount = computed(() =>
  mounted.value
    ? rawEntries.value.filter((item) => isRecordDue(getRecord(item), nowTs.value)).length
    : 0
)
const masteryPercent = computed(() =>
  rawEntries.value.length ? Math.round((masteredCount.value / rawEntries.value.length) * 100) : 0
)

const deck = computed<VocabCardItem[]>(() => {
  let list = rawEntries.value
  if (filterMode.value === 'review') {
    list = list.filter((item) => getStatus(item) === 'review')
  } else if (filterMode.value === 'due') {
    list = list.filter((item) => isRecordDue(getRecord(item), nowTs.value))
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

const current = computed<VocabCardItem | null>(() => deck.value[currentIndex.value] ?? null)
const currentRecord = computed<SrsWordRecord | null>(() =>
  current.value ? getRecord(current.value) : null
)
const currentStatus = computed<WordStatus | null>(() => currentRecord.value?.status ?? null)
const currentSrsLabel = computed(() =>
  mounted.value ? formatNextReviewLabel(currentRecord.value, nowTs.value) : ''
)
const currentExampleZh = computed(
  () => current.value?.exampleZh || current.value?.exampleCn || ''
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
  return Array.from(answer).map((char, idx) => {
    const inputChar = typed[idx] ?? ''
    return {
      char,
      ok: inputChar.toLowerCase() === char.toLowerCase()
    }
  })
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
      ? `已掌握「${current.value.word}」，艾宾浩斯排期：${intervalDays} 天后复习`
      : `已将「${current.value.word}」加入今日待复习（重置为 Lv.0）`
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

function resetCardInteraction(): void {
  flipped.value = false
  spellInput.value = ''
  spellSubmitted.value = false
  spellPassed.value = false
  audioSourceTag.value = ''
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

function setFilterMode(next: FilterMode): void {
  filterMode.value = filterMode.value === next ? 'all' : next
  currentIndex.value = 0
  resetCardInteraction()
}

function shuffleDeck(): void {
  shuffleSeed.value = Date.now()
  currentIndex.value = 0
  resetCardInteraction()
  showToast('已打乱当前词卡顺序')
}

function resetProgress(): void {
  statusMap.value = {}
  persistStatus()
  filterMode.value = 'all'
  currentIndex.value = 0
  resetCardInteraction()
  showToast('已清空本词表记忆记录')
}

function checkDictation(): void {
  if (!current.value) return
  if (spellSubmitted.value) {
    go(1)
    return
  }

  const typed = normalizedTyped.value
  if (!typed) {
    showToast('请先输入单词拼写，或点击朗读听音')
    spellInputRef.value?.focus()
    return
  }

  const now = Date.now()
  nowTs.value = now
  const key = wordKey(current.value)
  const prev = normalizeWordRecord(statusMap.value[key])

  spellSubmitted.value = true
  if (typed === normalizedAnswer.value) {
    spellPassed.value = true
    const { record } = applySrsReview(prev, true, now)
    statusMap.value = { ...statusMap.value, [key]: record }
    persistStatus()
  } else {
    spellPassed.value = false
    const { record } = applySrsReview(prev, false, now)
    statusMap.value = { ...statusMap.value, [key]: record }
    persistStatus()
  }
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
    showToast('当前浏览器不支持语音朗读')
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

  audioSourceTag.value = accent.value === 'en-GB' ? '英音 TTS' : '美音 TTS'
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

  // 例句直接走 TTS；单词优先本地音频，失败自动降级 TTS
  if (textOverride) {
    speakWithTTS(textOverride)
    return
  }

  const localPath = pickLocalAudio(current.value)
  if (localPath) {
    const resolved = localPath.startsWith('http') ? localPath : withBase(localPath)
    const audio = new Audio(resolved)
    activeAudio = audio
    audioSourceTag.value = '本地音频'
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

async function fetchJsonBank(): Promise<void> {
  if (!props.src) return
  loading.value = true
  loadError.value = ''
  try {
    const res = await fetch(withBase(props.src))
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const data = (await res.json()) as unknown
    if (!Array.isArray(data)) throw new Error('词库 JSON 根节点必须是数组')
    loadedItems.value = data.filter(
      (entry): entry is VocabCardItem =>
        Boolean(entry && typeof entry === 'object' && 'word' in entry && 'meaning' in entry)
    )
    currentIndex.value = 0
  } catch (err) {
    loadError.value = `无法加载本地词库 ${props.src}（${err instanceof Error ? err.message : '未知错误'}）`
  } finally {
    loading.value = false
  }
}

function onKeydown(event: KeyboardEvent): void {
  const target = event.target as HTMLElement | null
  if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return
  if (event.key === 'ArrowRight') {
    go(1)
  } else if (event.key === 'ArrowLeft') {
    go(-1)
  } else if (event.key === ' ' && mode.value === 'flashcard') {
    event.preventDefault()
    flipped.value = !flipped.value
  }
}

watch(
  () => props.src,
  () => {
    if (mounted.value && props.src) {
      statusMap.value = readJSON<Record<string, StoredWordValue>>(resolvedStorageKey.value, {})
      fetchJsonBank()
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
  statusMap.value = readJSON<Record<string, StoredWordValue>>(resolvedStorageKey.value, {})

  const params = new URLSearchParams(window.location.search)
  if (params.get('filter') === 'due') {
    filterMode.value = 'due'
  } else if (params.get('filter') === 'review') {
    filterMode.value = 'review'
  }

  if (props.src) {
    fetchJsonBank()
  }
  window.addEventListener('keydown', onKeydown)
})

onBeforeUnmount(() => {
  stopAudio()
  if (toastTimer) clearTimeout(toastTimer)
  if (typeof window !== 'undefined') {
    window.removeEventListener('keydown', onKeydown)
  }
})
</script>

<template>
  <section class="vc-shell" :aria-label="title">
    <header class="vc-head">
      <div class="vc-title-wrap">
        <span class="vc-badge">VOCAB CARD</span>
        <h3 class="vc-title">{{ title }}</h3>
      </div>

      <div class="vc-stats" aria-live="polite">
        <span class="vc-pill vc-pill--ok">已掌握 {{ masteredCount }}</span>
        <span class="vc-pill vc-pill--warn">今日到期 {{ dueCount }}</span>
        <span class="vc-pill">共 {{ rawEntries.length }} 词</span>
      </div>
    </header>

    <div class="vc-toolbar">
      <div class="vc-segmented" role="tablist" aria-label="练习模式">
        <button
          type="button"
          role="tab"
          :aria-selected="mode === 'flashcard'"
          :class="{ 'is-active': mode === 'flashcard' }"
          @click="switchMode('flashcard')"
        >
          闪卡翻转
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="mode === 'dictation'"
          :class="{ 'is-active': mode === 'dictation' }"
          @click="switchMode('dictation')"
        >
          拼写默写
        </button>
      </div>

      <div class="vc-actions-mini">
        <button
          type="button"
          class="vc-chip"
          :class="{ 'is-active': accent === 'en-US' }"
          @click="accent = accent === 'en-US' ? 'en-GB' : 'en-US'"
          title="切换英音 / 美音"
        >
          {{ accent === 'en-US' ? '美音 US' : '英音 UK' }}
        </button>

        <button
          type="button"
          class="vc-chip"
          :class="{ 'is-filter-on': filterMode === 'due' }"
          @click="setFilterMode('due')"
        >
          {{ filterMode === 'due' ? '查看全部词' : `今日到期 (${dueCount})` }}
        </button>

        <button
          type="button"
          class="vc-chip"
          :class="{ 'is-filter-on': filterMode === 'review' }"
          @click="setFilterMode('review')"
        >
          {{ filterMode === 'review' ? '退出错词' : `错词 (${reviewCount})` }}
        </button>

        <button type="button" class="vc-chip" @click="shuffleDeck">乱序</button>
        <button
          v-if="masteredCount + reviewCount > 0"
          type="button"
          class="vc-chip vc-chip--ghost"
          @click="resetProgress"
        >
          重置
        </button>
      </div>
    </div>

    <div v-if="loading" class="vc-state">正在加载本地词库…</div>
    <div v-else-if="loadError" class="vc-state vc-state--error">{{ loadError }}</div>

    <div v-else-if="!deck.length" class="vc-state">
      <p v-if="filterMode === 'due'">本词表今日到期复习的单词已经全部清空，干得漂亮！</p>
      <p v-else-if="filterMode === 'review'">当前没有标记为「需复习」的生词或错题！</p>
      <p v-else>当前词库为空，请通过 <code>src</code> 指定本地 JSON 路径或传入 <code>items</code> 数组。</p>
      <button v-if="filterMode !== 'all'" type="button" class="vc-btn vc-btn--primary" @click="filterMode = 'all'">
        返回全部词表
      </button>
    </div>

    <template v-else-if="current">
      <div class="vc-progress-row">
        <span class="vc-counter">第 {{ currentIndex + 1 }} / {{ deck.length }} 词</span>
        <div
          class="vc-progress-track"
          role="progressbar"
          :aria-valuenow="masteryPercent"
          aria-valuemin="0"
          aria-valuemax="100"
          :title="`已掌握 ${masteredCount} / ${rawEntries.length}（${masteryPercent}%）`"
        >
          <span
            class="vc-progress-fill"
            :style="{ width: `${Math.max(masteryPercent, Math.round(((currentIndex + 1) / deck.length) * 100))}%` }"
          />
        </div>
        <span class="vc-mastery-pct">掌握 {{ masteryPercent }}%</span>
        <span v-if="currentSrsLabel" class="vc-status-tag" :class="currentStatus === 'mastered' && !isRecordDue(currentRecord, nowTs) ? 'is-ok' : 'is-warn'">
          {{ currentSrsLabel }}
        </span>
      </div>

      <!-- 模式一：闪卡翻转 -->
      <div v-if="mode === 'flashcard'" class="vc-card" :class="{ 'is-flipped': flipped }">
        <div class="vc-card-top">
          <div class="vc-tags" v-if="current.tags?.length">
            <span v-for="tag in current.tags" :key="tag" class="vc-tag">{{ tag }}</span>
          </div>
          <span v-else />
          <button
            type="button"
            class="vc-speak-btn"
            :class="{ 'is-playing': isSpeaking }"
            :disabled="!mounted || (!speechSupported && !pickLocalAudio(current))"
            @click.stop="playPronunciation()"
          >
            <span aria-hidden="true">🔊</span>
            <span>朗读</span>
            <small v-if="audioSourceTag">{{ audioSourceTag }}</small>
          </button>
        </div>

        <button
          type="button"
          class="vc-flip-area"
          :aria-expanded="flipped"
          @click="flipped = !flipped"
        >
          <span class="vc-word">{{ current.word }}</span>
          <span class="vc-meta-line">
            <span v-if="current.pos" class="vc-pos">{{ current.pos }}</span>
            <span v-if="current.phonetic" class="en-phonetic">{{ current.phonetic }}</span>
          </span>
          <span class="vc-flip-hint">
            {{ flipped ? '点击收起释义' : '点击卡片或按空格键翻转查看释义与例句' }}
          </span>
        </button>

        <div v-if="flipped" class="vc-back">
          <p class="vc-meaning">{{ current.meaning }}</p>
          <div v-if="current.example" class="vc-example">
            <div class="vc-example-head">
              <span>语境例句</span>
              <button
                type="button"
                class="vc-inline-speak"
                @click="playPronunciation(current.example)"
              >
                🔊 读例句
              </button>
            </div>
            <p class="vc-example-en">{{ current.example }}</p>
            <p v-if="currentExampleZh" class="vc-example-zh">{{ currentExampleZh }}</p>
          </div>
        </div>
      </div>

      <!-- 模式二：拼写默写 -->
      <div v-else class="vc-card vc-card--dictation">
        <div class="vc-card-top">
          <span class="vc-meta-line">
            <span v-if="current.pos" class="vc-pos">{{ current.pos }}</span>
            <span v-if="current.phonetic" class="en-phonetic">{{ current.phonetic }}</span>
          </span>
          <button
            type="button"
            class="vc-speak-btn"
            :class="{ 'is-playing': isSpeaking }"
            :disabled="!mounted || (!speechSupported && !pickLocalAudio(current))"
            @click="playPronunciation()"
          >
            <span aria-hidden="true">🔊</span>
            <span>听音拼写</span>
            <small v-if="audioSourceTag">{{ audioSourceTag }}</small>
          </button>
        </div>

        <p class="vc-dictation-meaning">{{ current.meaning }}</p>

        <form class="vc-spell-form" @submit.prevent="checkDictation">
          <input
            ref="spellInputRef"
            v-model="spellInput"
            type="text"
            class="vc-spell-input"
            :class="`is-${spellSubmitted ? (spellPassed ? 'exact' : 'mismatch') : liveMatchState}`"
            placeholder="输入英文拼写，按回车校验…"
            autocomplete="off"
            autocorrect="off"
            autocapitalize="off"
            spellcheck="false"
            @input="spellSubmitted = false"
          />
          <button type="submit" class="vc-btn vc-btn--primary">
            {{ spellSubmitted ? '下一个 →' : '校验拼写' }}
          </button>
        </form>

        <p v-if="!spellSubmitted" class="vc-spell-tip">
          <template v-if="liveMatchState === 'exact'">拼写完全一致，按回车或点击校验确认！</template>
          <template v-else-if="liveMatchState === 'mismatch'">当前字母有偏差，检查一下拼写或听一次发音。</template>
          <template v-else>提示：共 {{ current.word.length }} 个字母，首字母为 {{ current.word[0] }}。</template>
        </p>

        <div v-else class="vc-spell-result" :class="spellPassed ? 'is-ok' : 'is-warn'">
          <p class="vc-spell-verdict">
            {{ spellPassed ? '✔ 拼写正确，已自动记为已掌握！' : '✘ 拼写有误，已自动加入「需复习」列表' }}
          </p>
          <div class="vc-letter-diff" aria-label="正确拼写逐字母对照">
            <span
              v-for="(item, idx) in letterFeedback"
              :key="idx"
              class="vc-letter"
              :class="item.ok ? 'is-ok' : 'is-miss'"
            >
              {{ item.char }}
            </span>
          </div>
          <p v-if="current.example" class="vc-example-en">{{ current.example }}</p>
          <p v-if="currentExampleZh" class="vc-example-zh">{{ currentExampleZh }}</p>
        </div>
      </div>

      <footer class="vc-footer">
        <div class="vc-nav-group">
          <button type="button" class="vc-btn" @click="go(-1)">← 上一个</button>
          <button type="button" class="vc-btn" @click="go(1)">下一个 →</button>
        </div>

        <div class="vc-judge-group">
          <button type="button" class="vc-btn vc-btn--warn" @click="setWordStatus('review')">
            需复习
          </button>
          <button type="button" class="vc-btn vc-btn--ok" @click="setWordStatus('mastered')">
            已掌握
          </button>
        </div>
      </footer>
    </template>

    <p v-if="toast" class="vc-toast" role="status">{{ toast }}</p>
  </section>
</template>

<style scoped>
.vc-shell {
  margin: 24px 0;
  padding: 22px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 18px;
  background: var(--vp-c-bg-soft);
  box-shadow: var(--study-shadow-sm);
}

.vc-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 14px;
}

.vc-title-wrap {
  display: flex;
  align-items: center;
  gap: 10px;
}

.vc-badge {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-soft);
  padding: 3px 8px;
  border-radius: 6px;
}

.vc-title {
  margin: 0 !important;
  font-size: 17px !important;
  line-height: 1.3;
  color: var(--vp-c-text-1);
}

.vc-stats {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.vc-pill {
  font-size: 12px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  padding: 4px 10px;
  border-radius: 999px;
  background: var(--vp-c-bg);
  border: 1px solid var(--vp-c-divider);
  color: var(--vp-c-text-2);
}

.vc-pill--ok {
  background: var(--study-ok-bg);
  border-color: var(--study-ok-border);
  color: var(--study-ok-text);
}

.vc-pill--warn {
  background: var(--study-mark-bg);
  border-color: var(--study-mark-border);
  color: var(--study-mark-text);
}

.vc-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 14px;
}

.vc-segmented {
  display: inline-flex;
  padding: 3px;
  border-radius: 10px;
  background: var(--vp-c-bg);
  border: 1px solid var(--vp-c-divider);
}

.vc-segmented button {
  min-height: 38px;
  padding: 6px 14px;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: var(--vp-c-text-2);
  font-size: 13.5px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.2s, color 0.2s;
}

.vc-segmented button.is-active {
  background: var(--vp-c-brand-1);
  color: #ffffff;
}

.vc-actions-mini {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.vc-chip {
  min-height: 38px;
  padding: 6px 12px;
  border-radius: 9px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg);
  color: var(--vp-c-text-2);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: border-color 0.2s, color 0.2s, background-color 0.2s;
}

.vc-chip:hover {
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-brand-1);
}

.vc-chip.is-filter-on {
  background: var(--study-mark-bg);
  border-color: var(--study-mark-border);
  color: var(--study-mark-text);
}

.vc-chip--ghost {
  color: var(--vp-c-text-3);
}

.vc-progress-row {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 12px;
}

.vc-counter {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--vp-c-text-2);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.vc-progress-track {
  flex: 1;
  height: 6px;
  border-radius: 999px;
  background: var(--vp-c-divider);
  overflow: hidden;
}

.vc-progress-fill {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--study-gradient-ocean);
  transition: width 0.28s ease;
}

.vc-mastery-pct {
  font-size: 12px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: var(--vp-c-brand-1);
  white-space: nowrap;
}

.vc-status-tag {
  font-size: 11.5px;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 6px;
}

.vc-status-tag.is-ok {
  background: var(--study-ok-bg);
  color: var(--study-ok-text);
}

.vc-status-tag.is-warn {
  background: var(--study-mark-bg);
  color: var(--study-mark-text);
}

.vc-card {
  background: var(--study-surface-elevated);
  border: 1px solid var(--vp-c-divider);
  border-radius: 14px;
  padding: 18px 20px;
}

.vc-card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 12px;
}

.vc-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.vc-tag {
  font-size: 11.5px;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-2);
  border: 1px solid var(--vp-c-divider);
}

.vc-speak-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 40px;
  padding: 6px 14px;
  border-radius: 999px;
  border: 1px solid var(--vp-c-brand-soft);
  background: var(--vp-c-brand-soft);
  color: var(--vp-c-brand-1);
  font-size: 13.5px;
  font-weight: 600;
  cursor: pointer;
  transition: transform 0.15s ease, background-color 0.2s;
}

.vc-speak-btn small {
  font-size: 11px;
  opacity: 0.85;
}

.vc-speak-btn:active {
  transform: scale(0.97);
}

.vc-speak-btn.is-playing {
  background: var(--vp-c-brand-1);
  color: #ffffff;
}

.vc-speak-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.vc-flip-area {
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 150px;
  padding: 18px 12px;
  border: 1.5px dashed var(--vp-c-divider);
  border-radius: 12px;
  background: var(--vp-c-bg-soft);
  cursor: pointer;
  text-align: center;
  transition: border-color 0.2s, background-color 0.2s;
}

.vc-flip-area:hover {
  border-color: var(--vp-c-brand-1);
}

.vc-word {
  font-size: clamp(28px, 5vw, 38px);
  font-weight: 800;
  letter-spacing: -0.02em;
  color: var(--vp-c-text-1);
  line-height: 1.2;
}

.vc-meta-line {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.vc-pos {
  font-size: 12.5px;
  font-weight: 700;
  font-style: italic;
  color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-soft);
  padding: 2px 8px;
  border-radius: 6px;
}

.vc-flip-hint {
  margin-top: 4px;
  font-size: 12.5px;
  color: var(--vp-c-text-3);
}

.vc-back {
  margin-top: 16px;
  padding-top: 16px;
  border-top: 1px dashed var(--vp-c-divider);
}

.vc-meaning {
  margin: 0 0 12px !important;
  font-size: 18px !important;
  font-weight: 700;
  color: var(--vp-c-text-1);
}

.vc-example {
  padding: 12px 14px;
  border-radius: 10px;
  background: var(--vp-c-bg-soft);
  border-left: 3px solid var(--vp-c-brand-1);
}

.vc-example-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 6px;
  font-size: 12px;
  font-weight: 600;
  color: var(--vp-c-text-3);
}

.vc-inline-speak {
  border: 0;
  background: transparent;
  color: var(--vp-c-brand-1);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  padding: 4px 6px;
}

.vc-example-en {
  margin: 0 0 4px !important;
  font-family: var(--en-serif-font);
  font-size: 16px !important;
  line-height: 1.72 !important;
  color: var(--vp-c-text-1);
}

.vc-example-zh {
  margin: 0 !important;
  font-size: 13.5px !important;
  line-height: 1.65 !important;
  color: var(--vp-c-text-2);
}

.vc-dictation-meaning {
  margin: 8px 0 16px !important;
  font-size: 20px !important;
  font-weight: 700;
  color: var(--vp-c-text-1);
  line-height: 1.5 !important;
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
  font-size: 17px;
  font-family: var(--en-mono-font);
  outline: none;
  transition: border-color 0.2s, box-shadow 0.2s;
}

.vc-spell-input:focus {
  border-color: var(--vp-c-brand-1);
  box-shadow: 0 0 0 3px var(--vp-c-brand-soft);
}

.vc-spell-input.is-exact {
  border-color: var(--study-ok-border);
  background: var(--study-ok-bg);
}

.vc-spell-input.is-mismatch {
  border-color: var(--study-trap-border);
  background: var(--study-trap-bg);
}

.vc-spell-tip {
  margin: 10px 0 0 !important;
  font-size: 13px !important;
  color: var(--vp-c-text-3);
}

.vc-spell-result {
  margin-top: 14px;
  padding: 14px;
  border-radius: 12px;
  border: 1px solid var(--vp-c-divider);
}

.vc-spell-result.is-ok {
  background: var(--study-ok-bg);
  border-color: var(--study-ok-border);
}

.vc-spell-result.is-warn {
  background: var(--study-trap-bg);
  border-color: var(--study-trap-border);
}

.vc-spell-verdict {
  margin: 0 0 10px !important;
  font-size: 14px !important;
  font-weight: 700;
}

.vc-letter-diff {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-bottom: 10px;
}

.vc-letter {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 26px;
  height: 32px;
  padding: 0 6px;
  border-radius: 6px;
  font-family: var(--en-mono-font);
  font-size: 16px;
  font-weight: 700;
}

.vc-letter.is-ok {
  background: var(--study-ok-bg);
  color: var(--study-ok-text);
  border: 1px solid var(--study-ok-border);
}

.vc-letter.is-miss {
  background: var(--vp-c-bg);
  color: var(--study-trap-text);
  border: 1px solid var(--study-trap-border);
}

.vc-footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-top: 14px;
}

.vc-nav-group,
.vc-judge-group {
  display: flex;
  gap: 8px;
}

.vc-btn {
  min-height: 44px;
  padding: 8px 16px;
  border-radius: 10px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg);
  color: var(--vp-c-text-1);
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  transition: transform 0.15s ease, border-color 0.2s, background-color 0.2s;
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

.vc-state {
  padding: 28px 16px;
  text-align: center;
  color: var(--vp-c-text-2);
  background: var(--vp-c-bg);
  border-radius: 12px;
  border: 1px dashed var(--vp-c-divider);
}

.vc-state--error {
  color: var(--study-trap-text);
  border-color: var(--study-trap-border);
  background: var(--study-trap-bg);
}

.vc-toast {
  margin: 12px 0 0 !important;
  font-size: 13px !important;
  color: var(--vp-c-brand-1);
  text-align: center;
  font-weight: 600;
}

@media (max-width: 640px) {
  .vc-shell {
    padding: 14px;
  }

  .vc-card {
    padding: 14px;
  }

  .vc-spell-form {
    flex-direction: column;
  }

  .vc-footer {
    flex-direction: column;
    align-items: stretch;
  }

  .vc-nav-group,
  .vc-judge-group {
    display: grid;
    grid-template-columns: 1fr 1fr;
  }
}
</style>
