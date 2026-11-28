<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { words, type Word, type WordLevel } from '../data/words'
import { readJSON, writeJSON } from '../utils/storage'

/**
 * 词库条目的标准结构。
 *
 * 想换成开源 JSON 词库时，只要每条数据至少有下面 6 个字段，
 * 在 `allEntries` 里把字段映射过来即可（字段名可以不同，值要对上）：
 *
 * [
 *   {
 *     "word": "sustainable",
 *     "phonetic": "/səˈsteɪnəbl/",
 *     "pos": "adj.",
 *     "meaning": "可持续的；能长期维持的",
 *     "example": "The company adopted a sustainable packaging strategy.",
 *     "exampleCn": "公司采用了可持续的包装策略。"
 *   }
 * ]
 */
interface VocabEntry {
  word: string
  phonetic: string
  pos: string
  meaning: string
  example: string
  exampleCn: string
}

type BankId = WordLevel
type Mode = 'quiz' | 'spell'
type SpellState = 'idle' | 'typing' | 'correct' | 'wrong'

interface DeckEntry extends VocabEntry {
  /** 形如 cet6:sustainable，用于本地生词本，换词库后不会串词。 */
  key: string
  bank: BankId
  tags: string[]
}

interface SavedSettings {
  bank?: BankId
  mode?: Mode
  autoSpeak?: boolean
}

const NOTEBOOK_KEY = 'english-studio:vocab-trainer:notebook'
const SETTINGS_KEY = 'english-studio:vocab-trainer:settings'

const bankTabs: { id: BankId; label: string; short: string }[] = [
  { id: 'cet6', label: '六级核心高频词', short: '六级' },
  { id: 'kaoyan', label: '考研英语核心词', short: '考研' }
]

/**
 * 内置 48 个示例词来自 data/words.ts。
 * 这里同时把 exampleZh 适配成词库通用的 exampleCn。
 * 如果要批量接入开源 JSON：保留 key / bank，替换其余字段即可。
 */
const allEntries: DeckEntry[] = words.map((item: Word) => ({
  key: `${item.level}:${item.word.toLowerCase()}`,
  bank: item.level,
  word: item.word,
  phonetic: item.phonetic,
  pos: item.pos,
  meaning: item.meaning,
  example: item.example,
  exampleCn: item.exampleZh,
  tags: item.tags
}))

const bankCounts: Record<BankId, number> = {
  cet6: allEntries.filter((entry) => entry.bank === 'cet6').length,
  kaoyan: allEntries.filter((entry) => entry.bank === 'kaoyan').length
}

const hydrated = ref(false)
const canSpeak = ref(false)
const activeBank = ref<BankId>('cet6')
const mode = ref<Mode>('quiz')
const autoSpeak = ref(true)
const onlyNotebook = ref(false)
const notebook = ref<string[]>([])
const deckIndex = ref(0)
const revealed = ref(false)
const spellInput = ref('')
const spellRevealed = ref(false)
const notice = ref('')
const inputRef = ref<HTMLInputElement | null>(null)

const notebookSet = computed(() => new Set(notebook.value))

const deck = computed<DeckEntry[]>(() => {
  if (onlyNotebook.value) {
    return allEntries.filter((entry) => notebookSet.value.has(entry.key))
  }
  return allEntries.filter((entry) => entry.bank === activeBank.value)
})

const current = computed<DeckEntry | null>(() => deck.value[deckIndex.value] ?? null)
const position = computed(() => (deck.value.length ? Math.min(deckIndex.value + 1, deck.value.length) : 0))
const currentInNotebook = computed(() => (current.value ? notebookSet.value.has(current.value.key) : false))
const notebookEntries = computed(() => allEntries.filter((entry) => notebookSet.value.has(entry.key)))

const spellMatches = computed(() => {
  if (!current.value) return false
  return spellInput.value.trim().toLowerCase() === current.value.word.toLowerCase()
})

const spellState = computed<SpellState>(() => {
  if (spellRevealed.value) return 'wrong'
  const typed = spellInput.value.trim()
  if (!typed) return 'idle'
  if (spellMatches.value) return 'correct'
  if (typed.length >= (current.value?.word.length ?? 0)) return 'wrong'
  return 'typing'
})

const spellHint = computed(() => {
  if (!current.value) return ''
  if (spellRevealed.value) {
    return `正确答案是 ${current.value.word}，按 Enter 或「下一个」继续。`
  }
  if (spellMatches.value) {
    return '拼写正确，按 Enter 进入下一个。'
  }
  if (spellState.value === 'wrong') {
    return '还差一点，按 Enter 查看答案并加入生词本。'
  }
  if (!spellInput.value.trim()) {
    return '根据中文释义和音标拼出单词，按 Enter 校验。'
  }
  return '继续输入……拼错也没关系，它会自动进入生词本。'
})

