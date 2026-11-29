<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { withBase } from 'vitepress'
import { exams } from '../data/exams'
import { collectGlobalSrsStats } from '../utils/srs'
import { readJSON, writeJSON } from '../utils/storage'
import BilingualSearch from './BilingualSearch.vue'

interface LauncherCard {
  id: 'vocab' | 'translate' | 'cet6' | 'kaoyan'
  title: string
  desc: string
  href: string
  meta: string
}

const BOOK_LABELS: Record<string, string> = {
  'cet6-core': '六级核心',
  'cet6-full': '六级完整',
  'kaoyan-core': '考研核心',
  'kaoyan-full': '考研完整',
  'exam-phrases': '高频短语'
}

const CARDS: LauncherCard[] = [
  {
    id: 'vocab',
    title: '背单词',
    desc: '六级与考研分单元闪卡、拼写默写与遗忘曲线复习',
    href: '/vocab/card-drill',
    meta: 'VOCAB · 14,591 词'
  },
  {
    id: 'translate',
    title: '翻译练习',
    desc: '中英互译默写、双栏对照、核心词高亮与句型解析',
    href: '/translate/drill',
    meta: 'TRANSLATE · 双栏精批'
  },
  {
    id: 'cet6',
    title: '六级资料',
    desc: '本地真题 PDF、倍速吸底听力样卷与 12 周备考路线',
    href: '/cet6/',
    meta: 'CET-6 · 真题与听力'
  },
  {
    id: 'kaoyan',
    title: '考研资料',
    desc: '英语一 / 英语二真题归档、书单索引与分阶段计划',
    href: '/kaoyan/',
    meta: 'KAOYAN · 英一 / 英二'
  }
]

const EXAM_STORAGE_KEY = 'english-studio:exam-target'
const LAST_BOOK_KEY = 'english-study-hub:vocab-last-book'
const DAY_MS = 86_400_000

const mounted = ref(false)
const nowTs = ref(0)
const selectedExamId = ref(exams[0]?.id ?? 'cet6')
const dueCount = ref(0)
const masteredCount = ref(0)
const lastStudyHint = ref('')

let clockTimer: ReturnType<typeof setInterval> | undefined

const activeExam = computed(
  () => exams.find((e) => e.id === selectedExamId.value) ?? exams[0]
)

const daysRemaining = computed(() => {
  if (!mounted.value || !activeExam.value) return null
  const targetMs = Date.parse(activeExam.value.target)
  if (Number.isNaN(targetMs)) return null
  const diff = targetMs - nowTs.value
  if (diff <= 0) return 0
  return Math.ceil(diff / DAY_MS)
})

const countdownLabel = computed(() => {
  if (!activeExam.value) return '每日专注 · 积少成多'
  if (!mounted.value) return `${activeExam.value.short} · 备考倒计时`
  if (daysRemaining.value === null || daysRemaining.value <= 0) {
    return '每日专注 · 积少成多'
  }
  return `${activeExam.value.short} · 距考 ${daysRemaining.value} 天`
})

function toggleExam(): void {
  if (exams.length < 2) return
  const idx = exams.findIndex((e) => e.id === selectedExamId.value)
  const next = exams[(idx + 1) % exams.length]!
  selectedExamId.value = next.id
  writeJSON(EXAM_STORAGE_KEY, next.id)
}

onMounted(() => {
  mounted.value = true
  nowTs.value = Date.now()
  const savedExam = readJSON<string | null>(EXAM_STORAGE_KEY, null)
  if (savedExam && exams.some((e) => e.id === savedExam)) {
    selectedExamId.value = savedExam
  }

  const stats = collectGlobalSrsStats(nowTs.value)
  dueCount.value = stats.dueSet.size
  masteredCount.value = stats.masteredSet.size

  const lastBook = readJSON<string>(LAST_BOOK_KEY, '')
  if (lastBook) {
    const lastUnit = readJSON<number>(`english-study-hub:vocab-last-unit:${lastBook}`, 1)
    const label = BOOK_LABELS[lastBook] ?? lastBook
    lastStudyHint.value = `上次：${label} · Unit ${Math.max(1, lastUnit || 1)}`
  }

  clockTimer = setInterval(() => {
    nowTs.value = Date.now()
  }, 60_000)
})

