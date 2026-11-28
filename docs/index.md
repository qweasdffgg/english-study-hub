---
layout: home

hero:
  name: 英语自习室
  text: 一个仓库，装下六级与考研英语
  tagline: 背单词、拆长难句、练双向翻译、查真题资料——全部内置在站点里，断网也能学。
  actions:
    - theme: brand
      text: 开始背单词
      link: /vocab/
    - theme: alt
      text: 拆一句长难句
      link: /sentences/

features:
  - icon:
      src: /icons/vocab.svg
      width: '26'
      height: '26'
      wrap: true
    title: 在线背单词
    details: 六级与考研核心词卡，翻卡识义、标记掌握，朗读与乱序都在本地完成。
    link: /vocab/
    linkText: 去背单词
  - icon:
      src: /icons/sentence.svg
      width: '26'
      height: '26'
      wrap: true
    title: 长难句库
    details: 每条句子都能拆主干、标修饰、对照译文，练的是结构感而不是背答案。
    link: /sentences/
    linkText: 开始精读
  - icon:
      src: /icons/translate.svg
      width: '26'
      height: '26'
      wrap: true
    title: 双向翻译
    details: 中译英、英译中都能练，提交后与参考译文逐词对照，漏译一眼看见。
    link: /translate/
    linkText: 练一句
  - icon:
      src: /icons/folder.svg
      width: '26'
      height: '26'
      wrap: true
    title: 六级资料馆
    details: 真题 PDF 与听力音频直接放在站点目录里，构建时自动扫描成下载清单。
    link: /cet6/
    linkText: 进资料馆
  - icon:
      src: /icons/kaoyan.svg
      width: '26'
      height: '26'
      wrap: true
    title: 考研资料馆
    details: 英语一、英语二真题按年份归档，路径固定，不用再翻网盘链接。
    link: /kaoyan/
    linkText: 进资料馆
  - icon:
      src: /icons/local.svg
      width: '26'
      height: '26'
      wrap: true
    title: 全本地 · 可部署
    details: 内容就是仓库里的文件，Cloudflare Pages 直接构建发布，不依赖任何网盘。
    link: /guide/
    linkText: 看维护说明
---

<HomeDashboard />