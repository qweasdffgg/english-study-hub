<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { exams } from '../data/exams'
import { readJSON } from '../utils/storage'

type Direction = 'zh-en' | 'en-zh'
type BankId = 'cet6' | 'kaoyan'
type Mode = 'quiz' | 'spell'

interface DirectionStat {
  attempts: number
  best: number
}

type TranslateStats = Record<Direction, DirectionStat>

interface VocabSettings {
  bank: BankId
  mode: Mode
  autoSpeak: boolean
}

interface BackupProgress {
  examTarget: string | null
  vocabKnown: string[]
  sentencesMastered: string[]
  translateStats: TranslateStats
  vocabNotebook: string[]
  vocabSettings: VocabSettings | null
  /** 新版组件（VocabCard / SRS / TranslationDrill / WritingDrill 等）所有 english-study-hub:* 记录 */
  hubRecords?: Record<string, unknown>
}

interface BackupFile {
  app: 'english-study-hub'
  version: 1 | 2
  exportedAt: string
  progress: BackupProgress
}

type StatusKind = 'success' | 'error'

interface StatusMessage {
  kind: StatusKind
  text: string
}

const EXAM_KEY = 'english-studio:exam-target'
const KNOWN_KEY = 'english-studio:vocab-known'
const MASTERED_KEY = 'english-studio:sentences-mastered'
const STATS_KEY = 'english-studio:translate-stats'
const NOTEBOOK_KEY = 'english-studio:vocab-trainer:notebook'
const SETTINGS_KEY = 'english-studio:vocab-trainer:settings'
const HUB_PREFIX = 'english-study-hub:'

const MAX_FILE_BYTES = 2 * 1024 * 1024
const validExamIds = new Set(exams.map((exam) => exam.id))

const fileInput = ref<HTMLInputElement | null>(null)
const ready = ref(false)
const busy = ref(false)
const status = ref<StatusMessage | null>(null)
const snapshot = ref<BackupProgress | null>(null)

function countHubMastered(hubRecords?: Record<string, unknown>): number {
  if (!hubRecords) return 0
  const set = new Set<string>()
  for (const [key, val] of Object.entries(hubRecords)) {
    if (!key.startsWith('english-study-hub:vocab-card:') || !isRecord(val)) continue
    for (const [word, entry] of Object.entries(val)) {
      if (entry === 'mastered' || (isRecord(entry) && entry.status === 'mastered')) {
        set.add(word.toLowerCase())
      }
    }
  }
  return set.size
}

const summary = computed(() => {
  const progress = snapshot.value
  const attempts = progress
    ? progress.translateStats['zh-en'].attempts + progress.translateStats['en-zh'].attempts
    : 0
  const exam = progress?.examTarget
    ? exams.find((item) => item.id === progress.examTarget)?.short
    : '默认'
  const mastered = (progress?.vocabKnown.length ?? 0) + countHubMastered(progress?.hubRecords)

  return [
    { label: '已掌握词', value: mastered },
    { label: '生词本', value: progress?.vocabNotebook.length ?? 0 },
    { label: '已掌握句子', value: progress?.sentencesMastered.length ?? 0 },
    { label: '翻译 / 目标', value: `${attempts}次 · ${exam ?? '默认'}` }
  ]
})

const statusText = computed(() => status.value?.text ?? '')

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function readArray(key: string): string[] {
  const value = readJSON<unknown>(key, [])
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []
}

function normalizeStat(value: unknown): DirectionStat {
  if (!isRecord(value)) return { attempts: 0, best: 0 }
  const attempts =
    typeof value.attempts === 'number' && Number.isFinite(value.attempts) && value.attempts > 0
      ? Math.floor(value.attempts)
      : 0
  const best =
    typeof value.best === 'number' && Number.isFinite(value.best)
      ? Math.min(100, Math.max(0, Math.round(value.best)))
      : 0
  return { attempts, best }
}

