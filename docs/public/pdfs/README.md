# 真题 PDF 目录

把真题与解析 PDF 放在这里，构建时会被自动扫描并显示在对应的资料馆页面。

```text
docs/public/pdfs/
├─ cet6/      # 六级：2024-12-cet6.pdf、2024-12-cet6-answers.pdf
└─ kaoyan/    # 考研：2024-kaoyan-en1.pdf、2024-kaoyan-en2.pdf
```

- 只扫描 `.pdf` 扩展名
- 文件名建议「年份-月份-考试-类型」，例如 `2024-12-cet6.pdf`
- 放好后运行 `npm run build`（或重启 `npm run dev`）
- 线上访问路径与目录一致，例如 `/pdfs/cet6/2024-12-cet6.pdf`

不建议把文件放在本目录根部：资料馆页面按 `pdfs/cet6/`、`pdfs/kaoyan/` 两个前缀过滤，放错位置不会显示。

Cloudflare Pages 单文件上限 25 MiB，超大的合集建议拆分或压缩。站点不附带任何受版权保护的真题文件。