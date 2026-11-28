<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { translations, type Direction } from '../data/translations'
import { compareTranslation, scoreComment, type DiffResult } from '../utils/diff'
import { readJSON, writeJSON } from '../utils/storage'

interface DirectionStat {
  attempts: number
  best: number
}

const props = withDefaults(defineProps<{ direction?: Direction }>(), { direction: 'zh-en' })

const STATS_KEY = 'english-studio:translate-stats'

const direction = ref<Direction>(props.direction)
const index = ref(0)
const input = ref('')
const result = ref<DiffResult | null>(null)
const showReference = ref(false)
const hint = ref('')
const stats = ref<Record<Direction, DirectionStat>>({
  'zh-en': { attempts: 0, best: 0 },
  'en-zh': { attempts: 0, best: 0 }
})

onMounted(() => {
  stats.value = readJSON<Record<Direction, DirectionStat>>(STATS_KEY, stats.value)
})

const pool = computed(() => translations.filter((item) => item.direction === direction.value))
const item = computed(() => pool.value[index.value] ?? pool.value[0]!)
const lang = computed(() => (direction.value === 'zh-en' ? 'en' : 'zh'))
const currentStat = computed(() => stats.value[direction.value])

function resetState() {
  input.value = ''
  result.value = null
  showReference.value = false
  hint.value = ''
}

function switchDirection(next: Direction) {
  if (next === direction.value) return
  direction.value = next
  index.value = 0
  resetState()
}

function submit() {
  if (!input.value.trim()) {
    hint.value = '先写下你的译文，再对比参考版本。'
    return
  }
  hint.value = ''
  const diff = compareTranslation(input.value, item.value.reference, lang.value)
  result.value = diff
  showReference.value = true

  const nextStats: Record<Direction, DirectionStat> = {
    ...stats.value,
    [direction.value]: {
      attempts: currentStat.value.attempts + 1,
      best: Math.max(currentStat.value.best, diff.score)
    }
  }
  stats.value = nextStats
  writeJSON(STATS_KEY, nextStats)
}

function reveal() {
  showReference.value = true
  hint.value = ''
}

function next() {
  index.value = (index.value + 1) % pool.value.length
  resetState()
}

function retry() {
  result.value = null
  showReference.value = false
  hint.value = ''
}

const placeholder = computed(() =>
  direction.value === 'zh-en'
    ? '用英文写下你的译文，注意主干先立住，再处理修饰…'
    : '用中文写下你的译文，先直译准确，再调整语序…'
)
</script>

