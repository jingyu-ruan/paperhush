"""Serve the audited public package only, on loopback."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory
from package import build

if __name__ == '__main__':
    with TemporaryDirectory() as directory:
        root = Path(directory) / 'public'
        build(root)
        handler = partial(SimpleHTTPRequestHandler, directory=str(root))
        with ThreadingHTTPServer(('127.0.0.1', 8080), handler) as server:
            print('http://127.0.0.1:8080/', flush=True)
            try:
                server.serve_forever()
            except KeyboardInterrupt:
                pass
