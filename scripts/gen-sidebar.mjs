/**
 * 自动扫描 docs/ 下的 Markdown 学习资料，生成严格不超过两级的极简 VitePress 侧边栏
 * docs/.vitepress/sidebar.generated.mts。
 *
 * 两级规则：每个路由下为扁平分组（一级：分组标题；二级：页面链接），杜绝三层嵌套。
 */
import { existsSync } from 'node:fs'
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, extname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const projectRoot = fileURLToPath(new URL('..', import.meta.url))
const docsDir = join(projectRoot, 'docs')
const outFile = join(docsDir, '.vitepress', 'sidebar.generated.mts')

const IGNORED_DIRS = new Set(['.vitepress', 'public', 'node_modules', '_archive'])
const IGNORED_FILES = new Set(['README.md'])

/**
 * 标准化两级分组映射：子目录直接提升为同级分组标题，保持导航最多两级。
 */
const SUBDIR_LABELS = {
  papers: '历年套卷',
  translation: '翻译真题',
  writing: '写作真题',
  sentences: '长难句精析'
}

const SUBDIR_ORDER = ['papers', 'translation', 'sentences', 'writing']

const SECTIONS = [
  {
    route: '/vocab/',
    dirs: ['vocab'],
    text: '背单词',
    indexLabel: '经典词卡',
    priority: ['card-drill.md', 'cet6.md', 'kaoyan.md', 'index.md', 'method.md']
  },
  {
    route: '/sentences/',
    dirs: ['sentences'],
    text: '长难句',
    indexLabel: '精读卡片',
    priority: ['index.md', 'sample.md', 'method.md', 'grammar.md']
  },
  {
    route: '/translate/',
    extraRoutes: ['/translation/'],
    dirs: ['translate', 'translation'],
    text: '翻译',
    indexLabel: '短句快练',
    priority: ['translate/drill.md', 'translate/index.md', 'translation/cet6-sample.md', 'translate/notes.md']
  },
  {
    route: '/writing/',
    dirs: ['writing'],
    text: '写作',
    indexLabel: '写作总览',
    priority: ['index.md', 'cet6.md', 'kaoyan.md']
  },
  {
    route: '/cet6/',
    dirs: ['cet6'],
    text: '六级概览',
    indexLabel: '资料馆',
    priority: ['index.md', 'plan.md']
  },
  {
    route: '/kaoyan/',
    dirs: ['kaoyan'],
    text: '考研概览',
    indexLabel: '资料馆',
    priority: ['index.md', 'plan.md', 'guide.md']
  },
  {
    route: '/guide/',
    dirs: ['guide'],
    text: '指南与备份',
    indexLabel: '使用指南',
    priority: ['index.md', 'maintenance.md']
  }
]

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
  if (rel.endsWith('/index.md')) return '/' + rel.slice(0, -'index.md'.length)
  if (rel === 'index.md') return '/'
  return '/' + rel.replace(/\.md$/i, '')
}

function resolvePriority(priorityList, relToSection, relToDocs) {
  const byDocs = priorityList.indexOf(relToDocs)
  if (byDocs !== -1) return byDocs
  const bySection = priorityList.indexOf(relToSection)
  if (bySection !== -1) return bySection
  return Number.POSITIVE_INFINITY
}

function compareItems(a, b, descByYear = false) {
  if (a._priority !== b._priority) return a._priority - b._priority
  const orderA = a._order ?? Number.POSITIVE_INFINITY
  const orderB = b._order ?? Number.POSITIVE_INFINITY
  if (orderA !== orderB) return orderA - orderB
  if (descByYear) return b._name.localeCompare(a._name, 'zh-CN')
  return a._name.localeCompare(b._name, 'zh-CN')
}

