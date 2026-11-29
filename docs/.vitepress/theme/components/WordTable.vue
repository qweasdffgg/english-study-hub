<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { words, type WordLevel } from '../data/words'

const props = defineProps<{ level: WordLevel }>()

const keyword = ref('')
const mounted = ref(false)
const speechSupported = ref(false)
const speakingWord = ref('')

const rows = computed(() => {
  const query = keyword.value.trim().toLowerCase()
  return words
    .filter((word) => word.level === props.level)
    .filter((word) => {
      if (!query) return true
      return (
        word.word.toLowerCase().includes(query) ||
        word.meaning.toLowerCase().includes(query) ||
        word.tags.some((tag) => tag.toLowerCase().includes(query))
      )
    })
})

function speakWord(text: string): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
  if (speakingWord.value === text) {
    window.speechSynthesis.cancel()
    speakingWord.value = ''
    return
  }
  window.speechSynthesis.cancel()
  const utter = new SpeechSynthesisUtterance(text)
  utter.lang = 'en-US'
  utter.rate = 0.92
  const voices = window.speechSynthesis.getVoices()
  const voice =
    voices.find((v) => v.lang.toLowerCase() === 'en-us') ??
    voices.find((v) => v.lang.toLowerCase().startsWith('en'))
  if (voice) utter.voice = voice
  speakingWord.value = text
  utter.onend = () => {
    speakingWord.value = ''
  }
  utter.onerror = () => {
    speakingWord.value = ''
  }
  window.speechSynthesis.speak(utter)
}

onMounted(() => {
  mounted.value = true
  speechSupported.value = 'speechSynthesis' in window
})

onBeforeUnmount(() => {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel()
  }
})
</script>

<template>
  <section class="word-table" aria-label="词表">
    <div class="word-table__bar">
      <label class="word-table__search">
        <svg class="word-table__search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" stroke-linecap="round" />
        </svg>
        <input v-model="keyword" type="search" placeholder="搜索单词、释义或标签…" />
      </label>
      <span class="word-table__count">{{ rows.length }} 条</span>
    </div>

    <div class="word-table__scroll">
      <table>
        <thead>
          <tr>
            <th scope="col">单词</th>
            <th scope="col">释义</th>
            <th scope="col">例句</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="word in rows" :key="word.id">
            <td>
              <div class="word-table__head">
                <strong>{{ word.word }}</strong>
                <button
                  v-if="mounted && speechSupported"
                  type="button"
                  class="word-table__speak"
                  :class="{ 'is-playing': speakingWord === word.word }"
                  :aria-label="`朗读 ${word.word}`"
                  @click="speakWord(word.word)"
                >
                  {{ speakingWord === word.word ? '⏹' : '🔊' }}
                </button>
              </div>
              <span class="word-table__phonetic">{{ word.phonetic }}</span>
              <span class="word-table__tags">
                <span v-for="tag in word.tags" :key="tag">{{ tag }}</span>
              </span>
            </td>
            <td>{{ word.meaning }}</td>
            <td>
              <span class="word-table__example">{{ word.example }}</span>
              <span class="word-table__example-zh">{{ word.exampleZh }}</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <p v-if="!rows.length" class="word-table__empty">没有匹配的词条，换个关键词试试。</p>
  </section>
</template>

<style scoped>
.word-table {
  margin: 20px 0;
}

.word-table__bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
}

.word-table__search {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1;
  max-width: 380px;
  min-height: 42px;
  padding: 0 12px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 10px;
  background: var(--study-surface-elevated);
  transition: border-color 0.2s;
}

.word-table__search:focus-within {
  border-color: var(--vp-c-brand-1);
}

.word-table__search-icon {
  width: 16px;
  height: 16px;
  color: var(--vp-c-text-3);
  flex: none;
}

.word-table__search input {
  flex: 1;
  min-width: 0;
  border: 0;
  outline: none;
  background: transparent;
  padding: 8px 0;
  font-size: 14px;
  color: var(--vp-c-text-1);
}

.word-table__count {
  font-size: 12.5px;
  color: var(--vp-c-text-3);
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

.word-table__scroll {
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
  border: 1px solid var(--vp-c-divider);
  border-radius: 14px;
  background: var(--study-surface-elevated);
}

table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13.5px;
  min-width: 720px;
}

thead th {
  text-align: left;
  padding: 12px 16px;
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-3);
  font-weight: 600;
  font-size: 12px;
  letter-spacing: 0.04em;
  border-bottom: 1px solid var(--vp-c-divider);
}

tbody td {
  padding: 13px 16px;
  border-bottom: 1px solid var(--vp-c-divider);
  vertical-align: top;
  color: var(--vp-c-text-2);
  line-height: 1.65;
}

tbody tr:last-child td {
  border-bottom: 0;
}

tbody tr:hover td {
  background: var(--vp-c-bg-soft);
}

.word-table__head {
  display: flex;
  align-items: center;
  gap: 8px;
}

td strong {
  font-size: 15.5px;
  color: var(--vp-c-text-1);
  font-family: var(--en-serif-font);
}

.word-table__speak {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 30px;
  min-height: 30px;
  padding: 0 6px;
  border-radius: 8px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-2);
  font-size: 12px;
  cursor: pointer;
}

.word-table__speak.is-playing {
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-soft);
}

.word-table__phonetic {
  display: block;
  font-family: var(--en-mono-font);
  font-size: 11.5px;
  color: var(--vp-c-text-3);
  margin-top: 2px;
}

.word-table__tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 6px;
}

.word-table__tags span {
  font-size: 10.5px;
  color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-soft);
  border-radius: 5px;
  padding: 1px 6px;
}

.word-table__example {
  display: block;
  font-family: var(--en-serif-font);
  color: var(--vp-c-text-1);
}

.word-table__example-zh {
  display: block;
  margin-top: 3px;
  font-size: 12.5px;
  color: var(--vp-c-text-3);
}

.word-table__empty {
  margin-top: 12px;
  color: var(--vp-c-text-3);
  font-size: 13px;
}

@media (max-width: 768px) {
  .word-table__search {
    max-width: none;
    min-height: 44px;
  }

  .word-table__search input {
    font-size: 16px;
  }

  .word-table__speak {
    min-width: 44px;
    min-height: 44px;
  }
}
</style>
