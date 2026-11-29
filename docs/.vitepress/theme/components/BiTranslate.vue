<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { translations, type Direction } from '../data/translations'
import { readJSON, writeJSON } from '../utils/storage'
import TranslationDrill from './TranslationDrill.vue'

interface DirectionStat {
  attempts: number
  best: number
}

const props = withDefaults(defineProps<{ direction?: Direction }>(), { direction: 'zh-en' })

const STATS_KEY = 'english-studio:translate-stats'

const direction = ref<Direction>(props.direction)
const index = ref(0)
const stats = ref<Record<Direction, DirectionStat>>({
  'zh-en': { attempts: 0, best: 0 },
  'en-zh': { attempts: 0, best: 0 }
})

onMounted(() => {
  stats.value = readJSON<Record<Direction, DirectionStat>>(STATS_KEY, stats.value)
})

const pool = computed(() => translations.filter((item) => item.direction === direction.value))
const item = computed(() => pool.value[index.value] ?? pool.value[0]!)
const currentStat = computed(() => stats.value[direction.value])

const drillTitle = computed(() => {
  const levelLabel = item.value.level === 'cet6' ? 'CET-6' : '考研'
  return `${levelLabel} · 第 ${index.value + 1} / ${pool.value.length} 题`
})

const drillPoints = computed(() =>
  item.value.notes.map((note, idx) => `要点 ${idx + 1}｜${note}`)
)

function switchDirection(next: Direction): void {
  if (next === direction.value) return
  direction.value = next
  index.value = 0
}

function stepQuestion(delta: number): void {
  if (!pool.value.length) return
  index.value = (index.value + delta + pool.value.length) % pool.value.length
}

function onDrillSubmitted(score: number): void {
  const nextStats: Record<Direction, DirectionStat> = {
    ...stats.value,
    [direction.value]: {
      attempts: currentStat.value.attempts + 1,
      best: Math.max(currentStat.value.best, score)
    }
  }
  stats.value = nextStats
  writeJSON(STATS_KEY, nextStats)
}
</script>

<template>
  <section class="bt-shell" aria-label="双向翻译训练台">
    <header class="bt-bar">
      <div class="bt-tabs" role="tablist" aria-label="翻译方向">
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

      <div class="bt-stats">
        <span>已练 {{ currentStat.attempts }} 次</span>
        <span>最佳 {{ currentStat.best }} 分</span>
      </div>
    </header>

    <div class="bt-pager">
      <div class="bt-pills" role="navigation" aria-label="题号切换">
        <button
          v-for="(q, idx) in pool"
          :key="q.id"
          type="button"
          class="bt-pill"
          :class="{ 'is-active': idx === index }"
          :aria-label="`第 ${idx + 1} 题`"
          @click="index = idx"
        >
          {{ idx + 1 }}
        </button>
      </div>

      <div class="bt-nav-btns">
        <button type="button" class="bt-nav-btn" @click="stepQuestion(-1)">← 上一题</button>
        <button type="button" class="bt-nav-btn" @click="stepQuestion(1)">下一题 →</button>
      </div>
    </div>

    <TranslationDrill
      :key="item.id"
      :direction="direction"
      :title="drillTitle"
      :source="item.source"
      :reference="item.reference"
      :scoring-points="drillPoints"
      :storage-key="`bi-${item.id}`"
      @submitted="onDrillSubmitted"
    />
  </section>
</template>

<style scoped>
.bt-shell {
  margin: 20px 0;
}

.bt-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
}

.bt-tabs {
  display: inline-flex;
  padding: 3px;
  border-radius: 10px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg-soft);
  gap: 4px;
}

.bt-tabs button {
  min-height: 38px;
  padding: 5px 16px;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: var(--vp-c-text-2);
  font-size: 13.5px;
  font-weight: 600;
  cursor: pointer;
}

.bt-tabs button.is-active {
  background: var(--study-surface-elevated);
  color: var(--vp-c-brand-1);
  box-shadow: var(--study-shadow-sm);
}

.bt-stats {
  display: inline-flex;
  align-items: center;
  gap: 14px;
  font-size: 13px;
  color: var(--vp-c-text-3);
  font-variant-numeric: tabular-nums;
}

.bt-pager {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.bt-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.bt-pill {
  min-width: 34px;
  min-height: 34px;
  padding: 0 8px;
  border-radius: 8px;
  border: 1px solid var(--vp-c-divider);
  background: var(--study-surface-elevated);
  color: var(--vp-c-text-2);
  font-size: 12.5px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
}

.bt-pill.is-active {
  border-color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-soft);
  color: var(--vp-c-brand-1);
}

.bt-nav-btns {
  display: inline-flex;
  gap: 8px;
}

.bt-nav-btn {
  min-height: 36px;
  padding: 4px 12px;
  border-radius: 8px;
  border: 1px solid var(--vp-c-divider);
  background: var(--study-surface-elevated);
  color: var(--vp-c-text-1);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.bt-nav-btn:hover,
.bt-pill:hover {
  border-color: var(--vp-c-brand-1);
}

@media (max-width: 768px) {
  .bt-tabs button {
    min-height: 44px;
    padding: 6px 16px;
  }

  .bt-pills {
    gap: 8px;
  }

  .bt-pill {
    min-width: 44px;
    min-height: 44px;
    font-size: 13.5px;
  }

  .bt-nav-btns {
    width: 100%;
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }

  .bt-nav-btn {
    min-height: 44px;
  }
}
</style>
