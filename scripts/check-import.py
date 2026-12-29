"""Regression tests for generated media. Operate only in a disposable copy."""
import json
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory


def check():
    with TemporaryDirectory() as folder:
        root = Path(folder)
        dist = root / "dist"
        entries = root / "fixtures/entries"
        script = root / "scripts/collect.py"
        for p in (dist, entries, script.parent):
            p.mkdir(parents=True)
        shutil.copyfile(Path(__file__).with_name(script.name), script)
        shown = {"a(1).png", "keep.jpg", "space here.webp"}
        hidden = {"sample.png", "invalid.png", "fenced.png"}
        for name in shown | hidden:
            (entries / name).write_bytes(b"fixture")
        article = entries / "2025-01-01.md"
        article.write_text("""![pic](a(1).png)
![pic](keep.jpg "caption")
![pic](<space here.webp>)

Inline `example
![pic](sample.png)
code`.
![pic](invalid.png

~~~
![pic](fenced.png)
~~~
""", encoding="utf-8")

        def collect():
            subprocess.run([sys.executable, str(script), str(entries.parent)], check=True)
            assert len(json.loads((dist / "articles.json").read_text(encoding="utf-8"))) == 1
            return {p.name for p in (dist / "private/media").rglob("*") if p.is_file()}

        assert collect() == shown
        article.write_text("Text only", encoding="utf-8")
        assert not collect()
        assert all((entries / name).read_bytes() == b"fixture" for name in shown | hidden)


if __name__ == "__main__":
    check()
    print("Media import checks passed")
