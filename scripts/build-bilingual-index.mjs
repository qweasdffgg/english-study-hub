/**
 * 构建期中英双语索引生成脚本。
 *
 * 自动扫描：
 * 1. docs/ 下所有本地词库 JSON 文件（如 docs/public/vocab/*.json）
 * 2. docs/.vitepress/theme/data/ 下的词库、长难句与双向翻译题库
 * 3. docs/ 下所有 Markdown 笔记中的双语对照块（VocabCard 内联词条、TranslationDrill、双语原句/译文块）
 *
 * 统一输出纯静态本地索引：docs/public/bilingual-index.json
 * 若仓库内暂无任何词库文件，自动内置 20 条六级与考研高频双语词条兜底。
 */
import { existsSync } from 'node:fs'
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, extname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

const projectRoot = fileURLToPath(new URL('..', import.meta.url))
const docsDir = join(projectRoot, 'docs')
const dataDir = join(docsDir, '.vitepress', 'theme', 'data')
const outFile = join(docsDir, 'public', 'bilingual-index.json')
const liteOutFile = join(docsDir, 'public', 'bilingual-lite.json')

const IGNORED_DIRS = new Set(['.vitepress', 'node_modules', 'dist', 'cache', '_archive', 'shards'])
const IGNORED_JSON = new Set([
  'bilingual-index.json',
  'bilingual-lite.json',
  'assets.generated.json',
  'vocab-manifest.generated.json',
  'manifest.json'
])
const LITE_EXCLUDED_BOOKS = new Set(['cet6-full.json', 'kaoyan-full.json'])

const BOOK_TAG_MAP = {
  'cet6-core.json': '六级核心',
  'cet6-full.json': '六级大纲',
  'kaoyan-core.json': '考研核心',
  'kaoyan-full.json': '考研完整',
  'exam-phrases.json': '高频短语'
}

/**
 * 若当前目录完全没有词库文件时使用的 20 条六级/考研高频默认词条。
 */
