<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { sentences, type SentenceLevel } from '../data/sentences'
import { readJSON, writeJSON } from '../utils/storage'

const props = withDefaults(defineProps<{ level?: SentenceLevel | 'all' }>(), { level: 'all' })

const MASTERED_KEY = 'english-studio:sentences-mastered'

const filter = ref<SentenceLevel | 'all'>(props.level)
const mastered = ref<string[]>([])
const expanded = ref<string[]>([])
const hideMastered = ref(false)
const mounted = ref(false)
const speechSupported = ref(false)
const speakingId = ref('')

onMounted(() => {
  mastered.value = readJSON<string[]>(MASTERED_KEY, [])
  speechSupported.value = 'speechSynthesis' in window
  mounted.value = true
})

onBeforeUnmount(() => {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel()
  }
})

function speakSentence(id: string, text: string): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
  if (speakingId.value === id) {
    window.speechSynthesis.cancel()
    speakingId.value = ''
    return
  }
  window.speechSynthesis.cancel()
  const utter = new SpeechSynthesisUtterance(text)
  utter.lang = 'en-US'
  utter.rate = 0.92
  const voices = window.speechSynthesis.getVoices()
  const voice =
    voices.find((v) => v.lang.toLowerCase() === 'en-us') ??
    voices.find((v) => v.lang.toLowerCase().startsWith('en'))
  if (voice) utter.voice = voice
  speakingId.value = id
  utter.onend = () => {
    speakingId.value = ''
  }
  utter.onerror = () => {
    speakingId.value = ''
  }
  window.speechSynthesis.speak(utter)
}

const visible = computed(() =>
  sentences.filter((item) => {
    if (filter.value !== 'all' && item.level !== filter.value) return false
    if (hideMastered.value && mastered.value.includes(item.id)) return false
    return true
  })
)

const stats = computed(() => ({
  total: sentences.length,
  done: mounted.value ? mastered.value.filter((id) => sentences.some((s) => s.id === id)).length : 0
}))

const counts = computed(() => ({
  all: sentences.length,
  cet6: sentences.filter((s) => s.level === 'cet6').length,
  kaoyan: sentences.filter((s) => s.level === 'kaoyan').length
}))

function toggleExpand(id: string) {
  expanded.value = expanded.value.includes(id)
    ? expanded.value.filter((item) => item !== id)
    : [...expanded.value, id]
}

function toggleMastered(id: string) {
  const next = mastered.value.includes(id)
    ? mastered.value.filter((item) => item !== id)
    : [...mastered.value, id]
  mastered.value = next
  writeJSON(MASTERED_KEY, next)
}

const filters: Array<{ value: SentenceLevel | 'all'; label: string }> = [
  { value: 'all', label: '全部' },
  { value: 'cet6', label: '六级' },
  { value: 'kaoyan', label: '考研' }
]
</script>

