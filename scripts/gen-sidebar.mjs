/**
 * 自动扫描 docs/ 下的 Markdown 学习资料与 docs/public/pdfs/ 下的本地 PDF 讲义，
 * 生成 VitePress 侧边栏配置文件 docs/.vitepress/sidebar.generated.mts。
 *
 * 规则：
 * 1. 自动读取每个 .md 文件的 frontmatter（sidebarTitle / title / order / sidebar: false）或首个 H1 标题；
 * 2. 新增 .md 文件或子目录后无需手改 config.mts，构建/开发前自动同步；
 * 3. 自动扫描 docs/public/pdfs/<section>/（如 cet6、kaoyan）中的 .pdf 文件，
 *    一旦放入 PDF 即自动在对应侧边栏生成「本地 PDF 讲义」分组（新标签页直开）。
 */
import { existsSync } from 'node:fs'
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { basename, dirname, extname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const projectRoot = fileURLToPath(new URL('..', import.meta.url))
const docsDir = join(projectRoot, 'docs')
const publicPdfDir = join(docsDir, 'public', 'pdfs')
const outFile = join(docsDir, '.vitepress', 'sidebar.generated.mts')

const IGNORED_DIRS = new Set(['.vitepress', 'public', 'node_modules'])
const IGNORED_FILES = new Set(['README.md'])

/**
 * 各学习模块的元信息与推荐顺序配置。
 * 新增未在 priority 中列出的 .md 文件会自动追加到对应分组末尾（按 frontmatter order 或名称排序）。
 */
const SECTIONS = [
  {
    route: '/vocab/',
    dirs: ['vocab'],
    text: '在线背单词',
    indexLabel: '模块总览',
    priority: ['index.md', 'cet6.md', 'kaoyan.md', 'method.md'],
    pdfSubdir: null,
    support: {
      text: '学习支持',
      items: [
        { text: '双向翻译训练', link: '/translate/' },
        { text: '长难句精读', link: '/sentences/' },
        { text: '站点指南', link: '/guide/' }
      ]
    }
  },
  {
    route: '/sentences/',
    dirs: ['sentences'],
    text: '长难句库',
    indexLabel: '精读卡片',
    priority: ['index.md', 'sample.md', 'method.md', 'grammar.md'],
    pdfSubdir: null,
    support: {
      text: '学习支持',
      items: [
        { text: '在线背单词', link: '/vocab/' },
        { text: '双向翻译训练', link: '/translate/' },
        { text: '站点指南', link: '/guide/' }
      ]
    }
  },
  {
    route: '/translate/',
    extraRoutes: ['/translation/'],
    dirs: ['translate', 'translation'],
    text: '双向翻译',
    indexLabel: '翻译训练台',
    priority: ['translate/index.md', 'translation/cet6-sample.md', 'translate/notes.md'],
    pdfSubdir: null,
    support: {
      text: '学习支持',
      items: [
        { text: '限时写作训练', link: '/writing/' },
        { text: '长难句精读', link: '/sentences/' },
        { text: '站点指南', link: '/guide/' }
      ]
    }
  },
  {
    route: '/writing/',
    dirs: ['writing'],
    text: '写作训练',
    indexLabel: '写作训练总览',
    priority: ['index.md', 'cet6.md', 'kaoyan.md'],
    pdfSubdir: null,
    support: {
      text: '学习支持',
      items: [
        { text: '双向翻译实战', link: '/translate/drill' },
        { text: '长难句精读', link: '/sentences/' },
        { text: '功能演练与模板', link: '/guide/playground' }
      ]
    }
  },
  {
    route: '/cet6/',
    dirs: ['cet6'],
    text: '六级资料馆',
    indexLabel: '资料与真题',
    priority: ['index.md', 'sample-paper.md', 'plan.md'],
    pdfSubdir: 'cet6',
    support: {
      text: '学习支持',
      items: [
        { text: '六级核心词', link: '/vocab/cet6' },
        { text: '长难句精读', link: '/sentences/' },
        { text: '站点指南', link: '/guide/' }
      ]
    }
  },
  {
    route: '/kaoyan/',
    dirs: ['kaoyan'],
    text: '考研资料馆',
    indexLabel: '资料与真题',
    priority: ['index.md', 'guide.md', 'plan.md'],
    pdfSubdir: 'kaoyan',
    support: {
      text: '学习支持',
      items: [
        { text: '考研核心词', link: '/vocab/kaoyan' },
        { text: '长难句精读', link: '/sentences/' },
        { text: '站点指南', link: '/guide/' }
      ]
    }
  },
  {
    route: '/guide/',
    dirs: ['guide'],
    text: '站点指南',
    indexLabel: '使用指南',
    priority: ['index.md', 'maintenance.md'],
    pdfSubdir: null,
    support: {
      text: '学习模块',
      items: [
        { text: '在线背单词', link: '/vocab/' },
        { text: '长难句库', link: '/sentences/' },
        { text: '双向翻译', link: '/translate/' },
        { text: '六级资料馆', link: '/cet6/' },
        { text: '考研资料馆', link: '/kaoyan/' }
      ]
    }
  }
]

/**
 * 轻量解析 YAML frontmatter（仅提取标量字段）与首个 H1 标题。
 */
function parseMarkdownMeta(content, fallbackName) {
  const meta = {
    title: '',
    sidebarTitle: '',
    order: undefined,
    hidden: false
  }

  const fmMatch = content.match(/^---\r?\n([\s\S]*?)\r?\n---/)
  if (fmMatch) {
    const lines = fmMatch[1].split(/\r?\n/)
    for (const line of lines) {
      const pair = line.match(/^([A-Za-z0-9_-]+)\s*:\s*(.+?)\s*$/)
      if (!pair) continue
      const key = pair[1]
      const rawValue = pair[2].replace(/^['"]|['"]$/g, '').trim()
      if (key === 'title') meta.title = rawValue
      else if (key === 'sidebarTitle') meta.sidebarTitle = rawValue
      else if (key === 'order') {
        const num = Number(rawValue)
        if (!Number.isNaN(num)) meta.order = num
      } else if (key === 'sidebar' && rawValue === 'false') {
        meta.hidden = true
      }
    }
  }

  if (!meta.sidebarTitle && !meta.title) {
    const h1Match = content.match(/^#\s+(.+?)\s*$/m)
    if (h1Match) {
      meta.title = h1Match[1].replace(/[`*_~]/g, '').trim()
    }
  }

  const label = meta.sidebarTitle || meta.title || prettifyName(fallbackName)
  return { label, order: meta.order, hidden: meta.hidden }
}

function prettifyName(fileName) {
  return fileName
    .replace(/\.(md|pdf)$/i, '')
    .replace(/[-_]+/g, ' ')
    .trim()
}

function toPosix(filePath) {
  return filePath.split(sep).join('/')
}

function toDocLink(absPath) {
  const rel = toPosix(relative(docsDir, absPath))
  if (rel.endsWith('/index.md')) {
    return '/' + rel.slice(0, -'index.md'.length)
  }
  if (rel === 'index.md') return '/'
  return '/' + rel.replace(/\.md$/i, '')
}

async function scanMarkdownDir(dirAbs, baseSectionDir, priorityList, indexLabel) {
  if (!existsSync(dirAbs)) return { files: [], groups: [] }

  const entries = await readdir(dirAbs, { withFileTypes: true })
  const files = []
  const groups = []

  for (const entry of entries) {
    if (entry.name.startsWith('.') || entry.name.startsWith('_')) continue
    const full = join(dirAbs, entry.name)

    if (entry.isDirectory()) {
      if (IGNORED_DIRS.has(entry.name)) continue
      const nested = await scanMarkdownDir(full, baseSectionDir, [], undefined)
      const nestedItems = [...nested.files, ...nested.groups]
      if (nestedItems.length > 0) {
        groups.push({
          text: prettifyName(entry.name),
          collapsed: false,
          items: nestedItems,
          _count: nested.count
        })
      }
      continue
    }

    if (extname(entry.name).toLowerCase() !== '.md') continue
    if (IGNORED_FILES.has(entry.name)) continue

    const raw = await readFile(full, 'utf8')
    const meta = parseMarkdownMeta(raw, entry.name)
    if (meta.hidden) continue

    const relToDocs = toPosix(relative(docsDir, full))
    const relToSection = toPosix(relative(baseSectionDir, full))
    const isSectionIndex = relToSection === 'index.md'
    const text = isSectionIndex && indexLabel ? indexLabel : meta.label

    const priorityIndex = resolvePriority(priorityList, relToSection, relToDocs)
    files.push({
      text,
      link: toDocLink(full),
      _order: meta.order,
      _priority: priorityIndex,
      _name: relToDocs
    })
  }

  files.sort(compareItems)
  groups.sort((a, b) => a.text.localeCompare(b.text, 'zh-CN'))

  return {
    files: files.map(({ text, link }) => ({ text, link })),
    groups,
    count: files.length + groups.reduce((sum, g) => sum + (g._count ?? 0), 0)
  }
}

function resolvePriority(priorityList, relToSection, relToDocs) {
  const byDocs = priorityList.indexOf(relToDocs)
  if (byDocs !== -1) return byDocs
  const bySection = priorityList.indexOf(relToSection)
  if (bySection !== -1) return bySection
  return Number.POSITIVE_INFINITY
}

function compareItems(a, b) {
  if (a._priority !== b._priority) return a._priority - b._priority
  const orderA = a._order ?? Number.POSITIVE_INFINITY
  const orderB = b._order ?? Number.POSITIVE_INFINITY
  if (orderA !== orderB) return orderA - orderB
  return a._name.localeCompare(b._name, 'zh-CN')
}

async function scanPdfDir(subdir) {
  if (!subdir) return []
  const targetDir = join(publicPdfDir, subdir)
  if (!existsSync(targetDir)) return []

  const results = []
  async function walk(current) {
    const entries = await readdir(current, { withFileTypes: true })
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue
      const full = join(current, entry.name)
      if (entry.isDirectory()) {
        await walk(full)
      } else if (extname(entry.name).toLowerCase() === '.pdf') {
        const rel = toPosix(relative(join(docsDir, 'public'), full))
        results.push({
          text: `📄 ${prettifyName(entry.name)}`,
          link: `/${rel}`,
          target: '_blank',
          rel: 'noopener'
        })
      }
    }
  }

  await walk(targetDir)
  // 真题 PDF 按年份/文件名降序排列，最新年份排在前面
  results.sort((a, b) => b.link.localeCompare(a.link, 'zh-CN'))
  return results
}

function stripInternal(items) {
  return items.map((item) => {
    const clean = { text: item.text }
    if (item.link) clean.link = item.link
    if (item.target) clean.target = item.target
    if (item.rel) clean.rel = item.rel
    if (typeof item.collapsed === 'boolean') clean.collapsed = item.collapsed
    if (Array.isArray(item.items)) clean.items = stripInternal(item.items)
    return clean
  })
}

async function buildSidebar() {
  const sidebar = {}
  let totalMd = 0
  let totalPdf = 0
  const handledDirs = new Set()

  for (const section of SECTIONS) {
    const collectedFiles = []
    const collectedGroups = []

    for (const dirName of section.dirs) {
      handledDirs.add(dirName)
      const dirAbs = join(docsDir, dirName)
      if (!existsSync(dirAbs)) continue

      // 多目录合并模块（如 translate + translation）需要保留跨目录优先级排序
      const entries = await readdir(dirAbs, { withFileTypes: true })
      for (const entry of entries) {
        if (entry.name.startsWith('.') || entry.name.startsWith('_')) continue
        const full = join(dirAbs, entry.name)

        if (entry.isDirectory()) {
          if (IGNORED_DIRS.has(entry.name)) continue
          const nested = await scanMarkdownDir(full, dirAbs, [], undefined)
          const nestedItems = [...nested.files, ...nested.groups]
          if (nestedItems.length > 0) {
            totalMd += nested.count
            collectedGroups.push({
              text: prettifyName(entry.name),
              collapsed: false,
              items: stripInternal(nestedItems)
            })
          }
          continue
        }

        if (extname(entry.name).toLowerCase() !== '.md') continue
        if (IGNORED_FILES.has(entry.name)) continue

        const raw = await readFile(full, 'utf8')
        const meta = parseMarkdownMeta(raw, entry.name)
        if (meta.hidden) continue

        const relToDocs = toPosix(relative(docsDir, full))
        const relToSection = toPosix(relative(dirAbs, full))
        const isPrimaryIndex = dirName === section.dirs[0] && relToSection === 'index.md'
        const text = isPrimaryIndex && section.indexLabel ? section.indexLabel : meta.label

        collectedFiles.push({
          text,
          link: toDocLink(full),
          _order: meta.order,
          _priority: resolvePriority(section.priority, relToSection, relToDocs),
          _name: relToDocs
        })
      }
    }

    collectedFiles.sort(compareItems)
    collectedGroups.sort((a, b) => a.text.localeCompare(b.text, 'zh-CN'))
    totalMd += collectedFiles.length

    const primaryItems = [
      ...collectedFiles.map(({ text, link }) => ({ text, link })),
      ...collectedGroups
    ]

    const groups = [
      {
        text: section.text,
        items: primaryItems
      }
    ]

    const pdfItems = await scanPdfDir(section.pdfSubdir)
    if (pdfItems.length > 0) {
      totalPdf += pdfItems.length
      groups.push({
        text: `本地 PDF 讲义（${pdfItems.length}）`,
        collapsed: pdfItems.length > 8,
        items: pdfItems
      })
    }

    if (section.support) {
      groups.push(section.support)
    }

    sidebar[section.route] = groups
    if (section.extraRoutes) {
      for (const extra of section.extraRoutes) {
        sidebar[extra] = groups
      }
    }
  }

  // 自动兜底：若后续在 docs/ 下新增了未预设的顶层专题目录，也自动纳入侧边栏
  const rootEntries = await readdir(docsDir, { withFileTypes: true })
  for (const entry of rootEntries) {
    if (!entry.isDirectory()) continue
    if (entry.name.startsWith('.') || IGNORED_DIRS.has(entry.name) || handledDirs.has(entry.name)) {
      continue
    }
    const dirAbs = join(docsDir, entry.name)
    const scanned = await scanMarkdownDir(dirAbs, dirAbs, ['index.md'], undefined)
    const items = stripInternal([...scanned.files, ...scanned.groups])
    if (items.length === 0) continue

    totalMd += scanned.count
    const groups = [{ text: prettifyName(entry.name), items }]
    const pdfItems = await scanPdfDir(entry.name)
    if (pdfItems.length > 0) {
      totalPdf += pdfItems.length
      groups.push({
        text: `本地 PDF 讲义（${pdfItems.length}）`,
        collapsed: pdfItems.length > 8,
        items: pdfItems
      })
    }
    sidebar[`/${entry.name}/`] = groups
  }

  return { sidebar, totalMd, totalPdf }
}

const { sidebar, totalMd, totalPdf } = await buildSidebar()

const banner = [
  '/* eslint-disable */',
  '// 本文件由 scripts/gen-sidebar.mjs 自动生成，请勿手动修改。',
  '// 新增或调整 docs/ 下的 Markdown 文档，或 docs/public/pdfs/ 下的 PDF 后，',
  '// 运行 npm run sidebar（或 npm run dev / npm run build）即可自动刷新。',
  "import type { DefaultTheme } from 'vitepress'",
  '',
  `export const sidebar: DefaultTheme.Sidebar = ${JSON.stringify(sidebar, null, 2)}`,
  ''
].join('\n')

await mkdir(dirname(outFile), { recursive: true })
await writeFile(outFile, banner, 'utf8')

console.log(
  `[sidebar] 已收录 Markdown ${totalMd} 篇，本地 PDF ${totalPdf} 份 -> ${toPosix(relative(projectRoot, outFile))}`
)
