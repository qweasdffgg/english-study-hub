<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import VocabCard from './VocabCard.vue'

interface VocabUnit {
  id: string
  badge: string
  label: string
  count: number
  src: string
  desc: string
}

const UNITS: VocabUnit[] = [
  {
    id: 'cet6-core-demo',
    badge: '精选 10 词',
    label: '热身精选包',
    count: 10,
    src: '/vocab/cet6-core.json',
    desc: '六级与考研高频通用热身 10 词，适合快速体验闪卡与听写。'
  },
  {
    id: 'cet6-unit1',
    badge: 'CET-6 · U1',
    label: '六级核心 Unit 1',
    count: 30,
    src: '/vocab/cet6-unit1.json',
    desc: '科技、社会与写作高频核心动词（accelerate / catalyst / mitigate 等 30 词）。'
  },
  {
    id: 'cet6-unit2',
    badge: 'CET-6 · U2',
    label: '六级核心 Unit 2',
    count: 30,
    src: '/vocab/cet6-unit2.json',
    desc: '经济、环保与阅读态度词（allocate / emission / skeptical 等 30 词）。'
  },
  {
    id: 'kaoyan-unit1',
    badge: '考研 · U1',
    label: '考研阅读 Unit 1',
    count: 30,
    src: '/vocab/kaoyan-unit1.json',
    desc: '学术逻辑、观点论证与抽象名词（accountability / empirical / paradigm 等 30 词）。'
  },
  {
    id: 'kaoyan-unit2',
    badge: '考研 · U2',
    label: '考研熟词僻义 Unit 2',
    count: 30,
    src: '/vocab/kaoyan-unit2.json',
    desc: '考研阅读高频熟词僻义与评价动词（address / compromise / warrant / weigh 等 30 词）。'
  }
]

const activeId = ref<string>(UNITS[1]!.id)
const activeUnit = computed(() => UNITS.find((u) => u.id === activeId.value) ?? UNITS[0]!)
const totalWords = UNITS.reduce((sum, u) => sum + u.count, 0)

function selectUnit(id: string): void {
  activeId.value = id
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem('english-study-hub:active-vocab-unit', id)
    } catch {
      /* noop */
    }
  }
}

onMounted(() => {
  try {
    const saved = window.localStorage.getItem('english-study-hub:active-vocab-unit')
    if (saved && UNITS.some((u) => u.id === saved)) {
      activeId.value = saved
    }
  } catch {
    /* noop */
  }
})
</script>

<template>
  <section class="vdh-wrap" aria-label="分单元本地 JSON 词库切换台">
    <div class="vdh-header">
      <div>
        <span class="vdh-kicker">UNIT VOCABULARY BANKS</span>
        <h2 class="vdh-heading">分单元本地词库（共 {{ totalWords }} 词 · 独立遗忘曲线）</h2>
      </div>
    </div>

    <div class="vdh-grid" role="tablist" aria-label="选择词汇单元">
      <button
        v-for="unit in UNITS"
        :key="unit.id"
        type="button"
        role="tab"
        class="vdh-tab"
        :aria-selected="unit.id === activeId"
        :class="{ 'is-active': unit.id === activeId }"
        @click="selectUnit(unit.id)"
      >
        <div class="vdh-tab-top">
          <span class="vdh-badge">{{ unit.badge }}</span>
          <span class="vdh-count">{{ unit.count }} 词</span>
        </div>
        <strong class="vdh-label">{{ unit.label }}</strong>
      </button>
    </div>

    <p class="vdh-desc">{{ activeUnit.desc }}</p>

    <VocabCard
      :key="activeUnit.id"
      :src="activeUnit.src"
      :title="activeUnit.label"
      :storage-key="activeUnit.id"
    />
  </section>
</template>

<style scoped>
.vdh-wrap {
  margin: 18px 0 28px;
}

.vdh-header {
  margin-bottom: 12px;
}

.vdh-kicker {
  font-family: var(--en-mono-font);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: var(--vp-c-brand-1);
}

.vdh-heading {
  margin: 4px 0 0 !important;
  padding: 0 !important;
  border: 0 !important;
  font-size: 20px !important;
}

.vdh-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(175px, 1fr));
  gap: 10px;
  margin-bottom: 12px;
}

.vdh-tab {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 12px 14px;
  min-height: 74px;
  border-radius: 14px;
  border: 1.5px solid var(--vp-c-divider);
  background: var(--study-surface-elevated);
  text-align: left;
  cursor: pointer;
  transition: border-color 0.2s, transform 0.16s ease, box-shadow 0.2s;
}

.vdh-tab:hover {
  border-color: var(--vp-c-brand-1);
  transform: translateY(-1px);
}

.vdh-tab.is-active {
  background: var(--study-gradient-ocean);
  border-color: transparent;
  box-shadow: 0 8px 20px rgba(30, 64, 175, 0.24);
}

.vdh-tab-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.vdh-badge {
  font-family: var(--en-mono-font);
  font-size: 10.5px;
  font-weight: 700;
  padding: 2px 7px;
  border-radius: 6px;
  background: var(--vp-c-brand-soft);
  color: var(--vp-c-brand-1);
}

.vdh-tab.is-active .vdh-badge {
  background: rgba(255, 255, 255, 0.2);
  color: #ffffff;
}

.vdh-count {
  font-size: 11.5px;
  font-weight: 600;
  color: var(--vp-c-text-3);
  font-variant-numeric: tabular-nums;
}

.vdh-tab.is-active .vdh-count {
  color: rgba(226, 232, 240, 0.9);
}

.vdh-label {
  font-size: 14.5px;
  font-weight: 700;
  color: var(--vp-c-text-1);
}

.vdh-tab.is-active .vdh-label {
  color: #ffffff;
}

.vdh-desc {
  margin: 0 0 8px !important;
  font-size: 13.5px !important;
  color: var(--vp-c-text-2);
}

@media (max-width: 640px) {
  .vdh-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
