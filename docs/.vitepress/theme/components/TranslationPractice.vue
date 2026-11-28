<script setup lang="ts">
import { computed, nextTick, ref, useId } from 'vue'
import { compareTranslation, scoreComment, type DiffResult } from '../utils/diff'

type Direction = 'zh-en' | 'en-zh'

interface HintObject {
  term: string
  note?: string
}

interface GrammarTrapObject {
  title: string
  detail?: string
}

/** 字符串写法用「｜」分隔，例如 "pocket parks｜口袋公园"。 */
type HintInput = string | HintObject
type GrammarTrapInput = string | GrammarTrapObject

interface Hint {
  term: string
  note: string
}

interface GrammarTrap {
  title: string
  detail: string
}

const props = withDefaults(
  defineProps<{
    /** zh-en = 汉译英，en-zh = 英译汉 */
    direction: Direction
    /** 原题文本，可包含换行 */
    sourceText: string
    /** 高分参考译文 */
    reference: string
    hints?: HintInput[]
    grammarTraps?: GrammarTrapInput[]
    /** 题目标题，例如「CET-6 · 汉译英段落」 */
    title?: string
  }>(),
  {
    hints: () => [],
    grammarTraps: () => [],
    title: ''
  }
)

const uid = useId()
const textareaId = `tp-input-${uid}`
const tipId = `tp-tip-${uid}`
const errorId = `tp-error-${uid}`

const input = ref('')
const submittedText = ref('')
const result = ref<DiffResult | null>(null)
const error = ref('')
const textareaRef = ref<HTMLTextAreaElement | null>(null)
const resultRoot = ref<HTMLElement | null>(null)

const submitted = computed(() => result.value !== null)
const isStale = computed(
  () => submitted.value && input.value.trim() !== submittedText.value
)

const directionLabel = computed(() => (props.direction === 'zh-en' ? '汉译英' : '英译汉'))
const sourceLanguage = computed(() => (props.direction === 'zh-en' ? '中文' : '英文'))
const targetLanguage = computed(() => (props.direction === 'zh-en' ? '英文' : '中文'))
const lang = computed<'en' | 'zh'>(() => (props.direction === 'zh-en' ? 'en' : 'zh'))

const placeholder = computed(() =>
  props.direction === 'zh-en'
    ? '用英文写下你的译文：先把主干立住，再处理定语、状语和连接词…'
    : '用中文写下你的译文：先求准确，再按中文习惯调整语序…'
)

const displayTitle = computed(
  () => props.title || (props.direction === 'zh-en' ? '汉译英练习' : '英译汉练习')
)

const count = computed(() => {
  const text = input.value.trim()
  if (!text) return 0
  if (lang.value === 'en') {
    return (text.match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g) ?? []).length
  }
  return Array.from(text.replace(/\s+/g, '')).length
})

const countUnit = computed(() => (lang.value === 'en' ? '个英文词' : '个汉字'))
const describedBy = computed(() =>
  error.value ? `${tipId} ${errorId}` : tipId
)

/** 同时支持对象写法与「term｜note」字符串写法，页面模板可以写得很轻。 */
function splitPair(raw: string): [string, string] {
  const normalized = raw.trim()
  const match = normalized.match(/^([^｜|]+)[｜|]([\s\S]*)$/)
  if (!match) return [normalized, '']
  return [match[1]!.trim(), match[2]!.trim()]
}

const hints = computed<Hint[]>(() =>
  props.hints
    .map((item) => {
      if (typeof item === 'string') {
        const [term, note] = splitPair(item)
        return { term, note }
      }
      return { term: (item.term ?? '').trim(), note: (item.note ?? '').trim() }
    })
    .filter((item) => item.term)
)

const traps = computed<GrammarTrap[]>(() =>
  props.grammarTraps
    .map((item) => {
      if (typeof item === 'string') {
        const [title, detail] = splitPair(item)
        return { title, detail }
      }
      return {
        title: (item.title ?? '').trim(),
        detail: (item.detail ?? '').trim()
      }
    })
    .filter((item) => item.title)
)

