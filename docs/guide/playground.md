---
title: 功能演练与使用指南
sidebarTitle: 功能演练与模板
description: 一站式体验并复制 english-study-hub 的自定义语法/词汇提示框、VocabCard、TranslationDrill、MediaViewer 与中英互搜模板。
order: 2
---

# 功能演练与使用指南

这一页集中演示本站的全部核心学习组件与排版语法。你后续新增六级或考研复习笔记时，可以直接复制每一节底部的 **Markdown 模板**，替换文案或本地路径即可生效，无需修改任何主题代码。

---

## 一、英文精读排版与自定义提示框

本站已内置衬线英文长文容器（`.en-passage`）以及两种专用 Markdown 提示框：`::: grammar` 与 `::: vocab`。

<div class="en-passage">
  <p>
    While <mark>sustainable</mark> innovation requires long-term investment, organizations that
    cultivate <span class="en-key">institutional resilience</span> are far better positioned to
    navigate economic uncertainty without <span class="en-trap">compromising</span> core standards.
  </p>
</div>

::: grammar 语法拆解 · 让步状语从句 + 定语从句
- **句首让步**：`While sustainable innovation requires long-term investment` 中，`While` 表示“尽管”，不译作“当……时候”。
- **主句骨架**：`organizations ... are far better positioned to navigate economic uncertainty`（组织更有能力应对经济不确定性）。
- **定语从句**：`that cultivate institutional resilience` 修饰 `organizations`，翻译时前置为“注重培养制度韧性的组织”。
:::

::: vocab 核心词汇 · 同源与高分搭配
- **sustainable** <span class="en-phonetic">/səˈsteɪnəbl/</span> `adj.` 可持续的 → `sustainable growth / development`
- **resilience** <span class="en-phonetic">/rɪˈzɪliəns/</span> `n.` 韧性；恢复力 → `institutional / supply chain resilience`
- **navigate** <span class="en-phonetic">/ˈnævɪɡeɪt/</span> `v.` 应对，驾驭（熟词僻义：除“导航”外，考研阅读常考“应对复杂局势”）
- **compromise** <span class="en-phonetic">/ˈkɒmprəmaɪz/</span> `v.` 妥协；损害 → `without compromising quality`（在不牺牲质量的前提下）
:::

### 复制模板

````markdown
::: grammar 语法拆解
- 在这里写主干提取、从句切分与翻译语序建议……
:::

::: vocab 核心词汇
- **resilience** `n.` 韧性；恢复力
:::
````

---

## 二、`<VocabCard>` 单词记忆与听写卡片

支持从 `docs/public/` 加载本地 JSON 词库或内联数组；支持**闪卡翻转**、**拼写默写**、**本地 MP3 优先降级英音/美音朗读**，以及 `localStorage` 持久化进度与「只看错题」筛选（掌握数据会自动同步到首页 Bento Grid 进度环）。

<VocabCard
  src="/vocab/cet6-core.json"
  title="功能演练 · 六级与考研核心词（本地 JSON）"
  storage-key="playground-demo"
/>

### 复制模板

```markdown
<!-- 方式 1：读取 docs/public/ 下的本地词库 JSON -->
<VocabCard
  src="/vocab/cet6-core.json"
  title="2026 六级高频词 Day 1"
  storage-key="cet6-day1"
/>

<!-- 方式 2：在笔记中直接传入内联数组（可选配置本地 audio 路径） -->
<VocabCard
  title="阅读随堂生词"
  storage-key="reading-u1"
  :items="[
    {
      word: 'alleviate',
      phonetic: '/əˈliːvieɪt/',
      pos: 'v.',
      meaning: '缓解；减轻',
      example: 'Flexible schedules help alleviate commuting stress.',
      exampleZh: '弹性工作时间有助于缓解通勤压力。',
      audio: '/audio/words/alleviate.mp3',
      tags: ['六级高频']
    }
  ]"
/>
```

---

## 三、`<TranslationDrill>` 六级 / 考研中英互译练习器

