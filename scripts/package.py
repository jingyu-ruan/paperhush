"""Build a sample-only static release. The target directory must be new."""
from pathlib import Path
from shutil import copyfile
import sys
import json

ROOT = Path(__file__).resolve().parents[1]
ASSETS = """
annotations.js annotations.css state.js
SansExtended.woff2 SerifExtended.woff2 SansRegular.woff2 SansBold.woff2 SerifRegular.woff2 SerifBold.woff2
index.html app.js breath.js controls.js editor.js fragment.js icons.js language.js
markdown-it.min.js navigation.js reading.js typography.js editor.css fragment.css
sand.css style.css extraSans.woff2 extraSerif.woff2 geist.woff2 inter.woff2
lora.woff2 notosanssc.woff2 notoserifsc.woff2 mailang-20.svg wheat-a1.svg
wheat-a2.svg wheat-b1.svg wheat-b2.svg licenses.txt font-license.txt example.json
""".split()


def build(target):
    source = ROOT / "dist"
    target.mkdir(parents=True, exist_ok=False)
    for name in ASSETS:
        item = source / name
        if item.is_symlink() or not item.is_file():
            raise ValueError(name)
        copyfile(item, target / name)
    sample = target / "example.json"
    if not json.loads(sample.read_text(encoding="utf-8")):
        raise ValueError("Empty demo")
    copyfile(sample, target / "articles.json")
    (target / ".nojekyll").touch()


if __name__ == "__main__":
    build(Path(sys.argv[1]))
