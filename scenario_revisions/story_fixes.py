"""Story continuity fixes applied to revised.json (run after revise.py).

Fix 1 (NYC, Day 4-5): the Day 5 bite check talked about a scratch that no scene had set up, on a
"travel partner" the route never introduced. Now the Day 4 Night scene sets it up for every player
(you catch your hand on the semi's torn trailer door), and Day 5 refers to your own scratch.
Fix 2 (NYC callback): the Aching Arm callback assumed a fence, but SCRATCHED can also come from the semi.
"""
import json
import sys

FIX_NOTE = "Story fix: the scratch is now set up on Day 4 Night"


def apply(d):
    c = next(c for c in d["cities"] if c["code"] == "NYC")
    sc = {s["id"]: s for s in c["scenes"]}
    s = sc["NYC-04N"]
    if "torn trailer door" not in s["text"]:
        s["text"] += (" As you edge along the trailer to look, the torn sheet-metal door catches the back of your hand:"
                      " three thin red lines. Metal, you tell yourself. Probably metal.")
        s["story_fix"] = "Added: you scratch your hand on the semi's torn trailer door (sets up the Day 5 bite check)."
    s = sc["NYC-05M"]
    s["text"] = ("At the Mississippi River bridge into Iowa, soldiers with rifles are screening everyone for bites. The scratch on your hand "
                 "from the semi's torn trailer door last night is red and raw. The line is moving fast.")
    s["story_fix"] = "Rewritten: the scratch is now your own, set up on Day 4 Night (before, it was an unexplained scratch on a travel partner the route never introduced)."
    o = {x["letter"]: x for x in s["options"]}
    o["B"]["text"] = "Hide the scratch under your glove"
    o["B"]["changes"] = o["B"].get("changes", []) + ["now your own scratch (set up on Day 4 Night)"]
    o["C"]["text"] = "Skip the line and walk across the icy railroad bridge"
    o["C"]["why"] = "No screening, but the rail bridge is narrow, icy and unlit, and you have to leave the car's heater behind for an hour."
    o["C"]["changes"] = o["C"].get("changes", []) + ["was 'leave your partner behind' (the route has no travel partner)"]
    o["D"]["text"] = "Be honest and show the scratch"
    o["D"]["why"] = "A medic checks it under a light: torn metal, not teeth. Honesty gets the player through, with a medical check and water."
    o["D"]["changes"] = o["D"].get("changes", []) + ["now your own scratch (set up on Day 4 Night)"]
    s = sc["NYC-CB1"]
    s["text"] = ("Two scenarios ago you tore your arm climbing over metal. Now it throbs under your sleeve, red and warm to the touch. "
                 "Your companion glances at it. Was it the metal, or something else?")
    s["story_fix"] = "Rewritten: the scrape can come from the chain-link fence (The Chase) or the semi (Day 4 Night), so the text no longer assumes the fence."
    for x in s["options"]:
        if x["letter"] == "B":
            x["why"] = "Truth: it's from the metal, not a bite. Cleaning stops a real infection, and honesty keeps the companion's trust."
    return d


if __name__ == "__main__":
    for path in sys.argv[1:]:
        d = json.load(open(path, encoding="utf-8"))
        json.dump(apply(d), open(path, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        print("fixed", path)
