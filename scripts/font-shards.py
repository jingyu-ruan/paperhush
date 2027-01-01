"""Build optional Han WOFF2 shards. See docs/verification.md for sources."""
import hashlib
import json
from pathlib import Path
import sys
from shutil import copyfile

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / 'dist'
SOURCES = {
    'Sans': 'a3041811a78c361b1de50f953c805e0244951c21c5bd412f7232ef0d899af0da',
    'Serif': '050080d9255a86808f2945bffac582b31ef32bc36411ce29563b4961670c66f9',
}


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def han(cp):
    return (cp == 0x3007 or 0x3400 <= cp <= 0x4dbf or 0x4e00 <= cp <= 0x9fff
            or 0xf900 <= cp <= 0xfaff or 0x20000 <= cp <= 0x323af)


def ranges(points):
    out = []
    for cp in sorted(points):
        if out and out[-1][1] == cp - 1:
            out[-1][1] = cp
        else:
            out.append([cp, cp])
    return ','.join(f'U+{a:X}' if a == b else f'U+{a:X}-{b:X}' for a, b in out)


def build(style, src, out):
    if sha(src) != SOURCES[style]:
        raise ValueError('Unexpected upstream font')
    names = ['noto'+style.lower()+'sc', style+'Extended', 'gb'+style+'-0', 'gb'+style+'-1',
             next(DIST.glob('extra'+style+'-*.woff2')).stem]
    covered = set()
    for name in names:
        covered.update(TTFont(DIST/(name+'.woff2')).getBestCmap())
    points = sorted(c for c in TTFont(src).getBestCmap() if han(c) and c not in covered)
    options = subset.Options()
    options.hinting = False
    options.layout_features = []
    options.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14, 16, 17, 25]
    rules = []
    for start in range(0, len(points), 512):
        chunk = points[start:start+512]
        file = out / f'han{style}-{start//512:02}.woff2'
        font = TTFont(src, recalcTimestamp=False)
        sub = subset.Subsetter(options=options)
        sub.populate(unicodes=chunk)
        sub.subset(font)
        font.flavor = 'woff2'
        font.save(file)
        check = TTFont(file)
        if sorted(check.getBestCmap()) != chunk or 'fvar' not in check or file.stat().st_size > 512*1024:
            raise ValueError(file.name)
        weight = 100 if style == 'Sans' else 200
        rules.append(f'@font-face{{font-family:Extra{style};src:url({file.name});font-weight:{weight} 900;font-display:swap;unicode-range:{ranges(chunk)}}}')
        print(file.name, len(chunk), file.stat().st_size, flush=True)
    (out/(style+'.css')).write_text('\n'.join(rules)+'\n', encoding='utf8')


def install(out):
    manifest = ROOT / 'scripts/public-assets.json'
    hashes = json.loads(manifest.read_text('utf8'))
    css = DIST / 'style.css'
    start = '/* On-demand Han coverage */'
    text = css.read_text('utf8').split(start)[0].rstrip() + '\n' + start + '\n'
    for family in SOURCES:
        text += (out/(family+'.css')).read_text('utf8')
        for file in sorted(out.glob(f'han{family}-??.woff2')):
            if f'url({file.name})' not in text:
                raise ValueError('Unexpected shard: '+file.name)
            copyfile(file, DIST/file.name)
            hashes['dist/'+file.name] = sha(file)
    css.write_text(text, encoding='utf8')
    manifest.write_text(json.dumps(hashes, indent=2, sort_keys=True)+'\n', encoding='utf8')


if __name__ == '__main__':
    if sys.argv[1] == 'install':
        install(Path(sys.argv[2]))
    else:
        style, source, out = sys.argv[1:]
        build(style, Path(source), Path(out))
