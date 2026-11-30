"""The player travels alone: no traveling companions, only passengers the player chooses to take."""
import json, os, re
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HELPERS = ["Dani", "Marisol", "Bea", "Hollis", "June", "Kai", "Rosa"]
RIDING = re.compile(r"(is|she's|he's|still) (riding )?with you|riding along|came with you|your companion|you and (Dani|Marisol|Bea|Hollis|June|Kai|Rosa)\b", re.I)


def _texts(x):
    if isinstance(x, dict):
        for v in x.values():
            yield from _texts(v)
    elif isinstance(x, list):
        for v in x:
            yield from _texts(v)
    elif isinstance(x, str):
        yield x


def test_no_traveling_companions():
    for f in ("scenarios_v2.json", "scenarios_5day.json"):
        d = json.load(open(os.path.join(ROOT, "content", f), encoding="utf-8"))
        bad = [t for t in _texts(d) if RIDING.search(t)]
        assert not bad, (f, bad[:3])


def test_chosen_passengers_drain_food_and_water():
    for f, keys in (("scenarios_v2.json", {"NYC-R2:B", "SEA-04M:D", "PIT-02N:A", "PIT-02N:D"}), ("scenarios_5day.json", {"NYC5-02N:A"})):
        d = json.load(open(os.path.join(ROOT, "content", f), encoding="utf-8"))
        found = {f'{t["id"]}:{o["letter"]}' for t in _scenes(d) for o in t["options"] if (o.get("x") or {}).get("comp")}
        assert keys <= found, (f, keys - found)


def _scenes(x):
    if isinstance(x, dict):
        if "options" in x and "id" in x:
            yield x
        for v in x.values():
            yield from _scenes(v)
    elif isinstance(x, list):
        for v in x:
            yield from _scenes(v)


NAMES = re.compile(r"\b(Dani|Ortiz|Marisol|Reyes|Bea|Kowalski|Hollis|Mercer|Okafor|Kai|Nakoa|Delgado|Halvorsen|Pryor|Iron Saints|Deacon|Ruth|Big Sky Patrol)\b|(?<!Santa )\bRosa\b")


def test_no_named_characters():
    """Everyone the player meets is an unnamed stranger."""
    for f in ("scenarios_v2.json", "scenarios_5day.json", "storylines.json"):
        d = json.load(open(os.path.join(ROOT, "content", f), encoding="utf-8"))
        bad = [t for t in _texts(d) if NAMES.search(t)]
        assert not bad, (f, bad[:3])


def test_every_scene_has_four_choices():
    for f in ("scenarios_v2.json", "scenarios_5day.json", "storylines.json"):
        d = json.load(open(os.path.join(ROOT, "content", f), encoding="utf-8"))
        short = [s["id"] for s in _scenes(d) if len(s["options"]) < 4]
        assert not short, (f, short[:5])
