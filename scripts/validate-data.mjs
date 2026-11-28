import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import ts from 'typescript'

const projectRoot = fileURLToPath(new URL('..', import.meta.url))
const dataDir = join(projectRoot, 'docs', '.vitepress', 'theme', 'data')
const displayDir = 'docs/.vitepress/theme/data'

const ISO_WITH_TIMEZONE =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/

/**
 * 每类数据的字段规则。
 * string      必填非空字符串
 * string[]    字符串数组；min 为最少条数（默认 0）
 * parts       SentencePart[]，每项必须含非空 label / text
 * enum        枚举值
 * iso-date    带时区的 ISO 8601 时间
 */
const FILES = [
  {
    file: 'words.ts',
    exportName: 'words',
    label: '单词',
    fields: {
      id: 'string',
      word: 'string',
      phonetic: 'string',
      pos: 'string',
      meaning: 'string',
      example: 'string',
      exampleZh: 'string',
      level: { enum: ['cet6', 'kaoyan'] },
      tags: { array: 'string' }
    }
  },
  {
    file: 'sentences.ts',
    exportName: 'sentences',
    label: '长难句',
    fields: {
      id: 'string',
      level: { enum: ['cet6', 'kaoyan'] },
      source: 'string',
      en: 'string',
      zh: 'string',
      parts: 'parts',
      points: { array: 'string', min: 1 },
      tags: { array: 'string' }
    }
  },
  {
    file: 'translations.ts',
    exportName: 'translations',
    label: '翻译题',
    fields: {
      id: 'string',
      direction: { enum: ['zh-en', 'en-zh'] },
      level: { enum: ['cet6', 'kaoyan'] },
      source: 'string',
      reference: 'string',
      notes: { array: 'string', min: 1 }
    }
  },
  {
    file: 'exams.ts',
    exportName: 'exams',
    label: '考试日期',
    fields: {
      id: 'string',
      name: 'string',
      short: 'string',
      target: 'iso-date',
      startedAt: 'iso-date',
      note: 'string'
    }
  }
]

const errors = []
const seenIds = new Map()
const counts = []

function fail(file, index, message) {
  errors.push(`${displayDir}/${file} 第 ${index + 1} 条：${message}`)
}

function formatDiagnostic(diagnostic) {
  const message = ts.flattenDiagnosticMessageText(diagnostic.messageText, ' ')
  if (diagnostic.file && typeof diagnostic.start === 'number') {
    const { line, character } = diagnostic.file.getLineAndCharacterOfPosition(
      diagnostic.start
    )
    return `第 ${line + 1} 行第 ${character + 1} 列：${message}`
  }
  return message
}

async function loadExport(file, exportName) {
  const sourcePath = join(dataDir, file)
  const source = await readFile(sourcePath, 'utf8')
  const result = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022
    },
    fileName: sourcePath,
    reportDiagnostics: true
  })

  const diagnostics = (result.diagnostics ?? []).filter(
    (diagnostic) => diagnostic.category === ts.DiagnosticCategory.Error
  )
  if (diagnostics.length > 0) {
    throw new Error(diagnostics.map(formatDiagnostic).join('；'))
  }

  const encoded = Buffer.from(result.outputText, 'utf8').toString('base64')
  let module
  try {
    module = await import(`data:text/javascript;base64,${encoded}`)
  } catch (error) {
    throw new Error(`转译后的代码无法加载：${error.message}`)
  }

  if (!(exportName in module)) {
    throw new Error(`缺少导出 "${exportName}"`)
  }
  return module[exportName]
}

function checkString(file, index, item, field) {
  const value = item[field]
  if (!Object.prototype.hasOwnProperty.call(item, field) || value === undefined) {
    fail(file, index, `缺少必填字段 "${field}"`)
    return false
  }
  if (typeof value !== 'string') {
    fail(file, index, `字段 "${field}" 必须是字符串，实际为 ${typeof value}`)
    return false
  }
  if (value.trim() === '') {
    fail(file, index, `字段 "${field}" 不能为空`)
    return false
  }
  return true
}

function checkStringArray(file, index, item, field, min = 0) {
  const value = item[field]
  if (!Object.prototype.hasOwnProperty.call(item, field) || value === undefined) {
    fail(file, index, `缺少必填字段 "${field}"`)
    return
  }
  if (!Array.isArray(value)) {
    fail(file, index, `字段 "${field}" 必须是字符串数组，实际为 ${typeof value}`)
    return
  }
  if (value.length < min) {
    fail(file, index, `字段 "${field}" 至少需要 ${min} 条`)
  }
  value.forEach((entry, entryIndex) => {
    if (typeof entry !== 'string' || entry.trim() === '') {
      fail(file, index, `字段 "${field}[${entryIndex}]" 必须是非空字符串`)
    }
  })
}