function normalizeStats(value: unknown): TranslateStats {
  const stats = isRecord(value) ? value : {}
  return {
    'zh-en': normalizeStat(stats['zh-en']),
    'en-zh': normalizeStat(stats['en-zh'])
  }
}

function normalizeSettings(value: unknown): VocabSettings | null {
  if (!isRecord(value)) return null
  const bank = value.bank === 'cet6' || value.bank === 'kaoyan' ? value.bank : null
  const mode = value.mode === 'quiz' || value.mode === 'spell' ? value.mode : null
  if (!bank || !mode || typeof value.autoSpeak !== 'boolean') return null
  return { bank, mode, autoSpeak: value.autoSpeak }
}

function readHubRecords(): Record<string, unknown> {
  const records: Record<string, unknown> = {}
  if (typeof window === 'undefined') return records
  try {
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i)
      if (!key || !key.startsWith(HUB_PREFIX)) continue
      const raw = window.localStorage.getItem(key)
      if (raw === null) continue
      try {
        records[key] = JSON.parse(raw)
      } catch {
        records[key] = raw
      }
    }
  } catch {
    /* 隐私模式忽略 */
  }
  return records
}

function readProgress(): BackupProgress {
  const savedExam = readJSON<string | null>(EXAM_KEY, null)
  return {
    examTarget: typeof savedExam === 'string' && validExamIds.has(savedExam) ? savedExam : null,
    vocabKnown: readArray(KNOWN_KEY),
    sentencesMastered: readArray(MASTERED_KEY),
    translateStats: normalizeStats(readJSON<unknown>(STATS_KEY, null)),
    vocabNotebook: readArray(NOTEBOOK_KEY),
    vocabSettings: normalizeSettings(readJSON<unknown>(SETTINGS_KEY, null)),
    hubRecords: readHubRecords()
  }
}

function canUseStorage(): boolean {
  if (typeof window === 'undefined') return false
  try {
    const key = 'english-studio:backup-probe'
    window.localStorage.setItem(key, '1')
    window.localStorage.removeItem(key)
    return true
  } catch {
    return false
  }
}

