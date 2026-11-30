"""v6 rules: team feedback (dice bands, siphon limit, skip a checkpoint, stat-aware choices) and the new storylines."""
import pytest

from zombie_sim.sim import assets, assets5, play, SimUI
from zombie_sim.engine import Game, danger_word
from zombie_sim.policies import POLICIES

CITIES = ("NYC", "BOS", "PIT", "SLC", "JAC", "SEA", "AUS")


def new_game(city="NYC", seed=1, mode=7):
    w, c, a, f = assets5() if mode == 5 else assets()
    return Game(w, c, a, f, city, seed)


class Recorder(SimUI):
    def __init__(self, policy, pick=None):
        super().__init__(policy)
        self.kinds, self.scenes, self.pick = [], [], pick

    def choose(self, g, scene, options, kind):
        self.kinds.append(kind)
        self.scenes.append((scene["id"], [o for o in options]))
        if self.pick:
            got = self.pick(g, scene, options, kind)
            if got:
                return got
        return super().choose(g, scene, options, kind)


def test_storylines_load_for_both_modes():
    for mode in (7, 5):
        g = new_game(mode=mode)
        assert g.SL and g.R and g.route_sl["legs"], mode


def test_dice_bands_follow_the_team_rule():
    """1-39 HARD, 40-80 NORMAL, 81-100 EASY, shifted +10 after two good answers and -10 after two risky ones."""
    seen = {"HARD": 0, "NORMAL": 0, "EASY": 0}
    for seed in range(1, 40):
        g = new_game(seed=seed)
        for pair in (["BEST", "OKAY"], ["BEST", "RISKY"], ["RISKY", "WORST"]):
            roll = int(g.rng.get("roll").random() * 100) + 1
            shifted = roll + (10 if pair == ["BEST", "OKAY"] else -10 if pair == ["RISKY", "WORST"] else 0)
            tier = "HARD" if shifted < 40 else "NORMAL" if shifted <= 80 else "EASY"
            seen[tier] += 1
    assert all(seen.values())
    # and the engine uses exactly that table
    g = new_game(seed=3)
    tiers = []
    g.mini_game = lambda ui, tier, double=False: tiers.append(tier)
    g.detour = lambda ui, last: None
    ref = new_game(seed=3)
    for pair in (["BEST", "BEST"], ["OKAY", "RISKY"], ["RISKY", "RISKY"]):
        g.recent = list(pair)
        g.pair_roll(None)
        roll = int(ref.rng.get("roll").random() * 100) + 1
        bad = sum(r in ("RISKY", "WORST") for r in pair)
        s = roll + {0: 10, 1: 0, 2: -10}[bad]
        assert tiers[-1] == ("HARD" if s < 40 else "NORMAL" if s <= 80 else "EASY")


def test_siphon_at_most_three_times_and_never_twice_in_a_row():
    for city in CITIES:
        for seed in range(1, 6):
            ui = Recorder(POLICIES["random"])
            g = Game(*assets(), city, seed)
            g.run(ui)
            assert g.siphons <= 3
            picks = [g.is_siphon(next(o for o in opts if o["letter"] == h[1])) for (sid, opts), h in zip(ui.scenes, g.history)]
            assert not any(a and b for a, b in zip(picks, picks[1:])), (city, seed)


def test_siphon_option_disabled_after_use():
    g = new_game()
    fb = g.fallbacks["out_of_fuel"]
    g.history.append(("X", "A", "OKAY"))
    g.last_siphon = len(g.history) - 1
    opts = g.visible_options(fb)
    assert any(o.get("disabled") for o in opts if g.is_siphon(o))
    g.last_siphon, g.siphons = -9, 3
    assert all(o.get("disabled") for o in g.visible_options(fb) if g.is_siphon(o))


def test_route_choice_only_on_risky_legs():
    """v8: a fork appears only before risky stretches; easy ones just drive on."""
    forks = legs = 0
    for mode in (7, 5):
        for city in ("SEA", "AUS", "NYC", "BOS"):
            ui = Recorder(POLICIES["balanced"])
            g = Game(*(assets5() if mode == 5 else assets()), city, 2)
            seen = []
            orig = g.risky_leg
            g.risky_leg = lambda k: seen.append(orig(k)) or seen[-1]
            g.run(ui)
            assert ui.kinds.count("route") == sum(seen), (mode, city)
            forks += sum(seen)
            legs += len(seen)
    assert 0 < forks < legs


