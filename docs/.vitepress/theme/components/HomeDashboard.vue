<script setup lang="ts">
import { computed } from 'vue'
import assets from '../data/assets.generated.json'
import { sentenceStats } from '../data/sentences'
import { translationStats } from '../data/translations'
import { wordStats } from '../data/words'
import ExamCountdown from './ExamCountdown.vue'

const assetCount = computed(() => assets.pdf.length + assets.audio.length)

const items = computed(() => [
  { value: wordStats.total, label: '核心词条', href: '/vocab/' },
  { value: sentenceStats.total, label: '长难句', href: '/sentences/' },
  { value: translationStats.total, label: '翻译练习', href: '/translate/' },
  { value: assetCount.value, label: '本地资料', href: '/cet6/' }
])
</script>

<template>
  <section class="home-dash" aria-label="学习面板">
    <div class="home-dash__heading">
      <h2>学习面板</h2>
      <p>所有练习数据与资料都在这个仓库里，打开就能学，不依赖任何外部服务。</p>
    </div>

    <div class="home-dash__stats">
      <a v-for="item in items" :key="item.label" :href="item.href" class="home-stat">
        <strong>{{ item.value }}</strong>
        <span>{{ item.label }}</span>
      </a>
    </div>

    <ExamCountdown />

    <div class="home-dash__tips">
      <p>
        <strong>建议节奏：</strong>先做 20 张单词卡热身 → 精读 1 条长难句 → 完成 1 句中译英，约 25 分钟。
      </p>
      <p class="home-dash__muted">
        词库、长难句与译文的原始数据在 <code>docs/.vitepress/theme/data/</code>，直接改 TypeScript 文件即可扩充；
        完整的维护与部署说明见 <a href="/guide/">站点指南</a>。
      </p>
      <p class="home-dash__muted">
        换设备或清理浏览器缓存前，可到
        <a href="/guide/#备份与恢复学习进度">使用指南</a>
        导出完整的学习进度备份。
      </p>
    </div>
  </section>
</template>

<style scoped>
.home-dash {
  max-width: 1152px;
  margin: 0 auto;
  padding: 8px 24px 64px;
}

.home-dash__heading {
  margin: 0 0 22px;
}

.home-dash__heading h2 {
  margin: 0 0 8px;
  padding: 0;
  border: 0;
  font-size: 24px;
  letter-spacing: -0.01em;
}

.home-dash__heading p {
  margin: 0;
  font-size: 14px;
  color: var(--vp-c-text-2);
}

.home-dash__stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
  margin-bottom: 16px;
}

.home-stat {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 14px 16px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 12px;
  background: var(--vp-c-bg-soft);
  text-decoration: none !important;
  transition: border-color 0.2s, transform 0.2s;
}

.home-stat:hover {
  border-color: var(--vp-c-brand-1);
  transform: translateY(-1px);
}

.home-stat strong {
  font-size: 26px;
  line-height: 1.2;
  font-variant-numeric: tabular-nums;
  color: var(--vp-c-text-1);
}

.home-stat span {
  font-size: 12px;
  color: var(--vp-c-text-3);
}

.home-dash__tips {
  margin-top: 18px;
  padding: 16px 18px;
  border-radius: 12px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg-soft);
  font-size: 13px;
  line-height: 1.8;
  color: var(--vp-c-text-2);
}

.home-dash__tips p {
  margin: 0;
}

.home-dash__tips p + p {
  margin-top: 6px;
}

.home-dash__tips strong {
  color: var(--vp-c-text-1);
}

.home-dash__muted {
  color: var(--vp-c-text-3);
  font-size: 12.5px;
}

.home-dash :deep(.exam-countdown) {
  margin-top: 16px;
}

@media (max-width: 768px) {
  .home-dash {
    padding: 4px 20px 48px;
  }

  .home-dash__stats {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 420px) {
  .home-dash {
    padding: 4px 16px 40px;
  }
}
</style>