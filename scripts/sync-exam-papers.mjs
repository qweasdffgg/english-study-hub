/**
 * 本地真题 PDF / 听力音频“一键归档”自动建页脚本。
 *
 * 约定规则：
 * 只要将真题文件放进 docs/public/materials/cet6/ 或 docs/public/materials/kaoyan/
 * （任意子目录如 papers/、audio/、writing/ 或直接放入），
 * 例如 2024-06-set1.pdf 与 2024-06-set1.mp3，
 * 每次 docs:dev / docs:build 前本脚本会自动按同名基名配对，并在对应的
 * docs/cet6/papers/ 或 docs/kaoyan/papers/ 下生成极简真题练习页并挂载 <MediaViewer>。
 *
 * 安全特性：
 * - 绝不覆盖用户手工精编或已拉取纯文本的真题 Markdown 页；
 * - 仅维护带有 AUTO_MARKER 标记的自动生成页，删除本地资料后自动清理孤立页；
 * - 检测超过 Cloudflare Pages 25 MB 单文件上限的文件并输出警告。
 */
import { existsSync } from 'node:fs'
import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { basename, extname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const projectRoot = fileURLToPath(new URL('..', import.meta.url))
const docsDir = join(projectRoot, 'docs')
const publicDir = join(docsDir, 'public')
const materialsDir = join(publicDir, 'materials')

const AUTO_MARKER = '<!-- auto-generated-paper:sync-exam-papers -->'
const MAX_BYTES = 25 * 1024 * 1024
const PDF_EXTS = new Set(['.pdf'])
const AUDIO_EXTS = new Set(['.mp3', '.m4a', '.wav', '.ogg', '.flac'])

const TARGETS = [
  { key: 'cet6', label: '六级真题', outDir: join(docsDir, 'cet6', 'papers') },
  { key: 'kaoyan', label: '考研真题', outDir: join(docsDir, 'kaoyan', 'papers') }
]

function toPosix(p) {
  return p.split(sep).join('/')
}

async function walk(dir) {
  if (!existsSync(dir)) return []
  const list = []
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue
    const full = join(dir, entry.name)
    if (entry.isDirectory()) list.push(...(await walk(full)))
    else list.push(full)
  }
  return list
}

function slugifyBase(fileName) {
  return basename(fileName, extname(fileName))
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^a-zA-Z0-9\u4e00-\u9fff_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase()
}

function formatReadableTitle(slug, sectionKey) {
  // 2020-kaoyan-en1 -> 2020 考研英语（一）真题
  const ky = slug.match(/^(\d{4})[-_]?kaoyan[-_]?en([12])(?:-?(.*))?$/i)
  if (ky) {
    const [, year, track, rest] = ky
    const trackLabel = track === '1' ? '英语（一）' : '英语（二）'
    const suffix = rest ? ` · ${rest}` : ''
    return {
      title: `${year} 年考研${trackLabel}真题${suffix}`,
      sidebarTitle: `${year} ${trackLabel}${suffix}`
    }
  }

  // 2024-06-set1 -> 2024 年 6 月六级真题（第 1 套）
  const c6 = slug.match(/^(\d{4})-(\d{2})(?:-set(\d+))?(?:-?(.*))?$/i)
  if (c6 && sectionKey === 'cet6') {
    const [, year, month, setNo, rest] = c6
    const setText = setNo ? `（第 ${setNo} 套）` : ''
    const suffix = rest ? ` · ${rest}` : ''
    return {
      title: `${year} 年 ${Number(month)} 月六级真题${setText}${suffix}`,
      sidebarTitle: `${year}-${month}${setNo ? ` 套${setNo}` : ''}${suffix}`
    }
  }

  const pretty = slug.replace(/[-_]+/g, ' ').trim()
  return {
    title: `${pretty}（${sectionKey === 'cet6' ? '六级' : '考研'}资料）`,
    sidebarTitle: pretty
  }
}