function clearError(): void {
  if (error.value) error.value = ''
}

function focusEditor(): void {
  nextTick(() => {
    textareaRef.value?.focus()
  })
}

async function submit(): Promise<void> {
  const text = input.value.trim()
  if (!text) {
    error.value = '先写下你的译文，再提交对照。'
    result.value = null
    submittedText.value = ''
    focusEditor()
    return
  }

  error.value = ''
  submittedText.value = text
  result.value = compareTranslation(text, props.reference, lang.value)

  await nextTick()
  resultRoot.value?.focus({ preventScroll: true })
}

function clearAll(): void {
  input.value = ''
  submittedText.value = ''
  result.value = null
  error.value = ''
  focusEditor()
}

function handleShortcut(event: KeyboardEvent): void {
  if (event.isComposing) return
  if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
    event.preventDefault()
    void submit()
  }
}
</script>

<template>
  <section class="tp" aria-label="翻译自测">
    <div class="tp-shell">
      <header class="tp-head">
        <div class="tp-kicker">
          <span class="tp-badge">{{ directionLabel }}</span>
          <span class="tp-title">{{ displayTitle }}</span>
        </div>
        <span class="tp-direction">把{{ sourceLanguage }}译成{{ targetLanguage }}</span>
      </header>

      <div class="tp-source">
        <span class="tp-label">原题</span>
        <p :class="{ 'is-en': direction === 'en-zh' }">{{ sourceText }}</p>
      </div>

      <div class="tp-editor">
        <div class="tp-editor__head">
          <label class="tp-label" :for="textareaId">你的译文</label>
          <span class="tp-count">{{ count }} {{ countUnit }}</span>
        </div>

        <textarea
          :id="textareaId"
          ref="textareaRef"
          v-model="input"
          class="tp-textarea"
          rows="6"
          spellcheck="false"
          :placeholder="placeholder"
          :aria-invalid="Boolean(error)"
          :aria-describedby="describedBy"
          @input="clearError"
          @keydown="handleShortcut"
        />

        <p v-if="error" :id="errorId" class="tp-error" role="alert">{{ error }}</p>
        <p :id="tipId" class="tp-tip">Ctrl / ⌘ + Enter 也可提交。先成句，再润色。</p>

        <div class="tp-actions">
          <button type="button" class="tp-btn tp-btn--primary" @click="submit()">
            {{ submitted ? '重新提交并更新对照' : '提交并对照解析' }}
          </button>
          <button type="button" class="tp-btn tp-btn--ghost" @click="clearAll">
            清空重写
          </button>
        </div>
      </div>

      <section
        v-if="result"
        ref="resultRoot"
        class="tp-result"
        tabindex="-1"
        aria-label="译文的对照解析"
      >
        <div class="tp-result__head">
          <span class="tp-label">对照解析</span>
          <span v-if="isStale" class="tp-stale" role="status">译文已修改，重新提交可更新对比</span>
        </div>

        <div class="tp-coverage" role="status" aria-live="polite">
          <div class="tp-coverage__head">
            <span class="tp-coverage__score">{{ result.score }}%</span>
            <span>参考要点覆盖</span>
            <span class="tp-coverage__facts">{{ result.matched }} / {{ result.total }} 个实词</span>
          </div>
          <div class="tp-coverage__bar" aria-hidden="true">
            <span :style="{ width: `${result.score}%` }" />
          </div>
          <p class="tp-coverage__note">
            {{ scoreComment(result.score) }} 覆盖率只检查字面重合，不代表译文唯一正确。
          </p>
        </div>

        <div class="tp-compare">
          <article class="tp-panel">
            <div class="tp-panel__head">
              <span class="tp-label">你的译文</span>
              <span v-if="isStale" class="tp-panel__flag">上次提交</span>
            </div>
            <p class="tp-text" :class="{ 'is-en': lang === 'en' }">
              <span
                v-for="(segment, index) in result.userSegments"
                :key="`user-${index}`"
                :class="`tp-diff--${segment.type}`"
              >{{ segment.text }}</span>
            </p>
          </article>

          <article class="tp-panel tp-panel--reference">
            <div class="tp-panel__head">
              <span class="tp-label">参考译文</span>
            </div>
            <p class="tp-text" :class="{ 'is-en': lang === 'en' }">
              <span
                v-for="(segment, index) in result.refSegments"
                :key="`ref-${index}`"
                :class="`tp-diff--${segment.type}`"
              >{{ segment.text }}</span>
            </p>
          </article>
        </div>

        <p class="tp-legend">
          <span class="tp-legend__extra">红色删除线</span>
          是你多写或改写的部分，
          <span class="tp-legend__missing">绿色高亮</span>
          是参考译文里被你漏掉的部分。
        </p>

        <div v-if="traps.length" class="tp-details">
          <details open>
            <summary>
              <span>语法排雷</span>
              <span class="tp-details__count">{{ traps.length }} 个易错点</span>
            </summary>
            <ol class="tp-traps">
              <li v-for="(trap, index) in traps" :key="`trap-${index}`" class="tp-trap">
                <span class="tp-trap__index">{{ String(index + 1).padStart(2, '0') }}</span>
                <div>
                  <h4>{{ trap.title }}</h4>
                  <p v-if="trap.detail">{{ trap.detail }}</p>
                </div>
              </li>
            </ol>
          </details>
        </div>

        <div v-if="hints.length" class="tp-details">
          <details open>
            <summary>
              <span>关键词块</span>
              <span class="tp-details__count">{{ hints.length }} 个表达</span>
            </summary>
            <ul class="tp-hints">
              <li v-for="(hint, index) in hints" :key="`hint-${index}`" class="tp-hint">
                <code>{{ hint.term }}</code>
                <span v-if="hint.note">{{ hint.note }}</span>
              </li>
            </ul>
          </details>
        </div>

        <p class="tp-foot">
          先找出自己漏掉的信息，再比较句式和搭配；不要直接把参考译文抄一遍。
        </p>
      </section>
    </div>
  </section>
