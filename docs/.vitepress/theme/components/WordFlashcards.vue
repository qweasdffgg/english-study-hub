<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { words, type WordLevel } from '../data/words'
import { readJSON, writeJSON } from '../utils/storage'

const props = withDefaults(
  defineProps<{
    level?: WordLevel | 'all'
    limit?: number
  }>(),
  { level: 'all', limit: 30 }
)

const KNOWN_KEY = 'english-studio:vocab-known'

const knownIds = ref<string[]>([])
const index = ref(0)
const revealed = ref(false)
const seed = ref(0)
const mounted = ref(false)

const deck = computed(() => {
  const pool = words.filter((word) => props.level === 'all' || word.level === props.level)
  if (!seed.value) return pool.slice(0, props.limit)

  const shuffled = [...pool]
  let state = seed.value
  const random = () => {
    state = (state * 1_664_525 + 1_013_904_223) % 4_294_967_296
    return state / 4_294_967_296
  }
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1))
    ;[shuffled[i], shuffled[j]] = [shuffled[j]!, shuffled[i]!]
  }
  return shuffled.slice(0, props.limit)
})

const current = computed(() => deck.value[index.value])
const isKnown = computed(() => (current.value ? knownIds.value.includes(current.value.id) : false))
const knownInDeck = computed(() => deck.value.filter((word) => knownIds.value.includes(word.id)).length)
const progress = computed(() =>
  deck.value.length ? Math.round((knownInDeck.value / deck.value.length) * 100) : 0
)

onMounted(() => {
  knownIds.value = readJSON<string[]>(KNOWN_KEY, [])
  mounted.value = true
  window.addEventListener('keydown', onKeydown)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
})

function persist() {
  writeJSON(KNOWN_KEY, knownIds.value)
}

function go(step: number) {
  if (!deck.value.length) return
  index.value = (index.value + step + deck.value.length) % deck.value.length
  revealed.value = false
}

function markKnown() {
  if (!current.value) return
  if (!knownIds.value.includes(current.value.id)) {
    knownIds.value = [...knownIds.value, current.value.id]
    persist()
  }
  go(1)
}

function markUnknown() {
  if (!current.value) return
  knownIds.value = knownIds.value.filter((id) => id !== current.value!.id)
  persist()
  go(1)
}

function shuffle() {
  seed.value = Date.now()
  index.value = 0
  revealed.value = false
}

function resetDeckProgress() {
  const ids = new Set(deck.value.map((word) => word.id))
  knownIds.value = knownIds.value.filter((id) => !ids.has(id))
  persist()
  index.value = 0
  revealed.value = false
}

function speak() {
  if (!current.value || typeof window === 'undefined' || !('speechSynthesis' in window)) return
  const utterance = new SpeechSynthesisUtterance(current.value.word)
  utterance.lang = 'en-US'
  utterance.rate = 0.9
  window.speechSynthesis.cancel()
  window.speechSynthesis.speak(utterance)
}

function onKeydown(event: KeyboardEvent) {
  const target = event.target as HTMLElement | null
  if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return
  if (event.key === 'ArrowRight') go(1)
  if (event.key === 'ArrowLeft') go(-1)
}

const levelLabel = computed(() => {
  if (!current.value) return ''
  return current.value.level === 'cet6' ? 'CET-6' : '考研'
})
</script>

