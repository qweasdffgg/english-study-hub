<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { withBase } from 'vitepress'
import assets from '../data/assets.generated.json'
import { exams } from '../data/exams'
import { sentenceStats } from '../data/sentences'
import { translationStats } from '../data/translations'
import { wordStats } from '../data/words'
import { readJSON } from '../utils/storage'
import { collectGlobalSrsStats } from '../utils/srs'
import BilingualSearch from './BilingualSearch.vue'
import ExamCountdown from './ExamCountdown.vue'

interface TranslateStat {
  attempts: number
  best: number
}

const mounted = ref(false)
const masteredWords = ref(0)
const dueWords = ref(0)
const reviewWords = ref(0)
const translateAttempts = ref(0)
const translateBest = ref(0)
const nowMs = ref(0)

const totalBankSize = computed(() => wordStats.total)
const localAssetsCount = computed(() => assets.pdf.length + assets.audio.length)

const masteryPercent = computed(() => {
  if (!totalBankSize.value) return 0
  return Math.min(100, Math.round((masteredWords.value / totalBankSize.value) * 100))
})

const ringCircumference = 2 * Math.PI * 34
const ringOffset = computed(
  () => ringCircumference - (masteryPercent.value / 100) * ringCircumference
)

function daysUntil(examId: string): string {
  if (!mounted.value) return '--'
  const exam = exams.find((item) => item.id === examId)
  if (!exam) return '--'
  const diff = new Date(exam.target).getTime() - nowMs.value
  if (diff <= 0) return '已开考'
  return `剩余 ${Math.ceil(diff / 86_400_000)} 天`
}

const cet6Countdown = computed(() => daysUntil('cet6'))
const kaoyanCountdown = computed(() => daysUntil('kaoyan'))

function collectLocalProgress(): void {
  if (typeof window === 'undefined') return

  const { masteredSet, reviewSet, dueSet } = collectGlobalSrsStats(nowMs.value || Date.now())

  // 兼容旧版 <WordFlashcards> 与 <VocabTrainer> 记录
  const knownIds = readJSON<string[]>('english-studio:vocab-known', [])
  for (const id of knownIds) {
    const clean = id.replace(/^(cet6|kaoyan)-/i, '').toLowerCase()
    if (clean) masteredSet.add(clean)
  }

  const notebookKeys = readJSON<string[]>('english-studio:vocab-trainer:notebook', [])
  for (const entryKey of notebookKeys) {
    const word = entryKey.split(':').pop()?.toLowerCase()
    if (word && !masteredSet.has(word)) {
      reviewSet.add(word)
      dueSet.add(word)
    }
  }

  // 汇总翻译练习次数与最高贴合度
  const tStats = readJSON<Record<string, TranslateStat>>('english-studio:translate-stats', {})
  let attempts = 0
  let best = 0
  for (const item of Object.values(tStats)) {
    attempts += Number(item?.attempts ?? 0)
    best = Math.max(best, Number(item?.best ?? 0))
  }

  masteredWords.value = masteredSet.size
  reviewWords.value = reviewSet.size
  dueWords.value = dueSet.size
  translateAttempts.value = attempts
  translateBest.value = best
}

onMounted(() => {
  mounted.value = true
  nowMs.value = Date.now()
  collectLocalProgress()
})
</script>

