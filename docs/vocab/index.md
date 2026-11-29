---
title: 在线背单词
description: 六级与考研双词库，自测记忆、拼写跟打、自动发音和本地生词本。
aside: false
---

# 在线背单词

背单词不是把列表从头看到尾，而是**提取 → 反馈 → 再提取**。这个训练器把两个词库、两种背法和一本生词本放进同一个页面；所有记录只写进浏览器本地，不需要登录，也不会上传。

<VocabTrainer />

## 两种背法

### 自测记忆

默认只看得到单词和音标。先在心里说出中文，再点「显示释义」核对：

- 说对了，点 **认识（下一个）**，直接进入下一个词；
- 说不上来，点 **不认识（加入生词本）**，单词会自动收进生词本，然后继续。

### 拼写跟打

只显示中文释义和音标，你在输入框里敲英文。输入框会实时比对：拼对显示绿色，长度达到词长仍不匹配才标红。

1. 按 `Enter` 校验。拼对直接进入下一个；
2. 拼错会显示正确答案，并自动加入生词本；
3. 看过答案后再按一次 `Enter`，继续下一个。

## 生词本与导出

点顶部的 **只刷生词本**，可以在两个词库之间只复习标记过的词。生词本保存在浏览器的 `localStorage` 里；换设备、清缓存不会自动同步，所以页面底部提供了两个导出按钮：

- **Markdown**：适合放进笔记软件、GitHub 仓库或打印；
- **TXT**：每行一个词条，适合导入 Anki、欧路词典等工具。

::: tip 发音说明
发音使用浏览器原生的 Web Speech API（`window.speechSynthesis`），不依赖任何音频文件。切换单词时会自动朗读单词和例句，也可以在顶部关闭自动发音；点小喇叭则手动朗读当前词。设备没有英文语音包时，喇叭按钮会置灰。
:::

## 词库 JSON 结构

组件内部的 `VocabEntry` 使用下面这套字段，批量替换成开源词库时保持字段含义一致即可。内置示例词以学术与商务语境中的中性、正面词汇为主：

```json
[
  {
    "word": "sustainable",
    "phonetic": "/səˈsteɪnəbl/",
    "pos": "adj.",
    "meaning": "可持续的；能长期维持的",
    "example": "The company adopted a sustainable packaging strategy to reduce waste and lower costs.",
    "exampleCn": "公司采用了可持续的包装策略，以减少浪费并降低成本。"
  }
]
```

当前页面读取的是 `docs/.vitepress/theme/data/words.ts` 里的 48 个示例词。组件中的 `allEntries` 是唯一的适配层：它给每个词补上 `key` 和 `bank`，并把原来的 `exampleZh` 映射成 `exampleCn`。要换成自己的 JSON，只需要把 `allEntries` 的数据源替换掉，并保留 `key`、`bank` 两个派生字段即可：

```ts
const allEntries: DeckEntry[] = myJson.map((item) => ({
  key: `${item.level}:${item.word.toLowerCase()}`,
  bank: item.level, // 'cet6' 或 'kaoyan'
  ...item,
  exampleCn: item.exampleCn ?? item.exampleZh ?? ''
}))
```

这样两个 Tab、生词本、拼写校验和导出功能都不需要改。

## 继续练

- [单词闪卡与听写卡片（JSON 词库演示）](/vocab/card-drill)：基于 `<VocabCard>`，支持本地 JSON 词库、本地音频优先降级朗读与错题筛选。
- [六级核心词表](/vocab/cet6)：完整词表，含音标、例句和标签。
- [考研核心词表](/vocab/kaoyan)：阅读高频义与熟词僻义。
- [背词方法](/vocab/method)：间隔重复怎么排、一天 20 个词怎么落地。