onBeforeUnmount(() => {
  if (clockTimer) clearInterval(clockTimer)
})
</script>

<template>
  <main class="ml-page">
    <section class="ml-hero" aria-label="英语自习室">
      <h1 class="ml-title">英语自习室</h1>

      <div class="ml-status-row">
        <button
          type="button"
          class="ml-exam-pill"
          :title="exams.length > 1 ? '点击切换六级 / 考研倒计时' : undefined"
          @click="toggleExam"
        >
          <span class="ml-exam-dot" aria-hidden="true" />
          <span>{{ countdownLabel }}</span>
          <span v-if="exams.length > 1" class="ml-exam-swap" aria-hidden="true">⇄</span>
        </button>

        <span class="ml-status-sep" aria-hidden="true">·</span>

        <span class="ml-study-state">
          <template v-if="mounted && dueCount > 0">
            <a :href="withBase('/vocab/card-drill?filter=due')" class="ml-due-link">
              今日待复习 <strong>{{ dueCount }}</strong> 词 →
            </a>
          </template>
          <template v-else-if="mounted && masteredCount > 0">
            累计已掌握 <strong>{{ masteredCount }}</strong> 词
          </template>
          <template v-else>
            本地存储 · 免登录即开即练
          </template>
        </span>
      </div>

      <div class="ml-search">
        <BilingualSearch inline />
      </div>
    </section>

    <section class="ml-grid" aria-label="核心学习模块">
      <a
        v-for="card in CARDS"
        :key="card.href"
        :href="withBase(card.href)"
        class="ml-card"
      >
        <div class="ml-card-head">
          <span class="ml-card-icon" :class="`is-${card.id}`" aria-hidden="true">
            <svg v-if="card.id === 'vocab'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
              <rect x="4" y="4" width="16" height="16" rx="3" />
              <path d="M8 9h8M8 13h5" stroke-linecap="round" />
            </svg>
            <svg v-else-if="card.id === 'translate'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
              <path d="M4 6h9M8.5 4v2M6 12c1.5-1.8 2.8-3.8 3.5-6" stroke-linecap="round" />
              <path d="M13 18l3.5-8 3.5 8M14.2 15.5h4.6" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
            <svg v-else-if="card.id === 'cet6'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
              <path d="M4 13a8 8 0 0 1 16 0" stroke-linecap="round" />
              <rect x="3" y="13" width="4" height="6" rx="1.5" />
              <rect x="17" y="13" width="4" height="6" rx="1.5" />
            </svg>
            <svg v-else viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
              <path d="M5 5.5A2.5 2.5 0 0 1 7.5 3H19v17H7.5A2.5 2.5 0 0 0 5 22V5.5Z" />
              <path d="M5 18.5A2.5 2.5 0 0 1 7.5 16H19" />
            </svg>
          </span>
          <span class="ml-meta">{{ card.meta }}</span>
          <span class="ml-card-arrow" aria-hidden="true">→</span>
        </div>

        <h2 class="ml-card-title">{{ card.title }}</h2>
        <p class="ml-card-desc">{{ card.desc }}</p>
        <p v-if="card.id === 'vocab' && mounted && lastStudyHint" class="ml-card-resume">
          {{ lastStudyHint }}
        </p>
      </a>
    </section>

    <nav class="ml-secondary" aria-label="更多模块">
      <a :href="withBase('/sentences/')" class="ml-sec-pill">长难句精读</a>
      <a :href="withBase('/writing/')" class="ml-sec-pill">限时写作</a>
      <a :href="withBase('/guide/#备份与恢复学习进度')" class="ml-sec-pill">指南与备份</a>
    </nav>
  </main>
</template>

<style scoped>
.ml-page {
  max-width: 740px;
  margin: 0 auto;
  padding: 80px 24px 96px;
}

.ml-hero {
  text-align: center;
  margin-bottom: 44px;
}

.ml-title {
  margin: 0;
  font-size: clamp(32px, 5vw, 42px);
  font-weight: 800;
  letter-spacing: -0.03em;
  line-height: 1.2;
  color: var(--vp-c-text-1);
}

