<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { withBase } from 'vitepress'
import manifest from '../data/assets.generated.json'

interface AssetEntry {
  path: string
  name: string
  size: number
}

const RATES = [0.8, 1.0, 1.25] as const

const props = withDefaults(
  defineProps<{
    /** 本地 public/ 下的 PDF 路径，例如 /pdfs/cet6/cet6-2025-12.pdf */
    pdfSrc?: string
    /** PDF 显示标题 */
    pdfTitle?: string
    /** 本地 public/ 下的听力 MP3 路径，例如 /audio/cet6/cet6-2025-12.mp3 */
    audioSrc?: string
    /** 听力音频标题 */
    audioTitle?: string
    /** 桌面端内嵌 PDF 高度 */
    height?: string
    /** 是否以轻量级吸底悬浮条展示音频播放器（默认 true） */
    stickyAudio?: boolean
  }>(),
  {
    pdfSrc: '',
    pdfTitle: '本地 PDF 讲义',
    audioSrc: '',
    audioTitle: '本地听力音频',
    height: '620px',
    stickyAudio: true
  }
)

const mounted = ref(false)
const isMobile = ref(false)
const showInlinePdf = ref(true)

const audioEl = ref<HTMLAudioElement | null>(null)
const isPlaying = ref(false)
const currentTime = ref(0)
const duration = ref(0)
const playbackRate = ref<number>(1.0)
const audioError = ref(false)
const playerMinimized = ref(false)

const pdfUrl = computed(() => (props.pdfSrc ? withBase(props.pdfSrc) : ''))
const audioUrl = computed(() => (props.audioSrc ? withBase(props.audioSrc) : ''))

const pdfExistsInManifest = computed(() => {
  if (!props.pdfSrc) return false
  return (manifest.pdf as AssetEntry[]).some((item) => item.path === props.pdfSrc)
})

const audioExistsInManifest = computed(() => {
  if (!props.audioSrc) return false
  return (manifest.audio as AssetEntry[]).some((item) => item.path === props.audioSrc)
})

const progressPercent = computed(() => {
  if (!duration.value || !Number.isFinite(duration.value)) return 0
  return Math.min(100, Math.max(0, (currentTime.value / duration.value) * 100))
})

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '00:00'
  const total = Math.floor(sec)
  const mins = Math.floor(total / 60)
  const secs = total % 60
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

function updateBodyStickyClass(): void {
  if (typeof document === 'undefined') return
  const active = Boolean(
    props.audioSrc && audioExistsInManifest.value && props.stickyAudio && !playerMinimized.value
  )
  document.body.classList.toggle('has-sticky-audio-player', active)
}

function detectViewport(): void {
  if (typeof window === 'undefined') return
  const narrow = window.matchMedia('(max-width: 768px)').matches
  const ios = /iPad|iPhone|iPod/.test(window.navigator.userAgent)
  const nextMobile = narrow || ios
  if (isMobile.value !== nextMobile) {
    isMobile.value = nextMobile
    // iPhone Safari 内嵌多页 PDF 体验较差，移动端默认展示友好全屏跳转卡，同时支持手动展开内嵌
    if (nextMobile) showInlinePdf.value = false
    else showInlinePdf.value = true
  }
}

function togglePlay(): void {
  const el = audioEl.value
  if (!el) return
  if (el.paused) {
    audioError.value = false
    el.playbackRate = playbackRate.value
    el.play().catch(() => {
      audioError.value = true
      isPlaying.value = false
    })
  } else {
    el.pause()
  }
}

function seekBy(delta: number): void {
  const el = audioEl.value
  if (!el) return
  const target = Math.max(0, Math.min(el.duration || Infinity, el.currentTime + delta))
  el.currentTime = target
  currentTime.value = target
}

function onSeekInput(event: Event): void {
  const el = audioEl.value
  const input = event.target as HTMLInputElement
  if (!el || !duration.value) return
  const next = (Number(input.value) / 100) * duration.value
  el.currentTime = next
  currentTime.value = next
}