const spellActionLabel = computed(() => {
  if (spellRevealed.value || spellMatches.value) return '下一个（Enter）'
  return '检查拼写（Enter）'
})

let noticeTimer: ReturnType<typeof setTimeout> | undefined
let cachedVoice: SpeechSynthesisVoice | null = null

function flash(message: string): void {
  notice.value = message
  if (noticeTimer) clearTimeout(noticeTimer)
  noticeTimer = setTimeout(() => {
    notice.value = ''
  }, 2200)
}

function bankLabel(bank: BankId): string {
  return bankTabs.find((tab) => tab.id === bank)?.short ?? bank
}

function focusSpell(): void {
  nextTick(() => {
    if (mode.value === 'spell') inputRef.value?.focus()
  })
}

function resetCard(): void {
  revealed.value = false
  spellInput.value = ''
  spellRevealed.value = false
}

function persistNotebook(): void {
  writeJSON(NOTEBOOK_KEY, notebook.value)
}

function addToNotebook(key: string, message = '已加入生词本'): void {
  if (!notebookSet.value.has(key)) {
    notebook.value = [...notebook.value, key]
    persistNotebook()
  }
  flash(message)
}

function removeFromNotebook(key: string, silent = false): void {
  if (!notebookSet.value.has(key)) return
  notebook.value = notebook.value.filter((item) => item !== key)
  persistNotebook()
  if (!silent) flash('已从生词本移除')
}

function pickEnglishVoice(): SpeechSynthesisVoice | null {
  if (cachedVoice) return cachedVoice
  if (!canSpeak.value) return null

  const voices = window.speechSynthesis.getVoices().filter((voice) => voice.lang.toLowerCase().startsWith('en'))
  if (!voices.length) return null

  cachedVoice =
    voices.find((voice) => /^en[-_]us/i.test(voice.lang) && voice.localService) ??
    voices.find((voice) => /^en[-_]us/i.test(voice.lang)) ??
    voices[0]
  return cachedVoice
}

function speak(text: string, rate = 0.92): void {
  if (!canSpeak.value || !text) return
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.lang = 'en-US'
  utterance.rate = rate
  const voice = pickEnglishVoice()
  if (voice) utterance.voice = voice
  window.speechSynthesis.speak(utterance)
}

function speakCard(): void {
  const entry = current.value
  if (!entry || !canSpeak.value) return
  window.speechSynthesis.cancel()
  speak(entry.word, 0.9)
  if (entry.example) speak(entry.example, 0.95)
}

function stopSpeaking(): void {
  if (canSpeak.value) window.speechSynthesis.cancel()
}

function announceCurrent(): void {
  if (mode.value === 'spell') focusSpell()
  if (autoSpeak.value) speakCard()
}

function nextCard(): void {
  if (!deck.value.length) return
  const safeIndex = Math.min(deckIndex.value, deck.value.length - 1)
  deckIndex.value = (safeIndex + 1) % deck.value.length
  resetCard()
  announceCurrent()
}

function selectBank(id: BankId): void {
  if (activeBank.value === id && !onlyNotebook.value) return
  activeBank.value = id
  onlyNotebook.value = false
  deckIndex.value = 0
  resetCard()
  announceCurrent()
}

function toggleNotebookMode(): void {
  onlyNotebook.value = !onlyNotebook.value
  deckIndex.value = 0
  resetCard()
  announceCurrent()
}

function setMode(next: Mode): void {
  if (mode.value === next) return
  mode.value = next
  resetCard()
  if (next === 'spell') focusSpell()
}

function toggleAutoSpeak(): void {
  if (!canSpeak.value) return
  autoSpeak.value = !autoSpeak.value
  if (!autoSpeak.value) {
    stopSpeaking()
  } else {
    speakCard()
  }
}

function markUnknown(): void {
  const entry = current.value
  if (!entry) return
  addToNotebook(entry.key)
  nextCard()
}

function markKnown(): void {
  const entry = current.value
  if (!entry) return

  const wasInNotebook = notebookSet.value.has(entry.key)
  if (wasInNotebook) removeFromNotebook(entry.key, true)

  // 只刷生词本时，移除当前词会让 deck 变短：索引原地不动就是下一个词。
  if (onlyNotebook.value && wasInNotebook) {
    resetCard()
    if (!deck.value.length) {
      deckIndex.value = 0
      return
    }
    if (deckIndex.value >= deck.value.length) deckIndex.value = 0
    announceCurrent()
    return
  }

  nextCard()
}

