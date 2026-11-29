# 本地学习资料库（Materials）

将你的真题 PDF、听力 MP3 和写作讲义放入对应子目录，运行 `npm run docs:build`（或 `npm run docs:dev`）即可自动扫描并展示在六级/考研资料页中：

```text
docs/public/materials/
├─ cet6/
│  ├─ papers/    # 六级真题与解析 PDF（如 2025-12-cet6.pdf）
│  └─ audio/     # 六级听力 MP3（如 2025-12-cet6.mp3）
└─ kaoyan/
   ├─ papers/    # 考研英语一 / 二真题与解析 PDF
   ├─ writing/   # 考研大小作文讲义 / 范文 PDF
   └─ audio/     # 复试听力 MP3（可选）
```

> ⚠️ **Cloudflare Pages 体积提示**：单文件上限为 **25 MB**。构建脚本会在检测到超限文件时发出明显警告；大体积听力 MP3 建议转为 64–96 kbps 单声道或按 Section 拆分，PDF 建议压缩至 20 MB 以内。
