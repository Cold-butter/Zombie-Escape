"""Build content/storylines.json (v6) from the new-storyline scenes and their game effects.

Scenes and real per-stop data: scenario_revisions/v6_storylines/content.py (+ stops.json)
Game effects for every option:  scenario_revisions/v6_storylines/effects.py
"""
import json, os, re, sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
SRC = os.path.join(ROOT, "scenario_revisions", "v6_storylines")
sys.path.insert(0, SRC)
import content as C   # noqa: E402
import effects as E   # noqa: E402

TOKEN_KEYS_NUM = {"h", "fuel", "food", "water", "heal", "harm", "bonus", "comp", "danger", "surprise", "crash", "legfuel",
                  "car", "fatigue", "infx", "injx", "deny", "foodpct", "townfind", "woundcare"}


def parse(tokens):
    """Token string -> effect dict (see effects.py for the token list)."""
    out = {}
    s = tokens.strip()
    key = "chance"
    while True:          # up to two independent chance blocks: "chance" and "chance2"
        m = re.search(r"chance=(\d+)\{([^{}]*)\}\{([^{}]*)\}", s)
        if not m:
            break
        out[key] = {"p": int(m.group(1)) / 100.0, "a": parse(m.group(2)), "b": parse(m.group(3))}
        s = (s[:m.start()] + s[m.end():]).strip()
        key = "chance2"
    for t in s.split():
        if "=" in t:
            k, v = t.split("=", 1)
            if k == "inj":
                pc, d = v.split("/")
                out["inj"] = [int(pc) / 100.0, float(d)]
            elif k == "newcar":
                c, g = v.split("/")
                out["newcar"] = [float(c), float(g)]
            elif k in ("exp", "set", "act"):
                out[k] = v
            elif k == "item":
                out.setdefault("items", []).append(v)
            elif k == "comp" and v == "stay":
                out["stay"] = True
            elif k in TOKEN_KEYS_NUM:
                out[k] = float(v)
            else:
                raise ValueError(f"unknown token {t}")
        else:
            if t not in ("wet", "dry", "rest", "lose_car", "noise", "treat", "vouch", "talk", "ride", "skip", "part",
                         "stay", "siphon", "screening", "vouchfast", "reveal", "woundcure", "wait"):
                raise ValueError(f"unknown flag {t}")
            out[t] = True
    return out


def option(sid, o, fx_tokens, defaults):
    e = parse(fx_tokens)
    act, setting, exp = defaults
    h = e.pop("h", 0.0)
    x = {k: v for k, v in e.items() if k not in ("fuel", "food", "water", "heal", "harm", "inj", "exp", "set", "act", "lose_car")}
    attrs = {"activity": e.get("act", act), "hours": max(0.0, h), "exposure": e.get("exp", exp), "setting": e.get("set", setting),
             "fuel_gal": e.get("fuel", 0.0), "vehicle": "lost" if e.get("lose_car") or e.get("ride") else "",
             "miles_bonus": 0, "travel_hours_saved": max(0.0, -h), "denied_entry": False, "medicine": False,
             "evidence": "v6 storyline (game-design assumption)"}
    inj = e.get("inj") or [0.0, 0.0]
    d = {"letter": o["letter"], "text": o["text"], "rating": o["rating"], "note": o["fx"],
         "food": e.get("food", 0.0), "water": e.get("water", 0.0), "heal": e.get("heal", 0.0),
         "injury_chance": round(inj[0] * 100), "damage": inj[1], "attrs": attrs}
    if e.get("harm"):
        d["harm"] = {"health": e["harm"], "reason": o["text"].lower()}
    if x:
        d["x"] = x
    return d


def scene(s, fx, kind):
    defaults = E.POOL_DEFAULTS[s["id"][:2]]
    sc = {"id": s["id"], "title": s["title"], "text": s["text"], "kind": kind,
          "options": [option(s["id"], o, fx[o["letter"]], defaults) for o in s["options"]]}
    for k in ("min", "cold"):
        if k in s:
            sc[k] = s[k]
    return sc