默认折叠参考译文；输入译文并点击 **提交对照** 后，分栏对比你的译文与参考译文，自动高亮核心得分词汇，并展开**高分句型解析**与**得分点提示**。

<TranslationDrill
  direction="zh-en"
  title="功能演练 · 六级汉译英与高分句型"
  storage-key="playground-translation"
  source="近年来，数字图书馆和在线开放课程的普及让优质教育资源更加触手可及。无论身处城市还是偏远地区，学习者都可以根据自身节奏安排学习，从而显著缩小了城乡之间的教育差距。"
  reference="In recent years, the widespread adoption of digital libraries and open online courses has made quality educational resources far more accessible. Whether living in urban centers or remote areas, learners can pace their studies according to their own schedules, thereby significantly narrowing the educational gap between urban and rural regions."
  :key-vocab="[
    'widespread adoption｜普及；广泛采用',
    'quality educational resources｜优质教育资源',
    'accessible｜触手可及的；易获取的',
    'remote areas｜偏远地区',
    'narrowing the educational gap｜缩小教育差距'
  ]"
  :sentence-patterns="[
    {
      pattern: 'Whether + 分词 / 介词短语 A or B, S + V',
      usage: '用于表达“无论处于 A 还是 B 情况”，比写完整的 Whether they live in ... 更紧凑高分。',
      example: 'Whether studying at home or commuting on the subway, you can review flashcards offline.'
    },
    {
      pattern: '..., thereby + doing sth.',
      usage: '现在分词结果状语，专治中文“从而导致/显著提升/缩小差距”类收尾句。',
      example: 'The new system automates sidebar updates, thereby saving hours of manual work.'
    }
  ]"
  :scoring-points="[
    '主语转换｜“……的普及让……”可用 the widespread adoption of ... has made ... 作无灵主语，更地道。',
    '固定搭配｜“缩小差距”固定用 narrow / bridge the gap，避免写成 make the gap smaller。'
  ]"
/>

### 复制模板

```markdown
<TranslationDrill
  direction="zh-en"
  title="CET-6 汉译英 · 题目名称"
  storage-key="unique-drill-id"
  source="在这里粘贴中文或英文原文……"
  reference="在这里粘贴参考译文……"
  :key-vocab="[
    'core phrase｜核心表达释义'
  ]"
  :sentence-patterns="[
    '句型结构模板｜用法说明与写作迁移建议'
  ]"
  :scoring-points="[
    '得分点标题｜具体避坑说明'
  ]"
/>
```

---

## 四、`<MediaViewer>` 真题 PDF 与吸底听力随身听

把 PDF 和 MP3 放到 `docs/public/pdfs/` 与 `docs/public/audio/` 后，用下面一行组件标签即可同时获得：桌面端 PDF 内嵌预览、移动端（iPhone Safari）全屏打开与页内嵌入双选项，以及支持 **`0.8x / 1.0x / 1.25x` 倍速 + `±5s` 跳转**的吸底随身听（自动留出底部安全距，不遮挡正文）。

<MediaViewer
  pdf-src="/pdfs/cet6/cet6-2025-12.pdf"
  pdf-title="功能演练 · 六级真题 PDF 讲义"
  audio-src="/audio/cet6/cet6-2025-12.mp3"
  audio-title="功能演练 · 六级真题听力 MP3"
  height="520px"
/>

### 复制模板

```markdown
<MediaViewer
  pdf-src="/pdfs/cet6/2025-12-cet6.pdf"
  pdf-title="2025 年 12 月六级真题"
  audio-src="/audio/cet6/2025-12-cet6.mp3"
  audio-title="2025 年 12 月六级听力"
  height="580px"
/>
```

---

## 五、全站中英双语速查台（`<BilingualSearch>`）

- 任意页面点击右上角 **`⇄ 中英互搜`**，或按桌面快捷键 **`Alt + S`** 即可呼出；
- 也可在任意专题页内嵌入大号搜索入口条：

<BilingualSearch inline />