<template>
  <section class="bento-wrap" aria-label="Bento Grid 学习仪表盘">
    <div class="bento-grid">
      <!-- 卡片 1：六级冲刺区（主大卡） -->
      <article class="bento-card bento-card--cet6 bento-span-7">
        <div class="bento-card-head">
          <span class="bento-eyebrow">CET-6 SPRINT</span>
          <span class="bento-countdown-pill">{{ cet6Countdown }}</span>
        </div>
        <h2 class="bento-card-title">六级冲刺区</h2>
        <p class="bento-card-desc">
          聚焦听力精听、阅读提速、段落汉译英与高频写作词块，所有真题 PDF 与 MP3 均本地直连。
        </p>

        <div class="bento-link-grid">
          <a :href="withBase('/cet6/')" class="bento-tile">
            <strong>六级资料馆</strong>
            <span>本地 PDF 与听力清单</span>
          </a>
          <a :href="withBase('/cet6/sample-paper')" class="bento-tile">
            <strong>真题样卷 · 随身听</strong>
            <span>倍速吸底播放器 + PDF</span>
          </a>
          <a :href="withBase('/vocab/cet6')" class="bento-tile">
            <strong>六级核心词表</strong>
            <span>{{ wordStats.cet6 }} 条精选高频词</span>
          </a>
          <a :href="withBase('/cet6/plan')" class="bento-tile">
            <strong>12 周冲刺路线</strong>
            <span>分值结构与每日节奏</span>
          </a>
        </div>
      </article>

      <!-- 卡片 2：本地学习进度统计（读取 localStorage） -->
      <article class="bento-card bento-card--progress bento-span-5">
        <div class="bento-card-head">
          <span class="bento-eyebrow bento-eyebrow--soft">SRS PROGRESS</span>
          <span class="bento-offline-dot" :class="{ 'is-due': mounted && dueWords > 0 }">
            {{ mounted ? (dueWords > 0 ? `今日到期 ${dueWords} 词` : '今日复习已清空') : '遗忘曲线' }}
          </span>
        </div>

        <div class="bento-progress-body">
          <div class="bento-ring-box" aria-hidden="true">
            <svg class="bento-ring" viewBox="0 0 84 84">
              <circle class="bento-ring-bg" cx="42" cy="42" r="34" />
              <circle
                class="bento-ring-fg"
                cx="42"
                cy="42"
                r="34"
                :stroke-dasharray="ringCircumference"
                :stroke-dashoffset="mounted ? ringOffset : ringCircumference"
              />
            </svg>
            <div class="bento-ring-center">
              <strong>{{ mounted ? masteredWords : '--' }}</strong>
              <span>已掌握</span>
            </div>
          </div>

          <div class="bento-progress-meta">
            <h3>今日学习进度</h3>
            <p>
              词库覆盖率 <strong>{{ mounted ? `${masteryPercent}%` : '--' }}</strong>（基准 {{ totalBankSize }} 词）
            </p>
            <div class="bento-mini-metrics">
              <div>
                <span>今日到期</span>
                <strong>{{ mounted ? `${dueWords} 词` : '--' }}</strong>
              </div>
              <div>
                <span>翻译练习</span>
                <strong>{{ mounted ? `${translateAttempts} 次` : '--' }}</strong>
              </div>
              <div>
                <span>最佳贴合度</span>
                <strong>{{ mounted && translateBest ? `${translateBest} 分` : '--' }}</strong>
              </div>
            </div>
          </div>
        </div>

        <div class="bento-progress-foot">
          <a
            :href="withBase(mounted && dueWords > 0 ? '/vocab/card-drill?filter=due' : '/vocab/card-drill')"
            class="bento-cta"
          >
            {{ mounted && dueWords > 0 ? `立刻复习 ${dueWords} 词 →` : '开始今日刷词 →' }}
          </a>
          <a :href="withBase('/guide/#备份与恢复学习进度')" class="bento-sub-link">备份进度</a>
        </div>
      </article>

      <!-- 卡片 3：考研核心区 -->
      <article class="bento-card bento-card--kaoyan bento-span-7">
        <div class="bento-card-head">
          <span class="bento-eyebrow">KAOYAN CORE</span>
          <span class="bento-countdown-pill">{{ kaoyanCountdown }}</span>
        </div>
        <h2 class="bento-card-title">考研英语核心区</h2>
        <p class="bento-card-desc">
          围绕英语一/英语二真题精读，强化长难句主干拆解、熟词僻义与高密度学术英译汉训练。
        </p>

        <div class="bento-link-grid">
          <a :href="withBase('/kaoyan/')" class="bento-tile">
            <strong>考研资料馆</strong>
            <span>英语一 / 英语二分卷归档</span>
          </a>
          <a :href="withBase('/sentences/')" class="bento-tile">
            <strong>长难句精读库</strong>
            <span>{{ sentenceStats.total }} 条分层拆解句</span>
          </a>
          <a :href="withBase('/vocab/kaoyan')" class="bento-tile">
            <strong>考研核心词表</strong>
            <span>{{ wordStats.kaoyan }} 条学术高频义</span>
          </a>
          <a :href="withBase('/kaoyan/plan')" class="bento-tile">
            <strong>三阶段备考路线</strong>
            <span>基础 · 强化 · 冲刺规划</span>
          </a>
        </div>
      </article>

      <!-- 卡片 4：快捷训练入口 & 中英互搜台 -->
      <article class="bento-card bento-card--tools bento-span-5">
        <div class="bento-card-head">
          <span class="bento-eyebrow bento-eyebrow--soft">QUICK ACCESS</span>
          <span class="bento-kbd-pill">Alt + S</span>
        </div>
        <h3 class="bento-sub-title">中英双语速查 & 快捷训练</h3>
        <p class="bento-sub-desc">
          不跳转外部词典，本地毫秒级中英文互搜词条、音标与真题例句。
        </p>

        <BilingualSearch inline />

        <div class="bento-quick-links">
          <a :href="withBase('/vocab/card-drill')" class="bento-pill-link">🗂️ 闪卡与听写</a>
          <a :href="withBase('/translate/drill')" class="bento-pill-link">✍️ 双栏互译实战</a>
          <a :href="withBase('/sentences/sample')" class="bento-pill-link">🔍 拆句模板</a>
          <a :href="withBase('/guide/playground')" class="bento-pill-link">✨ 功能演练页</a>
        </div>
      </article>

      <!-- 卡片 5：全站本地资产统计条（跨 12 列） -->
      <article class="bento-card bento-card--stats bento-span-12">
        <div class="bento-stat-strip">
          <a :href="withBase('/vocab/')" class="bento-stat-cell">
            <strong>{{ wordStats.total }}</strong>
            <span>核心词条</span>
          </a>
          <a :href="withBase('/sentences/')" class="bento-stat-cell">
            <strong>{{ sentenceStats.total }}</strong>
            <span>精读长难句</span>
          </a>
          <a :href="withBase('/translate/')" class="bento-stat-cell">
            <strong>{{ translationStats.total }}</strong>
            <span>双向翻译题</span>
          </a>
          <a :href="withBase('/cet6/')" class="bento-stat-cell">
            <strong>{{ localAssetsCount }}</strong>
            <span>本地 PDF / MP3</span>
          </a>
        </div>
      </article>
    </div>

    <div class="bento-countdown-section">
      <ExamCountdown />
    </div>
  </section>
