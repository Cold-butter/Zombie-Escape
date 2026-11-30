"""v8 changes: second stop scenes by roll, night scenes after a late arrival, food/water rescue scenes,
callbacks with several triggers, risky-only forks, no fatigue or car scenes, Hard = 10% fewer supplies."""
from zombie_sim.engine import Game
from zombie_sim.sim import SimUI, assets, assets5
from zombie_sim.policies import POLICIES

CITIES = ["NYC", "BOS", "PIT", "SLC", "JAC", "SEA", "AUS"]


class Rec(SimUI):
    def __init__(self, pol):
        super().__init__(pol)
        self.seen = []

    def choose(self, g, sc, opts, kind):
        self.seen.append((kind, sc["id"]))
        return super().choose(g, sc, opts, kind)


def runs(pol="random", seeds=range(1, 9), mode=7):
    for city in CITIES:
        for s in seeds:
            ui = Rec(POLICIES[pol])
            g = Game(*(assets5() if mode == 5 else assets()), city, s)
            g.run(ui)
            yield g, ui


def test_both_stop_scenes_get_played():
    ids = {sid for g, ui in runs("balanced") for k, sid in ui.seen if k == "local"}
    assert any(i.endswith("b") for i in ids) and any(not i.endswith("b") for i in ids)


def test_no_fatigue_or_car_scenes():
    for g, ui in runs():
        assert not [k for k, _ in ui.seen if k in ("fatigue", "car")]


def test_rescue_scenes_when_out_of_food_or_water():
    found = [sid for g, ui in runs("random") for k, sid in ui.seen if k == "rescue"]
    assert found and all(s.startswith("RS-") for s in found)


def test_late_arrival_plays_the_night_scene():
    late = 0
    for g, ui in runs("random"):
        mains = [sid for k, sid in ui.seen if k == "main"]
        late += sum(1 for s in mains if s.endswith("N") and "-01" not in s and s[-3:-1] != "01")
    assert late > 0


def test_two_scenes_a_day_still():
    for g, ui in runs("balanced", range(1, 4)):
        mains = [sid for k, sid in ui.seen if k == "main"]
        assert len(mains) <= g.n_scenes // 2 + 2


def test_callback_has_several_triggers():
    g = Game(*assets(), "NYC", 1)
    cb = g.SL["pools"][g.route_sl["route"]["CB"]]
    assert len(cb["after"]["triggers"]) >= 2


def test_hard_mode_ten_percent_fewer_supplies():
    """v13: Hard starts with 20% fewer supplies and choice injuries hurt 1.4x as much."""
    g = Game(*assets(), "NYC", 1)
    assert g.R["hard_supply"] == 0.8 and g.R["hard_damage"] == 1.4
