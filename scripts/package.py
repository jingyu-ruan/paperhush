"""Build a sample-only static release. The target directory must be new."""
from pathlib import Path
from shutil import copyfile
import sys
import hashlib
import subprocess
import json
import re
from audit import audit, guard

ROOT = Path(__file__).resolve().parents[1]
ASSETS = """
annotations.js annotations.css state.js
SansExtended.woff2 SerifExtended.woff2 gbSans-0.woff2 gbSans-1.woff2 gbSerif-0.woff2 gbSerif-1.woff2
index.html app.js breath.js controls.js editor.js fragment.js icons.js language.js
markdown-it.min.js navigation.js reading.js typography.js editor.css fragment.css
sand.css style.css extraSans-a81f3d96a9.woff2 extraSerif-9a418af6d9.woff2 geist.woff2 inter.woff2
lora.woff2 notosanssc.woff2 notoserifsc.woff2 mailang-20.svg wheat-a1.svg
wheat-a2.svg wheat-b1.svg wheat-b2.svg licenses.txt font-license.txt example.json
""".split()


def build(target):
    audit()
    source = ROOT / "dist"
    target.mkdir(parents=True, exist_ok=False)
    reviewed = json.loads((ROOT/'scripts/public-assets.json').read_text('utf8'))
    shards = sorted(Path(p).name for p in reviewed if re.fullmatch(r'dist/han(?:Sans|Serif)-[0-9]{2}\.woff2', p))
    referenced = re.findall(r'url\((han(?:Sans|Serif)-[0-9]{2}\.woff2)\)', (source/'style.css').read_text('utf8'))
    guard(shards and sorted(referenced) == shards, 'font shard manifest mismatch')
    assets = ASSETS + shards
    for name in assets:
        item = source / name
        if item.is_symlink() or not item.is_file():
            raise ValueError(name)
        copyfile(item, target / name)
    sample = target / "example.json"
    if not json.loads(sample.read_text(encoding="utf-8")):
        raise ValueError("Empty demo")
    copyfile(sample, target / "articles.json")
    html=(target/'index.html').read_text('utf8')
    guard(not re.search(r'data-(editable|content-repo|[a-z]+-sync)\b',html),'private feature enabled')
    app=(target/'app.js').read_text('utf8')
    themes=json.loads(re.sub(r"ui\('([^']+)','[^']+'\)",r"'\1'",app.split('const themes=',1)[1].split('const fonts=',1)[0]).replace("'",'"'))
    fonts=json.loads(app.split('const fonts=',1)[1].splitlines()[0].replace("'",'"'))
    contract=json.loads((ROOT/'docs/reader.json').read_text('utf8'))['contract']
    data=json.dumps(dict(themes=themes,fonts=fonts,contract=contract),ensure_ascii=False)
    page=(ROOT/'docs/system.html').read_text('utf8').replace('/*SYSTEM_DATA*/',data)
    (target/'design').mkdir()
    (target/'design/index.html').write_text(page,encoding='utf8')
    (target / ".nojekyll").touch()
    # Consumers can compare releases without downloading sample content.
    revision = subprocess.check_output(
        ["git", "rev-parse", "HEAD"], cwd=ROOT, text=True
    ).strip()
    files = {
        name: hashlib.sha256((target / name).read_bytes()).hexdigest()
        for name in sorted(assets)
        if name == "index.html" or name.endswith((".js", ".css", ".svg", ".woff2"))
    }
    manifest = dict(schema=1, revision=revision, files=files)
    (target / "reader-release.json").write_text(
        json.dumps(manifest, sort_keys=True) + "\n", encoding="utf8"
    )
    expected={"reader-release.json"}|set(assets)|{'articles.json','.nojekyll','design/index.html'}
    guard({p.relative_to(target).as_posix() for p in target.rglob('*') if p.is_file()}==expected,'extra files')
    guard((target/'articles.json').read_bytes()==(source/'example.json').read_bytes(),'sample mismatch')


if __name__ == "__main__":
    build(Path(sys.argv[1]))