</template>

<style scoped>
.tp {
  --tp-extra: #c05050;
  --tp-missing: #17807f;
  --tp-extra-soft: rgba(192, 80, 80, 0.11);
  --tp-missing-soft: rgba(34, 162, 162, 0.13);

  margin: 24px 0;
}

.dark .tp {
  --tp-extra: #ff9a9a;
  --tp-missing: #4fd1cd;
  --tp-extra-soft: rgba(255, 154, 154, 0.12);
  --tp-missing-soft: rgba(79, 209, 205, 0.12);
}

.tp-shell {
  padding: 22px 24px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 16px;
  background: var(--vp-c-bg-soft);
}

.tp-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.tp-kicker {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  min-width: 0;
}

.tp-badge {
  flex: none;
  padding: 3px 9px;
  border-radius: 6px;
  background: var(--vp-c-brand-soft);
  color: var(--vp-c-brand-1);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.04em;
}

.tp-title {
  margin: 0;
  color: var(--vp-c-text-1);
  font-size: 14px;
  font-weight: 650;
  line-height: 1.5;
}

.tp-direction {
  color: var(--vp-c-text-3);
  font-size: 12px;
  white-space: nowrap;
}

.tp-source {
  margin: 18px 0 20px;
  padding: 14px 16px;
  border-left: 3px solid var(--vp-c-brand-1);
  border-radius: 0 10px 10px 0;
  background: var(--vp-c-bg);
}

.tp-label {
  display: block;
  color: var(--vp-c-text-3);
  font-size: 11px;
  font-weight: 650;
  letter-spacing: 0.1em;
  line-height: 1.4;
  text-transform: uppercase;
}

.tp-source p {
  margin: 7px 0 0;
  color: var(--vp-c-text-1);
  font-size: 17px;
  line-height: 1.85;
  white-space: pre-line;
}

.tp-source p.is-en {
  font-family: Georgia, 'Times New Roman', 'Songti SC', serif;
}

.tp-editor__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 7px;
}

.tp-count {
  color: var(--vp-c-text-3);
  font-size: 11.5px;
  font-variant-numeric: tabular-nums;
}

