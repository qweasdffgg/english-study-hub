/**
 * 简易 CSV 词表转标准 JSON 词书脚本（零第三方依赖）。
 *
 * 用法：
 *   node scripts/csv-to-vocab.mjs <输入CSV路径> [输出词书名，例如 my-cet6]
 *
 * 支持表头列名（大小写不敏感，可任意顺序）：
 *   word / en, phonetic / ipa, pos, zh / meaning / cn, exampleEn / example, exampleZh / exampleCn
 * 若无表头，默认按第 1~6 列依次映射为：word, phonetic, pos, zh, exampleEn, exampleZh。
 * 转换完成后自动输出至 docs/public/vocab/<词书名>.json 并刷新 manifest.json。
 */
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { basename, extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const projectRoot = fileURLToPath(new URL('..', import.meta.url))
const vocabDir = join(projectRoot, 'docs', 'public', 'vocab')

function parseCsvLine(line) {
  const cells = []
  let current = ''
  let inQuotes = false
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"'
        i += 1
      } else {
        inQuotes = !inQuotes
      }
    } else if (ch === ',' && !inQuotes) {
      cells.push(current.trim())
      current = ''
    } else {
      current += ch
    }
  }
  cells.push(current.trim())
  return cells
}

function clean(s) {
  return String(s ?? '').replace(/\s+/g, ' ').trim()
}

function normalizeHeader(name) {
  const key = name.toLowerCase().replace(/[^a-z]/g, '')
  if (['word', 'en', 'term', 'headword'].includes(key)) return 'word'
  if (['phonetic', 'ipa', 'pronunciation', 'usphone', 'ukphone'].includes(key)) return 'phonetic'
  if (['pos', 'partofspeech', 'type'].includes(key)) return 'pos'
  if (['zh', 'cn', 'meaning', 'translation', 'def', 'definition'].includes(key)) return 'zh'
  if (['exampleen', 'example', 'sentence', 'sentenceen'].includes(key)) return 'exampleEn'
  if (['examplezh', 'examplecn', 'sentencezh', 'sentencecn'].includes(key)) return 'exampleZh'
  return ''
}

const [, , rawInput, rawOutName] = process.argv
if (!rawInput) {
  console.error('用法：node scripts/csv-to-vocab.mjs <输入CSV路径> [输出词书名]')
  process.exit(1)
}

const inputPath = resolve(rawInput)
if (!existsSync(inputPath)) {
  console.error(`找不到 CSV 文件：${inputPath}`)
  process.exit(1)
}

const rawText = (await readFile(inputPath, 'utf8')).replace(/^\uFEFF/, '')
const lines = rawText.split(/\r?\n/).filter((l) => l.trim().length > 0)
if (lines.length === 0) {
  console.error('CSV 文件为空。')
  process.exit(1)
}

const firstRow = parseCsvLine(lines[0])
const mappedHeaders = firstRow.map(normalizeHeader)
const hasHeader = mappedHeaders.includes('word') || mappedHeaders.includes('zh')
const startIdx = hasHeader ? 1 : 0
const defaultOrder = ['word', 'phonetic', 'pos', 'zh', 'exampleEn', 'exampleZh']

const items = []
const seen = new Set()

for (let i = startIdx; i < lines.length; i += 1) {
  const cols = parseCsvLine(lines[i])
  const record = { word: '', phonetic: '', pos: '', zh: '', exampleEn: '', exampleZh: '' }

  cols.forEach((val, idx) => {
    const field = hasHeader ? mappedHeaders[idx] : defaultOrder[idx]
    if (field && field in record) {
      record[field] = clean(val)
    }
  })

  if (!record.word || !record.zh) continue
  const dedupKey = record.word.toLowerCase()
  if (seen.has(dedupKey)) continue
  seen.add(dedupKey)
  items.push(record)
}

const slugBase = (rawOutName || basename(inputPath, extname(inputPath)))
  .replace(/\.json$/i, '')
  .replace(/[^a-zA-Z0-9_-]+/g, '-')
  .toLowerCase()

await mkdir(vocabDir, { recursive: true })
const outPath = join(vocabDir, `${slugBase}.json`)
const serialized = '[\n' + items.map((item) => '  ' + JSON.stringify(item)).join(',\n') + '\n]\n'
await writeFile(outPath, serialized, 'utf8')

console.log(`[csv-to-vocab] 已转换 ${items.length} 条词目 -> docs/public/vocab/${slugBase}.json`)

execFileSync(process.execPath, [join(projectRoot, 'scripts', 'sync-vocab-manifest.mjs')], {
  stdio: 'inherit'
})
