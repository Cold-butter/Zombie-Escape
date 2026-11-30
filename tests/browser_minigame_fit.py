"""Every mini game fits on screen without scrolling (laptop and phone sizes)."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from browser_playthrough import serve
from browser_action_games import ARCADE, ACTION
from playwright.sync_api import sync_playwright


def main():
    srv = serve(); bad = []
    with sync_playwright() as p:
        b = p.chromium.launch()
        for vw, vh in ((1280, 720), (1440, 900), (390, 844)):
            page = b.new_page(viewport={"width": vw, "height": vh})
            for name in ARCADE + ACTION:
                page.goto("http://127.0.0.1:8765/index.html")
                page.evaluate("() => localStorage.setItem('ze_seen_howto', 'true');localStorage.setItem('ze_test_quick','1')")
                page.evaluate(f"() => {{ window.__ZE_TEST.playMinigame({name!r}, 'NORMAL', 7); }}")
                page.wait_for_selector("#screen button.btn", timeout=5000)
                page.keyboard.press("Enter")
                page.wait_for_timeout(2600)          # countdown, then the game is running
                m = page.evaluate("""() => { const a = document.querySelector('.mg-area'); if (!a) return null;
                    const r = a.getBoundingClientRect(); const c = a.querySelector('canvas'); const cr = c ? c.getBoundingClientRect() : null;
                    return { top: r.top, bottom: r.bottom, h: innerHeight, cbottom: cr ? cr.bottom : null, scrollY: scrollY, docH: document.documentElement.scrollHeight }; }""")
                if m is None:
                    bad.append((vw, name, "no game area")); continue
                limit = m["h"] + 2
                if (m["cbottom"] or 0) > limit or m["top"] < -2 or m["bottom"] > limit:
                    bad.append((vw, vh, name, round(m["top"]), round(m["cbottom"] or 0), m["h"]))
            page.close()
        b.close()
    srv.shutdown()
    print("off-screen:", bad or "none")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
