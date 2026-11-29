---
title: 维护与部署
description: 面向站长：目录结构、本地运行、四类数据配置、资料上传、Cloudflare Pages 部署、缓存头与备份。
next: false
---

# 维护与部署

这一页面向维护站点的人。英语自习室没有后台、没有数据库、没有第三方网盘，**内容就是仓库里的文件**：改文件 → 构建 → 部署，三步完成。下面统一用仓库名 `english-study-hub` 指代这个项目。

## 目录结构

```text
english-study-hub/
├─ package.json                     # 依赖与脚本
├─ tsconfig.data.json               # 四类数据的类型检查配置
├─ scripts/
│  ├─ scan-assets.mjs               # 构建前扫描资料目录，生成清单
│  └─ validate-data.mjs             # 校验字段、枚举与唯一 id
├─ docs/
│  ├─ index.md                      # 首页
│  ├─ .vitepress/
│  │  ├─ config.mts                 # 导航、侧边栏、本地搜索
│  │  └─ theme/
│  │     ├─ index.ts                # 注册全局组件
│  │     ├─ components/             # 词卡、句卡、翻译台、资料清单
│  │     ├─ data/                   # 四类数据配置与构建生成的资源清单
│  │     ├─ styles/custom.css       # 品牌色与全局样式
│  │     └─ utils/                  # localStorage 与 diff 工具
│  ├─ vocab/                        # 在线背单词
│  ├─ sentences/                    # 长难句库
│  ├─ translate/                    # 双向翻译
│  ├─ translation/                  # 翻译自测示例
│  ├─ cet6/                         # 六级资料馆
│  ├─ kaoyan/                       # 考研资料馆
│  ├─ guide/                        # 使用指南与维护文档
│  └─ public/
│     ├─ audio/
│     │  ├─ cet6/                   # 六级听力 MP3
│     │  └─ kaoyan/                 # 复试听力素材
│     ├─ pdfs/
│     │  ├─ cet6/                   # 六级真题 PDF
│     │  └─ kaoyan/                 # 考研真题 PDF
│     ├─ logo.svg
│     ├─ favicon.svg
│     └─ _headers                   # Cloudflare Pages 缓存头
```

`docs/public/` 下的文件会**原样复制**到构建产物根目录：`docs/public/pdfs/cet6/a.pdf` 对应线上 `/pdfs/cet6/a.pdf`。

## 本地运行

需要 Node.js 18.18 及以上（推荐 22）。

```bash
cd english-study-hub
npm install
npm run dev
```

打开终端提示的地址（默认 `http://localhost:5173`）。

构建与本地预览：

```bash
npm run build      # 扫描资料 + 校验数据 + 类型检查，再生成静态站点
npm run preview    # 本地预览构建产物
```

构建产物在 `docs/.vitepress/dist/`，可以直接上传到任何静态托管。

