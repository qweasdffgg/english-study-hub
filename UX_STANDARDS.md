# 英语自习室 · 双端体验设计规范（UX Standards）

> 适用范围：`english-study-hub` 全站所有页面、Vue 交互组件、Markdown 排版与静态媒体模块。  
> 任何新增组件、样式调整或页面重构在提交前，都必须同时通过 **桌面端（`1440×900`）** 与 **移动端 / iPhone Safari（`390×844`）** 双端验收。

---

## 一、桌面端标准（`1440×900`）

1. **极简高留白与视觉重心**
   - 顶栏仅保留站点名、核心入口（≤ 4 个）、中英互搜统一入口与暗黑模式切换，绝不出现重复搜索框或营销装饰条。
   - 交互练习页（背单词、翻译、写作、长难句、套卷）默认 `aside: false`，核心练习区水平居中，阅读/练习宽度控制在舒适区间（约 `720px–820px`），上下保持高留白。
   - 隐藏冗余页脚与无意义的 `prev/next` 翻页栏，减少阅读噪音。

2. **完整键盘流操作（Keyboard-First）**
   - **`<VocabCard>` 背单词**：
     - `Space`：闪卡翻转查看释义与例句（聚焦输入框/下拉框时不拦截）
     - `←` / `→`：切换上一个 / 下一个单词
     - `P` 或 `S`：快速朗读当前单词发音（支持美音/英音切换）
     - 拼写默写模式下 `Enter`：提交核对 / 核对后自动进入下一词
   - **`<TranslationDrill>` 翻译练习**：
     - 桌面端提交对照后默认展示 **左右双栏对照**（你的译文 vs 参考译文，支持一键切换上下对照与逐词 Diff）
     - 输入框内支持 **`Ctrl + Enter` / `⌘ + Enter`** 一键提交对照
   - **`<BilingualSearch>` 中英互搜**：
     - `Alt + S`（或 `/` 在非输入态，可选）全局呼出搜索弹窗，`Esc` 立即关闭
     - 输入防抖 **300ms**，单次最多渲染 **30 条**最匹配结果，保证万级索引零掉帧

---

## 二、移动端 / iPhone Safari 标准（`390×844`）

1. **严格零横向溢出（Zero Horizontal Overflow）**
   - 任意页面及其交互展开态必须满足：`document.documentElement.scrollWidth <= window.innerWidth`。
   - 长英文单词、音标、URL、代码块、翻译长句必须设置 `overflow-wrap: anywhere` / `word-break: break-word`；Markdown 表格、宽代码块必须在自身容器内横向滚动，严禁撑破页面视口。

2. **杜绝 iOS Safari 聚焦自动缩放（No Auto-Zoom）**
   - 全站所有 `<input>`、`<textarea>`、`<select>` 在移动端（`max-width: 768px`）的最终计算字号（`computed fontSize`）**必须 `>= 16px`**（注意组件 `scoped` CSS 选择器优先级，避免覆盖全局 16px 规则）。

3. **视口与安全区适配（Dynamic Viewport & Safe Area）**
   - 全屏弹窗（如 `<BilingualSearch>`）必须同时声明 `100vh` 回退与 `100dvh`，且顶部/底部合理叠加 `env(safe-area-inset-top)` 与 `env(safe-area-inset-bottom)`。
   - 吸底音频播放器（`<MediaViewer>`）与悬浮按钮必须设置 `padding-bottom: calc(... + env(safe-area-inset-bottom, 0px))`，绝不被 iPhone 底部 Home Indicator 横条或 Safari 地址栏遮挡。
   - 当吸底播放器处于展开状态时，页面正文底部必须预留足够安全留白（桌面 `>= 104px`，移动端 `>= 140px + safe-area-inset-bottom`），确保最后一行正文与按钮完整可见且可点击。

4. **拇指友好触控（Thumb-Friendly Touch Targets）**
   - 所有高频交互控件（翻卡、发音、已掌握/生词本、切换词书与单元、提交对照、搜索关闭/重试/跳转、音频播放/倍速/快退快进）在移动端点击热区 **必须 `>= 44×44px`**。
   - 相邻按钮间距 `>= 8px`，防止拇指误触；关键表单与操作栏在小屏上自然换行或全宽对齐，不挤压变形。

5. **移动端网络与兼容底线**
   - 所有远程/静态 JSON 拉取（双语索引、词书清单、分册词书）必须经过 `fetchJsonWithTimeout`（`AbortController` 10 秒超时 + 完整 `try / catch / finally` + 可视化错误与一键重试），杜绝 Loading 锁死。
   - Service Worker 严禁对 `.json` 大体积响应执行 `res.clone()` 缓存分流，防止 iOS Safari WebKit 流死锁。
   - 禁止在前端运行时使用旧版 Safari 不兼容正则（如后行断言 `(?<=...)` / `(?<!...)`）；大数组状态一律使用 `shallowRef`。

---

## 三、双端持续巡检与验收闭环（Audit Workflow）

每次修改 UI、样式或交互组件后，执行以下 4 步验收：

1. **启动本地预览**：运行 `npm run docs:dev`（默认 `http://localhost:5173/`）。
2. **双视口实测**：在 **`1440×900`（桌面）** 与 **`390×844`（iPhone Safari 视口）** 下依次巡检 5 大核心路径：
   - 首页 `/`（首屏重心、卡片对齐、导航栏拥挤度）
   - 背单词 `/vocab/card-drill`（切换词书、翻卡、拼写默写输入框、发音、键盘快捷键）
   - 翻译练习 `/cet6/translation/culture` 或 `/translate/drill`（输入译文、快捷键提交、批改后双栏/单栏排版）
   - 中英互搜弹窗（中英文双搜、300ms 防抖、高亮滚动、`Esc` 关闭、安全区）
   - 真题资料/PDF/音频页 `/kaoyan/papers/2020-kaoyan-en1`、`/cet6/papers/2025-12-set1`、`/cet6/`（PDF 移动端展示、吸底音频条不遮挡正文）
3. **量化核对指标**：
   - `scrollWidth <= innerWidth`（零横向溢出）
   - 移动端所有 `input / textarea / select` 计算字号 `>= 16px`
   - 移动端高频按钮 `rect.width >= 44 && rect.height >= 44`
   - 控制台 0 报错、0 死链、0 卡死 Loading
4. **静态构建验证**：运行 `npm run docs:build` 确认 SSR 与静态产物零报错、所有 `docs/public/` 单文件 `< 25 MB`。