function handleSpellSubmit(): void {
  const entry = current.value
  if (!entry) return

  if (spellRevealed.value || spellMatches.value) {
    nextCard()
    return
  }

  const typed = spellInput.value.trim()
  if (!typed) {
    flash('先输入你记得的拼写')
    focusSpell()
    return
  }

  addToNotebook(entry.key, '拼写错误，已加入生词本')
  spellRevealed.value = true
  nextTick(() => inputRef.value?.focus())
}

function revealSpellAnswer(): void {
  const entry = current.value
  if (!entry || spellRevealed.value) return
  addToNotebook(entry.key, '已加入生词本，看看正确答案')
  spellRevealed.value = true
  nextTick(() => inputRef.value?.focus())
}

function handleSpellEnter(event: KeyboardEvent): void {
  // 中文输入法组词时的 Enter 不应该提交。
  if (event.isComposing) return
  handleSpellSubmit()
}

function removeCurrentFromNotebook(): void {
  const entry = current.value
  if (!entry) return
  removeFromNotebook(entry.key)

  if (!onlyNotebook.value) return

  resetCard()
  if (!deck.value.length) {
    deckIndex.value = 0
    return
  }
  if (deckIndex.value >= deck.value.length) deckIndex.value = 0
  announceCurrent()
}

function dateStamp(): string {
  const now = new Date()
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`
}

function timeStamp(): string {
  const now = new Date()
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`
}

function markdownCell(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').trim()
}

