<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { withBase } from 'vitepress'
import { collectGlobalSrsStats } from '../utils/srs'
import BilingualSearch from './BilingualSearch.vue'

interface LauncherCard {
  title: string
  desc: string
  href: string
  meta: string
}

const CARDS: LauncherCard[] = [
  {
    title: '背单词',
    desc: '六级与考研分单元闪卡、拼写默写与遗忘曲线复习',
    href: '/vocab/card-drill',
    meta: 'VOCAB'
  },
  {
    title: '翻译练习',
    desc: '中英互译默写、双栏对照、核心词高亮与句型解析',
    href: '/translate/drill',
    meta: 'TRANSLATE'
  },
  {
    title: '六级资料',
    desc: '本地真题 PDF、倍速吸底听力样卷与 12 周备考路线',
    href: '/cet6/',
    meta: 'CET-6'
  },
  {
    title: '考研资料',
    desc: '英语一 / 英语二真题归档、书单索引与分阶段计划',
    href: '/kaoyan/',
    meta: 'KAOYAN'
  }
]

const dueCount = ref(0)

onMounted(() => {
  const { dueSet } = collectGlobalSrsStats(Date.now())
  dueCount.value = dueSet.size
})
</script>

<template>
  <main class="ml-page">
    <section class="ml-hero" aria-label="极简启动台">
      <h1 class="ml-title">英语自习室</h1>
      <p v-if="dueCount > 0" class="ml-due">
        今日有 {{ dueCount }} 个词到期 ·
        <a :href="withBase('/vocab/card-drill?filter=due')">立即复习 →</a>
      </p>

      <div class="ml-search">
        <BilingualSearch inline />
      </div>
    </section>

    <section class="ml-grid" aria-label="核心入口">
      <a
        v-for="card in CARDS"
        :key="card.href"
        :href="withBase(card.href)"
        class="ml-card"
      >
        <span class="ml-meta">{{ card.meta }}</span>
        <h2 class="ml-card-title">{{ card.title }}</h2>
        <p class="ml-card-desc">{{ card.desc }}</p>
      </a>
    </section>

    <nav class="ml-secondary" aria-label="更多模块">
      <a :href="withBase('/sentences/')">长难句</a>
      <span aria-hidden="true">·</span>
      <a :href="withBase('/writing/')">限时写作</a>
      <span aria-hidden="true">·</span>
      <a :href="withBase('/guide/#备份与恢复学习进度')">进度备份</a>
    </nav>
  </main>
</template>

<style scoped>
.ml-page {
  max-width: 720px;
  margin: 0 auto;
  padding: 88px 24px 96px;
}

.ml-hero {
  text-align: center;
  margin-bottom: 48px;
}

.ml-title {
  margin: 0;
  font-size: clamp(30px, 5vw, 40px);
  font-weight: 700;
  letter-spacing: -0.03em;
  line-height: 1.2;
  color: var(--vp-c-text-1);
}

.ml-due {
  margin: 14px 0 0;
  font-size: 13.5px;
  color: var(--vp-c-text-3);
}

.ml-due a {
  color: var(--vp-c-brand-1);
  font-weight: 600;
  text-decoration: none;
}

.ml-due a:hover {
  text-decoration: underline;
}

.ml-search {
  margin: 30px auto 0;
  max-width: 560px;
}

.ml-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.ml-card {
  display: flex;
  flex-direction: column;
  padding: 24px;
  min-height: 136px;
  border-radius: 16px;
  border: 1px solid var(--vp-c-divider);
  background: var(--study-surface-elevated);
  text-decoration: none !important;
  transition: border-color 0.2s ease, transform 0.2s ease, background-color 0.2s ease;
}

.ml-card:hover {
  border-color: var(--vp-c-brand-1);
  transform: translateY(-2px);
}

.ml-meta {
  font-family: var(--en-mono-font);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.08em;
  color: var(--vp-c-text-3);
  margin-bottom: 10px;
}

.ml-card-title {
  margin: 0 0 8px;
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

.ml-secondary {
  margin-top: 44px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 14px;
  font-size: 13.5px;
  color: var(--vp-c-text-3);
}

.ml-secondary a {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  color: var(--vp-c-text-2);
  text-decoration: none;
  padding: 6px 8px;
  transition: color 0.18s ease;
}

.ml-secondary a:hover {
  color: var(--vp-c-brand-1);
}

@media (max-width: 640px) {
  .ml-page {
    padding: 48px 18px 64px;
  }

  .ml-hero {
    margin-bottom: 32px;
  }

  .ml-grid {
    grid-template-columns: 1fr;
    gap: 12px;
  }

  .ml-card {
    padding: 20px;
    min-height: 0;
  }
}
</style>
