import { defineConfig } from 'vitepress'
import { sidebar } from './sidebar.generated.mts'

/**
 * 中文 + 英文混合分词器（必须保持函数体完全自包含，以便 VitePress 序列化到客户端）：
 * - 英文/数字：按词切分，并同步拆出连字符/撇号复合词的子词，配合 MiniSearch prefix 实现前缀匹配；
 * - 中文：优先使用浏览器/Node 原生 Intl.Segmenter('zh-CN', { granularity: 'word' }) 智能分词，
 *   并保留单字 + 相邻双字降级切分，兼顾精准词汇命中与模糊子串召回。
 */
function tokenize(text: string): string[] {
  const tokenSet = new Set<string>()
  const normalized = text.toLowerCase()

  const latin = normalized.match(/[a-z0-9]+(?:['’-][a-z0-9]+)*/g)
  if (latin) {
    for (const word of latin) {
      tokenSet.add(word)
      if (word.includes('-') || word.includes("'") || word.includes('’')) {
        for (const part of word.split(/['’-]+/)) {
          if (part) tokenSet.add(part)
        }
      }
    }
  }

  const cjkRuns = normalized.match(/[\u3400-\u4dbf\u4e00-\u9fff]+/g)
  if (cjkRuns) {
    const g = globalThis as { __vpZhWordSegmenter?: Intl.Segmenter }
    let segmenter: Intl.Segmenter | undefined = g.__vpZhWordSegmenter
    if (!segmenter && typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
      segmenter = new Intl.Segmenter('zh-CN', { granularity: 'word' })
      g.__vpZhWordSegmenter = segmenter
    }

    for (const run of cjkRuns) {
      if (segmenter) {
        for (const seg of segmenter.segment(run)) {
          if (seg.isWordLike && seg.segment) {
            tokenSet.add(seg.segment)
          }
        }
      }

      if (run.length === 1) {
        tokenSet.add(run)
        continue
      }

      for (let i = 0; i < run.length; i += 1) {
        tokenSet.add(run[i]!)
        if (i < run.length - 1) tokenSet.add(run.slice(i, i + 2))
      }
    }
  }

  return Array.from(tokenSet)
}

/**
 * 注册自定义 Markdown 容器（零第三方依赖），支持：
 *   ::: grammar 语法拆解
 *   ::: vocab 核心词汇
 */
function registerCustomContainer(
  md: any,
  name: string,
  defaultTitle: string
): void {
  const minMarkers = 3

  md.block.ruler.before(
    'fence',
    `container_${name}`,
    (state: any, startLine: number, endLine: number, silent: boolean) => {
      let pos = state.bMarks[startLine] + state.tShift[startLine]
      let max = state.eMarks[startLine]
      if (state.src.charCodeAt(pos) !== 0x3a) return false

      let next = pos
      while (next < max && state.src.charCodeAt(next) === 0x3a) next += 1
      const markerCount = next - pos
      if (markerCount < minMarkers) return false

      const params = state.src.slice(next, max).trim()
      const match = params.match(new RegExp(`^${name}(?:\\s+(.*))?$`))
      if (!match) return false
      if (silent) return true

      let nextLine = startLine
      let autoClosed = false
      while (nextLine + 1 < endLine) {
        nextLine += 1
        pos = state.bMarks[nextLine] + state.tShift[nextLine]
        max = state.eMarks[nextLine]
        if (pos < max && state.sCount[nextLine] < state.blkIndent) break
        if (state.src.charCodeAt(pos) !== 0x3a) continue
        if (state.sCount[nextLine] - state.blkIndent >= 4) continue

        let closeEnd = pos
        while (closeEnd < max && state.src.charCodeAt(closeEnd) === 0x3a) closeEnd += 1
        if (closeEnd - pos < markerCount) continue
        if (state.src.slice(closeEnd, max).trim() !== '') continue
        autoClosed = true
        break
      }

      const oldParent = state.parentType
      const oldLineMax = state.lineMax
      state.parentType = 'container'
      state.lineMax = nextLine

      const openToken = state.push(`container_${name}_open`, 'div', 1)
      openToken.markup = ':'.repeat(markerCount)
      openToken.block = true
      openToken.info = (match[1] ?? '').trim() || defaultTitle
      openToken.map = [startLine, nextLine]

      state.md.block.tokenize(state, startLine + 1, nextLine)

      const closeToken = state.push(`container_${name}_close`, 'div', -1)
      closeToken.markup = ':'.repeat(markerCount)
      closeToken.block = true

      state.parentType = oldParent
      state.lineMax = oldLineMax
      state.line = nextLine + (autoClosed ? 1 : 0)
      return true
    }
  )

  md.renderer.rules[`container_${name}_open`] = (tokens: any[], idx: number) => {
    const title = md.utils.escapeHtml(tokens[idx].info || defaultTitle)
    return `<div class="custom-block ${name}"><p class="custom-block-title">${title}</p>\n`
  }
  md.renderer.rules[`container_${name}_close`] = () => '</div>\n'
}

export default defineConfig({
  lang: 'zh-CN',
  title: '英语自习室',
  description:
    '全内置的个人英语学习站：在线背单词、长难句精读、双向翻译训练，以及六级与考研资料馆。所有内容与资料随站点本地部署。',

  cleanUrls: true,
  lastUpdated: true,
  srcExclude: ['**/README.md', '**/_*.md'],

  markdown: {
    config(md) {
      registerCustomContainer(md, 'grammar', '语法拆解')
      registerCustomContainer(md, 'vocab', '核心词汇')
    }
  },

  head: [
    ['link', { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' }],
    ['link', { rel: 'apple-touch-icon', sizes: '180x180', href: '/apple-touch-icon.png' }],
    ['link', { rel: 'manifest', href: '/manifest.webmanifest' }],
    ['meta', { name: 'theme-color', media: '(prefers-color-scheme: light)', content: '#1e40af' }],
    ['meta', { name: 'theme-color', media: '(prefers-color-scheme: dark)', content: '#0b1120' }],
    ['meta', { name: 'apple-mobile-web-app-capable', content: 'yes' }],
    ['meta', { name: 'apple-mobile-web-app-status-bar-style', content: 'black-translucent' }],
    ['meta', { name: 'apple-mobile-web-app-title', content: '英语自习室' }],
    ['meta', { name: 'format-detection', content: 'telephone=no' }],
    ['meta', { property: 'og:type', content: 'website' }],
    ['meta', { property: 'og:title', content: '英语自习室' }],
    [
      'meta',
      {
        property: 'og:description',
        content: '背单词、长难句、双向翻译、写作训练与六级/考研资料馆，全部内置在一个纯静态站点里。'
      }
    ]
  ],

  themeConfig: {
    logo: '/logo.svg',
    siteTitle: '英语自习室',

    nav: [
      { text: '首页', link: '/' },
      { text: '背单词', link: '/vocab/' },
      { text: '长难句', link: '/sentences/' },
      { text: '双向翻译', link: '/translate/' },
      { text: '写作训练', link: '/writing/' },
      { text: '六级', link: '/cet6/' },
      { text: '考研', link: '/kaoyan/' }
    ],

    sidebar,

    search: {
      provider: 'local',
      options: {
        detailedView: true,
        miniSearch: {
          options: {
            tokenize,
            processTerm: (term: string) => term.toLowerCase()
          },
          searchOptions: {
            fuzzy: 0.2,
            prefix: true,
            boost: { title: 4, text: 2, titles: 1 }
          }
        },
        translations: {
          button: {
            buttonText: '搜索文档',
            buttonAriaLabel: '搜索文档'
          },
          modal: {
            displayDetails: '展开详情',
            resetButtonTitle: '清除查询条件',
            noResultsText: '没有找到相关结果',
            footer: {
              selectText: '选择',
              navigateText: '切换',
              closeText: '关闭'
            }
          }
        }
      }
    },

    outline: {
      level: [2, 3],
      label: '本页目录'
    },

    docFooter: {
      prev: '上一篇',
      next: '下一篇'
    },

    lastUpdated: {
      text: '最后更新',
      formatOptions: {
        dateStyle: 'medium'
      }
    },

    returnToTopLabel: '回到顶部',
    sidebarMenuLabel: '目录',
    darkModeSwitchLabel: '主题',
    lightModeSwitchTitle: '切换到浅色模式',
    darkModeSwitchTitle: '切换到深色模式',
    langMenuLabel: '切换语言',
    externalLinkIcon: true,

    footer: {
      message: '单词、长难句与译文均为备考练习素材，真题以官方出版物为准。',
      copyright: `© ${new Date().getFullYear()} 英语自习室 · 纯静态 · 全本地`
    }
  }
})