function setRate(rate: number): void {
  playbackRate.value = rate
  if (audioEl.value) {
    audioEl.value.playbackRate = rate
  }
}

function onTimeUpdate(): void {
  if (!audioEl.value) return
  currentTime.value = audioEl.value.currentTime
}

function onLoadedMetadata(): void {
  if (!audioEl.value) return
  duration.value = audioEl.value.duration
  audioEl.value.playbackRate = playbackRate.value
  audioError.value = false
}

function onAudioError(): void {
  isPlaying.value = false
  audioError.value = true
}

watch(playerMinimized, () => {
  updateBodyStickyClass()
})

onMounted(() => {
  mounted.value = true
  detectViewport()
  updateBodyStickyClass()
  window.addEventListener('resize', detectViewport)
})

onBeforeUnmount(() => {
  if (audioEl.value) {
    audioEl.value.pause()
  }
  if (typeof window !== 'undefined') {
    window.removeEventListener('resize', detectViewport)
  }
  if (typeof document !== 'undefined') {
    document.body.classList.remove('has-sticky-audio-player')
  }
})
</script>

<template>
  <section class="mv-shell" aria-label="本地学习资料阅读与听力播放器">
    <!-- 纯文本页尚未放入可选 PDF/音频时，只渲染极简一行挂载提示，不打断正文阅读 -->
    <div
      v-if="(pdfSrc || audioSrc) && !pdfExistsInManifest && !audioExistsInManifest"
      class="mv-pending-bar"
    >
      <span class="mv-file-status is-pending">可选媒体挂载</span>
      <span class="mv-pending-text">
        将本地
        <code v-if="pdfSrc">docs/public{{ pdfSrc }}</code>
        <template v-if="pdfSrc && audioSrc"> 或 </template>
        <code v-if="audioSrc">docs/public{{ audioSrc }}</code>
        放入仓库并重新构建，即可在此直接预览 PDF 与倍速精听。
      </span>
    </div>

    <template v-else>
      <!-- PDF 资料阅读模块 -->
      <div v-if="pdfSrc" class="mv-pdf-card">
        <header class="mv-pdf-head">
          <div class="mv-pdf-title-wrap">
            <span class="mv-badge">PDF 讲义</span>
            <h4 class="mv-pdf-title">{{ pdfTitle }}</h4>
            <span class="mv-file-status" :class="pdfExistsInManifest ? 'is-ready' : 'is-pending'">
              {{ pdfExistsInManifest ? '本地文件就绪' : '待放入本地文件' }}
            </span>
          </div>

          <div v-if="pdfExistsInManifest" class="mv-pdf-actions">
            <a
              :href="pdfUrl"
              target="_blank"
              rel="noopener"
              class="mv-action-btn mv-action-btn--primary"
            >
              ↗ 新标签页全屏打开
            </a>
            <a :href="pdfUrl" download class="mv-action-btn">
              ⬇ 下载 PDF
            </a>
            <button
              type="button"
              class="mv-action-btn mv-action-btn--ghost"
              @click="showInlinePdf = !showInlinePdf"
            >
              {{ showInlinePdf ? '收起预览' : '内嵌预览' }}
            </button>
          </div>
        </header>

        <div v-if="!pdfExistsInManifest" class="mv-placeholder">
          <p>
            尚未在本地仓库检测到 <code>docs/public{{ pdfSrc }}</code>。
          </p>
          <p class="mv-placeholder-sub">
            请将对应的 PDF 讲义放入该路径后重新运行 <code>npm run docs:build</code>（或重启开发服务器），即可直接在线预览与下载。
          </p>
        </div>

        <template v-else>
          <div v-if="mounted && isMobile && !showInlinePdf" class="mv-mobile-pdf-banner">
            <p>移动端（特别是 iPhone Safari）推荐使用系统原生全屏阅读器打开 PDF，滑动缩放更流畅。</p>
            <div class="mv-mobile-pdf-btns">
              <a
                :href="pdfUrl"
                target="_blank"
                rel="noopener"
                class="mv-action-btn mv-action-btn--primary"
              >
                全屏打开 PDF
              </a>
              <button type="button" class="mv-action-btn" @click="showInlinePdf = true">
                页内嵌入查看
              </button>
            </div>
          </div>

          <div v-if="showInlinePdf" class="mv-iframe-wrap" :style="{ height }">
            <iframe
              :src="`${pdfUrl}#view=FitH`"
              :title="pdfTitle"
              class="mv-iframe"
              loading="lazy"
            />
          </div>
        </template>
      </div>

      <!-- 本地听力音频模块：正文占位提示 + 轻量级吸底播放器 -->
      <div v-if="audioSrc" class="mv-audio-anchor">
        <div class="mv-audio-anchor-info">
          <span class="mv-badge mv-badge--audio">LISTENING MP3</span>
          <strong>{{ audioTitle }}</strong>
          <span class="mv-file-status" :class="audioExistsInManifest ? 'is-ready' : 'is-pending'">
            {{ audioExistsInManifest ? '本地音频就绪' : '待放入本地文件' }}
          </span>
        </div>
        <p v-if="!audioExistsInManifest" class="mv-audio-hint">
          将音频放入 <code>docs/public{{ audioSrc }}</code> 后即可在下方吸底播放器中倍速精听（支持 0.8x / 1.0x / 1.25x 与 ±5 秒快进/快退）。
        </p>
        <div v-else class="mv-audio-inline-controls">
          <button type="button" class="mv-action-btn mv-action-btn--primary" @click="togglePlay">
            {{ isPlaying ? '⏸ 暂停播放' : '▶ 开始播放听力' }}
          </button>
          <button
            v-if="stickyAudio && playerMinimized"
            type="button"
            class="mv-action-btn"
            @click="playerMinimized = false"
          >
            展开吸底控制条
          </button>
        </div>
      </div>
    </template>

    <!-- 隐藏的原生 audio 节点（仅文件存在时挂载，避免 404 请求） -->
    <audio
      v-if="audioSrc && audioExistsInManifest"
      ref="audioEl"
      :src="audioUrl"
      preload="metadata"
      @play="isPlaying = true"
      @pause="isPlaying = false"
      @ended="isPlaying = false"
      @timeupdate="onTimeUpdate"
      @loadedmetadata="onLoadedMetadata"
      @error="onAudioError"
    />

    <!-- 轻量级吸底悬浮播放器（仅本地音频存在且在客户端时渲染） -->
    <ClientOnly>
      <div
        v-if="audioSrc && audioExistsInManifest && stickyAudio && !playerMinimized"
        class="mv-sticky-player"
        role="region"
        :aria-label="`吸底音频播放器：${audioTitle}`"
      >
        <div class="mv-sticky-inner">
          <div class="mv-sticky-meta">
            <span class="mv-sticky-title">{{ audioTitle }}</span>
            <span v-if="audioError" class="mv-sticky-err">未找到本地音频文件（{{ audioSrc }}）</span>
            <span v-else class="mv-sticky-time">
              {{ formatTime(currentTime) }} / {{ formatTime(duration) }}
            </span>
          </div>

          <div class="mv-sticky-controls">
            <button
              type="button"
              class="mv-ctrl-btn"
              aria-label="后退 5 秒"
              @click="seekBy(-5)"
            >
              -5s
            </button>
            <button
              type="button"
              class="mv-ctrl-btn mv-ctrl-btn--play"
              :aria-label="isPlaying ? '暂停' : '播放'"
              @click="togglePlay"
            >
              {{ isPlaying ? '⏸' : '▶' }}
            </button>
            <button
              type="button"
              class="mv-ctrl-btn"
              aria-label="前进 5 秒"
              @click="seekBy(5)"
            >
              +5s
            </button>

            <input
              type="range"
              class="mv-seek"
              min="0"
              max="100"
              step="0.2"
              :value="progressPercent"
              aria-label="音频进度"
              @input="onSeekInput"
            />

            <div class="mv-rates" role="group" aria-label="播放倍速">
              <button
                v-for="r in RATES"
                :key="r"
                type="button"
                class="mv-rate-btn"
                :class="{ 'is-active': playbackRate === r }"
                @click="setRate(r)"
              >
                {{ r }}x
              </button>
            </div>

            <button
              type="button"
              class="mv-ctrl-btn mv-ctrl-btn--min"
              title="收起播放器"
              aria-label="收起播放器"
              @click="playerMinimized = true"
            >
              ✕
            </button>
          </div>
        </div>
      </div>

      <button
        v-else-if="audioSrc && stickyAudio && playerMinimized"
        type="button"
        class="mv-mini-fab"
        @click="playerMinimized = false"
      >
        🎧 {{ isPlaying ? '播放中' : '听力播放器' }}
      </button>
    </ClientOnly>
  </section>
