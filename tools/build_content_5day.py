"""Build content/scenarios_5day.json from the 5-day scenario script (scenario_revisions/five_day/).

The script lists each option's effects as short text ("+15 food; +8 gal fuel; saves 1 h driving"). This turns
that text into the same option fields the 7-day content uses. Exposure, setting and activity come from the
option text, the same way the 7-day options were annotated (zombie_sim/attributes.py).
"""
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
sys.path.insert(0, os.path.join(ROOT, "scenario_revisions", "five_day"))
from zombie_sim.attributes import annotate_option  # noqa: E402
from content_a import NYC, BOS  # noqa: E402
from content_b import PIT, SLC  # noqa: E402
from content_c import JAC, SEA, AUS  # noqa: E402

TWISTS = {
    "Panic Typing": ("Rolling Barricade", "The words show for 2 seconds, then hide: type them from memory."),
    "Heartbeat Stealth": ("Two Heartbeats", "Two markers: press only when both are in the quiet zone."),
    "Quick-Draw Reaction": ("Decoys", "Fake cues flash first. Press only on STRIKE NOW!"),
    "Pick the Lock": ("Shaky Hands", "The sweet spot moves a little after each pin."),
    "Hotwire the Vehicle": ("Diesel Rig", "Connect GLOW PLUG before STARTER. One extra move."),
    "Backpack Packing": ("Grab and Go", "Items come one at a time: take or leave each within 5 seconds."),
    "Steady Hand": ("Bumpy Road", "The ring's speed changes from stitch to stitch."),
    "Radio Frequency Tuning": ("Channel Hop", "Halfway through, the broadcast jumps to a new frequency. 5 extra seconds of battery."),
}


def parse_fx(fx, why):
    out = {"food": 0, "water": 0, "heal": 0, "fuel": 0.0, "saved": 0.0, "extra_hours": 0.0, "vehicle": "", "harm": 0,
           "medicine_chance": 0.0, "treat": False, "clears": []}
    for part in [x.strip() for x in re.split(r";", fx or "") if x.strip()]:
        low = part.lower()
        if "if you win" in low or low.startswith("screening") or low.startswith("loot") or low.startswith("medkit"):
            continue
        for m in re.finditer(r"([+-]\d+) (food|water)", low):
            out[m.group(2)] += int(m.group(1))
        m = re.search(r"([+-]\d+) health", low)
        if m:
            v = int(m.group(1))
            if "supplies" in low and v < 0:
                pass
            elif v > 0:
                out["heal"] += v
            else:
                out["harm"] += -v
        m = re.search(r"([+-]\d+(?:\.\d+)?) gal", low)
        if m:
            out["fuel"] += float(m.group(1))
        if "fills the tank" in low:
            out["fuel"] = 25.0
        m = re.search(r"saves (\d+(?:\.\d+)?) h", low)
        if m:
            out["saved"] += float(m.group(1))
        m = re.search(r"(?<!saves )\+(\d+(?:\.\d+)?) h\b", low)
        if m:
            out["extra_hours"] += float(m.group(1))
        if "vehicle lost" in low or "vehicle left behind" in low:
            out["vehicle"] = "lost"
        if "vehicle gained" in low:
            out["vehicle"] = "gained"
        m = re.search(r"medicine (\d+)%", low)
        if m:
            out["medicine_chance"] = int(m.group(1)) / 100
        if "hidden infection" in low:
            out["treat"] = True
        m = re.search(r"lose ([A-Z_]+)", part)
        if m:
            out["clears"].append(m.group(1))
    return out


# Temporary passengers the player chooses to take (food and water drain faster until the next stop).
JOINS = {("NYC5-02N", "A"): 2}


