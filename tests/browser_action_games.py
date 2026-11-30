"""Plays all 16 mini games in headless Chrome (7-day versions, plus the 8 action games' 5-day twists).

A simple scripted player presses keys and clicks; Steady Hand and Backpack Packing (7-day) are played to a win.
Checks: every game ends, returns a result, and the page has no errors. Screenshots go to reports/screenshots.
"""
import functools, http.server, os, threading
from playwright.sync_api import sync_playwright

WEB = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "web")
OUT = os.path.join(os.path.dirname(WEB), "reports", "screenshots")
ARCADE = ["Lock the Door", "Escape the Horde", "Dodge the Wrecks", "Barricade the Door", "Safe or Unsafe?", "Count the Infected", "Flashlight Search", "Hold the Signal", "Siphon the Fuel", "Black Ice"]
ACTION = ["Panic Typing", "Heartbeat Stealth", "Quick-Draw Reaction", "Pick the Lock", "Hotwire the Vehicle", "Backpack Packing", "Steady Hand", "Radio Frequency Tuning"]


def bot(pg, n, mode):
    if n == "Steady Hand":   # press when the shrinking ring is on the green circle
        for _ in range(1500):
            st = pg.evaluate("() => window.__ZE_PROBE && window.__ZE_PROBE()")
            if not st or st["state"]: break
            if st["armed"] and abs(st["r"] - st["RT"]) < st["band"] * 0.5:
                pg.keyboard.press("Space"); pg.wait_for_timeout(250)
            else:
                pg.wait_for_timeout(10)
    elif n == "Backpack Packing" and mode == 7:
        for name in ("Medkit", "Water jug", "Canned food", "Bandages", "Energy bars"): pg.locator(".bp-item", has_text=name).click()
        pg.click("text=Done packing")
    elif n == "Backpack Packing":
        for _ in range(8): pg.keyboard.press("T"); pg.wait_for_timeout(300)
    elif n in ("Keypad Hack",):
        for g in ("012", "345", "678", "901", "234", "567"): pg.keyboard.type(g); pg.keyboard.press("Enter"); pg.wait_for_timeout(150)
    elif n == "Hotwire the Vehicle":
        for w, t in (("1", "A"), ("2", "B"), ("3", "C"), ("4", "D"), ("5", "A")): pg.keyboard.press(w); pg.keyboard.press(t); pg.wait_for_timeout(120)
    elif n == "Radio Frequency Tuning":
        for k in range(16): pg.keyboard.press("1234"[k % 4]); pg.wait_for_timeout(80)
    elif n == "Siphon the Fuel":   # hold to pump, release near the band (probe-free: fixed timing)
        for _ in range(6): pg.keyboard.down(" "); pg.wait_for_timeout(1300); pg.keyboard.up(" "); pg.wait_for_timeout(300)
    elif n in ("Hold the Signal", "Black Ice"):
        for k in range(20): pg.keyboard.down("ArrowLeft" if k % 2 else "ArrowRight"); pg.wait_for_timeout(300); pg.keyboard.up("ArrowLeft" if k % 2 else "ArrowRight")
    elif n == "Pick the Lock":
        for k in range(12): pg.keyboard.down("ArrowRight" if k < 6 else "ArrowLeft"); pg.wait_for_timeout(250); pg.keyboard.up("ArrowRight" if k < 6 else "ArrowLeft"); pg.keyboard.press("Space")
    elif n == "Flashlight Search":
        for x in range(60, 620, 70):
            for y in (60, 150, 240): pg.mouse.move(*[v for v in (pg.locator(".mg-stage canvas").bounding_box()["x"] + x * pg.locator(".mg-stage canvas").bounding_box()["width"] / 640, pg.locator(".mg-stage canvas").bounding_box()["y"] + y * pg.locator(".mg-stage canvas").bounding_box()["height"] / 300)]); pg.wait_for_timeout(120)
    elif n in ("Panic Typing", "Barricade the Door"):
        pg.keyboard.type("LOCK BOLT"); pg.keyboard.press("Enter")
    elif n == "Count the Infected":
        for g in ("10", "5", "15", "8", "12", "3"): pg.wait_for_timeout(1500); pg.keyboard.type(g); pg.keyboard.press("Enter")
    elif n == "Escape the Horde":
        for k in ["ArrowRight"] * 12 + ["ArrowUp", "ArrowRight"] * 4: pg.keyboard.press(k); pg.wait_for_timeout(60)
    elif n == "Safe or Unsafe?":
        for k in "SUSUS": pg.keyboard.press(k); pg.wait_for_timeout(400)
    elif n == "Dodge the Wrecks":
        for k in range(30): pg.keyboard.press("ArrowLeft" if k % 3 else "ArrowRight"); pg.wait_for_timeout(250)
    else:
        for _ in range(10): pg.keyboard.press("Space"); pg.wait_for_timeout(450)


def main():
    http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
    h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=WEB)
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 8767), h)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    errors, results = [], {}
    os.makedirs(OUT, exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 1280, "height": 1100})
        pg.on("pageerror", lambda e: errors.append(str(e)))
        for mode, names in ((7, ARCADE + ACTION), (5, ACTION)):
            for n in names:
                pg.goto("http://127.0.0.1:8767/index.html")
                pg.evaluate(f"() => {{ localStorage.setItem('ze_test_quick', '1'); window.__r = null; window.__ZE_TEST.playMinigame({n!r}, 'NORMAL', {mode}).then(r => window.__r = r); }}")
                pg.wait_for_timeout(200)
                pg.keyboard.press("Enter")
                pg.wait_for_timeout(2400)
                slug = n.split()[0].lower().strip("?")
                pg.screenshot(path=os.path.join(OUT, f"mg_{mode}_{slug}.png"))
                bot(pg, n, mode)
                for _ in range(200):
                    if pg.evaluate("() => window.__r") is not None: break
                    if pg.locator(".broadcast").count(): pg.keyboard.press("Enter")   # v12: a radio win plays a broadcast first
                    pg.wait_for_timeout(250)
                r = pg.evaluate("() => window.__r")
                results[(mode, n)] = r
                print(f"{mode}-day {n:24s} -> {'NO RESULT' if r is None else ('win' if r['win'] else 'lose')}  {r and r.get('note', '')}")
        b.close()
    srv.shutdown()
    print("page errors:", errors or "none")
    assert all(r is not None for r in results.values()), "a game never finished"
    assert results[(7, "Steady Hand")]["win"] and results[(7, "Backpack Packing")]["win"], "scripted wins failed"
    assert not errors


if __name__ == "__main__":
    main()
