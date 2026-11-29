/**
 * 自动扫描 docs/public/vocab/*.json，生成统一词书清单 docs/public/vocab/manifest.json，
 * 并将每本词书按 200 词（10 个单元）切分为按需加载分片 docs/public/vocab/shards/<bookId>/<idx>.json。
 *
 * 以后只要往 docs/public/vocab/ 放入新的标准 JSON 词书（或通过 scripts/csv-to-vocab.mjs
 * 从 CSV 转换生成），构建或启动开发服务器时会自动收录并生成分片，无需手动修改组件代码。
 */
import { existsSync } from 'node:fs'
import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { basename, dirname, extname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const projectRoot = fileURLToPath(new URL('..', import.meta.url))
const vocabDir = join(projectRoot, 'docs', 'public', 'vocab')
const shardsRootDir = join(vocabDir, 'shards')
const manifestFile = join(vocabDir, 'manifest.json')
const bundledManifestFile = join(projectRoot, 'docs', '.vitepress', 'theme', 'data', 'vocab-manifest.generated.json')
const UNIT_SIZE = 20
const SHARD_UNITS = 5
const SHARD_SIZE = UNIT_SIZE * SHARD_UNITS

/** 预设内置词书的展示元数据；未列出的新词书将自动推导名称与分类。 */
const KNOWN_BOOKS = {
  'cet6-core': {
    name: '六级核心高频词',
    shortName: '六级核心',
    category: '六级',
    order: 1,
    description: '六级真题高频核心词，含音标与双语例句'
  },
  'cet6-full': {
    name: '六级完整大纲词',
    shortName: '六级完整',
    category: '六级',
    order: 2,
    description: '覆盖大学英语六级完整大纲词汇'
  },
  'kaoyan-core': {
    name: '考研核心词汇',
    shortName: '考研核心',
    category: '考研',
    order: 3,
    description: '考研英语阅读与翻译高频核心词汇'
  },
  'kaoyan-full': {
    name: '考研完整 5500 词',
    shortName: '考研完整',
    category: '考研',
    order: 4,
    description: '考研英语大纲全量核心词与红宝书汇总'
  },
  'exam-phrases': {
    name: '六级 / 考研高频短语',
    shortName: '高频短语',
    category: '词组',
    order: 5,
    description: '真题常考动词短语与高频固定搭配'
  }
}

function inferCategory(id) {
  if (/cet6|cet-6/i.test(id)) return '六级'
  if (/kaoyan|ky/i.test(id)) return '考研'
  if (/phrase|idiom|collocation/i.test(id)) return '词组'
  return '自定义'
}

function prettifyId(id) {
  return id.replace(/[-_]+/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase())
}

function toPosix(filePath) {
  return filePath.split(sep).join('/')
}

function cleanText(str) {
  return String(str ?? '')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function stripLeadingPos(zh, pos) {
  if (!pos || !zh) return zh
  if (zh.startsWith(`${pos} `) || (pos.endsWith('.') && zh.startsWith(pos))) {
    const rest = zh.slice(pos.length).trim()
    if (rest) return rest
  }
  return zh
}

function normalizeShardEntry(item) {
  if (!item || typeof item !== 'object') return null
  const word = cleanText(item.word || item.en)
  const pos = cleanText(item.pos)
  const rawZh = cleanText(item.zh || item.meaning)
  if (!word || !rawZh) return null

  const zh = stripLeadingPos(rawZh, pos)
  const phonetic = cleanText(item.phonetic)
  const exampleEn = cleanText(item.exampleEn || item.example)
  const exampleZh = cleanText(item.exampleZh || item.exampleCn)
  const audio = cleanText(item.audio)
  const audioUs = cleanText(item.audioUs)
  const audioUk = cleanText(item.audioUk)
  const tags = Array.isArray(item.tags) ? item.tags.map(cleanText).filter(Boolean) : []

  const compact = { word, zh }
  if (phonetic) compact.phonetic = phonetic
  if (pos) compact.pos = pos
  if (exampleEn) compact.exampleEn = exampleEn
  if (exampleZh) compact.exampleZh = exampleZh
  if (audio) compact.audio = audio
  if (audioUs) compact.audioUs = audioUs
  if (audioUk) compact.audioUk = audioUk
  if (tags.length > 0) compact.tags = tags
  return compact
}

async function syncManifest() {
  await mkdir(vocabDir, { recursive: true })
  await rm(shardsRootDir, { recursive: true, force: true })
  await mkdir(shardsRootDir, { recursive: true })

  const entries = await readdir(vocabDir, { withFileTypes: true })
  const books = []
  let totalShards = 0

  for (const entry of entries) {
    if (!entry.isFile()) continue
    if (entry.name.startsWith('.') || entry.name === 'manifest.json') continue
    if (extname(entry.name).toLowerCase() !== '.json') continue

    const fullPath = join(vocabDir, entry.name)
    let parsed
    try {
      parsed = JSON.parse(await readFile(fullPath, 'utf8'))
    } catch (err) {
      console.warn(`[vocab] 跳过无法解析的 JSON 文件：${entry.name} (${err.message})`)
      continue
    }

    if (!Array.isArray(parsed)) {
      console.warn(`[vocab] 跳过非数组格式 JSON：${entry.name}`)
      continue
    }

    const validEntries = []
    for (const item of parsed) {
      const normalized = normalizeShardEntry(item)
      if (normalized) validEntries.push(normalized)
    }

    const validCount = validEntries.length
    if (validCount === 0) continue

    const id = basename(entry.name, '.json')
    const meta = KNOWN_BOOKS[id]
    const fileInfo = await stat(fullPath)

    const bookShardDir = join(shardsRootDir, id)
    await mkdir(bookShardDir, { recursive: true })
    const shardCount = Math.max(1, Math.ceil(validCount / SHARD_SIZE))

    for (let s = 0; s < shardCount; s += 1) {
      const slice = validEntries.slice(s * SHARD_SIZE, (s + 1) * SHARD_SIZE)
      const shardPath = join(bookShardDir, `${s}.json`)
      await writeFile(shardPath, JSON.stringify(slice), 'utf8')
      totalShards += 1
    }

    books.push({
      id,
      name: meta?.name ?? prettifyId(id),
      shortName: meta?.shortName ?? prettifyId(id),
      category: meta?.category ?? inferCategory(id),
      description: meta?.description ?? `本地自定义词书（${entry.name}）`,
      count: validCount,
      unitSize: UNIT_SIZE,
      units: Math.max(1, Math.ceil(validCount / UNIT_SIZE)),
      shardUnits: SHARD_UNITS,
      shardSize: SHARD_SIZE,
      shards: shardCount,
      shardDir: `/vocab/shards/${id}`,
      path: `/vocab/${entry.name}`,
      sizeBytes: fileInfo.size,
      _order: meta?.order ?? 100
    })
  }

  books.sort((a, b) => {
    if (a._order !== b._order) return a._order - b._order
    return a.name.localeCompare(b.name, 'zh-CN')
  })

  const cleanBooks = books.map(({ _order, ...book }) => book)
  const totalWords = cleanBooks.reduce((sum, b) => sum + b.count, 0)

  const manifest = {
    generatedAt: new Date().toISOString(),
    unitSize: UNIT_SIZE,
    shardUnits: SHARD_UNITS,
    shardSize: SHARD_SIZE,
    totalBooks: cleanBooks.length,
    totalWords,
    books: cleanBooks
  }

  const manifestJson = JSON.stringify(manifest, null, 2) + '\n'
  await mkdir(dirname(manifestFile), { recursive: true })
  await writeFile(manifestFile, manifestJson, 'utf8')
  await mkdir(dirname(bundledManifestFile), { recursive: true })
  await writeFile(bundledManifestFile, JSON.stringify(manifest) + '\n', 'utf8')

  console.log(
    `[vocab] 已同步 ${cleanBooks.length} 本词书（${totalWords} 词，切分 ${totalShards} 个 ${SHARD_SIZE} 词分片） -> ${toPosix(relative(projectRoot, manifestFile))}`
  )
}

if (existsSync(vocabDir)) {
  await syncManifest()
} else {
  await mkdir(vocabDir, { recursive: true })
  await syncManifest()
}
