<script setup lang="ts">
import { computed, ref } from 'vue'
import { words, type WordLevel } from '../data/words'

const props = defineProps<{ level: WordLevel }>()

const keyword = ref('')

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
</script>

<template>
  <section class="word-table" aria-label="词表">
    <div class="word-table__bar">
      <label class="word-table__search">
        <span class="word-table__search-icon" aria-hidden="true">⌕</span>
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
              <strong>{{ word.word }}</strong>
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
  max-width: 360px;
  padding: 0 12px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 10px;
  background: var(--vp-c-bg);
  transition: border-color 0.2s;
}

.word-table__search:focus-within {
  border-color: var(--vp-c-brand-1);
}

.word-table__search-icon {
  color: var(--vp-c-text-3);
  font-size: 16px;
}

.word-table__search input {
  flex: 1;
  border: 0;
  outline: none;
  background: transparent;
  padding: 9px 0;
  font-size: 13.5px;
  color: var(--vp-c-text-1);
}

.word-table__count {
  font-size: 12.5px;
  color: var(--vp-c-text-3);
  white-space: nowrap;
}

.word-table__scroll {
  overflow-x: auto;
  border: 1px solid var(--vp-c-divider);
  border-radius: 14px;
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

td strong {
  display: block;
  font-size: 15px;
  color: var(--vp-c-text-1);
  font-family: Georgia, 'Times New Roman', serif;
}

.word-table__phonetic {
  display: block;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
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
</style>