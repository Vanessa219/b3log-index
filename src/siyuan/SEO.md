# 思源笔记官网的搜索发布与复查

## 发布前

在 `src/siyuan` 执行 `pnpm run build` 和 `pnpm test`。改标题、摘要或语言配对时编辑 `site-pages.json`，改指南正文时编辑 `src/layout/topics.pug`。构建会重新生成 `dist/` 下的页面和站点地图。

- 保留首页的中文主标语和具体示例。搜索标题负责说明产品类别，页面主标题负责传达使用价值。
- 用桌面和手机各打开一遍中英文首页。检查下载平台、思源宣言、社区集市、原文引用、截图放大、PDF 标注、AI 示例和定价链接。
- 发布时保留 `dist/features/` 和 `dist/en/features/` 的目录结构，确认对应网址位于 `/siyuan/features/` 和 `/siyuan/en/features/`。同步更新 `/siyuan/static/` 下的资源。

## 发布当天

1. 访问[站点地图](https://b3log.org/siyuan/sitemap.xml)，确认返回 XML，抽查其中的中英文页面和截图可以直接打开。检查首页的规范网址为 `https://b3log.org/siyuan/`，英文为 `https://b3log.org/siyuan/en/`。
2. 核对[域名根目录的 robots.txt](https://b3log.org/robots.txt)。如果由 CDN 或其他服务维护，保留已有规则，合并 `src/robots.txt` 的 Sitemap 声明。确认页面、样式表和图片可访问。
3. 使用已验证的站点账号，按 [Google 的站点地图说明](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap?hl=zh-cn) 提交站点地图。在网址检查工具中抽查两个首页、PDF 指南和迁移指南的抓取与规范网址。在百度搜索资源平台、Bing 网站管理员工具中查看相应站点的抓取记录。
4. 记录上线日期，保存前 28 天的展示、点击和点击率作为基准。新页面单独记录首次收录时间。

## 上线后看什么

第 7 天检查是否能抓取和收录。第 28 天按语言和设备对照上线前后的[搜索效果报告](https://support.google.com/webmasters/answer/7576553?hl=zh-Hans)。将带“思源”“SiYuan”的品牌词和不含品牌的需求词分开。下表是待观察的查询示例，实际用词以报告为准。

| 用户想解决的问题 | 查询示例 | 对应入口 |
| --- | --- | --- |
| 选一款笔记软件 | 开源笔记软件、local-first notes | 中英文首页、本地存储指南 |
| 了解思源的理念和社区 | 思源开源、思源集市、思源笔记插件 | 思源宣言、社区集市 |
| 找回引用的段落 | 双向链接笔记、PDF 标注引用 | 双向链接、PDF 指南 |
| 整理资料和复习 | Markdown 大纲、笔记数据库、间隔重复 | 写作、数据库、闪卡指南 |
| 核对 AI 生成内容 | AI 整理周报、AI notes with sources | AI 指南 |
| 在不同设备上使用 | 思源同步费用、WebDAV、SiYuan Docker | 同步指南、自托管指南、定价页 |
| 带走原来的笔记 | Obsidian 迁移思源、Notion 导出 Markdown | 迁移指南 |

有展示但点击少时，先对照实际查询检查标题和摘要。搜索访客进入页面后很少下载时，检查对应示例是否回答了查询，以及下载入口是否好找。如已有合规的站点统计，可单独观察演示和下载按钮的点击。搜索结果点击次数不能当成产品下载量。
