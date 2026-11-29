/**
 * 自动扫描 docs/public/vocab/*.json，生成统一词书清单 docs/public/vocab/manifest.json。
 *
 * 以后只要往 docs/public/vocab/ 放入新的标准 JSON 词书（或通过 scripts/csv-to-vocab.mjs
 * 从 CSV 转换生成），构建或启动开发服务器时会自动收录上线，无需手动修改组件代码。
 */
import { existsSync } from 'node:fs'
import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises'
import { basename, dirname, extname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const projectRoot = fileURLToPath(new URL('..', import.meta.url))
const vocabDir = join(projectRoot, 'docs', 'public', 'vocab')
const manifestFile = join(vocabDir, 'manifest.json')
const UNIT_SIZE = 20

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

async function syncManifest() {
  await mkdir(vocabDir, { recursive: true })
  const entries = await readdir(vocabDir, { withFileTypes: true })
  const books = []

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

    const validCount = parsed.filter(
      (item) => item && typeof item === 'object' && (item.word || item.en) && (item.zh || item.meaning)
    ).length

    const id = basename(entry.name, '.json')
    const meta = KNOWN_BOOKS[id]
    const fileInfo = await stat(fullPath)

    books.push({
      id,
      name: meta?.name ?? prettifyId(id),
      shortName: meta?.shortName ?? prettifyId(id),
      category: meta?.category ?? inferCategory(id),
      description: meta?.description ?? `本地自定义词书（${entry.name}）`,
      count: validCount,
      unitSize: UNIT_SIZE,
      units: Math.max(1, Math.ceil(validCount / UNIT_SIZE)),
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
    totalBooks: cleanBooks.length,
    totalWords,
    books: cleanBooks
  }

  await mkdir(dirname(manifestFile), { recursive: true })
  await writeFile(manifestFile, JSON.stringify(manifest, null, 2) + '\n', 'utf8')

  console.log(
    `[vocab] 已同步 ${cleanBooks.length} 本词书，合计 ${totalWords} 词 -> ${toPosix(relative(projectRoot, manifestFile))}`
  )
}

if (existsSync(vocabDir)) {
  await syncManifest()
} else {
  await mkdir(vocabDir, { recursive: true })
  await syncManifest()
}