LEG_FX = {
    "Interstate straight through": "danger=1.25 surprise=1.25",
    "Back roads around town": "h={safe_h} legfuel=1.15 danger=0.6 surprise=0.6 townfind=0.75",
    "Wait for a plow, then the interstate": "h=4 set=vehicle",
    "Follow a convoy; a driver rides with you": "h=1 danger=0.8 comp=1 item=random",
    "Drive the interstate at night, lights off": "h=-2 danger=0.7 crash=2",
}


def leg_scene(leg, mode, k_from):
    sh = C.RULES[mode]["safe_hours"]
    opts = []
    for o in leg["options"]:
        tok = LEG_FX[o["text"]].format(safe_h=sh)
        townfind = "townfind=0.75" in tok
        op = option(leg["id"], o, tok.replace(" townfind=0.75", ""), ("travel", "vehicle", "low"))
        if townfind:
            op.setdefault("x", {})["townfind"] = 0.75
        opts.append(op)
    return {"id": leg["id"], "title": leg["title"], "text": leg["text"], "kind": "route", "from": k_from, "options": opts}


V7 = os.path.join(ROOT, "scenario_revisions", "v7_routes")
sys.path.insert(0, V7)
import routes_c as U        # noqa: E402  (one scene per stop, real roads at every fork, route-only scenes)
import fx_tokens as FX      # noqa: E402
import routes_extra as X     # noqa: E402  (v8: second stop scenes, callback triggers, rescue scenes)

THEME_DEFAULTS = {"Cold": ("shelter", "shelter", "low"), "Shelter": ("shelter", "shelter", "low"),
                  "Helping": ("social", "open", "low"), "Scarce supplies": ("scavenge", "open", "medium"),
                  "Food": ("scavenge", "open", "low"), "Water": ("scavenge", "open", "low"),
                  "Danger": ("travel", "open", "medium"), "Surprise": ("travel", "open", "medium"),
                  "Scouting": ("travel", "open", "low"), "Mountain": ("travel", "open", "medium"),
                  "Passenger": ("travel", "vehicle", "low"), "Fatigue": ("travel", "vehicle", "low"),
                  "Car trouble": ("travel", "open", "low"), "Callback": ("social", "open", "low"),
                  "Gate": ("shelter", "shelter", "low")}
# which earlier choice each route's callback answers, and where it plays
CALLBACK_AFTER = {"NYC": ("NYC-L4", ["A"], "North Platte"), "BOS": ("BOS-L3", ["D"], "gate"),
                  "PIT": ("PIT-L2", ["A"], "gate"), "SLC": ("SLC-L4", ["A"], "gate"), "JAC": ("JAC-L4", ["C"], "gate"),
                  "SEA": ("SEA-L4", ["A"], "gate"), "AUS": ("AUS-L3", ["B"], "gate")}
QUIET = ("no cost", "no change")


def u_scene(sid, t, kind, extra=None):
    title, theme, text, opts = t[0], t[1], t[2], t[-1]
    act, setting, exp = THEME_DEFAULTS[theme]
    out = []
    for L, (txt, rating, fx) in zip("ABCD", opts):
        tok = FX.tokens(sid, L, fx, txt)
        quiet = fx.lower() in QUIET or not re.search(r"inj=|exp=|set=", tok) and not re.search(r"\bh=", tok)
        d = (act, "vehicle", "low") if quiet else (act, setting, exp)
        out.append(option(sid, {"letter": L, "text": txt, "rating": rating, "fx": fx}, tok, d))
    sc = {"id": sid, "title": title, "text": text, "kind": kind, "theme": theme, "options": out}
    if extra:
        sc.update(extra)
    return sc


def find_stop(table, st):
    hits = [k for k in table if st["label"].startswith(k) or st["short"] == k]
    return table[hits[0]] if hits else None


WOUND = {"id": "WD-01", "title": "The Scratch", "kind": "wound",
         "text": "The scratch is red and hot. Treat it now, before the infection takes hold.",
         "options": [("Clean it and take your medicine", "BEST", "Treats it (90%) · uses your medicine"),
                     ("Find a pharmacy or clinic in town", "OKAY", "+2 h · treats it (70%) · exposure medium"),
                     ("Burn it clean with alcohol", "RISKY", "−10 health · treats it (50%)"),
                     ("Keep an eye on it for now", "WORST", "No change · you can treat it later (3 turns at most)")]}