<template>
  <section class="sentence-deck" aria-label="长难句库">
    <header class="sentence-deck__bar">
      <div class="sentence-deck__filters" role="tablist" aria-label="按考试筛选">
        <button
          v-for="item in filters"
          :key="item.value"
          type="button"
          role="tab"
          :aria-selected="filter === item.value"
          :class="{ 'is-active': filter === item.value }"
          @click="filter = item.value"
        >
          {{ item.label }}<span>{{ counts[item.value] }}</span>
        </button>
      </div>
      <div class="sentence-deck__meta">
        <span>已掌握 {{ stats.done }} / {{ stats.total }}</span>
        <label class="sentence-deck__toggle">
          <input v-model="hideMastered" type="checkbox" />
          只看未掌握
        </label>
      </div>
    </header>

    <div class="sentence-deck__list">
      <article
        v-for="item in visible"
        :key="item.id"
        class="sentence-card"
        :class="{ 'is-mastered': mastered.includes(item.id) }"
      >
        <header class="sentence-card__head">
          <div class="sentence-card__meta">
            <span class="sentence-card__level">{{ item.level === 'cet6' ? 'CET-6' : '考研' }}</span>
            <span class="sentence-card__source">{{ item.source }}</span>
          </div>
          <div class="sentence-card__actions">
            <button
              v-if="mounted && speechSupported"
              type="button"
              class="sentence-card__speak"
              :class="{ 'is-on': speakingId === item.id }"
              @click="speakSentence(item.id, item.en)"
            >
              {{ speakingId === item.id ? '⏹ 停止' : '🔊 朗读' }}
            </button>
            <button
              type="button"
              class="sentence-card__master"
              :class="{ 'is-on': mastered.includes(item.id) }"
              @click="toggleMastered(item.id)"
            >
              {{ mastered.includes(item.id) ? '已掌握 ✓' : '标记掌握' }}
            </button>
          </div>
        </header>

        <p class="sentence-card__en">{{ item.en }}</p>

        <div class="sentence-card__tags">
          <span v-for="tag in item.tags" :key="tag">{{ tag }}</span>
        </div>

        <div v-if="expanded.includes(item.id)" class="sentence-card__body">
          <div class="sentence-card__translation">
            <span class="sentence-card__label">参考译文</span>
            <p>{{ item.zh }}</p>
          </div>

          <div class="sentence-card__parts">
            <span class="sentence-card__label">结构拆解</span>
            <ol>
              <li v-for="part in item.parts" :key="part.label">
                <span class="part-label">{{ part.label }}</span>
                <span class="part-text">{{ part.text }}</span>
              </li>
            </ol>
          </div>

          <div class="sentence-card__points">
            <span class="sentence-card__label">语法点</span>
            <ul>
              <li v-for="point in item.points" :key="point">{{ point }}</li>
            </ul>
          </div>
        </div>

        <footer class="sentence-card__foot">
          <button type="button" class="sentence-card__expand" @click="toggleExpand(item.id)">
            {{ expanded.includes(item.id) ? '收起解析 ↑' : '展开译文与拆解 ↓' }}
          </button>
        </footer>
      </article>

      <p v-if="!visible.length" class="sentence-deck__empty">
        当前筛选下没有句子。取消“只看未掌握”，或去 <code>theme/data/sentences.ts</code> 添加新条目。
      </p>
    </div>
  </section>
</template>

<style scoped>
.sentence-deck {
  margin: 20px 0;
}

.sentence-deck__bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
  margin-bottom: 16px;
}

.sentence-deck__filters {
  display: inline-flex;
  gap: 2px;
  padding: 3px;
  border-radius: 10px;
  background: var(--vp-c-default-soft);
}

.sentence-deck__filters button {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  border: 0;
  background: transparent;
  color: var(--vp-c-text-2);
  font-size: 13px;
  padding: 7px 12px;
  border-radius: 8px;
  cursor: pointer;
  transition: background-color 0.2s, color 0.2s;
}

.sentence-deck__filters button span {
  font-size: 11px;
  color: var(--vp-c-text-3);
  font-variant-numeric: tabular-nums;
}

.sentence-deck__filters button.is-active {
  background: var(--vp-c-bg);
  color: var(--vp-c-brand-1);
  font-weight: 600;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.08);
}

.sentence-deck__filters button.is-active span {
  color: var(--vp-c-brand-1);
}

.sentence-deck__meta {
  display: flex;
  align-items: center;
  gap: 14px;
  font-size: 12.5px;
  color: var(--vp-c-text-3);
}

.sentence-deck__toggle {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  user-select: none;
}

.sentence-deck__toggle input {
  accent-color: var(--vp-c-brand-1);
}

.sentence-deck__list {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.sentence-card {
  border: 1px solid var(--vp-c-divider);
  border-radius: 16px;
  padding: 18px 20px 14px;
  background: var(--study-surface-elevated);
  box-shadow: var(--study-shadow-sm);
  transition: border-color 0.2s, opacity 0.2s;
}

.sentence-card:hover {
  border-color: var(--vp-c-brand-soft);
}

.sentence-card.is-mastered {
  opacity: 0.72;
}

.sentence-card__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.sentence-card__meta {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.sentence-card__level {
  flex: none;
  font-size: 10.5px;
  font-weight: 600;
  letter-spacing: 0.06em;
  color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-soft);
  padding: 3px 7px;
  border-radius: 5px;
}

.sentence-card__source {
  font-size: 12px;
  color: var(--vp-c-text-3);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.sentence-card__actions {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex: none;
}

.sentence-card__speak,
.sentence-card__master {
  flex: none;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-2);
  font-size: 12px;
  font-weight: 600;
  padding: 5px 11px;
  border-radius: 999px;
  cursor: pointer;
  transition: border-color 0.2s, color 0.2s, background-color 0.2s;
}

.sentence-card__speak.is-on {
  border-color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-soft);
  color: var(--vp-c-brand-1);
}

