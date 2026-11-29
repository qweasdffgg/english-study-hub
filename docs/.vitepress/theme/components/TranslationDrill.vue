<script setup lang="ts">
import { computed, onMounted, ref, useId } from 'vue'
import { compareTranslation, scoreComment, type DiffResult } from '../utils/diff'
import { readJSON, removeKey, writeJSON } from '../utils/storage'

export type DrillDirection = 'zh-en' | 'en-zh'

export interface DrillVocabItem {
  term: string
  meaning?: string
  note?: string
}

export interface DrillPointItem {
  title: string
  detail?: string
}

export interface DrillPatternItem {
  pattern: string
  usage?: string
  example?: string
}

interface TextSegment {
  text: string
  highlighted: boolean
}

const props = withDefaults(
  defineProps<{
    /** 源语言段落 */
    source: string
    /** 参考译文 */
    reference: string
    /** 翻译方向：zh-en 汉译英 / en-zh 英译汉 */
    direction?: DrillDirection
    /** 练习标题 */
    title?: string
    /** 核心词汇解析（支持 "term｜释义/用法" 字符串或对象） */
    keyVocab?: Array<string | DrillVocabItem>
    /** 得分点提示（支持 "要点｜说明" 字符串或对象） */
    scoringPoints?: Array<string | DrillPointItem>
    /** 高分句型解析（支持 "句型结构｜用法与迁移说明" 字符串或对象） */
    sentencePatterns?: Array<string | DrillPatternItem>
    /** 可选草稿本地存储键 */
    storageKey?: string
  }>(),
  {
    direction: 'zh-en',
    title: '中英互译练习',
    keyVocab: () => [],
    scoringPoints: () => [],
    sentencePatterns: () => [],
    storageKey: ''
  }
)

const emit = defineEmits<{
  /** 每次提交对照后触发，携带 0–100 的参考贴合度 */
  submitted: [score: number]
}>()

const uid = useId()
const textareaId = `td-input-${uid}`

const userText = ref('')
const submitted = ref(false)
const showHints = ref(false)
const layoutMode = ref<'split' | 'stack'>('split')
const showDiffView = ref(false)
const diffResult = ref<DiffResult | null>(null)
const errorMsg = ref('')

const scoreTone = computed<'high' | 'mid' | 'low'>(() => {
  const s = diffResult.value?.score ?? 0
  if (s >= 75) return 'high'
  if (s >= 50) return 'mid'
  return 'low'
})

const targetLang = computed<'en' | 'zh'>(() => (props.direction === 'zh-en' ? 'en' : 'zh'))
const directionTag = computed(() => (props.direction === 'zh-en' ? '汉译英 ZH → EN' : '英译汉 EN → ZH'))
const draftKey = computed(() =>
  props.storageKey ? `english-study-hub:translation-drill:${props.storageKey}` : ''
)

function splitPair(raw: string): [string, string] {
  const clean = raw.trim()
  const match = clean.match(/^([^｜|]+)[｜|]([\s\S]*)$/)
  if (!match) return [clean, '']
  return [match[1]!.trim(), match[2]!.trim()]
}

const normalizedVocab = computed(() =>
  props.keyVocab
    .map((item) => {
      if (typeof item === 'string') {
        const [term, note] = splitPair(item)
        return { term, meaning: note, note: '' }
      }
      return {
        term: item.term.trim(),
        meaning: (item.meaning ?? '').trim(),
        note: (item.note ?? '').trim()
      }
    })
    .filter((item) => item.term.length > 0)
)

const normalizedPoints = computed(() =>
  props.scoringPoints
    .map((item) => {
      if (typeof item === 'string') {
        const [title, detail] = splitPair(item)
        return { title, detail }
      }
      return {
        title: item.title.trim(),
        detail: (item.detail ?? '').trim()
      }
    })
    .filter((item) => item.title.length > 0)
)

const normalizedPatterns = computed(() =>
  props.sentencePatterns
    .map((item) => {
      if (typeof item === 'string') {
        const [pattern, usage] = splitPair(item)
        return { pattern, usage, example: '' }
      }
      return {
        pattern: item.pattern.trim(),
        usage: (item.usage ?? '').trim(),
        example: (item.example ?? '').trim()
      }
    })
    .filter((item) => item.pattern.length > 0)
)