</template>

<style scoped>
.bento-wrap {
  max-width: 1152px;
  margin: 0 auto;
  padding: 8px 24px 64px;
}

.bento-grid {
  display: grid;
  grid-template-columns: repeat(12, minmax(0, 1fr));
  gap: 16px;
}

.bento-span-7 {
  grid-column: span 7;
}

.bento-span-5 {
  grid-column: span 5;
}

.bento-span-12 {
  grid-column: span 12;
}

.bento-card {
  position: relative;
  border-radius: 20px;
  padding: 22px 24px;
  border: 1px solid var(--vp-c-divider);
  background: var(--study-surface-elevated);
  box-shadow: var(--study-shadow-sm);
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  transition: transform 0.22s ease, box-shadow 0.22s ease, border-color 0.22s ease;
}

.bento-card:hover {
  transform: translateY(-2px);
  box-shadow: var(--study-shadow-md);
}

/* 六级 & 考研深海蓝靛青渐变视觉主卡 */
.bento-card--cet6 {
  background: var(--study-gradient-ocean);
  border-color: rgba(255, 255, 255, 0.14);
  color: #f8fafc;
}

.bento-card--kaoyan {
  background: var(--study-gradient-kaoyan);
  border-color: rgba(255, 255, 255, 0.14);
  color: #f8fafc;
}

.bento-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 12px;
}

.bento-eyebrow {
  font-family: var(--en-mono-font);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.1em;
  padding: 3px 9px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.16);
  color: #e0e7ff;
}

.bento-eyebrow--soft {
  background: var(--vp-c-brand-soft);
  color: var(--vp-c-brand-1);
}

.bento-countdown-pill {
  font-size: 12px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  padding: 4px 11px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.34);
  border: 1px solid rgba(255, 255, 255, 0.22);
  color: #ffffff;
}

.bento-card-title {
  margin: 0 0 6px !important;
  padding: 0 !important;
  border: 0 !important;
  font-size: 24px !important;
  font-weight: 800;
  letter-spacing: -0.02em;
  color: #ffffff;
}

.bento-card-desc {
  margin: 0 0 18px !important;
  font-size: 14px !important;
  line-height: 1.7 !important;
  color: rgba(226, 232, 240, 0.9);
}

.bento-link-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.bento-tile {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 12px 14px;
  min-height: 62px;
  border-radius: 13px;
  background: rgba(255, 255, 255, 0.11);
  border: 1px solid rgba(255, 255, 255, 0.16);
  text-decoration: none !important;
  transition: background-color 0.2s ease, transform 0.18s ease;
}

.bento-tile:hover {
  background: rgba(255, 255, 255, 0.2);
  transform: translateY(-1px);
}

.bento-tile strong {
  font-size: 14.5px;
  font-weight: 700;
  color: #ffffff;
}

.bento-tile span {
  font-size: 12px;
  color: rgba(226, 232, 240, 0.85);
}

/* 本地进度统计卡 */
.bento-offline-dot {
  font-size: 11.5px;
  font-weight: 700;
  color: var(--study-ok-text);
  background: var(--study-ok-bg);
  padding: 3px 10px;
  border-radius: 999px;
}

.bento-offline-dot.is-due {
  color: var(--study-mark-text);
  background: var(--study-mark-bg);
  border: 1px solid var(--study-mark-border);
}

.bento-progress-body {
  display: flex;
  align-items: center;
  gap: 18px;
  margin: 6px 0 16px;
}

.bento-ring-box {
  position: relative;
  width: 90px;
  height: 90px;
  flex: none;
}

