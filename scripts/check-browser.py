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


def check_local_notes(browser, errors):
    for motion in ("reduce", "no-preference"):
        ctx = browser.new_context(reduced_motion=motion)
        ctx.route("**/*", fixture)
        page = ctx.new_page()
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("request", lambda req: errors.append(req.url) if "/api/" in req.url else None)
        page.set_default_timeout(8000)
        page.goto(ORIGIN + "#/diary/2025-04-06")
        page.wait_for_selector(".prose p")
        page.evaluate("""() => {
          const text=document.querySelector('.prose p').firstChild
          const range=new Range()
          range.setStart(text,0)
          range.setEnd(text,2)
          getSelection().removeAllRanges()
          getSelection().addRange(range)
        }""")
        page.locator("#notePen").click()
        editor = page.locator("#noteEditor textarea")
        editor.fill("本机脚注测试")
        editor.press("Enter")
        page.locator(".notes li").first.wait_for()
        assert page.locator(".notes li").first.inner_text().find("本机脚注测试") >= 0
        page.reload()
        page.wait_for_selector("sup [data-sync=local]")
        assert page.locator(".prose sup a").all_text_contents() == ["[1]", "[2]"]
        assert page.locator(".notes li").first.inner_text().find("本机脚注测试") >= 0
        page.keyboard.press("Shift+r")
        page.wait_for_selector("#fragment[open]")
        page.keyboard.press("Escape")
        page.wait_for_selector("#fragment", state="hidden")
        ctx.close()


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
    hint = page.locator("#search kbd")
    for width in (420, 292, 220):
        page.evaluate("w => width(w)", width)
        assert hint.is_visible() and clear.is_hidden()
    assert page.locator("#resize").bounding_box()["width"] >= 16
    query.fill("水珠")
    assert clear.is_visible() and hint.is_hidden()
    page.locator("h1").click()
    query.hover()
    assert clear.is_hidden() and hint.is_hidden()
    query.click()
    press("Tab")
    assert clear.evaluate("el => el.matches(':focus')")
    press("Enter")
    assert query.input_value() == "" and clear.is_hidden()
    assert query.evaluate("el => el.matches(':focus')")
    assert hint.is_visible()
    query.fill("。")
    assert query.get_attribute("aria-expanded") == "true"
    assert page.locator("#list [role=option]").count() > 1
    first = query.get_attribute("aria-activedescendant")
    press("ArrowDown")
    picked = page.locator("#list .picked[aria-selected=true]")
    assert first and picked.get_attribute("id") != first
    assert picked.get_attribute("id") == query.get_attribute("aria-activedescendant")
    assert page.locator("#list [aria-selected=true]").count() == 1
    assert query.evaluate("el => el.matches(':focus')")
    query.fill("无匹配的测试短语")
    assert query.get_attribute("aria-expanded") == "false"
    assert query.get_attribute("aria-activedescendant") is None
    assert page.locator("#list").get_attribute("role") is None
    press("Escape")
    press("r")
    assert query.input_value() == "r"
    press("Escape")
    press("Escape")
    page.evaluate("width(292)")
    dice = page.locator("nav [data-act=random]")
    dice.hover()
    page.wait_for_selector("#shortcutHint:not([hidden])")
    assert page.locator("#shortcutHint").text_content() == "随机R"
    assert dice.locator("svg g").count() == 2
    page.mouse.move(640, 420)
    press("a")
    ends = page.locator("[data-number]").evaluate_all("""nodes => nodes.map(n =>
        n.getBoundingClientRect().right - parseFloat(getComputedStyle(n).paddingRight))""")
    assert page.locator('[data-field=measure]').inner_text().strip() == "行宽"
    assert len(ends) == 4 and max(ends) - min(ends) < 1
    press("Escape")
    press("c")
    assert page.evaluate("document.activeElement.dataset.date") == "2025-04-06"
    press("ArrowRight")
    assert page.evaluate("document.activeElement.dataset.date") == "2025-04-06"
    press("ArrowUp")
    assert page.evaluate("document.activeElement.dataset.act") == "month:2025-05"
    press("ArrowDown")
    assert page.evaluate("document.activeElement.dataset.date") == "2025-04-06"
    press("ArrowDown")
    assert page.evaluate("document.activeElement.dataset.date") == "2025-04-13"
    press("ArrowUp")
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
    # The original page and reading history must survive a held R and its repeats.
    original = page.evaluate("[cur.path, recent]")
    page.keyboard.down("r")
    page.keyboard.down("r")
    page.wait_for_selector("#fragment[open]", timeout=3000)
    page.keyboard.up("r")
    press("Escape")
    page.wait_for_selector("#fragment", state="hidden")
    assert page.evaluate("[cur.path, recent]") == original
    page.keyboard.down("r")
    press("Escape")
    page.keyboard.up("r")
    assert page.evaluate("cur.path") == original[0]
    page.keyboard.down("r")
    assert page.evaluate("cur.path") == original[0]
    page.keyboard.up("r")
    assert page.evaluate("cur.path") != original[0]

    page.set_viewport_size({"width": 390, "height": 844})
    side = page.locator("header [data-act=side]")
    page.wait_for_function("() => drawer")
    assert side.get_attribute("aria-controls") == "side"
    assert side.get_attribute("aria-expanded") == "false"
    press("Control+Backslash")
    assert side.get_attribute("aria-expanded") == "true"
    assert page.locator("#list [aria-current=page]").evaluate("el => el.matches(':focus')")
    press("Escape")
    assert side.evaluate("el => el.matches(':focus')")
    press("Control+k")
    assert query.evaluate("el => el.matches(':focus')") and hint.is_visible()
    press("Escape")
    assert side.get_attribute("aria-expanded") == "false"
    assert side.evaluate("el => el.matches(':focus')")
    ctx.close()



