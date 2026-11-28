<script setup lang="ts">
import { computed } from 'vue'
import manifest from '../data/assets.generated.json'

interface AssetEntry {
  path: string
  name: string
  size: number
}

const props = withDefaults(
  defineProps<{
    kind?: 'pdf' | 'audio'
    prefix?: string
  }>(),
  { kind: 'pdf', prefix: '' }
)

const all = computed<AssetEntry[]>(() => manifest[props.kind] as AssetEntry[])

const files = computed(() => all.value.filter((file) => file.path.startsWith(props.prefix)))

const groups = computed(() => {
  const map = new Map<string, AssetEntry[]>()
  for (const file of files.value) {
    const dir = file.path.slice(0, file.path.lastIndexOf('/')) || '/'
    const bucket = map.get(dir) ?? []
    bucket.push(file)
    map.set(dir, bucket)
  }
  return [...map.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([dir, entries]) => ({ dir, entries }))
})

const folderHint = computed(() => {
  if (props.prefix) return `docs/public${props.prefix.replace(/\/$/, '')}/`
  return props.kind === 'pdf' ? 'docs/public/pdfs/' : 'docs/public/audio/'
})

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

const generatedAt = computed(() => String(manifest.generatedAt).slice(0, 10))
</script>

<template>
  <section class="resource-explorer" :aria-label="kind === 'pdf' ? 'PDF 资料' : '听力音频'">
    <header class="resource-explorer__head">
      <p>
        已收录 <strong>{{ files.length }}</strong> 个{{ kind === 'pdf' ? ' PDF' : '音频' }}文件
        <span v-if="files.length">· 清单生成于 {{ generatedAt }}</span>
      </p>
      <span class="resource-explorer__badge">{{ kind === 'pdf' ? 'PDF' : 'AUDIO' }}</span>
    </header>

    <div v-if="files.length" class="resource-explorer__groups">
      <div v-for="group in groups" :key="group.dir" class="resource-explorer__group">
        <p class="resource-explorer__dir">{{ group.dir }}</p>
        <ul>
          <li v-for="file in group.entries" :key="file.path">
            <span class="resource-explorer__icon" aria-hidden="true">{{ kind === 'pdf' ? '📄' : '🎧' }}</span>
            <span class="resource-explorer__name">{{ file.name }}</span>
            <span class="resource-explorer__size">{{ formatSize(file.size) }}</span>
            <a :href="file.path" :download="file.name">下载</a>
          </li>
        </ul>
      </div>
    </div>

    <div v-else class="resource-explorer__empty">
      <p>这个目录还是空的。</p>
      <p>
        把文件放进 <code>{{ folderHint }}</code>，重新运行
        <code>npm run build</code>（或 <code>npm run dev</code>），这里就会自动列出。
      </p>
      <p class="resource-explorer__note">
        文件随站点一起部署，不经过任何第三方网盘；站点会在构建时扫描目录生成清单。
      </p>
    </div>
  </section>
</template>

<style scoped>
.resource-explorer {
  margin: 18px 0;
  border: 1px solid var(--vp-c-divider);
  border-radius: 14px;
  background: var(--vp-c-bg-soft);
  padding: 16px 20px;
}

.resource-explorer__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 12px;
  border-bottom: 1px dashed var(--vp-c-divider);
}

.resource-explorer__head p {
  margin: 0;
  font-size: 13px;
  color: var(--vp-c-text-2);
}

.resource-explorer__head strong {
  color: var(--vp-c-text-1);
  font-size: 15px;
}

.resource-explorer__badge {
  font-size: 10px;
  letter-spacing: 0.14em;
  font-weight: 600;
  color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-soft);
  border-radius: 5px;
  padding: 3px 7px;
}

.resource-explorer__group + .resource-explorer__group {
  margin-top: 14px;
}

.resource-explorer__dir {
  margin: 12px 0 6px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11.5px;
  color: var(--vp-c-text-3);
}

.resource-explorer__group ul {
  margin: 0;
  padding: 0;
  list-style: none;
}

.resource-explorer__group li {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 0;
  border-bottom: 1px solid var(--vp-c-divider);
  font-size: 13.5px;
}

.resource-explorer__group li:last-child {
  border-bottom: 0;
}

.resource-explorer__icon {
  flex: none;
  font-size: 14px;
}

.resource-explorer__name {
  flex: 1;
  min-width: 0;
  color: var(--vp-c-text-1);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.resource-explorer__size {
  flex: none;
  font-size: 11.5px;
  color: var(--vp-c-text-3);
  font-variant-numeric: tabular-nums;
}

.resource-explorer__group a {
  flex: none;
  font-size: 12px;
  color: var(--vp-c-brand-1);
  font-weight: 600;
  text-decoration: none;
  padding: 4px 10px;
  border: 1px solid var(--vp-c-brand-soft);
  border-radius: 7px;
  transition: background-color 0.2s;
}

.resource-explorer__group a:hover {
  background: var(--vp-c-brand-soft);
}

.resource-explorer__empty {
  padding: 18px 0 6px;
  font-size: 13px;
  color: var(--vp-c-text-2);
}

.resource-explorer__empty p {
  margin: 0 0 8px;
}

.resource-explorer__empty code {
  font-size: 12px;
  background: var(--vp-c-default-soft);
  border-radius: 4px;
  padding: 1px 5px;
}

.resource-explorer__note {
  color: var(--vp-c-text-3);
  font-size: 12px;
}
</style>