"""v14.3: the day on every scene card matches the day in the left sidebar, for whole runs on several routes."""
import os, re, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from browser_v13_flow import serve
from playwright.sync_api import sync_playwright


def main():
    srv = serve(); errors = []; checked = 0
    with sync_playwright() as p:
        b = p.chromium.launch()
        for run, (mode, city, pick) in enumerate([("#m7", 6, 3), ("#m7", 0, 0), ("#m5", 3, 2), ("#m5", 6, 1), ("#m7", 5, 2)]):
            pg = b.new_page(viewport={"width": 1440, "height": 900}); pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.goto("http://127.0.0.1:8790/index.html"); pg.wait_for_timeout(300)
            pg.evaluate("() => { localStorage.setItem('ze_test_quick', '1'); window.__ZE_SIM_MINIGAMES = true; }")
            pg.reload(); pg.wait_for_timeout(300); pg.evaluate("() => { window.__ZE_SIM_MINIGAMES = true; }")
            pg.click(mode); pg.locator(".city").nth(city).click(); pg.wait_for_timeout(800)
            t0, k = time.time(), 0
            while time.time() - t0 < 240:
                if pg.locator(".end").count(): break
                if pg.locator(".curtain").count(): pg.wait_for_timeout(200); continue
                o = pg.locator("button.opt:not([disabled])")
                if o.count():
                    tag = pg.locator("#screen .card .tag").first.inner_text()
                    side = pg.inner_text("#when")
                    m1, m2 = re.search(r"Day (\d+)", tag), re.search(r"Day (\d+)", side)
                    if m1 and m2:
                        checked += 1
                        if m1.group(1) != m2.group(1): errors.append(f"run {run}: scene says {tag!r}, sidebar says {side!r}")
                    o.nth((k * pick + run) % o.count()).click(); k += 1; pg.wait_for_timeout(150); continue
                c = pg.locator("#screen .controls .btn:not(.ghost)")
                if c.count(): c.first.click(); pg.wait_for_timeout(150); continue
                pg.wait_for_timeout(150)
            pg.close()
        b.close()
    srv.shutdown()
    print("scenes checked:", checked); print("errors:", errors or "none")
    assert checked > 40 and not errors


if __name__ == "__main__":
    main()