const DEFAULT_FALLBACK_ENTRIES = [
  {
    kind: 'vocab',
    en: 'sustainable',
    zh: '可持续的；能长期维持的',
    phonetic: '/səˈsteɪnəbl/',
    pos: 'adj.',
    exampleEn: 'Cities are investing in sustainable transit systems to reduce emissions.',
    exampleZh: '各城市正投资建设可持续交通系统，以减少排放。',
    sourceTitle: '默认六级/考研高频词库',
    url: '/vocab/',
    tags: ['六级高频']
  },
  {
    kind: 'vocab',
    en: 'incentive',
    zh: '激励；刺激；动机',
    phonetic: '/ɪnˈsentɪv/',
    pos: 'n.',
    exampleEn: 'Tax breaks offer a strong incentive for firms to adopt green energy.',
    exampleZh: '税收减免为企业采用绿色能源提供了强有力的激励。',
    sourceTitle: '默认六级/考研高频词库',
    url: '/vocab/',
    tags: ['六级高频']
  },
  {
    kind: 'vocab',
    en: 'vulnerable',
    zh: '脆弱的；易受伤害的',
    phonetic: '/ˈvʌlnərəbl/',
    pos: 'adj.',
    exampleEn: 'Coastal towns remain vulnerable to extreme weather events.',
    exampleZh: '沿海城镇在极端天气事件面前依然很脆弱。',
    sourceTitle: '默认六级/考研高频词库',
    url: '/vocab/',
    tags: ['六级高频']
  },
  {
    kind: 'vocab',
    en: 'alleviate',
    zh: '缓解；减轻',
    phonetic: '/əˈliːvieɪt/',
    pos: 'v.',
    exampleEn: 'Flexible schedules can alleviate commuting stress.',
    exampleZh: '弹性时间表能够缓解通勤压力。',
    sourceTitle: '默认六级/考研高频词库',
    url: '/vocab/',
    tags: ['六级高频']
  },
  {
    kind: 'vocab',
    en: 'scrutinize',
    zh: '仔细审查；细查',
    phonetic: '/ˈskruːtənaɪz/',
    pos: 'v.',
    exampleEn: 'Regulators closely scrutinize how algorithms recommend content.',
    exampleZh: '监管机构严密审查算法推荐内容的方式。',
    sourceTitle: '默认六级/考研高频词库',
    url: '/vocab/',
    tags: ['考研核心']
  },
  {
    kind: 'vocab',
    en: 'ambiguity',
    zh: '模棱两可；歧义',
    phonetic: '/ˌæmbɪˈɡjuːəti/',
    pos: 'n.',
    exampleEn: 'Clear wording removes ambiguity from legal agreements.',
    exampleZh: '清晰的措辞可以消除法律协议中的歧义。',
    sourceTitle: '默认六级/考研高频词库',
    url: '/vocab/',
    tags: ['考研核心']
  },
  {
    kind: 'vocab',
    en: 'pragmatic',
    zh: '务实的；讲究实际的',
    phonetic: '/præɡˈmætɪk/',
    pos: 'adj.',
    exampleEn: 'The team adopted a pragmatic strategy to solve the bottleneck.',
    exampleZh: '团队采取了务实的策略来解决瓶颈问题。',
    sourceTitle: '默认六级/考研高频词库',
    url: '/vocab/',
    tags: ['考研核心']
  },
  {
    kind: 'vocab',
    en: 'resilience',
    zh: '韧性；恢复力；适应力',
    phonetic: '/rɪˈzɪliəns/',
    pos: 'n.',
    exampleEn: 'Supply chain resilience has become a strategic priority.',
    exampleZh: '供应链韧性已成为一项战略优先事项。',
    sourceTitle: '默认六级/考研高频词库',
    url: '/vocab/',
    tags: ['六级高频']
  },
  {
    kind: 'vocab',
    en: 'undermine',
    zh: '逐渐削弱；破坏',
    phonetic: '/ˌʌndəˈmaɪn/',
    pos: 'v.',
    exampleEn: 'Misinformation can quickly undermine public trust.',
    exampleZh: '虚假信息会迅速削弱公众信任。',
    sourceTitle: '默认六级/考研高频词库',
    url: '/vocab/',
    tags: ['考研核心']
  },
  {
    kind: 'vocab',
    en: 'prevalent',
    zh: '普遍存在的；盛行的',
    phonetic: '/ˈprevələnt/',
    pos: 'adj.',
    exampleEn: 'Mobile payment has become prevalent across urban and rural areas.',
    exampleZh: '移动支付在城乡地区都已非常普及。',
    sourceTitle: '默认六级/考研高频词库',
    url: '/vocab/',
    tags: ['六级高频']
  },
  {
    kind: 'vocab',
    en: 'consensus',
    zh: '共识；一致意见',
    phonetic: '/kənˈsensəs/',
    pos: 'n.',
    exampleEn: 'Experts reached a consensus on the need for early intervention.',
    exampleZh: '专家们就早期干预的必要性达成了共识。',
    sourceTitle: '默认六级/考研高频词库',
    url: '/vocab/',
    tags: ['考研核心']
  },
  {
    kind: 'vocab',
    en: 'deteriorate',
    zh: '恶化；变坏',
    phonetic: '/dɪˈtɪəriəreɪt/',
    pos: 'v.',
    exampleEn: 'Without maintenance, public infrastructure will gradually deteriorate.',
    exampleZh: '如果缺乏维护，公共基础设施将逐渐恶化。',
    sourceTitle: '默认六级/考研高频词库',
    url: '/vocab/',
    tags: ['六级高频']
  },
  {
    kind: 'vocab',
    en: 'paradox',
    zh: '悖论；自相矛盾的现象',
    phonetic: '/ˈpærədɒks/',
    pos: 'n.',
    exampleEn: 'The paradox of choice shows that too many options can lower satisfaction.',
    exampleZh: '选择悖论表明，过多选项反而可能降低满意度。',
    sourceTitle: '默认六级/考研高频词库',
    url: '/vocab/',
    tags: ['考研核心']
  },
  {
    kind: 'vocab',
    en: 'allocate',
    zh: '分配；拨出（资源/资金）',
    phonetic: '/ˈæləkeɪt/',
    pos: 'v.',
    exampleEn: 'Local governments allocate more funding to vocational education.',
    exampleZh: '地方政府向职业教育划拨了更多资金。',
    sourceTitle: '默认六级/考研高频词库',
    url: '/vocab/',
    tags: ['六级高频']
  },
  {
    kind: 'vocab',
    en: 'coherent',
    zh: '连贯的；有条理的',
    phonetic: '/kəʊˈhɪərənt/',
    pos: 'adj.',
    exampleEn: 'A strong essay presents a coherent argument supported by evidence.',
    exampleZh: '优秀的议论文会以论据支撑连贯的论点。',
    sourceTitle: '默认六级/考研高频词库',
    url: '/vocab/',
    tags: ['考研核心']
  },
  {
    kind: 'vocab',
    en: 'fluctuate',
    zh: '波动；起伏不定',
    phonetic: '/ˈflʌktʃueɪt/',
    pos: 'v.',
    exampleEn: 'Energy prices tend to fluctuate with seasonal demand.',
    exampleZh: '能源价格往往随季节性需求而波动。',
    sourceTitle: '默认六级/考研高频词库',
    url: '/vocab/',
    tags: ['六级高频']
  },
  {
    kind: 'vocab',
    en: 'implicit',
    zh: '含蓄的；隐含的',
    phonetic: '/ɪmˈplɪsɪt/',
    pos: 'adj.',
    exampleEn: 'Readers must recognize the implicit assumptions behind the data.',
    exampleZh: '读者必须识别数据背后隐含的前提假设。',
    sourceTitle: '默认六级/考研高频词库',
    url: '/vocab/',
    tags: ['考研核心']
  },
  {
    kind: 'vocab',
    en: 'proliferate',
    zh: '激增；迅速扩散',
    phonetic: '/prəˈlɪfəreɪt/',
    pos: 'v.',
    exampleEn: 'Generative AI tools have proliferated across creative industries.',
    exampleZh: '生成式人工智能工具已在创意产业中迅速普及。',
    sourceTitle: '默认六级/考研高频词库',
    url: '/vocab/',
    tags: ['考研核心']
  },
  {
    kind: 'vocab',
    en: 'tangible',
    zh: '有形的；切实的',
    phonetic: '/ˈtændʒəbl/',
    pos: 'adj.',
    exampleEn: 'The reform brought tangible improvements in rural healthcare.',
    exampleZh: '这项改革为农村医疗带来了切实改善。',
    sourceTitle: '默认六级/考研高频词库',
    url: '/vocab/',
    tags: ['六级高频']
  },
  {
    kind: 'vocab',
    en: 'versatile',
    zh: '多才多艺的；多用途的',
    phonetic: '/ˈvɜːsətaɪl/',
    pos: 'adj.',
    exampleEn: 'Bamboo is a versatile and eco-friendly building material.',
    exampleZh: '竹子是一种多用途且环保的建筑材料。',
    sourceTitle: '默认六级/考研高频词库',
    url: '/vocab/',
    tags: ['六级高频']
  }
]