function checkParts(file, index, item, field) {
  const value = item[field]
  if (!Object.prototype.hasOwnProperty.call(item, field) || value === undefined) {
    fail(file, index, `缺少必填字段 "${field}"`)
    return
  }
  if (!Array.isArray(value) || value.length === 0) {
    fail(file, index, `字段 "${field}" 必须是非空数组`)
    return
  }
  value.forEach((part, partIndex) => {
    if (part === null || typeof part !== 'object' || Array.isArray(part)) {
      fail(file, index, `字段 "${field}[${partIndex}]" 必须是对象`)
      return
    }
    for (const key of ['label', 'text']) {
      const text = part[key]
      if (typeof text !== 'string' || text.trim() === '') {
        fail(file, index, `字段 "${field}[${partIndex}].${key}" 必须是非空字符串`)
      }
    }
  })
}

function checkEnum(file, index, item, field, allowed) {
  const value = item[field]
  if (!Object.prototype.hasOwnProperty.call(item, field) || value === undefined) {
    fail(file, index, `缺少必填字段 "${field}"`)
    return
  }
  if (!allowed.includes(value)) {
    fail(file, index, `字段 "${field}" 必须是 ${allowed.map((v) => `"${v}"`).join(' 或 ')}，实际为 ${JSON.stringify(value)}`)
  }
}

function checkIsoDate(file, index, item, field) {
  const value = item[field]
  if (!Object.prototype.hasOwnProperty.call(item, field) || value === undefined) {
    fail(file, index, `缺少必填字段 "${field}"`)
    return
  }
  if (typeof value !== 'string') {
    fail(file, index, `字段 "${field}" 必须是带时区的 ISO 8601 字符串`)
    return
  }
  if (!ISO_WITH_TIMEZONE.test(value) || Number.isNaN(Date.parse(value))) {
    fail(
      file,
      index,
      `字段 "${field}" 必须是带时区的 ISO 8601 时间，例如 2026-12-12T09:00:00+08:00`
    )
  }
}

function checkField(file, index, item, field, rule) {
  if (rule === 'string') {
    checkString(file, index, item, field)
    return
  }
  if (rule === 'iso-date') {
    checkIsoDate(file, index, item, field)
    return
  }
  if (typeof rule === 'string' && rule === 'parts') {
    checkParts(file, index, item, field)
    return
  }
  if (rule && typeof rule === 'object' && 'enum' in rule) {
    checkEnum(file, index, item, field, rule.enum)
    return
  }
  if (rule && typeof rule === 'object' && 'array' in rule) {
    checkStringArray(file, index, item, field, rule.min ?? 0)
    return
  }
  fail(file, index, `内部错误：字段 "${field}" 的规则无法识别`)
}

for (const config of FILES) {
  let items
  try {
    items = await loadExport(config.file, config.exportName)
  } catch (error) {
    errors.push(`${displayDir}/${config.file}：${error.message}`)
    counts.push(`${config.label} 0 条`)
    continue
  }

  if (!Array.isArray(items)) {
    errors.push(`${displayDir}/${config.file}：导出 "${config.exportName}" 必须是数组`)
    counts.push(`${config.label} 0 条`)
    continue
  }

  counts.push(`${config.label} ${items.length} 条`)

  items.forEach((item, index) => {
    if (item === null || typeof item !== 'object' || Array.isArray(item)) {
      fail(config.file, index, '必须是一个对象')
      return
    }

    for (const [field, rule] of Object.entries(config.fields)) {
      checkField(config.file, index, item, field, rule)
    }

    const id = item.id
    if (typeof id !== 'string' || id.trim() === '') {
      return
    }

    if (seenIds.has(id)) {
      const previous = seenIds.get(id)
      fail(
        config.file,
        index,
        `id "${id}" 与 ${displayDir}/${previous.file} 第 ${previous.index + 1} 条重复`
      )
    } else {
      seenIds.set(id, { file: config.file, index })
    }
  })
}

if (errors.length > 0) {
  console.error('✖ 数据校验失败，已阻止构建：')
  for (const error of errors) {
    console.error(`  - ${error}`)
  }
  console.error(`\n共 ${errors.length} 个错误。请修正后重新运行 npm run build。`)
  process.exit(1)
}

console.log(`✔ 数据校验通过：${counts.join('，')}；所有 id 全局唯一。`)