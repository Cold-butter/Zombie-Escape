"""v13: Demo / 5-day / 7-day menu → Start → tutorial → fog backstory → Day 1 card → the game.
The player demo runs 4 scenes and at most 1 mini game, ends with a scratch, the 3-beat cliffhanger and TO BE CONTINUED.
Screenshots go to tests/screens/v13_*.png."""
import functools, http.server, os, threading, time
from playwright.sync_api import sync_playwright

WEB = os.path.join(os.path.dirname(__file__), "..", "web")
OUT = os.path.join(os.path.dirname(__file__), "screens")


def serve():
    http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
    h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=WEB)
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 8790), h)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


def through_intro(pg, errors, tag):
    pg.wait_for_selector(".tut", timeout=8000); pg.wait_for_timeout(800)   # v17.1: pop-ups, then practice on the real game screen
    pg.screenshot(path=os.path.join(OUT, f"v13_{tag}_tutorial.png"))
    for _ in range(2):                                   # what's where, then points and luck
        pg.click("#t-next"); pg.wait_for_timeout(300)
    pg.wait_for_timeout(500)
    for _ in range(3):                                   # three practice scenes
        pg.wait_for_selector("#screen button.opt", timeout=4000)
        pg.locator("#screen button.opt").first.click(); pg.wait_for_selector(".changed-tag", timeout=4000)
        pg.wait_for_timeout(300); pg.click("#t-next"); pg.wait_for_timeout(700)
    pg.screenshot(path=os.path.join(OUT, f"v13_{tag}_practice.png"))
    pg.click("#t-next")                                  # "You're ready" → start
    pg.wait_for_selector(".story", timeout=5000); pg.wait_for_timeout(2600)
    pg.screenshot(path=os.path.join(OUT, f"v13_{tag}_story.png"))
    texts = []
    for i in range(3):
        pg.click("#st-next"); pg.wait_for_timeout(150)  # first click shows the whole text
        texts.append(pg.locator("#st-body").inner_text())
        if i == 2: pg.screenshot(path=os.path.join(OUT, f"v13_{tag}_story3.png"))
        pg.click("#st-next"); pg.wait_for_timeout(300)
    if not texts[0].startswith("The outbreak began in rural Nebraska") or "attack anyone nearby." not in texts[2]:
        errors.append("backstory text not shown exactly")
    if any(c in t for t in texts for c in "#%~@"): errors.append("a static glitch was left in the backstory text")
    pg.wait_for_selector(".daytext", timeout=5000); pg.wait_for_timeout(1200)
    pg.screenshot(path=os.path.join(OUT, f"v13_{tag}_day1.png"))
    if "Day 1" not in pg.locator(".daytext").inner_text(): errors.append("no Day 1 card")
    pg.wait_for_selector(".curtain", state="detached", timeout=9000)