function toPosix(filePath) {
  return filePath.split(sep).join('/')
}

function toDocUrl(absPath) {
  const rel = toPosix(relative(docsDir, absPath))
  if (rel === 'index.md') return '/'
  if (rel.endsWith('/index.md')) return '/' + rel.slice(0, -'index.md'.length)
  return '/' + rel.replace(/\.md$/i, '')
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

function extractPageMeta(mdContent, fallback) {
  let title = ''
  let description = ''
  const fm = mdContent.match(/^---\r?\n([\s\S]*?)\r?\n---/)
  if (fm) {
    const titleMatch = fm[1].match(/^title\s*:\s*(.+?)\s*$/m)
    if (titleMatch) title = titleMatch[1].replace(/^['"]|['"]$/g, '').trim()
    const descMatch = fm[1].match(/^description\s*:\s*(.+?)\s*$/m)
    if (descMatch) description = descMatch[1].replace(/^['"]|['"]$/g, '').trim()
  }
  if (!title) {
    const h1 = mdContent.match(/^#\s+(.+?)\s*$/m)
    if (h1) title = h1[1].replace(/[`*_~]/g, '').trim()
  }
  const headings = [...mdContent.matchAll(/^##\s+(.+?)\s*$/gm)]
    .map((m) => m[1].replace(/[`*_~]/g, '').trim())
    .slice(0, 6)
  return {
    title: title || fallback,
    description,
    headings
  }
}

async function walkFiles(dir, exts, skipPublic = false) {
  if (!existsSync(dir)) return []
  const results = []
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.name.startsWith('_')) continue
    const full = join(dir, entry.name)
    if (entry.isDirectory()) {
      if (IGNORED_DIRS.has(entry.name)) continue
      if (skipPublic && entry.name === 'public') continue
      results.push(...(await walkFiles(full, exts, skipPublic)))
    } else if (exts.includes(extname(entry.name).toLowerCase())) {
      results.push(full)
    }
  }
  return results
}

async function loadTsExport(fileName, exportName) {
  const absPath = join(dataDir, fileName)
  if (!existsSync(absPath)) return []
  const source = await readFile(absPath, 'utf8')
  const transpiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022
    },
    fileName: absPath
  })
  const encoded = Buffer.from(transpiled.outputText, 'utf8').toString('base64')
  const mod = await import(`data:text/javascript;base64,${encoded}`)
  return Array.isArray(mod[exportName]) ? mod[exportName] : []
}

function parseSingleQuotedArray(raw) {
  const items = []
  const strRegex = /'([^']*)'|"([^"]*)"/g
  let m
  while ((m = strRegex.exec(raw)) !== null) {
    items.push(m[1] ?? m[2] ?? '')
  }
  return items
}

function extractAttr(tag, name) {
  const regex = new RegExp(`(?:^|\\s)${name}="([\\s\\S]*?)"`)
  const m = tag.match(regex)
  return m ? m[1].trim() : ''
}