async function scanFlatMarkdownFiles(dirAbs, baseSectionDir, priorityList, indexLabel, descByYear = false) {
  if (!existsSync(dirAbs)) return []
  const entries = await readdir(dirAbs, { withFileTypes: true })
  const files = []

  for (const entry of entries) {
    if (!entry.isFile()) continue
    if (entry.name.startsWith('.') || entry.name.startsWith('_')) continue
    if (extname(entry.name).toLowerCase() !== '.md') continue
    if (IGNORED_FILES.has(entry.name)) continue

    const full = join(dirAbs, entry.name)
    const raw = await readFile(full, 'utf8')
    const meta = parseMarkdownMeta(raw, entry.name)
    if (meta.hidden) continue

    const relToDocs = toPosix(relative(docsDir, full))
    const relToSection = toPosix(relative(baseSectionDir, full))
    const isSectionIndex = relToSection === 'index.md'
    const text = isSectionIndex && indexLabel ? indexLabel : meta.label

    files.push({
      text,
      link: toDocLink(full),
      _order: meta.order,
      _priority: resolvePriority(priorityList, relToSection, relToDocs),
      _name: relToDocs
    })
  }

  files.sort((a, b) => compareItems(a, b, descByYear))
  return files.map(({ text, link }) => ({ text, link }))
}

async function buildSidebar() {
  const sidebar = {}
  let totalMd = 0
  const handledDirs = new Set()

  for (const section of SECTIONS) {
    const rootFiles = []
    const subdirGroups = []

    for (const dirName of section.dirs) {
      handledDirs.add(dirName)
      const dirAbs = join(docsDir, dirName)
      if (!existsSync(dirAbs)) continue

      const entries = await readdir(dirAbs, { withFileTypes: true })
      for (const entry of entries) {
        if (entry.name.startsWith('.') || entry.name.startsWith('_')) continue
        const full = join(dirAbs, entry.name)

        if (entry.isDirectory()) {
          if (IGNORED_DIRS.has(entry.name)) continue
          const isPapers = entry.name === 'papers'
          const subItems = await scanFlatMarkdownFiles(full, full, ['index.md', 'en1.md', 'en2.md'], undefined, isPapers)
          if (subItems.length > 0) {
            totalMd += subItems.length
            const subOrder = SUBDIR_ORDER.indexOf(entry.name)
            subdirGroups.push({
              text: SUBDIR_LABELS[entry.name] || prettifyName(entry.name),
              collapsed: isPapers && subItems.length > 8,
              items: subItems,
              _subOrder: subOrder === -1 ? 99 : subOrder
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

        rootFiles.push({
          text,
          link: toDocLink(full),
          _order: meta.order,
          _priority: resolvePriority(section.priority, relToSection, relToDocs),
          _name: relToDocs
        })
      }
    }

    rootFiles.sort((a, b) => compareItems(a, b, false))
    subdirGroups.sort((a, b) => a._subOrder - b._subOrder || a.text.localeCompare(b.text, 'zh-CN'))
    totalMd += rootFiles.length

    const groups = []
    if (rootFiles.length > 0) {
      groups.push({
        text: section.text,
        items: rootFiles.map(({ text, link }) => ({ text, link }))
      })
    }
    for (const grp of subdirGroups) {
      groups.push({
        text: grp.text,
        ...(grp.collapsed ? { collapsed: true } : {}),
        items: grp.items
      })
    }

    sidebar[section.route] = groups
    if (section.extraRoutes) {
      for (const extra of section.extraRoutes) {
        sidebar[extra] = groups
      }
    }
  }

  const rootEntries = await readdir(docsDir, { withFileTypes: true })
  for (const entry of rootEntries) {
    if (!entry.isDirectory()) continue
    if (
      entry.name.startsWith('.') ||
      entry.name.startsWith('_') ||
      IGNORED_DIRS.has(entry.name) ||
      handledDirs.has(entry.name)
    ) {
      continue
    }
    const dirAbs = join(docsDir, entry.name)
    const items = await scanFlatMarkdownFiles(dirAbs, dirAbs, ['index.md'], undefined, false)
    if (items.length === 0) continue
    totalMd += items.length
    sidebar[`/${entry.name}/`] = [{ text: prettifyName(entry.name), items }]
  }

  return { sidebar, totalMd }
}

const { sidebar, totalMd } = await buildSidebar()

const banner = [
  '/* eslint-disable */',
  '// 本文件由 scripts/gen-sidebar.mjs 自动生成，请勿手动修改。',
  "import type { DefaultTheme } from 'vitepress'",
  '',
  `export const sidebar: DefaultTheme.Sidebar = ${JSON.stringify(sidebar, null, 2)}`,
  ''
].join('\n')

await mkdir(dirname(outFile), { recursive: true })
await writeFile(outFile, banner, 'utf8')

console.log(`[sidebar] 已收录 Markdown ${totalMd} 篇（两级导航） -> ${toPosix(relative(projectRoot, outFile))}`)
