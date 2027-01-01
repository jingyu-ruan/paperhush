# Paperhush · 发布候选

## GitHub 设置草案

| 字段 | 候选值 |
| --- | --- |
| 仓库 | `jingyu-ruan/paperhush` |
| Description | A bilingual Markdown reader for journals, notes and essays. Search by phrase, rediscover a line, and pick up where you left off. |
| Topics | `markdown` `reader` `journal` `typography` `self-hosted` `vanilla-javascript` `i18n` `chinese` |
| Social preview | [1280 × 640 JPEG](brand/social.jpg) |
| Pages 预期地址 | `https://jingyu-ruan.github.io/paperhush/`（待更名并部署后核实） |
| Release | `v1.0.0` · Paperhush 纸间 |

尚未为项目源码指定许可证。字体和第三方库沿用各自的许可。发布前由维护者决定是否授权他人修改和再分发项目源码。

## 发布顺序

1. 合并审阅通过的改动，确认 Linux 与 Windows 的仓库检查。更名后更新指南中的克隆路径，填写上述仓库设置。
2. 在 Settings → Pages 选择 GitHub Actions，手动运行 [Publish the sample reader](../.github/workflows/pages.yml)。工作流仅从固定清单复制资源，用公开示例生成索引。不要上传私人书库或整个工作目录。
3. 验证 Pages 报告的网址、英文入口 `?lang=en#/diary/2025-04-04` 和中文入口 `?lang=zh#/diary/2025-04-06`，确认文章与示例完全一致。验证后把演示链接加入两份 README 的导航与 About。
4. 在干净检出目录执行 `python3 scripts/package.py _site`。将该新目录内的文件打包为 `paperhush-v1.0.0.zip`，在已验证的提交上创建标签、附上静态包和下方说明。

## Release notes

### Paperhush 纸间 1.0.0

Read your Markdown journals by month and your notes by topic. Press Ctrl K or ⌘ K to find a phrase, hold R to rediscover a line, or open Aa to change language, type and theme. Paperhush remembers your reading position in the current browser.

Extract the static bundle, run `python3 -m http.server 8000 --bind 127.0.0.1` inside it and open [the English sample](http://127.0.0.1:8000/?lang=en#/diary/2025-04-04). Use the source distribution for the Markdown importer. The public sample is read-only.

按月读日记，按主题翻札记。用几个字找回原文，长按 R 偶遇一句旧文。Aa 面板可切换界面语言、字体与配色，阅读位置保存在当前浏览器。

解压静态包后，在解压目录中运行上述命令，打开[中文示例](http://127.0.0.1:8000/?lang=zh#/diary/2025-04-06)。导入自己的 Markdown 请使用源码中的脚本。私有站点须保护包含完整原文的索引及图片目录。