def main():
    os.makedirs(OUT, exist_ok=True); srv = serve(); errors = []
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 1440, "height": 900}); pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.goto("http://127.0.0.1:8790/index.html"); pg.wait_for_timeout(600)
        pg.click("#home-start"); pg.wait_for_timeout(1000)   # v16: the home screen comes first
        order = [pg.locator("#mDemo").locator("xpath=..").locator("button").nth(i).inner_text() for i in range(3)]
        if order != ["Demo", "5 days", "7 days"]: errors.append(f"menu order {order}")
        if not pg.locator("#start-go[disabled]").count(): errors.append("Start game should wait for a route")
        # ---- the player demo
        pg.click("#mDemo"); pg.locator(".city").nth(2).click(); pg.wait_for_timeout(200)
        pg.screenshot(path=os.path.join(OUT, "v13_menu.png"))
        pg.click("#start-go")
        through_intro(pg, errors, "demo")
        scenes, games, t0 = 0, 0, time.time()
        pg.evaluate("() => { window.__ZE_SIM_MINIGAMES = true; }")
        while time.time() - t0 < 120:
            if pg.locator(".cliff").count(): break
            tv = pg.locator(".tipveil button")
            if tv.count(): tv.first.click(); pg.wait_for_timeout(200); continue
            if pg.locator("button.opt:not([disabled])").count():
                scenes += 1; pg.locator("button.opt:not([disabled])").first.click(); pg.wait_for_timeout(500); continue
            if pg.locator(".curtain").count():
                info = pg.evaluate("() => [...document.querySelectorAll('.curtain')].map(c => [getComputedStyle(c).opacity, c.style.zIndex, c.innerText.slice(0,40)])")
                stuck = getattr(main, "_stuck", 0) + 1; main._stuck = stuck
                if stuck == 60: errors.append(f"a black curtain stayed up: {info}")
                pg.wait_for_timeout(250); continue
            c = pg.locator("#screen .controls .btn:not(.ghost)")
            if c.count():
                try: c.first.click(timeout=8000)
                except Exception:
                    print("BTN", pg.evaluate("() => { const b = document.querySelector('#screen .controls .btn:not(.ghost)'); return b ? [b.outerHTML.slice(0, 200), b.disabled, JSON.stringify(b.getBoundingClientRect()), getComputedStyle(b).visibility, b.closest('.card') && b.closest('.card').className] : null }"), pg.locator("button.opt").count(), pg.locator("button.opt[disabled]").count())
                    info = pg.evaluate("() => [document.getAnimations().map(a => (a.effect && a.effect.target && (a.effect.target.id || a.effect.target.className)) + ':' + (a.animationName || 'js')).join(', '), document.querySelector('#screen').innerText.slice(0, 200)]")
                    errors.append(f"Continue button never settled: {info}"); print("UNSETTLED", info); break
                pg.wait_for_timeout(400); continue
            pg.wait_for_timeout(250)
        games = pg.evaluate("() => window.__ZE_TEST.trace().games.length")
        if scenes > 5: errors.append(f"demo had {scenes} scenes")
        if games > 1: errors.append(f"demo had {games} mini games")
        if not pg.locator(".cliff").count(): errors.append("no cliffhanger")
        pg.wait_for_timeout(1500); pg.screenshot(path=os.path.join(OUT, "v13_cliff1.png"))
        pg.wait_for_selector(".tbc", timeout=15000); pg.screenshot(path=os.path.join(OUT, "v13_tbc.png"))
        # v24: the gold "See your demo stats" button opens the demo's own end-of-run stats with tips
        pg.wait_for_timeout(1000); pg.click("#tbc-stats"); pg.wait_for_timeout(1500)
        if not pg.locator(".demo-stats .score-reveal").count(): errors.append("demo stats: no score")
        if not pg.locator(".demo-stats .outlook").count(): errors.append("demo stats: no outlook")
        if pg.locator(".demo-stats .ds-tips li").count() < 2: errors.append("demo stats: fewer than 2 tips")
        if pg.locator(".demo-stats .ds-choices").count(): errors.append("demo stats: choices bar shown to a player")
        pg.wait_for_selector(".demo-stats .o-ar-grid", timeout=20000)   # v25: 2 best and 2 avoid areas
        if pg.locator(".demo-stats .o-ar li").count() != 4: errors.append("demo stats: not 2 best + 2 avoid areas")
        if pg.locator(".demo-stats .outlook-dev").count(): errors.append("demo stats: developer box shown to a player")
        pg.screenshot(path=os.path.join(OUT, "v13_demo_stats.png"))
        pg.click("#ds-back"); pg.wait_for_timeout(300)
        print("demo scenes:", scenes, "mini games:", games)
        # ---- a normal 7-day run: the same intro, then the game screen
        pg.click("#tbc-7"); pg.wait_for_timeout(300); pg.locator(".city").nth(0).click(); pg.click("#start-go")
        pg.wait_for_selector(".tut"); pg.click("#t-skip")            # skipping the tutorial is allowed
        pg.wait_for_timeout(650)   # v17: the practice screen fades to black first
        # v13.3: from here until the dashboard fades in, something black must cover the screen the whole time
        COVER = "() => [...document.querySelectorAll('.curtain,.story,.stage-over')].some(e => getComputedStyle(e).opacity > 0.95 && e.getBoundingClientRect().width >= innerWidth - 1)"
        def watch(ms):
            for _ in range(ms // 80):
                if not pg.evaluate(COVER) and pg.locator(".curtain").count(): errors.append("the dashboard showed between intro screens"); return
                pg.wait_for_timeout(80)
        watch(900)
        pg.wait_for_selector(".story", timeout=5000); pg.wait_for_timeout(1900); pg.click("#st-skip")
        watch(1500)
        pg.wait_for_selector(".daytext", timeout=6000); pg.wait_for_selector(".curtain", state="detached", timeout=9000)
        pg.wait_for_timeout(600); pg.screenshot(path=os.path.join(OUT, "v13_game_start.png"))
        if not pg.locator("#breaking:not(.hidden)").count(): errors.append("no BREAKING banner at the start")
        if pg.evaluate("() => document.documentElement.scrollHeight") > 905: errors.append("the game screen scrolls")
        b.close()
    srv.shutdown()
    print("errors:", errors or "none")
    assert not errors, errors


if __name__ == "__main__":
    main()
