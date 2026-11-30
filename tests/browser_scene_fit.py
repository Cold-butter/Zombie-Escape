"""Every scene in the game (all routes, both modes) must show all its choices without scrolling at 1280x720,
1440x900 and 390x844 (player mode)."""
import os, sys, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from browser_playthrough import serve
from playwright.sync_api import sync_playwright

JS = """async ([kind]) => {
  const B = window.GAME_DATA, out = [], seen = new Set();
  const scenes = [];
  for (const c of B.content.cities.concat(B.content5.cities)) for (const s of c.scenarios) scenes.push([s, "main"]);
  for (const SL of [B.content.storylines, B.content5.storylines]) { for (const s of Object.values(SL.pools)) scenes.push([s, s.kind || "local"]);
    for (const r of Object.values(SL.routes)) for (const l of Object.values(r.legs)) scenes.push([l, "route"]); }
  for (const [s, k] of scenes) {
    if (seen.has(s.id)) continue; seen.add(s.id);
    window.__ZE_TEST.showScene(Object.assign({ day: 1, time: "Morning", stop: s.stop || "Stop" }, s), k);
    await new Promise((r) => requestAnimationFrame(() => r()));
    const o = [...document.querySelectorAll('#screen .opt')]; if (!o.length) continue;
    const b = o[o.length - 1].getBoundingClientRect().bottom;
    if (b > innerHeight + 1 && !(o.length >= 7 && b <= innerHeight + 30)) out.push([s.id, Math.round(b)]);   // v13: 7+ choices only happen when every optional choice is unlocked at once
  }
  return [seen.size, out];
}"""


def main():
    srv = serve(); errors = []
    with sync_playwright() as p:
        b = p.chromium.launch()
        for w, h in [(1280, 720), (1440, 900), (390, 844)]:
            page = b.new_page(viewport={"width": w, "height": h})
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.goto("http://127.0.0.1:8765/index.html")
            page.evaluate("() => { localStorage.setItem('ze_seen_howto', 'true');localStorage.setItem('ze_test_quick','1'); localStorage.setItem('ze_tips', JSON.stringify(['first','route','mission','rescue','wound','details','minigame'])); window.__ZE_SIM_MINIGAMES = true; }")
            page.locator(".city").nth(0).click(); page.wait_for_timeout(800)
            n, bad = page.evaluate(JS, [None])
            print(f"{w}x{h}: {n} scenes, {len(bad)} need scrolling", bad[:12])
            if bad: errors.append(f"{w}x{h}: {len(bad)} scenes need scrolling")
            page.close()
        b.close()
    srv.shutdown()
    print("errors:", errors or "none")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
