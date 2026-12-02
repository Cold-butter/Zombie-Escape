"""
Game rules, separated from any screen. The console game, the Monte Carlo simulator and
the tests all drive this same engine. web/sim.js is a line-by-line port (checked by
tests/test_parity.py).

The engine talks to a "ui" object:
  choose(game, scene, options, kind) -> letter      kind: main / callback / detour / fallback / event
  outcome(game, scene, option, result)              result has the full calculation breakdown
  minigame(game, name, tier) -> (win, bonus) or None   None = simulate with fixed win odds
  message(game, title, msgs)
  end(game)

v2 (revised scenarios): options can be unlocked by flags, appear only in certain situations
(low fuel, symptoms, behind schedule, low health), carry fixed health costs with a reason,
start treatment, play an action mini game, or change the final gate. Five event scenes are
placed by real data (CDC SVI, % aged 65+) or by the player's state.
"""
import json
import math
import os

from .params import PARAMS, MINIGAMES, MINIGAME_ORDER, CURE_FLAGS, params_for
from .rng import Streams
from .seir import Trajectory, age_multiplier

# a failed action mini game makes NOISE: the next choice is one exposure level riskier
EXPOSURE_UP = {"none": "low", "low": "medium", "medium": "high", "high": "contact", "contact": "contact"}

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RATINGS = ("BEST", "OKAY", "RISKY", "WORST")
ENDINGS = {
    "VICTORY": "Reached the safe zone alive, uninfected and before the deadline.",
    "DIED": "Health reached 0.",
    "TURNED": "The infection reached onset before it was treated.",
    "TOO_LATE": "The safe zone closed (Day 7 midnight) before the player arrived.",
    "STRANDED": "Ran out of ways to keep moving (no fuel or vehicle after repeated fallback scenes).",
    "DENIED": "Reached the safe zone but was turned away at the gate.",
}
EVENT_ORDER = ("rabies", "fuel", "r0", "svi", "age")
DANGER_ORDER = ("Low", "Moderate", "High", "Severe")
VICTORY_TYPES = {
    "ALONE": "Survived alone", "TOGETHER": "Survived together", "TREATED": "Infected but treated",
    "TALKED_IN": "Talked your way in", "MISSION": "Side mission hero",
}
REST_SOURCES = ("rest / waiting",)
PERK_TEXT = {"mechanic": "Your passenger is a mechanic: they'll tune up the car on the way (+15 car).",
             "nurse": "Your passenger is a nurse: they'll patch you up on the way (+10 health).",
             "lookout": "Your passenger keeps watch out the window: the road ahead is safer (danger ×0.8).",
             "forager": "Your passenger knows where to look for supplies (+6 food, +6 water when you part).",
             "none": "Your passenger mostly sleeps. No help, but no trouble either."}
GAME_NEEDS = {"Dodge the Wrecks": "car", "Black Ice": "cold_car", "Siphon the Fuel": "car", "Hotwire the Vehicle": "no_car"}


def danger_word(i):
    return "Low" if i < 0.03 else "Moderate" if i < 0.1 else "High" if i < 0.25 else "Severe"


def load_fallbacks(path=os.path.join(ROOT, "content", "fallbacks.json")):
    with open(path, encoding="utf-8") as f:
        scenes = json.load(f)["scenes"]
    out = {}
    pools = {}
    for s in scenes:            # v11: several scenes per kind, used in turn so they don't repeat
        out.setdefault(s["kind"], s)
        pools.setdefault(s["kind"], []).append(s)
    out["pools"] = pools
    return out


def clamp(x, lo, hi):
    return lo if x < lo else hi if x > hi else x


def option_flags(o):
    out = list(o.get("sets_flags") or [])
    if o.get("sets_flag"):
        out.append(o["sets_flag"])
    return out


