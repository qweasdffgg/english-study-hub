import { h } from 'vue'
import { withBase, type Theme } from 'vitepress'
import DefaultTheme from 'vitepress/theme'
import './custom.css'

import BilingualSearch from './components/BilingualSearch.vue'
import BiTranslate from './components/BiTranslate.vue'
import ExamCountdown from './components/ExamCountdown.vue'
import MediaViewer from './components/MediaViewer.vue'
import MinimalLauncher from './components/MinimalLauncher.vue'
import ProgressBackup from './components/ProgressBackup.vue'
import ResourceExplorer from './components/ResourceExplorer.vue'
import SentenceDeck from './components/SentenceDeck.vue'
import TranslationDrill from './components/TranslationDrill.vue'
import TranslationPractice from './components/TranslationPractice.vue'
import VocabCard from './components/VocabCard.vue'
import VocabTrainer from './components/VocabTrainer.vue'
import WordFlashcards from './components/WordFlashcards.vue'
import WordTable from './components/WordTable.vue'
import WritingDrill from './components/WritingDrill.vue'

export default {
  extends: DefaultTheme,
  Layout() {
    return h(DefaultTheme.Layout, null, {
      'nav-bar-content-after': () => h(BilingualSearch)
    })
  },
  enhanceApp({ app }) {
    app.component('MinimalLauncher', MinimalLauncher)
    app.component('ExamCountdown', ExamCountdown)
    app.component('WordFlashcards', WordFlashcards)
    app.component('WordTable', WordTable)
    app.component('SentenceDeck', SentenceDeck)
    app.component('TranslationPractice', TranslationPractice)
    app.component('TranslationDrill', TranslationDrill)
    app.component('VocabTrainer', VocabTrainer)
    app.component('VocabCard', VocabCard)
    app.component('MediaViewer', MediaViewer)
    app.component('BilingualSearch', BilingualSearch)
    app.component('BiTranslate', BiTranslate)
    app.component('ResourceExplorer', ResourceExplorer)
    app.component('ProgressBackup', ProgressBackup)
    app.component('WritingDrill', WritingDrill)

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
