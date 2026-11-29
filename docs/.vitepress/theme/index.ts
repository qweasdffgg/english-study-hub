import { defineAsyncComponent, h } from 'vue'
import { withBase, type Theme } from 'vitepress'
import DefaultTheme from 'vitepress/theme'
import './custom.css'

import BilingualSearch from './components/BilingualSearch.vue'
import MinimalLauncher from './components/MinimalLauncher.vue'

export default {
  extends: DefaultTheme,
  Layout() {
    return h(DefaultTheme.Layout, null, {
      'nav-bar-content-after': () => h(BilingualSearch)
    })
  },
  enhanceApp({ app }) {
    app.component('MinimalLauncher', MinimalLauncher)
    app.component('BilingualSearch', BilingualSearch)
    app.component(
      'VocabCard',
      defineAsyncComponent(() => import('./components/VocabCard.vue'))
    )
    app.component(
      'TranslationDrill',
      defineAsyncComponent(() => import('./components/TranslationDrill.vue'))
    )
    app.component(
      'BiTranslate',
      defineAsyncComponent(() => import('./components/BiTranslate.vue'))
    )
    app.component(
      'WritingDrill',
      defineAsyncComponent(() => import('./components/WritingDrill.vue'))
    )
    app.component(
      'MediaViewer',
      defineAsyncComponent(() => import('./components/MediaViewer.vue'))
    )
    app.component(
      'ResourceExplorer',
      defineAsyncComponent(() => import('./components/ResourceExplorer.vue'))
    )
    app.component(
      'SentenceDeck',
      defineAsyncComponent(() => import('./components/SentenceDeck.vue'))
    )
    app.component(
      'WordTable',
      defineAsyncComponent(() => import('./components/WordTable.vue'))
    )
    app.component(
      'ProgressBackup',
      defineAsyncComponent(() => import('./components/ProgressBackup.vue'))
    )

    // 生产环境客户端注册离线 Service Worker（SSR 安全，主动触发更新以便 iOS Safari 及时切换新 SW）
    if (typeof window !== 'undefined' && 'serviceWorker' in navigator && import.meta.env.PROD) {
      window.addEventListener('load', () => {
        navigator.serviceWorker
          .register(withBase('/sw.js'))
          .then((reg) => {
            reg.update().catch(() => undefined)
          })
          .catch(() => {
            /* 注册失败时静默降级为常规在线访问 */
          })
      })
    }
  }
} satisfies Theme
