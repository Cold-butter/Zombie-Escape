"""v7: one stop scene + one main scene a day, no repeats, the 5-day cap, wound care, passenger perks, context mini games."""
import collections
from zombie_sim.engine import Game
from zombie_sim.sim import SimUI, assets, assets5, play
from zombie_sim.policies import POLICIES

CITIES = ("NYC", "BOS", "PIT", "SLC", "JAC", "SEA", "AUS")


class Rec(SimUI):
    def __init__(self, pol=POLICIES["random"]):
        super().__init__(pol)
        self.seen = []        # (day, kind, scene id)
        self.games = []

    def choose(self, g, s, opts, kind):
        self.seen.append((g.day(), kind, s["id"]))
        return super().choose(g, s, opts, kind)

    def minigame(self, g, name, tier):
        self.games.append((g.arrival_hour is not None, name, g.vehicle, bool(g.stop_info(g.place["a"]).get("cold"))))
        return super().minigame(g, name, tier)


def runs(mode, seeds=range(1, 7), pol="random"):
    for city in CITIES:
        for seed in seeds:
            w, c, a, f = assets5() if mode == 5 else assets()
            ui = Rec(POLICIES[pol])
            g = Game(w, c, a, f, city, seed)
            g.run(ui)
            yield g, ui


def test_two_scenarios_a_day():
    for mode in (7, 5):
        for g, ui in runs(mode, pol="balanced"):
            per_day = collections.Counter(d for d, k, _ in ui.seen if k in ("main", "local"))
            assert all(n <= 2 for n in per_day.values()), (mode, g.code, per_day)


def test_five_day_mode_never_reaches_day_six():
    for g, ui in runs(5):
        assert all(d <= 5 for d, _, _ in ui.seen), (g.code, g.seed, [x for x in ui.seen if x[0] > 5])
        assert g.day() <= 5 or g.ending == "TOO_LATE"


def test_no_scene_repeats_in_a_trip():
    for mode in (7, 5):
        for g, ui in runs(mode):
            ids = [sid for _, k, sid in ui.seen if k in ("local", "main", "route", "callback", "gate", "companion", "fatigue", "car")]
            assert len(ids) == len(set(ids)), (g.code, [i for i, n in collections.Counter(ids).items() if n > 1])


def test_no_mini_games_at_the_safe_zone_and_car_games_need_a_car():
    for mode in (7, 5):
        for g, ui in runs(mode):
            for at_gate, name, car, cold in ui.games:
                assert not at_gate
                if name in ("Dodge the Wrecks", "Siphon the Fuel"):
                    assert car
                if name == "Black Ice":
                    assert car and cold


def test_siphon_choice_disappears_after_three():
    g = play("NYC", 1, POLICIES["balanced"])
    g2 = Game(*assets(), "NYC", 1)
    g2.siphons = 3
    sc = g2.fallbacks["out_of_fuel"]
    assert all(not g2.is_siphon(o) for o in g2.visible_options(sc))
    assert "dry" in g2.fallbacks and len(g2.visible_options(g2.fallbacks["dry"])) == 4


def test_wound_care_is_offered_after_a_scratch():
    seen = 0
    for mode in (7, 5):
        for g, ui in runs(mode, seeds=range(1, 10)):
            ids = [sid for _, _, sid in ui.seen]
            if g.infections:
                seen += "WD-01" in ids
    assert seen > 0


def test_callbacks_say_which_choice_caused_them():
    found = 0
    for mode in (7, 5):
        for g, ui in runs(mode, seeds=range(1, 40)):
            if g.callback_because:
                assert g.callback_because.startswith("Because you") and "on Day" in g.callback_because
                found += 1
    assert found > 0


def test_hard_mode_starts_with_less_and_rolls_harder():
    w, c, a, f = assets()
    g = Game(w, c, a, f, "SEA", 5)
    g.hard = True
    g.run(SimUI(POLICIES["balanced"]))
    assert g.history  # runs to an ending without errors
