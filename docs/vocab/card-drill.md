---
title: 单词闪卡与听写卡片
sidebarTitle: 闪卡与听写（JSON）
description: 使用 VocabCard 组件加载本地 public/ 下的 JSON 词库，支持闪卡翻转、拼写默写、本地音频优先降级 TTS 与错题筛选。
order: 4
---

# 单词闪卡与听写卡片

本页演示全局组件 `<VocabCard>` 的两种用法：从 `docs/public/vocab/` 加载**本地 JSON 词库**，以及在笔记中直接传入**内联重点词数组**。

- **双模式切换**：支持「闪卡翻转」与「拼写默写（隐藏单词、听音输入、逐字母纠错）」。
- **双层发音引擎**：若词条配置了 `audio` / `audioUs` / `audioUk` 本地音频，优先播放本地 MP3；未配置或文件缺失时自动无感降级到浏览器原生 `speechSynthesis`（支持一键切换美音 / 英音）。
- **本地记忆状态**：每个词的「已掌握 / 需复习」状态持久化保存在 `localStorage`，支持一键筛选**只看错题 / 生词**。

## 一、加载本地 JSON 词库

下面直接引用存放在 `docs/public/vocab/cet6-core.json` 的词库文件（纯静态本地加载，不依赖外部接口）：

<VocabCard
  src="/vocab/cet6-core.json"
  title="六级 & 考研核心词库（本地 JSON）"
  storage-key="cet6-core-demo"
/>

## 二、笔记内联小词卡

写精读笔记时，也可以直接传一小段内联单词数组，随文章复习：

<VocabCard
  title="精读随堂生词（内联示例）"
  storage-key="inline-reading-demo"
  :items="[
    {
      word: 'consensus',
      phonetic: '/kənˈsensəs/',
      pos: 'n.',
      meaning: '共识；一致意见',
      example: 'Scientists have reached a broad consensus on the urgency of climate adaptation.',
      exampleZh: '科学家们已就气候适应的紧迫性达成了广泛共识。',
      tags: ['阅读高频']
    },
    {
      word: 'deteriorate',
      phonetic: '/dɪˈtɪəriəreɪt/',
      pos: 'v.',
      meaning: '恶化；变坏',
      example: 'Air quality can deteriorate rapidly during winter temperature inversions.',
      exampleZh: '冬季逆温期间空气质量可能会迅速恶化。',
      tags: ['六级写作']
    },
    {
      word: 'paradox',
      phonetic: '/ˈpærədɒks/',
      pos: 'n.',
      meaning: '悖论；自相矛盾的现象',
      example: 'The paradox of choice suggests that too many options can reduce satisfaction.',
      exampleZh: '选择悖论指出，选项过多反而会降低满意度。',
      tags: ['考研高频']
    }
  ]"
/>

## Markdown 调用方式

```markdown
<!-- 方式 1：引用 docs/public/ 下的 JSON 文件 -->
<VocabCard
  src="/vocab/cet6-core.json"
  title="六级核心词"
  storage-key="cet6-core"
/>

<!-- 方式 2：内联数组（可选配置本地音频 audio / audioUs / audioUk） -->
<VocabCard
  title="阅读生词本"
  :items="[
    {
      word: 'sustainable',
      phonetic: '/səˈsteɪnəbl/',
      pos: 'adj.',
      meaning: '可持续的',
      example: 'Cities are investing in sustainable transit systems.',
      exampleZh: '城市正投资建设可持续交通系统。',
      audio: '/audio/words/sustainable.mp3'
    }
  ]"
/>
```