</template>

<style scoped>
.mv-shell {
  margin: 22px 0;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.mv-pdf-card,
.mv-audio-anchor {
  border: 1px solid var(--vp-c-divider);
  border-radius: 18px;
  background: var(--study-surface-elevated);
  padding: 18px 20px;
  box-shadow: var(--study-shadow-sm);
}

.mv-pdf-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 14px;
}

.mv-pdf-title-wrap,
.mv-audio-anchor-info {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.mv-badge {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.06em;
  color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-soft);
  padding: 3px 8px;
  border-radius: 6px;
}

.mv-badge--audio {
  color: var(--vp-c-tip-1);
  background: var(--vp-c-tip-soft);
}

.mv-pdf-title {
  margin: 0 !important;
  font-size: 16px !important;
  line-height: 1.3;
}

.mv-file-status {
  font-size: 11.5px;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: 999px;
}

.mv-file-status.is-ready {
  background: var(--study-ok-bg);
  color: var(--study-ok-text);
}

.mv-file-status.is-pending {
  background: var(--study-mark-bg);
  color: var(--study-mark-text);
}

.mv-pdf-actions,
.mv-audio-inline-controls,
.mv-mobile-pdf-btns {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.mv-action-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  padding: 6px 14px;
  border-radius: 10px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg);
  color: var(--vp-c-text-1) !important;
  text-decoration: none !important;
  font-size: 13.5px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  transition: border-color 0.2s, transform 0.15s ease;
}