<template>
  <section class="word-cards" aria-label="单词卡片">
    <header class="word-cards__bar">
      <div class="word-cards__progress">
        <div class="word-cards__bar-track"><span :style="{ width: `${progress}%` }" /></div>
        <p>已掌握 <strong>{{ mounted ? knownInDeck : 0 }}</strong> / {{ deck.length }} · {{ progress }}%</p>
      </div>
      <div class="word-cards__tools">
        <button type="button" class="is-ghost" @click="shuffle">打乱顺序</button>
        <button type="button" class="is-ghost" @click="resetDeckProgress">重置本组</button>
      </div>
    </header>

    <article v-if="current" class="word-card">
      <div class="word-card__meta">
        <span class="word-card__level">{{ levelLabel }}</span>
        <span class="word-card__count">{{ String(index + 1).padStart(2, '0') }} / {{ String(deck.length).padStart(2, '0') }}</span>
      </div>

      <div class="word-card__head">
        <div>
          <h3 class="word-card__word">{{ current.word }}</h3>
          <p class="word-card__phonetic">
            {{ current.phonetic }}
            <button type="button" class="word-card__speak" title="朗读单词" @click="speak">🔊</button>
          </p>
        </div>
        <button
          v-if="mounted && isKnown"
          type="button"
          class="word-card__badge"
          title="点击取消掌握标记"
          @click="markUnknown"
        >
          已掌握 ✓
        </button>
      </div>

      <div v-if="current.tags.length" class="word-card__tags">
        <span v-for="tag in current.tags" :key="tag">{{ tag }}</span>
      </div>

      <button v-if="!revealed" type="button" class="word-card__reveal" @click="revealed = true">
        <span>先在心里造个句子</span>
        <strong>显示释义</strong>
      </button>

      <div v-else class="word-card__body">
        <p class="word-card__meaning"><em>{{ current.pos }}</em> {{ current.meaning }}</p>
        <blockquote class="word-card__example">
          <p>{{ current.example }}</p>
          <p class="word-card__example-zh">{{ current.exampleZh }}</p>
        </blockquote>
      </div>

      <footer class="word-card__actions">
        <button type="button" class="is-unknown" @click="markUnknown">还不认识</button>
        <div class="word-card__nav">
          <button type="button" class="is-ghost" aria-label="上一个" @click="go(-1)">←</button>
          <button type="button" class="is-known" @click="markKnown">认识了</button>
          <button type="button" class="is-ghost" aria-label="下一个" @click="go(1)">→</button>
        </div>
      </footer>
    </article>

    <p v-else class="word-cards__empty">当前分组还没有词条，去 <code>theme/data/words.ts</code> 里添加吧。</p>

    <p class="word-cards__hint">键盘 ← → 可以切换卡片；掌握状态保存在浏览器本地。</p>
  </section>
</template>

<style scoped>
.word-cards {
  margin: 24px 0;
}

.word-cards__bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
  margin-bottom: 14px;
}

.word-cards__progress {
  flex: 1 1 240px;
  min-width: 200px;
}

.word-cards__bar-track {
  height: 5px;
  border-radius: 999px;
  background: var(--vp-c-default-soft);
  overflow: hidden;
}

.word-cards__bar-track span {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, var(--vp-c-brand-1), #22a2a2);
  transition: width 0.35s ease;
}

.word-cards__progress p {
  margin: 7px 0 0;
  font-size: 12.5px;
  color: var(--vp-c-text-2);
}

.word-cards__progress strong {
  color: var(--vp-c-text-1);
}

.word-cards__tools {
  display: flex;
  gap: 6px;
}

.word-cards__tools button {
  border: 1px solid var(--vp-c-divider);
  background: transparent;
  color: var(--vp-c-text-2);
  font-size: 12.5px;
  padding: 6px 11px;
  border-radius: 8px;
  cursor: pointer;
  transition: border-color 0.2s, color 0.2s;
}

.word-cards__tools button:hover {
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-brand-1);
}

.word-card {
  border: 1px solid var(--vp-c-divider);
  border-radius: 18px;
  padding: 24px 26px 20px;
  background:
    radial-gradient(120% 120% at 100% 0%, rgba(47, 91, 215, 0.08), transparent 55%),
    var(--vp-c-bg-soft);
}

.word-card__meta {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 12px;
  letter-spacing: 0.08em;
  color: var(--vp-c-text-3);
}

.word-card__level {
  padding: 3px 9px;
  border-radius: 999px;
  background: var(--vp-c-brand-soft);
  color: var(--vp-c-brand-1);
  font-weight: 600;
}

.word-card__count {
  font-variant-numeric: tabular-nums;
}

.word-card__head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
  margin-top: 18px;
}

.word-card__word {
  margin: 0;
  padding: 0;
  border: 0;
  font-size: clamp(34px, 6vw, 46px);
  line-height: 1.1;
  letter-spacing: -0.02em;
  font-family: Georgia, 'Times New Roman', 'Songti SC', serif;
}

