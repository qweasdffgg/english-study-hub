<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId } from 'vue'
import { readJSON, removeKey, writeJSON } from '../utils/storage'

export type WritingExamType = 'cet6' | 'kaoyan-partA' | 'kaoyan-partB'

export interface UpgradedExpression {
  basic: string
  advanced: string
  note?: string
}

const props = withDefaults(
  defineProps<{
    title?: string
    exam?: WritingExamType
    prompt: string
    minutes?: number
    minWords?: number
    maxWords?: number
    outline?: string[]
    upgradedExpressions?: Array<string | UpgradedExpression>
    sampleEssay?: string
    storageKey?: string
  }>(),
  {
    title: '限时英文写作训练',
    exam: 'cet6',
    minutes: 0,
    minWords: 0,
    maxWords: 0,
    outline: () => [],
    upgradedExpressions: () => [],
    sampleEssay: '',
    storageKey: ''
  }
)

const uid = useId()
const textareaId = `wd-input-${uid}`

const examPresets: Record<WritingExamType, { label: string; minutes: number; min: number; max: number }> = {
  cet6: { label: 'CET-6 作文', minutes: 30, min: 150, max: 200 },
  'kaoyan-partA': { label: '考研小作文（应用文）', minutes: 15, min: 100, max: 130 },
  'kaoyan-partB': { label: '考研大作文（图画/图表）', minutes: 35, min: 160, max: 220 }
}

const preset = computed(() => examPresets[props.exam])
const targetMinutes = computed(() => props.minutes || preset.value.minutes)
const targetMinWords = computed(() => props.minWords || preset.value.min)
const targetMaxWords = computed(() => props.maxWords || preset.value.max)

const draft = ref('')
const remainingSec = ref(0)
const running = ref(false)
const showOutline = ref(false)
const showSample = ref(false)
const copied = ref(false)

let timer: ReturnType<typeof setInterval> | undefined
let copyTimer: ReturnType<typeof setTimeout> | undefined

const draftStorageKey = computed(() =>
  props.storageKey ? `english-study-hub:writing-drill:${props.storageKey}` : ''
)

const wordCount = computed(() => {
  const clean = draft.value.trim()
  if (!clean) return 0
  return (clean.match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g) ?? []).length
})

const paragraphCount = computed(() => {
  const clean = draft.value.trim()
  if (!clean) return 0
  return clean.split(/\r?\n\s*\r?\n/).filter((p) => p.trim().length > 0).length
})

const sentenceCount = computed(() => {
  const clean = draft.value.trim()
  if (!clean) return 0
  return (clean.match(/[.!?]+(?:\s|$)/g) ?? []).length || 1
})

const avgSentenceLength = computed(() =>
  wordCount.value ? Math.round(wordCount.value / sentenceCount.value) : 0
)

const wordProgress = computed(() =>
  Math.min(100, Math.round((wordCount.value / targetMinWords.value) * 100))
)

const wordStatus = computed<'idle' | 'short' | 'good' | 'long'>(() => {
  if (!wordCount.value) return 'idle'
  if (wordCount.value < targetMinWords.value) return 'short'
  if (wordCount.value > targetMaxWords.value + 40) return 'long'
  return 'good'
})

const sampleWordCount = computed(() => {
  const clean = props.sampleEssay.trim()
  if (!clean) return 0
  return (clean.match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g) ?? []).length
})

const normalizedExpressions = computed<UpgradedExpression[]>(() =>
  props.upgradedExpressions
    .map((item) => {
      if (typeof item === 'string') {
        const parts = item.split(/[｜|]/).map((s) => s.trim())
        return {
          basic: parts[0] ?? '',
          advanced: parts[1] ?? '',
          note: parts[2] ?? ''
        }
      }
      return {
        basic: item.basic.trim(),
        advanced: item.advanced.trim(),
        note: (item.note ?? '').trim()
      }
    })
    .filter((item) => item.basic || item.advanced)
)

const formattedTimer = computed(() => {
  const mins = Math.floor(remainingSec.value / 60)
  const secs = remainingSec.value % 60
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
})

const isTimeLow = computed(() => running.value && remainingSec.value > 0 && remainingSec.value <= 300)
const isTimeUp = computed(() => remainingSec.value === 0)

