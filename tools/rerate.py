"""v8 re-rating: "best" now means best for surviving the whole trip.

Input: rerate results (tools/rerate.js output): for every scene and choice, how often a careful player who took that
choice went on to survive. Output: content/ratings_v8.json {scene id: {letter: rating}}, applied by tools/apply_ratings.py
and tools/build_storylines.py.

Rules
- BEST: the choice with the highest survival rate (ties broken by health at the end). The original best choice keeps
  its rating unless it is clearly worse (more than 3 points, beyond run-to-run noise).
- RISKY: a choice with a real injury chance (15%+) that isn't the best, as long as it isn't clearly worse.
- WORST: clearly worse for survival (8+ points below the best; 15+ for a risky choice).
- OKAY: everything else.
Scenes with too few runs (under 20 per choice) or where every choice ends the same keep their old ratings.
"""
import json, os, sys

NOISE = 0.03   # about two standard errors with 200 runs per choice
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
C = os.path.join(ROOT, "content")


def all_options():
    opts = {}
    for f in ("scenarios_v2.json", "scenarios_5day.json"):
        for c in json.load(open(os.path.join(C, f)))["cities"]:
            for s in c["scenarios"]:
                opts[s["id"]] = s["options"]
    for s in json.load(open(os.path.join(C, "fallbacks.json")))["scenes"]:
        opts[s["id"]] = s["options"]
    sl = json.load(open(os.path.join(C, "storylines.json")))
    for m in sl.values():
        for sid, s in m["pools"].items():
            opts[sid] = s["options"]
        for r in m["routes"].values():
            for leg in r["legs"].values():
                opts[leg["id"]] = leg["options"]
    return opts


def rate(res, options, min_n=20):
    out, changed = {}, 0
    for sid, by in res.items():
        if sid not in options or len(by) < 2 or min(v["n"] for v in by.values()) < min_n:
            continue
        old = {o["letter"]: o["rating"] for o in options[sid]}
        inj = {o["letter"]: o.get("injury_chance", 0) for o in options[sid]}
        trap = {o["letter"] for o in options[sid] if o.get("looks") == "trap"}   # written as a trap: never the best choice
        s = {L: v["win"] / v["n"] for L, v in by.items()}
        hp = {L: v["hp"] / v["n"] for L, v in by.items()}
        if max(s.values()) - min(s.values()) < 0.02 and max(hp.values()) - min(hp.values()) < 2:
            continue
        top = max((L for L in s if L not in trap), key=lambda L: (s[L], hp[L]))
        was = next((L for L, r in old.items() if r == "BEST" and L not in trap), None)
        # keep the designer's best choice unless the simulation shows it is clearly worse (beyond run-to-run noise)
        best = was if was in s and s[was] >= s[top] - NOISE else top
        new = {}
        for L in old:
            if L not in s:
                new[L] = old[L]
                continue
            gap = s[best] - s[L]
            risky = inj.get(L, 0) >= 15 or old[L] == "RISKY"
            if L == best:
                new[L] = "BEST"
            elif risky:
                new[L] = "WORST" if gap >= 0.15 else "RISKY"
            elif gap >= 0.08 or (old[L] == "WORST" and gap >= NOISE):
                new[L] = "WORST"
            else:
                new[L] = "OKAY"
        if new != old:
            changed += sum(new[L] != old[L] for L in old)
        out[sid] = new
        # where the simulation overturns the written best choice, say so in the explanation, with the numbers
        for o in options[sid]:
            L = o["letter"]
            if L not in s or "simulated trips" in (o.get("note") or ""):
                continue
            if old[L] == "BEST" and new[L] != "BEST":
                NOTES.setdefault(sid, {})[L] = (o.get("note") or "").rstrip() + f" But across simulated trips, players who chose this survived {round(s[L] * 100)}% of the time, versus {round(s[best] * 100)}% for the best choice."
            elif new[L] == "BEST" and old[L] != "BEST":
                NOTES.setdefault(sid, {})[L] = (o.get("note") or "").rstrip() + f" Across simulated trips, this choice led to the most survivals ({round(s[L] * 100)}%)."
    return out, changed


NOTES = {}


if __name__ == "__main__":
    res = json.load(open(sys.argv[1] if len(sys.argv) > 1 else "/home/claude/rerate/results.json"))
    opts = all_options()
    out, changed = rate(res, opts)
    json.dump(out, open(os.path.join(C, "ratings_v8.json"), "w"), indent=0, sort_keys=True)
    np = os.path.join(C, "notes_v8_record.json")   # v9: kept for the team only; players no longer see rating notes
    prev = json.load(open(np)) if os.path.exists(np) else {}
    for k, v in NOTES.items():
        prev.setdefault(k, {}).update(v)
    json.dump(prev, open(np, "w"), indent=0, sort_keys=True, ensure_ascii=False)
    print(f"rated {len(out)} scenes; {changed} choices changed rating")