async function syncSection(target) {
  const srcRoot = join(materialsDir, target.key)
  await mkdir(target.outDir, { recursive: true })

  const files = await walk(srcRoot)
  const pairs = new Map()

  for (const absPath of files) {
    const ext = extname(absPath).toLowerCase()
    const isPdf = PDF_EXTS.has(ext)
    const isAudio = AUDIO_EXTS.has(ext)
    if (!isPdf && !isAudio) continue

    const info = await stat(absPath)
    const webPath = '/' + toPosix(relative(publicDir, absPath))
    const slug = slugifyBase(absPath)
    if (!slug) continue

    if (info.size > MAX_BYTES) {
      console.warn(
        `⚠️  [papers:sync] 文件超 25 MB 限制：docs/public${webPath} (${(info.size / 1048576).toFixed(2)} MB)`
      )
    }

    const bucket = pairs.get(slug) ?? { slug, pdf: '', audio: '', sizeBytes: 0 }
    if (isPdf && !bucket.pdf) {
      bucket.pdf = webPath
      bucket.sizeBytes += info.size
    } else if (isAudio && !bucket.audio) {
      bucket.audio = webPath
      bucket.sizeBytes += info.size
    }
    pairs.set(slug, bucket)
  }

  let createdOrUpdated = 0
  let skippedManual = 0
  let removedStale = 0
  const activeAutoFiles = new Set()

  for (const [slug, pair] of pairs.entries()) {
    const outFile = join(target.outDir, `${slug}.md`)
    if (existsSync(outFile)) {
      const existing = await readFile(outFile, 'utf8')
      if (!existing.includes(AUTO_MARKER)) {
        // 已有手工整理或纯文本真题页，绝不覆盖
        skippedManual += 1
        continue
      }
    }

    const { title, sidebarTitle } = formatReadableTitle(slug, target.key)
    const mediaLines = ['<MediaViewer']
    if (pair.pdf) {
      mediaLines.push(`  pdf-src="${pair.pdf}"`)
      mediaLines.push(`  pdf-title="${title} PDF"`)
    }
    if (pair.audio) {
      mediaLines.push(`  audio-src="${pair.audio}"`)
      mediaLines.push(`  audio-title="${title} 听力音频"`)
    }
    mediaLines.push('  height="680px"')
    mediaLines.push('/>')

    const sizeLabel = `${(pair.sizeBytes / 1024).toFixed(0)} KB`
    const content = [
      '---',
      `title: ${title}`,
      `sidebarTitle: ${sidebarTitle}`,
      `description: ${title}本地资料直连练习页（自动归档，纯静态本地预览与下载）。`,
      'aside: false',
      '---',
      '',
      AUTO_MARKER,
      '',
      `# ${title}`,
      '',
      mediaLines.join('\n'),
      '',
      `> 本地文件自动归档（合计约 ${sizeLabel}）。桌面端可直接内嵌阅读，iPhone Safari 点击上方按钮可全屏阅读或下载。`,
      ''
    ].join('\n')

    await writeFile(outFile, content, 'utf8')
    activeAutoFiles.add(`${slug}.md`)
    createdOrUpdated += 1
  }

  // 清理已移除本地素材对应的旧自动生成页
  const existingFiles = await readdir(target.outDir, { withFileTypes: true })
  for (const entry of existingFiles) {
    if (!entry.isFile() || extname(entry.name) !== '.md') continue
    if (activeAutoFiles.has(entry.name)) continue
    const full = join(target.outDir, entry.name)
    const raw = await readFile(full, 'utf8')
    if (raw.includes(AUTO_MARKER)) {
      await rm(full)
      removedStale += 1
    }
  }

  return { createdOrUpdated, skippedManual, removedStale }
}

let totalGen = 0
let totalManual = 0
let totalRemoved = 0

for (const target of TARGETS) {
  const res = await syncSection(target)
  totalGen += res.createdOrUpdated
  totalManual += res.skippedManual
  totalRemoved += res.removedStale
}

console.log(
  `[papers:sync] 自动归档套卷页 ${totalGen} 篇（保留手工页 ${totalManual} 篇，清理失效页 ${totalRemoved} 篇）`
)