class Game:
    def __init__(self, world, content, attrs, fallbacks, city_code, seed, p=PARAMS):
        self.mode = int(content.get("mode", 7))
        if self.mode == 5 and p is PARAMS:
            p = params_for(5)
        self.p = p
        self.rng = Streams(seed)
        self.seed = seed
        self.city = next(c for c in content["cities"] if c["code"] == city_code)
        self.code = city_code
        self.attrs = attrs
        self.fallbacks = fallbacks
        self.events_content = {e["trigger"]: e for e in content.get("events", [])}
        self.rgames = {g["name"]: g for g in content.get("action_minigames", [])}
        self.pack = content.get("pack", {})
        self.pool = list(MINIGAME_ORDER) + [g["name"] for g in content.get("action_minigames", [])]
        self.stops = world["routes5"][city_code] if self.mode == 5 else world["routes"][city_code]
        self.counties = world["counties"]
        self.daylight = world.get("daylight") or {}
        self.stations = world["stations"]
        self.svi = world.get("svi") or {}
        self.age_ref = world.get("age_ref")
        self.total_mi = self.stops[-1]["cum_mi"]
        self.strength = self.rng.get("outbreak").uniform(p["outbreak_strength_min"], p["outbreak_strength_max"])
        self.traj = [Trajectory(self.counties[s["geoid"]]["density"], self.stations[s["station"]]["tavg_f"],
                                self.strength, p, self.age_mult(s["geoid"]), s.get("i0")) for s in self.stops]
        # story stops: Morning d at waypoint d, Night d halfway to waypoint d+1, the last Night at the safe zone
        self.n_scenes = len(self.city["scenarios"])
        last = len(self.stops) - 1
        self.places = []
        for i in range(self.n_scenes):
            d = i // 2 + 1
            if i == self.n_scenes - 1:
                self.places.append({"a": last, "b": last, "mi": self.stops[last]["cum_mi"], "nominal": (d - 1) * 24 + 12.0})
            elif i % 2 == 0:
                self.places.append({"a": d - 1, "b": d - 1, "mi": self.stops[d - 1]["cum_mi"], "nominal": (d - 1) * 24.0})
            else:
                self.places.append({"a": d - 1, "b": d, "mi": (self.stops[d - 1]["cum_mi"] + self.stops[d]["cum_mi"]) / 2,
                                    "nominal": (d - 1) * 24 + 12.0})
        self.place = self.places[0]
        self.hour = 0.0
        self.miles = 0.0
        self.fuel = p["start_fuel_gallons"]
        self.vehicle = True
        self.veh = None          # v10: vehicle profile key (real fuel data)
        self.forks_shown = 0
        self.game_day = -1         # v13: the day the last mini game was played
        self.fb_n = {}            # v11: which fallback scene of each kind comes next
        self.fuel_out_leg = -9    # v11: the last stretch that ran out of fuel
        self.warn_place = -9      # v11: where the last low-fuel warning was
        self.spare = 0.0          # v13: spare cans for a stretch longer than one tank
        self.crash_why = None    # v10: the driving choice that made a crash more likely
        self.health, self.food, self.water = p["start_health"], p["start_food"], p["start_water"]
        self.flags = []
        self.infection = None   # {"at": hour, "warned": bool, "treated": bool}
        self.infections = 0
        self.injuries = 0
        self.saved_hours = 0.0
        self.quarantine_hours = 0.0
        self.pending = []       # [scenes_left, callback]
        self.played_callbacks = []
        self.used_branches = []
        self.used_games = []
        self.played_events = []
        self.story_game = None
        self.fuel_outs = 0
        self.recent = []
        self.history = []       # (scene id, letter, rating)
        self.ledger = []        # {"day", "source", "health", "food", "water", "fuel"}
        self.events = []        # timeline for the report / charts
        self.msgs = []
        self.ending = None
        self.ending_detail = ""
        self.scene_index = 0
        self.minigame_log = {"HARD": 0, "NORMAL": 0, "EASY": 0, "wins": 0, "detours": 0}
        # ---- v6 storylines
        self.SL = content.get("storylines")
        self.R = (self.SL or {}).get("rules", {})
        self.route_sl = (self.SL or {}).get("routes", {}).get(city_code, {"stops": {}, "legs": {}})
        self.bonus = 0.0
        self.companions = 0
        self.comp_stay = False
        self.items = []
        self.fatigue = 0.0
        self.car = self.R.get("car_start", 80.0)
        self.late_arrival = False
        self.rescue_n = {}
        self.wet = False
        self.siphons = 0
        self.last_siphon = -9
        self.leg = self.new_leg()
        self.pending_surprise = None
        self.used_story = []
        self.no_wait = False
        self.skip_set = []
        self.arrival_hour = None
        self.vouched = False
        self.talked = False
        self.victory_type = None
        self.outdoors = False
        self.forks = {}
        self.ride_pending = False
        self.mission = None
        self.mission_state = None
        self.mission_k = None
        # ---- v7: one stop scene + one main scene a day, wound care, passenger perks, hard mode
        self.hard = False
        self.wound_due = 0
        self.perk = None
        self.perks_seen = []
        self.route_done = []      # route-only scenes already played (P, F, C, CB)
        self.callback_because = None
        self.last_roll = None
        if self.SL and self.SL.get("missions"):
            ms = self.SL["missions"]
            self.mission = ms[int(self.rng.get("mission").random() * len(ms))]
            self.mission_k = self.mission_stop(self.mission)

    # ------------------------------------------------------------------ data helpers
    def age_mult(self, geoid):
        d = self.svi.get(geoid)
        if not d or self.age_ref is None:
            return 1.0
        return age_multiplier(d["pct65"], self.age_ref, self.p)

    def svi_here(self, place=None):
        pl = place or self.place
        d = self.svi.get(self.stops[pl["a"]]["geoid"])
        return d["svi"] if d and d["svi"] is not None else None

    def pct65_here(self, place=None):
        pl = place or self.place
        d = self.svi.get(self.stops[pl["a"]]["geoid"])
        return d["pct65"] if d else None

    # ------------------------------------------------------------------ clock & place
    def day(self):
        """Calendar day (Day 1 starts at game hour 0 = 08:00, so Day 2 starts at hour 16 = midnight)."""
        return int((self.hour + 8.0) // 24) + 1

    def is_night(self):
        """v23: dark = before civil dawn or after civil dusk where you are (real January daylight); 20:00-06:00 if unknown."""
        h = (8.0 + self.hour) % 24.0
        dl = self.daylight.get(self.stops[self.place["a"]]["geoid"]) if self.daylight and self.R else None
        if not dl:
            return h >= 20.0 or h < 6.0
        return h >= dl["dusk"] or h < dl["dawn"]

    def outbreak_day(self):
        return self.p["outbreak_start_day"] + self.hour / 24.0

    def local(self, place=None):
        """S, E, I, R shares where the player is. Halfway points average the two counties' curves."""
        pl = place or self.place
        t = self.outbreak_day()
        a = self.traj[pl["a"]].at(t)
        if pl["a"] == pl["b"]:
            return a
        b = self.traj[pl["b"]].at(t)
        return tuple((a[j] + b[j]) / 2 for j in range(4))

    def place_label(self, place=None):
        pl = place or self.place
        if pl["a"] == pl["b"]:
            return self.stops[pl["a"]]["label"]
        return f"Between {self.stops[pl['a']]['label']} and {self.stops[pl['b']]['label']}"

    def weather(self, place=None):
        pl = place or self.place
        s1 = self.stations[self.stops[pl["a"]]["station"]]
        s2 = self.stations[self.stops[pl["b"]]["station"]]
        temp = (s1["tavg_f"] + s2["tavg_f"]) / 2
        snow = None if (s1["snow_in"] is None or s2["snow_in"] is None) else (s1["snow_in"] + s2["snow_in"]) / 2
        return temp, snow

    def hours_behind(self):
        return self.hour - self.places[self.scene_index]["nominal"]

    # ------------------------------------------------------------------ v6 helpers
    def new_leg(self):
        return {"danger": 1.0, "surprise": 1.0, "crash": 1.0, "fuel": 1.0, "infx": 1.0, "injx": 1.0, "townfind": 1.0}

    def stop_info(self, k):
        return self.route_sl["stops"].get(str(k)) or {}

    def mission_stop(self, m):
        st = sorted((int(k), v) for k, v in self.route_sl["stops"].items())
        mid = [(k, v) for k, v in st if 0 < k < len(self.stops) - 1]
        if not mid:
            return None
        if m["pickup"] == "densest":
            return max(mid, key=lambda kv: kv[1]["density"])[0]
        if m["pickup"] == "old":
            return next((k for k, v in mid if v["help"]), mid[0][0])
        if m["pickup"] == "rural":
            return next((k for k, v in mid if v["density"] < 100), mid[0][0])
        return mid[0][0]

    def stop_place(self, k):
        return {"a": k, "b": k, "mi": self.stops[k]["cum_mi"], "nominal": 0.0}

    def danger_here(self, place=None):
        return danger_word(self.local(place)[2])

    def supply_factor(self, k=None):
        """Town finds shrink as the outbreak grows, as days pass, and where vulnerability (SVI) is high."""
        R = self.R
        if not R:
            return 1.0
        pl = self.place if k is None else self.stop_place(k)
        I = self.local(pl)[2]
        svi = self.svi_here(pl) or 0.0
        return clamp(1.0 - R["scarce_I"] * I - R["scarce_day"] * (self.day() - 1) - R["scarce_svi"] * svi, R["supply_floor"], 1.0)

    def fuel_mult(self):
        m = self.leg["fuel"]
        if self.R and self.car < self.R["car_low"]:
            m *= self.R["car_low_fuel_mult"]
        if "carfix" in self.items:
            m *= self.R.get("carfix_fuel_mult", 1.0)
        return m

    # ---- v10: the vehicle you're driving (real EPA fuel economy and manufacturer tank sizes)
    def veh_profile(self):
        V = (self.SL or {}).get("vehicles") if self.R else None
        return V["profiles"].get(self.veh, V["profiles"][V["start"]]) if V else None

    def mpg_now(self):
        v = self.veh_profile()
        return v["mpg"] if v else self.p["mpg"]

    def tank_now(self):
        v = self.veh_profile()
        return v["tank"] if v else self.p["tank_gallons"]

    def switch_vehicle(self, key):
        V = (self.SL or {}).get("vehicles") if self.R else None
        if not V or key not in V["profiles"]:
            return
        self.veh = key
        over = self.fuel - self.tank_now()
        if over > 1e-9:   # v13: logged, so the numbers add up
            self.change("smaller tank", fuel=-over)
        extra = f" (its {V['profiles'][key]['tank']}-gallon tank holds {over:.1f} gal less, so you leave the rest behind)" if over > 0.05 else ""
        self.msgs.append({"kind": "", "text": f"You're now driving a {V['profiles'][key]['label']}{extra}."})

    def crash_mult(self):
        m = self.leg["crash"]
        if self.R and self.fatigue > self.R["fatigue_crash_at"]:
            m *= 2.0
        return m

    def news_line(self, k):
        pl = self.stop_place(k)
        I = self.local(pl)[2]
        t0 = self.hour
        self.hour = t0 + 12.0
        I2 = self.local(pl)[2]
        self.hour = t0
        trend = "surging" if I2 >= I * 1.5 else "rising fast" if I2 >= I * 1.4 else "rising" if I2 > I * 1.03 else "leveling off"
        info = self.stop_info(k)
        co = self.counties[self.stops[k]["geoid"]]
        return f"{co['name']}, {info.get('state', co.get('state', ''))}: {danger_word(I)} and {trend}"

    def is_siphon(self, o):
        return bool((o.get("x") or {}).get("siphon")) or "siphon" in o["text"].lower()

    def part_ways(self):
        """The player leaves their passengers (UI button). Saves food and water."""
        if self.companions:
            self.companions = 0
            self.comp_stay = False
            return True
        return False

    # ------------------------------------------------------------------ resources
    def change(self, source, health=0.0, food=0.0, water=0.0, fuel=0.0):
        p = self.p
        old = (self.health, self.food, self.water, self.fuel)
        self.health = clamp(self.health + health, 0.0, p["max_health"])
        self.food = clamp(self.food + food, 0.0, p["max_food"])
        self.water = clamp(self.water + water, 0.0, p["max_water"])
        self.fuel = clamp(self.fuel + fuel, 0.0, self.tank_now())
        real = (self.health - old[0], self.food - old[1], self.water - old[2], self.fuel - old[3])
        if any(abs(x) > 1e-9 for x in real):
            self.ledger.append({"day": self.day(), "hour": self.hour, "source": source, "health": real[0],
                                "food": real[1], "water": real[2], "fuel": real[3]})
        if self.health <= 0 and not self.ending:
            self.end("DIED", source)
        return real

    def injury_why(self, a, what):
        """A short, plain reason for an injury (shown with the health loss)."""
        exp = (a or {}).get("exposure", "")
        setting = (a or {}).get("setting", "")
        if exp in ("high", "contact"):
            cause = "an infected lunged at you"
        elif setting == "vehicle":
            cause = "you were thrown against the door"
        elif self.weather()[0] <= 32.0 and setting == "open":
            cause = "you slipped on the ice"
        else:
            cause = "you cut yourself on broken glass"
        return f"{cause} ({what})"

    def hurt(self, amount, source, why):
        """Every health loss goes through here, so it always carries a reason."""
        self.msgs.append({"kind": "bad", "text": f"-{amount:g} health: {why}", "why": why, "health": -amount, "source": source})
        self.change(source, health=-amount)

    def advance(self, hours, source):
        """Move the clock forward: food/water drain, starvation, and the hidden infection timeline."""
        if hours <= 0 or self.ending:
            return
        p = self.p
        if self.R and self.arrival_hour is not None:      # v7: time at the gate is screening; the clock stops before the deadline
            self.quarantine_hours += hours
            hours = max(0.0, min(hours, p["deadline_hours"] - 1.0 / 60.0 - self.hour))
            if hours <= 0:
                return
        late = False
        if self.R and self.arrival_hour is None and self.hour + hours > p["deadline_hours"]:   # v7: the trip ends at the deadline
            hours = max(0.0, p["deadline_hours"] - 1.0 / 60.0 - self.hour)
            late = True
        mult = 1.0 + self.R.get("companion_step", 0.5) * self.companions if self.R else 1.0
        fr, wr = p["food_drain_per_12h"] / 12.0 * mult, p["water_drain_per_12h"] / 12.0 * mult
        h_food0 = max(0.0, hours - self.food / fr)    # hours spent at 0 food during this stretch
        h_water0 = max(0.0, hours - self.water / wr)
        self.hour += hours
        self.change("hunger & thirst", food=-fr * hours, water=-wr * hours)
        dmg = p["starving_damage_per_12h"] * h_food0 / 12.0 + p["dehydrated_damage_per_12h"] * h_water0 / 12.0
        if dmg > 0:
            why = "you ran out of " + ("food and water" if h_food0 > 0 and h_water0 > 0 else "food" if h_food0 > 0 else "water")
            self.msgs.append({"kind": "bad", "text": f"-{dmg:.1f} health: {why}", "why": why})
            self.change("starving / dehydrated", health=-dmg)
        if self.R and not self.ending:
            self.v6_tick(hours, source)
        self.check_infection()
        if late and not self.ending:
            self.end("TOO_LATE", "the safe zone closed at midnight before you got there")

    def v6_tick(self, hours, source):
        """Fatigue, cold exposure (NOAA January normal), wet clothes and side-mission costs for a stretch of time."""
        R = self.R
        resting = source in REST_SOURCES
        self.fatigue = 0.0 if resting else min(100.0, self.fatigue + R["fatigue_per_h"] * hours)
        temp = self.weather()[0]
        if temp <= 32.0:
            cold_h = hours if self.outdoors else 0.0
            if resting and not self.outdoors:
                if self.vehicle and self.fuel > 0:
                    need = R["heater_gal_per_h"] * hours
                    burn = min(self.fuel, need)
                    self.change("car heater", fuel=-burn)
                    cold_h = hours * (1.0 - burn / need) if need > 0 else 0.0
                    if burn > 0.05:
                        self.msgs.append({"kind": "", "text": f"The heater kept you warm ({burn:.1f} gal of fuel)."})
                elif not self.vehicle:
                    cold_h = hours
            if cold_h > 0 and "coat" not in self.items:
                hp = R["cold_hp"][1] if temp < 25.0 else R["cold_hp"][0]
                dmg = hp * cold_h * (R["wet_mult"] if self.wet else 1.0)
                self.change("cold", water=-R["cold_water"] * cold_h)
                self.msgs.append({"kind": "bad", "text": f"-{dmg:.1f} health: exposed to the cold ({temp:.0f}°F)", "why": "exposed to the cold", "health": -dmg, "source": "cold"})
                self.change("cold", health=-dmg)
        if resting:
            self.wet = False
        if self.mission and self.mission_state == "carrying" and self.mission.get("per_day"):
            pd = self.mission["per_day"]
            self.change("side mission", food=pd.get("food", 0.0) * hours / 24.0, water=pd.get("water", 0.0) * hours / 24.0)

    def check_infection(self):
        inf = self.infection
        if not inf or inf["treated"] or self.ending:
            return
        p = self.p
        age = self.hour - inf["at"]
        warn_at = p["incubation_hours_player"] - p["warning_hours_before_onset"]
        if "SYMPTOM_LIST" in self.flags:
            warn_at -= p["symptom_list_hours"]
        if not inf["warned"] and age >= warn_at:
            inf["warned"] = True
            self.msgs.append({"kind": "bad", "text": f"A fever is building and the {self.wword()} throbs. You've been infected."})
            self.try_treatment("medicine in your pack")
        if not inf["treated"] and age >= p["incubation_hours_player"]:
            self.end("TURNED", f"infected at {self.fmt_hour(inf['at'])}, untreated at onset")

    def try_treatment(self, how):
        cure = next((f for f in CURE_FLAGS if f in self.flags), None)
        if not cure or not self.infection or self.infection["treated"]:
            return False
        self.flags.remove(cure)
        return self.treat(how)

    def wword(self):
        """v18: bites and scratches work the same; only the words and the screen effect differ."""
        return "bite" if self.infection and self.infection.get("kind") == "bite" else "scratch"

    def treat(self, how):
        """v22: treating costs water and time, and a bite is harder to clean than a scratch."""
        p = self.p
        bite = bool(self.infection) and self.infection.get("kind") == "bite"
        if p.get("treat_water"):
            self.change(f"cleaning the {self.wword()}", water=-p["treat_water"])
        if p.get("treat_hours"):
            self.hour += p["treat_hours"]
        ok = self.rng.get("treat").random() < (p["bite_treatment_success"] if bite and p.get("bite_treatment_success") is not None else p["treatment_success"])
        self.events.append({"hour": self.hour, "type": "treatment", "ok": ok})
        if ok:
            self.infection["treated"] = True
            self.msgs.append({"kind": "good", "treat": "ok", "text": f"You treated the {self.wword()} with {how}. The infection didn't take hold."})
        else:
            self.msgs.append({"kind": "bad", "treat": "fail", "text": f"The treatment ({how}) didn't work. The {self.wword()} is getting worse."})
        return ok

    def fmt_hour(self, h):
        t = 8.0 + h
        return f"Day {int(t // 24) + 1} {int(t % 24):02d}:{min(59, int((t % 1) * 60 + 1e-6)):02d}"  # minutes round down, so the clock never shows 23:00 at 23:59

    def end(self, kind, detail=""):
        if not self.ending:
            self.ending = kind
            self.ending_detail = detail
            self.events.append({"hour": self.hour, "type": "ending", "ending": kind})

    # ------------------------------------------------------------------ risk models
    def option_attrs(self, scene, o):
        if "attrs" in o:
            a = o["attrs"]
        else:
            key = f"{scene['id']}:{o['letter']}" + (":alt" if o.get("_alt") else "")
            if key not in self.attrs:
                raise KeyError(f"No decision attributes for option {key}. Rebuild content/option_attributes.csv.")
            a = self.attrs[key]
        return self.effective_attrs(o, a)

    def effective_attrs(self, o, a):
        """Situational changes to an option's time and exposure (no randomness, no state changes)."""
        a = dict(a)
        if "CROWD_SMART" in self.flags and a["exposure"] == "high":
            a["exposure"] = "medium"
        if "NEXT_SHELTER_CONTACT" in self.flags and a["activity"] == "shelter":
            a["exposure"] = "contact"
        if "ALERTED" in self.flags:   # noise from a failed mini game: one exposure level riskier
            a["exposure"] = EXPOSURE_UP[a["exposure"]]
        if o.get("svi_delay"):
            svi = self.svi_here()
            a["hours"] = a["hours"] + o["svi_delay"] * (self.p["svi_delay_base"] + self.p["svi_delay_slope"] * (svi or 0.0))
        g = o.get("gate") or {}
        if g.get("needs_fuel"):
            if self.fuel >= g["needs_fuel"]:
                a["fuel_gal"] = -g["fuel_cost"]
            else:
                a["hours"] = a["hours"] + g["else_hours"]
        return a

    def injury_breakdown(self, o, a, night):
        p = self.p
        temp, snow = self.weather()
        base = o["injury_chance"] / 100.0
        if a["setting"] == "open":
            w = 1.0 + (0.0 if "coat" in self.items else p["weather_cold_slope"] * max(0.0, 32.0 - temp))  # winter gear takes the cold out of the risk
            if snow is not None:
                w += p["weather_snow_slope"] * snow
            w = min(p["weather_mult_max"], w)
        else:
            w = 1.0
        act = p["activity_injury_mult"][a["activity"]]
        tm = p["night_injury_mult"] if night else 1.0
        rk = self.R.get("risky_inj_mult", 1.0) if self.R and o.get("rating") == "RISKY" else 1.0     # v8: risks pay off ~60%
        prob = min(p["injury_cap"], base * w * act * tm * rk * self.leg["injx"] * (self.mission.get("injx", 1.0) if self.mission_state == "carrying" else 1.0))
        return {"base": base, "weather": w, "activity": act, "time": tm, "p": prob,
                "temp_f": temp, "snow_in": snow, "damage": o["damage"]}

    def infection_breakdown(self, a, night, o=None):
        p = self.p
        S, E, I, R = self.local()
        k = p["k_by_exposure"][a["exposure"]]
        setting = p["setting_mult"][a["setting"]]
        nm = p["night_infection_mult"] if night else 1.0
        gear = p["gear_mult"]
        rm = (p.get("infection_rating_mult") or {}).get((o or {}).get("rating"), 1.0)   # v21: risky choices carry most of the infection risk
        lam = k * I * a["hours"] * setting * nm * gear * self.leg["danger"] * self.leg["infx"] * rm * p.get("infection_scale", 1.0)
        return {"k": k, "prevalence": I, "hours": a["hours"], "setting": setting, "night": nm, "gear": gear, "rating": rm,
                "p": 1.0 - math.exp(-lam)}

    def expected_option(self, scene, o, night):
        """Used by the AI policies and the dominance report: risks, time, supplies for one option."""
        a = self.option_attrs(scene, o)
        inj = self.injury_breakdown(o, a, night)
        inf = self.infection_breakdown(a, night, o)
        harm = (o.get("harm") or {}).get("health", 0)
        sick = self.infection is not None and not self.infection["treated"]
        return {"a": a, "p_injury": inj["p"], "exp_damage": inj["p"] * o["damage"] + harm, "p_infection": inf["p"],
                "hours": a["hours"] - a["travel_hours_saved"], "food": o.get("food", 0), "water": o.get("water", 0),
                "heal": o.get("heal", 0), "fuel": a["fuel_gal"],
                "cure": self.cure_chance(o) if sick else 0.0}

    def cure_chance(self, o):
        x = o.get("x") or {}
        if o.get("treat") or x.get("woundcure"):
            return self.p["treatment_success"]
        return x.get("woundcare", 0.0) / 100.0

    # ------------------------------------------------------------------ scenes
    def condition(self, cond):
        p = self.p
        if cond == "low_fuel":
            return self.vehicle and self.fuel < p["low_fuel_gal"]
        if cond == "infected_symptoms":   # v4: shown as soon as you know you're infected (you're told when it happens)
            return bool(self.infection and (self.infection["warned"] or self.infection.get("known")) and not self.infection["treated"])
        if cond == "behind":
            return self.hours_behind() > p["behind_hours"]
        if cond == "low_health":
            return self.health < p["low_health"]
        return False

    def visible_options(self, scene):
        out = []
        for o in scene["options"]:
            if o.get("unlock_flag") and o["unlock_flag"] not in self.flags:
                continue
            if o.get("condition") and not self.condition(o["condition"]):
                continue
            if o.get("requires_flag") and o["requires_flag"] not in self.flags:
                alt = dict(o["alt"], letter=o["letter"], sets_flag=None, sets_flags=None, minigame=None, _alt=True)
                alt.setdefault("injury_chance", o["injury_chance"])
                alt.setdefault("damage", o["damage"])
                alt.setdefault("rating", o["rating"])
                out.append(alt)
            else:
                out.append(o)
        if self.R:
            out = self.v6_options(scene, out)
        return out

    def v6_options(self, scene, out):
        R = self.R
        res = []
        for o in out:
            if self.is_siphon(o):
                if self.siphons >= R["siphon_max"]:
                    continue
                elif self.last_siphon == len(self.history) - 1:
                    o = dict(o, disabled="You siphoned on your last choice. Try something else this time.")
            if (o.get("x") or {}).get("woundcure") and not any(f in self.flags for f in CURE_FLAGS):
                o = dict(o, disabled="You don't have medicine. A pharmacy, clinic or first-aid kit can get you some.")
            if "-1" in ((o.get("x") or {}).get("items") or []) and not self.items:   # v9: can't give away what you don't have
                o = dict(o, disabled="You have nothing to give.")
            res.append(o)
        stat = (self.SL.get("premise") or {}).get(scene["id"])
        if stat:
            have = {"fuel": self.fuel / self.tank_now(), "food": self.food / self.p["max_food"],
                    "water": self.water / self.p["max_water"]}[stat]
            if have >= R["stat_ok_share"]:
                txt = {"fuel": "Your tank is fine. Skip this and drive on", "food": "You have plenty of food. Keep moving",
                       "water": "You have plenty of water. Keep moving"}[stat]
                res.append(self.plain_option(chr(ord("A") + len(res)), txt, "BEST", f"You checked your {stat}: +{R['stat_bonus']:g} bonus points",
                                             {"bonus": R["stat_bonus"]}))
        if scene.get("kind") == "route" and scene.get("skip_to") is not None:
            t = scene["skip_to"]
            res.append(self.plain_option(chr(ord("A") + len(res)), f"Drive all night past {self.stop_info(scene['from'] + 1).get('short', 'the next stop')} to {self.stop_info(t).get('short', 'the one after')}",
                                         "RISKY", "Skip a checkpoint · crash chance doubles · no rest", {"skip": True, "crash": 2.0}))
        return res

    def plain_option(self, letter, text, rating, note, x):
        return {"letter": letter, "text": text, "rating": rating, "note": note, "food": 0.0, "water": 0.0, "heal": 0.0,
                "injury_chance": 0, "damage": 0.0, "x": x,
                "attrs": {"activity": "travel", "hours": 0.0, "exposure": "low", "setting": "vehicle", "fuel_gal": 0.0,
                          "vehicle": "", "miles_bonus": 0, "travel_hours_saved": 0.0, "denied_entry": False,
                          "medicine": False, "evidence": "v6 rule"}}

    def ask(self, ui, scene, kind):
        if self.R and kind != "wound" and self.wound_due > 0 and self.infection and not self.infection["treated"] and not self.ending:
            self.wound_check(ui)
            if self.ending:
                return scene["options"][0]
        options = self.visible_options(scene)
        letter = ui.choose(self, scene, options, kind)
        o = next(x for x in options if x["letter"] == letter)
        result = self.resolve(scene, o, kind)
        self.history.append((scene["id"], o["letter"], o["rating"]))
        ui.outcome(self, scene, o, result)
        if o.get("minigame"):          # the story moment picks the next dice-roll mini game (if not played yet)
            self.story_game = o["minigame"]
        # Every multiple-choice answer counts (main, event, callback, detour): a mini game follows every second one.
        if not self.R or kind in ("main", "local"):
            self.recent.append(o.get("weather_rating") or o["rating"])
        if len(self.recent) >= 2 and not self.ending and self.R and self.R.get("one_game_a_day") and self.game_day == self.day():
            self.recent = self.recent[-2:]   # v13: one mini game a day, so days feel predictable
        elif len(self.recent) >= 2 and not self.ending:
            if self.R:
                self.game_day = self.day()
            self.pair_roll(ui)
        return o

    def wound_check(self, ui):
        """v7: after a scratch from the infected, a chance to treat it within the next 3 turns."""
        o = self.ask(ui, self.SL["pools"]["WD-01"], "wound")
        self.wound_due = 0 if (self.infection and self.infection["treated"]) else self.wound_due - 1   # v10: a failed try keeps the turns left

    def resolve(self, scene, o, kind):
        p = self.p
        self.msgs = []
        self.outdoors = False
        a = self.option_attrs(scene, o)
        night = (scene.get("time") == "Night") if kind == "main" else self.is_night()
        inj = self.injury_breakdown(o, a, night)
        inf = self.infection_breakdown(a, night, o)
        r_inj = self.rng.get("injury").random()
        r_inf = self.rng.get("infection").random()
        result = {"injury": inj, "infection": inf, "attrs": a, "hurt": False, "infected": False,
                  "roll_injury": r_inj, "roll_infection": r_inf, "hour_before": self.hour}
        if "NEXT_SHELTER_CONTACT" in self.flags and a["activity"] == "shelter":
            self.flags.remove("NEXT_SHELTER_CONTACT")
        if "ALERTED" in self.flags:
            self.flags.remove("ALERTED")
            self.msgs.append({"kind": "bad", "text": f"The noise from earlier drew them closer (exposure was {a['exposure']})."})
        if r_inj < inj["p"]:
            result["hurt"] = True
            self.injuries += 1
            self.hurt(o["damage"] * (self.R.get("damage_mult", 1.0) if self.R else 1.0) * (self.R.get("hard_damage", 1.0) if self.R and self.hard else 1.0), f"injury ({scene['id']})", self.injury_why(a, o["text"]))
        if r_inf < inf["p"] and (not self.infection or self.infection["treated"]):   # v18: a treated wound doesn't protect you from the next one
            result["infected"] = True
            wk = "bite" if self.rng.get("wound_type").random() < self.p.get("bite_share", 0.4) else "scratch"
            result["wound"] = wk
            self.infection = {"at": self.hour, "warned": False, "treated": False, "known": True, "kind": wk}
            self.infections += 1
            self.events.append({"hour": self.hour, "type": "infected", "scene": scene["id"]})
            if self.R:   # v22: a bite gives fewer turns
                self.wound_due = int(p["bite_wound_turns"]) if wk == "bite" and p.get("bite_wound_turns") is not None else int(self.R.get("wound_turns", 3))
            if wk == "bite" and p.get("bite_damage"):   # v22: a bite also hurts right away
                self.change("the bite", health=-p["bite_damage"])
            self.msgs.append({"kind": "bad", "infection": True, "text": (
                ("One of the infected bit you during this. " if wk == "bite" else "One of the infected scratched you during this. ") + f"You are infected: without treatment you will turn in about "
                f"{self.p['incubation_hours_player']:g} hours. Treatment works 90% of the time: medicine, a medic or clinic, or the safe-zone screening.")})
            self.try_treatment("the medicine in your pack")
        harm = o.get("harm")
        if harm and not self.ending:
            self.hurt(harm["health"], f"cost ({scene['id']})", harm["reason"])
        gains = {"health": o.get("heal", 0), "food": o.get("food", 0), "water": o.get("water", 0)}
        fuel = a["fuel_gal"]
        if self.R and a["activity"] == "scavenge" and not scene["id"].startswith("FB-"):     # v6: finds shrink (not emergency scenes)
            sf = self.supply_factor()
            gains["food"] = gains["food"] * sf if gains["food"] > 0 else gains["food"]
            gains["water"] = gains["water"] * sf if gains["water"] > 0 else gains["water"]
            fuel = fuel * sf if 0 < fuel < self.tank_now() else fuel
        if fuel >= self.tank_now():
            fuel = self.tank_now() - self.fuel
        if any(gains.values()) or fuel:
            self.change(f"supplies ({scene['id']})", health=gains["health"], food=gains["food"],
                        water=gains["water"], fuel=fuel)
            txt = ", ".join(f"{v:+g} {k}" for k, v in gains.items() if v)
            if fuel:
                txt = (txt + ", " if txt else "") + f"{fuel:+.1f} gal fuel"
            self.msgs.append({"kind": "good" if min(list(gains.values()) + [fuel]) >= 0 else "bad", "text": txt})
        if a["vehicle"] == "lost" and self.vehicle:
            self.vehicle = False
            self.msgs.append({"kind": "bad", "text": "You no longer have a vehicle."})
        elif a["vehicle"] == "gained":
            if not self.vehicle:
                self.msgs.append({"kind": "good", "text": "You have a vehicle again."})
            self.vehicle = True
            if self.fuel < p["found_vehicle_min_fuel"]:
                self.change("found vehicle's tank", fuel=p["found_vehicle_min_fuel"] - self.fuel)
        if a["miles_bonus"] > 0:
            gain = min(a["miles_bonus"], self.total_mi - self.miles)
            self.miles += gain
            self.msgs.append({"kind": "good", "text": f"You cover {gain:.0f} extra miles."})
        if a["travel_hours_saved"] > 0:
            self.saved_hours += a["travel_hours_saved"]
        if a["medicine"] and "MED_KIT" not in self.flags:
            self.flags.append("MED_KIT")
            self.msgs.append({"kind": "good", "text": "You now carry medicine (cures an infection before onset, 90%)."})
        if o.get("medicine_chance"):
            if self.rng.get("medicine").random() < o["medicine_chance"] and "MED_KIT" not in self.flags:
                self.flags.append("MED_KIT")
                self.msgs.append({"kind": "good", "text": "You find medicine in the next town."})
            else:
                self.msgs.append({"kind": "bad", "text": "No medicine to be found."})
        if o.get("treat"):
            if self.infection and not self.infection["treated"]:
                self.treat("the medics' treatment")
            else:
                self.msgs.append({"kind": "good", "text": "The medics check you over: no infection."})
        for flag in o.get("clears_flags") or []:
            if flag in self.flags:
                self.flags.remove(flag)
        for flag in option_flags(o):
            if flag not in self.flags:
                self.flags.append(flag)
                for cb in self.city["callbacks"]:
                    if cb["trigger_flag"] == flag and cb["id"] not in self.played_callbacks:
                        self.pending.append([cb["delay"], cb])
        g = o.get("gate")
        if g:
            self.quarantine_hours = g.get("quarantine_h", 0.0)
            if g.get("needs_fuel"):
                self.msgs.append({"kind": "good" if a["fuel_gal"] < 0 else "bad",
                                  "text": "The captain takes your fuel." if a["fuel_gal"] < 0
                                  else f"Not enough fuel ({self.fuel:.1f} gal): you wait for the morning boat."})
        if self.infection and self.infection["warned"] and not self.infection["treated"]:
            self.try_treatment("the medicine you just found")
        if a["denied_entry"] and scene["id"] == self.city["scenarios"][-1]["id"]:
            self.end("DENIED", o["note"])
        extra_h = 0.0
        if self.R:
            if self.is_siphon(o):
                self.siphons += 1
                self.last_siphon = len(self.history)
            extra_h = self.apply_x(o.get("x") or {}, scene)
            if (o.get("x") or {}).get("crash", 1.0) > 1.0:
                self.crash_why = (o.get("x") or {}).get("crash_why") or o["text"]
            V = (self.SL or {}).get("vehicles")
            vk = V["options"].get(f"{scene['id']}:{o['letter']}") if V else None
            if vk and self.vehicle:
                self.switch_vehicle(vk)
        self.outdoors = self.outdoors or a["setting"] == "open"
        self.advance(a["hours"] + extra_h, f"time ({scene['id']})")
        self.outdoors = False
        result["msgs"] = self.msgs
        result["hour_after"] = self.hour
        self.events.append({"hour": self.hour, "type": "choice", "scene": scene["id"], "rating": o["rating"],
                            "p_injury": inj["p"], "p_infection": inf["p"], "hurt": result["hurt"],
                            "infected": result["infected"], "health": self.health})
        return result

    # ------------------------------------------------------------------ v6 effects
    def car_change(self, d):
        if self.R and self.R.get("car_off"):
            return                                # v8: no car condition in play
        self.car = clamp(self.car + d, 0.0, 100.0)
        if self.car <= 0 and self.vehicle:
            self.vehicle = False
            self.msgs.append({"kind": "bad", "text": "The car is wrecked. You're on foot."})

    def add_item(self, it):
        R = self.R
        if it == "random":
            pool = ["coat", "medkit", "map", "fuelcan"]
            it = pool[int(self.rng.get("story_item").random() * len(pool))]
        if it == "-1":
            if self.items:
                lost = self.items.pop()
                self.msgs.append({"kind": "bad", "text": f"You lost your {lost}."})
            return
        if it == "medkit":
            self.change("medkit", health=R["medkit_heal"])
            if R.get("medkit_medicine") and "MED_KIT" not in self.flags:     # v9: a first-aid kit also holds medicine for one scratch
                self.flags.append("MED_KIT")
                self.msgs.append({"kind": "good", "text": f"First-aid kit: +{R['medkit_heal']:g} health, and it has medicine for one scratch or bite."})
            else:
                self.msgs.append({"kind": "good", "text": f"First-aid kit: +{R['medkit_heal']:g} health."})
        elif it == "fuelcan":
            self.change("fuel can", fuel=R["fuelcan_gal"])
            self.msgs.append({"kind": "good", "text": f"Fuel can: +{R['fuelcan_gal']:g} gal."})
        elif it == "medicine":
            if "MED_KIT" not in self.flags:
                self.flags.append("MED_KIT")
            self.msgs.append({"kind": "good", "text": "You now carry medicine (cures an infection before onset, 90%)."})
        elif it not in self.items:
            self.items.append(it)
            self.msgs.append({"kind": "good", "text": {"coat": "You have a warm coat: no more cold damage outdoors.",
                                                        "map": "You have a map: you can see the outbreak two stops ahead.",
                                                        "carfix": "Car fixed: it uses 10% less fuel now."}.get(it, f"You got: {it}.")})

    def apply_x(self, x, scene):
        """v6 effects of a choice beyond time, supplies and risk. Returns extra hours to add."""
        R = self.R
        extra = 0.0
        if x.get("bonus", 0) > 0:   # v10: players never lose points for a decision
            self.bonus += x["bonus"]
            self.msgs.append({"kind": "good" if x["bonus"] > 0 else "bad", "text": f"{x['bonus']:+g} bonus points"})
        for it in x.get("items") or []:
            self.add_item(it)
        if x.get("comp"):
            self.companions += int(x["comp"])
            self.msgs.append({"kind": "", "text": f"{'Someone rides' if x['comp'] == 1 else str(int(x['comp'])) + ' people ride'} with you. Food and water go faster until you part ways."})
            perks = R.get("perks") or ["none"]
            self.perk = perks[int(self.rng.get("perk").random() * len(perks))]
            self.perks_seen.append(self.perk)
            self.msgs.append({"kind": "good" if self.perk != "none" else "", "text": PERK_TEXT[self.perk]})
            if self.perk == "lookout":
                self.leg["danger"] *= 0.8
        if x.get("stay"):
            self.comp_stay = True
        if x.get("part") and self.companions:
            self.companions = 0
            self.comp_stay = False
            self.perk = None
            self.msgs.append({"kind": "", "text": "You and your passenger part ways."})
        if x.get("reveal"):
            if self.infection and not self.infection["treated"]:
                self.infection["warned"] = True
                self.wound_due = max(self.wound_due, 1)
                self.msgs.append({"kind": "bad", "text": "It's a bite. Treat it soon."})
            else:
                self.msgs.append({"kind": "good", "text": "It's just a cut from broken glass."})
        if x.get("woundcure"):
            if not self.try_treatment("your medicine"):
                self.msgs.append({"kind": "bad", "text": "You have no medicine."})
        if x.get("woundcare") and self.infection and not self.infection["treated"]:
            wc = self.p.get("woundcare_mult", 1.0) * (self.p["bite_treatment_success"] / self.p["treatment_success"] if self.infection.get("kind") == "bite" and self.p.get("bite_treatment_success") is not None else 1.0)   # v22
            if self.p.get("treat_water"):
                self.change(f"cleaning the {self.wword()}", water=-self.p["treat_water"])
            if self.p.get("treat_hours"):
                self.hour += self.p["treat_hours"]
            ok = self.rng.get("treat").random() < x["woundcare"] / 100.0 * wc
            self.events.append({"hour": self.hour, "type": "treatment", "ok": ok})
            pharm = x["woundcare"] >= 70
            if ok:
                self.infection["treated"] = True
                self.msgs.append({"kind": "good", "treat": "ok", "text": f"You found a first-aid kit at a pharmacy and treated the {self.wword()}. The infection didn't take hold." if pharm else "The alcohol burned, but it worked. You treated the scratch and the infection didn't take hold."})
            else:
                self.msgs.append({"kind": "bad", "treat": "fail", "text": f"You couldn't find any medicine. The {self.wword()} is getting worse." if pharm else f"The alcohol didn't clean it out. The {self.wword()} is getting worse."})
        for k in ("danger", "surprise", "crash", "infx", "injx"):
            if x.get(k):
                self.leg[k] *= x[k]
        if x.get("legfuel"):
            self.leg["fuel"] *= x["legfuel"]
        if x.get("townfind"):
            self.leg["townfind"] *= x["townfind"]
        if "fatigue" in x:
            self.fatigue = 0.0 if x["fatigue"] == 0 else clamp(self.fatigue + x["fatigue"], 0.0, 100.0)
        if x.get("rest"):
            self.fatigue = 0.0
            self.wet = False
        if x.get("wet"):
            self.wet = True
            self.msgs.append({"kind": "bad", "text": "Your clothes are wet: the cold hurts more until you dry off."})
        if x.get("dry"):
            self.wet = False
        if x.get("car"):
            self.car_change(x["car"])
        if x.get("newcar"):
            self.vehicle = True
            self.car = x["newcar"][0]
            if self.fuel < x["newcar"][1]:   # v20: logged like every other fuel change
                self.change("new car's tank", fuel=x["newcar"][1] - self.fuel)
            self.msgs.append({"kind": "good", "text": "You have a different car now."})
        if x.get("noise") and "ALERTED" not in self.flags:
            self.flags.append("ALERTED")
        if x.get("foodpct"):
            self.change(f"trade ({scene['id']})", food=self.food * x["foodpct"] / 100.0)
        if x.get("treat"):
            if self.infection and not self.infection["treated"]:
                self.treat("the medics at the gate")
                self.quarantine_hours = max(self.quarantine_hours, 24.0)
            else:
                self.msgs.append({"kind": "good", "text": "The medics check you over: no infection."})
        if x.get("deny") and self.infection and not self.infection["treated"]:
            if self.rng.get("gate_deny").random() < x["deny"] / 100.0:
                self.end("DENIED", f"the guards found the {self.wword()} you hid")
        if x.get("vouch"):
            self.vouched = True
        if x.get("screening"):
            d = min(self.day(), len(R["screening_h"])) - 1
            h = R["screening_h"][d]
            if x.get("vouchfast") and self.vouched:
                h = max(0.0, h - R["vouch_hours"])
            extra += h
            self.msgs.append({"kind": "", "text": f"Screening takes {h:g} h."})
        if x.get("talk"):
            if self.bonus >= R["talk_bonus"]:
                self.talked = True
                self.msgs.append({"kind": "good", "text": "A guard recognizes the name of someone you helped. The gate opens."})
            else:
                extra += 8.0
                self.outdoors = True
                self.msgs.append({"kind": "bad", "text": "Nobody vouches for you. You wait outside until morning."})
        if x.get("ride"):
            self.ride_pending = True
        for key in ("chance", "chance2"):
            ch = x.get(key)
            if ch and not self.ending:
                branch = ch["a"] if self.rng.get("story_chance").random() < ch["p"] else ch["b"]
                extra += self.apply_branch(branch, scene)
        return extra

    def apply_branch(self, b, scene):
        extra = b.get("h", 0.0)
        if b.get("harm") and not self.ending:
            self.hurt(b["harm"], f"cost ({scene['id']})", scene["title"].lower())
        if b.get("heal"):
            self.change(f"supplies ({scene['id']})", health=b["heal"])
            self.msgs.append({"kind": "good", "text": f"+{b['heal']:g} health"})
        if b.get("food") or b.get("water") or b.get("fuel"):
            self.change(f"supplies ({scene['id']})", food=b.get("food", 0.0), water=b.get("water", 0.0), fuel=b.get("fuel", 0.0))
            self.msgs.append({"kind": "good" if min(b.get("food", 0), b.get("water", 0), b.get("fuel", 0)) >= 0 else "bad",
                              "text": ", ".join(f"{b[k]:+g} {k}" for k in ("food", "water", "fuel") if b.get(k))})
        if b.get("inj") and self.rng.get("story_injury").random() < b["inj"][0]:
            self.injuries += 1
            self.hurt(b["inj"][1], f"injury ({scene['id']})", self.injury_why(None, scene["title"]))
        if b.get("lose_car") and self.vehicle:
            self.vehicle = False
            self.msgs.append({"kind": "bad", "text": "You lost the car."})
        rest = {k: v for k, v in b.items() if k not in ("h", "food", "water", "fuel", "inj", "lose_car", "harm", "heal")}
        if rest:
            extra += self.apply_x(rest, scene)
        if extra:
            self.msgs.append({"kind": "bad" if extra > 0 else "good", "text": f"{extra:+g} h"})
        return extra

    # ------------------------------------------------------------------ v6 story beats
    def story_scene(self, sid):
        return (self.SL or {}).get("pools", {}).get(sid)

    def ask_story(self, ui, sid, kind):
        sc = self.story_scene(sid)
        if sc is None or self.ending:
            return None
        self.used_story.append(sid)
        o = self.ask(ui, sc, kind)
        return o

    def arrive_at_stop(self, ui, k, first=False):
        """v7: news, the passenger's goodbye (and perk), then this stop's own scene and any route-only scenes that are due."""
        if not self.R or self.ending:
            return
        if not first:
            if self.companions and "P" not in self.route_done:
                self.route_done.append("P")
                self.ask_story(ui, self.route_sl["route"]["P"], "companion")
                if self.ending:
                    return
            if self.companions and not self.comp_stay:
                self.say_goodbye(ui)
            self.comp_stay = False
            self.leg = self.new_leg()
        msgs = [{"kind": "news", "text": "News: " + self.news_line(k)}]
        if "map" in self.items:
            for kk in (k + 1, k + 2):
                if kk < len(self.stops):
                    msgs.append({"kind": "news", "text": "Map, ahead: " + self.news_line(kk)})
        for day, line in self.SL.get("gate_news", []):
            if day == self.day():
                msgs.append({"kind": "news", "text": line})
        ui.message(self, "Arriving: " + self.stops[k]["label"], msgs)
        self.due_route_scenes(ui, k)
        if self.ending:
            return
        info = self.stop_info(k)
        sid = info.get("local")
        if info.get("local2") and self.rng.get("stop_pick").random() < 0.5:     # v8: one of two scenes, picked by roll
            sid = info["local2"]
        last_day = self.R.get("short_last_day") and k == len(self.stops) - 2   # v13: the last day is just the checkpoint and the gate
        if sid and sid not in self.used_story and not last_day:
            self.ask_story(ui, sid, "local")
        self.rescue_check(ui)

    def rescue_check(self, ui):
        """v8: out of food or water? An emergency scene gives a way to restock (like the fuel ones)."""
        R = self.R
        for kind in ("food", "water"):
            if self.ending or "rescue_below" not in R:
                return
            if getattr(self, kind) < R["rescue_below"]:
                ids = self.SL["rescue"][kind]
                n = self.rescue_n.get(kind, 0)
                self.rescue_n[kind] = n + 1
                self.ask(ui, self.SL["pools"][ids[n % len(ids)]], "rescue")

    def say_goodbye(self, ui):
        perk = self.perk
        self.msgs = []
        if perk == "mechanic":
            got = self.change("passenger (mechanic)", fuel=4.0)[3]
            self.msgs.append({"kind": "good", "text": f"Before leaving, the mechanic tops off your tank from a spare can: +{got:.1f} gallons."})
        elif perk == "nurse":
            self.change("passenger (nurse)", health=10.0)
            self.msgs.append({"kind": "good", "text": "The nurse cleaned and bandaged your cuts: +10 health."})
        elif perk == "forager":
            self.change("passenger (forager)", food=6.0, water=6.0)
            self.msgs.append({"kind": "good", "text": "Your passenger leaves you what they found: +6 food, +6 water."})
        self.msgs.append({"kind": "", "text": "Your passengers thank you and go their own way."})
        self.companions = 0
        self.perk = None
        ui.message(self, "Arrived", self.msgs)

    def due_route_scenes(self, ui, k):
        """v7: this route's callback (says which earlier choice caused it), fatigue and car scenes, once each."""
        rs = self.route_sl["route"]
        cb = self.SL["pools"][rs["CB"]]
        if "CB" not in self.route_done and cb["after"]["at"] == self.stop_info(k).get("short"):
            self.play_callback(ui, cb)
        if "F" in rs and self.fatigue > self.R["fatigue_crash_at"] and "F" not in self.route_done and not self.ending:
            self.route_done.append("F")
            self.ask_story(ui, rs["F"], "fatigue")
        if "C" in rs and self.vehicle and self.car < self.R["car_low"] and "C" not in self.route_done and not self.ending:
            self.route_done.append("C")
            self.ask_story(ui, rs["C"], "car")

    def play_callback(self, ui, cb):
        af = cb["after"]
        trig = af.get("triggers") or [af]
        hit = None
        for h in self.history:                    # v8: any of 2-3 earlier choices can earn it; the first one counts
            t = next((t for t in trig if h[0] == t["scene"] and h[1] in t["letters"]), None)
            if t:
                hit = h
                af = t
                break
        self.route_done.append("CB")
        if not hit or self.ending:
            return
        when = next((e for e in self.events if e.get("type") == "choice" and e.get("scene") == af["scene"]), None)
        day = int(((when or {}).get("hour", 0.0) + 8.0) // 24) + 1
        place = self.SL["pools"][af["scene"]].get("stop", "")
        self.callback_because = f"Because you {af['phrase']} in {place} on Day {day}…"
        sc = dict(cb, because=self.callback_because)
        self.used_story.append(cb["id"])
        self.ask(ui, sc, "callback")

    def stop_scenes(self, ui, k):
        """v7: the side-mission pickup, after the day's scenes."""
        if not self.R:
            return
        if self.mission and self.mission_state is None and k == self.mission_k and not self.ending:
            self.offer_mission(ui)

    def offer_mission(self, ui):
        m = self.mission
        b = m["bonus"]
        sc = {"id": m["id"], "title": "Side mission: " + m["name"], "text": f"{m['goal']} {m['catch']}", "kind": "mission",
              "options": [self.plain_option("A", "Take it on", "OKAY", f"+{b} points at the safe zone · mission badge", {}),
                          self.plain_option("B", "Not this trip", "OKAY", "No mission", {}),
                          self.plain_option("C", "Take it, but ask for supplies up front", "OKAY",
                                            f"+5 food, +5 water now · +{int(b * 0.6)} points at the safe zone", {}),
                          self.plain_option("D", "Point them to someone else", "OKAY", "+20 points now", {"bonus": 20.0})]}
        sc["options"][2]["food"] = 5.0
        sc["options"][2]["water"] = 5.0
        if m.get("pickup_hours"):
            for j in (0, 2):
                sc["options"][j]["attrs"] = dict(sc["options"][j]["attrs"], hours=m["pickup_hours"])
        o = self.ask(ui, sc, "mission")
        self.mission_state = "carrying" if o["letter"] in ("A", "C") else "declined"
        if o["letter"] == "C":
            self.mission = dict(m, bonus=int(b * 0.6))

    def route_choice(self, ui, i, k):
        """v6: before leaving stop k, choose the road. Then the surprise roll for this leg."""
        leg = self.route_sl["legs"].get(str(k))
        if not leg or self.ending:
            return
        if not self.risky_leg(k):                 # v8: an easy stretch, so you just drive on
            ui.message(self, "On the road", [{"kind": "", "text": f"The road to {self.stops[k + 1]['label']} looks clear. You drive on."}])
            return
        sc = dict(leg)
        t = k + 2
        if t <= len(self.stops) - 1 and self.vehicle:
            need = (self.stops[t]["cum_mi"] - self.miles) / self.mpg_now() * self.fuel_mult()
            if self.fuel >= need:
                sc["skip_to"] = t
        o = self.ask(ui, sc, "route")
        self.forks[leg["id"]] = o["letter"]
        if self.ending:
            return
        dest = k + 1
        if (o.get("x") or {}).get("skip"):
            dest = t
            j = 2 * t if 2 * t < self.n_scenes - 1 else self.n_scenes - 1
            self.skip_set = list(range(i + 1, j))
            self.no_wait = True
            self.msgs = []
            ui.message(self, "Driving through", [{"kind": "", "text": f"You'll drive straight through to {self.stops[t]['label']}. No stops tonight."}])

    def risky_leg(self, k):
        """v8: forks only on risky stretches: High/Severe outbreak ahead, bitter cold, mountains, or a very long drive."""
        R = self.R
        if "fork_danger" not in R or k + 1 >= len(self.stops):
            return True
        nxt = self.stop_info(k + 1)
        miles = self.stops[k + 1]["cum_mi"] - self.stops[k]["cum_mi"]
        I = self.local(self.stop_place(k + 1))[2]
        risky = I >= R["fork_danger"] or nxt.get("cold") == "Bitter" or bool(nxt.get("mountain")) or miles >= R["fork_miles"]
        if risky and R.get("fork_max") is not None:   # v10: about two forks per trip
            if self.forks_shown >= R["fork_max"]:
                return False
            self.forks_shown += 1
        return risky

    def fill_spare(self, need):   # v13: a stretch longer than one tank: fill spare cans too
        if self.fuel < need:
            self.spare = need - self.fuel + 1.0

    def pick_fallback(self, kind):
        pool = (self.fallbacks.get("pools") or {}).get(kind) if self.R else None
        if not pool:
            return self.fallbacks[kind]
        n = self.fb_n.get(kind, 0)
        self.fb_n[kind] = n + 1
        return pool[n % len(pool)]

    def fuel_plan(self, ui, i, target):
        """v11: before a stretch, never two fuel emergencies in a row, and a warning when the tank won't reach."""
        R = self.R
        if not R or not R.get("fuel_warn") or not self.vehicle or self.fuel <= 1e-9 or self.ending:
            return
        need = (target["mi"] - self.miles) / self.mpg_now() * self.fuel_mult()
        if self.fuel >= need:
            return
        here = self.stops[self.place["a"]]
        name = here.get("short") or here.get("label")
        if self.fuel_out_leg == i - 1:   # you just ran dry on the last stretch: this town still has gas
            self.msgs = []
            self.change("fuel found in town", fuel=need - self.fuel + 1.0)
            ui.message(self, "Fuel", [{"kind": "good", "text": f"A station in {name} still has gas. You fill up enough to reach the next stop."}])
            return
        if i - self.warn_place < self.p.get("fuel_scene_gap", 2):      # warned recently: just stop for gas (v20: the gap is a parameter)
            self.msgs = []
            self.change("fuel found in town", fuel=need + self.p.get("auto_fill_margin_gal", 1.5) - self.fuel)   # v20: just enough to reach the next stop
            self.fill_spare(need)
            self.advance(0.5, "gas stop")
            ui.message(self, "Fuel", [{"kind": "", "text": f"Your tank won't reach the next stop, so you stop for gas in {name} and get just enough to make it (30 min)."}] + self.msgs)
            return
        if "low_fuel" in self.fallbacks:
            self.warn_place = i
            miles = self.fuel * self.mpg_now() / self.fuel_mult()
            sc = dict(self.pick_fallback("low_fuel"))
            sc["because"] = f"Your tank will only get you about {miles:.0f} of the {target['mi'] - self.miles:.0f} miles to the next stop."
            fo = self.ask(ui, sc, "fallback")
            need = (target["mi"] - self.miles) / self.mpg_now() * self.fuel_mult()
            if (fo.get("attrs") or {}).get("fuel_gal", 0) > 0 and self.vehicle and self.fuel < need and not self.ending:
                self.change("fuel found in town", fuel=max(need + 1.0, self.tank_now() * 0.9) - self.fuel)   # stopping for gas fills you up
                self.fill_spare(need)

    def gate(self, ui):
        """v7: at the safe zone: this route's callback (if earned) and its gate scene. Someone who vouched saves 2 h."""
        if not self.R or self.ending:
            return
        self.arrival_hour = self.hour
        rs = self.route_sl["route"]
        cb = self.SL["pools"][rs["CB"]]
        cb_played = False
        if "CB" not in self.route_done and cb["after"]["at"] == "gate":
            self.play_callback(ui, cb)
            cb_played = True
        if self.ending:
            return
        if cb_played and self.R.get("short_last_day"):   # v13: the callback takes the checkpoint's place
            return
        sc = dict(self.SL["pools"][rs["G"]])
        if self.vouched:
            opts = []
            for o in sc["options"]:
                a = dict(o["attrs"], hours=max(0.0, o["attrs"]["hours"] - self.R["vouch_hours"]))
                opts.append(dict(o, attrs=a, note=o["note"] + " (2 h faster: someone vouched for you)"))
            sc["options"] = opts
        self.used_story.append(sc["id"])
        self.ask(ui, sc, "gate")

    # ------------------------------------------------------------------ travel
    def speed_mph(self, place, night):
        p = self.p
        temp, snow = self.weather(place)
        slow = 1.0 + p["cold_speed_slope"] * max(0.0, 32.0 - temp)
        if snow is not None:
            slow += p["snow_speed_slope"] * snow
        return p["base_speed_mph"] / slow * (p["night_speed_factor"] if night else 1.0)

    def travel_to(self, ui, i):
        """Drive from the current position to story stop i. Fallback scenes when fuel/vehicle fail."""
        p = self.p
        target = self.places[i]
        night_leg = i % 2 == 0   # legs that end at a Morning stop are driven overnight
        fallbacks_used = 0
        self.fuel_plan(ui, i, target)
        while self.miles < target["mi"] - 1e-6 and not self.ending:
            dist = target["mi"] - self.miles
            if self.ride_pending:     # v6: carried to the next stop by someone else
                self.ride_pending = False
                ride_h = dist / 40.0
                self.miles = target["mi"]
                self.events.append({"hour": self.hour, "type": "ride", "miles": dist, "hours": ride_h})
                self.msgs = [{"kind": "good", "text": f"You ride {dist:.0f} miles in {ride_h:.1f} h."}]
                self.advance(ride_h, "riding")
                ui.message(self, "On the road", self.msgs)
                continue
            if self.vehicle and self.fuel <= 1e-9 and self.spare > 1e-9:   # v13: the spare cans for a stretch longer than one tank
                add, self.spare = self.spare, 0.0
                self.change("spare fuel cans", fuel=add)
                ui.message(self, "On the road", [{"kind": "", "text": f"You pour in the spare gas cans you filled at the last stop (+{add:.1f} gal)."}])
                continue
            if not self.vehicle or self.fuel <= 1e-9:
                if fallbacks_used >= p["max_fallbacks_per_leg"]:
                    self.end("STRANDED", f"{dist:.0f} miles short of the next stop")
                    return
                fallbacks_used += 1
                kind = "no_vehicle" if not self.vehicle else "out_of_fuel"
                if kind == "out_of_fuel":        # third empty tank in a row: other ways forward
                    self.fuel_outs += 1
                    if self.fuel_outs >= 3 and "stuck" in self.fallbacks:
                        kind = "stuck"
                        self.fuel_outs = 0
                    elif self.R and self.siphons >= self.R["siphon_max"] and "dry" in self.fallbacks:
                        kind = "dry"             # v7: no siphoning left: a scene with other ways to get fuel
                if kind in ("out_of_fuel", "stuck", "dry"):
                    self.fuel_out_leg = i
                fo = self.ask(ui, self.pick_fallback(kind), "fallback")
                if self.ending:
                    return
                if (fo.get("attrs") or {}).get("ride_mph"):     # hitchhike / evacuation bus: carried to the next stop
                    ride_mi = target["mi"] - self.miles
                    ride_h = ride_mi / fo["attrs"]["ride_mph"]
                    self.miles = target["mi"]
                    self.events.append({"hour": self.hour, "type": "ride", "miles": ride_mi, "hours": ride_h})
                    self.msgs = [{"kind": "good", "text": f"You ride {ride_mi:.0f} miles to the next stop in {ride_h:.1f} h."}]
                    self.advance(ride_h, "riding")
                    ui.message(self, "On the road", self.msgs)
                continue
            mph = self.speed_mph(target, night_leg)
            fm = self.fuel_mult()
            drive_mi = min(dist, self.fuel * self.mpg_now() / fm)
            hours = drive_mi / mph
            credit = min(self.saved_hours, hours * 0.5)    # a shortcut can save at most half a leg
            self.saved_hours -= credit
            hours -= credit
            wm = 1.0 + p["cold_speed_slope"] * max(0.0, 32.0 - self.weather(target)[0])
            VR = ((self.SL or {}).get("vehicles") or {}).get("rules") if self.R else None
            rate = p["road_risk_per_hour"]
            if VR:   # v10: snow raises crash risk; all-wheel / four-wheel drive lowers it (game assumption)
                snow = self.weather(target)[1] or 0.0
                rate = VR["road_risk_per_hour"] * (1.0 + VR["snow_crash_slope"] * snow) * (VR["awd_crash_mult"] if (self.veh_profile() or {}).get("awd") else 1.0)
            p_road = 1.0 - math.exp(-rate * wm * hours * self.crash_mult())
            r = self.rng.get("road").random()
            self.miles += drive_mi
            self.change("fuel used driving", fuel=-drive_mi / self.mpg_now() * fm)
            self.events.append({"hour": self.hour, "type": "drive", "miles": drive_mi, "hours": hours,
                                "mph": mph, "p_road": p_road})
            self.msgs = [{"kind": "", "text": f"You drive {drive_mi:.0f} miles in {hours:.1f} h ({drive_mi / self.mpg_now():.1f} gal of fuel)."}]
            self.advance(hours, "driving")
            if r < p_road and not self.ending:
                VR = ((self.SL or {}).get("vehicles") or {}).get("rules") if self.R else None
                snow = self.weather(target)[1] or 0.0
                why = ("you slid on the snowy road and hit the guardrail" if snow >= 5 else
                       "you swerved to miss a stalled car and hit the ditch" if night_leg else "you hit a patch of ice and spun into the ditch")
                self.hurt(p["road_damage"], "road accident", why)
                self.msgs[-1]["cause"] = self.crash_why
                self.msgs[-1]["to"] = self.stops[target["b"]].get("short") or self.stops[target["b"]].get("label")
                if self.R:
                    self.car_change(-15.0)
                if VR and self.vehicle and self.rng.get("wreck").random() < VR["wreck_chance"]:   # v10: a bad crash wrecks the car
                    self.vehicle = False
                    self.msgs.append({"kind": "bad", "wreck": True, "text": "The car is wrecked. You'll need another way to keep going."})
            self.crash_why = None
            ui.message(self, "On the road", self.msgs)
        if self.ending:
            return
        self.place = target
        self.late_arrival = self.hour - target["nominal"] >= 10.0       # v8: 6 p.m. or later on the stop's day
        if i % 2 == 0 and self.vehicle:          # Morning stops are towns: scavenge some fuel
            gal = self.rng.get("town_fuel").uniform(p["town_fuel_min"], p["town_fuel_max"])
            if self.R:
                gal *= self.supply_factor() * self.leg["townfind"] * self.R.get("town_fuel_mult", 1.0) * p.get("town_fuel_scale", 1.0)
            got = self.change("fuel scavenged in town", fuel=gal)[3]
            self.fuel_outs = 0
            fd = wt = 0.0
            if self.R and "town_food_min" in self.R:   # v8: small food and water finds too, shrinking as the outbreak grows
                R = self.R
                sf = self.supply_factor() * self.leg["townfind"]
                fd = self.rng.get("town_food").uniform(R["town_food_min"], R["town_food_max"]) * sf
                wt = self.rng.get("town_water").uniform(R["town_water_min"], R["town_water_max"]) * sf
                ch = self.change("food and water found in town", food=fd, water=wt)
                fd, wt = ch[1], ch[2]
            if got > 0 or fd > 0 or wt > 0:
                bits = [f"{got:.1f} gallons of fuel"] if got > 0 else []
                if fd > 0.05:
                    bits.append(f"{fd:.0f} food")
                if wt > 0.05:
                    bits.append(f"{wt:.0f} water")
                txt = bits[0] if len(bits) == 1 else ", ".join(bits[:-1]) + " and " + bits[-1]
                ui.message(self, "In town", [{"kind": "good", "text": f"You scavenge {txt}."}])
        elif self.vehicle and self.R and self.R.get("town_fuel_mid") and p.get("town_fuel_midday", 1.0) > 0:   # v11: the midday stops have a little gas too
            gal = self.rng.get("town_fuel_mid").uniform(p["town_fuel_min"], p["town_fuel_max"])
            gal *= self.supply_factor() * self.leg["townfind"] * self.R["town_fuel_mid"] * p.get("town_fuel_midday", 1.0)
            got = self.change("fuel scavenged in town", fuel=gal)[3]
            if got > 0.05:
                ui.message(self, "On the way", [{"kind": "good", "text": f"You find {got:.1f} gallons of fuel."}])
        if self.hour < target["nominal"] and not self.no_wait:      # early: rest until the story's scheduled time
            self.msgs = []
            self.advance(target["nominal"] - self.hour, "rest / waiting")
            if self.msgs:
                ui.message(self, "Resting", self.msgs)

    # ------------------------------------------------------------------ data-driven event scenes
    def event_due(self, i):
        p = self.p
        for trig in EVENT_ORDER:
            ev = self.events_content.get(trig)
            if not ev or ev["id"] in self.played_events:
                continue
            if trig == "rabies":
                ok = bool(self.infection and not self.infection["warned"] and not self.infection["treated"]
                          and not any(f in self.flags for f in CURE_FLAGS))
            elif trig == "fuel":
                ok = i % 2 == 0 and self.vehicle and self.fuel < p["fuel_event_threshold"]
            elif trig == "r0":
                ok = i == 5
            elif trig == "svi":
                s = self.svi_here()
                ok = i < self.n_scenes - 1 and s is not None and s >= p["svi_event_threshold"]
            else:
                a65 = self.pct65_here()
                ok = i < self.n_scenes - 1 and a65 is not None and a65 >= p["age_event_threshold"]
            if ok:
                return ev
        return None

    def event_scene(self, ev):
        s = dict(ev)
        if ev["trigger"] == "r0":
            r0 = self.traj[self.place["a"]].r0(self.outbreak_day())
            s["text"] = ev["text"].replace("[local R0]", f"{r0:.0f}")
            s["r0"] = r0
        if ev["trigger"] == "svi":
            svi = self.svi_here()
            s["svi"] = svi
            s["delay_h"] = self.p["svi_delay_base"] + self.p["svi_delay_slope"] * svi
        if ev["trigger"] == "age":
            s["pct65"] = self.pct65_here()
        s["county"] = self.counties[self.stops[self.place["a"]]["geoid"]]["name"]
        return s

    # ------------------------------------------------------------------ rolls & minigames
    def apply_fx(self, name, fx):
        """Rewards of an action mini game (win effects, or a packed item)."""
        src = f"minigame ({name})"
        if fx.get("heal") or fx.get("food") or fx.get("water") or fx.get("fuel"):
            self.change(src, health=fx.get("heal", 0), food=fx.get("food", 0), water=fx.get("water", 0), fuel=fx.get("fuel", 0))
        if fx.get("saved"):
            self.saved_hours += fx["saved"]
        if fx.get("flag") and fx["flag"] not in self.flags:
            self.flags.append(fx["flag"])
        if fx.get("vehicle") and not self.vehicle:
            self.vehicle = True
            self.msgs.append({"kind": "good", "text": "You have a vehicle again."})
            V = (self.SL or {}).get("vehicles") if self.R else None
            if V:
                self.switch_vehicle(V["hotwire"])
            if self.fuel < self.p["found_vehicle_min_fuel"]:
                self.change("found vehicle's tank", fuel=self.p["found_vehicle_min_fuel"] - self.fuel)

    def apply_pack(self, name, items):
        got = []
        b0 = (self.health, self.food, self.water, self.fuel)
        for it in self.pack.get("items", []):
            if it["name"] in items:
                self.apply_fx(name, it["effect"])
                got.append(it["name"])
        self.msgs.append({"kind": "good" if got else "", "text": "Packed: " + (", ".join(got) if got else "nothing")})
        d = [(k, v) for k, v in (("health", self.health - b0[0]), ("food", self.food - b0[1]), ("water", self.water - b0[2]), ("gal fuel", self.fuel - b0[3])) if v > 0.05]
        kept = [n for n in got if n in ("Medkit", "Crowbar", "Batteries")]
        if got:   # v12: say exactly what the pack added
            txt = ", ".join(f"+{v:.1f} {k}" if k == "gal fuel" else f"+{round(v)} {k}" for k, v in d) or "nothing new (you were already full)"
            self.msgs.append({"kind": "good", "text": f"Your supplies went up: {txt}." + (f" Saved for later: {', '.join(kept).lower()}." if kept else "")})

    def action_game(self, ui, name, tier, story=False):
        """One of the 8 action mini games. Failing never ends the game: it costs health, time, an item or makes noise."""
        if story and name in self.used_games:
            return
        p = self.p
        if name not in self.used_games:
            self.used_games.append(name)
        self.minigame_log[tier] += 1
        live = ui.minigame(self, name, tier)
        r = self.rng.get("minigame_win").random()
        win = (r < p["minigame_win_prob_sim"][tier]) if live is None else bool(live[0])
        extra = (live[1] if live is not None and len(live) > 1 else None) or {}
        G = self.rgames[name]
        fx = G["fx"]["win" if win else "fail"]
        self.msgs = []
        if not win and G.get("crowbar") and "CROWBAR" in self.flags:
            self.flags.remove("CROWBAR")
            self.msgs.append({"kind": "good", "text": "You pry it open with the crowbar, and the crowbar snaps."})
            win, fx = True, G["fx"]["win"]
        if win:
            self.minigame_log["wins"] += 1
            self.msgs.append({"kind": "good", "text": "Good job! " + G["win_text"] + "."})
            self.apply_fx(name, fx)
            if fx.get("flag") == "MED_KIT":
                self.msgs.append({"kind": "good", "text": "You now carry medicine (cures an infection before onset, 90%)."})
            if fx.get("reveal") and self.infection and not self.infection["warned"] and not self.infection["treated"]:
                self.infection["warned"] = True
                self.msgs.append({"kind": "bad", "text": "Up close, you find a bite mark. You're infected, but you know early."})
                self.try_treatment("medicine in your pack")
            elif fx.get("reveal"):
                self.msgs.append({"kind": "good", "text": "No bite marks. It's just a wound."})
        if fx.get("pack") or "pack" in extra:
            items = extra["pack"] if "pack" in extra else (self.pack["best"][tier]["items"] if win else [])
            self.apply_pack(name, items)
        if not win and extra.get("in_time"):
            self.msgs.append({"kind": "", "text": "You packed in time, but it wasn't a smart load. No harm done."})
        elif not win:
            if tier == "EASY":
                self.msgs.append({"kind": "", "text": "Not this time, but no harm done (EASY)."})
            else:
                if fx.get("harm"):
                    self.hurt(fx["harm"], f"minigame ({name})", fx["reason"])
                if fx.get("hours"):
                    self.msgs.append({"kind": "bad", "text": f"+{fx['hours']:g} h: {fx['reason']}"})
                    self.advance(fx["hours"], f"minigame ({name})")
                if fx.get("alert") and "ALERTED" not in self.flags:
                    self.flags.append("ALERTED")
                    self.msgs.append({"kind": "bad", "text": "NOISE: the infected heard you. Your next choice is one exposure level riskier."})
        self.events.append({"hour": self.hour, "type": "minigame", "name": name, "tier": tier, "win": win})
        ui.message(self, f"Mini game: {name} ({tier})", self.msgs)

    def game_fits(self, name):
        """v7: mini games match where you are (no car games without a car, Black Ice only where it's freezing)."""
        need = GAME_NEEDS.get(name)
        if not self.R or not need:
            return True
        if need == "car":
            return self.vehicle
        if need == "no_car":
            return not self.vehicle or self.car < self.R["car_low"]
        return self.vehicle and bool(self.stop_info(self.place["a"]).get("cold"))

    def mini_game(self, ui, tier, double=False):
        p = self.p
        pool = [g for g in self.pool if self.game_fits(g) and g not in (getattr(self, 'ban_games', None) or [])]  # the player demo leaves out games that hand you a medkit
        unused = [g for g in pool if g not in self.used_games]
        if not unused:
            self.used_games, unused = [], list(pool)
        name = unused[int(self.rng.get("minigame_pick").random() * len(unused))]
        if self.story_game and self.story_game not in self.used_games and self.story_game in pool:
            name = self.story_game
        self.story_game = None
        if name in self.rgames:
            self.action_game(ui, name, tier)
            return
        self.used_games.append(name)
        self.minigame_log[tier] += 1
        live = ui.minigame(self, name, tier)
        r = self.rng.get("minigame_win").random()
        if live is None:
            win, bonus = r < p["minigame_win_prob_sim"][tier], {}
        else:
            win, bonus = live
        self.msgs = []
        if bonus:
            self.change(f"minigame bonus ({name})", health=bonus.get("health", 0), food=bonus.get("food", 0),
                        water=bonus.get("water", 0))
        reward = MINIGAMES[name]
        dmg_r = self.rng.get("minigame_dmg").random()
        if win:
            self.minigame_log["wins"] += 1
            if tier == "HARD":
                self.change(f"minigame ({name})", health=p["hard_win_health"])
                self.msgs.append({"kind": "good", "text": f"Good job! You escaped unhurt. +{p['hard_win_health']:g} health"})
            else:
                amt = p["minigame_reward"][tier] * (2 if double else 1)
                if reward == "fuel":
                    amt = amt / 5.0
                self.change(f"minigame ({name})", health=amt if reward == "health" else 0,
                            food=amt if "food" in reward else 0, water=amt if "water" in reward else 0,
                            fuel=amt if reward == "fuel" else 0)
                self.msgs.append({"kind": "good", "text": f"Good job! +{amt:g} {'gal fuel' if reward == 'fuel' else reward}"})
        elif tier != "EASY":
            lo, hi = p["hard_loss_damage"] if tier == "HARD" else p["normal_loss_damage"]
            dmg = lo + int(dmg_r * (hi - lo + 1))
            self.hurt(dmg, f"minigame ({name})", f"you lost the {name} mini game")
        else:
            self.msgs.append({"kind": "", "text": "Failed, but no harm done."})
        self.events.append({"hour": self.hour, "type": "minigame", "name": name, "tier": tier, "win": win})
        ui.message(self, f"Mini game: {name} ({tier})", self.msgs)

    def pair_roll(self, ui):
        bad = sum(r in ("RISKY", "WORST") for r in self.recent)
        pair = "risky" if bad == 2 else "mixed" if bad == 1 else "good"
        roll = int(self.rng.get("roll").random() * 100) + 1
        last = self.recent[-1]
        self.recent = []
        if self.R:      # team rule: 1-39 HARD, 40-80 NORMAL, 81-100 EASY, shifted by your last two answers (and Hard mode)
            if self.arrival_hour is not None:        # v7: no mini games at the safe zone
                return
            shifted = roll + {"good": 10, "mixed": 0, "risky": -10}[pair] + (self.R.get("hard_roll", -10) if self.hard else 0)
            tier = "HARD" if shifted < 40 else "NORMAL" if shifted <= 80 else "EASY"
            self.last_roll = {"roll": roll, "shifted": shifted, "pair": pair, "tier": tier}
            self.mini_game(ui, tier)
            return
        if pair == "risky":            # v4: always a mini game; a high roll also brings a detour scene after it
            self.mini_game(ui, "HARD" if roll <= 70 else "NORMAL")
            if roll > 70 and not self.ending:
                d = self.day()
                fits = [b for b in self.city["branches"]
                        if b["days"][0] <= d <= b["days"][1] and b["id"] not in self.used_branches]
                fits.sort(key=lambda b: b["type"] != last)
                if fits:
                    self.used_branches.append(fits[0]["id"])
                    self.minigame_log["detours"] += 1
                    self.ask(ui, fits[0], "detour")
        elif pair == "mixed":
            self.mini_game(ui, "NORMAL" if roll <= 50 else "EASY")
        else:
            self.mini_game(ui, "EASY", double=roll > 50)

    def detour(self, ui, last):
        d = self.day()
        fits = [b for b in self.city["branches"] if b["days"][0] <= d <= b["days"][1] and b["id"] not in self.used_branches]
        fits.sort(key=lambda b: b["type"] != last)
        if fits:
            self.used_branches.append(fits[0]["id"])
            self.minigame_log["detours"] += 1
            self.ask(ui, fits[0], "detour")

    # ------------------------------------------------------------------ main loop
    def run(self, ui):
        if self.R:
            return self.run_v7(ui)
        main = self.city["scenarios"]
        for i, s in enumerate(main):
            self.scene_index = i
            if i > 0:
                self.travel_to(ui, i)
                if self.ending:
                    break
                if self.hour > self.p["deadline_hours"]:
                    self.end("TOO_LATE", f"arrived near stop {i + 1} at {self.fmt_hour(self.hour)}")
                    break
            ev = self.event_due(i)
            if ev:
                self.played_events.append(ev["id"])
                self.ask(ui, self.event_scene(ev), "event")
                if self.ending:
                    break
            for item in [x for x in self.pending if x[0] <= 0]:
                self.pending.remove(item)
                self.played_callbacks.append(item[1]["id"])
                self.ask(ui, item[1], "callback")
                if self.ending:
                    break
            if self.ending:
                break
            o = self.ask(ui, s, "main")
            fl = option_flags(o)
            for item in self.pending:
                if item[1]["trigger_flag"] not in fl:
                    item[0] -= 1
            if self.ending:
                break
        if not self.ending:
            self.arrive()
        ui.end(self)
        return self.ending

    def plays_main(self, i):
        """v7: Day 1 has both main scenes; later days have the stop scene plus the morning main scene;
        the last day has the stop scene plus the final scene at the safe zone."""
        n = self.n_scenes
        return i < 2 or i == n - 1 or (i % 2 == 0 and i != n - 2)

    def run_v7(self, ui):
        main = self.city["scenarios"]
        V = (self.SL or {}).get("vehicles")
        if V:   # v10: start in the real starting vehicle, with a full tank
            self.veh = V["start"]
            self.fuel = min(self.fuel, self.tank_now())
        if self.hard:
            f = self.R.get("hard_supply", 0.9)
            self.food, self.water, self.fuel = self.food * f, self.water * f, self.fuel * f
        if self.mission:
            ui.message(self, "Side mission available", [{"kind": "", "text": f"{self.mission['name']}: {self.mission['goal']} You'll find it on the way. Reward: +{self.mission['bonus']} points."}])
        for i, s in enumerate(main):
            if i in self.skip_set:
                continue
            self.scene_index = i
            if i > 0:
                self.travel_to(ui, i)
                if self.ending:
                    break
                if self.hour > self.p["deadline_hours"]:
                    self.end("TOO_LATE", f"arrived near stop {i + 1} at {self.fmt_hour(self.hour)}")
                    break
            if i == self.n_scenes - 1:
                self.gate(ui)
            elif i % 2 == 0:
                self.arrive_at_stop(ui, self.places[i]["a"], first=(i == 0))
            if self.ending:
                break
            if self.plays_main(i):
                sc = s
                if self.R and i % 2 == 0 and 2 <= i < self.n_scenes - 2 and self.late_arrival:
                    sc = main[i + 1]          # v8: got here after 6 p.m., so tonight's scene plays instead of the morning one
                self.ask(ui, sc, "main")
                if self.ending:
                    break
            if i % 2 == 0 and i < self.n_scenes - 1:
                self.stop_scenes(ui, self.places[i]["a"])
                if self.ending:
                    break
                self.route_choice(ui, i, self.places[i]["a"])
                if self.ending:
                    break
        if not self.ending:
            self.arrive()
        ui.end(self)
        return self.ending

    def arrive(self):
        """At the safe zone: medical screening. Infected but not yet turned -> treatment attempt.
        Quarantine time after arrival does not count against the deadline."""
        if self.miles < self.total_mi - 1e-6:
            self.end("STRANDED", "the story ended before the player reached the safe zone")
            return
        if (self.arrival_hour if self.arrival_hour is not None else self.hour) > self.p["deadline_hours"]:
            self.end("TOO_LATE", f"arrived {self.fmt_hour(self.arrival_hour if self.arrival_hour is not None else self.hour)}")
            return
        if self.infection and not self.infection["treated"]:
            ok = self.rng.get("treat").random() < self.p["treatment_success"]
            self.events.append({"hour": self.hour, "type": "screening", "ok": ok})
            if ok:
                self.infection["treated"] = True
                self.ending_detail = "infected, treated in quarantine at the safe zone"
            else:
                self.end("TURNED", "infection found at the gate; treatment failed")
                return
        if self.quarantine_hours and not self.ending_detail:
            self.ending_detail = f"admitted after {self.quarantine_hours:g} h of quarantine"
        if self.R:
            m = self.mission
            if m and self.mission_state == "carrying":
                last_day = 5 if self.mode == 5 else 7
                if m.get("deadline_day") and self.day() > last_day - 1:
                    self.mission_state = "failed"
                else:
                    self.mission_state = "done"
                    self.bonus += m["bonus"]
            treated = bool(self.infection and self.infection["treated"])
            self.victory_type = ("TALKED_IN" if self.talked else "TREATED" if treated else
                                 "TOGETHER" if (self.companions or (m and m.get("together") and self.mission_state == "done")) else
                                 "MISSION" if self.mission_state == "done" else "ALONE")
        self.end("VICTORY", self.ending_detail or "")

    # ------------------------------------------------------------------ reporting helpers
    def summary(self):
        ratings = [r for _, _, r in self.history]
        return {"city": self.code, "seed": self.seed, "ending": self.ending, "detail": self.ending_detail,
                "survived": self.ending == "VICTORY", "hours": self.hour, "days": self.hour / 24.0,
                "health": self.health, "food": self.food, "water": self.water, "fuel": self.fuel,
                "miles": self.miles, "miles_left": max(0.0, self.total_mi - self.miles),
                "infections": self.infections, "injuries": self.injuries, "strength": self.strength,
                "choices": {r: ratings.count(r) for r in RATINGS}, "minigames": list(self.used_games),
                "callbacks": list(self.played_callbacks), "detours": list(self.used_branches),
                "events": list(self.played_events), "bonus": self.bonus, "victory_type": self.victory_type,
                "mission": self.mission["id"] if self.mission else None, "mission_state": self.mission_state,
                "story": list(self.used_story), "forks": dict(self.forks)}
