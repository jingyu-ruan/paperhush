"""Optional real Chromium checks. Serve only the public sample via intercepted requests."""
import json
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


def check_reading_controls(browser, errors):
    # Keep keyboard and decoration tests independent of the two-tab fixtures.
    ctx = browser.new_context(viewport={"width": 1280, "height": 800})
    ctx.route("**/*", fixture)
    items = json.loads((DIST / "example.json").read_text())
    items.append({"path": "entries/2025/04/2025-04-06-b.md", "md": "# 同一天\n\n短文。"})
    page = ctx.new_page()
    page.route("**/articles.json", lambda r: r.fulfill(json=items))
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(ORIGIN + "#/diary/2025-04-06")
    page.wait_for_selector(".wheat-end svg")
    page.evaluate("document.fonts.ready")
    press = page.keyboard.press
    query, clear = page.locator("#q"), page.locator("#clearQuery")
    query.fill("水珠")
    assert clear.is_visible()
    page.locator("h1").click()
    query.hover()
    assert clear.is_hidden()
    query.click()
    press("Tab")
    assert clear.evaluate("el => el.matches(':focus')")
    press("Enter")
    assert query.input_value() == "" and clear.is_hidden()
    assert query.evaluate("el => el.matches(':focus')")
    press("Escape")
    dice = page.locator("nav [data-act=random]")
    dice.hover()
    page.wait_for_selector("#shortcutHint:not([hidden])")
    assert page.locator("#shortcutHint").text_content() == "随机R"
    assert dice.locator("svg g").count() == 2
    page.mouse.move(640, 420)
    press("a")
    ends = page.locator("[data-number]").evaluate_all("""nodes => nodes.map(n =>
        n.getBoundingClientRect().right - parseFloat(getComputedStyle(n).paddingRight))""")
    assert len(ends) == 4 and max(ends) - min(ends) < 1
    press("Escape")
    press("c")
    assert page.evaluate("document.activeElement.dataset.period") == "month"
    for key in ("ArrowUp", "ArrowLeft", "ArrowDown", "ArrowLeft", "ArrowLeft", "ArrowDown"):
        press(key)
    assert page.evaluate("month") == "2024-02"
    press("ArrowLeft")
    assert page.evaluate("document.activeElement.dataset.date") == "2024-01-31"
    for key in ("ArrowRight", "ArrowUp", "ArrowRight", "ArrowRight", "ArrowUp", "ArrowRight",
                "ArrowDown", "ArrowDown"):
        press(key)
    assert page.evaluate("document.activeElement.dataset.date") == "2025-04-06"
    press("Enter")
    press("ArrowDown")
    assert page.evaluate("document.activeElement.matches('.day-list .row:last-child')")
    press("Escape")
    assert page.evaluate("box.open && document.activeElement.matches('.multiple')")
    press("Escape")
    page.evaluate("() => {stars=recent=docs.map(d=>d.path)}")
    for shortcut in ("h", "s"):
        press(shortcut)
        press("ArrowDown")
        assert page.evaluate("document.activeElement === box.querySelectorAll('.row')[1]")
        press("ArrowUp")
        assert page.evaluate("document.activeElement === box.querySelector('.row')")
        press("Escape")
    ctx.close()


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
    # Stretch only the public example, in memory. Search must leave the saved
    # paragraph intact even if the last hit scrolls to the end of the article.
    article = json.loads((DIST / "example.json").read_text())[0]
    article["md"] += "\n\n" + "测试段落。\n\n" * 100 + "末行命中"
    a.bring_to_front()
    a.route("**/articles.json", lambda route: route.fulfill(json=[article]))
    a.reload()
    a.wait_for_selector("h1")
    a.evaluate("document.fonts.ready")
    a.mouse.move(800, 400)
    a.mouse.wheel(0, 1750)
    a.wait_for_function("() => saved[cur.path]?.[0] > 10")
    previous = a.evaluate("saved[cur.path][0]")
    a.locator("#q").fill("末行命中")
    a.keyboard.press("Enter")
    a.wait_for_function("() => main.scrollTop > 2500")
    a.keyboard.press("Escape")
    a.reload()
    a.wait_for_selector("h1")
    a.evaluate("document.fonts.ready")
    a.wait_for_function("i => position()?.[0] === i", arg=previous)
    a.locator("#q").fill("。")
    a.keyboard.press("Enter")
    a.wait_for_function("() => matches.length > 100 && document.activeElement === main")
    a.keyboard.press("PageDown")
    a.wait_for_function("i => saved[cur.path]?.[0] > 0 && saved[cur.path][0] !== i", arg=previous)
    a.keyboard.press("Escape")
    for width in (760, 761, 935, 936, 1280):
        a.set_viewport_size({"width": width, "height": 800})
        a.wait_for_function("w => drawer === (w < 936)", arg=width)
        assert a.locator("article").bounding_box()["width"] >= 540
    check_reading_controls(browser, errors)
    assert not errors, errors
    browser.close()
    print("Chromium checks passed")