const wordCount = computed(() => {
  const text = userText.value.trim()
  if (!text) return 0
  if (targetLang.value === 'en') {
    return (text.match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g) ?? []).length
  }
  return Array.from(text.replace(/\s+/g, '')).length
})

/**
 * 提取可用于在译文中匹配高亮的关键词（忽略含省略号 ... 的短语框架，只匹配连续词块）。
 */
const highlightTerms = computed<string[]>(() => {
  const terms: string[] = []
  for (const v of normalizedVocab.value) {
    if (v.term.includes('...')) {
      v.term
        .split('...')
        .map((s) => s.trim())
        .filter((s) => s.length >= 2)
        .forEach((s) => terms.push(s))
    } else if (v.term.length >= 2) {
      terms.push(v.term)
    }
  }
  return [...new Set(terms)].sort((a, b) => b.length - a.length)
})

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function buildHighlightedSegments(text: string): TextSegment[] {
  if (!text || highlightTerms.value.length === 0) {
    return [{ text, highlighted: false }]
  }
  const pattern = highlightTerms.value.map(escapeRegExp).join('|')
  const regex = new RegExp(`(${pattern})`, 'gi')
  const parts = text.split(regex)
  return parts
    .filter((part) => part.length > 0)
    .map((part) => ({
      text: part,
      highlighted: highlightTerms.value.some((t) => t.toLowerCase() === part.toLowerCase())
    }))
}

const referenceSegments = computed(() => buildHighlightedSegments(props.reference))
const userSegments = computed(() => buildHighlightedSegments(userText.value.trim()))

const vocabHitStatus = computed(() => {
  const lowerUser = userText.value.toLowerCase()
  return normalizedVocab.value.map((item) => {
    const parts = item.term
      .split('...')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
    const hit = parts.length > 0 && parts.every((p) => lowerUser.includes(p))
    return { ...item, hit }
  })
})

const hitCount = computed(() => vocabHitStatus.value.filter((v) => v.hit).length)

function onInput(): void {
  errorMsg.value = ''
  if (draftKey.value) {
    writeJSON(draftKey.value, userText.value)
  }
}

function submitCompare(): void {
  const trimmed = userText.value.trim()
  if (!trimmed) {
    errorMsg.value = '请先输入你的译文，再点击「提交对照」。'
    return
  }
  errorMsg.value = ''
  diffResult.value = compareTranslation(trimmed, props.reference, targetLang.value)
  submitted.value = true
  emit('submitted', diffResult.value.score)
}

function revealDirectly(): void {
  errorMsg.value = ''
  diffResult.value = userText.value.trim()
    ? compareTranslation(userText.value.trim(), props.reference, targetLang.value)
    : null
  submitted.value = true
}

function resetDrill(): void {
  userText.value = ''
  submitted.value = false
  showHints.value = false
  diffResult.value = null
  errorMsg.value = ''
  if (draftKey.value) removeKey(draftKey.value)
}

onMounted(() => {
  if (draftKey.value) {
    const saved = readJSON<string>(draftKey.value, '')
    if (saved) userText.value = saved
  }
})
</script>

