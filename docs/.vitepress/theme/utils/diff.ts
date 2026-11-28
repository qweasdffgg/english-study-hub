/**
 * 轻量文本对比：用 LCS 对齐用户译文与参考译文，输出两组带差异标记的片段。
 * 不依赖任何第三方库，在浏览器里即时计算。
 */
export type DiffType = 'same' | 'extra' | 'missing'

export interface DiffSegment {
  type: DiffType
  text: string
}

export interface DiffResult {
  userSegments: DiffSegment[]
  refSegments: DiffSegment[]
  /** 参考译文的实词（字）被覆盖的百分比，0-100 */
  score: number
  matched: number
  total: number
}

type Lang = 'en' | 'zh'

interface Token {
  raw: string
  key: string
  content: boolean
}

const PUNCTUATION = /^[.,!?;:'"“”‘’()\[\]\-—…·、，。！？；：“”‘’（）《》]$/u
const HAS_CONTENT = /[\p{L}\p{N}]/u
const EN_TOKEN = /[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*|[.,!?;:]/gu

function tokenize(text: string, lang: Lang): Token[] {
  const rawTokens =
    lang === 'zh'
      ? Array.from(text.replace(/\s+/g, ''))
      : (text.match(EN_TOKEN) ?? [])

  return rawTokens.map((raw) => ({
    raw,
    key: raw.toLowerCase(),
    content: HAS_CONTENT.test(raw)
  }))
}

function lcsOps(a: Token[], b: Token[]): Array<{ op: DiffType; token: Token }> {
  const n = a.length
  const m = b.length
  const dp: Uint16Array[] = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1))

  for (let i = n - 1; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 0; j -= 1) {
      dp[i][j] =
        a[i].key === b[j].key
          ? dp[i + 1][j + 1] + 1
          : Math.max(dp[i + 1][j], dp[i][j + 1])
    }
  }

  const ops: Array<{ op: DiffType; token: Token }> = []
  let i = 0
  let j = 0

  while (i < n && j < m) {
    if (a[i].key === b[j].key) {
      ops.push({ op: 'same', token: a[i] })
      i += 1
      j += 1
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      ops.push({ op: 'extra', token: a[i] })
      i += 1
    } else {
      ops.push({ op: 'missing', token: b[j] })
      j += 1
    }
  }
  while (i < n) {
    ops.push({ op: 'extra', token: a[i] })
    i += 1
  }
  while (j < m) {
    ops.push({ op: 'missing', token: b[j] })
    j += 1
  }
  return ops
}

function buildSegments(
  ops: Array<{ op: DiffType; token: Token }>,
  side: 'user' | 'ref',
  lang: Lang
): DiffSegment[] {
  const segments: DiffSegment[] = []
  let displayed = 0

  for (const { op, token } of ops) {
    if (side === 'user' && op === 'missing') continue
    if (side === 'ref' && op === 'extra') continue

    const type: DiffType = op === 'same' ? 'same' : op
    const punctuation = PUNCTUATION.test(token.raw)
    const prefix = lang === 'en' && displayed > 0 && !punctuation ? ' ' : ''
    displayed += 1

    const last = segments[segments.length - 1]
    if (last && last.type === type) {
      last.text += prefix + token.raw
    } else {
      segments.push({ type, text: prefix + token.raw })
    }
  }

  return segments
}

export function compareTranslation(
  userText: string,
  referenceText: string,
  lang: Lang
): DiffResult {
  const userTokens = tokenize(userText || '', lang)
  const refTokens = tokenize(referenceText || '', lang)
  const ops = lcsOps(userTokens, refTokens)

  const total = refTokens.filter((token) => token.content).length
  const matched = ops.filter((op) => op.op === 'same' && op.token.content).length
  const score = total === 0 ? 0 : Math.round((matched / total) * 100)

  return {
    userSegments: buildSegments(ops, 'user', lang),
    refSegments: buildSegments(ops, 'ref', lang),
    score: Math.min(100, score),
    matched,
    total
  }
}

export function scoreComment(score: number): string {
  if (score >= 85) return '几乎贴合参考译文，表达也站得住。'
  if (score >= 65) return '主要信息到位，留意搭配和句式的收尾。'
  if (score >= 40) return '意思传到了，但漏掉或改写了部分关键信息。'
  return '差距较大：先对照参考译文，找出主干和连接词。'
}