<template>
  <section class="bi-translate" aria-label="双向翻译练习">
    <header class="bi-translate__bar">
      <div class="bi-translate__tabs" role="tablist" aria-label="翻译方向">
        <button
          type="button"
          role="tab"
          :aria-selected="direction === 'zh-en'"
          :class="{ 'is-active': direction === 'zh-en' }"
          @click="switchDirection('zh-en')"
        >
          汉译英
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="direction === 'en-zh'"
          :class="{ 'is-active': direction === 'en-zh' }"
          @click="switchDirection('en-zh')"
        >
          英译汉
        </button>
      </div>
      <div class="bi-translate__stats">
        <span>已练 {{ currentStat.attempts }} 次</span>
        <span>最佳 {{ currentStat.best }} 分</span>
        <span>{{ index + 1 }} / {{ pool.length }}</span>
      </div>
    </header>

    <article class="bi-translate__card">
      <div class="bi-translate__meta">
        <span class="bi-translate__level">{{ item.level === 'cet6' ? 'CET-6' : '考研' }}</span>
        <span>{{ direction === 'zh-en' ? '把下面这段中文译成英文' : '把下面这段英文译成中文' }}</span>
      </div>

      <p class="bi-translate__source" :class="{ 'is-en': direction === 'en-zh' }">{{ item.source }}</p>

      <label class="bi-translate__field">
        <span class="sr-only">你的译文</span>
        <textarea
          v-model="input"
          :placeholder="placeholder"
          rows="5"
          spellcheck="false"
        />
      </label>

      <p v-if="hint" class="bi-translate__hint">{{ hint }}</p>

      <div class="bi-translate__actions">
        <button type="button" class="is-primary" @click="submit">对比参考译文</button>
        <button type="button" class="is-ghost" @click="reveal">直接看译文</button>
        <button type="button" class="is-ghost" @click="next">下一句</button>
      </div>

      <div v-if="showReference && !result" class="bi-translate__reference">
        <div class="bi-translate__label">参考译文</div>
        <p>{{ item.reference }}</p>
      </div>

      <div v-if="result" class="bi-translate__result">
        <div class="bi-translate__score">
          <strong>{{ result.score }}</strong>
          <span>/ 100 参考贴合度</span>
          <em>{{ scoreComment(result.score) }}</em>
        </div>

        <div class="bi-translate__diff">
          <div>
            <span class="bi-translate__label">你的译文</span>
            <p class="diff">
              <span
                v-for="(segment, i) in result.userSegments"
                :key="`u-${i}`"
                :class="`dt-${segment.type}`"
              >{{ segment.text }}</span>
            </p>
          </div>
          <div>
            <span class="bi-translate__label">参考译文</span>
            <p class="diff">
              <span
                v-for="(segment, i) in result.refSegments"
                :key="`r-${i}`"
                :class="`dt-${segment.type}`"
              >{{ segment.text }}</span>
            </p>
          </div>
          <p class="bi-translate__legend">
            <span class="dt-extra">红色</span> 是你多写或不一致的部分，
            <span class="dt-missing">绿色</span> 是参考译文里被你漏掉的部分。
          </p>
        </div>

        <div class="bi-translate__actions">
          <button type="button" class="is-ghost" @click="retry">再译一次</button>
          <button type="button" class="is-primary" @click="next">下一句</button>
        </div>
      </div>

      <div v-if="showReference" class="bi-translate__notes">
        <span class="bi-translate__label">译注</span>
        <ul>
          <li v-for="note in item.notes" :key="note">{{ note }}</li>
        </ul>
      </div>
    </article>

    <p class="bi-translate__foot">
      评分只衡量与参考译文的字面贴合度，用来发现漏译和搭配问题，不代表译文唯一正确。
    </p>
  </section>
</template>

<style scoped>
.bi-translate {
  margin: 22px 0;
}

.bi-translate__bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 14px;
}

.bi-translate__tabs {
  display: inline-flex;
  gap: 2px;
  padding: 3px;
  border-radius: 10px;
  background: var(--vp-c-default-soft);
}

.bi-translate__tabs button {
  border: 0;
  background: transparent;
  color: var(--vp-c-text-2);
  font-size: 13px;
  padding: 7px 16px;
  border-radius: 8px;
  cursor: pointer;
  transition: background-color 0.2s, color 0.2s;
}

.bi-translate__tabs button.is-active {
  background: var(--vp-c-bg);
  color: var(--vp-c-brand-1);
  font-weight: 600;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.08);
}

.bi-translate__stats {
  display: flex;
  gap: 14px;
  font-size: 12px;
  color: var(--vp-c-text-3);
  font-variant-numeric: tabular-nums;
}

.bi-translate__card {
  border: 1px solid var(--vp-c-divider);
  border-radius: 16px;
  background: var(--vp-c-bg-soft);
  padding: 22px 24px;
}

.bi-translate__meta {
  display: flex;
  align-items: center;
  gap: 9px;
  font-size: 12px;
  color: var(--vp-c-text-3);
}

.bi-translate__level {
  font-size: 10.5px;
  font-weight: 600;
  letter-spacing: 0.06em;
  color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-soft);
  padding: 3px 7px;
  border-radius: 5px;
}

.bi-translate__source {
  margin: 16px 0 20px;
  font-size: 18px;
  line-height: 1.85;
  color: var(--vp-c-text-1);
  border-left: 3px solid var(--vp-c-brand-1);
  padding-left: 14px;
}

.bi-translate__source.is-en {
  font-family: Georgia, 'Times New Roman', 'Songti SC', serif;
}

.bi-translate__field {
  display: block;
}

.bi-translate__field textarea {
  width: 100%;
  box-sizing: border-box;
  border: 1px solid var(--vp-c-divider);
  border-radius: 12px;
  background: var(--vp-c-bg);
  color: var(--vp-c-text-1);
  padding: 14px 16px;
  font-size: 14.5px;
  line-height: 1.8;
  resize: vertical;
  min-height: 120px;
  font-family: inherit;
  transition: border-color 0.2s, box-shadow 0.2s;
}