WOUND_TOK = {"A": "woundcure", "B": "h=2 exp=medium woundcare=70", "C": "harm=10 woundcare=50", "D": "wait"}


def build_mode(mode):
    d = C.all_content(mode)
    seven = C.all_content(7)
    pools = {}
    routes = {}
    sh = C.RULES[mode]["safe_hours"]
    for rt in d["routes"]:
        code = rt["code"]
        u = U.R[code]
        rt7 = next(r for r in seven["routes"] if r["code"] == code)
        k7 = {s["label"]: i for i, s in enumerate(rt7["stops"])}
        stops = {}
        for s in rt["stops"]:
            t = find_stop(u["stops"], s)
            sid = f"{code}-L{k7[s['label']]}" if t else None
            sid2 = None
            if t:
                pools[sid] = u_scene(sid, t, "local", {"stop": s["short"]})
                t2 = find_stop(X.EXTRA[code], s)
                if t2:
                    sid2 = sid + "b"
                    pools[sid2] = u_scene(sid2, t2, "local", {"stop": s["short"]})
            stops[str(s["k"])] = {"cold": s["cold"], "wet": s["wet"], "help": s["help"], "walkers": s["walkers"],
                                  "mountain": s["mountain"], "short": s["short"], "county": s["county"], "state": s["state"],
                                  "density": s["density"], "pct65": s["pct65"], "local": sid, "local2": sid2,
                                  "leg_mi": 0.0}
        legs = {}
        ks = [s["k"] for s in rt["stops"]]
        for i in range(len(rt["stops"]) - 1):
            stops[str(ks[i])]["leg_mi"] = round(rt["stops"][i + 1]["cum_mi"] - rt["stops"][i]["cum_mi"], 1)
        for i, leg in enumerate(rt["legs"]):
            road, a, b, c, dd = find_stop(u["forks"], rt["stops"][i + 1])
            nxt = rt["stops"][i + 1]   # v9: one clear line, no sentence splitting (it broke on "St. Louis")
            miles = f"Next stop: {nxt['short']}, {round(nxt['cum_mi'] - rt['stops'][i]['cum_mi']):,} miles ahead."
            opts = [option(leg["id"], {"letter": "A", "text": a, "rating": leg["options"][0]["rating"], "fx": "On schedule · danger ×1.25 this leg"}, "danger=1.25", ("travel", "vehicle", "low")),
                    option(leg["id"], {"letter": "B", "text": b, "rating": leg["options"][1]["rating"], "fx": f"+{sh:g} h · +15% fuel · danger ×0.6 · town finds −25%"}, f"h={sh} legfuel=1.15 danger=0.6 townfind=0.75", ("travel", "vehicle", "low"))]
            for L, o in zip("CD", (c, dd)):
                opts.append(option(leg["id"], {"letter": L, "text": o[0], "rating": o[1], "fx": o[2]}, FX.tokens(leg["id"], L, o[2], o[0]), ("travel", "vehicle", "low")))
            legs[str(ks[i])] = {"id": leg["id"], "title": f"The Road to {nxt['short']}", "text": f"{road} {miles}", "kind": "route", "from": ks[i], "options": opts}
        rs = {}
        for key, suffix, kind in (("passenger", "P", "companion"), ("callback", "CB", "callback"), ("gate", "G", "gate")):
            sid = f"{code}-{suffix}"
            extra = None
            src = u[key]
            if key == "callback":
                at = CALLBACK_AFTER[code][2]
                extra = {"after": {"at": at, "triggers": [{"scene": a, "letters": b, "phrase": c} for a, b, c in X.CALLBACK_TRIGGERS[code]]}}
                src = X.CALLBACKS[code]
            pools[sid] = u_scene(sid, src, kind, extra)
            rs[suffix] = sid
        routes[code] = {"stops": stops, "legs": legs, "route": rs}
    wd = {"id": WOUND["id"], "title": WOUND["title"], "text": WOUND["text"], "kind": "wound",
          "options": [option("WD-01", {"letter": L, "text": t, "rating": r, "fx": fx}, WOUND_TOK[L], ("shelter", "vehicle", "low"))
                      for L, (t, r, fx) in zip("ABCD", WOUND["options"])]}
    pools["WD-01"] = wd
    rescue = {}
    for kind, scs in X.RESCUE.items():
        rescue[kind] = []
        for j, t in enumerate(scs):
            sid = f"RS-{kind.upper()}-{j + 1}"
            pools[sid] = u_scene(sid, t, "rescue")
            rescue[kind].append(sid)
    rp = os.path.join(ROOT, "content", "ratings_v8.json")      # v8: "best" = best for surviving the whole trip
    RT = json.load(open(rp)) if os.path.exists(rp) else {}
    for sc in list(pools.values()) + [lg for rt_ in routes.values() for lg in rt_["legs"].values()]:
        for o in sc["options"]:
            o["rating"] = RT.get(sc["id"], {}).get(o["letter"], o["rating"])
    r = C.RULES[mode]
    return {
        "mode": mode, "pools": pools, "routes": routes,
        "rules": {"fast_mult": r["fast_mult"], "safe_mult": r["safe_mult"], "scarce_I": r["scarce_I"],
                  "scarce_day": r["scarce_day"], "scarce_svi": r["scarce_svi"], "cold_hp": r["cold_hp"],
                  "cold_water": r["cold_water"], "companion_step": 0.5, "heater_gal_per_h": 0.3, "wet_mult": 1.5,
                  "fatigue_per_h": 0.0, "fatigue_crash_at": 1000.0, "car_start": 80.0, "car_low": 0.0, "car_off": True, "car_low_fuel_mult": 1.2,
                  "carfix_fuel_mult": 0.9, "supply_floor": 0.35, "stat_ok_share": 0.6, "stat_bonus": 25.0,
                  "siphon_max": 3, "talk_bonus": 150.0, "medkit_heal": 20.0, "medkit_medicine": True, "fuelcan_gal": 5.0, "vouch_hours": 2.0,
                  "wound_turns": 3, "perks": ["mechanic", "nurse", "lookout", "forager", "none", "none"],
                  "hard_supply": 0.8, "hard_roll": -10,
                  # v8: forks only on risky legs; RISKY choices pay off about 60% of the time; small food/water finds in towns
                  "fork_danger": 0.25, "fork_miles": 1e9, "fork_max": 2, "fuel_warn": True, "one_game_a_day": True, "hard_damage": 1.4, "short_last_day": True, "town_fuel_mult": 1.4, "town_fuel_mid": 0.75, "damage_mult": 1.0, "risky_inj_mult": 1.7, "rescue_below": 8.0,
                  "town_food_min": 1.0, "town_food_max": 3.0, "town_water_min": 1.0, "town_water_max": 3.0}   # v15 balance (was 2-6 / 1.5 damage),
        "rescue": rescue,
        "vehicles": json.load(open(os.path.join(ROOT, "content", "vehicles.json"))),   # v10: real vehicle fuel data
        "gate_news": [[g[0], g[1]] for g in d["gate_news"]],
        "news_extra": d["news_extra"],
        "missions": E.MISSIONS,
        # stop scenes about one supply: when that supply is already 60%+ full, a quick "you're fine, keep moving" choice appears
        "premise": {"NYC-L2": "fuel", "PIT-L1": "fuel", "PIT-L5": "water", "BOS-L6": "water", "SEA-L3": "water",
                    "JAC-L4": "food", "JAC-L6": "food", "AUS-L4": "food", "SLC-L3": "fuel", "BOS-L1": "food"},
    }


def main():
    out = {"7": build_mode(7), "5": build_mode(5)}
    path = os.path.join(ROOT, "content", "storylines.json")
    json.dump(out, open(path, "w"), indent=1, ensure_ascii=False)
    n = sum(len(v["pools"]) for v in out.values())
    legs = sum(len(r["legs"]) for v in out.values() for r in v["routes"].values())
    print(f"wrote {path}: {n} pool scenes, {legs} route choices")


if __name__ == "__main__":
    main()
