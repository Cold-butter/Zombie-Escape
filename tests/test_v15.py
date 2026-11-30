"""v15 checks: the player demo never hands out medicine, the Details tip is gone, the R0 table is developer-only, result lines are condensed."""
import json, os, re, subprocess
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GAME = open(os.path.join(ROOT, "web", "game.js"), encoding="utf-8").read()


def test_demo_rule_blocks_all_medicine():
    out = json.loads(subprocess.check_output(["node", os.path.join(ROOT, "tests", "demo_nomeds.js")], timeout=300).decode().strip().splitlines()[-1])
    assert out["on"] == 0, out           # demo rule on: no medicine, ever
    assert out["off"] > 0, out           # the same choices without the rule do find medicine, so the test means something
    assert "g.noMeds = true" in GAME


def test_details_tip_removed():
    assert "Tip: tap Details" not in GAME


def test_r0_table_is_dev_only():
    assert re.search(r'if \(dev\) P\.outbreak\.appendChild\(el\("div", "sec", `<h3[^>]*>How contagious\?', GAME)


def test_change_lines_show_one_number():
    assert "then <b class=\"pos\">" not in GAME
    assert "You came away with" not in GAME.split("if (false && r._after)")[0].split("function outcomeBlock")[-1]