<template>
  <section class="td-shell" :aria-label="title">
    <header class="td-head">
      <div class="td-head-left">
        <span class="td-badge">{{ directionTag }}</span>
        <h3 class="td-title">{{ title }}</h3>
      </div>
      <span class="td-status-pill" :class="{ 'is-done': submitted }">
        {{ submitted ? '已展开对照' : '参考译文已折叠' }}
      </span>
    </header>

    <div class="td-source-box">
      <p class="td-label">原文段落</p>
      <p class="td-source-text" :class="{ 'is-en': direction === 'en-zh' }">{{ source }}</p>
    </div>

    <div v-if="!submitted && normalizedVocab.length" class="td-hint-wrap">
      <button
        type="button"
        class="td-hint-toggle"
        :aria-expanded="showHints"
        @click="showHints = !showHints"
      >
        <span>💡 {{ showHints ? '收起关键词提示' : `卡壳了？查看关键词提示 (${normalizedVocab.length})` }}</span>
      </button>
      <div v-if="showHints" class="td-hint-chips">
        <span v-for="item in normalizedVocab" :key="item.term" class="td-hint-chip">
          {{ item.term }}
        </span>
      </div>
    </div>

    <div class="td-editor">
      <div class="td-editor-bar">
        <label :for="textareaId" class="td-label">你的译文</label>
        <span class="td-wordcount">
          已输入 {{ wordCount }} {{ targetLang === 'en' ? '词' : '字' }}
        </span>
      </div>

      <textarea
        :id="textareaId"
        v-model="userText"
        class="td-textarea"
        rows="5"
        :placeholder="
          direction === 'zh-en'
            ? '请在此输入英文译文：先确定主干与时态，再组织修饰成分…'
            : '请在此输入中文译文：先拆解从句结构，再按中文语序润色…'
        "
        @input="onInput"
        @keydown.ctrl.enter.prevent="submitCompare"
        @keydown.meta.enter.prevent="submitCompare"
      />

      <p v-if="errorMsg" class="td-error" role="alert">{{ errorMsg }}</p>

      <div class="td-actions">
        <button type="button" class="td-btn td-btn--primary" @click="submitCompare">
          {{ submitted ? '重新提交对照' : '提交对照' }}
        </button>
        <button v-if="!submitted" type="button" class="td-btn" @click="revealDirectly">
          直接看参考译文
        </button>
        <button
          v-if="userText || submitted"
          type="button"
          class="td-btn td-btn--ghost"
          @click="resetDrill"
        >
          清空重练
        </button>
        <span class="td-shortcut-hint" aria-hidden="true">Ctrl / ⌘ + Enter 提交</span>
      </div>
    </div>

    <!-- 提交对照后展开：双栏对照 + 重点词汇高亮 + 得分点解析 -->
    <div v-if="submitted" class="td-result">
      <div class="td-result-bar">
        <div class="td-result-metrics">
          <span v-if="diffResult" class="td-score" :class="`is-${scoreTone}`">
            贴合度 <strong>{{ diffResult.score }}</strong> / 100
            <small>· {{ scoreComment(diffResult.score) }}</small>
          </span>
          <span v-if="normalizedVocab.length" class="td-hit-badge">
            重点词命中 {{ hitCount }} / {{ normalizedVocab.length }}
          </span>
        </div>

        <div class="td-view-controls">
          <button
            type="button"
            class="td-chip td-desktop-only"
            @click="layoutMode = layoutMode === 'split' ? 'stack' : 'split'"
          >
            {{ layoutMode === 'split' ? '切换上下对照' : '切换左右双栏' }}
          </button>
          <button
            v-if="diffResult"
            type="button"
            class="td-chip"
            :class="{ 'is-active': showDiffView }"
            @click="showDiffView = !showDiffView"
          >
            {{ showDiffView ? '切换重点词高亮' : '切换逐词 Diff' }}
          </button>
        </div>
      </div>

      <div class="td-compare" :class="`is-${layoutMode}`">
        <article class="td-pane">
          <h4 class="td-pane-title">你的译文</h4>
          <p v-if="!userText.trim()" class="td-empty">（未输入译文）</p>
          <p v-else-if="showDiffView && diffResult" class="td-pane-body" :class="{ 'is-en': direction === 'zh-en' }">
            <template v-for="(seg, idx) in diffResult.userSegments" :key="idx">
              <span v-if="seg.type === 'same'">{{ seg.text }}</span>
              <del v-else class="td-diff-del">{{ seg.text }}</del>
            </template>
          </p>
          <p v-else class="td-pane-body" :class="{ 'is-en': direction === 'zh-en' }">
            <template v-for="(seg, idx) in userSegments" :key="idx">
              <mark v-if="seg.highlighted" class="td-hit-mark">{{ seg.text }}</mark>
              <template v-else>{{ seg.text }}</template>
            </template>
          </p>
        </article>

        <article class="td-pane td-pane--ref">
          <h4 class="td-pane-title">
            {{ showDiffView ? '参考译文（绿色为漏译部分）' : '参考译文（已高亮核心词汇）' }}
          </h4>
          <p v-if="showDiffView && diffResult" class="td-pane-body" :class="{ 'is-en': direction === 'zh-en' }">
            <template v-for="(seg, idx) in diffResult.refSegments" :key="idx">
              <span v-if="seg.type === 'same'">{{ seg.text }}</span>
              <ins v-else class="td-diff-add">{{ seg.text }}</ins>
            </template>
          </p>
          <p v-else class="td-pane-body" :class="{ 'is-en': direction === 'zh-en' }">
            <template v-for="(seg, idx) in referenceSegments" :key="idx">
              <span v-if="seg.highlighted" class="en-key">{{ seg.text }}</span>
              <template v-else>{{ seg.text }}</template>
            </template>
          </p>
        </article>
      </div>

      <div v-if="vocabHitStatus.length" class="td-section">
        <h4 class="td-section-title">核心词汇与表达解析</h4>
        <ul class="td-vocab-grid">
          <li
            v-for="item in vocabHitStatus"
            :key="item.term"
            class="td-vocab-item"
            :class="{ 'is-hit': item.hit }"
          >
            <div class="td-vocab-top">
              <span class="en-key">{{ item.term }}</span>
              <span class="td-vocab-flag">{{ item.hit ? '✔ 已用到' : '待补充' }}</span>
            </div>
            <p v-if="item.meaning" class="td-vocab-desc">{{ item.meaning }}</p>
            <p v-if="item.note" class="td-vocab-note">{{ item.note }}</p>
          </li>
        </ul>
      </div>

      <div v-if="normalizedPatterns.length" class="td-section">
        <h4 class="td-section-title">高分句型与结构解析</h4>
        <div class="td-pattern-list">
          <div v-for="item in normalizedPatterns" :key="item.pattern" class="td-pattern-card">
            <code class="td-pattern-code">{{ item.pattern }}</code>
            <p v-if="item.usage" class="td-pattern-usage">{{ item.usage }}</p>
            <p v-if="item.example" class="td-pattern-ex">{{ item.example }}</p>
          </div>
        </div>
      </div>

      <div v-if="normalizedPoints.length" class="td-section">
        <h4 class="td-section-title">得分点与避坑提示</h4>
        <ol class="td-points">
          <li v-for="pt in normalizedPoints" :key="pt.title">
            <strong>{{ pt.title }}</strong>
            <span v-if="pt.detail">：{{ pt.detail }}</span>
          </li>
        </ol>
      </div>
    </div>
  </section>