function download(filename: string, content: string, type: string): void {
  if (typeof window === 'undefined') return
  const blob = new Blob([content], { type })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function exportMarkdown(): void {
  const entries = notebookEntries.value
  if (!entries.length) {
    flash('生词本还是空的')
    return
  }

  const rows = entries.map((entry) => {
    const cells = [entry.word, entry.phonetic, entry.pos, entry.meaning, entry.example, entry.exampleCn]
    return `| ${cells.map(markdownCell).join(' | ')} |`
  })

  const content = [
    '# 英语生词本',
    '',
    `> 导出时间：${timeStamp()} · 共 ${entries.length} 个 · 来自英语自习室`,
    '',
    '| 单词 | 音标 | 词性 | 释义 | 例句 | 例句翻译 |',
    '| --- | --- | --- | --- | --- | --- |',
    ...rows,
    ''
  ].join('\n')

  download(`english-notebook-${dateStamp()}.md`, content, 'text/markdown;charset=utf-8')
  flash('Markdown 已开始下载')
}

function exportText(): void {
  const entries = notebookEntries.value
  if (!entries.length) {
    flash('生词本还是空的')
    return
  }

  const groups: Record<BankId, DeckEntry[]> = { cet6: [], kaoyan: [] }
  for (const entry of entries) groups[entry.bank].push(entry)

  const blocks: string[] = ['英语生词本', `导出时间：${timeStamp()}`, `共 ${entries.length} 个`, '']
  for (const tab of bankTabs) {
    const group = groups[tab.id]
    if (!group.length) continue
    blocks.push(`【${tab.label}】`)
    group.forEach((entry, index) => {
      blocks.push(`${index + 1}. ${entry.word}  ${entry.phonetic}  ${entry.pos}  ${entry.meaning}`)
      if (entry.example) blocks.push(`   例：${entry.example}`)
      if (entry.exampleCn) blocks.push(`   译：${entry.exampleCn}`)
    })
    blocks.push('')
  }

  download(`english-notebook-${dateStamp()}.txt`, blocks.join('\n'), 'text/plain;charset=utf-8')
  flash('TXT 已开始下载')
}

watch(
  () => deck.value.length,
  (length) => {
    if (!length) {
      deckIndex.value = 0
      return
    }
    if (deckIndex.value >= length) deckIndex.value = length - 1
  }
)

watch([activeBank, mode, autoSpeak], () => {
  if (!hydrated.value) return
  writeJSON(SETTINGS_KEY, {
    bank: activeBank.value,
    mode: mode.value,
    autoSpeak: autoSpeak.value
  })
})

onMounted(() => {
  canSpeak.value = 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window
  if (canSpeak.value) {
    try {
      window.speechSynthesis.getVoices()
    } catch {
      /* 某些浏览器首次调用会抛错，忽略即可 */
    }
  }

  const saved = readJSON<SavedSettings>(SETTINGS_KEY, {})
  if (saved.bank === 'cet6' || saved.bank === 'kaoyan') activeBank.value = saved.bank
  if (saved.mode === 'quiz' || saved.mode === 'spell') mode.value = saved.mode
  if (typeof saved.autoSpeak === 'boolean') autoSpeak.value = saved.autoSpeak

  const savedNotebook = readJSON<unknown>(NOTEBOOK_KEY, [])
  if (Array.isArray(savedNotebook)) {
    const validKeys = new Set(allEntries.map((entry) => entry.key))
    notebook.value = [
      ...new Set(savedNotebook.filter((key): key is string => typeof key === 'string' && validKeys.has(key)))
    ]
    if (notebook.value.length !== savedNotebook.length) persistNotebook()
  }

  hydrated.value = true
  if (mode.value === 'spell') focusSpell()
})

onBeforeUnmount(() => {
  if (noticeTimer) clearTimeout(noticeTimer)
  stopSpeaking()
})
</script>

<template>
  <section class="vocab-trainer" aria-label="交互式背单词训练器">
    <div class="vt-head">
      <div class="vt-tabs" role="tablist" aria-label="选择词库">
        <button
          v-for="tab in bankTabs"
          :key="tab.id"
          class="vt-tab"
          :class="{ active: activeBank === tab.id && !onlyNotebook }"
          type="button"
          role="tab"
          :aria-selected="activeBank === tab.id && !onlyNotebook"
          @click="selectBank(tab.id)"
        >
          {{ tab.label }}
          <span class="vt-count">{{ bankCounts[tab.id] }}</span>
        </button>
      </div>

      <div class="vt-tools">
        <button
          class="vt-tool"
          :class="{ active: onlyNotebook }"
          type="button"
          :aria-pressed="onlyNotebook"
          title="只复习加入生词本的单词"
          @click="toggleNotebookMode"
        >
          只刷生词本
          <span class="vt-pill">{{ notebookEntries.length }}</span>
        </button>
        <button
          class="vt-tool"
          :class="{ active: autoSpeak }"
          type="button"
          :aria-pressed="autoSpeak"
          :disabled="!canSpeak"
          :title="canSpeak ? '切换单词时自动朗读单词和例句' : '当前浏览器不支持语音合成'"
          @click="toggleAutoSpeak"
        >
          <svg class="vt-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 9v6h4l5 4V5L8 9H4Z" fill="currentColor" />
            <path
              d="M16.5 8.7a4.7 4.7 0 0 1 0 6.6M19 6.3a8 8 0 0 1 0 11.4"
              fill="none"
              stroke="currentColor"
              stroke-width="1.7"
              stroke-linecap="round"
            />
          </svg>
          自动发音{{ autoSpeak ? '开' : '关' }}
        </button>
      </div>
    </div>

    <p v-if="notice" class="vt-notice" role="status">{{ notice }}</p>

    <div class="vt-subbar">
      <div class="vt-modes" role="group" aria-label="选择背诵模式">
        <button
          class="vt-mode"
          :class="{ active: mode === 'quiz' }"
          type="button"
          :aria-pressed="mode === 'quiz'"
          @click="setMode('quiz')"
        >
          自测记忆
        </button>
        <button
          class="vt-mode"
          :class="{ active: mode === 'spell' }"
          type="button"
          :aria-pressed="mode === 'spell'"
          @click="setMode('spell')"
        >
          拼写跟打
        </button>
      </div>
      <p class="vt-progress">
        <template v-if="deck.length">第 <strong>{{ position }}</strong> / {{ deck.length }} 个</template>
        <template v-else>本组暂无词条</template>
        <span v-if="onlyNotebook"> · 生词本</span>
      </p>
    </div>

    <div v-if="!current" class="vt-empty">
      <template v-if="onlyNotebook">
        <p class="vt-empty-title">生词本还是空的</p>
        <p>在自测模式点「不认识」，或在拼写模式拼错，单词就会自动收进这里。</p>
        <button class="vt-btn vt-btn-primary vt-empty-btn" type="button" @click="toggleNotebookMode">
          回到词库
        </button>
      </template>
      <template v-else>
        <p class="vt-empty-title">这个词库还没有词条</p>
        <p>在 <code>docs/.vitepress/theme/data/words.ts</code> 里追加词条后刷新页面。</p>
      </template>
    </div>

    <article v-else class="vt-card">
      <div class="vt-card-top">
        <span class="vt-bank">{{ bankLabel(current.bank) }}</span>
        <button
          v-if="currentInNotebook"
          class="vt-badge vt-badge-action"
          type="button"
          title="从生词本移除当前单词"
          @click="removeCurrentFromNotebook"
        >
          生词本 · 移出
        </button>
        <span class="vt-index">{{ position }} / {{ deck.length }}</span>
      </div>

      <template v-if="mode === 'quiz'">
        <h3 class="vt-word">{{ current.word }}</h3>
        <div class="vt-meta-row">
          <span class="vt-phonetic">{{ current.phonetic || '音标待补' }}</span>
          <span class="vt-pos">{{ current.pos }}</span>
          <button
            class="vt-icon-btn"
            type="button"
            aria-label="朗读单词和例句"
            title="朗读单词和例句"
            :disabled="!canSpeak"
            @click="speakCard"
          >
            <svg class="vt-icon" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 9v6h4l5 4V5L8 9H4Z" fill="currentColor" />
              <path
                d="M16.5 8.7a4.7 4.7 0 0 1 0 6.6M19 6.3a8 8 0 0 1 0 11.4"
                fill="none"
                stroke="currentColor"
                stroke-width="1.7"
                stroke-linecap="round"
              />
            </svg>
          </button>
        </div>

        <div v-if="revealed" class="vt-answer">
          <p class="vt-meaning">{{ current.meaning }}</p>
          <blockquote class="vt-example">
            <p class="vt-example-en">{{ current.example }}</p>
            <p class="vt-example-cn">{{ current.exampleCn }}</p>
          </blockquote>
          <div v-if="current.tags.length" class="vt-tags">
            <span v-for="tag in current.tags" :key="tag" class="vt-tag">{{ tag }}</span>
          </div>
        </div>
        <button v-else class="vt-reveal" type="button" @click="revealed = true">
          <span class="vt-reveal-title">显示释义</span>
          <span class="vt-reveal-hint">先在心里回想一遍，再核对答案</span>
        </button>
      </template>

      <template v-else>
        <p class="vt-spell-meaning">
          <span class="vt-pos">{{ current.pos }}</span>
          {{ current.meaning }}
        </p>
        <div class="vt-meta-row">
          <span class="vt-phonetic">{{ current.phonetic || '音标待补' }}</span>
          <button
            class="vt-icon-btn"
            type="button"
            aria-label="朗读单词和例句"
            title="朗读单词和例句"
            :disabled="!canSpeak"
            @click="speakCard"
          >
            <svg class="vt-icon" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 9v6h4l5 4V5L8 9H4Z" fill="currentColor" />
              <path
                d="M16.5 8.7a4.7 4.7 0 0 1 0 6.6M19 6.3a8 8 0 0 1 0 11.4"
                fill="none"
                stroke="currentColor"
                stroke-width="1.7"
                stroke-linecap="round"
              />
            </svg>
          </button>
        </div>

        <form class="vt-spell-form" @submit.prevent="handleSpellSubmit">
          <div class="vt-input-wrap">
            <label class="vt-sr-only" for="vt-spell-input">拼写英文单词</label>
            <input
              id="vt-spell-input"
              ref="inputRef"
              v-model="spellInput"
              class="vt-input"
              :class="`is-${spellState}`"
              type="text"
              inputmode="latin"
              autocomplete="off"
              autocapitalize="none"
              autocorrect="off"
              spellcheck="false"
              enterkeyhint="go"
              placeholder="输入英文单词…"
              :readonly="spellRevealed"
              aria-describedby="vt-spell-hint"
              @keydown.enter.prevent="handleSpellEnter"
            />
            <span v-if="spellInput.trim()" class="vt-input-state" aria-hidden="true">
              <template v-if="spellState === 'correct'">✓</template>
              <template v-else-if="spellState === 'wrong'">×</template>
            </span>
          </div>
        </form>

        <p id="vt-spell-hint" class="vt-spell-hint" :class="{ 'is-wrong': spellRevealed }" role="status" aria-live="polite">
          {{ spellHint }}
        </p>

        <div v-if="spellRevealed" class="vt-answer vt-answer-reveal">
          <p class="vt-answer-word">正确答案：<strong>{{ current.word }}</strong></p>
          <blockquote class="vt-example">
            <p class="vt-example-en">{{ current.example }}</p>
            <p class="vt-example-cn">{{ current.exampleCn }}</p>
          </blockquote>
        </div>
      </template>

      <div v-if="mode === 'quiz'" class="vt-footer">
        <button class="vt-btn vt-btn-ghost" type="button" @click="markUnknown">
          不认识（加入生词本）
        </button>
        <button class="vt-btn vt-btn-primary" type="button" @click="markKnown">
          {{ currentInNotebook && onlyNotebook ? '认识（移出生词本）' : '认识（下一个）' }}
        </button>
      </div>

      <div v-else class="vt-footer">
        <button
          class="vt-btn vt-btn-ghost"
          type="button"
          :disabled="spellRevealed || spellMatches"
          @click="revealSpellAnswer"
        >
          不会，看答案
        </button>
        <button class="vt-btn vt-btn-primary" type="button" @click="handleSpellSubmit">
          {{ spellActionLabel }}
        </button>
      </div>
    </article>

    <div class="vt-notebook">
      <div class="vt-notebook-info">
        <strong>生词本 {{ notebookEntries.length }}</strong>
        <span>{{ notebookEntries.length ? '只保存在这台设备的浏览器里' : '点「不认识」或拼错单词后会自动收录' }}</span>
      </div>
      <div class="vt-export">
        <button type="button" :disabled="!notebookEntries.length" @click="exportMarkdown">
          导出 Markdown
        </button>
        <button type="button" :disabled="!notebookEntries.length" @click="exportText">
          导出 TXT
        </button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.vocab-trainer {
  --vt-radius: 16px;
  margin: 24px 0;
  padding: 18px;
  border: 1px solid var(--vp-c-divider);
  border-radius: var(--vt-radius);
  background: var(--vp-c-bg-soft);
}

.vocab-trainer *,
.vocab-trainer *::before,
.vocab-trainer *::after {
  box-sizing: border-box;
}

.vt-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.vt-tabs {
  display: flex;
  gap: 4px;
  padding: 4px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 12px;
  background: var(--vp-c-bg);
}

.vt-tab {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 36px;
  padding: 7px 11px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--vp-c-text-2);
  font-family: inherit;
  font-size: 13px;
  font-weight: 500;
  line-height: 1.4;
  cursor: pointer;
  transition: background-color 0.18s ease, color 0.18s ease;
}

