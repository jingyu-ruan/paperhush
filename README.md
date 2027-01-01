<p align="center"><img src="dist/mailang-20.svg" width="44" alt=""></p>
<h1 align="center">Paperhush · 纸间</h1>
<p align="center">A Markdown reader for your journals, notes and essays.</p>
<p align="center"><a href="README.zh-CN.md">简体中文</a> · <a href="https://jingyu-ruan.github.io/paperhush/?lang=en#/diary/2025-04-04">Live demo</a> · <a href="#run-locally">Run locally</a> · <a href="docs/gallery/README.md">Gallery</a> · <a href="docs/guide.zh-CN.md">Guide (中文)</a></p>

> I left the ticket on the windowsill to dry.

You remember the windowsill. Was it April? Search for a word to return to the paragraph, or hold <kbd>R</kbd> to find a line you weren’t looking for. Select the date beneath it to read the whole entry.

## Run locally

From a checkout with Python 3 installed, start the sample library on your computer.

```sh
python3 scripts/preview.py
```

[Open the English sample](http://127.0.0.1:8000/?lang=en#/diary/2025-04-04) · [打开中文示例](http://127.0.0.1:8000/?lang=zh#/diary/2025-04-06)

1. Press <kbd>Ctrl K</kbd> or <kbd>⌘ K</kbd>, search for **windowsill** and press Enter.
2. Hover over the footnote or tap it to read the note in place.
3. Open **Aa** to switch languages, try the four themes or adjust the type. Press <kbd>F</kbd> to hide the controls.

Select plain text in an entry to add a footnote. The demo saves the note and a copy of the entry in your browser, leaving the original file unchanged.

On a phone, open the sidebar and hold the dice for a random line. Switching the interface language keeps the original writing intact.

## Read your own Markdown

Organize daily entries by date and notes by folder. The importer reads UTF-8 Markdown with Python 3.9+.

```text
my-notes/
  entries/2025/04/2025-04-06.md
  memos/life/reading.md
```

Stop the preview first. From the repository root, replace the sample path below with your folder.

```sh
python3 scripts/collect.py ~/Documents/my-notes
python3 -m http.server 8000 --bind 127.0.0.1 --directory dist
```

Open [your library](http://127.0.0.1:8000/?lang=en). Run the importer again when the originals change. It rebuilds the index and media copies, so keep originals outside `dist/`.

**Keep private writing private.** The generated `dist/articles.json` contains full text. Protect it and `dist/private/media/` behind authentication if you host them. Bookmarks, preferences, history and reading positions stay in this browser. Clearing site data removes them.

## Under the hood

The reader runs as static HTML, CSS and JavaScript. Fonts and Markdown rendering ship with it. No runtime build, database or CDN is required. The sample is read-only. [Editing](docs/guide.zh-CN.md#原文和正文编辑) requires an authenticated backend.

[Contributing](CONTRIBUTING.md) · [Design](docs/design.md) · [Brand assets](docs/brand/) · [Third-party notices](dist/licenses.txt) · [Font licenses](dist/font-license.txt)

[Design handbook](https://jingyu-ruan.github.io/paperhush/design/) · [Self-hosting](docs/self-hosting.md) · [Changelog](CHANGELOG.md) · [Roadmap](ROADMAP.md) · [Security](SECURITY.md)