.word-card__phonetic {
  margin: 8px 0 0;
  font-size: 14px;
  color: var(--vp-c-text-2);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}

.word-card__speak {
  border: 0;
  background: transparent;
  cursor: pointer;
  font-size: 15px;
  margin-left: 4px;
  line-height: 1;
  opacity: 0.75;
}

.word-card__speak:hover {
  opacity: 1;
}

.word-card__badge {
  border: 0;
  background: rgba(34, 162, 162, 0.14);
  color: #17807f;
  font-size: 12px;
  font-weight: 600;
  padding: 6px 10px;
  border-radius: 999px;
  cursor: pointer;
  white-space: nowrap;
}

.word-card__tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 16px;
}

.word-card__tags span {
  font-size: 11.5px;
  color: var(--vp-c-text-2);
  background: var(--vp-c-default-soft);
  border-radius: 6px;
  padding: 3px 8px;
}

.word-card__reveal {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  width: 100%;
  margin-top: 26px;
  padding: 26px 16px;
  border: 1px dashed var(--vp-c-divider);
  border-radius: 12px;
  background: transparent;
  cursor: pointer;
  color: var(--vp-c-text-3);
  font-size: 13px;
  transition: border-color 0.2s, color 0.2s;
}

.word-card__reveal strong {
  color: var(--vp-c-brand-1);
  font-size: 14px;
}

.word-card__reveal:hover {
  border-color: var(--vp-c-brand-1);
}

.word-card__body {
  margin-top: 22px;
}

.word-card__meaning {
  margin: 0 0 14px;
  font-size: 17px;
  line-height: 1.7;
  color: var(--vp-c-text-1);
}

.word-card__meaning em {
  font-style: normal;
  font-size: 13px;
  color: var(--vp-c-text-3);
  margin-right: 6px;
}

.word-card__example {
  margin: 0;
  padding: 14px 18px;
  border-left: 3px solid var(--vp-c-brand-1);
  border-radius: 0 10px 10px 0;
  background: var(--vp-c-bg);
}

.word-card__example p {
  margin: 0;
  font-size: 14.5px;
  line-height: 1.75;
  color: var(--vp-c-text-1);
}

.word-card__example-zh {
  margin-top: 6px !important;
  font-size: 13.5px !important;
  color: var(--vp-c-text-2) !important;
}

.word-card__actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  margin-top: 24px;
  padding-top: 16px;
  border-top: 1px dashed var(--vp-c-divider);
}

.word-card__actions button {
  border-radius: 9px;
  font-size: 13.5px;
  cursor: pointer;
  transition: background-color 0.2s, border-color 0.2s, color 0.2s;
}

.word-card__actions .is-unknown {
  border: 1px solid var(--vp-c-divider);
  background: transparent;
  color: var(--vp-c-text-2);
  padding: 8px 16px;
}

.word-card__actions .is-unknown:hover {
  border-color: #d97a7a;
  color: #c05050;
}

.word-card__actions .is-ghost {
  border: 1px solid transparent;
  background: transparent;
  color: var(--vp-c-text-2);
  padding: 8px 10px;
}

.word-card__actions .is-ghost:hover {
  background: var(--vp-c-default-soft);
}

.word-card__actions .is-known {
  border: 1px solid transparent;
  background: var(--vp-c-brand-1);
  color: #fff;
  padding: 8px 18px;
  font-weight: 600;
}

.word-card__actions .is-known:hover {
  background: var(--vp-c-brand-2);
}

.word-card__nav {
  display: flex;
  align-items: center;
  gap: 4px;
}

.word-cards__empty {
  padding: 32px;
  text-align: center;
  border: 1px dashed var(--vp-c-divider);
  border-radius: 14px;
  color: var(--vp-c-text-2);
}

.word-cards__hint {
  margin: 10px 0 0;
  font-size: 12px;
  color: var(--vp-c-text-3);
  text-align: right;
}

@media (max-width: 480px) {
  .word-card {
    padding: 20px 18px 16px;
  }

  .word-card__actions {
    flex-direction: column-reverse;
    align-items: stretch;
  }

  .word-card__nav {
    justify-content: space-between;
  }
}
</style>