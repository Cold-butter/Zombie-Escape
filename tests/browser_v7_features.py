"""v7 features in the browser: settings gear + developer mode + live odds, mini game retry, points and breakdown,
name entry and group turns. (The class scoreboard was removed in v14.3; this checks it is gone.)"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from browser_playthrough import serve
from playwright.sync_api import sync_playwright

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "reports", "screenshots")


def play_to_end(page, errors, max_steps=1500, shots=None):
    for step in range(max_steps):
        if page.locator(".end .breakdown").count() or page.locator(".end").count():   # v12: the end screen is ready instantly now
            return True
        if page.locator(".curtain").count(): page.wait_for_timeout(200); continue   # v13.3: a new day is fading in
        opt = page.locator("button.opt:not([disabled])")
        if opt.count():
            opt.nth(step % opt.count()).click(); page.wait_for_timeout(150); continue
        btn = page.locator("#screen button.btn:not(.ghost)")
        if btn.count():
            if shots is not None and "Try again" in btn.first.inner_text() and "retry" not in shots:
                page.screenshot(path=os.path.join(OUT, "v7_retry.png")); shots.add("retry")
            btn.first.click(); page.wait_for_timeout(60); continue
        page.wait_for_timeout(120)
    errors.append("run did not finish"); return False


def main():
    srv = serve(); errors = []; shots = set()
    with sync_playwright() as p:
        b = p.chromium.launch()
        page = b.new_page(viewport={"width": 1280, "height": 900})
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto("http://127.0.0.1:8765/index.html")
        # first visit: the how-to card shows before the first game
        page.evaluate("() => { window.__ZE_SIM_MINIGAMES = 'lose'; localStorage.setItem('ze_test_quick','1'); }")   # v13: the tutorial and story are tested in browser_v13_flow.py
        page.screenshot(path=os.path.join(OUT, "v7_title.png"), full_page=True)
        page.locator(".city").nth(0).click(); page.wait_for_timeout(500)
        # player mode: score counter, no dice roll text, retry offered after a loss
        play_to_end(page, errors, shots=shots)
        if "retry" not in shots: errors.append("no retry offered after a lost mini game")
        if not page.locator(".end .title-badge").count(): errors.append("no title on the end screen")
        page.wait_for_selector(".end .rank-banner b", timeout=15000)
        if page.locator(".name-entry input").count():
            page.fill(".name-entry input", "Tester"); page.click(".name-entry button"); page.wait_for_timeout(300)
            if not page.locator(".name-entry >> text=Saved.").count(): errors.append("nickname not saved")
        page.wait_for_timeout(1500)
        page.screenshot(path=os.path.join(OUT, "v7_end.png"), full_page=True)
        # developer mode via the gear: live odds appear during play
        page.goto("http://127.0.0.1:8765/index.html")
        page.evaluate("() => { window.__ZE_SIM_MINIGAMES = true; }")
        page.click("#gear"); page.fill("#devpw", "$@lt3d_Butter"); page.click("#devgo")
        if not page.locator("#presenter:not(.hidden)").count(): errors.append("presenter tools hidden in developer mode")
        if page.locator("#p-session, #p-board").count(): errors.append("class session controls are still in settings")
        page.click("#s-close")
        page.locator(".city").nth(2).click(); page.wait_for_timeout(300)
        for _ in range(8):
            if page.locator(".curtain").count(): page.wait_for_timeout(200); continue   # v13.3: a new day is fading in
            opt = page.locator("button.opt:not([disabled])")
            if opt.count(): opt.first.click(); page.wait_for_timeout(300)
            btn = page.locator("#screen button.btn:not(.ghost)")
            if btn.count(): btn.first.click(); page.wait_for_timeout(200)
        page.wait_for_timeout(1500)
        v = page.inner_text("#odds-v")
        if not v.endswith("%"): errors.append(f"odds meter shows {v!r}")
        page.screenshot(path=os.path.join(OUT, "v7_dev_odds.png"))
        play_to_end(page, errors)
        page.wait_for_selector("text=Your survival odds, choice by choice", timeout=15000)
        # v14.3: the class scoreboard is gone entirely
        if page.locator("#scoreboard").count(): errors.append("scoreboard element still in the page")
        # group of 2, taking turns
        page.goto("http://127.0.0.1:8765/index.html")
        page.evaluate("() => { window.__ZE_SIM_MINIGAMES = true; }")
        page.fill("#players", "2") if False else page.evaluate("() => { const r = document.getElementById('players'); r.value = 2; r.dispatchEvent(new Event('input')); }")
        page.locator(".city").nth(4).click(); page.wait_for_timeout(200)
        page.fill("#pn", "Ana"); page.click("#pn-go"); page.wait_for_timeout(300)
        play_to_end(page, errors)
        if not page.locator("#pn").is_visible():   # the run loop can press "Next player" itself the moment the end screen appears
            page.wait_for_selector("text=Next player (2 of 2)", timeout=60000); page.click("text=Next player (2 of 2)")
        page.fill("#pn", "Ben"); page.click("#pn-go"); page.wait_for_timeout(300)
        play_to_end(page, errors)
        if not page.locator("text=wins!").count(): page.click("text=See the group results")   # the run loop may have pressed it already
        page.wait_for_timeout(500)
        if not page.locator("text=wins!").count(): errors.append("group results missing")
        page.screenshot(path=os.path.join(OUT, "v7_group.png"))
        b.close()
    srv.shutdown()
    print("errors:", errors or "none")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