.vt-tab:hover {
  color: var(--vp-c-text-1);
  background: var(--vp-c-default-soft);
}

.vt-tab.active {
  color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-soft, rgba(47, 91, 215, 0.12));
  font-weight: 600;
}

.vt-count {
  color: var(--vp-c-text-3);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}

.vt-tab.active .vt-count {
  color: var(--vp-c-brand-1);
}

.vt-tools {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.vt-tool {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 36px;
  padding: 7px 10px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 10px;
  background: var(--vp-c-bg);
  color: var(--vp-c-text-2);
  font-family: inherit;
  font-size: 12.5px;
  line-height: 1.4;
  cursor: pointer;
  transition: border-color 0.18s ease, color 0.18s ease, background-color 0.18s ease;
}

.vt-tool:hover:not(:disabled) {
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-brand-1);
}

.vt-tool.active {
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-soft, rgba(47, 91, 215, 0.12));
}

.vt-tool:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.vt-icon {
  width: 16px;
  height: 16px;
  flex: 0 0 auto;
}

.vt-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  border-radius: 9px;
  background: var(--vp-c-default-soft);
  color: var(--vp-c-text-3);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}

.vt-tool.active .vt-pill {
  background: var(--vp-c-brand-1);
  color: #fff;
}

.vt-notice {
  margin: 10px 0 0;
  padding: 8px 12px;
  border-radius: 8px;
  background: var(--vp-c-brand-soft, rgba(47, 91, 215, 0.12));
  color: var(--vp-c-brand-1);
  font-size: 13px;
  line-height: 1.5;
}

