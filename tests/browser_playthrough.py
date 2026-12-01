"""Plays the web game in headless Chrome: full trips on every route, checks for page errors, screenshots."""
import os, sys, threading, http.server, functools, json
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WEB = os.path.join(ROOT, "web")
OUT = os.path.join(ROOT, "reports", "screenshots")
os.makedirs(OUT, exist_ok=True)


def serve():
    h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=WEB)
    h.log_message = lambda *a: None
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 8765), h)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


def main():
    srv = serve()
    errors, results = [], []
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=os.environ.get("CHROME") or None)
        page = b.new_page(viewport={"width": 1280, "height": 900})
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" and "Failed to load resource" not in m.text and "ERR_" not in m.text else None)
        cities = ["NYC", "BOS", "PIT", "SLC", "JAC", "SEA", "AUS"]
        runs = [(m, ci, code) for m in (7, 5) for ci, code in enumerate(cities)]
        for m, ci, code in runs:
            page.goto("http://127.0.0.1:8765/index.html")
            page.evaluate("() => { window.__ZE_SIM_MINIGAMES = true; localStorage.setItem('ze_seen_howto', 'true');localStorage.setItem('ze_test_quick','1'); return 1; }")
            if ci == 1:   # one route per mode in developer mode, then switch it off and on with the toggle (v16: Settings is a page off the home screen)
                page.click("#home-settings"); page.wait_for_timeout(900); page.fill("#devpw", "$@lt3d_Butter"); page.click("#devgo")
                assert page.locator("#dev-toggle").is_checked()
                page.click("#dev-toggle-row"); assert not page.locator("#dev-toggle").is_checked()
                page.click("#dev-toggle-row"); assert page.locator("#dev-toggle").is_checked()
                page.click("#settings-screen [data-back]"); page.wait_for_timeout(900)
            page.click("#home-start"); page.wait_for_timeout(900)   # v16: home screen first, then the Start screen
            page.click("#m5" if m == 5 else "#m7")
            if ci == 0:
                page.wait_for_timeout(600)
                page.screenshot(path=os.path.join(OUT, f"title_{m}.png"), full_page=True)
            page.locator(".city").nth(ci).click()
            shots, paused_once = 0, False
            for step in range(500):
                if page.locator(".end .three").count():
                    break
                if page.locator(".curtain").count(): page.wait_for_timeout(200); continue   # v13.3: a new day is fading in
                opt = page.locator("button.opt:not([disabled])")
                if opt.count():
                    n_all = page.locator("button.opt").count()
                    if n_all < 4 and "Side mission" not in page.locator("button.opt").first.locator("xpath=ancestor::*[contains(@class,'card')][1]").inner_text(): errors.append(f"only {n_all} choices: " + page.locator("button.opt").first.locator("xpath=ancestor::*[contains(@class,'card')][1]").inner_text()[:160].replace("\n", " | "))
                    if ci in (0, 1) and shots == 0:
                        page.screenshot(path=os.path.join(OUT, f"scene_{m}{'_dev' if ci == 1 else ''}.png"), full_page=True); shots += 1
                    if ci == 0 and not paused_once and step > 3:
                        page.keyboard.press("p"); page.wait_for_timeout(200)
                        if not page.locator("#veil").count(): errors.append("pause veil missing")
                        if page.locator("button.opt").first.is_visible() and page.locator("#veil").count() == 0: errors.append("scene visible while paused")
                        page.screenshot(path=os.path.join(OUT, f"paused_{m}.png"), full_page=True)
                        page.keyboard.press("p"); page.wait_for_timeout(200)
                        if not page.locator("#pausebtn").is_disabled(): errors.append("no pause cooldown")
                        paused_once = True
                    if ci == 2 and not paused_once and step > 3:   # pause -> exit to main menu -> start the same city again
                        page.keyboard.press("p"); page.wait_for_timeout(200)
                        page.click("text=Exit to main menu"); page.click("text=Yes, exit"); page.wait_for_timeout(1000)   # v16: the menu fades in
                        if page.locator("#home.hidden").count(): errors.append("exit to menu failed")
                        paused_once = True
                        page.click("#home-start"); page.wait_for_timeout(900)
                        page.locator(".city").nth(ci).click(); page.wait_for_timeout(300)
                        continue
                    if ci == 3 and step == 2:   # settings: unit switch updates the scene text in place
                        before = page.locator("#screen").inner_text()
                        page.click("#setbtn"); page.click("#s-metric"); page.click("#s-close"); page.wait_for_timeout(100)
                        after = page.locator("#screen").inner_text()
                        if page.locator("#screen span.u").count() and before == after: errors.append("unit switch did not update scene text")
                        page.click("#setbtn"); page.click("#s-metric"); page.click("#s-close")
                    if ci == 4 and step == 3:   # main menu button asks first; "Keep playing" returns to the scene
                        page.click("#menubtn"); page.wait_for_timeout(100)
                        if not page.locator("text=Your current game will not be saved").count(): errors.append("menu confirm missing")
                        page.click("#m-no"); page.wait_for_timeout(100)
                        if not page.locator("#modal.hidden").count(): errors.append("menu modal did not close")
                    opt.nth(step % opt.count()).click()
                    page.wait_for_timeout(260)
                    continue
                btn = page.locator("#screen button.btn:not(.ghost)")
                if btn.count():
                    if ci in (0, 1) and shots == 1 and page.locator(".tiles").count() and page.locator(".chose").count():
                        page.screenshot(path=os.path.join(OUT, f"dashboard_{m}{'_dev' if ci == 1 else ''}.png"), full_page=True); shots += 1
                        if ci == 0 and page.locator(".pill, .rating").count(): errors.append("rating shown after choice")
                    if ci == 0 and page.locator("#outbreak:not(.hidden)").count() and "ended" not in btn.first.inner_text().lower():
                        errors.append("SEIR panel visible during player-mode play: " + btn.first.inner_text() + " | " + page.locator("#screen").inner_text()[:200].replace("\n"," / "))
                    btn.first.click()
                    continue
                page.wait_for_timeout(150)
            page.wait_for_selector(".end .three", timeout=30000)
            page.wait_for_timeout(500)
            page.wait_for_selector(".end .cmp h3", state="attached", timeout=15000)
            page.wait_for_selector(".end details.more", state="attached", timeout=15000)
            ended = page.locator(".end h2.verdict").inner_text()
            if "survived" not in ended.lower() and "made it" not in ended.lower() and not page.locator(".end .cause").count(): errors.append(f"no cause shown for {code} {ended}")
            was = page.locator(".end details.more[open]").count()
            page.click(".end .controls button:nth-child(3)"); page.wait_for_timeout(200)
            if page.locator(".end details.more[open]").count() == was: errors.append("details button did nothing")
            if was: page.click(".end .controls button:nth-child(3)")
            cause = page.locator(".end .cause .tag").inner_text() if page.locator(".end .cause .tag").count() else ""
            results.append((m, code, ended, page.locator(".end .cmp, .end .sec h3").first.inner_text(), cause))
            if ci == 0:
                page.screenshot(path=os.path.join(OUT, f"end_{m}.png"), full_page=True)
        b.close()
    srv.shutdown()
    for r in results:
        print(*r)
    print("page errors:", errors or "none")
    return 1 if errors or len(results) != 14 else 0


if __name__ == "__main__":
    sys.exit(main())
