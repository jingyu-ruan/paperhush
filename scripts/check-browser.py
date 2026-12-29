"""Optional real Chromium checks. Serve only the public sample via intercepted requests."""
from pathlib import Path
from shutil import which
from playwright.sync_api import sync_playwright

DIST = Path(__file__).resolve().parents[1] / "dist"
ORIGIN = "https://reader.test/"


def fixture(route):
    url = route.request.url
    if not url.startswith(ORIGIN):
        return route.abort()
    name = url[len(ORIGIN):] or "index.html"
    if name == "articles.json":
        name = "example.json"
    path = DIST / name
    if (name != path.name or path.is_symlink() or not path.is_file()
            or not (name in {"index.html", "example.json"} or path.suffix in {".js", ".css", ".woff2", ".svg"})):
        return route.abort()
    return route.fulfill(path=path)


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=which("chromium"))
    context = browser.new_context(viewport={"width": 1280, "height": 800})
    context.route("**/*", fixture)
    errors = []
    a, b = context.new_page(), context.new_page()
    for page, day in [(a, "04-06"), (b, "03-09")]:
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(ORIGIN + "#/diary/2025-" + day)
        page.wait_for_selector("h1")

    # Interleave two tabs without waiting for either operation between keys.
    for expected in [2, 0] * 5 + [2]:
        a.keyboard.press("b")
        b.keyboard.press("b")
        for page in (a, b):
            page.wait_for_function(
                "n => stars.length === n && loadStars().length === n",
                arg=expected, timeout=5000,
            )
    for page in (a, b):
        page.locator('[data-act=star][aria-label="取消收藏"]').wait_for()
        page.keyboard.press("s")
        page.locator("#box .collection:first-child .row").nth(1).wait_for()
        page.keyboard.press("Escape")
    a.keyboard.press("b")
    b.keyboard.press("s")
    b.locator("#box .collection:first-child .row").nth(1).wait_for(state="detached")
    b.keyboard.press("Escape")
    for page, label in [(a, "收藏"), (b, "取消收藏")]:
        page.reload()
        page.locator(f'[data-act=star][aria-label="{label}"]').wait_for()

    before = b.url
    b.keyboard.press("]")
    assert b.url == before
    a.keyboard.press("a")
    number = a.locator("[data-number=size]")
    number.fill("23")
    number.press("Escape")
    assert number.input_value() == "18"
    a.keyboard.press("Escape")
    a.keyboard.press("Shift+r")
    a.wait_for_selector("#fragment[open]")
    a.keyboard.press("Escape")
    a.wait_for_selector("#fragment", state="hidden")
    # Enter on an explicit control must keep its native activation.
    a.locator("#q").fill("的")
    a.locator("#q").press("Enter")
    count = a.evaluate("matches.length")
    assert count > 2
    a.locator('[data-act="previousMatch"]').press("Enter")
    assert a.evaluate("cursor") == count - 1
    a.locator('[data-act="clearMatches"]').press("Enter")
    assert a.evaluate("matches.length") == 0
    assert not errors, errors
    browser.close()
    print("Chromium checks passed")