`dev` 和 `build` 都会先自动扫描资料目录并校验四类数据；`build` 还会运行 TypeScript 类型检查。任何一项失败都会终止构建，并指出具体文件与条目。具体机制见[加真题 PDF / 听力音频](#加真题-pdf-听力音频)和[四类数据配置](#四类数据配置)。

## 四类数据配置

四类数据配置分别对应下面四个 TypeScript 文件，改完保存，开发服务器会热更新。

| 数据 | 文件 | 追加到 |
| --- | --- | --- |
| 单词书 | `docs/public/vocab/*.json`（或 `npm run vocab:csv`） | JSON 数组，构建时自动切分 100 词分片 |
| 长难句 | `docs/.vitepress/theme/data/sentences.ts` | `sentences` 数组 |
| 翻译题 | `docs/.vitepress/theme/data/translations.ts` | `translations` 数组 |
| 考试日期 | `docs/.vitepress/theme/data/exams.ts` | `exams` 数组 |

四个文件都对应 TypeScript 接口。`npm run assets` 会先转译并加载它们，逐条检查必填字段是否非空、字段类型是否正确、`level` / `direction` 枚举是否合法，以及所有条目的 `id` 是否全局唯一。`npm run build` 的 `prebuild` 还会执行 `npm run typecheck`。

发现问题时，终端会打印类似下面的信息，并以退出码 1 阻断构建：

```text
docs/.vitepress/theme/data/words.ts 第 3 条：缺少必填字段 "meaning"
docs/.vitepress/theme/data/words.ts 第 8 条：id "cet6-sustainable" 与 ... 第 2 条重复
```

也可以单独运行校验：

```bash
npm run validate:data   # 只校验数据字段与唯一 id
npm run typecheck       # 只做 TypeScript 类型检查
```

以单词为例，追加一条：

```ts
{
  id: 'cet6-new-word',          // 必须唯一
  word: 'example',
  phonetic: '/ɪɡˈzɑːmpl/',
  pos: 'n.',
  meaning: '例子；范例',
  example: 'This is a clear example of the trend.',
  exampleZh: '这是该趋势的一个清晰例子。',
  level: 'cet6',                // 'cet6' | 'kaoyan'
  tags: ['高频']
}
```

::: warning TS 数据漏填字段或 ID 重复会在构建时被拦截
`npm run assets` 会逐条校验必填字段、类型、枚举和全局唯一 `id`，`prebuild` 还会运行 TypeScript 类型检查。发现问题时构建会以非零退出码终止，并在终端列出文件、条目序号和原因；修正后再重新运行 `npm run build`。
:::

## 加真题 PDF / 听力音频

### 1. 复制文件

把文件复制到对应目录。macOS / Linux 与 Windows PowerShell 的命令如下：

::: code-group

```bash [bash]
cp ~/Downloads/cet6-2025-12.pdf docs/public/pdfs/cet6/
cp ~/Downloads/cet6-2025-12.mp3 docs/public/audio/cet6/
```

```powershell [powershell]
Copy-Item "$HOME\Downloads\cet6-2025-12.pdf" "docs\public\pdfs\cet6\"
Copy-Item "$HOME\Downloads\cet6-2025-12.mp3" "docs\public\audio\cet6\"
```

:::

### 2. 重新构建

```bash
npm run build
```

开发模式下也可以重启 `npm run dev`。

### 3. 打开资料馆确认

打开 `/cet6/` 或 `/kaoyan/`，清单里会出现新文件，并带下载按钮。没有出现就回到第一步检查路径和扩展名。

支持的扩展名：PDF 为 `.pdf`；音频为 `.mp3`、`.m4a`、`.wav`、`.ogg`、`.flac`。其他格式不会被扫描。

::: warning PDF / 音频文件名严禁包含空格和特殊符号
虽然浏览器有时能处理，但部署到 CDN 后容易出现编码和 404 问题。统一用 `2024-12-cet6.pdf` 这种小写字母、数字和短横线组合最稳。
:::

::: tip prebuild 会自动扫描、校验并生成 assets.generated.json
`npm run dev` 和 `npm run build` 会先执行 `npm run assets`：扫描 `docs/public/pdfs` 与 `docs/public/audio`，把真实存在的文件写进 `docs/.vitepress/theme/data/assets.generated.json`，同时校验四类数据。`npm run build` 还会运行 TypeScript 类型检查。不要手动编辑这个 JSON；新增文件后重新构建（或重启 dev）即可。

体积上建议把听力音频导出为 **64 kbps 单声道 MP3**，PDF 也尽量压缩后再放进来。Cloudflare Pages 对单个文件有 **25 MiB** 上限，超过上限会导致部署失败。
:::

## 部署到 Cloudflare Pages

### 方式一：连接 Git 仓库（推荐）

1. 把整个项目推到 GitHub / GitLab。
2. Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git。
3. 构建配置：

| 配置项 | 值 |
| --- | --- |
| Framework preset | VitePress |
| Build command | `npm run build` |
| Build output directory | `docs/.vitepress/dist` |
| Node version | `22`（环境变量 `NODE_VERSION=22`） |

4. 保存并部署。之后每次 push 都会自动重新构建。

### 方式二：本地构建后直传

首次部署先创建项目（已创建可跳过）：

```bash
npx wrangler pages project create english-study-hub --production-branch main
```

之后每次更新：

```bash
npm run build
npx wrangler pages deploy docs/.vitepress/dist --project-name english-study-hub --branch main
```

适合不想接 Git、只想偶尔更新资料的场景。

::: tip 纯静态，没有服务端
搜索索引在构建时生成，练习记录存在浏览器 `localStorage`，资料是普通静态文件。整站不需要任何运行时、数据库或函数。
:::

## 缓存头说明

`docs/public/_headers` 会被复制到产物根目录，Cloudflare Pages 自动读取：

- `/assets/*` 带哈希，长期缓存；
- `/*.html` 不缓存，保证内容更新后立即生效；
- `/pdfs/*`、`/audio/*` 缓存一天，减少重复下载。

改完 header 需要重新部署才生效。

## 数据与隐私

- 掌握进度、生词本、翻译次数、倒计时选择都只存在**当前浏览器**的 `localStorage`。
- 站点不收集任何数据，没有统计脚本、没有第三方请求。
- 换设备或清除浏览器数据后，练习记录会重置；词库和资料不受影响，它们来自仓库文件。

## 备份

整个站点就是 Git 仓库。定期 push 即可，PDF 和音频也放在仓库里，不要只备份 `dist/`：

- `dist/` 是构建产物，随时可以由源码重新生成；
- 真正需要保留的是 `docs/` 下的 Markdown、`theme/data/` 里的四类数据，以及 `docs/public/` 里的资料文件；
- 注意单个文件不要超过 Cloudflare Pages 的 25 MiB 上限；超过时优先压缩音频或拆分大 PDF。

## 常见问题

### 新加的资料在页面里不显示

先确认文件在 `docs/public/pdfs/...` 或 `docs/public/audio/...` 下，扩展名正确，然后重新执行 `npm run build`。清单是构建时生成的，光放文件不重建不会更新。

### 搜索搜不到中文

本地搜索对中文做了单字 + 双字分词。搜两个汉字通常能命中；搜一整句时，命中的是包含这些字词组合的页面。若刚加的内容搜不到，重新构建即可。

### 构建报 dead link

站内链接必须指向真实存在的页面，且不要带 `.html`（站点开启了 `cleanUrls`）。资料文件不要用 Markdown 链接硬写，交给 `<ResourceExplorer />` 生成。

### 部署后样式不对

确认 output directory 填的是 `docs/.vitepress/dist`，而不是 `docs`。另外检查是否漏跑 `npm run build` 的 prebuild 扫描步骤。

### 资料清单为空，或下载 404

先检查文件名是否含空格、中文标点或其他特殊符号；再确认文件确实位于对应 prefix 的目录下。改名后重新构建并重新部署，旧链接不会自动迁移。