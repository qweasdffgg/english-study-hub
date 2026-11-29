---
title: 考研真题套卷总览（英语一 / 英语二）
sidebarTitle: 套卷使用说明
description: 考研英语（一）与英语（二）历年真题 PDF 自动归档索引与使用指南。
aside: false
order: 0
---

# 考研真题套卷（英语一 / 英语二）

本目录收录通过 `scripts/sync-exam-papers.mjs` 自动归档的本地考研真题套卷，均存放于 `docs/public/materials/kaoyan/papers/` 且单文件严格小于 25 MB，支持桌面端直接内嵌阅读、移动端一键全屏打开。

## 已自动归档套卷

- **英语（一）**：[2020 英语（一）真题](/kaoyan/papers/2020-kaoyan-en1) · [2019 英语（一）真题](/kaoyan/papers/2019-kaoyan-en1)
- **英语（二）**：[2019 英语（二）真题](/kaoyan/papers/2019-kaoyan-en2) · [2018 英语（二）真题](/kaoyan/papers/2018-kaoyan-en2) · [2017 英语（二）真题](/kaoyan/papers/2017-kaoyan-en2) · [2016 英语（二）真题](/kaoyan/papers/2016-kaoyan-en2) · [2015 英语（二）真题](/kaoyan/papers/2015-kaoyan-en2)

## 追加 2021–2025 年本地真题

只需将你的真题 PDF 按统一命名放入 `docs/public/materials/kaoyan/papers/`（例如 `2024-kaoyan-en1.pdf`、`2025-kaoyan-en2.pdf`），执行 `npm run docs:build`（或 `npm run papers:sync`），侧边栏与本目录会自动生成对应的真题阅读页并挂载 `<MediaViewer>`。
