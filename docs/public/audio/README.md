# 听力音频目录

把听力 MP3 放在这里，构建时会被自动扫描并显示在对应的资料馆页面。

```text
docs/public/audio/
├─ cet6/      # 六级听力：2024-12-cet6-listening.mp3
└─ kaoyan/    # 考研复试 / 听力素材：kaoyan-listening-sample.mp3
```

- 支持格式：`.mp3`、`.m4a`、`.wav`、`.ogg`、`.flac`
- 文件名只用字母、数字和连字符，避免空格与中文
- 放好后运行 `npm run build`（或重启 `npm run dev`）
- 线上访问路径与目录一致，例如 `/audio/cet6/2024-12-cet6-listening.mp3`

不建议把文件放在本目录根部：资料馆页面按 `audio/cet6/`、`audio/kaoyan/` 两个前缀过滤，放错位置不会显示。

站点不收录版权不明的内容，请只放个人合法获得的材料。