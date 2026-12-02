"""v23: tag each storyline choice's exposure from what the choice actually does.

The original tags came from each scene's default activity, so 85% of choices were "low" exposure.
This pass reads the choice text and raises the tag (never lowers it):
  contact - touching, holding or fighting someone
  high    - crowds, lines and packed places (shelters, stations, hospitals, camps)
  medium  - enclosed spaces and face-to-face dealings (searching buildings, trading, picking someone up)
Run after content/storylines.json is built:  python3 tools/retag_exposure.py
It is idempotent: running it twice changes nothing.
"""
import json, os, re

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
PATH = os.path.join(ROOT, "content", "storylines.json")
RANK = {"low": 0, "medium": 1, "high": 2, "contact": 3}
RULES = [
    ("contact", re.compile(r"\b(grab (him|her|them|the (man|woman|kid|boy|girl))|pull (him|her|them)|drag|carry (him|her|them|the)|lift (him|her)|"
                           r"tackle|fight|wrestle|bandage|check (his|her) pulse|help (him|her|them) up|hold (him|her)|restrain|hug|"
                           r"pick (him|her|them) up|let (him|her|them) in|shove|push past|elbow|hand[- ]to[- ]hand)\b", re.I)),
    ("high", re.compile(r"\b(crowd(ed|s)?|in line|the line|food line|queue|packed|church|gym|stadium|arena|"
                        r"(the|a|church|school|red cross|emergency|public) shelter|(the|a|refugee|guard|fema) camp\b|rally|market|mob|everyone|refugees?|terminal|"
                        r"(bus|train|subway|police|fire) station|airport|hospital|emergency room|food bank|soup kitchen|aid tent|"
                        r"festival|concert|party|protest|mall|casino|join (them|the group|the convoy|the line))\b", re.I)),
    ("medium", re.compile(r"\b(search|raid|loot|explore|go inside|go in\b|enter|inside|back room|basement|warehouse|store|shop|house|motel|hotel|"
                          r"office|garage|barn|cabin|building|tunnel|subway|knock|trade|talk|ask|offer|help|give (a|them a|her a|him a) ride|"
                          r"ride with|hitchhik|pick up|approach|meet|follow (him|her|them)|accept|get checked|screening|rations|"
                          r"gas station|truck stop|rest stop|clinic|pharmacy|convoy|bus\b|train\b|ferry|barge)\b", re.I)),
]


AVOID = re.compile(r"\b(skip|avoid|stay away|steer clear|too crowded|keep moving|keep driving|go around|bypass|without stopping|"
                   r"don't|do not|stay out|leave|drive (on|past|away)|turn back|wait (it out )?in the car)\b", re.I)   # choices that keep you away


def retag(o):
    a = o.get("attrs")
    if not a or AVOID.search(o.get("text", "")):
        return False
    cur = a.get("exposure", "low")
    for level, rx in RULES:
        m = rx.search(o.get("text", ""))
        if m and RANK[level] > RANK.get(cur, 0):
            a["exposure"] = level
            a["evidence"] = (a.get("evidence", "") + f"; v23 exposure {level}: {m.group(0).lower()}").lstrip("; ")
            return True
    return False


def walk(x, out):
    if isinstance(x, dict):
        if "letter" in x and "attrs" in x:
            out.append(x)
        for v in x.values():
            walk(v, out)
    elif isinstance(x, list):
        for v in x:
            walk(v, out)


def main():
    d = json.load(open(PATH))
    opts = []
    walk(d, opts)
    n = sum(retag(o) for o in opts)
    json.dump(d, open(PATH, "w"), indent=1, ensure_ascii=False)
    from collections import Counter
    print(f"retagged {n} of {len(opts)} choices;", dict(Counter(o['attrs']['exposure'] for o in opts)))


if __name__ == "__main__":
    main()