.vt-subbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  margin-top: 14px;
}

.vt-modes {
  display: flex;
  gap: 6px;
}

.vt-mode {
  min-height: 34px;
  padding: 6px 12px;
  border: 1px solid transparent;
  border-radius: 8px;
  background: transparent;
  color: var(--vp-c-text-2);
  font-family: inherit;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 0.18s ease, color 0.18s ease;
}

.vt-mode:hover {
  color: var(--vp-c-text-1);
  background: var(--vp-c-default-soft);
}

.vt-mode.active {
  color: var(--vp-c-text-1);
  background: var(--vp-c-bg);
  border-color: var(--vp-c-divider);
  font-weight: 600;
}

.vt-progress {
  margin: 0;
  color: var(--vp-c-text-3);
  font-size: 12.5px;
  font-variant-numeric: tabular-nums;
}

.vt-progress strong {
  color: var(--vp-c-brand-1);
  font-weight: 700;
}

.vt-card {
  display: flex;
  flex-direction: column;
  min-height: 320px;
  margin-top: 10px;
  padding: 22px 24px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 14px;
  background: var(--vp-c-bg);
}

.vt-card-top {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 22px;
  color: var(--vp-c-text-3);
  font-size: 12px;
}

.vt-bank {
  padding: 3px 8px;
  border-radius: 6px;
  background: var(--vp-c-brand-soft, rgba(47, 91, 215, 0.12));
  color: var(--vp-c-brand-1);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.02em;
}

.vt-badge {
  padding: 2px 7px;
  border: 1px solid var(--vp-c-yellow-soft);
  border-radius: 6px;
  background: var(--vp-c-yellow-soft);
  color: var(--vp-c-yellow-1);
  font-family: inherit;
  font-size: 11px;
  line-height: 1.5;
}

.vt-badge-action {
  cursor: pointer;
  transition: border-color 0.18s ease, filter 0.18s ease;
}

.vt-badge-action:hover {
  border-color: var(--vp-c-yellow-2);
  filter: brightness(0.98);
}

.vt-index {
  margin-left: auto;
  font-variant-numeric: tabular-nums;
}

