"""Public-tree guard. Never print matching private bytes or paths."""
import hashlib
import json
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BANNED = re.compile(r'(^|/)(entries|notes|memos|private|\.openai|\.env[^/]*|articles\.json.*|owner\.id|credentials[^/]*)(/|$)|\.(?:pem|p12|key|zip|tar|gz|7z|sql|db|sqlite3?|bundle|gpg|age)$', re.I)
SECRET = re.compile(rb'github_pat_[\w]{20,}|gh[pousr]_[a-zA-Z0-9]{25,}|-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----|appgprj_[a-z0-9]{16,}|https?://[^/\s]+\.chatgpt\.site|data-content-repo\s*=\s*["\'][\w.-]+/[\w.-]+["\']|(?:AKIA|ASIA)[A-Z0-9]{16}|sk-(?:proj-)?[a-zA-Z0-9_-]{30,}')
MEDIA = {'.png','.jpg','.gif','.woff2','.webp','.jpeg','.avif','.mp4','.pdf','.ico'}

def guard(ok, reason):
    if not ok:
        raise ValueError('Public export refused: '+reason)

def audit():
    reviewed=json.loads((ROOT/'scripts/public-assets.json').read_text('utf8'))
    paths=subprocess.check_output(['git','ls-files','-z'],cwd=ROOT).decode().split('\0')[:-1]
    for name in paths:
        p=ROOT/name
        guard(not BANNED.search(name) and not p.is_symlink() and p.is_file(),'unexpected path or link')
        data=p.read_bytes()
        if p.suffix.lower() in MEDIA or name=='dist/example.json':
            guard(reviewed.get(name)==hashlib.sha256(data).hexdigest(),'unreviewed binary or sample change')
        else:
            guard(b'\x00' not in data and not SECRET.search(data.replace(b'data-content-repo="owner/repo"',b'').replace(b'data-content-repo="example/content"',b'')),'binary, hosting identity or possible credential')
            guard(not re.search(rb'"path"\s*:\s*"(entries|notes|memos)/[^"]+\.md"',data) or name.startswith('scripts/check-') or name in ("dist/example.json","docs/guide.zh-CN.md"),'possible embedded article index')
    guard(all(name in paths for name in reviewed),'missing reviewed asset')
    print('Public files, sample fingerprint and media checks passed')

if __name__=='__main__':
    audit()
