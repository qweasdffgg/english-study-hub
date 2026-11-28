import { defineConfig } from 'vitepress'
import { sidebar } from './sidebar.generated.mts'

/**
 * 中文 + 英文混合分词：
 * - 英文/数字按词切分并小写；
 * - 中文按「单字 + 相邻双字」切分，兼顾召回与短词查询。
 * MiniSearch 默认分词会把整句中文当成一个词，这里必须替换。
 */
function tokenize(text: string): string[] {
  const tokens: string[] = []
  const normalized = text.toLowerCase()

  const latin = normalized.match(/[a-z0-9]+(?:['-][a-z0-9]+)*/g)
  if (latin) tokens.push(...latin)

  const cjkRuns = normalized.match(/[\u3400-\u4dbf\u4e00-\u9fff]+/g)
  if (cjkRuns) {
    for (const run of cjkRuns) {
      if (run.length === 1) {
        tokens.push(run)
        continue
      }
      for (let i = 0; i < run.length; i += 1) {
        tokens.push(run[i]!)
        if (i < run.length - 1) tokens.push(run.slice(i, i + 2))
      }
    }
  }

  return tokens
}

export default defineConfig({
  lang: 'zh-CN',
  title: '英语自习室',
  description:
    '全内置的个人英语学习站：在线背单词、长难句精读、双向翻译训练，以及六级与考研资料馆。所有内容与资料随站点本地部署。',

  cleanUrls: true,
  lastUpdated: true,
  srcExclude: ['**/README.md', '**/_*.md'],

  head: [
    ['link', { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' }],
    ['link', { rel: 'apple-touch-icon', href: '/favicon.svg' }],
    ['meta', { name: 'theme-color', content: '#2f5bd7' }],
    ['meta', { name: 'format-detection', content: 'telephone=no' }],
    ['meta', { property: 'og:type', content: 'website' }],
    ['meta', { property: 'og:title', content: '英语自习室' }],
    [
      'meta',
      {
        property: 'og:description',
        content: '背单词、长难句、双向翻译与六级/考研资料馆，全部内置在一个静态站点里。'
      }
    ]
  ],

  themeConfig: {
    logo: '/logo.svg',
    siteTitle: '英语自习室',

    nav: [
      { text: '首页', link: '/' },
      { text: '在线背单词', link: '/vocab/' },
      { text: '长难句库', link: '/sentences/' },
      { text: '双向翻译', link: '/translate/' },
      { text: '六级资料馆', link: '/cet6/' },
      { text: '考研资料馆', link: '/kaoyan/' }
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