function dateStamp(date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function setStatus(kind: StatusKind, text: string) {
  status.value = { kind, text }
}

function downloadJSON(content: string, filename: string) {
  const blob = new Blob([content], { type: 'application/json;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.rel = 'noopener'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function exportBackup() {
  if (!ready.value || busy.value) return
  busy.value = true
  setStatus('success', '')
  try {
    const progress = readProgress()
    const backup: BackupFile = {
      app: 'english-study-hub',
      version: 2,
      exportedAt: new Date().toISOString(),
      progress
    }
    downloadJSON(
      JSON.stringify(backup, null, 2),
      `english-study-backup-${dateStamp()}.json`
    )
    snapshot.value = progress
    setStatus('success', `已导出备份：${dateStamp()}。请把 JSON 文件保存到网盘或邮箱。`)
  } catch (error) {
    setStatus('error', `导出失败：${error instanceof Error ? error.message : '浏览器存储不可用。'}`)
  } finally {
    busy.value = false
  }
}

function pickBackup() {
  if (!ready.value || busy.value) return
  setStatus('success', '')
  fileInput.value?.click()
}

function validateArray(value: unknown, field: string, errors: string[]): string[] {
  if (!Array.isArray(value)) {
    errors.push(`${field} 必须是字符串数组`)
    return []
  }
  if (value.some((item) => typeof item !== 'string')) {
    errors.push(`${field} 包含非字符串项`)
  }
  return value.filter((item): item is string => typeof item === 'string')
}

function validateBackup(raw: unknown): BackupProgress {
  const errors: string[] = []
  if (!isRecord(raw)) throw new Error('JSON 根节点必须是一个对象。')
  if (raw.app !== 'english-study-hub') errors.push('app 必须是 english-study-hub')
  if (raw.version !== 1 && raw.version !== 2) errors.push('version 必须是 1 或 2')
  if (typeof raw.exportedAt !== 'string' || Number.isNaN(Date.parse(raw.exportedAt))) {
    errors.push('exportedAt 必须是 ISO 时间字符串')
  }

  const progress = raw.progress
  if (!isRecord(progress)) {
    throw new Error('progress 字段缺失或不是对象。')
  }

  const examTarget =
    progress.examTarget === null || typeof progress.examTarget === 'string'
      ? progress.examTarget
      : (errors.push('progress.examTarget 必须是字符串或 null'), null)
  if (typeof examTarget === 'string' && !validExamIds.has(examTarget)) {
    errors.push(`progress.examTarget "${examTarget}" 不是当前支持的考试`)
  }

  const vocabKnown = validateArray(progress.vocabKnown, 'progress.vocabKnown', errors)
  const sentencesMastered = validateArray(
    progress.sentencesMastered,
    'progress.sentencesMastered',
    errors
  )
  const vocabNotebook = validateArray(progress.vocabNotebook, 'progress.vocabNotebook', errors)

  const stats = progress.translateStats
  if (!isRecord(stats)) {
    errors.push('progress.translateStats 必须是对象')
  } else {
    for (const direction of ['zh-en', 'en-zh'] as const) {
      const stat = stats[direction]
      if (!isRecord(stat)) {
        errors.push(`progress.translateStats.${direction} 必须是对象`)
        continue
      }
      if (
        typeof stat.attempts !== 'number' ||
        !Number.isInteger(stat.attempts) ||
        stat.attempts < 0
      ) {
        errors.push(`progress.translateStats.${direction}.attempts 必须是非负整数`)
      }
      if (
        typeof stat.best !== 'number' ||
        !Number.isFinite(stat.best) ||
        stat.best < 0 ||
        stat.best > 100
      ) {
        errors.push(`progress.translateStats.${direction}.best 必须是 0–100 的数字`)
      }
    }
  }

  let vocabSettings: VocabSettings | null = null
  if (progress.vocabSettings !== null) {
    if (!isRecord(progress.vocabSettings)) {
      errors.push('progress.vocabSettings 必须是对象或 null')
    } else {
      const value = progress.vocabSettings
      if (value.bank !== 'cet6' && value.bank !== 'kaoyan') {
        errors.push('progress.vocabSettings.bank 必须是 cet6 或 kaoyan')
      }
      if (value.mode !== 'quiz' && value.mode !== 'spell') {
        errors.push('progress.vocabSettings.mode 必须是 quiz 或 spell')
      }
      if (typeof value.autoSpeak !== 'boolean') {
        errors.push('progress.vocabSettings.autoSpeak 必须是布尔值')
      }
      if (
        (value.bank === 'cet6' || value.bank === 'kaoyan') &&
        (value.mode === 'quiz' || value.mode === 'spell') &&
        typeof value.autoSpeak === 'boolean'
      ) {
        vocabSettings = { bank: value.bank, mode: value.mode, autoSpeak: value.autoSpeak }
      }
    }
  }

  let hubRecords: Record<string, unknown> = {}
  if (progress.hubRecords !== undefined) {
    if (!isRecord(progress.hubRecords)) {
      errors.push('progress.hubRecords 必须是对象')
    } else {
      for (const [k, v] of Object.entries(progress.hubRecords)) {
        if (k.startsWith(HUB_PREFIX)) {
          hubRecords[k] = v
        }
      }
    }
  }

  if (errors.length > 0) {
    throw new Error(errors.join('；'))
  }

  return {
    examTarget: typeof examTarget === 'string' ? examTarget : null,
    vocabKnown,
    sentencesMastered,
    translateStats: progress.translateStats as TranslateStats,
    vocabNotebook,
    vocabSettings,
    hubRecords
  }
}

function applyProgress(progress: BackupProgress) {
  if (typeof window === 'undefined') return

  const entries: Array<[string, unknown]> = [
    [EXAM_KEY, progress.examTarget],
    [KNOWN_KEY, progress.vocabKnown],
    [MASTERED_KEY, progress.sentencesMastered],
    [STATS_KEY, progress.translateStats],
    [NOTEBOOK_KEY, progress.vocabNotebook],
    [SETTINGS_KEY, progress.vocabSettings]
  ]

  if (progress.hubRecords) {
    for (const [k, v] of Object.entries(progress.hubRecords)) {
      if (k.startsWith(HUB_PREFIX)) {
        entries.push([k, v])
      }
    }
  }

  const previous = new Map<string, string | null>()
  for (const [key] of entries) previous.set(key, window.localStorage.getItem(key))

  try {
    for (const [key, value] of entries) {
      if (value === null) window.localStorage.removeItem(key)
      else window.localStorage.setItem(key, JSON.stringify(value))
    }
  } catch (error) {
    for (const [key, value] of previous) {
      try {
        if (value === null) window.localStorage.removeItem(key)
        else window.localStorage.setItem(key, value)
      } catch {
        /* 回滚也失败时只能保留原错误 */
      }
    }
    throw new Error(
      error instanceof Error && error.name === 'QuotaExceededError'
        ? '浏览器本地存储空间不足，恢复失败。'
        : '浏览器禁止写入本地存储，恢复失败。'
    )
  }
}

async function handleFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return

  busy.value = true
  setStatus('success', '正在读取备份…')
  try {
    if (file.size > MAX_FILE_BYTES) {
      throw new Error('备份文件超过 2 MB，请确认选择的是本站导出的 JSON。')
    }
    let raw: unknown
    try {
      raw = JSON.parse(await file.text())
    } catch {
      throw new Error('文件不是合法的 JSON，请选择本站导出的备份文件。')
    }
    const progress = validateBackup(raw)
    applyProgress(progress)
    snapshot.value = progress
    setStatus('success', '恢复成功，正在刷新页面以重新读取进度…')
    window.setTimeout(() => window.location.reload(), 1000)
  } catch (error) {
    setStatus(
      'error',
      error instanceof Error ? error.message : '读取备份失败，请确认文件是有效的 JSON。'
    )
  } finally {
    busy.value = false
  }
}

onMounted(() => {
  ready.value = canUseStorage()
  if (ready.value) {
    snapshot.value = readProgress()
  } else {
    setStatus('error', '当前浏览器禁用了本地存储，无法备份或恢复进度。')
  }
})
</script>

<template>
  <section class="pb-card" aria-labelledby="pb-title">
    <div class="pb-head">
      <span class="pb-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7">
          <path d="M4 7.5h16" stroke-linecap="round" />
          <path d="M6.5 7.5v11A1.5 1.5 0 0 0 8 20h8a1.5 1.5 0 0 0 1.5-1.5v-11" />
          <path d="M9.5 7.5V5h5v2.5" stroke-linejoin="round" />
          <path d="M12 11v5m0 0 2-2m-2 2-2-2" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </span>
      <div>
        <p class="pb-kicker">本地记录</p>
        <p id="pb-title" class="pb-title">备份与恢复</p>
      </div>
    </div>

    <p class="pb-lead">
      本站没有账号，生词本、掌握标记、翻译统计和倒计时选择只保存在当前浏览器。换设备或清理缓存前，先导出一份 JSON 备份。
    </p>

    <div class="pb-summary" aria-label="当前记录的概览">
      <span v-for="item in summary" :key="item.label" class="pb-chip">
        {{ item.label }}
        <strong>{{ item.value }}</strong>
      </span>
    </div>

    <div class="pb-actions">
      <button
        type="button"
        class="pb-btn pb-btn--primary"
        :disabled="!ready || busy"
        @click="exportBackup"
      >
        导出备份
      </button>
      <button
        type="button"
        class="pb-btn pb-btn--ghost"
        :disabled="!ready || busy"
        @click="pickBackup"
      >
        恢复备份
      </button>
      <input
        ref="fileInput"
        class="pb-file"
        type="file"
        accept="application/json,.json"
        aria-hidden="true"
        tabindex="-1"
        @change="handleFile"
      />
    </div>

    <p
      v-if="statusText"
      class="pb-status"
      :class="`pb-status--${status?.kind}`"
      role="status"
      aria-live="polite"
    >
      {{ statusText }}
    </p>

    <p class="pb-note">
      备份只包含本站的六类学习记录，不包含词库和资料文件；恢复会覆盖当前记录并自动刷新页面。建议在阶段模考或换设备前备份一次。
    </p>
  </section>
</template>

<style scoped>
.pb-card {
  margin: 20px 0;
  padding: 20px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 14px;
  background:
    radial-gradient(circle at 100% 0, var(--vp-c-brand-soft), transparent 42%),
    var(--vp-c-bg-soft);
}

.pb-head {
  display: flex;
  align-items: center;
  gap: 12px;
}

.pb-icon {
  display: grid;
  place-items: center;
  flex: 0 0 auto;
  width: 40px;
  height: 40px;
  border-radius: 11px;
  background: var(--vp-c-brand-soft);
  color: var(--vp-c-brand-1);
}

.pb-icon svg {
  width: 22px;
  height: 22px;
}

.pb-kicker {
  margin: 0 0 2px;
  color: var(--vp-c-text-3);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.pb-title {
  margin: 0;
  padding: 0;
  border: 0;
  color: var(--vp-c-text-1);
  font-size: 17px;
  font-weight: 600;
  line-height: 1.35;
}

.pb-lead {
  margin: 12px 0 14px;
  color: var(--vp-c-text-2);
  font-size: 13px;
  line-height: 1.7;
}

.pb-summary {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
  margin-bottom: 14px;
}

.pb-chip {
  display: inline-flex;
  align-items: baseline;
  gap: 5px;
  padding: 4px 9px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 999px;
  background: var(--vp-c-bg);
  color: var(--vp-c-text-2);
  font-size: 12px;
}

.pb-chip strong {
  color: var(--vp-c-text-1);
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}

.pb-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 9px;
}

.pb-btn {
  min-height: 40px;
  padding: 0 15px;
  border: 1px solid transparent;
  border-radius: 9px;
  font-size: 13.5px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.2s, border-color 0.2s, color 0.2s;
}

.pb-btn:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

.pb-btn--primary {
  background: var(--vp-c-brand-1);
  color: #fff;
}

.pb-btn--primary:hover:not(:disabled) {
  background: var(--vp-c-brand-2);
}

.pb-btn--ghost {
  border-color: var(--vp-c-divider);
  background: var(--vp-c-bg);
  color: var(--vp-c-text-1);
}

.pb-btn--ghost:hover:not(:disabled) {
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-brand-1);
}

.pb-file {
  display: none;
}

.pb-status {
  margin: 12px 0 0;
  padding: 9px 11px;
  border-radius: 9px;
  font-size: 12.5px;
  line-height: 1.65;
}

.pb-status--success {
  background: var(--vp-c-green-soft);
  color: var(--vp-c-green-1);
}

.pb-status--error {
  background: var(--vp-c-red-soft);
  color: var(--vp-c-red-1);
}

.pb-note {
  margin: 12px 0 0;
  color: var(--vp-c-text-3);
  font-size: 12px;
  line-height: 1.65;
}

@media (max-width: 768px) {
  .pb-actions {
    gap: 10px;
  }

  .pb-btn {
    min-height: 44px;
  }
}

@media (max-width: 640px) {
  .pb-card {
    padding: 16px;
  }

  .pb-actions {
    flex-direction: column;
  }

  .pb-btn {
    width: 100%;
  }
}
</style>