.vt-word {
  margin: 18px 0 0;
  color: var(--vp-c-text-1);
  font-size: clamp(34px, 5.6vw, 50px);
  font-weight: 750;
  letter-spacing: -0.02em;
  line-height: 1.12;
  overflow-wrap: anywhere;
}

.vt-meta-row {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  margin-top: 10px;
  color: var(--vp-c-text-2);
  font-size: 14px;
}

.vt-phonetic {
  color: var(--vp-c-text-2);
  font-family: 'Times New Roman', 'Noto Serif', serif;
  font-size: 16px;
}

.vt-pos {
  display: inline-block;
  padding: 1px 6px;
  border-radius: 4px;
  background: var(--vp-c-default-soft);
  color: var(--vp-c-text-2);
  font-size: 12px;
  font-style: normal;
}

.vt-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  padding: 0;
  border: 1px solid var(--vp-c-divider);
  border-radius: 50%;
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-brand-1);
  cursor: pointer;
  transition: border-color 0.18s ease, background-color 0.18s ease;
}

.vt-icon-btn:hover:not(:disabled) {
  border-color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-soft, rgba(47, 91, 215, 0.12));
}

.vt-icon-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.vt-reveal {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  flex: 1;
  min-height: 132px;
  margin-top: 18px;
  padding: 20px;
  border: 1px dashed var(--vp-c-divider);
  border-radius: 12px;
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-2);
  font-family: inherit;
  cursor: pointer;
  transition: border-color 0.18s ease, color 0.18s ease, background-color 0.18s ease;
}

.vt-reveal:hover {
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-soft, rgba(47, 91, 215, 0.08));
}

.vt-reveal-title {
  font-size: 16px;
  font-weight: 600;
}

.vt-reveal-hint {
  color: var(--vp-c-text-3);
  font-size: 12px;
}

.vt-answer {
  margin-top: 16px;
  animation: vt-fade 0.2s ease both;
}

.vt-meaning {
  margin: 0;
  color: var(--vp-c-text-1);
  font-size: 18px;
  font-weight: 550;
  line-height: 1.6;
}

.vt-example {
  margin: 14px 0 0;
  padding: 10px 0 10px 14px;
  border-left: 3px solid var(--vp-c-brand-1);
  background: transparent;
  color: var(--vp-c-text-2);
  font-size: 14px;
}

.vt-example-en {
  margin: 0;
  color: var(--vp-c-text-1);
  line-height: 1.7;
}

.vt-example-cn {
  margin: 5px 0 0;
  color: var(--vp-c-text-2);
  line-height: 1.7;
}

.vt-tags {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  margin-top: 12px;
}

.vt-tag {
  padding: 2px 7px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 5px;
  color: var(--vp-c-text-3);
  font-size: 11px;
}

.vt-spell-meaning {
  margin: 18px 0 0;
  color: var(--vp-c-text-1);
  font-size: 22px;
  font-weight: 600;
  line-height: 1.55;
}

.vt-spell-meaning .vt-pos {
  margin-right: 8px;
  vertical-align: 2px;
}

.vt-spell-form {
  margin-top: 16px;
}

.vt-input-wrap {
  position: relative;
}

.vt-input {
  width: 100%;
  min-height: 46px;
  padding: 10px 40px 10px 14px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 10px;
  outline: none;
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-1);
  font-family: inherit;
  font-size: 16px;
  letter-spacing: 0.03em;
  line-height: 1.5;
  transition: border-color 0.18s ease, box-shadow 0.18s ease;
}

.vt-input::placeholder {
  color: var(--vp-c-text-3);
  letter-spacing: 0;
}

.vt-input:focus {
  border-color: var(--vp-c-brand-1);
  box-shadow: 0 0 0 3px var(--vp-c-brand-soft, rgba(47, 91, 215, 0.12));
}

.vt-input.is-correct {
  border-color: var(--vp-c-green-1);
  box-shadow: 0 0 0 3px var(--vp-c-green-soft);
}

.vt-input.is-wrong {
  border-color: var(--vp-c-red-1);
  box-shadow: 0 0 0 3px var(--vp-c-red-soft);
}

.vt-input-state {
  position: absolute;
  top: 50%;
  right: 13px;
  transform: translateY(-50%);
  font-size: 18px;
  font-weight: 700;
  line-height: 1;
  pointer-events: none;
}

.vt-input.is-correct + .vt-input-state {
  color: var(--vp-c-green-1);
}

.vt-input.is-wrong + .vt-input-state {
  color: var(--vp-c-red-1);
}

.vt-spell-hint {
  margin: 8px 0 0;
  color: var(--vp-c-text-3);
  font-size: 12.5px;
  line-height: 1.6;
}

.vt-spell-hint.is-wrong {
  color: var(--vp-c-red-1);
}