function stopTimer(): void {
  if (timer) {
    clearInterval(timer)
    timer = undefined
  }
  running.value = false
}

function toggleTimer(): void {
  if (running.value) {
    stopTimer()
    return
  }
  if (remainingSec.value <= 0) {
    remainingSec.value = targetMinutes.value * 60
  }
  running.value = true
  timer = setInterval(() => {
    if (remainingSec.value > 0) {
      remainingSec.value -= 1
    } else {
      stopTimer()
    }
  }, 1000)
}

function resetTimer(): void {
  stopTimer()
  remainingSec.value = targetMinutes.value * 60
}

function onInput(): void {
  if (draftStorageKey.value) {
    writeJSON(draftStorageKey.value, draft.value)
  }
}

function clearDraft(): void {
  draft.value = ''
  if (draftStorageKey.value) removeKey(draftStorageKey.value)
}

async function copyDraft(): Promise<void> {
  if (!draft.value.trim() || typeof navigator === 'undefined' || !navigator.clipboard) return
  try {
    await navigator.clipboard.writeText(draft.value)
    copied.value = true
    if (copyTimer) clearTimeout(copyTimer)
    copyTimer = setTimeout(() => {
      copied.value = false
    }, 2000)
  } catch {
    /* 忽略剪贴板权限拒绝 */
  }
}

onMounted(() => {
  remainingSec.value = targetMinutes.value * 60
  if (draftStorageKey.value) {
    const saved = readJSON<string>(draftStorageKey.value, '')
    if (saved) draft.value = saved
  }
})

onBeforeUnmount(() => {
  stopTimer()
  if (copyTimer) clearTimeout(copyTimer)
})
</script>

<template>
  <section class="wd-shell" :aria-label="title">
    <header class="wd-head">
      <div class="wd-head-left">
        <span class="wd-badge">{{ preset.label }}</span>
        <h3 class="wd-title">{{ title }}</h3>
      </div>

      <div class="wd-timer" :class="{ 'is-low': isTimeLow, 'is-up': isTimeUp }">
        <span class="wd-clock" aria-live="off">{{ formattedTimer }}</span>
        <button type="button" class="wd-tbtn wd-tbtn--main" @click="toggleTimer">
          {{ running ? '暂停' : '开始计时' }}
        </button>
        <button type="button" class="wd-tbtn" @click="resetTimer">重置</button>
      </div>
    </header>

    <div class="wd-prompt">
      <p class="wd-label">题目要求（建议 {{ targetMinutes }} 分钟 · {{ targetMinWords }}–{{ targetMaxWords }} 词）</p>
      <p class="wd-prompt-text">{{ prompt }}</p>
    </div>

    <div v-if="outline.length" class="wd-outline-wrap">
      <button
        type="button"
        class="wd-outline-toggle"
        :aria-expanded="showOutline"
        @click="showOutline = !showOutline"
      >
        <span>{{ showOutline ? '▾ 收起三段式写作提纲' : '▸ 查看三段式写作提纲提示' }}</span>
      </button>
      <ol v-if="showOutline" class="wd-outline-list">
        <li v-for="(step, idx) in outline" :key="idx">{{ step }}</li>
      </ol>
    </div>

    <div class="wd-metrics">
      <div class="wd-metric-pills">
        <span class="wd-pill" :class="`is-${wordStatus}`">
          词数 <strong>{{ wordCount }}</strong> / {{ targetMinWords }}
          <template v-if="wordStatus === 'good'"> ✔ 达标</template>
        </span>
        <span class="wd-pill">段落 <strong>{{ paragraphCount }}</strong></span>
        <span class="wd-pill">均句长 <strong>{{ avgSentenceLength }}</strong> 词</span>
      </div>

      <div class="wd-progress-bar" role="progressbar" :aria-valuenow="wordProgress" aria-valuemin="0" aria-valuemax="100">
        <span class="wd-progress-fill" :class="`is-${wordStatus}`" :style="{ width: `${wordProgress}%` }" />
      </div>
    </div>

    <div class="wd-editor">
      <label :for="textareaId" class="wd-sr-only">英文作文输入区</label>
      <textarea
        :id="textareaId"
        v-model="draft"
        class="wd-textarea"
        rows="10"
        placeholder="在此限时完成英文写作（草稿自动保存在浏览器本地）…"
        spellcheck="false"
        @input="onInput"
      />
    </div>

    <div class="wd-actions">
      <button
        v-if="sampleEssay || normalizedExpressions.length"
        type="button"
        class="wd-btn wd-btn--primary"
        @click="showSample = !showSample"
      >
        {{ showSample ? '收起范文与高分替换' : '交卷 · 对照范文与高分替换' }}
      </button>
      <button type="button" class="wd-btn" :disabled="!draft.trim()" @click="copyDraft">
        {{ copied ? '✔ 已复制正文' : '复制正文' }}
      </button>
      <button v-if="draft" type="button" class="wd-btn wd-btn--ghost" @click="clearDraft">
        清空草稿
      </button>
    </div>

    <div v-if="showSample" class="wd-review">
      <div v-if="normalizedExpressions.length" class="wd-section">
        <h4 class="wd-section-title">高分替换表达（避开平庸词）</h4>
        <div class="wd-expr-grid">
          <div v-for="expr in normalizedExpressions" :key="expr.basic + expr.advanced" class="wd-expr-card">
            <div class="wd-expr-pair">
              <span class="wd-expr-basic">{{ expr.basic }}</span>
              <span aria-hidden="true">→</span>
              <span class="en-key">{{ expr.advanced }}</span>
            </div>
            <p v-if="expr.note" class="wd-expr-note">{{ expr.note }}</p>
          </div>
        </div>
      </div>

      <div v-if="sampleEssay" class="wd-section">
        <div class="wd-sample-head">
          <h4 class="wd-section-title">参考高分范文</h4>
          <span class="wd-sample-count">约 {{ sampleWordCount }} 词</span>
        </div>
        <div class="en-passage wd-sample-body">
          <p v-for="(para, idx) in sampleEssay.split(/\r?\n\s*\r?\n/)" :key="idx">{{ para }}</p>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.wd-shell {
  margin: 24px 0;
  padding: 22px;
  border-radius: 18px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg-soft);
  box-shadow: var(--study-shadow-sm);
}

