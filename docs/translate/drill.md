---
title: 中英互译实战练习
sidebarTitle: 双栏互译实战
description: 使用 TranslationDrill 组件完成六级与考研中英互译：默认折叠参考译文，提交后双栏对照并自动高亮核心得分词汇。
aside: false
order: 1
---

# 中英互译实战练习

本页演示全局组件 `<TranslationDrill>` 的标准用法：默认折叠参考译文，输入译文并点击 **「提交对照」** 后，支持桌面端**左右双栏 / 上下对照**切换，并自动高亮参考译文与用户译文中的**核心得分词汇**、逐条展示得分点。

## 一、六级汉译英（CET-6 段落）

<TranslationDrill
  direction="zh-en"
  title="CET-6 汉译英 · 夜间经济与城市活力"
  storage-key="cet6-night-economy"
  source="近年来，中国的夜间经济蓬勃发展，成为拉动城市消费的新引擎。各地通过举办夜市、延长博物馆和书店的开放时间，为市民和游客提供了更加丰富的文化体验。这不仅创造了大量就业机会，也显著提升了城市的夜间活力。"
  reference="In recent years, China's night-time economy has flourished, becoming a new engine driving urban consumption. By hosting night markets and extending the opening hours of museums and bookstores, local authorities have provided residents and tourists with richer cultural experiences. This has not only created numerous job opportunities but also significantly enhanced the vitality of cities at night."
  :key-vocab="[
    'night-time economy｜夜间经济（也可写作 nighttime economy）',
    'flourished｜蓬勃发展（比 developed fast 更地道，也可用 boomed）',
    'urban consumption｜城市消费',
    'extending the opening hours｜延长开放时间',
    'not only ... but also ...｜不仅……而且……（注意前后动词时态一致）',
    'vitality｜活力（城市活力的核心高频词）'
  ]"
  :scoring-points="[
    '时态主线｜“近年来”引出从过去延续到现在的变化，主句优先使用现在完成时（has flourished / have provided / has created）。',
    '分词作状语｜“成为拉动城市消费的新引擎”可用现在分词 becoming a new engine driving ... 衔接，避免中文流水句。',
    '无主句补主语｜“各地通过……”建议补出 local authorities / cities across the country 作主语。',
    '动宾搭配｜“提升活力”用 enhance / boost the vitality，避免中式直译 improve the active。'
  ]"
/>

## 二、考研英语（一）英译汉长难句

下面的英文长难句同时演示全局 `.en-passage` 学术排版与 `<mark>` / `.en-key` 词汇高亮效果：

<div class="en-passage">
  <p>
    While <mark>automated</mark> tools can process vast amounts of information at remarkable speed,
    they still lack the <span class="en-key">contextual judgment</span> required to weigh competing
    ethical values when public policies affect diverse communities.
  </p>
</div>

<TranslationDrill
  direction="en-zh"
  title="考研英语（一）· 英译汉长难句"
  storage-key="kaoyan-automated-tools"
  source="While automated tools can process vast amounts of information at remarkable speed, they still lack the contextual judgment required to weigh competing ethical values when public policies affect diverse communities."
  reference="尽管自动化工具能够以惊人的速度处理海量信息，但当公共政策影响多元群体时，它们仍然缺乏权衡相互冲突的伦理价值所需的语境判断力。"
  :key-vocab="[
    '自动化工具｜automated tools',
    '海量信息｜vast amounts of information',
    '语境判断力｜contextual judgment（结合具体情境做出判断的能力）',
    '权衡｜weigh（此处非“称重”，意为“权衡利弊/价值”）',
    '相互冲突的伦理价值｜competing ethical values',
    '多元群体｜diverse communities'
  ]"
  :scoring-points="[
    'While 引导让步状语从句｜句首 While 表“尽管/虽然”，不要误译为“当……时候”。',
    '过去分词后置定语｜required to weigh ... 修饰 contextual judgment，中文宜前置为“……所需的语境判断力”。',
    '状语从句前置顺译｜句尾 when 从句在中文中提前到“但”字之后，句子会更符合汉语逻辑。'
  ]"
/>

## Markdown 调用方式

```markdown
<TranslationDrill
  direction="zh-en"
  title="CET-6 汉译英练习"
  storage-key="my-drill-01"
  source="原文段落……"
  reference="参考译文……"
  :key-vocab="['核心词块｜释义说明']"
  :scoring-points="['得分点｜具体提醒']"
/>
```