.vt-answer-reveal {
  padding: 12px 14px;
  border-radius: 10px;
  background: var(--vp-c-bg-soft);
}

.vt-answer-word {
  margin: 0;
  color: var(--vp-c-text-2);
  font-size: 14px;
}

.vt-answer-word strong {
  color: var(--vp-c-brand-1);
  font-size: 20px;
  letter-spacing: 0.01em;
}

.vt-footer {
  display: flex;
  gap: 10px;
  margin-top: auto;
  padding-top: 20px;
}

.vt-btn {
  flex: 1;
  min-height: 44px;
  padding: 10px 12px;
  border: 1px solid transparent;
  border-radius: 10px;
  font-family: inherit;
  font-size: 14px;
  font-weight: 600;
  line-height: 1.4;
  cursor: pointer;
  transition: border-color 0.18s ease, background-color 0.18s ease, color 0.18s ease,
    filter 0.18s ease;
}

.vt-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.vt-btn-ghost {
  border-color: var(--vp-c-divider);
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-1);
}

.vt-btn-ghost:hover:not(:disabled) {
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-brand-1);
}

.vt-btn-primary {
  background: var(--vp-button-brand-bg, var(--vp-c-brand-1));
  color: var(--vp-button-brand-text, #fff);
  border-color: transparent;
}

.vt-btn-primary:hover:not(:disabled) {
  filter: brightness(1.06);
}

.vt-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 300px;
  margin-top: 10px;
  padding: 30px 20px;
  border: 1px dashed var(--vp-c-divider);
  border-radius: 14px;
  background: var(--vp-c-bg);
  text-align: center;
}

.vt-empty p {
  max-width: 460px;
  margin: 6px 0 0;
  color: var(--vp-c-text-2);
  font-size: 14px;
  line-height: 1.7;
}

.vt-empty-title {
  margin: 0 !important;
  color: var(--vp-c-text-1) !important;
  font-size: 18px !important;
  font-weight: 650;
}

.vt-empty-btn {
  flex: 0 0 auto;
  min-width: 140px;
  margin-top: 18px;
}

.vt-notebook {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  margin-top: 16px;
  padding-top: 14px;
  border-top: 1px dashed var(--vp-c-divider);
}

.vt-notebook-info {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.vt-notebook-info strong {
  color: var(--vp-c-text-1);
  font-size: 13px;
}

.vt-notebook-info span {
  color: var(--vp-c-text-3);
  font-size: 12px;
}

.vt-export {
  display: flex;
  gap: 8px;
}

.vt-export button {
  min-height: 36px;
  padding: 7px 10px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 8px;
  background: var(--vp-c-bg);
  color: var(--vp-c-text-2);
  font-family: inherit;
  font-size: 12px;
  cursor: pointer;
  transition: border-color 0.18s ease, color 0.18s ease;
}

.vt-export button:hover:not(:disabled) {
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-brand-1);
}

.vt-export button:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.vt-sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

.vt-tab:focus-visible,
.vt-tool:focus-visible,
.vt-mode:focus-visible,
.vt-icon-btn:focus-visible,
.vt-reveal:focus-visible,
.vt-btn:focus-visible,
.vt-export button:focus-visible {
  outline: 2px solid var(--vp-c-brand-1);
  outline-offset: 2px;
}

@keyframes vt-fade {
  from {
    opacity: 0;
    transform: translateY(3px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@media (max-width: 640px) {
  .vocab-trainer {
    margin: 16px 0;
    padding: 12px;
    border-radius: 14px;
  }

  .vt-head {
    flex-direction: column;
    align-items: stretch;
  }

  .vt-tabs {
    width: 100%;
  }

  .vt-tab {
    flex: 1;
    justify-content: center;
    padding: 9px 4px;
    font-size: 12.5px;
  }

  .vt-tools {
    width: 100%;
  }

  .vt-tool {
    flex: 1;
    justify-content: center;
    min-height: 40px;
    padding: 8px 6px;
  }

  .vt-card {
    min-height: 300px;
    padding: 18px 16px;
  }

  .vt-word {
    font-size: clamp(30px, 9vw, 42px);
  }

  .vt-reveal {
    min-height: 110px;
  }

  .vt-footer {
    flex-direction: column-reverse;
    gap: 8px;
    padding-top: 16px;
  }

  .vt-btn {
    width: 100%;
    min-height: 46px;
  }

  .vt-spell-meaning {
    font-size: 19px;
  }

  .vt-notebook {
    align-items: flex-start;
  }

  .vt-export {
    width: 100%;
  }

  .vt-export button {
    flex: 1;
    min-height: 40px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .vocab-trainer *,
  .vocab-trainer *::before,
  .vocab-trainer *::after {
    animation-duration: 0.01ms !important;
    transition-duration: 0.01ms !important;
  }
}
</style>