.wd-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 16px;
}

.wd-head-left {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.wd-badge {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.05em;
  color: #ffffff;
  background: var(--study-gradient-ocean);
  padding: 3px 10px;
  border-radius: 999px;
}

.wd-title {
  margin: 0 !important;
  font-size: 17.5px !important;
  line-height: 1.3;
}

.wd-timer {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 6px 4px 12px;
  border-radius: 12px;
  border: 1px solid var(--vp-c-divider);
  background: var(--study-surface-elevated);
}

.wd-timer.is-low {
  border-color: var(--study-mark-border);
  background: var(--study-mark-bg);
}

.wd-timer.is-up {
  border-color: var(--study-trap-border);
  background: var(--study-trap-bg);
}

.wd-clock {
  font-family: var(--en-mono-font);
  font-size: 16px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  margin-right: 4px;
  color: var(--vp-c-text-1);
}

.wd-tbtn {
  min-height: 36px;
  padding: 4px 11px;
  border-radius: 8px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-1);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
}

.wd-tbtn--main {
  background: var(--vp-c-brand-1);
  border-color: var(--vp-c-brand-1);
  color: #ffffff;
}

.wd-prompt {
  padding: 16px 18px;
  border-radius: 14px;
  background: var(--study-surface-elevated);
  border: 1px solid var(--vp-c-divider);
  border-left: 4px solid var(--vp-c-brand-1);
  margin-bottom: 14px;
}

.wd-label {
  margin: 0 0 6px !important;
  font-size: 12px !important;
  font-weight: 700;
  color: var(--vp-c-text-3);
}

.wd-prompt-text {
  margin: 0 !important;
  font-size: 15px !important;
  line-height: 1.78 !important;
  color: var(--vp-c-text-1);
  white-space: pre-line;
}

.wd-outline-wrap {
  margin-bottom: 14px;
}

.wd-outline-toggle {
  min-height: 40px;
  padding: 6px 12px;
  border-radius: 10px;
  border: 1px dashed var(--vp-c-divider);
  background: var(--study-surface-elevated);
  color: var(--vp-c-brand-1);
  font-size: 13.5px;
  font-weight: 600;
  cursor: pointer;
}

