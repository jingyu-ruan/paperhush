"""Build the local reader index from entries/ and either memos/ or notes/."""
import argparse
import re
import shutil
from urllib.parse import unquote, urlsplit
import subprocess
from datetime import datetime, timezone


def created_at(path):
    try:
        log = subprocess.run(
            ["git", "log", "--follow", "--diff-filter=A", "--format=%aI", "--", path.name],
            cwd=path.parent, text=True, capture_output=True, check=True,
        ).stdout.splitlines()
        if log:
            return log[-1]
    except (OSError, subprocess.CalledProcessError):
        pass
    start = getattr(path.stat(), "st_birthtime", None)
    if start is not None:
        return datetime.fromtimestamp(start, timezone.utc).isoformat()


import json
from datetime import date
from pathlib import Path

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("folder", type=Path, help="Directory containing entries/, memos/ or notes/")
root = parser.parse_args().folder.resolve()
items = []
entry_ids = set()
# Both note roots map to the same reader URLs. Never silently shadow a note.
note_roots = [name for name in ("memos", "notes") if (root / name).is_dir()]
if len(note_roots) > 1:
    parser.error("Choose one note directory, memos/ or notes/, to avoid duplicate reader URLs.")
for group in ["entries", *note_roots]:
    for path in sorted((root / group).rglob("*.md")):
        if not path.is_file() or root not in path.resolve().parents:
            continue
        rel = path.relative_to(root)
        if group in note_roots and rel.parts[1:] == ("README.md",):
            continue
        if group == "entries":
            try:
                day = date.fromisoformat(path.stem[:10]).isoformat()
            except ValueError:
                parser.error(f"Expected YYYY-MM-DD.md at {rel}")
            suffix = path.stem[10:]
            if day != path.stem[:10] or (suffix and (not suffix.startswith("-") or not suffix[1:].strip())):
                parser.error(f"Expected YYYY-MM-DD.md or YYYY-MM-DD-title.md at {rel}")
            if path.stem in entry_ids:
                parser.error(f"Duplicate diary URL at {rel}")
            entry_ids.add(path.stem)
        elif len(rel.parts) < 3:
            parser.error(f"Place {rel} under {group}/<topic>/")
        items.append({"path": rel.as_posix(), "md": path.read_text(encoding="utf-8-sig")})
        if group in note_roots:
            created = created_at(path)
            if created:
                items[-1]["createdAt"] = created
if not items:
    parser.error("No Markdown files found. Existing index was left untouched.")
dest = Path(__file__).resolve().parents[1] / "dist" / "articles.json"
# Only copy local raster images referenced by inline Markdown. Keep assets out of Git.
for item in items:
    for match in re.finditer(r'!\[[^\]\n]*\]\(\s*(?:<([^>]+)>|([^\s)]+))', item["md"]):
        link = match[1] or match[2]
        if link.startswith("//") or ":" in link.split("/")[0]:
            continue
        name = unquote(urlsplit(link).path)
        source = ((root if name.startswith("/") else (root / item["path"]).parent) / name.lstrip("/")).resolve()
        if root not in source.parents or not source.is_file():
            continue
        rel = source.relative_to(root)
        if rel.parts[0] not in {"entries", "notes", "memos", "images", "assets"} or any(p.startswith(".") for p in rel.parts):
            continue
        if source.suffix.lower() in {".jpg", ".jpeg", ".gif", ".png", ".webp", ".avif"}:
            target = dest.parent / "private" / "media" / rel
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(source, target)
tmp = dest.with_suffix(".json.tmp")
tmp.write_text(json.dumps(items, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
tmp.replace(dest)
print(f"Indexed {len(items)} documents in {dest}")