</template>

<style scoped>
.td-shell {
  margin: 24px 0;
  padding: 22px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 18px;
  background: var(--vp-c-bg-soft);
  box-shadow: var(--study-shadow-sm);
}

.td-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 14px;
}

.td-head-left {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}

.td-badge {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.06em;
  color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-soft);
  padding: 3px 9px;
  border-radius: 6px;
}

.td-title {
  margin: 0 !important;
  font-size: 17px !important;
  line-height: 1.3;
}

.td-status-pill {
  font-size: 12px;
  font-weight: 600;
  padding: 3px 10px;
  border-radius: 999px;
  background: var(--vp-c-bg);
  border: 1px solid var(--vp-c-divider);
  color: var(--vp-c-text-3);
}

.td-status-pill.is-done {
  background: var(--study-ok-bg);
  border-color: var(--study-ok-border);
  color: var(--study-ok-text);
}

.td-source-box {
  padding: 16px 18px;
  border-radius: 12px;
  background: var(--study-surface-elevated);
  border: 1px solid var(--vp-c-divider);
  border-left: 4px solid var(--vp-c-brand-1);
  margin-bottom: 16px;
}

.td-label {
  display: block;
  margin: 0 0 6px !important;
  font-size: 12px !important;
  font-weight: 700;
  letter-spacing: 0.04em;
  color: var(--vp-c-text-3);
}

