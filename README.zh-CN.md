<p align="center"><img src="dist/mailang-20.svg" width="44" alt=""></p>
<h1 align="center">纸间 · Paperhush</h1>
<p align="center">一个为日记、札记和长文设计的 Markdown 阅读器。</p>
<p align="center"><a href="README.md">English</a> · <a href="https://jingyu-ruan.github.io/paperhush/?lang=zh#/diary/2025-04-06">在线试读</a> · <a href="#本地运行">本地运行</a> · <a href="docs/gallery/README.md">界面与演示</a> · <a href="docs/guide.zh-CN.md">使用指南</a></p>

> 书店的窗沿积了一排水珠。

忘了是哪天写的，只记得「水珠」两个字。搜一下，就能回到那一段。想随意翻翻，长按 <kbd>R</kbd>，纸间会从旧日记里抽出一句话。点下方的日期，读完那一天。

## 本地运行

在仓库根目录运行以下命令。只需 Python 3，示例书库与自己的文章分开。

```sh
python3 scripts/preview.py
```

[打开《雨停以前》](http://127.0.0.1:8000/?lang=zh#/diary/2025-04-06) · [Read The last train](http://127.0.0.1:8000/?lang=en#/diary/2025-04-04)

1. 按 <kbd>Ctrl K</kbd> 或 <kbd>⌘ K</kbd>，搜索 **水珠**，回车跳到原文。
2. 鼠标停在脚注编号上，或者用手指轻触，就能原地读注释。
3. 在 **Aa** 里切换中英文、试试四种配色，调到舒服的字号和行宽。按 <kbd>F</kbd> 隐藏工具栏。

选中正文里的纯文本，点击笔形按钮就能添加脚注。演示站只在当前浏览器里保存脚注和文章副本，原文件保持不变。

手机上打开目录，长按骰子也能随机读一句。切换界面语言时，文章保留原文。

## 读自己的 Markdown

日记按月份翻阅，札记按文件夹分组。准备 UTF-8 编码的 Markdown 文件，使用 Python 3.9 或更新版本导入。

```text
my-notes/
  entries/2025/04/2025-04-06.md
  memos/life/reading.md
```

先停止示例服务。在仓库根目录执行以下命令，把示例路径换成自己的目录。

```sh
python3 scripts/collect.py ~/Documents/my-notes
python3 -m http.server 8000 --bind 127.0.0.1 --directory dist
```

打开[自己的书库](http://127.0.0.1:8000/?lang=zh)。原文改动后重新导入。脚本会重建索引和图片副本，原稿请放在 `dist/` 之外。

**私人文章会完整写入 `dist/articles.json`。** 若要部署，请为索引和 `dist/private/media/` 都设置访问控制。收藏、排版、历史与续读位置存在当前浏览器里，清除站点数据后会重置。

## 开发与维护

阅读器使用原生 HTML、CSS 和 JavaScript。字体和 Markdown 渲染器随项目提供，运行时无需构建、数据库或 CDN。示例默认只读，[正文编辑](docs/guide.zh-CN.md#原文和正文编辑)需要带身份验证的服务端。

[参与开发](CONTRIBUTING.md) · [设计规范](docs/design.md) · [品牌素材](docs/brand/) · [第三方声明](dist/licenses.txt) · [字体许可](dist/font-license.txt)

[交互设计手册](https://jingyu-ruan.github.io/paperhush/design/) · [自托管](docs/self-hosting.md) · [更新记录](CHANGELOG.md) · [路线图](ROADMAP.md) · [安全反馈](SECURITY.md)
