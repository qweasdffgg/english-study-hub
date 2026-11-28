import { h } from 'vue'
import type { Theme } from 'vitepress'
import DefaultTheme from 'vitepress/theme'
import './custom.css'

import BentoHomeDashboard from './components/BentoHomeDashboard.vue'
import BilingualSearch from './components/BilingualSearch.vue'
import BiTranslate from './components/BiTranslate.vue'
import ExamCountdown from './components/ExamCountdown.vue'
import HomeDashboard from './components/HomeDashboard.vue'
import MediaViewer from './components/MediaViewer.vue'
import ProgressBackup from './components/ProgressBackup.vue'
import ResourceExplorer from './components/ResourceExplorer.vue'
import SentenceDeck from './components/SentenceDeck.vue'
import TranslationDrill from './components/TranslationDrill.vue'
import TranslationPractice from './components/TranslationPractice.vue'
import VocabCard from './components/VocabCard.vue'
import VocabTrainer from './components/VocabTrainer.vue'
import WordFlashcards from './components/WordFlashcards.vue'
import WordTable from './components/WordTable.vue'

export default {
  extends: DefaultTheme,
  Layout() {
    return h(DefaultTheme.Layout, null, {
      'nav-bar-content-after': () => h(BilingualSearch)
    })
  },
  enhanceApp({ app }) {
    app.component('BentoHomeDashboard', BentoHomeDashboard)
    app.component('HomeDashboard', HomeDashboard)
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
  }
} satisfies Theme