"""Overlay the v8 game content onto the New Storylines doc data: game ratings, a second scene per stop,
food/water rescue scenes, callbacks with several triggers, and no fatigue or car scenes."""
import json, sys
SL = json.load(open("/home/claude/zombie_escape/content/storylines.json"))
for M in ("7", "5"):
    d = json.load(open(f"/home/claude/v6/unique{M}.json")); G = SL[M]; P = G["pools"]
    conv = lambda sc: {"id": sc["id"], "title": sc["title"], "theme": sc.get("theme", ""), "text": sc["text"], "stop": sc.get("stop", ""),
                       "options": [{"letter": o["letter"], "text": o["text"], "rating": o["rating"], "fx": o["note"]} for o in sc["options"]]}
    for rt in d["routes"]:
        g = G["routes"][rt["code"]]
        for s in rt["stops"]:
            gi = g["stops"].get(str(s["k"])) or {}
            s["local"] = conv(P[gi["local"]]) if gi.get("local") else None
            s["local2"] = conv(P[gi["local2"]]) if gi.get("local2") else None
        legs = {lg["id"]: lg for lg in g["legs"].values()}
        for l in rt["legs"]:
            if l["id"] in legs:
                for o, go in zip(l["options"], legs[l["id"]]["options"]):
                    o["rating"] = go["rating"]
        rs = []
        for x in rt["route_scenes"]:
            if x["id"].endswith("-F") or x["id"].endswith("-C"):
                continue
            if x["id"] in P:
                y = conv(P[x["id"]]); y["when"] = x["when"]
                if x["id"].endswith("-CB"):
                    tr = P[x["id"]]["after"]["triggers"]
                    y["when"] = "Plays if earlier you chose any of: " + "; ".join(f"{t['scene']} {'/'.join(t['letters'])} ({t['phrase']})" for t in tr)
                    y["triggers"] = tr
                x = y
            rs.append(x)
        rt["route_scenes"] = rs
    d["rescue"] = [conv(P[i]) for k in ("food", "water") for i in G["rescue"][k]]
    d["rules"]["v8"] = {k: G["rules"][k] for k in ("fork_danger", "fork_miles", "risky_inj_mult", "rescue_below", "town_food_min", "town_food_max", "hard_supply")}
    json.dump(d, open(f"/home/claude/v6/unique{M}_v8.json", "w"), ensure_ascii=False)
    print(M, "stops with 2 scenes:", sum(1 for r in d["routes"] for s in r["stops"] if s.get("local2")), "rescue:", len(d["rescue"]))
