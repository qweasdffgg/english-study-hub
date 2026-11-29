---
title: 六级真题样卷 · 听力示例
sidebarTitle: 真题样卷（听力与 PDF）
description: 六级资料馆的真题样卷模板：使用 MediaViewer 提供站内 PDF 预览/移动端全屏打开、吸底倍速听力播放器与折叠原文解析。
aside: false
---

# 六级真题样卷 · 听力示例

这一页演示一套完整的「**吸底倍速听力 → 边听边做 → 折叠对答案 → 在线预览 / 下载本地 PDF**」学习流。所有音频与 PDF 均通过全局 `<MediaViewer>` 组件加载自 `docs/public/`，纯本地直连，不依赖外部网盘。

::: tip 本地文件存放路径
| 文件类型 | 目标路径 |
| --- | --- |
| 听力音频（MP3） | `docs/public/audio/cet6/cet6-2025-12.mp3` |
| 试卷讲义（PDF） | `docs/public/pdfs/cet6/cet6-2025-12.pdf` |

放入同名文件后重新运行 `npm run docs:build`（或 `npm run dev`），下方播放器与 PDF 预览器会自动切换为「本地文件就绪」状态。
:::

## 听力与试卷资料

<MediaViewer
  pdf-src="/pdfs/cet6/cet6-2025-12.pdf"
  pdf-title="2025 年 12 月 · 六级真题样卷 PDF"
  audio-src="/audio/cet6/cet6-2025-12.mp3"
  audio-title="2025 年 12 月 · 六级听力样卷"
  height="580px"
/>

### 试卷信息

| 项目 | 内容 |
| --- | --- |
| 卷别 | 六级样卷（教学示例，非官方原卷） |
| 听力部分 | Section A 长对话 · Section B 听力篇章 · Section C 讲座 |
| 本页练习 | Section B 听力篇章 1 篇，共 3 题 |
| 建议用时 | 听力 25 分钟；本页 3 题约 5 分钟 |
| 做题方式 | 使用底部吸底播放器倍速听音频做题（支持 `0.8x / 1.0x / 1.25x` 与 `±5s`），再展开原文与解析 |

## Listening Comprehension

### Section B · 听力篇章

**Questions 1 to 3 are based on the passage you have just heard.**

**1. What change did the speaker introduce in the office?**

- A. Moving the weekly team meeting to Friday afternoon.
- B. Hiring a new assistant for the design team.
- C. Renovating the meeting room on the second floor.
- D. Extending the office hours on weekdays.

**2. Why did some employees initially worry about the change?**

- A. The meeting would last too long.
- B. The Friday meeting would be rushed.
- C. The new room would be too small.
- D. The manager would cancel the meeting.

**3. What happened after three months?**

- A. More people asked to work from home.
- B. The number of meetings doubled.
- C. Attendance rose and follow-up emails fell.
- D. The team stopped using a written plan.

<details>
<summary>点击展开听力原文与答案解析</summary>

#### 听力原文

<div class="en-passage">
  <p>
    Good morning, everyone. I'm here to talk about a small change that made a big difference in our
    office: moving the weekly team meeting from Monday morning to Friday afternoon. At first, some
    people worried that a Friday meeting would be <mark>rushed</mark>, because everyone would be
    thinking about the weekend. We decided to try it for three months anyway. The result surprised
    us. <span class="en-key">Attendance is up</span>, and the number of
    <span class="en-key">follow-up emails</span> has fallen by nearly a third. The reason is simple:
    people come to the meeting with a week of context, and they leave with a clear plan for Monday.
    We still keep the meeting to thirty minutes, and we still send a short written summary afterwards.
  </p>
</div>

#### 答案与解析

| 题号 | 答案 | 解析 |
| --- | --- | --- |
| 1 | A | 讲话者明确说把每周团队会议从周一上午改到周五下午。 |
| 2 | B | 员工最初担心周五开会会因为大家惦记周末而变得仓促。 |
| 3 | C | 三个月后，出勤率上升，后续邮件数量下降近三分之一。 |

#### 易错点

- **1 题的干扰项 C**：`renovating the meeting room` 在原文中没有出现，不要因为听到 `meeting room` 就选。
- **2 题的 rushed**：对应“仓促、赶时间”，不是“会议太长”。
- **3 题的因果**：`attendance is up` 与 `follow-up emails has fallen` 是同时发生的结果，选项 C 把两个结果合在一起。

</details>

## 做题建议

1. **先看题干，不先看选项**：在音频开始前快速圈出每道题的关键词，预测场景。
2. **听到转折词就记一笔**：`but`、`however`、`instead`、`the result` 后面往往是答案。
3. **巧用 ±5 秒与 0.8x 倍速精听**：第一遍用 `1.0x` 模考，复盘时点底部吸底播放器的 `-5s` 和 `0.8x` 反复磨连读和弱读。
4. **对完答案再查生词**：把没听出来的同义替换收录到词库 JSON 中定期默写。

## 继续练习

- [六级资料馆](/cet6/)：查看仓库中已经上传的真题 PDF 与听力音频。
- [六级备考路线](/cet6/plan)：12 周安排与 710 分分值结构。
- [单词闪卡与听写卡片](/vocab/card-drill)：用本地 JSON 词库练高频词听写。
- [中英互译实战练习](/translate/drill)：双栏对照练六级段落翻译。