.mv-action-btn:hover {
  border-color: var(--vp-c-brand-1);
}

.mv-action-btn--primary {
  background: var(--vp-c-brand-1);
  border-color: var(--vp-c-brand-1);
  color: #ffffff !important;
}

.mv-action-btn--ghost {
  color: var(--vp-c-text-2) !important;
}

.mv-placeholder,
.mv-mobile-pdf-banner {
  padding: 16px;
  border-radius: 12px;
  background: var(--vp-c-bg);
  border: 1px dashed var(--vp-c-divider);
  font-size: 14px;
  color: var(--vp-c-text-2);
}

.mv-pending-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 10px;
  padding: 10px 14px;
  border-radius: 12px;
  background: var(--vp-c-bg-soft);
  border: 1px dashed var(--vp-c-divider);
  font-size: 13px;
  line-height: 1.6;
  color: var(--vp-c-text-2);
}

.mv-pending-text code {
  font-size: 12px;
}

.mv-placeholder p,
.mv-mobile-pdf-banner p {
  margin: 0 0 8px !important;
  font-size: 14px !important;
  line-height: 1.7 !important;
}

.mv-placeholder-sub {
  margin-bottom: 0 !important;
  font-size: 13px !important;
  color: var(--vp-c-text-3);
}

.mv-iframe-wrap {
  width: 100%;
  border-radius: 12px;
  overflow: hidden;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg);
}

.mv-iframe {
  width: 100%;
  height: 100%;
  border: 0;
  display: block;
}

.mv-audio-hint {
  margin: 10px 0 0 !important;
  font-size: 13.5px !important;
  color: var(--vp-c-text-2);
}