.td-source-text {
  margin: 0 !important;
  font-size: 16px !important;
  line-height: 1.85 !important;
  color: var(--vp-c-text-1);
  white-space: pre-line;
}

.td-source-text.is-en,
.td-pane-body.is-en {
  font-family: var(--en-serif-font);
  font-size: 16.5px !important;
}

.td-hint-wrap {
  margin-bottom: 14px;
}

.td-hint-toggle {
  min-height: 40px;
  padding: 6px 12px;
  border-radius: 10px;
  border: 1px dashed var(--vp-c-divider);
  background: var(--study-surface-elevated);
  color: var(--vp-c-brand-1);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.td-hint-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 10px;
}

.td-hint-chip {
  font-size: 12.5px;
  font-weight: 600;
  padding: 4px 10px;
  border-radius: 999px;
  background: var(--study-key-bg);
  color: var(--study-key-text);
  border: 1px solid var(--study-key-border);
}

.td-editor-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 6px;
}

.td-wordcount {
  font-size: 12px;
  color: var(--vp-c-text-3);
  font-variant-numeric: tabular-nums;
}

.td-textarea {
  width: 100%;
  box-sizing: border-box;
  padding: 12px 14px;
  border-radius: 12px;
  border: 1.5px solid var(--vp-c-divider);
  background: var(--study-surface-elevated);
  color: var(--vp-c-text-1);
  font-size: 16px;
  line-height: 1.75;
  resize: vertical;
  outline: none;
  transition: border-color 0.2s, box-shadow 0.2s;
}

.td-textarea:focus {
  border-color: var(--vp-c-brand-1);
  box-shadow: 0 0 0 3px var(--vp-c-brand-soft);
}

.td-error {
  margin: 8px 0 0 !important;
  font-size: 13px !important;
  color: var(--study-trap-text);
  font-weight: 600;
}

.td-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin-top: 12px;
}

.td-shortcut-hint {
  margin-left: auto;
  font-size: 12px;
  color: var(--vp-c-text-3);
}

.td-btn {
  min-height: 44px;
  padding: 8px 18px;
  border-radius: 10px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg);
  color: var(--vp-c-text-1);
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  transition: transform 0.15s ease, border-color 0.2s;
}

.td-btn:active {
  transform: scale(0.98);
}

.td-btn:hover {
  border-color: var(--vp-c-brand-1);
}

.td-btn--primary {
  background: var(--vp-c-brand-1);
  border-color: var(--vp-c-brand-1);
  color: #ffffff;
}

.td-btn--ghost {
  color: var(--vp-c-text-3);
}

.td-result {
  margin-top: 18px;
  padding-top: 18px;
  border-top: 1px dashed var(--vp-c-divider);
  animation: tdFadeIn 0.2s ease-out;
}

