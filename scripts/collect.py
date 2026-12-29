"""Build the local reader index from entries/ and either memos/ or notes/."""
import argparse
import re
import shutil
from tempfile import TemporaryDirectory, mkdtemp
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

# Mask inline code before scanning destinations, including code that spans
# several lines. Keep unmatched backticks literal, per Markdown.
def without_code(lines):
    text = "\n".join(lines)
    runs = list(re.finditer(r"`+", text))
    next_run = {}
    paired = {}
    for i in reversed(range(len(runs))):
        width = len(runs[i][0])
        if width in next_run:
            paired[i] = next_run[width]
        next_run[width] = i
    i = start = 0
    while i < len(runs):
        if i in paired:
            yield from text[start:runs[i].start()].splitlines()
            i = paired[i]
            start = runs[i].end()
        i += 1
    yield from text[start:].splitlines()


def prose_lines(text):
    fence = None
    paragraph = []
    for line in text.splitlines():
        content = re.sub(r"^(?: {0,3}> ?)*", "", line)
        marker = re.match(r"^ {0,3}(`{3,}|~{3,})(.*)$", content)
        if fence:
            if marker and marker[1].startswith(fence) and not marker[2].strip():
                fence = None
            continue
        if marker or not content.strip() or content.startswith(("    ", "\t")):
            yield from without_code(paragraph)
            paragraph.clear()
            if marker:
                fence = marker[1]
        else:
            paragraph.append(content)
    yield from without_code(paragraph)


def image_links(line):
    for m in re.finditer(r'(?<!\\)!\[[^\]\n]*\]\(\s*', line):
        start = m.end()
        if line.startswith("<", start):
            end = line.find(">", start + 1)
            if end < 0:
                continue
            link, rest = line[start + 1:end], line[end + 1:]
        else:
            end, depth = start, 0
            while end < len(line) and not line[end].isspace():
                if line[end] == "\\" and end + 1 < len(line):
                    end += 2
                    continue
                if line[end] == "(":
                    depth += 1
                if line[end] == ")":
                    if depth == 0:
                        break
                    depth -= 1
                end += 1
            if depth:
                continue
            link = re.sub(r"\\([()])", r"\1", line[start:end])
            rest = line[end:]
        if link and re.match(r"""(?:\s+(?:"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\([^()]*\)))?\s*\)""", rest):
            yield link


def images():
    for item in items:
        for line in prose_lines(item["md"]):
            for link in image_links(line):
                if link.startswith("//") or ":" in link.split("/")[0]:
                    continue
                name = unquote(urlsplit(link).path)
                base = root if name.startswith("/") else (root / item["path"]).parent
                source = (base / name.lstrip("/")).resolve()
                if root not in source.parents or media in source.parents or not source.is_file():
                    continue
                rel = source.relative_to(root)
                if rel.parts[0] not in {"entries", "notes", "memos", "images", "assets"}:
                    continue
                if any(p.startswith(".") for p in rel.parts):
                    continue
                if source.suffix.lower() in {".jpg", ".jpeg", ".gif", ".png", ".webp", ".avif"}:
                    yield rel, source


# Stage outside the served tree. Roll the directory back if the index cannot be installed.
media = dest.parent / "private" / "media"
if media == root or media in root.parents or any(media in (root / x["path"]).resolve().parents for x in items):
    parser.error("The content root and generated media directory must not overlap.")
if media.parent.is_symlink() or media.is_symlink() or (media.exists() and not media.is_dir()):
    parser.error("Expected a local, generated private/media directory.")
media.parent.mkdir(exist_ok=True)
with TemporaryDirectory(prefix=".reader-import-", dir=dest.parent.parent) as temp:
    stage = Path(temp)
    fresh, previous = stage / "media", stage / "previous"
    fresh.mkdir()
    for rel, source in dict(images()).items():
        target = fresh / rel
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, target)
    index = stage / "articles.json"
    index.write_text(json.dumps(items, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    # Preserve files that may be the only remaining copy, outside the served tree.
    if media.exists():
        backup = None
        for old in media.rglob("*"):
            if old.is_symlink():
                parser.error("Unexpected symlink in generated media.")
            if not old.is_file():
                continue
            rel = old.relative_to(media)
            if (fresh / rel).is_file() or (root / rel).is_file():
                continue
            if backup is None:
                backup = Path(mkdtemp(prefix=".reader-import-recovered-", dir=dest.parent.parent))
                print(f"Keeping unmatched media outside dist in {backup.name}")
            (backup / rel).parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(old, backup / rel)
        media.rename(previous)
    try:
        fresh.rename(media)
        index.replace(dest)
    except BaseException:
        if not fresh.exists():
            media.rename(fresh)
        if previous.exists():
            previous.rename(media)
        raise
print(f"Indexed {len(items)} documents in {dest}")
