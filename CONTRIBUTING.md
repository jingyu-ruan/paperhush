# Working on Paperhush

Read [AGENTS.md](AGENTS.md), [design conventions](docs/design.md) and [verification steps](docs/verification.md). Use only public examples in tests and screenshots. Keep personal writing, repositories and credentials out of reports.

Use Node.js 20.19+ on 20.x, 22.12+ on 22.x, or 24+, Python 3.9+ and Chromium. Set `CHROMIUM_PATH` if needed.

```sh
npm ci --ignore-scripts
npm run --silent context -- settings
npm run check
python3 scripts/check-import.py
python3 scripts/preview.py
```

Document keyboard and touch behavior, and report which platforms you actually tried. Supply both UI strings with `ui(zh,en)`. Keep article text out of the translation layer.