function extractInlineVocabObjects(mdContent, sourceTitle, url) {
  const found = []
  const objRegex =
    /\{\s*word:\s*['"]([^'"]+)['"][\s\S]*?meaning:\s*['"]([^'"]+)['"][\s\S]*?\}/g
  let match
  while ((match = objRegex.exec(mdContent)) !== null) {
    const block = match[0]
    const word = cleanText(match[1])
    const meaning = cleanText(match[2])
    const phonetic = block.match(/phonetic:\s*['"]([^'"]+)['"]/)?.[1] ?? ''
    const pos = block.match(/pos:\s*['"]([^'"]+)['"]/)?.[1] ?? ''
    const exampleEn = block.match(/example:\s*['"]([^'"]+)['"]/)?.[1] ?? ''
    const exampleZh =
      block.match(/example(?:Zh|Cn):\s*['"]([^'"]+)['"]/)?.[1] ?? ''
    const audio = block.match(/audio:\s*['"]([^'"]+)['"]/)?.[1] ?? ''

    if (word && meaning) {
      found.push({
        kind: 'vocab',
        en: word,
        zh: meaning,
        phonetic: cleanText(phonetic),
        pos: cleanText(pos),
        exampleEn: cleanText(exampleEn),
        exampleZh: cleanText(exampleZh),
        audio: cleanText(audio),
        sourceTitle,
        url,
        tags: ['笔记词汇']
      })
    }
  }
  return found
}

