<script setup lang="ts">
import { computed, ref } from 'vue'
import { withBase } from 'vitepress'
import manifest from '../data/assets.generated.json'
import MediaViewer from './MediaViewer.vue'

interface AssetEntry {
  path: string
  name: string
  size: number
  category?: string
  group?: string
  oversized?: boolean
}

const GROUP_LABELS: Record<string, string> = {
  papers: '真题与解析',
  audio: '听力音频',
  writing: '写作讲义',
  misc: '其他资料'
}

const props = withDefaults(
  defineProps<{
    kind?: 'pdf' | 'audio'
    /** 兼容旧前缀过滤（例如 /pdfs/cet6/ 或 /materials/cet6/） */
    prefix?: string
    /** 推荐按标准化分类过滤：cet6 / kaoyan */
    category?: 'cet6' | 'kaoyan' | ''
    /** 可选按子目录分组过滤：papers / audio / writing */
    group?: string
  }>(),
  { kind: 'pdf', prefix: '', category: '', group: '' }
)

const activePreview = ref<AssetEntry | null>(null)

const all = computed<AssetEntry[]>(() => (manifest[props.kind] ?? []) as AssetEntry[])

const files = computed(() =>
  all.value.filter((file) => {
    if (props.category && file.category !== props.category) return false
    if (props.group && file.group !== props.group) return false
    if (props.prefix && !file.path.startsWith(props.prefix)) return false
    return true
  })
)

const groups = computed(() => {
  const map = new Map<string, AssetEntry[]>()
  for (const file of files.value) {
    const key = file.group || 'misc'
    const bucket = map.get(key) ?? []
    bucket.push(file)
    map.set(key, bucket)
  }
  return [...map.entries()].map(([groupKey, entries]) => ({
    key: groupKey,
    label: GROUP_LABELS[groupKey] || groupKey,
    entries
  }))
})

const folderHint = computed(() => {
  if (props.category && props.group) {
    return `docs/public/materials/${props.category}/${props.group}/`
  }
  if (props.category) {
    const sub = props.kind === 'audio' ? 'audio' : 'papers'
    return `docs/public/materials/${props.category}/${sub}/`
  }
  if (props.prefix) return `docs/public${props.prefix.replace(/\/$/, '')}/`
  return props.kind === 'pdf' ? 'docs/public/materials/' : 'docs/public/materials/'
})

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function togglePreview(file: AssetEntry): void {
  activePreview.value = activePreview.value?.path === file.path ? null : file
}
</script>

<template>
  <section class="re-shell" :aria-label="kind === 'pdf' ? 'PDF 资料' : '听力音频'">
    <header class="re-head">
      <span class="re-count">共 <strong>{{ files.length }}</strong> 份{{ kind === 'pdf' ? ' PDF' : '音频' }}</span>
      <span class="re-dir-hint"><code>{{ folderHint }}</code></span>
    </header>

    <div v-if="files.length" class="re-groups">
      <div v-for="grp in groups" :key="grp.key" class="re-group">
        <p v-if="groups.length > 1" class="re-group-title">{{ grp.label }}</p>
        <ul class="re-list">
          <li v-for="file in grp.entries" :key="file.path" class="re-item">
            <div class="re-info">
              <span class="re-name">{{ file.name }}</span>
              <span class="re-size" :class="{ 'is-over': file.oversized }">
                {{ formatSize(file.size) }}
                <template v-if="file.oversized"> · 超 25 MB 限制</template>
              </span>
            </div>

            <div class="re-actions">
              <button
                type="button"
                class="re-btn"
                :class="{ 'is-active': activePreview?.path === file.path }"
                @click="togglePreview(file)"
              >
                {{ activePreview?.path === file.path ? '收起' : (kind === 'pdf' ? '预览' : '播放') }}
              </button>
              <a :href="withBase(file.path)" :download="file.name" class="re-btn re-btn--ghost">
                下载
              </a>
            </div>
          </li>
        </ul>
      </div>

      <div v-if="activePreview" class="re-preview">
        <MediaViewer
          :key="activePreview.path"
          :pdf-src="kind === 'pdf' ? activePreview.path : ''"
          :pdf-title="activePreview.name"
          :audio-src="kind === 'audio' ? activePreview.path : ''"
          :audio-title="activePreview.name"
          height="560px"
        />
      </div>
    </div>

    <div v-else class="re-empty">
      <p>目录暂为空。将 {{ kind === 'pdf' ? '.pdf' : '.mp3' }} 文件放入 <code>{{ folderHint }}</code>（单文件 ≤ 25 MB），构建后即自动列出并支持在线{{ kind === 'pdf' ? '预览' : '倍速播放' }}。</p>
    </div>
  </section>
</template>

<style scoped>
.re-shell {
  margin: 18px 0 24px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 14px;
  background: var(--study-surface-elevated);
  padding: 16px 18px;
}

.re-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--vp-c-divider);
  font-size: 13px;
  color: var(--vp-c-text-2);
}

.re-count strong {
  color: var(--vp-c-text-1);
}

.re-dir-hint code {
  font-size: 12px;
  color: var(--vp-c-text-3);
}

.re-group + .re-group {
  margin-top: 14px;
}

.re-group-title {
  margin: 10px 0 6px !important;
  font-size: 12px !important;
  font-weight: 700;
  color: var(--vp-c-text-3);
}

.re-list {
  margin: 0 !important;
  padding: 0 !important;
  list-style: none;
}

.re-item {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 0;
  border-bottom: 1px solid var(--vp-c-divider);
}

.re-item:last-child {
  border-bottom: 0;
}

.re-info {
  flex: 1 1 200px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.re-name {
  font-size: 14px;
  font-weight: 600;
  color: var(--vp-c-text-1);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.re-size {
  font-size: 12px;
  color: var(--vp-c-text-3);
  font-variant-numeric: tabular-nums;
}

.re-size.is-over {
  color: var(--study-trap-text);
  font-weight: 600;
}

.re-actions {
  display: inline-flex;
  gap: 6px;
}

.re-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 36px;
  padding: 4px 12px;
  border-radius: 8px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-1) !important;
  font-size: 13px;
  font-weight: 600;
  text-decoration: none !important;
  cursor: pointer;
}

.re-btn.is-active {
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-brand-1) !important;
  background: var(--vp-c-brand-soft);
}

.re-btn--ghost {
  background: transparent;
  color: var(--vp-c-text-2) !important;
}

.re-preview {
  margin-top: 12px;
}

.re-empty {
  padding: 16px 0 4px;
}

.re-empty p {
  margin: 0 !important;
  font-size: 13.5px !important;
  line-height: 1.7 !important;
  color: var(--vp-c-text-2);
}

@media (max-width: 768px) {
  .re-shell {
    padding: 14px;
  }

  .re-actions {
    gap: 8px;
  }

  .re-btn {
    min-height: 44px;
    min-width: 44px;
    padding: 6px 14px;
  }
}
</style>