.ml-status-row {
  margin-top: 16px;
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 8px;
  font-size: 13.5px;
  color: var(--vp-c-text-2);
}

.ml-exam-pill {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  min-height: 36px;
  padding: 4px 12px;
  border-radius: 999px;
  border: 1px solid var(--vp-c-divider);
  background: var(--study-surface-elevated);
  color: var(--vp-c-text-1);
  font-size: 13px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  transition: border-color 0.2s ease, background-color 0.2s ease;
}

.ml-exam-pill:hover {
  border-color: var(--vp-c-brand-1);
}

.ml-exam-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--vp-c-brand-1);
  flex: none;
}

.ml-exam-swap {
  font-size: 12px;
  color: var(--vp-c-text-3);
}

.ml-status-sep {
  color: var(--vp-c-text-3);
}

.ml-study-state {
  font-variant-numeric: tabular-nums;
}

.ml-due-link {
  display: inline-flex;
  align-items: center;
  min-height: 36px;
  padding: 2px 6px;
  color: var(--vp-c-brand-1);
  font-weight: 600;
  text-decoration: none;
}

.ml-due-link:hover {
  text-decoration: underline;
}

.ml-search {
  margin: 26px auto 0;
  max-width: 580px;
}

.ml-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.ml-card {
  display: flex;
  flex-direction: column;
  padding: 22px 24px;
  min-height: 152px;
  border-radius: 18px;
  border: 1px solid var(--vp-c-divider);
  background: var(--study-surface-elevated);
  box-shadow: var(--study-shadow-sm);
  text-decoration: none !important;
  transition: border-color 0.22s ease, transform 0.22s ease, box-shadow 0.22s ease;
}

.ml-card:hover {
  border-color: var(--vp-c-brand-1);
  transform: translateY(-2px);
  box-shadow: var(--study-shadow-md);
}

.ml-card-head {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 12px;
}

.ml-card-icon {
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  border-radius: 9px;
  background: var(--vp-c-brand-soft);
  color: var(--vp-c-brand-1);
  flex: none;
}

.ml-card-icon.is-cet6 {
  background: var(--vp-c-tip-soft);
  color: var(--vp-c-tip-1);
}

.ml-card-icon svg {
  width: 18px;
  height: 18px;
}

.ml-meta {
  font-family: var(--en-mono-font);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.06em;
  color: var(--vp-c-text-3);
}

.ml-card-arrow {
  margin-left: auto;
  font-size: 15px;
  color: var(--vp-c-text-3);
  transition: transform 0.2s ease, color 0.2s ease;
}

.ml-card:hover .ml-card-arrow {
  transform: translateX(3px);
  color: var(--vp-c-brand-1);
}

.ml-card-title {
  margin: 0 0 6px;
  font-size: 19px;
  font-weight: 700;
  letter-spacing: -0.015em;
  color: var(--vp-c-text-1);
}

.ml-card-desc {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.65;
  color: var(--vp-c-text-2);
}

.ml-card-resume {
  margin: auto 0 0;
  padding-top: 10px;
  font-size: 12px;
  font-weight: 600;
  color: var(--vp-c-brand-1);
}

.ml-secondary {
  margin-top: 40px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 10px;
}

.ml-sec-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  padding: 0 16px;
  border-radius: 999px;
  border: 1px solid var(--vp-c-divider);
  background: var(--study-surface-elevated);
  color: var(--vp-c-text-2);
  font-size: 13.5px;
  font-weight: 500;
  text-decoration: none;
  transition: border-color 0.18s ease, color 0.18s ease;
}

.ml-sec-pill:hover {
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-brand-1);
}

@media (max-width: 768px) {
  .ml-exam-pill,
  .ml-due-link {
    min-height: 44px;
    padding-top: 6px;
    padding-bottom: 6px;
  }

  .ml-status-sep {
    display: none;
  }

  .ml-status-row {
    gap: 8px 12px;
  }
}

@media (max-width: 640px) {
  .ml-page {
    padding: 44px 18px 64px;
  }

  .ml-hero {
    margin-bottom: 32px;
  }

  .ml-grid {
    grid-template-columns: 1fr;
    gap: 12px;
  }

  .ml-card {
    padding: 18px 20px;
    min-height: 0;
  }
}
</style>
