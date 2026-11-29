import { defineConfig } from 'vitepress'
import { sidebar } from './sidebar.generated.mts'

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
  description: '极简纯静态个人英语备考站：背单词、翻译、六级与考研资料。',

  cleanUrls: true,
  lastUpdated: false,
  srcExclude: ['**/README.md', '**/_*.md', '**/_archive/**'],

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
    ['meta', { name: 'theme-color', media: '(prefers-color-scheme: light)', content: '#fafbfd' }],
    ['meta', { name: 'theme-color', media: '(prefers-color-scheme: dark)', content: '#0b1120' }],
    ['meta', { name: 'apple-mobile-web-app-capable', content: 'yes' }],
    ['meta', { name: 'apple-mobile-web-app-status-bar-style', content: 'black-translucent' }],
    ['meta', { name: 'apple-mobile-web-app-title', content: '英语自习室' }],
    ['meta', { name: 'format-detection', content: 'telephone=no' }]
  ],

  themeConfig: {
    logo: '/logo.svg',
    siteTitle: '英语自习室',

    nav: [
      { text: '背单词', link: '/vocab/card-drill' },
      { text: '翻译', link: '/translate/drill' },
      { text: '六级', link: '/cet6/' },
      { text: '考研', link: '/kaoyan/' }
    ],

    sidebar,

    outline: {
      level: [2, 3],
      label: '本页目录'
    },

    docFooter: {
      prev: false,
      next: false
    },

    returnToTopLabel: '回到顶部',
    sidebarMenuLabel: '目录',
    darkModeSwitchLabel: '主题',
    lightModeSwitchTitle: '切换到浅色模式',
    darkModeSwitchTitle: '切换到深色模式',
    langMenuLabel: '切换语言',
    externalLinkIcon: false
  }
})
