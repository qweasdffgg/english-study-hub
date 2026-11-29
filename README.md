# 英语自习室 · English Study Hub

一个**全内置**的个人英语学习与六级 / 考研资料站：背单词、长难句精读、双向翻译训练、真题资料馆，全部内容随仓库本地存放，不依赖任何第三方网盘。

- 框架：VitePress 1.6 + Vue 3（`<script setup>`）
- 输出：纯静态站点，可直接部署到 Cloudflare Pages
- 搜索：全站中英互搜（`bilingual-index.json` v2 紧凑索引 + `Intl.Segmenter` 中文分词）
- 数据：5 本分片词书（14,591 词，200 词按需分片）+ TypeScript 结构化长难句、译文与考试日期，无需后台与数据库

## 快速开始

需要 Node.js 18.18+（推荐 22）。

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # 扫描 + 校验 + 类型检查，输出到 docs/.vitepress/dist
npm run preview    # 预览构建产物
```

`dev` 与 `build` 之前会自动运行 `npm run assets`，扫描 `docs/public/pdfs`、`docs/public/audio`，并校验四类数据的必填字段、枚举与全局唯一 `id`；`build` 还会运行 TypeScript 类型检查。任何一项失败都会终止构建。

## 目录

```text
docs/
├─ .vitepress/
│  ├─ config.mts                  # 导航、侧边栏、本地搜索
│  └─ theme/
│     ├─ index.ts                 # 全局组件注册
│     ├─ components/              # 词卡 / 句卡 / 翻译台 / 资料清单 / 倒计时
│     ├─ data/                    # words / sentences / translations / exams
│     ├─ styles/custom.css        # 品牌色与全局样式
│     └─ utils/                   # localStorage、diff
├─ vocab/ sentences/ translate/   # 三个训练模块
├─ cet6/ kaoyan/                  # 两个资料馆
├─ guide/                         # 使用指南 / 维护与部署
└─ public/
   ├─ audio/{cet6,kaoyan}/        # 听力 MP3
   ├─ pdfs/{cet6,kaoyan}/         # 真题 PDF
   ├─ logo.svg  favicon.svg  _headers
   └─ README.md 说明文件
tsconfig.data.json                 # 四类数据的类型检查配置
scripts/
├─ scan-assets.mjs                 # 构建前扫描资料目录
└─ validate-data.mjs               # 校验字段、枚举与唯一 id
```

## 内容维护

| 想做的事 | 改哪里 |
| --- | --- |
| 加单词书 | 放入 `docs/public/vocab/<词书名>.json`，或 `npm run vocab:csv -- 词表.csv 词书名` |
| 加长难句 | `docs/.vitepress/theme/data/sentences.ts` |
| 加翻译题 | `docs/.vitepress/theme/data/translations.ts` |
| 改考试日期 | `docs/.vitepress/theme/data/exams.ts` |
| 加真题 / 听力 | 放进 `docs/public/pdfs/<cet6|kaoyan>/`、`docs/public/audio/<cet6|kaoyan>/` |
| 改导航 / 侧边栏 | `docs/.vitepress/config.mts` |

详细步骤见站内 `/guide/`。

## 部署到 Cloudflare Pages

连接 Git 仓库后使用：

- Build command：`npm run build`
- Build output directory：`docs/.vitepress/dist`
- 环境变量：`NODE_VERSION=22`

也可以本地构建后直传：

```bash
npm run build
npx wrangler pages deploy docs/.vitepress/dist --project-name english-study-hub
```

## 说明

- 练习进度只保存在浏览器 `localStorage`，站点不收集数据。
- 单词、句子、译文均为备考练习素材，仿真题不来自任何出版物。
- 资料馆只提供目录结构与扫描机制，不附带受版权保护的真题文件。
- 考试日期为演示值，请以官方通知为准。