<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { exams } from '../data/exams'
import { readJSON, writeJSON } from '../utils/storage'

const STORAGE_KEY = 'english-studio:exam-target'

const activeId = ref(exams[0]!.id)
const mounted = ref(false)
const now = ref(0)
let timer: ReturnType<typeof setInterval> | undefined

onMounted(() => {
  const saved = readJSON<string>(STORAGE_KEY, activeId.value)
  if (exams.some((exam) => exam.id === saved)) activeId.value = saved
  now.value = Date.now()
  mounted.value = true
  timer = setInterval(() => {
    now.value = Date.now()
  }, 1000)
})

onBeforeUnmount(() => {
  if (timer) clearInterval(timer)
})

const active = computed(() => exams.find((exam) => exam.id === activeId.value) ?? exams[0]!)

const targetTime = computed(() => new Date(active.value.target).getTime())
const startTime = computed(() => new Date(active.value.startedAt).getTime())
const remaining = computed(() => Math.max(0, targetTime.value - now.value))

const days = computed(() => Math.floor(remaining.value / 86_400_000))
const hours = computed(() => Math.floor(remaining.value / 3_600_000) % 24)
const minutes = computed(() => Math.floor(remaining.value / 60_000) % 60)
const seconds = computed(() => Math.floor(remaining.value / 1_000) % 60)
const passed = computed(() => mounted.value && remaining.value <= 0)

const progress = computed(() => {
  if (!mounted.value) return 0
  const total = targetTime.value - startTime.value
  if (total <= 0) return 100
  return Math.min(100, Math.max(0, ((now.value - startTime.value) / total) * 100))
})

const padded = (value: number) => String(value).padStart(2, '0')

/** 直接按 ISO 字符串里的“墙上时间”格式化，避免构建机时区不同导致 SSR 与客户端不一致。 */
const targetLabel = computed(() => {
  const matched = active.value.target.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/)
  if (!matched) return active.value.target
  const [, year, month, day, hour, minute] = matched
  return `${year} 年 ${Number(month)} 月 ${Number(day)} 日 ${hour}:${minute}`
})

function select(id: string) {
  activeId.value = id
  writeJSON(STORAGE_KEY, id)
}
</script>

<template>
  <section class="exam-countdown" aria-label="目标考试倒计时">
    <header class="exam-countdown__head">
      <div>
        <p class="exam-countdown__kicker">目标考试倒计时</p>
        <h3 class="exam-countdown__title">{{ active.name }}</h3>
      </div>
      <div class="exam-countdown__switch" role="tablist" aria-label="切换目标考试">
        <button
          v-for="exam in exams"
          :key="exam.id"
          type="button"
          role="tab"
          :aria-selected="exam.id === activeId"
          :class="{ 'is-active': exam.id === activeId }"
          @click="select(exam.id)"
        >
          {{ exam.short }}
        </button>
      </div>
    </header>

    <p v-if="passed" class="exam-countdown__done">
      <strong>目标日期已到。</strong>
      <span>调整 <code>docs/.vitepress/theme/data/exams.ts</code> 里的日期，开始下一轮。</span>
    </p>

    <div v-else class="exam-countdown__timer">
      <div class="exam-countdown__unit">
        <strong>{{ mounted ? padded(days) : '--' }}</strong>
        <span>天</span>
      </div>
      <span class="exam-countdown__colon">:</span>
      <div class="exam-countdown__unit">
        <strong>{{ mounted ? padded(hours) : '--' }}</strong>
        <span>时</span>
      </div>
      <span class="exam-countdown__colon">:</span>
      <div class="exam-countdown__unit">
        <strong>{{ mounted ? padded(minutes) : '--' }}</strong>
        <span>分</span>
      </div>
      <span class="exam-countdown__colon">:</span>
      <div class="exam-countdown__unit">
        <strong>{{ mounted ? padded(seconds) : '--' }}</strong>
        <span>秒</span>
      </div>
    </div>

    <footer class="exam-countdown__foot">
      <div class="exam-countdown__bar" role="progressbar" :aria-valuenow="Math.round(progress)" aria-valuemin="0" aria-valuemax="100">
        <span :style="{ width: `${progress}%` }" />
      </div>
      <p>
        <span>{{ targetLabel }}</span>
        <span class="exam-countdown__note">{{ active.note }}</span>
      </p>
    </footer>
  </section>
</template>

<style scoped>
.exam-countdown {
  border: 1px solid var(--vp-c-divider);
  border-radius: 16px;
  background: var(--vp-c-bg-soft);
  padding: 22px 24px;
}

.exam-countdown__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}

.exam-countdown__kicker {
  margin: 0 0 6px;
  font-size: 12px;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: var(--vp-c-text-3);
}

.exam-countdown__title {
  margin: 0;
  font-size: 17px;
  line-height: 1.5;
  font-weight: 600;
  border: 0;
  padding: 0;
}

.exam-countdown__switch {
  display: inline-flex;
  padding: 3px;
  border-radius: 10px;
  background: var(--vp-c-default-soft);
  gap: 2px;
}

.exam-countdown__switch button {
  border: 0;
  background: transparent;
  color: var(--vp-c-text-2);
  font-size: 13px;
  line-height: 1;
  padding: 7px 12px;
  border-radius: 8px;
  cursor: pointer;
  transition: background-color 0.2s, color 0.2s;
}

.exam-countdown__switch button.is-active {
  background: var(--vp-c-bg);
  color: var(--vp-c-brand-1);
  font-weight: 600;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.08);
}

.exam-countdown__timer {
  display: flex;
  align-items: flex-end;
  gap: 10px;
  margin: 20px 0 18px;
}

.exam-countdown__unit {
  display: flex;
  align-items: baseline;
  gap: 4px;
  min-width: 72px;
}

.exam-countdown__unit strong {
  font-family: ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, monospace;
  font-size: clamp(34px, 6vw, 48px);
  line-height: 1;
  font-variant-numeric: tabular-nums;
  color: var(--vp-c-text-1);
  letter-spacing: -0.02em;
}

.exam-countdown__unit span {
  font-size: 13px;
  color: var(--vp-c-text-3);
}

.exam-countdown__colon {
  font-size: 28px;
  line-height: 1;
  color: var(--vp-c-text-3);
  transform: translateY(-6px);
}

.exam-countdown__done {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin: 18px 0;
  padding: 14px 16px;
  border-radius: 10px;
  background: var(--vp-c-bg);
  color: var(--vp-c-text-2);
  font-size: 14px;
}

.exam-countdown__done strong {
  color: var(--vp-c-text-1);
}

.exam-countdown__foot {
  border-top: 1px dashed var(--vp-c-divider);
  padding-top: 14px;
}

.exam-countdown__bar {
  height: 4px;
  border-radius: 999px;
  background: var(--vp-c-default-soft);
  overflow: hidden;
}

.exam-countdown__bar span {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, var(--vp-c-brand-1), #22a2a2);
  transition: width 0.6s ease;
}

.exam-countdown__foot p {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
  margin: 10px 0 0;
  font-size: 12.5px;
  color: var(--vp-c-text-2);
}

.exam-countdown__note {
  color: var(--vp-c-text-3);
}

@media (max-width: 480px) {
  .exam-countdown {
    padding: 18px 16px;
  }

  .exam-countdown__timer {
    gap: 6px;
  }

  .exam-countdown__unit {
    min-width: 0;
  }

  .exam-countdown__colon {
    font-size: 22px;
  }
}
</style>