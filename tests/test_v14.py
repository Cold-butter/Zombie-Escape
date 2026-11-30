"""v14 checks: cold rules, winter gear, consistent names, map points for every between-stops scene, weather words."""
import json, os, re
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
B = json.load(open(os.path.join(ROOT, "tests", "bundle.json")))
SL = json.load(open(os.path.join(ROOT, "content", "storylines.json")))


def test_cold_damage_doubled():
    assert SL["7"]["rules"]["cold_hp"] == [1.0, 2.0]
    assert SL["5"]["rules"]["cold_hp"] == [1.5, 3.0]


def test_winter_gear_options_give_the_coat():
    v = {c["code"]: c for c in B["content"]["cities"]}
    opt = v["AUS"]["scenarios"][6]["options"][2]
    assert "gloves" in opt["text"] and "coat" in opt["x"]["items"]


def test_route_names_match_across_modes():
    for a, b in zip(B["content"]["cities"], B["content5"]["cities"]):
        assert a["code"] == b["code"] and a["start"] == b["start"], (a["start"], b["start"])
        assert a["end"] == b["end"], (a["end"], b["end"])


def test_every_between_stops_scene_has_a_map_point():
    for mode, ck, rk in (("7", "content", "routes"), ("5", "content5", "routes5")):
        for c in B[ck]["cities"]:
            stops = B["world"][rk][c["code"]]
            for i in range(1, len(c["scenarios"]), 2):
                a = (i - 1) // 2
                if a + 1 >= len(stops) - 1 and i == len(c["scenarios"]) - 1:
                    continue   # the gate scene happens at the safe zone
                wp = B["waypoints"][mode][c["code"]].get(str(a))
                assert wp and wp["county"] and -125 < wp["lon"] < -66 and 24 < wp["lat"] < 50, (mode, c["code"], i)


def test_no_ice_storms_in_mild_places():
    st, cold = B["world"]["stations"], re.compile(r"\b(ice storm|blizzard|iced over|frozen Texas)\b", re.I)
    for ck, rk in (("content", "routes"), ("content5", "routes5")):
        for c in B[ck]["cities"]:
            stops = B["world"][rk][c["code"]]
            for i, s in enumerate(c["scenarios"]):
                a = min(i // 2, len(stops) - 1); b = a if i % 2 == 0 else min(a + 1, len(stops) - 1)
                t = (st[stops[a]["station"]]["tavg_f"] + st[stops[b]["station"]]["tavg_f"]) / 2
                if t >= 38:
                    assert not cold.search(s["text"]), (c["code"], s["id"], t)