.wd-outline-list {
  margin: 10px 0 0 !important;
  padding: 12px 16px 12px 32px !important;
  border-radius: 12px;
  background: var(--study-surface-elevated);
  border: 1px solid var(--vp-c-divider);
  font-size: 14px;
  line-height: 1.75;
  color: var(--vp-c-text-2);
}

.wd-metrics {
  margin-bottom: 10px;
}

.wd-metric-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 8px;
}

.wd-pill {
  font-size: 12.5px;
  font-variant-numeric: tabular-nums;
  padding: 4px 10px;
  border-radius: 999px;
  background: var(--study-surface-elevated);
  border: 1px solid var(--vp-c-divider);
  color: var(--vp-c-text-2);
}

.wd-pill.is-good {
  background: var(--study-ok-bg);
  border-color: var(--study-ok-border);
  color: var(--study-ok-text);
}

.wd-pill.is-long {
  background: var(--study-mark-bg);
  border-color: var(--study-mark-border);
  color: var(--study-mark-text);
}

.wd-progress-bar {
  height: 6px;
  border-radius: 999px;
  background: var(--vp-c-divider);
  overflow: hidden;
}

.wd-progress-fill {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--study-gradient-ocean);
  transition: width 0.25s ease;
}

.wd-progress-fill.is-good {
  background: linear-gradient(90deg, #059669, #10b981);
}

.wd-sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
}

.wd-textarea {
  width: 100%;
  box-sizing: border-box;
  padding: 14px 16px;
  border-radius: 14px;
  border: 1.5px solid var(--vp-c-divider);
  background: var(--study-surface-elevated);
  color: var(--vp-c-text-1);
  font-family: var(--en-serif-font);
  font-size: 16.5px;
  line-height: 1.82;
  resize: vertical;
  outline: none;
  transition: border-color 0.2s, box-shadow 0.2s;
}

.wd-textarea:focus {
  border-color: var(--vp-c-brand-1);
  box-shadow: 0 0 0 3px var(--vp-c-brand-soft);
}

.wd-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 12px;
}

.wd-btn {
  min-height: 44px;
  padding: 8px 18px;
  border-radius: 11px;
  border: 1px solid var(--vp-c-divider);
  background: var(--study-surface-elevated);
  color: var(--vp-c-text-1);
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
}

.wd-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.wd-btn--primary {
  background: var(--study-gradient-ocean);
  border-color: transparent;
  color: #ffffff;
}

.wd-btn--ghost {
  color: var(--vp-c-text-3);
}

.wd-review {
  margin-top: 18px;
  padding-top: 18px;
  border-top: 1px dashed var(--vp-c-divider);
}

.wd-section + .wd-section {
  margin-top: 18px;
}

.wd-section-title {
  margin: 0 0 10px !important;
  font-size: 15px !important;
  font-weight: 700;
}

.wd-expr-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
  gap: 10px;
}

.wd-expr-card {
  padding: 11px 13px;
  border-radius: 12px;
  background: var(--study-surface-elevated);
  border: 1px solid var(--vp-c-divider);
}

.wd-expr-pair {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  font-size: 13.5px;
}

.wd-expr-basic {
  color: var(--vp-c-text-3);
  text-decoration: line-through;
}

.wd-expr-note {
  margin: 6px 0 0 !important;
  font-size: 12.5px !important;
  line-height: 1.55 !important;
  color: var(--vp-c-text-2);
}

.wd-sample-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 6px;
}

.wd-sample-count {
  font-size: 12px;
  font-weight: 600;
  color: var(--vp-c-text-3);
}

.wd-sample-body {
  margin: 0 !important;
}

@media (max-width: 768px) {
  .wd-tbtn {
    min-height: 44px;
    min-width: 44px;
    padding: 6px 12px;
  }

  .wd-outline-toggle {
    min-height: 44px;
    padding: 8px 14px;
  }
}

@media (max-width: 640px) {
  .wd-shell {
    padding: 15px;
  }

  .wd-timer {
    width: 100%;
    justify-content: space-between;
    gap: 8px;
  }

  .wd-actions {
    display: grid;
    grid-template-columns: 1fr;
  }
}
</style>