def test_drive_past_a_checkpoint_when_fuel_allows():
    def pick(g, scene, options, kind):
        if kind == "route":
            skip = [o for o in options if (o.get("x") or {}).get("skip")]
            if skip:
                return skip[0]["letter"]
    for city in ("NYC", "BOS", "PIT", "SLC", "AUS"):
      for seed in range(1, 25):
        ui = Recorder(POLICIES["balanced"], pick)
        g = Game(*assets(), city, seed)
        g.run(ui)
        if g.skip_set:
            main_ids = [h[0] for h in g.history if h[0].startswith(city + "-0")]
            skipped = [g.city["scenarios"][i]["id"] for i in g.skip_set]
            assert not set(skipped) & set(main_ids)
            assert g.no_wait
            return
    pytest.fail("no run offered a skip")


def test_stat_aware_choice_appears_when_tank_is_full():
    g = new_game("NYC")
    sc = g.SL["pools"]["NYC-L2"]
    g.fuel = g.p["tank_gallons"]
    opts = g.visible_options(sc)
    extra = [o for o in opts if (o.get("x") or {}).get("bonus") == g.R["stat_bonus"]]
    assert extra and extra[0]["rating"] == "BEST"
    g.fuel = 2.0
    assert not [o for o in g.visible_options(sc) if (o.get("x") or {}).get("bonus") == g.R["stat_bonus"]]


def test_companions_make_food_and_water_go_faster():
    a, b = new_game(), new_game()
    b.companions = 1
    a.advance(12, "driving")
    b.advance(12, "driving")
    used_a, used_b = a.p["start_food"] - a.food, b.p["start_food"] - b.food
    assert used_b == pytest.approx(used_a * 1.5)
    assert b.part_ways() and b.companions == 0


def test_cold_hurts_outdoors_without_a_coat():
    g = new_game("BOS")
    assert g.weather()[0] <= 32
    g.outdoors = True
    h0 = g.health
    g.advance(4, "time (test)")
    assert g.health < h0
    g2 = new_game("BOS")
    g2.items.append("coat")
    g2.outdoors = True
    g2.advance(4, "time (test)")
    assert g2.health == pytest.approx(g2.p["start_health"])


def test_heater_burns_fuel_instead_of_health_when_resting():
    g = new_game("BOS")
    f0, h0 = g.fuel, g.health
    g.advance(6, "rest / waiting")
    assert g.fuel < f0 and g.health == pytest.approx(h0)


def test_supply_factor_is_bounded_and_shrinks_over_time():
    g = new_game("NYC")
    early = g.supply_factor()
    g.hour = 120
    late = g.supply_factor()
    assert g.R["supply_floor"] <= late <= early <= 1.0


def test_news_line_uses_real_county_names():
    g = new_game("NYC")
    line = g.news_line(0)
    assert line.startswith("New York County, New York: ") and danger_word(g.local()[2]) in line


def test_victory_type_and_bonus_are_reported():
    for city in CITIES:
        for seed in range(1, 6):
            g = play(city, seed, POLICIES["balanced"])
            if g.ending == "VICTORY":
                assert g.victory_type in ("ALONE", "TOGETHER", "TREATED", "TALKED_IN", "MISSION")
                s = g.summary()
                assert "bonus" in s and "story" in s
                return
    pytest.fail("no victory to check")


def test_gate_time_does_not_count_against_the_deadline():
    for city in CITIES:
        for seed in range(1, 8):
            g = play(city, seed, POLICIES["balanced"])
            if g.ending == "VICTORY":
                assert g.arrival_hour <= g.p["deadline_hours"]


def test_every_story_option_has_numbers_the_engine_can_use():
    for mode in (7, 5):
        g = new_game(mode=mode)
        scenes = list(g.SL["pools"].values()) + [l for r in g.SL["routes"].values() for l in r["legs"].values()]
        for sc in scenes:
            for o in sc["options"]:
                e = g.expected_option(sc, o, False)
                assert e["hours"] >= 0 or o["attrs"]["travel_hours_saved"] > 0
                assert o["note"], sc["id"]