.bi-translate__field textarea:focus {
  outline: none;
  border-color: var(--vp-c-brand-1);
  box-shadow: 0 0 0 3px var(--vp-c-brand-soft);
}

.bi-translate__field textarea::placeholder {
  color: var(--vp-c-text-3);
}

.bi-translate__hint {
  margin: 8px 0 0;
  font-size: 12.5px;
  color: #c05050;
}

.bi-translate__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 14px;
}

.bi-translate__actions button {
  border-radius: 9px;
  font-size: 13px;
  padding: 8px 16px;
  cursor: pointer;
  transition: background-color 0.2s, border-color 0.2s, color 0.2s;
}

.bi-translate__actions .is-primary {
  border: 1px solid transparent;
  background: var(--vp-c-brand-1);
  color: #fff;
  font-weight: 600;
}

.bi-translate__actions .is-primary:hover {
  background: var(--vp-c-brand-2);
}

.bi-translate__actions .is-ghost {
  border: 1px solid var(--vp-c-divider);
  background: transparent;
  color: var(--vp-c-text-2);
}

.bi-translate__actions .is-ghost:hover {
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-brand-1);
}

.bi-translate__reference {
  margin-top: 18px;
  padding: 14px 16px;
  border-radius: 12px;
  background: var(--vp-c-bg);
  border: 1px dashed var(--vp-c-divider);
}

.bi-translate__reference p {
  margin: 6px 0 0;
  font-size: 14.5px;
  line-height: 1.85;
  color: var(--vp-c-text-1);
}

.bi-translate__label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 11px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--vp-c-text-3);
}

.bi-translate__label button {
  border: 0;
  background: transparent;
  color: var(--vp-c-text-3);
  font-size: 11px;
  cursor: pointer;
}

.bi-translate__result {
  margin-top: 20px;
  padding-top: 18px;
  border-top: 1px dashed var(--vp-c-divider);
}

.bi-translate__score {
  display: flex;
  align-items: baseline;
  gap: 8px;
  flex-wrap: wrap;
}

.bi-translate__score strong {
  font-size: 38px;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  color: var(--vp-c-brand-1);
}

.bi-translate__score span {
  font-size: 12px;
  color: var(--vp-c-text-3);
}

.bi-translate__score em {
  flex-basis: 100%;
  font-style: normal;
  font-size: 13px;
  color: var(--vp-c-text-2);
  margin-top: 4px;
}

.bi-translate__diff {
  display: grid;
  gap: 14px;
  margin-top: 16px;
}

.bi-translate__diff p.diff {
  margin: 6px 0 0;
  padding: 12px 14px;
  border-radius: 10px;
  background: var(--vp-c-bg);
  font-size: 14px;
  line-height: 1.85;
  white-space: pre-wrap;
  word-break: break-word;
  color: var(--vp-c-text-1);
}

.dt-extra {
  color: #c05050;
  text-decoration: line-through;
  text-decoration-color: rgba(192, 80, 80, 0.45);
}

.dt-missing {
  color: #17807f;
  background: rgba(34, 162, 162, 0.12);
  border-radius: 3px;
}

.bi-translate__legend {
  margin: 0;
  font-size: 11.5px;
  color: var(--vp-c-text-3);
}

.bi-translate__legend .dt-extra,
.bi-translate__legend .dt-missing {
  text-decoration: none;
  background: transparent;
  font-weight: 600;
}

.bi-translate__notes {
  margin-top: 18px;
}

.bi-translate__notes ul {
  margin: 8px 0 0;
  padding-left: 18px;
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.bi-translate__notes li {
  font-size: 13px;
  line-height: 1.75;
  color: var(--vp-c-text-2);
}

.bi-translate__foot {
  margin: 12px 0 0;
  font-size: 12px;
  color: var(--vp-c-text-3);
}

.sr-only {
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

@media (max-width: 560px) {
  .bi-translate__card {
    padding: 18px 16px;
  }

  .bi-translate__source {
    font-size: 16px;
  }
}
</style>