def check_editing(browser, errors):
    # Inject an opt-in host, intercept its writes and use only public examples.
    samples = json.loads((DIST / 'example.json').read_text())
    doc = samples[0]
    doc['md'] = (doc['md'].replace('\n', '\r\n') +
                 '\r\n\r\n[链接](https://example.org) 与 **加粗**。\r\n\r\n'
                 + '测试段落。\r\n\r\n' * 45)
    original = doc['md']
    requests = []
    ctx = browser.new_context(viewport={'width': 1280, 'height': 800}, reduced_motion='reduce')
    ctx.route('**/*', fixture)
    page = ctx.new_page()
    page.set_default_timeout(5000)
    page.on('pageerror', lambda e: errors.append(str(e)))

    def host(r):
        html = (DIST / 'index.html').read_text()
        r.fulfill(content_type='text/html', body=html.replace('<html ', '<html data-content-repo="example/content" data-editable '))

    def save(r):
        edit = r.request.post_data_json
        requests.append(edit)
        if len(requests) == 1:
            return r.fulfill(status=409, json={})
        assert edit['base'] == doc['md']
        doc['md'] = edit['next']
        r.fulfill(json={'commit': 'test'})

    ctx.route('https://github.com/example/content/**', lambda r: r.fulfill(body='Example'))
    page.route(ORIGIN, host)
    page.route('**/articles.json', lambda r: r.fulfill(json=samples))
    page.route('**/api/edit', save)
    page.goto(ORIGIN + '#/diary/2025-04-06')
    edit = page.locator('[data-act=edit]')
    edit.wait_for()
    page.evaluate('document.fonts.ready')
    assert page.locator('.original').get_attribute('href').endswith('/blob/main/' + doc['path'])
    assert not page.locator('.editText, .crumb, #backTop').count()
    link = page.get_by_role('link', name='查看原文', exact=True)
    assert link.get_attribute('target') == '_blank'
    for control, key, label in [(link, 'O', '查看原文'), (edit, 'E', '编辑正文')]:
        assert control.get_attribute('aria-keyshortcuts') == key
        control.hover()
        page.get_by_role('tooltip').filter(has_text=label + key).wait_for()
    page.mouse.move(640, 350)
    page.keyboard.down('Control')
    page.wait_for_selector('body.showKeys')
    for control, key in [(link, 'O'), (edit, 'E')]:
        assert control.evaluate("el => getComputedStyle(el,'::before').content") == '"' + key + '"'
    page.keyboard.up('Control')
    with ctx.expect_page(timeout=5000) as opened:
        page.keyboard.press('o')
    opened.value.wait_for_load_state()
    assert opened.value.url == link.get_attribute('href')
    opened.value.close()
    page.bring_to_front()
    query = page.locator('#q')
    query.press_sequentially('oe')
    assert query.input_value() == 'oe' and len(ctx.pages) == 1
    query.press('Escape')
    query.press('Escape')
    assert not page.locator('.editText').count()
    for key in ('e', 'o'):
        for option in ('repeat', 'isComposing'):
            page.locator('main').dispatch_event('keydown', {'key': key, option: True})
    assert not page.locator('.editText').count() and len(ctx.pages) == 1
    date = page.locator('#readingContext')
    assert date.is_hidden()
    page.locator('header [data-act=side]').click()
    page.evaluate('main.scrollTop=700')
    page.wait_for_function('() => !document.querySelector("#readingContext").hidden')
    page.evaluate('main.scrollTop=0')
    page.wait_for_function('() => document.querySelector("#readingContext").hidden')
    page.locator('header [data-act=side]').click()
    old = page.locator('.prose > p').first.bounding_box()
    page.keyboard.press('e')
    apple = page.evaluate("/^Mac/i.test(navigator.platform)")
    assert edit.get_attribute('aria-keyshortcuts') == ('Meta+Enter' if apple else 'Control+Enter')
    assert edit.get_attribute('data-tip') == ('⌘ Enter' if apple else 'Ctrl Enter')
    first = page.locator('.editText').first
    assert first.input_value().startswith('书店')
    after = first.bounding_box()
    assert abs(old['y'] - after['y']) < 2 and abs(old['height'] - after['height']) < 2, (old, after)
    first.press('Control+Enter')
    assert edit.get_attribute('aria-keyshortcuts') == 'E'
    assert not requests
    edit.click()
    first.press('Control+End')
    first.press('Enter')
    assert first.input_value().endswith('\n\n')
    first.press('Control+z')
    assert not first.input_value().endswith('\n')
    first.press('Control+Home')
    page.keyboard.insert_text('新句。')
    first.press_sequentially('oe')
    assert first.input_value().startswith('新句。oe书店') and len(ctx.pages) == 1
    first.press('Backspace')
    first.press('Backspace')
    first.press('r')
    assert first.input_value().startswith('新句。r书店')
    page.locator('.editPreview').filter(has_text='加粗').click()
    rich = page.locator('.editText').nth(1)
    assert '**加粗**' in rich.input_value()
    rich.fill(rich.input_value().replace('加粗', '强调'))
    edit.click()
    page.get_by_text('复制草稿').wait_for()
    assert first.input_value().startswith('新句。r')
    assert requests[0]['next'] == original.replace('书店', '新句。r书店', 1).replace('**加粗**','**强调**')
    edit.click()
    page.get_by_text('已保存到 GitHub').wait_for()
    assert not page.locator('.editText').count()
    assert page.locator('strong').first.inner_text() == '强调'
    assert page.locator('sup a').count() == 1
    page.evaluate('main.scrollTop=800')
    page.mouse.move(600, 20)
    page.wait_for_timeout(100)
    top = page.evaluate('main.scrollTop')
    edit.click()
    assert abs(page.evaluate('main.scrollTop') - top) < 3
    for width in (320, 390, 768, 1280):
        page.set_viewport_size({'width': width, 'height': 800})
        assert page.evaluate('header.scrollWidth <= header.clientWidth'), width
    first.fill('切换文章')
    page.locator('#list .row:not(.active)').first.click()
    page.wait_for_function('() => cur.date !== "2025-04-06"')
    assert len(requests) == 3 and '切换文章' in requests[-1]['next']
    assert not page.locator('.editText').count()
    assert link.get_attribute('aria-keyshortcuts') == 'O'
    assert edit.get_attribute('aria-keyshortcuts') == 'E'
    assert not link.get_attribute('href').endswith(doc['path'])
    ctx.close()


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=which("chromium"))
    errors = []
    check_editing(browser, errors)
    context = browser.new_context(viewport={"width": 1280, "height": 800})
    context.route("**/*", fixture)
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
    check_local_notes(browser, errors)
    check_reading_controls(browser, errors)
    assert not errors, errors
    browser.close()
    print("Chromium checks passed")
