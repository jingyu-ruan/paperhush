# Paperhush · 发布记录

## GitHub 项目信息

| 字段 | 候选值 |
| --- | --- |
| 仓库 | `jingyu-ruan/paperhush` |
| Description | A bilingual Markdown reader for journals, notes and essays. Search by phrase, rediscover a line, and pick up where you left off. |
| Topics | `chinese` `i18n` `journals` `markdown-preview` `self-hosted` `typography-tools` `vanilla-javascript` |
| Social preview | [1280 × 640 JPEG](brand/social.jpg) |
| 在线试读 | [中文](https://jingyu-ruan.github.io/paperhush/?lang=zh#/diary/2025-04-06) · [English](https://jingyu-ruan.github.io/paperhush/?lang=en#/diary/2025-04-04) |
| Release | [v1.0.0 · Paperhush 纸间](https://github.com/jingyu-ruan/paperhush/releases/tag/v1.0.0) |

尚未为项目源码指定许可证。字体和第三方库沿用各自的许可。发布前由维护者决定是否授权他人修改和再分发项目源码。

## 后续发布

1. 确认目标提交在 Linux 和 Windows 上通过检查，核对公开示例内容。
2. 手动运行 [Publish the sample reader](../.github/workflows/pages.yml)。工作流仅从固定清单复制资源，用公开示例生成索引。不要上传私人书库或整个工作目录。
3. 验证上方两个试读链接，并比对线上 `articles.json` 和 `dist/example.json`。
4. 在已验证的提交上发布形如 `v1.2.3` 的正式版本。[Attach sample reader](../.github/workflows/release.yml) 自动打包并上传静态附件，发布后下载核验。

## Release notes

### Paperhush 纸间 1.0.0

Read your Markdown journals by month and your notes by topic. Press Ctrl K or ⌘ K to find a phrase, hold R to rediscover a line, or open Aa to change language, type and theme. Paperhush remembers your reading position in the current browser.

Extract the static bundle, run `python3 -m http.server 8000 --bind 127.0.0.1` inside it and open [the English sample](http://127.0.0.1:8000/?lang=en#/diary/2025-04-04). Use the source distribution for the Markdown importer. The public sample is read-only.

按月读日记，按主题翻札记。用几个字找回原文，长按 R 偶遇一句旧文。Aa 面板可切换界面语言、字体与配色，阅读位置保存在当前浏览器。

解压静态包后，在解压目录中运行上述命令，打开[中文示例](http://127.0.0.1:8000/?lang=zh#/diary/2025-04-06)。导入自己的 Markdown 请使用源码中的脚本。私有站点须保护包含完整原文的索引及图片目录。
