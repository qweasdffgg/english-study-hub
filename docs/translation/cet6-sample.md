---
title: 翻译自测示例
description: 用 TranslationDrill 完成一道六级汉译英段落题和一道考研英译汉长难句，提交后双栏对照译文并展开得分点解析。
aside: false
---

<script setup>
const cet6Source = `近年来，越来越多的中国城市开始建设“口袋公园”。这些小巧的绿地建在居民区附近，为人们提供了散步、锻炼和社交的场所。它们不仅改善了城市环境，也让社区生活更加丰富多彩。`

const cet6Hints = [
  { term: 'pocket parks', note: '口袋公园，近年城市治理话题里的固定说法' },
  { term: 'residential areas', note: '居民区；注意复数与介词 near' },
  { term: 'green spaces', note: '绿地，可数名词，泛指时用复数' },
  { term: 'not only ... but also ...', note: '不仅……而且……，连接两个并列谓语' },
  { term: 'socialize', note: '社交，动词；不要写成 social 或 society' },
  { term: 'colorful and diverse', note: '丰富多彩；避免逐字译成 more and more colorful' }
]

const cet6Traps = [
  {
    title: '“近年来”对应现在完成时',
    detail: '“开始建设”是从过去延续到现在的变化，用 have begun to build / have started building；不要一律用一般现在时。'
  },
  {
    title: '中文无主句要补出主语',
    detail: '“越来越多的中国城市”本身就是主语，英文直接用它开头即可，不要额外补 people 或 we。'
  },
  {
    title: '“建在居民区附近”不能直接套 build near',
    detail: '这里修饰“绿地”，用过去分词 located near residential areas，或定语从句 which are located near...；build 的主语会变成城市，逻辑不对。'
  },
  {
    title: 'not only ... but also ... 前后要对称',
    detail: '两个并列谓语都用一般现在时：not only improve ... but also make ...。主语相同、not only 不在句首时不需要倒装。'
  },
  {
    title: '“丰富多彩”避免中式直译',
    detail: 'more and more colorful 是“越来越 colorful”，不是“丰富多彩”。可用 colorful and diverse，或更简洁的 vibrant。'
  },
  {
    title: '泛指与特指',
    detail: 'pocket parks 泛指一类事物，用复数零冠词；the urban environment 是特指的城市环境，需要 the。'
  }
]

const cet6Reference = `In recent years, more and more Chinese cities have begun to build pocket parks. These small green spaces, located near residential areas, provide places for people to take walks, exercise and socialize. They not only improve the urban environment but also make community life more colorful and diverse.`

const kaoyanSource = `What makes the debate over remote work particularly instructive is not merely that it has reshaped where people do their jobs, but that it has forced organizations to reconsider how trust, autonomy and accountability are balanced in a setting where supervision is less visible.`

const kaoyanHints = [
  { term: 'instructive', note: '有启发性的；不是“有教育意义的”这种生硬直译' },
  { term: 'reshape', note: '重塑，重新塑造' },
  { term: 'autonomy', note: '自主权；组织管理语境中的常用词' },
  { term: 'accountability', note: '问责制；比泛泛的 responsibility 更准确' },
  { term: 'supervision', note: '监督；less visible 指“不那么显性/可见”' }
]

const kaoyanTraps = [
  {
    title: 'What 主语从句 + is 表语',
    detail: 'What makes ... instructive 是主语从句，is 后面是表语。中文可处理成“……之所以……，在于……”，不要逐字译成“什么使得……是……”。'
  },
  {
    title: 'not merely that ... but that ... 两个表语从句',
    detail: 'not merely ... but ... 连接两个 that 引导的表语从句，第二个 that 不能省。中文用“不仅在于……更在于……”承接。'
  },
  {
    title: 'how 宾语从句里的被动',
    detail: 'how trust, autonomy and accountability are balanced 作 reconsider 的宾语。中文不必保留被动，可译为“应如何平衡”，更自然。'
  },
  {
    title: 'where 定语从句修饰 setting',
    detail: 'in a setting where supervision is less visible 中，where 从句修饰 setting。中文习惯把定语前置：“在监督不那么显性的环境中”。'
  },
  {
    title: 'debate over 不是“在……之上辩论”',
    detail: 'debate over / about sth 表示“关于某事的争论”。over 在这里不表示方位。'
  },
  {
    title: 'accountability 的语境义',
    detail: '在组织管理语境中译为“问责制”，与 trust（信任）、autonomy（自主权）构成一组管理概念，比“责任”更贴切。'
  }
]

