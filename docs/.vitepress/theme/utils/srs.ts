/**
 * 轻量级艾宾浩斯遗忘曲线（SRS）间隔重复引擎（100% 纯本地 localStorage）。
 *
 * 间隔梯度：第 1 次掌握 → 1 天后；第 2 次 → 3 天后；第 3 次 → 7 天后；
 * 第 4 次 → 15 天后；第 5 次及以上 → 30 天后。
 * 标记为「需复习」或拼错时重置回 stage 0，立即可在「今日到期复习」中刷到。
 */
import { readJSON } from './storage'

export type WordStatus = 'mastered' | 'review'

export interface SrsWordRecord {
  status: WordStatus
  stage: number
  nextReviewAt: number
  reviews: number
  updatedAt: number
  /** 记录该词在词书中的 1-based 单元号，便于到期/生词本精确按分片加载 */
  unit?: number
}

export type StoredWordValue = WordStatus | SrsWordRecord

export const SRS_INTERVAL_DAYS = [1, 3, 7, 15, 30] as const
const DAY_MS = 86_400_000

export function normalizeWordRecord(raw: StoredWordValue | undefined): SrsWordRecord | null {
  if (!raw) return null
  if (raw === 'mastered') {
    return {
      status: 'mastered',
      stage: 1,
      nextReviewAt: Date.now() + DAY_MS,
      reviews: 1,
      updatedAt: Date.now()
    }
  }
  if (raw === 'review') {
    return {
      status: 'review',
      stage: 0,
      nextReviewAt: 0,
      reviews: 1,
      updatedAt: Date.now()
    }
  }
  if (typeof raw === 'object' && (raw.status === 'mastered' || raw.status === 'review')) {
    const unit =
      typeof raw.unit === 'number' && Number.isInteger(raw.unit) && raw.unit >= 1
        ? raw.unit
        : undefined
    return {
      status: raw.status,
      stage: typeof raw.stage === 'number' && raw.stage >= 0 ? raw.stage : raw.status === 'mastered' ? 1 : 0,
      nextReviewAt: typeof raw.nextReviewAt === 'number' ? raw.nextReviewAt : 0,
      reviews: typeof raw.reviews === 'number' && raw.reviews > 0 ? raw.reviews : 1,
      updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : Date.now(),
      ...(unit !== undefined ? { unit } : {})
    }
  }
  return null
}

export function applySrsReview(
  prev: SrsWordRecord | null,
  remembered: boolean,
  now = Date.now(),
  unit?: number
): { record: SrsWordRecord; intervalDays: number } {
  const reviews = (prev?.reviews ?? 0) + 1
  const resolvedUnit =
    typeof unit === 'number' && Number.isInteger(unit) && unit >= 1 ? unit : prev?.unit
  if (!remembered) {
    return {
      intervalDays: 0,
      record: {
        status: 'review',
        stage: 0,
        nextReviewAt: now,
        reviews,
        updatedAt: now,
        ...(resolvedUnit !== undefined ? { unit: resolvedUnit } : {})
      }
    }
  }

  const nextStage = Math.min(SRS_INTERVAL_DAYS.length, (prev?.stage ?? 0) + 1)
  const intervalDays = SRS_INTERVAL_DAYS[nextStage - 1] ?? 30
  return {
    intervalDays,
    record: {
      status: 'mastered',
      stage: nextStage,
      nextReviewAt: now + intervalDays * DAY_MS,
      reviews,
      updatedAt: now,
      ...(resolvedUnit !== undefined ? { unit: resolvedUnit } : {})
    }
  }
}

export function isRecordDue(rec: SrsWordRecord | null, now = Date.now()): boolean {
  if (!rec) return false
  return rec.status === 'review' || rec.nextReviewAt <= now
}

export function formatNextReviewLabel(rec: SrsWordRecord | null, now = Date.now()): string {
  if (!rec) return ''
  if (rec.status === 'review' || rec.nextReviewAt <= now) return '今日到期复习'
  const days = Math.max(1, Math.ceil((rec.nextReviewAt - now) / DAY_MS))
  return `Lv.${rec.stage} · ${days} 天后复习`
}

export interface GlobalSrsStats {
  masteredSet: Set<string>
  reviewSet: Set<string>
  dueSet: Set<string>
}

export function collectGlobalSrsStats(now = Date.now()): GlobalSrsStats {
  const masteredSet = new Set<string>()
  const reviewSet = new Set<string>()
  const dueSet = new Set<string>()

  if (typeof window === 'undefined') {
    return { masteredSet, reviewSet, dueSet }
  }

  try {
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i)
      if (!key || !key.startsWith('english-study-hub:vocab-card:')) continue
      const map = readJSON<Record<string, StoredWordValue>>(key, {})
      for (const [word, raw] of Object.entries(map)) {
        const normalizedWord = word.trim().toLowerCase()
        if (!normalizedWord) continue
        const rec = normalizeWordRecord(raw)
        if (!rec) continue
        if (rec.status === 'mastered') masteredSet.add(normalizedWord)
        if (rec.status === 'review') reviewSet.add(normalizedWord)
        if (isRecordDue(rec, now)) dueSet.add(normalizedWord)
      }
    }
  } catch {
    /* 隐私模式忽略 */
  }

  return { masteredSet, reviewSet, dueSet }
}
