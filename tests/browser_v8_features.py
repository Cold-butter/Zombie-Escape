"""v8 in the browser: one-screen menu and scenes (no scrolling) at three screen sizes, Legends of the Road,
progress only in developer mode, simpler dashboard (no fatigue, car or siphons), verdict after each choice,
points line on the update card, Relaxed mode (no timer), background motion toggle, and the renamed badges."""
import os, sys, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from browser_playthrough import serve
from playwright.sync_api import sync_playwright

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "reports", "screenshots")
SIZES = [(1280, 720), (1440, 900), (390, 844)]


def main():
    srv = serve(); errors = []
    with sync_playwright() as p:
        b = p.chromium.launch()
        for w, h in SIZES:
            page = b.new_page(viewport={"width": w, "height": h})
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.goto("http://127.0.0.1:8765/index.html")
            page.evaluate("() => { localStorage.setItem('ze_seen_howto', 'true');localStorage.setItem('ze_test_quick','1'); window.__ZE_SIM_MINIGAMES = true; }")
            page.wait_for_timeout(900)
            sh, ih = page.evaluate("() => [document.documentElement.scrollHeight, innerHeight]")
            if sh > ih + 1: errors.append(f"{w}x{h}: the menu scrolls ({sh} > {ih})")
            if not page.locator("#leg-btn").is_visible(): errors.append(f"{w}x{h}: Legends button missing")
            page.click("#leg-btn"); page.wait_for_timeout(400)
            if page.locator(".lg-row").count() != 3: errors.append(f"{w}x{h}: Legends of the Road should list 3 places")
            if page.locator("#progress-card").is_visible(): errors.append(f"{w}x{h}: progress shows in player mode")
            if page.locator("#session").count(): errors.append("session box still on the menu")
            page.screenshot(path=os.path.join(OUT, f"v8_legends_{w}.png"))
            page.click("#leg-btn"); page.wait_for_timeout(200)
            page.screenshot(path=os.path.join(OUT, f"v8_title_{w}.png"))
            page.locator(".city").nth(w % 7).click(); page.wait_for_timeout(500)
            scenes = verdicts = ptsl = 0
            for step in range(260):
                if page.locator(".end .breakdown").count(): break
                if page.locator(".curtain").count(): page.wait_for_timeout(200); continue   # v13.3: a new day is fading in
                opts = page.locator("button.opt:not([disabled])")
                if opts.count():
                    bottom = page.evaluate("() => { const o = [...document.querySelectorAll('.opt')]; return o[o.length - 1].getBoundingClientRect().bottom }")
                    if bottom > h + 1: errors.append(f"{w}x{h}: options need scrolling on '{page.inner_text('.scene h2')}' ({bottom:.0f} > {h})")
                    if scenes == 3: page.screenshot(path=os.path.join(OUT, f"v8_scene_{w}.png"))
                    scenes += 1
                    chips = page.inner_text("#hud-chips") if page.locator("#hud-chips").count() else page.inner_text(".hud")
                    if any(k in chips for k in ("Fatigue", "Siphons", "Car ")): errors.append("fatigue, car or siphon chip still shown")
                    txt = page.inner_text("#screen")
                    import re as _re
                    if _re.search(r"\d+\.\d{2,}\s*(health|food|water|points)", txt): errors.append(f"long decimal shown: {txt[:80]}")
                    opts.nth(step % opts.count()).click(); page.wait_for_timeout(260); continue
                btn = page.locator("#screen button.btn:not(.ghost)")
                if btn.count():
                    if page.locator(".verdict-word").count(): errors.append("rating words are shown to the player")
                    if page.locator(".sec .explain").count(): verdicts += 1
                    if page.locator(".pts-line").count(): ptsl += 1
                    bb = page.evaluate("() => { const b = document.querySelector('#screen button.btn:not(.ghost)'); return b.getBoundingClientRect().bottom }")
                    if bb > h + 1 and not page.locator(".end").count(): errors.append(f"{w}x{h}: the Continue button is off screen ({bb:.0f})")
                    txt = page.inner_text("#screen")
                    import re as _re
                    if _re.search(r"\d+\.\d{2,}\s*(health|food|water|points)", txt): errors.append(f"long decimal shown: {_re.search(r'.{30}\d+\.\d{2,}.{20}', txt)}")
                    if scenes == 4 and w == 1280: page.screenshot(path=os.path.join(OUT, f"v8_update_{w}.png"))
                    btn.first.click(); page.wait_for_timeout(120); continue
                page.wait_for_timeout(100)
            if not verdicts: errors.append(f"{w}x{h}: no explanation shown after choices")
            if not ptsl: errors.append(f"{w}x{h}: no points line on the update cards")
            print(f"{w}x{h}: {scenes} scenes, {verdicts} explanations, {ptsl} points lines")
            page.close()
        # settings: relaxed mode removes the timer; motion toggle; developer mode shows progress + renamed badges
        page = b.new_page(viewport={"width": 1280, "height": 720}); page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto("http://127.0.0.1:8765/index.html")
        page.evaluate("() => { localStorage.setItem('ze_seen_howto', 'true');localStorage.setItem('ze_test_quick','1'); window.__ZE_SIM_MINIGAMES = true; }")
        page.click("#gear"); page.check("#s-relaxed"); page.uncheck("#s-motion")
        page.fill("#devpw", "$@lt3d_Butter"); page.click("#devgo"); page.click("#s-close")
        if page.locator("#progress-card").is_visible(): errors.append("v18.4: the progress card is never shown")
        if "Lone Survivor" not in page.inner_text("#badges"): errors.append("badges not renamed")
        page.click("#gear"); page.click("#dev-toggle-row"); page.click("#s-close")
        page.locator(".city").nth(0).click(); page.wait_for_timeout(400)
        for _ in range(4):
            if page.locator("button.opt").count(): break
            page.locator("#screen button.btn:not(.ghost)").first.click(); page.wait_for_timeout(300)
        if page.locator(".timer").count(): errors.append("Relaxed mode still shows a timer")
        if "still" not in page.evaluate("() => document.body.className"): errors.append("background motion did not turn off")
        page.click("#detbtn") if page.locator("#detbtn").is_visible() else None
        b.close()
    srv.shutdown()
    print("errors:", json.dumps(errors[:20], indent=0) if errors else "none")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
