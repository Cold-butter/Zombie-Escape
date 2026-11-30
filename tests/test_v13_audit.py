"""v13: resource audit. On every route, both modes and both difficulties: the values at the first choice plus every
change logged afterwards equal the final values, and nothing leaves its limits. So what the player is told always
matches what actually happened to their health, food, water and fuel."""
import pytest
from zombie_sim.engine import Game
from zombie_sim.sim import POLICIES, SimUI, assets5
from tests.test_v6 import assets

KEYS = ("health", "food", "water", "fuel")


class Snap(SimUI):
    def __init__(self, pol):
        super().__init__(pol); self.first = None
    def choose(self, g, s, opts, kind):
        if self.first is None:
            self.first = ({k: getattr(g, k) for k in KEYS}, len(g.ledger))
        return super().choose(g, s, opts, kind)


@pytest.mark.parametrize("mode", [7, 5])
def test_every_change_is_logged(mode):
    for city in ("NYC", "BOS", "PIT", "SLC", "JAC", "SEA", "AUS"):
        for seed in range(1, 6):
            for hard in (False, True):
                for pol in ("random", "balanced"):
                    g = Game(*(assets5() if mode == 5 else assets()), city, seed); g.hard = hard
                    ui = Snap(POLICIES[pol]); g.run(ui)
                    vals, n0 = ui.first
                    for k in KEYS:
                        logged = sum(l[k] for l in g.ledger[n0:])
                        assert abs(vals[k] + logged - getattr(g, k)) < 1e-6, (mode, city, seed, hard, pol, k, vals[k], logged, getattr(g, k))
                    assert 0 <= g.health <= 100 and 0 <= g.food <= g.p["max_food"] and 0 <= g.water <= g.p["max_water"]
                    assert 0 <= g.fuel <= g.tank_now() + 1e-6