.tp-textarea {
  box-sizing: border-box;
  width: 100%;
  min-height: 150px;
  padding: 14px 16px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 12px;
  outline: none;
  background: var(--vp-c-bg);
  color: var(--vp-c-text-1);
  font-family: inherit;
  font-size: 14.5px;
  line-height: 1.85;
  resize: vertical;
  transition: border-color 0.2s, box-shadow 0.2s;
}

.tp-textarea:focus {
  border-color: var(--vp-c-brand-1);
  box-shadow: 0 0 0 3px var(--vp-c-brand-soft);
}

.tp-textarea::placeholder {
  color: var(--vp-c-text-3);
}

.tp-error {
  margin: 8px 0 0;
  color: var(--tp-extra);
  font-size: 12.5px;
  line-height: 1.6;
}

.tp-tip {
  margin: 7px 0 0;
  color: var(--vp-c-text-3);
  font-size: 11.5px;
  line-height: 1.6;
}

.tp-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 14px;
}

.tp-btn {
  padding: 9px 16px;
  border: 1px solid transparent;
  border-radius: 9px;
  font-family: inherit;
  font-size: 13px;
  font-weight: 600;
  line-height: 1.4;
  cursor: pointer;
  transition: background-color 0.2s, border-color 0.2s, color 0.2s;
}

.tp-btn--primary {
  background: var(--vp-c-brand-1);
  color: #fff;
}

.tp-btn--primary:hover {
  background: var(--vp-c-brand-2);
}

.tp-btn--ghost {
  border-color: var(--vp-c-divider);
  background: transparent;
  color: var(--vp-c-text-2);
}

.tp-btn--ghost:hover {
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-brand-1);
}

.tp-btn:focus-visible {
  outline: 2px solid var(--vp-c-brand-1);
  outline-offset: 2px;
}

.tp-result {
  margin-top: 22px;
  padding-top: 18px;
  border-top: 1px dashed var(--vp-c-divider);
}

.tp-result:focus {
  outline: none;
}

.tp-result__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.tp-stale {
  padding: 3px 8px;
  border-radius: 6px;
  background: var(--vp-c-warning-soft);
  color: var(--vp-c-warning-1);
  font-size: 11.5px;
  line-height: 1.4;
}

.tp-coverage {
  margin-top: 12px;
  padding: 13px 15px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 11px;
  background: var(--vp-c-bg);
}

.tp-coverage__head {
  display: flex;
  align-items: baseline;
  gap: 7px;
  flex-wrap: wrap;
  color: var(--vp-c-text-2);
  font-size: 12px;
}

.tp-coverage__score {
  color: var(--vp-c-brand-1);
  font-size: 26px;
  font-weight: 750;
  line-height: 1;
  font-variant-numeric: tabular-nums;
}

.tp-coverage__facts {
  margin-left: auto;
  color: var(--vp-c-text-3);
  font-variant-numeric: tabular-nums;
}

.tp-coverage__bar {
  height: 5px;
  margin-top: 9px;
  overflow: hidden;
  border-radius: 999px;
  background: var(--vp-c-default-soft);
}

.tp-coverage__bar span {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, var(--vp-c-brand-1), var(--vp-c-tip-1));
  transition: width 0.35s ease;
}

.tp-coverage__note {
  margin: 8px 0 0;
  color: var(--vp-c-text-3);
  font-size: 11.5px;
  line-height: 1.65;
}

.tp-compare {
  display: grid;
  gap: 10px;
  margin-top: 14px;
}

.tp-panel {
  padding: 12px 15px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 11px;
  background: var(--vp-c-bg);
}

.tp-panel--reference {
  border-left: 3px solid var(--tp-missing);
}

.tp-panel__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.tp-panel__flag {
  color: var(--vp-c-text-3);
  font-size: 10.5px;
}

.tp-text {
  margin: 7px 0 0;
  color: var(--vp-c-text-1);
  font-size: 14.5px;
  line-height: 1.9;
  white-space: pre-wrap;
  word-break: break-word;
}