.sentence-card__master.is-on {
  border-color: var(--study-ok-border);
  background: var(--study-ok-bg);
  color: var(--study-ok-text);
  font-weight: 600;
}

.sentence-card__en {
  margin: 14px 0 0;
  font-family: var(--en-serif-font);
  font-size: 17px;
  line-height: 1.85;
  color: var(--vp-c-text-1);
  overflow-wrap: anywhere;
}

.sentence-card__tags {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin-top: 12px;
}

.sentence-card__tags span {
  font-size: 11px;
  color: var(--vp-c-text-3);
  border: 1px solid var(--vp-c-divider);
  border-radius: 5px;
  padding: 2px 7px;
}

.sentence-card__body {
  margin-top: 16px;
  padding-top: 16px;
  border-top: 1px dashed var(--vp-c-divider);
}

.sentence-card__label {
  display: block;
  font-size: 11px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--vp-c-text-3);
  margin-bottom: 6px;
}

.sentence-card__translation {
  padding: 12px 15px;
  border-radius: 10px;
  background: var(--vp-c-bg);
}

.sentence-card__translation p {
  margin: 0;
  font-size: 14px;
  line-height: 1.8;
  color: var(--vp-c-text-1);
}

.sentence-card__parts,
.sentence-card__points {
  margin-top: 16px;
}

.sentence-card__parts ol,
.sentence-card__points ul {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.sentence-card__parts li {
  display: grid;
  grid-template-columns: 92px 1fr;
  gap: 10px;
  font-size: 13px;
  line-height: 1.7;
}

.part-label {
  color: var(--vp-c-brand-1);
  font-weight: 600;
  font-size: 12px;
  padding-top: 1px;
}

.part-text {
  color: var(--vp-c-text-2);
}

.sentence-card__points li {
  position: relative;
  padding-left: 14px;
  font-size: 13px;
  line-height: 1.75;
  color: var(--vp-c-text-2);
}

.sentence-card__points li::before {
  content: '';
  position: absolute;
  left: 0;
  top: 0.72em;
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: var(--vp-c-brand-3);
}

.sentence-card__foot {
  margin-top: 12px;
  padding-top: 8px;
}

.sentence-card__expand {
  border: 0;
  background: transparent;
  color: var(--vp-c-brand-1);
  font-size: 12.5px;
  padding: 4px 0;
  cursor: pointer;
}

.sentence-card__expand:hover {
  text-decoration: underline;
}

.sentence-deck__empty {
  padding: 30px;
  text-align: center;
  border: 1px dashed var(--vp-c-divider);
  border-radius: 14px;
  color: var(--vp-c-text-2);
  font-size: 13.5px;
}

@media (max-width: 768px) {
  .sentence-deck__filters {
    gap: 8px;
  }

  .sentence-deck__filters button {
    min-height: 44px;
    padding: 6px 14px;
  }

  .sentence-deck__toggle {
    min-height: 44px;
    padding: 4px 8px;
  }

  .sentence-card__head {
    flex-wrap: wrap;
  }

  .sentence-card__speak,
  .sentence-card__master,
  .sentence-card__expand {
    min-height: 44px;
    padding: 6px 14px;
  }
}

@media (max-width: 560px) {
  .sentence-card {
    padding: 16px 15px 12px;
  }

  .sentence-card__en {
    font-size: 15.5px;
  }

  .sentence-card__parts li {
    grid-template-columns: 1fr;
    gap: 2px;
  }
}
</style>