function extractMarkdownBilingualBlocks(mdContent, sourceTitle, url) {
  const found = []
  // 剔除 Markdown 代码围栏中的文档示例，避免把写法说明误当作真实词条/例句
  const stripped = mdContent.replace(/```[\s\S]*?```/g, '')

  // 1. <VocabCard :items="[...]" /> 内联词条
  found.push(...extractInlineVocabObjects(stripped, sourceTitle, url))

  // 2. <TranslationDrill ... /> 双语段落及核心词汇
  const drillRegex = /<TranslationDrill\b([\s\S]*?)\/>/g
  let drillMatch
  while ((drillMatch = drillRegex.exec(stripped)) !== null) {
    const attrs = drillMatch[1]
    const direction = extractAttr(attrs, 'direction') || 'zh-en'
    const title = extractAttr(attrs, 'title') || sourceTitle
    const source = cleanText(extractAttr(attrs, 'source'))
    const reference = cleanText(extractAttr(attrs, 'reference'))

    if (source && reference) {
      const en = direction === 'zh-en' ? reference : source
      const zh = direction === 'zh-en' ? source : reference
      found.push({
        kind: 'sentence',
        en,
        zh,
        phonetic: '',
        pos: direction === 'zh-en' ? '汉译英' : '英译汉',
        exampleEn: en,
        exampleZh: zh,
        sourceTitle: title,
        url,
        tags: ['互译实战']
      })
    }

    const keyVocabMatch = attrs.match(/:key-vocab="\[([\s\S]*?)\]"/)
    if (keyVocabMatch) {
      for (const rawPair of parseSingleQuotedArray(keyVocabMatch[1])) {
        const pair = rawPair.match(/^([^｜|]+)[｜|]([\s\S]*)$/)
        if (!pair) continue
        const left = cleanText(pair[1])
        const right = cleanText(pair[2])
        const leftIsEn = /[A-Za-z]{2,}/.test(left) && !/[\u4e00-\u9fff]/.test(left)
        const rightHasEn = /[A-Za-z]{2,}/.test(right)
        if (leftIsEn && right) {
          found.push({
            kind: 'vocab',
            en: left,
            zh: right,
            phonetic: '',
            pos: '词块',
            exampleEn: direction === 'zh-en' ? reference : source,
            exampleZh: direction === 'zh-en' ? source : reference,
            sourceTitle: title,
            url,
            tags: ['核心得分词']
          })
        } else if (!leftIsEn && rightHasEn) {
          const enPart = cleanText(right.replace(/（.*?）|\(.*?\)/g, ''))
          if (enPart) {
            found.push({
              kind: 'vocab',
              en: enPart,
              zh: left,
              phonetic: '',
              pos: '词块',
              exampleEn: direction === 'zh-en' ? reference : source,
              exampleZh: direction === 'zh-en' ? source : reference,
              sourceTitle: title,
              url,
              tags: ['核心得分词']
            })
          }
        }
      }
    }

    const patternsMatch = attrs.match(/:sentence-patterns="\[([\s\S]*?)\]"/)
    if (patternsMatch) {
      for (const rawPair of parseSingleQuotedArray(patternsMatch[1])) {
        const pair = rawPair.match(/^([^｜|]+)[｜|]([\s\S]*)$/)
        if (!pair) continue
        const left = cleanText(pair[1])
        const right = cleanText(pair[2])
        if (left && right && /[A-Za-z]{2,}/.test(left)) {
          found.push({
            kind: 'vocab',
            en: left,
            zh: right,
            phonetic: '',
            pos: '高分句型',
            exampleEn: direction === 'zh-en' ? reference : source,
            exampleZh: direction === 'zh-en' ? source : reference,
            sourceTitle: title,
            url,
            tags: ['得分句型']
          })
        }
      }
    }
  }

  // 2.5 <WritingDrill ... /> 高分升级表达
  const writingRegex = /<WritingDrill\b([\s\S]*?)\/>/g
  let wMatch
  while ((wMatch = writingRegex.exec(stripped)) !== null) {
    const attrs = wMatch[1]
    const title = extractAttr(attrs, 'title') || sourceTitle
    const upMatch = attrs.match(/:upgraded-expressions="\[([\s\S]*?)\]"/)
    if (!upMatch) continue
    for (const rawItem of parseSingleQuotedArray(upMatch[1])) {
      const parts = rawItem.split(/[｜|]/).map(cleanText).filter(Boolean)
      if (parts.length < 2) continue
      const [basic, advanced, note = ''] = parts
      if (!advanced || !/[A-Za-z]{2,}/.test(advanced)) continue
      found.push({
        kind: 'vocab',
        en: advanced,
        zh: note ? `${note}（替换 ${basic}）` : `高分升级替换：${basic}`,
        phonetic: '',
        pos: '写作高分表达',
        exampleEn: `${basic} → ${advanced}`,
        exampleZh: note || `用于替换平淡表达 ${basic}`,
        sourceTitle: title,
        url,
        tags: ['写作高分表达']
      })
    }
  }

  // 2.6 <div class="en-passage">...</div> + **参考译文**（考研长难句精析页面）
  const sections = stripped.split(/(?=^##\s+)/m)
  for (const sec of sections) {
    const headingMatch = sec.match(/^##\s+(.+?)\s*$/m)
    const secTitle = headingMatch
      ? cleanText(headingMatch[1].replace(/[`*_~]/g, '').replace(/^\d+\.\s*/, ''))
      : sourceTitle
    const passageRegex =
      /<div\s+class="en-passage">([\s\S]*?)<\/div>(?:(?!\r?\n---)[\s\S])*?\*\*参考译文\*\*[：:]\s*([^\r\n]+)/g
    let pMatch
    while ((pMatch = passageRegex.exec(sec)) !== null) {
      const en = cleanText(pMatch[1])
      const zh = cleanText(pMatch[2])
      if (en && zh && /[A-Za-z]{5,}/.test(en)) {
        found.push({
          kind: 'sentence',
          en,
          zh,
          phonetic: '',
          pos: url.startsWith('/kaoyan/') ? '考研长难句' : '长难句',
          exampleEn: en,
          exampleZh: zh,
          sourceTitle: secTitle || sourceTitle,
          url,
          tags: [url.startsWith('/kaoyan/') ? '考研长难句' : '长难句拆解']
        })
      }
    }
  }

  // 2.7 ::: vocab / ::: grammar 写作高分替换词与功能句库（排除句子成分拆解块）
  const containerRegex = /^:::\s*(vocab|grammar)(?:[ \t]+([^\r\n]*))?\r?\n([\s\S]*?)^:::\s*$/gm
  let cMatch
  while ((cMatch = containerRegex.exec(stripped)) !== null) {
    const cType = cMatch[1]
    const blockTitle = cleanText(cMatch[2]) || sourceTitle
    if (cType === 'grammar' && /成分拆解|语法拆解|结构公式/.test(blockTitle)) continue
    const blockBody = cMatch[3]
    for (const line of blockBody.split(/\r?\n/)) {
      const arrowMatch = line.match(/^\s*-\s*\*?\*?([^：:`*]+?)\*?\*?[：:]\s*`([^`]+)`\s*→\s*`([^`]+)`/)
      if (arrowMatch) {
        const zhLabel = cleanText(arrowMatch[1])
        const basic = cleanText(arrowMatch[2])
        const advanced = cleanText(arrowMatch[3])
        if (zhLabel && advanced && /[A-Za-z]{2,}/.test(advanced)) {
          found.push({
            kind: 'vocab',
            en: advanced,
            zh: `${zhLabel}（替换 ${basic}）`,
            phonetic: '',
            pos: '写作替换词',
            exampleEn: `${basic} → ${advanced}`,
            exampleZh: zhLabel,
            sourceTitle: blockTitle,
            url,
            tags: ['写作高分表达']
          })
        }
        continue
      }
      const tplMatch = line.match(/^\s*-\s*\*\*([^*]+?)\*\*[：:]\s*`([A-Z][^`]{18,})`/)
      if (tplMatch) {
        const zhLabel = cleanText(tplMatch[1])
        const enTpl = cleanText(tplMatch[2])
        if (zhLabel && enTpl) {
          found.push({
            kind: 'sentence',
            en: enTpl,
            zh: `${blockTitle} · ${zhLabel}`,
            phonetic: '',
            pos: '写作功能句',
            exampleEn: enTpl,
            exampleZh: zhLabel,
            sourceTitle: blockTitle,
            url,
            tags: ['写作高分表达']
          })
        }
      }
    }
  }

  // 3. Markdown 引用原句 + **一句话译文** 对照块（例如 sentences/sample.md）
  const quoteZhRegex = />\s*([A-Z][^>\n]{30,})\r?\n\s*\r?\n\*\*一句话译文\*\*[：:]\s*(.+)/g
  let qMatch
  while ((qMatch = quoteZhRegex.exec(stripped)) !== null) {
    const en = cleanText(qMatch[1])
    const zh = cleanText(qMatch[2])
    if (en && zh) {
      found.push({
        kind: 'sentence',
        en,
        zh,
        phonetic: '',
        pos: '长难句',
        exampleEn: en,
        exampleZh: zh,
        sourceTitle,
        url,
        tags: ['长难句拆解']
      })
    }
  }

  // 4. 页面 <script setup> 中的 xxxSource / xxxReference 翻译模板（例如 translation/cet6-sample.md）
  const scriptMatch = stripped.match(/<script\s+setup[^>]*>([\s\S]*?)<\/script>/)
  if (scriptMatch) {
    const scriptBody = scriptMatch[1]
    const sources = new Map()
    const refs = new Map()
    for (const m of scriptBody.matchAll(/const\s+([A-Za-z0-9_]+)Source\s*=\s*`([\s\S]*?)`/g)) {
      sources.set(m[1], cleanText(m[2]))
    }
    for (const m of scriptBody.matchAll(/const\s+([A-Za-z0-9_]+)Reference\s*=\s*`([\s\S]*?)`/g)) {
      refs.set(m[1], cleanText(m[2]))
    }
    for (const [prefix, src] of sources.entries()) {
      const refText = refs.get(prefix)
      if (!src || !refText) continue
      const srcIsEn = /^[A-Za-z]/.test(src)
      const en = srcIsEn ? src : refText
      const zh = srcIsEn ? refText : src
      found.push({
        kind: 'sentence',
        en,
        zh,
        phonetic: '',
        pos: srcIsEn ? '英译汉' : '汉译英',
        exampleEn: en,
        exampleZh: zh,
        sourceTitle,
        url,
        tags: ['真题样板']
      })
    }
  }

  return found
}

async function buildIndex() {
  const rawEntries = []

  // 1. 扫描 docs/ 下的词库 JSON 文件（多词书去重，保留每本词书标签与直达链接）
  const jsonFiles = await walkFiles(docsDir, ['.json'], false)
  let jsonCount = 0
  for (const file of jsonFiles) {
    const name = file.split(sep).pop() ?? ''
    if (IGNORED_JSON.has(name)) continue
    try {
      const parsed = JSON.parse(await readFile(file, 'utf8'))
      if (!Array.isArray(parsed)) continue
      const bookId = name.replace(/\.json$/i, '')
      const bookTag = BOOK_TAG_MAP[name] || bookId
      const isVocabDir = file.includes(`${sep}vocab${sep}`)
      const isLite = !LITE_EXCLUDED_BOOKS.has(name)
      let validIdx = 0
      for (const item of parsed) {
        if (!item || typeof item !== 'object') continue
        const en = cleanText(item.word || item.en)
        const pos = cleanText(item.pos)
        const rawZh = cleanText(item.zh || item.meaning)
        if (!en || !rawZh) continue
        const zh = stripLeadingPos(rawZh, pos)
        const unitNum = Math.floor(validIdx / 20) + 1
        validIdx += 1
        jsonCount += 1
        const targetUrl = isVocabDir
          ? `/vocab/card-drill?book=${encodeURIComponent(bookId)}&unit=${unitNum}`
          : '/vocab/card-drill'
        rawEntries.push({
          kind: 'vocab',
          en,
          zh,
          phonetic: cleanText(item.phonetic),
          pos,
          audio: cleanText(item.audio || item.audioUs || item.audioUk),
          sourceTitle: bookTag,
          url: targetUrl,
          _lite: isLite,
          tags: Array.isArray(item.tags) && item.tags.length
            ? item.tags.map(cleanText).filter((t) => Boolean(t) && t !== bookTag)
            : []
        })
      }
    } catch {
      // 忽略非词库格式 JSON
    }
  }

  // 2. 扫描 docs/.vitepress/theme/data/ 下的结构化学习数据
  const tsWords = await loadTsExport('words.ts', 'words')
  for (const w of tsWords) {
    if (!w?.word || !w?.meaning) continue
    rawEntries.push({
      kind: 'vocab',
      en: cleanText(w.word),
      zh: cleanText(w.meaning),
      phonetic: cleanText(w.phonetic),
      pos: cleanText(w.pos),
      exampleEn: cleanText(w.example),
      exampleZh: cleanText(w.exampleZh),
      audio: '',
      sourceTitle: w.level === 'cet6' ? '六级核心词表' : '考研核心词表',
      url: w.level === 'cet6' ? '/vocab/cet6' : '/vocab/kaoyan',
      tags: [w.level === 'cet6' ? '六级' : '考研', ...(Array.isArray(w.tags) ? w.tags : [])]
    })
  }

  const tsSentences = await loadTsExport('sentences.ts', 'sentences')
  for (const s of tsSentences) {
    if (!s?.en || !s?.zh) continue
    rawEntries.push({
      kind: 'sentence',
      en: cleanText(s.en),
      zh: cleanText(s.zh),
      phonetic: '',
      pos: s.level === 'cet6' ? '六级长难句' : '考研长难句',
      exampleEn: cleanText(s.en),
      exampleZh: cleanText(s.zh),
      audio: '',
      sourceTitle: cleanText(s.source || '长难句精读'),
      url: '/sentences/',
      tags: [s.level === 'cet6' ? '六级' : '考研', ...(Array.isArray(s.tags) ? s.tags : [])]
    })
  }

  const tsTranslations = await loadTsExport('translations.ts', 'translations')
  for (const t of tsTranslations) {
    if (!t?.source || !t?.reference) continue
    const isZhEn = t.direction === 'zh-en'
    const en = cleanText(isZhEn ? t.reference : t.source)
    const zh = cleanText(isZhEn ? t.source : t.reference)
    rawEntries.push({
      kind: 'sentence',
      en,
      zh,
      phonetic: '',
      pos: isZhEn ? '汉译英' : '英译汉',
      exampleEn: en,
      exampleZh: zh,
      audio: '',
      sourceTitle: `双向翻译训练 · ${t.level === 'cet6' ? '六级' : '考研'}`,
      url: '/translate/',
      tags: [t.level === 'cet6' ? '六级' : '考研', isZhEn ? '汉译英' : '英译汉']
    })
  }

  // 3. 扫描 docs/ 下所有前台 Markdown 笔记（提取双语对照块 + 索引笔记页面标题与小节）
  const mdFiles = await walkFiles(docsDir, ['.md'], true)
  let mdExtractedCount = 0
  let mdNotesCount = 0
  for (const file of mdFiles) {
    const fileName = file.split(sep).pop() ?? ''
    if (fileName === 'README.md') continue
    const url = toDocUrl(file)
    if (url === '/') continue
    const content = await readFile(file, 'utf8')
    const meta = extractPageMeta(content, fileName.replace(/\.md$/i, ''))
    const extracted = extractMarkdownBilingualBlocks(content, meta.title, url)
    mdExtractedCount += extracted.length
    rawEntries.push(...extracted)

    mdNotesCount += 1
    rawEntries.push({
      kind: 'note',
      en: meta.title,
      zh: meta.description || meta.headings.join(' · ') || meta.title,
      phonetic: '',
      pos: '笔记',
      exampleEn: meta.headings.join(' · '),
      exampleZh: meta.description,
      audio: '',
      sourceTitle: url,
      url,
      tags: [url.split('/')[1] || '文档']
    })
  }

  // 4. 兜底：若未扫描到任何词条，使用内置 20 条六级/考研高频词条
  if (rawEntries.length === 0) {
    rawEntries.push(...DEFAULT_FALLBACK_ENTRIES)
  }

  // 5. 去重合并（保留信息更完整的一条，合并 tags 与 lite 标记）
  const map = new Map()
  for (const entry of rawEntries) {
    const isLiteEntry = entry._lite !== undefined ? Boolean(entry._lite) : true
    const key = `${entry.kind}:${entry.en.toLowerCase()}`
    const existing = map.get(key)
    if (!existing) {
      map.set(key, {
        ...entry,
        _lite: isLiteEntry,
        tags: [...new Set((entry.tags ?? []).filter(Boolean))]
      })
      continue
    }
    map.set(key, {
      ...existing,
      _lite: Boolean(existing._lite || isLiteEntry),
      zh: existing.zh.length >= entry.zh.length ? existing.zh : entry.zh,
      phonetic: existing.phonetic || entry.phonetic,
      pos: existing.pos || entry.pos,
      exampleEn: existing.exampleEn || entry.exampleEn,
      exampleZh: existing.exampleZh || entry.exampleZh,
      audio: existing.audio || entry.audio,
      tags: [...new Set([...(existing.tags ?? []), ...(entry.tags ?? [])].filter(Boolean))]
    })
  }

  function encodeCompactPayload(items, extraStats = {}) {
    const KIND_CODE = { vocab: 0, sentence: 1, note: 2 }
    const urls = []
    const urlMap = new Map()
    const sources = []
    const sourceMap = new Map()
    const tags = []
    const tagMap = new Map()
    const poses = []
    const posMap = new Map()

    function intern(arr, idxMap, val) {
      if (!val) return -1
      let idx = idxMap.get(val)
      if (idx === undefined) {
        idx = arr.length
        arr.push(val)
        idxMap.set(val, idx)
      }
      return idx
    }

    let vocabTotal = 0
    let sentenceTotal = 0
    let noteTotal = 0

    // v2 紧凑字典 + 行数组格式：词汇行剥离大体积例句以将全量索引削减 ~50%，例句由 100 词分片按需懒加载
    // row = [kindCode, en, zh, urlIdx, srcIdx, tagIdxs?, posIdx?, phonetic?, exampleEn?, exampleZh?, audio?]
    const rows = items.map((item) => {
      const kindCode = KIND_CODE[item.kind] ?? 0
      if (kindCode === 0) vocabTotal += 1
      else if (kindCode === 1) sentenceTotal += 1
      else noteTotal += 1

      const urlIdx = intern(urls, urlMap, item.url || '/')
      const srcIdx = intern(sources, sourceMap, item.sourceTitle || '英语自习室')
      const tagIdxs = (item.tags ?? [])
        .slice(0, 4)
        .map((t) => intern(tags, tagMap, t))
        .filter((i) => i >= 0)
      const posIdx = intern(poses, posMap, item.pos || '')
      const phonetic = item.phonetic || ''
      const exampleEn =
        kindCode === 0 ? '' : item.exampleEn && item.exampleEn !== item.en ? item.exampleEn : ''
      const exampleZh =
        kindCode === 0 ? '' : item.exampleZh && item.exampleZh !== item.zh ? item.exampleZh : ''
      const audio = item.audio || ''

      const row = [
        kindCode,
        item.en,
        item.zh,
        urlIdx,
        srcIdx,
        tagIdxs,
        posIdx,
        phonetic,
        exampleEn,
        exampleZh,
        audio
      ]
      while (
        row.length > 5 &&
        (row[row.length - 1] === '' ||
          row[row.length - 1] === -1 ||
          (Array.isArray(row[row.length - 1]) && row[row.length - 1].length === 0))
      ) {
        row.pop()
      }
      return row
    })

    return {
      v: 2,
      generatedAt: new Date().toISOString(),
      stats: {
        total: rows.length,
        vocab: vocabTotal,
        sentence: sentenceTotal,
        note: noteTotal,
        ...extraStats
      },
      u: urls,
      s: sources,
      t: tags,
      p: poses,
      r: rows
    }
  }

  const mergedItems = Array.from(map.values())
  const liteItems = mergedItems.filter((item) => item._lite)

  const fullPayload = encodeCompactPayload(mergedItems, {
    sources: {
      jsonVocab: jsonCount,
      tsWords: tsWords.length,
      tsSentences: tsSentences.length,
      tsTranslations: tsTranslations.length,
      markdownBlocks: mdExtractedCount,
      markdownNotes: mdNotesCount
    }
  })

  const litePayload = encodeCompactPayload(liteItems, {
    fullTotal: mergedItems.length
  })

  await mkdir(dirname(outFile), { recursive: true })
  const fullJsonText = JSON.stringify(fullPayload)
  const liteJsonText = JSON.stringify(litePayload)
  await writeFile(outFile, fullJsonText, 'utf8')
  await writeFile(liteOutFile, liteJsonText, 'utf8')

  const fullKb = Math.round(Buffer.byteLength(fullJsonText, 'utf8') / 1024)
  const liteKb = Math.round(Buffer.byteLength(liteJsonText, 'utf8') / 1024)
  console.log(
    `[bilingual-index] 核心索引 ${litePayload.stats.total} 条（${liteKb} KB -> bilingual-lite.json）+ 全量索引 ${fullPayload.stats.total} 条（${fullKb} KB -> bilingual-index.json）`
  )
}

await buildIndex()