.tp-text.is-en {
  font-family: Georgia, 'Times New Roman', 'Songti SC', serif;
}

.tp-diff--extra {
  color: var(--tp-extra);
  background: var(--tp-extra-soft);
  border-radius: 2px;
  text-decoration: line-through;
  text-decoration-color: var(--tp-extra);
}

.tp-diff--missing {
  color: var(--tp-missing);
  background: var(--tp-missing-soft);
  border-radius: 2px;
}

.tp-legend {
  margin: 9px 0 0;
  color: var(--vp-c-text-3);
  font-size: 11.5px;
  line-height: 1.65;
}

.tp-legend__extra {
  color: var(--tp-extra);
  font-weight: 600;
}

.tp-legend__missing {
  color: var(--tp-missing);
  font-weight: 600;
}

.tp-details {
  margin-top: 13px;
  overflow: hidden;
  border: 1px solid var(--vp-c-divider);
  border-radius: 11px;
  background: var(--vp-c-bg);
}

.tp-details summary {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 11px 15px;
  color: var(--vp-c-text-1);
  font-size: 13px;
  font-weight: 650;
  line-height: 1.5;
  cursor: pointer;
  list-style: none;
  user-select: none;
}

.tp-details summary::-webkit-details-marker {
  display: none;
}

.tp-details summary::after {
  content: '展开';
  margin-left: auto;
  color: var(--vp-c-text-3);
  font-size: 11px;
  font-weight: 400;
}

.tp-details details[open] summary::after {
  content: '收起';
}

.tp-details__count {
  color: var(--vp-c-text-3);
  font-size: 11px;
  font-weight: 400;
}

.tp-traps {
  margin: 0;
  padding: 0 15px 8px;
  list-style: none;
}

.tp-trap {
  display: grid;
  grid-template-columns: 25px minmax(0, 1fr);
  gap: 9px;
  padding: 10px 0;
  border-top: 1px dashed var(--vp-c-divider);
}

.tp-trap__index {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 22px;
  border-radius: 6px;
  background: var(--vp-c-brand-soft);
  color: var(--vp-c-brand-1);
  font-size: 10.5px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.tp-trap h4 {
  margin: 0;
  color: var(--vp-c-text-1);
  font-size: 13px;
  font-weight: 650;
  line-height: 1.55;
}

.tp-trap p {
  margin: 3px 0 0;
  color: var(--vp-c-text-2);
  font-size: 12.5px;
  line-height: 1.75;
}

.tp-hints {
  display: grid;
  gap: 8px;
  margin: 0;
  padding: 2px 15px 15px;
  list-style: none;
}

.tp-hint {
  padding: 9px 11px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 9px;
  background: var(--vp-c-bg-soft);
}

.tp-hint code {
  display: inline-block;
  padding: 1px 5px;
  border-radius: 4px;
  background: var(--vp-c-brand-soft);
  color: var(--vp-c-brand-1);
  font-size: 12px;
  font-weight: 600;
}

.tp-hint span {
  display: block;
  margin-top: 4px;
  color: var(--vp-c-text-2);
  font-size: 12px;
  line-height: 1.65;
}

.tp-foot {
  margin: 10px 0 0;
  color: var(--vp-c-text-3);
  font-size: 11.5px;
  line-height: 1.65;
}

@media (min-width: 640px) {
  .tp-hints {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 640px) {
  .tp-shell {
    padding: 18px 16px;
    border-radius: 13px;
  }

  .tp-head {
    align-items: flex-start;
  }

  .tp-direction {
    white-space: normal;
  }

  .tp-source {
    padding: 12px 13px;
  }

  .tp-source p {
    font-size: 16px;
  }

  .tp-actions {
    flex-direction: column;
  }

  .tp-btn {
    width: 100%;
    min-height: 42px;
  }

  .tp-coverage__facts {
    margin-left: 0;
    flex-basis: 100%;
  }

  .tp-panel {
    padding: 11px 12px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .tp-btn,
  .tp-textarea,
  .tp-coverage__bar span {
    transition: none;
  }
}
</style>