@keyframes tdFadeIn {
  from {
    opacity: 0;
    transform: translateY(4px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.td-result-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 14px;
}

.td-result-metrics {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.td-score {
  display: inline-flex;
  align-items: baseline;
  gap: 5px;
  padding: 4px 11px;
  border-radius: 999px;
  font-size: 13.5px;
  background: var(--vp-c-brand-soft);
  color: var(--vp-c-brand-1);
}

.td-score strong {
  font-size: 17px;
  font-variant-numeric: tabular-nums;
}

.td-score.is-high {
  background: var(--study-ok-bg);
  color: var(--study-ok-text);
}

.td-score.is-low {
  background: var(--study-mark-bg);
  color: var(--study-mark-text);
}

.td-hit-badge {
  font-size: 12.5px;
  font-weight: 600;
  padding: 3px 10px;
  border-radius: 999px;
  background: var(--study-key-bg);
  color: var(--study-key-text);
  border: 1px solid var(--study-key-border);
}

.td-view-controls {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.td-chip {
  min-height: 36px;
  padding: 5px 12px;
  border-radius: 8px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg);
  color: var(--vp-c-text-2);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
}

.td-chip.is-active {
  background: var(--vp-c-brand-soft);
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-brand-1);
}

.td-compare {
  display: grid;
  gap: 12px;
}

.td-compare.is-split {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.td-compare.is-stack {
  grid-template-columns: 1fr;
}

.td-pane {
  padding: 14px 16px;
  border-radius: 12px;
  background: var(--study-surface-elevated);
  border: 1px solid var(--vp-c-divider);
}

.td-pane--ref {
  border-color: var(--study-key-border);
}

.td-pane-title {
  margin: 0 0 8px !important;
  font-size: 13px !important;
  font-weight: 700;
  color: var(--vp-c-text-2);
}

.td-pane-body {
  margin: 0 !important;
  font-size: 15.5px !important;
  line-height: 1.85 !important;
  white-space: pre-line;
  word-break: break-word;
}

.td-empty {
  margin: 0 !important;
  color: var(--vp-c-text-3);
  font-size: 14px !important;
}

.td-hit-mark {
  background: var(--study-ok-bg) !important;
  color: var(--study-ok-text) !important;
  border-bottom: 1.5px solid var(--study-ok-border) !important;
}

.td-diff-del {
  background: var(--study-trap-bg);
  color: var(--study-trap-text);
  text-decoration: line-through;
  padding: 0 3px;
  border-radius: 3px;
}

.td-diff-add {
  background: var(--study-ok-bg);
  color: var(--study-ok-text);
  text-decoration: none;
  padding: 0 3px;
  border-radius: 3px;
}

.td-section {
  margin-top: 16px;
}

.td-section-title {
  margin: 0 0 10px !important;
  font-size: 14.5px !important;
  font-weight: 700;
  color: var(--vp-c-text-1);
}

.td-vocab-grid {
  margin: 0 !important;
  padding: 0 !important;
  list-style: none;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 10px;
}

.td-vocab-item {
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--study-surface-elevated);
  border: 1px solid var(--vp-c-divider);
}

.td-vocab-item.is-hit {
  border-color: var(--study-ok-border);
}

.td-vocab-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 6px;
}

.td-vocab-flag {
  font-size: 11px;
  font-weight: 700;
  color: var(--vp-c-text-3);
}

.td-vocab-item.is-hit .td-vocab-flag {
  color: var(--study-ok-text);
}

.td-vocab-desc,
.td-vocab-note {
  margin: 0 !important;
  font-size: 13px !important;
  line-height: 1.6 !important;
  color: var(--vp-c-text-2);
}

.td-pattern-list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 10px;
}

.td-pattern-card {
  padding: 12px 14px;
  border-radius: 12px;
  background: var(--study-surface-elevated);
  border: 1px solid var(--vp-c-divider);
  border-left: 3.5px solid var(--study-grammar-border);
}

.td-pattern-code {
  display: inline-block;
  max-width: 100%;
  font-family: var(--en-mono-font);
  font-size: 13px;
  font-weight: 700;
  color: var(--study-grammar-title);
  background: var(--study-key-bg);
  padding: 3px 8px;
  border-radius: 6px;
  margin-bottom: 6px;
  overflow-wrap: anywhere;
  word-break: break-word;
}

.td-pattern-usage {
  margin: 0 !important;
  font-size: 13.5px !important;
  line-height: 1.65 !important;
  color: var(--vp-c-text-2);
}

.td-pattern-ex {
  margin: 6px 0 0 !important;
  font-family: var(--en-serif-font);
  font-size: 14px !important;
  line-height: 1.6 !important;
  color: var(--vp-c-text-1);
}

.td-points {
  margin: 0 !important;
  padding-left: 20px !important;
  font-size: 14px;
  line-height: 1.8;
  color: var(--vp-c-text-2);
}

.td-points li {
  margin-bottom: 6px;
}

@media (max-width: 768px) {
  .td-shell {
    padding: 14px;
  }

  .td-desktop-only,
  .td-shortcut-hint {
    display: none;
  }

  .td-hint-toggle {
    min-height: 44px;
    padding: 8px 14px;
  }

  .td-chip {
    min-height: 44px;
    padding: 8px 14px;
    font-size: 13px;
  }

  .td-compare.is-split {
    grid-template-columns: 1fr;
  }

  .td-actions {
    display: grid;
    grid-template-columns: 1fr;
  }
}
</style>