.mv-audio-inline-controls {
  margin-top: 12px;
}

/* ---------- 吸底播放器 ---------- */

.mv-sticky-player {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 60;
  padding: 10px 16px calc(10px + env(safe-area-inset-bottom, 0px));
  background: color-mix(in srgb, var(--vp-c-bg-elv, var(--vp-c-bg)) 92%, transparent);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  border-top: 1px solid var(--vp-c-divider);
  box-shadow: 0 -8px 28px rgba(0, 0, 0, 0.12);
}

.mv-sticky-inner {
  max-width: 960px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.mv-sticky-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  font-size: 12.5px;
}

.mv-sticky-title {
  font-weight: 700;
  color: var(--vp-c-text-1);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mv-sticky-time {
  font-family: var(--en-mono-font);
  font-variant-numeric: tabular-nums;
  color: var(--vp-c-text-2);
  white-space: nowrap;
}

.mv-sticky-err {
  color: var(--study-trap-text);
  font-weight: 600;
  white-space: nowrap;
}

.mv-sticky-controls {
  display: flex;
  align-items: center;
  gap: 8px;
}

.mv-ctrl-btn {
  min-width: 42px;
  min-height: 40px;
  padding: 0 10px;
  border-radius: 10px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg);
  color: var(--vp-c-text-1);
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  flex: none;
}

.mv-ctrl-btn--play {
  background: var(--study-gradient-ocean);
  border-color: transparent;
  color: #ffffff;
  font-size: 15px;
  box-shadow: 0 4px 12px rgba(30, 64, 175, 0.28);
}

.mv-ctrl-btn--min {
  min-width: 36px;
  padding: 0 8px;
  color: var(--vp-c-text-3);
}

.mv-seek {
  flex: 1;
  min-width: 60px;
  height: 6px;
  accent-color: var(--vp-c-brand-1);
  cursor: pointer;
}

.mv-rates {
  display: inline-flex;
  border: 1px solid var(--vp-c-divider);
  border-radius: 9px;
  overflow: hidden;
  flex: none;
}

.mv-rate-btn {
  min-height: 36px;
  padding: 0 8px;
  border: 0;
  background: var(--vp-c-bg);
  color: var(--vp-c-text-2);
  font-size: 12px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
}

.mv-rate-btn.is-active {
  background: var(--vp-c-brand-1);
  color: #ffffff;
}

.mv-mini-fab {
  position: fixed;
  right: 16px;
  bottom: calc(16px + env(safe-area-inset-bottom, 0px));
  z-index: 60;
  min-height: 44px;
  padding: 8px 16px;
  border-radius: 999px;
  border: 1px solid var(--vp-c-brand-1);
  background: var(--vp-c-brand-1);
  color: #ffffff;
  font-size: 13.5px;
  font-weight: 700;
  box-shadow: var(--study-shadow-md);
  cursor: pointer;
}

@media (max-width: 768px) {
  .mv-pdf-card,
  .mv-audio-anchor {
    padding: 14px;
  }

  .mv-pdf-actions {
    width: 100%;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }

  .mv-pdf-actions .mv-action-btn {
    width: 100%;
    min-height: 44px;
  }

  .mv-pdf-actions .mv-action-btn--primary {
    grid-column: 1 / -1;
  }

  .mv-mobile-pdf-btns {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
    width: 100%;
  }

  .mv-mobile-pdf-btns .mv-action-btn {
    width: 100%;
    min-height: 44px;
  }

  .mv-sticky-controls {
    flex-wrap: wrap;
    gap: 8px;
  }

  .mv-ctrl-btn,
  .mv-ctrl-btn--min {
    min-width: 44px;
    min-height: 44px;
  }

  .mv-rate-btn {
    min-width: 44px;
    min-height: 44px;
    padding: 0 10px;
  }

  .mv-seek {
    order: -1;
    flex: 1 0 100%;
    margin-bottom: 2px;
  }

  .mv-rates {
    margin-left: auto;
  }
}
</style>