const kaoyanReference = `远程办公之争之所以尤其具有启发性，不仅在于它重塑了人们的工作地点，更在于它迫使各类组织重新思考：在监督不那么显性的环境中，信任、自主权与问责制应如何平衡。`
</script>

# 翻译自测示例

这一页是 `TranslationDrill` 组件的完整教学示例：一道六级汉译英段落题，一道考研英译汉长难句。先在输入框里完整写出译文（卡壳时可点关键词提示），再按 `Ctrl / ⌘ + Enter` 或点击 **提交对照**；组件会展开左右双栏对照、高亮核心词命中情况与得分点解析。

::: info 题目说明
下面两题按六级段落翻译、考研英语（一）英译汉的常考题材与句法密度编写，属于教学示例，不是官方原卷。引用真实真题时，请按「年份 + 题型 + 来源」标注后替换原文与译文。
:::

## 一、六级汉译英段落

<TranslationDrill
  direction="zh-en"
  title="CET-6 · 汉译英段落"
  storage-key="sample-cet6"
  :source="cet6Source"
  :key-vocab="cet6Hints"
  :scoring-points="cet6Traps"
  :reference="cet6Reference"
/>

### 提交后怎么自评

1. **主语是否补齐**：中文的“开始建设”没有明说主语，英文有没有让 `Chinese cities` 真正作主语？
2. **时态是否一致**：“近年来”的变化用现在完成时，后文描述现状用一般现在时，两者有没有混用？
3. **并列是否对称**：`not only ... but also ...` 两边是否都是动词短语，时态和形式是否一致？
4. **修饰是否挂对**：“建在居民区附近”修饰的是绿地，不是城市；分词或定语从句有没有指错对象？

## 二、考研英译汉长难句

<TranslationDrill
  direction="en-zh"
  title="考研英语（一）· 英译汉长难句"
  storage-key="sample-kaoyan"
  :source="kaoyanSource"
  :key-vocab="kaoyanHints"
  :scoring-points="kaoyanTraps"
  :reference="kaoyanReference"
/>

### 提交后怎么自评

1. **两个 that 是否都译出**：`not merely that ... but that ...` 的第二层递进有没有丢？
2. **where 从句放在哪**：中文有没有把“监督不那么显性”放到“环境”前面，而不是硬跟在句尾？
3. **被动是否处理自然**：`are balanced` 译成“应如何平衡”比“被平衡”更像中文。
4. **术语是否贴切**：`accountability` 在管理语境里是“问责制”，不是泛泛的“责任”。

## 组件 Props

| 参数 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `direction` | `'zh-en' \| 'en-zh'` | 否 | `zh-en` 为汉译英（默认），`en-zh` 为英译汉 |
| `source` | `string` | 是 | 原题文本；换行会保留 |
| `reference` | `string` | 是 | 高分参考译文 |
| `keyVocab` | `Array<string \| { term, meaning?, note? }>` | 否 | 关键词块；字符串写法用「｜」分隔，如 `"pocket parks｜口袋公园"` |
| `scoringPoints` | `Array<string \| { title, detail? }>` | 否 | 得分点与语法排雷；字符串写法用「｜」分隔 |
| `sentencePatterns` | `Array<string \| { pattern, usage?, example? }>` | 否 | 高分句型结构解析 |
| `storageKey` | `string` | 否 | 可选草稿本地存储键 |
| `title` | `string` | 否 | 题目标题，显示在方向标签旁 |

组件只在浏览器端做本地文本对比与草稿保存，不会上传译文，也不需要任何后端服务。

## 新增一题的写法

在页面顶部的 `<script setup>` 中准备原题、提示、得分点和参考译文，然后在正文里调用全局注册的 `<TranslationDrill>`：

```vue
<TranslationDrill
  direction="en-zh"
  title="考研英语（一）· 英译汉"
  storage-key="my-kaoyan-01"
  :source="source"
  :key-vocab="hints"
  :scoring-points="traps"
  :reference="reference"
/>
```

::: tip 排版建议
一道题只放一个组件实例。题目较长时，把「原题」放在组件上方会重复；组件的 `title` 已经足够说明题型，正文只需要写清练习目标和自评要点。
:::

## 继续练习

- [双向翻译训练台](/translate/)：内置 12 条短句，适合限时热身。
- [拆句四步法](/sentences/method)：先练主干提取，再回来做整段翻译。
- [长难句拆解示例](/sentences/sample)：看一条长难句如何按「主干 → 修饰 → 词义 → 译文」展开。