.bento-ring {
  width: 100%;
  height: 100%;
  transform: rotate(-90deg);
}

.bento-ring-bg {
  fill: none;
  stroke: var(--vp-c-divider);
  stroke-width: 7;
}

.bento-ring-fg {
  fill: none;
  stroke: var(--vp-c-brand-1);
  stroke-width: 7;
  stroke-linecap: round;
  transition: stroke-dashoffset 0.6s ease;
}

.bento-ring-center {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
}

.bento-ring-center strong {
  font-size: 22px;
  font-weight: 800;
  line-height: 1.1;
  font-variant-numeric: tabular-nums;
  color: var(--vp-c-text-1);
}

.bento-ring-center span {
  font-size: 11px;
  color: var(--vp-c-text-3);
}

.bento-progress-meta {
  flex: 1;
  min-width: 0;
}

.bento-progress-meta h3 {
  margin: 0 0 4px !important;
  font-size: 17px !important;
  font-weight: 700;
}

.bento-progress-meta p {
  margin: 0 0 10px !important;
  font-size: 13px !important;
  line-height: 1.5 !important;
  color: var(--vp-c-text-2);
}

.bento-mini-metrics {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
}

.bento-mini-metrics > div {
  padding: 7px 8px;
  border-radius: 10px;
  background: var(--vp-c-bg-soft);
  border: 1px solid var(--vp-c-divider);
}

.bento-mini-metrics span {
  display: block;
  font-size: 10.5px;
  color: var(--vp-c-text-3);
}

.bento-mini-metrics strong {
  display: block;
  margin-top: 2px;
  font-size: 13.5px;
  font-variant-numeric: tabular-nums;
  color: var(--vp-c-text-1);
}

.bento-progress-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding-top: 12px;
  border-top: 1px dashed var(--vp-c-divider);
}

.bento-cta {
  display: inline-flex;
  align-items: center;
  min-height: 40px;
  padding: 6px 14px;
  border-radius: 10px;
  background: var(--vp-c-brand-1);
  color: #ffffff !important;
  font-size: 13.5px;
  font-weight: 700;
  text-decoration: none !important;
}

.bento-sub-link {
  font-size: 13px;
  font-weight: 600;
  color: var(--vp-c-text-2) !important;
  text-decoration: none !important;
}

.bento-sub-link:hover {
  color: var(--vp-c-brand-1) !important;
}

/* 快捷工具 & 互搜卡 */
.bento-kbd-pill {
  font-family: var(--en-mono-font);
  font-size: 11px;
  font-weight: 700;
  padding: 3px 8px;
  border-radius: 7px;
  background: var(--vp-c-bg-soft);
  border: 1px solid var(--vp-c-divider);
  color: var(--vp-c-text-2);
}

.bento-sub-title {
  margin: 0 0 6px !important;
  font-size: 18px !important;
  font-weight: 800;
}

.bento-sub-desc {
  margin: 0 0 4px !important;
  font-size: 13.5px !important;
  line-height: 1.65 !important;
  color: var(--vp-c-text-2);
}

.bento-quick-links {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.bento-pill-link {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  padding: 8px 10px;
  border-radius: 12px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-1) !important;
  font-size: 13.5px;
  font-weight: 600;
  text-decoration: none !important;
  transition: border-color 0.2s, color 0.2s, background-color 0.2s;
}

.bento-pill-link:hover {
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-brand-1) !important;
  background: var(--vp-c-brand-soft);
}

/* 底部统计条 */
.bento-card--stats {
  padding: 14px 18px;
}

.bento-stat-strip {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}

.bento-stat-cell {
  display: flex;
  align-items: baseline;
  justify-content: center;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 12px;
  background: var(--vp-c-bg-soft);
  border: 1px solid var(--vp-c-divider);
  text-decoration: none !important;
  transition: border-color 0.2s;
}

.bento-stat-cell:hover {
  border-color: var(--vp-c-brand-1);
}

.bento-stat-cell strong {
  font-size: 24px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  color: var(--vp-c-brand-1);
}

.bento-stat-cell span {
  font-size: 13px;
  font-weight: 600;
  color: var(--vp-c-text-2);
}

.bento-countdown-section {
  margin-top: 18px;
}

@media (max-width: 960px) {
  .bento-span-7,
  .bento-span-5 {
    grid-column: span 12;
  }

  .bento-stat-strip {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 640px) {
  .bento-wrap {
    padding: 4px 16px 48px;
  }

  .bento-card {
    padding: 18px 16px;
    border-radius: 16px;
  }

  .bento-link-grid {
    grid-template-columns: 1fr;
  }

  .bento-progress-body {
    flex-direction: column;
    align-items: flex-start;
  }

  .bento-mini-metrics {
    width: 100%;
  }
}
</style>