def build_option(o, scene_id, is_final):
    fx = parse_fx(o["fx"], o["why"])
    base = annotate_option({"text": o["text"], "note": o["why"]}, is_final)
    hours = o["hours"] + fx["extra_hours"]
    attrs = {"activity": base["activity"], "hours": hours, "exposure": base["exposure"], "setting": base["setting"],
             "fuel_gal": fx["fuel"], "vehicle": fx["vehicle"], "miles_bonus": 0.0, "travel_hours_saved": fx["saved"],
             "denied_entry": 0, "medicine": 0, "evidence": o["fx"] or ""}
    out = {"letter": o["letter"], "text": o["text"], "rating": o["rating"], "looks": o["looks"], "injury_chance": o["injury"],
           "damage": o["damage"], "food": fx["food"], "water": fx["water"], "heal": fx["heal"], "note": o["why"], "attrs": attrs}
    if fx["harm"]:
        out["harm"] = {"health": fx["harm"], "reason": o["why"]}
    if fx["medicine_chance"]:
        out["medicine_chance"] = fx["medicine_chance"]
    if fx["treat"]:
        out["treat"] = True
    if fx["clears"]:
        out["clears_flags"] = fx["clears"]
    if (scene_id, o["letter"]) in JOINS:
        out["x"] = {"comp": JOINS[(scene_id, o["letter"])]}
    if o["flag"]:
        out["sets_flags"] = [o["flag"]]
    if o["minigame"]:
        out["minigame"], out["minigame_why"] = o["minigame"][0], o["minigame"][1]
    if o["requires"]:
        out["requires_flag"] = o["requires"]
        m = re.search(r"without[^:]*:\s*([^.]*)", o["why"] + " " + (o["fx"] or ""), re.I)
        penalty = m.group(1) if m else "+2 h"
        ph = re.search(r"\+(\d+(?:\.\d+)?) h", penalty)
        inj = re.search(r"injury (\d+)%", penalty)
        alt_attrs = dict(attrs, hours=hours + (float(ph.group(1)) if ph else 0.0), travel_hours_saved=0.0)
        out["alt"] = {"text": f"{o['text']} (without {o['requires'].replace('_', ' ').lower()})", "note": f"Without {o['requires']}: {penalty.strip()}.",
                      "injury_chance": int(inj.group(1)) if inj else o["injury"], "damage": o["damage"], "rating": o["rating"],
                      "food": out["food"], "water": out["water"], "heal": 0, "attrs": alt_attrs}
    return out


def treatment_option():
    return {"letter": "T", "text": "Find a medic or clinic and get treated", "rating": "BEST", "looks": "", "injury_chance": 5, "damage": 5,
            "food": 0, "water": 0, "heal": 0, "treat": True, "condition": "infected_symptoms",
            "note": "You know you're infected. A medic's treatment works 90% of the time and costs about 2 hours.",
            "attrs": {"activity": "social", "hours": 2.0, "exposure": "medium", "setting": "shelter", "fuel_gal": 0.0, "vehicle": "",
                      "miles_bonus": 0.0, "travel_hours_saved": 0.0, "denied_entry": 0, "medicine": 0, "evidence": "treatment option (shown when you know you're infected)"}}


def build_route(r):
    main = []
    for i, s in enumerate(r["main"]):
        opts = [build_option(o, s["id"], i == len(r["main"]) - 1) for o in s["options"]]
        if s["time"] == "Morning":
            opts.append(treatment_option())
        main.append({"id": s["id"], "day": s["day"], "time": s["time"], "title": s["title"], "text": s["text"], "weather_note": "", "options": opts})
    branches = [{"id": s["id"], "title": s["title"], "text": s["text"], "type": "RISKY", "days": list(s["day"]),
                 "options": [build_option(o, s["id"], False) for o in s["options"]]} for s in r["detours"]]
    callbacks = [{"id": s["id"], "title": s["title"], "text": s["text"], "trigger_flag": s["trigger"], "delay": s["delay"],
                  "options": [build_option(o, s["id"], False) for o in s["options"]]} for s in r["callbacks"]]
    return {"code": r["code"], "name": r["name"], "start": r["start"], "end": r["end"], "companion": r["companion"], "rival": r["rival"],
            "premise": r["premise"], "flags": r["flags"], "scenarios": main, "branches": branches, "callbacks": callbacks}


def main():
    c7 = json.load(open(os.path.join(ROOT, "content", "scenarios_v2.json"), encoding="utf-8"))
    out = {"mode": 5, "version": 4, "source": "docs/word/Zombie_Escape_5Day_Scenarios.docx",
           "cities": [build_route(r) for r in (NYC, BOS, PIT, SLC, JAC, SEA, AUS)],
           "events": c7["events"], "action_minigames": c7["action_minigames"], "pack": c7["pack"],
           "twists": {k: {"name": v[0], "how": v[1]} for k, v in TWISTS.items()}}
    path = os.path.join(ROOT, "content", "scenarios_5day.json")
    json.dump(out, open(path, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    n = sum(len(c[k]) for c in out["cities"] for k in ("scenarios", "branches", "callbacks"))
    print(f"Wrote {path}: {n} scenes")


if __name__ == "__main__":
    main()
