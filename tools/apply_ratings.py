"""Apply content/ratings_v8.json to the main scenes and fallback scenes (storylines are rated in build_storylines.py)."""
import json, os

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
C = os.path.join(ROOT, "content")


def ratings():
    p = os.path.join(C, "ratings_v8.json")
    return json.load(open(p)) if os.path.exists(p) else {}


def notes():
    p = os.path.join(C, "notes_v8.json")
    return json.load(open(p)) if os.path.exists(p) else {}


def apply(scenes, R):
    n = 0
    N = notes()
    for s in scenes:
        for o in s["options"]:
            nt = N.get(s["id"], {}).get(o["letter"])
            if nt:
                o["note"] = nt
            r = R.get(s["id"], {}).get(o["letter"])
            if r and o["rating"] != r:
                o["rating"] = r
                n += 1
    return n


if __name__ == "__main__":
    R = ratings()
    n = 0
    for f in ("scenarios_v2.json", "scenarios_5day.json"):
        p = os.path.join(C, f)
        d = json.load(open(p))
        for c in d["cities"]:
            n += apply(c["scenarios"], R)
        json.dump(d, open(p, "w"), indent=1, ensure_ascii=False)
    p = os.path.join(C, "fallbacks.json")
    d = json.load(open(p))
    n += apply(d["scenes"], R)
    json.dump(d, open(p, "w"), indent=1, ensure_ascii=False)
    print(f"updated {n} ratings in the main and fallback scenes")
