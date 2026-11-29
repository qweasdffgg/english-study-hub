/**
 * 扫描 docs/public/materials/（以及兼容旧目录 docs/public/pdfs、docs/public/audio）
 * 下的 PDF 讲义与听力音频，生成统一静态资源清单：
 *   - docs/.vitepress/theme/data/assets.generated.json
 *   - docs/public/materials/manifest.json
 *
 * 同时执行 Cloudflare Pages 单文件 25 MB 上限检测，若存在超限文件立即输出醒目警告。
 */
import { existsSync } from 'node:fs'
import { mkdir, readdir, stat, writeFile } from 'node:fs/promises'
import { basename, dirname, extname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const projectRoot = fileURLToPath(new URL('..', import.meta.url))
const publicDir = join(projectRoot, 'docs', 'public')
const materialsDir = join(publicDir, 'materials')
const outThemeFile = join(projectRoot, 'docs', '.vitepress', 'theme', 'data', 'assets.generated.json')
const outPublicFile = join(materialsDir, 'manifest.json')

const MAX_CF_PAGES_BYTES = 25 * 1024 * 1024 // 25 MiB (Cloudflare Pages single-file limit)
const PDF_EXTS = new Set(['.pdf'])
const AUDIO_EXTS = new Set(['.mp3', '.m4a', '.wav', '.ogg', '.flac'])

function toPosix(p) {
  return p.split(sep).join('/')
}

async function walk(dir) {
  if (!existsSync(dir)) return []
  const files = []
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue
    const full = join(dir, entry.name)
    if (entry.isDirectory()) files.push(...(await walk(full)))
    else files.push(full)
  }
  return files
}

function classifyPath(relPosix) {
  // 例如 materials/cet6/papers/2025.pdf -> category: cet6, group: papers
  const m = relPosix.match(/^materials\/([^/]+)\/([^/]+)\//i)
  if (m) return { category: m[1].toLowerCase(), group: m[2].toLowerCase() }
  const legacy = relPosix.match(/^(?:pdfs|audio)\/([^/]+)\//i)
  if (legacy) return { category: legacy[1].toLowerCase(), group: relPosix.startsWith('audio/') ? 'audio' : 'papers' }
  return { category: 'general', group: 'misc' }
}

const scanRoots = [
  materialsDir,
  join(publicDir, 'pdfs'),
  join(publicDir, 'audio')
]

const seenPaths = new Set()
const pdfEntries = []
const audioEntries = []

for (const root of scanRoots) {
  const files = await walk(root)
  for (const absPath of files) {
    const ext = extname(absPath).toLowerCase()
    const isPdf = PDF_EXTS.has(ext)
    const isAudio = AUDIO_EXTS.has(ext)
    if (!isPdf && !isAudio) continue

    const relPosix = toPosix(relative(publicDir, absPath))
    const webPath = '/' + relPosix
    if (seenPaths.has(webPath)) continue
    seenPaths.add(webPath)

    const info = await stat(absPath)
    const { category, group } = classifyPath(relPosix)
    const item = {
      path: webPath,
      name: basename(absPath),
      size: info.size,
      category,
      group,
      oversized: info.size > MAX_CF_PAGES_BYTES
    }

    if (isPdf) pdfEntries.push(item)
    else audioEntries.push(item)
  }
}

pdfEntries.sort((a, b) => b.path.localeCompare(a.path, 'zh-CN'))
audioEntries.sort((a, b) => b.path.localeCompare(a.path, 'zh-CN'))

// 全量检测 docs/public/ 下所有文件是否超过 Cloudflare Pages 25 MB 单文件限制
const allPublicFiles = await walk(publicDir)
const oversizedFiles = []
for (const absPath of allPublicFiles) {
  const info = await stat(absPath)
  if (info.size > MAX_CF_PAGES_BYTES) {
    oversizedFiles.push({
      path: '/' + toPosix(relative(publicDir, absPath)),
      sizeBytes: info.size,
      sizeMB: Number((info.size / (1024 * 1024)).toFixed(2))
    })
  }
}

const manifest = {
  generatedAt: new Date().toISOString(),
  maxFileSizeMB: 25,
  pdf: pdfEntries,
  audio: audioEntries,
  oversized: oversizedFiles
}

const serialized = JSON.stringify(manifest, null, 2) + '\n'
await mkdir(dirname(outThemeFile), { recursive: true })
await writeFile(outThemeFile, serialized, 'utf8')
await mkdir(dirname(outPublicFile), { recursive: true })
await writeFile(outPublicFile, serialized, 'utf8')

console.log(
  `[assets] 资料扫描完成：PDF ${pdfEntries.length} 份，音频 ${audioEntries.length} 份 -> ${toPosix(relative(projectRoot, outThemeFile))}`
)

if (oversizedFiles.length > 0) {
  console.warn('\n⚠️  [警告] 检测到超过 Cloudflare Pages 单文件 25 MB 上限的资源（直接部署将失败）：')
  for (const f of oversizedFiles) {
    console.warn(`   - docs/public${f.path}（${f.sizeMB} MB）`)
  }
  console.warn('   建议：压缩 PDF，或将大体积听力 MP3 转为 64–96 kbps 单声道 / 按题型分段。\n')
}
