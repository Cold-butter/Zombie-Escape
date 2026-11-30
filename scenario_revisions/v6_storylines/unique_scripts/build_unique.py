import json, sys, collections, re
sys.path.insert(0, ".")
from routes_c import R
from routes_a import FAST, SAFE
L = "ABCD"

def scene(sid, t, extra=None):
    title, theme, text, opts = t[0], t[1], t[2], t[-1]
    s = {"id": sid, "title": title, "theme": theme, "text": text,
         "options": [{"letter": L[i], "text": o[0], "rating": o[1], "fx": o[2]} for i, o in enumerate(opts)]}
    if extra: s.update(extra)
    return s

for m in (7, 5):
    d = json.load(open(f"../content{m}.json"))
    seven = json.load(open("../content7.json"))
    for rt in d["routes"]:
        U = R[rt["code"]]
        # stop scenes keep the 7-day numbering so the same place has the same id in both modes
        k7 = {s["label"]: i for i, s in enumerate(next(r for r in seven["routes"] if r["code"] == rt["code"])["stops"])}
        def find(table, st):
            hits = [k for k in table if st["label"].startswith(k) or st["short"] == k]
            assert len(hits) <= 1, hits
            return table[hits[0]] if hits else None
        for i, s in enumerate(rt["stops"]):
            t = find(U["stops"], s)
            s["local"] = scene(f'{rt["code"]}-L{k7[s["label"]]}', t, {"stop": s["short"]}) if t else None
        for i, leg in enumerate(rt["legs"]):
            f = find(U["forks"], rt["stops"][i + 1]); assert f, (rt["code"], leg["title"])
            road, a, b, c, dd = f
            miles = leg["text"].split(". ")[0] + "."
            leg["text"] = f"{road} {miles}"
            leg["options"] = [
                {"letter": "A", "text": a, "rating": leg["options"][0]["rating"], "fx": FAST},
                {"letter": "B", "text": b, "rating": leg["options"][1]["rating"], "fx": SAFE},
                {"letter": "C", "text": c[0], "rating": c[1], "fx": c[2]},
                {"letter": "D", "text": dd[0], "rating": dd[1], "fx": dd[2]}]
        code = rt["code"]
        rt["route_scenes"] = [
            scene(f"{code}-P", U["passenger"], {"when": "Only while a passenger rides with you"}),
            scene(f"{code}-F", U["fatigue"], {"when": "Fatigue meter above 70"}),
            scene(f"{code}-C", U["car"], {"when": "Car condition below 50"}),
            scene(f"{code}-CB", U["callback"], {"when": "Only if earlier you chose " + U["callback"][3]}),
            scene(f"{code}-G", U["gate"], {"when": "At the safe zone gate"}),
        ]
        # callback's earlier scene must exist in this mode
        ref = U["callback"][3].split(" ")[0]
        assert any(s["local"] and s["local"]["id"] == ref for s in rt["stops"]), (m, code, ref)
    json.dump(d, open(f"../unique{m}.json", "w"), ensure_ascii=False)

    # checks: nothing repeats, reading limits
    titles, choices, words, owords = collections.Counter(), collections.Counter(), [], []
    for rt in d["routes"]:
        scenes = [s["local"] for s in rt["stops"] if s["local"]] + rt["route_scenes"] + rt["legs"]
        for s in scenes:
            if not s["id"].split("-")[1].startswith("R"): titles[s["title"]] += 1
            words.append((len(s["text"].split()), s["id"]))
            for o in s["options"]:
                if o["fx"] not in (FAST, SAFE): pass
                choices[o["text"]] += 1
                owords.append((len(o["text"].split()), s["id"], o["text"]))
    dup_t = [t for t, n in titles.items() if n > 1]; dup_c = [t for t, n in choices.items() if n > 1]
    print(m, "scenes", sum(titles.values()), "dup titles", dup_t, "dup choices", dup_c[:20])
    print("  longest text", max(words), "longest choice", max(owords))
