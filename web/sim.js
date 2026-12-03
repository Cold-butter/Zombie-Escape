// Zombie Escape simulation: JavaScript port of the Python package zombie_sim/.
// Same random-number generator, SEIR solver, risk formulas, travel and game rules.
// tests/test_parity.py runs both versions with the same seeds and checks they agree.
(function (root) {
  "use strict";

  // ---------------------------------------------------------------- rng.py
  function imul(a, b) { return Math.imul(a, b) >>> 0; }
  function fnv1a(text) {
    const bytes = new TextEncoder().encode(text);
    let h = 0x811c9dc5;
    for (const ch of bytes) { h = (h ^ ch) >>> 0; h = imul(h, 0x01000193); }
    return h >>> 0;
  }
  class Mulberry32 {
    constructor(seed) { this.state = seed >>> 0; }
    random() {
      this.state = (this.state + 0x6d2b79f5) >>> 0;
      let t = this.state;
      t = imul(t ^ (t >>> 15), t | 1);
      t = (t ^ ((t + imul(t ^ (t >>> 7), t | 61)) >>> 0)) >>> 0;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    uniform(a, b) { return a + (b - a) * this.random(); }
  }
  class Streams {
    constructor(seed) { this.seed = seed; this.s = {}; }
    get(name) {
      if (!this.s[name]) this.s[name] = new Mulberry32(fnv1a(`${this.seed}:${name}`));
      return this.s[name];
    }
  }

  // ---------------------------------------------------------------- seir.py
  function densityMultiplier(density, p) {
    const m = 1 + p.density_slope * Math.log10(Math.max(density, 1e-9) / p.density_ref);
    return Math.min(p.density_mult_max, Math.max(p.density_mult_min, m));
  }
  function coldMultiplier(t, p) {
    const crowd = 1 + p.cold_slope * Math.max(0, p.cold_ref_f - t);
    let stiff = 1;
    if (t < p.stiff_threshold_f) stiff = Math.max(p.stiff_floor, 1 - p.stiff_slope * (p.stiff_threshold_f - t));
    return crowd * stiff;
  }
  function ageMultiplier(pct65, ref, p) {
    if (pct65 == null) return 1;
    return Math.min(p.age_mult_max, Math.max(p.age_mult_min, 1 + p.age_slope * (pct65 - ref)));
  }
  const betaAt = (b, t, p) => b * (1 + p.winter_ramp_per_day * t);
  function deriv(S, E, I, beta, sg, gm) { const inf = beta * S * I; return [-inf, inf - sg * E, sg * E - gm * I, gm * I]; }

  class Trajectory {
    constructor(density, tempF, strength, p, ageMult, i0in) {
      this.p = p;
      this.dm = densityMultiplier(density, p);
      this.cm = coldMultiplier(tempF, p);
      this.am = ageMult == null ? 1 : ageMult;
      this.baseBeta = p.beta_base * this.dm * this.cm * this.am * (strength == null ? 1 : strength);
      this.sigma = 1 / p.incubation_days; this.gamma = p.gamma; this.dt = p.seir_dt_days;
      const n = Math.round(p.seir_horizon_days / this.dt);
      const i0 = i0in == null ? p.initial_prevalence : i0in;
      this.i0 = i0;
      let S = 1 - i0, E = 0, I = i0, R = 0;
      this.points = [[S, E, I, R]];
      const dt = this.dt, sg = this.sigma, gm = this.gamma;
      for (let k = 0; k < n; k++) {
        const t = k * dt;
        const b1 = betaAt(this.baseBeta, t, p), b2 = betaAt(this.baseBeta, t + dt / 2, p), b3 = betaAt(this.baseBeta, t + dt, p);
        const k1 = deriv(S, E, I, b1, sg, gm);
        const k2 = deriv(S + dt / 2 * k1[0], E + dt / 2 * k1[1], I + dt / 2 * k1[2], b2, sg, gm);
        const k3 = deriv(S + dt / 2 * k2[0], E + dt / 2 * k2[1], I + dt / 2 * k2[2], b2, sg, gm);
        const k4 = deriv(S + dt * k3[0], E + dt * k3[1], I + dt * k3[2], b3, sg, gm);
        S = S + dt / 6 * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]);
        E = E + dt / 6 * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]);
        I = I + dt / 6 * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2]);
        R = R + dt / 6 * (k1[3] + 2 * k2[3] + 2 * k3[3] + k4[3]);
        S = Math.max(S, 0); E = Math.max(E, 0); I = Math.max(I, 0); R = Math.max(R, 0);
        const tot = S + E + I + R;
        S /= tot; E /= tot; I /= tot; R /= tot;
        this.points.push([S, E, I, R]);
      }
    }
    at(tDays) {
      const t = Math.min(Math.max(tDays, 0), this.p.seir_horizon_days);
      const x = t / this.dt;
      const i = Math.min(Math.floor(x), this.points.length - 2);
      const f = x - i, a = this.points[i], b = this.points[i + 1];
      return [0, 1, 2, 3].map((j) => a[j] + (b[j] - a[j]) * f);
    }
    r0(t) { return betaAt(this.baseBeta, t, this.p) / this.gamma; }
    rEffective(t) { return this.r0(t) * this.at(t)[0]; }
  }

  // ---------------------------------------------------------------- engine.py
  const RATINGS = ["BEST", "OKAY", "RISKY", "WORST"];
  const ENDINGS = {
    VICTORY: "Reached the safe zone alive, uninfected and before the deadline.",
    DIED: "Health reached 0.",
    TURNED: "The infection reached onset before it was treated.",
    TOO_LATE: "The safe zone closed (Day 7 midnight) before the player arrived.",
    STRANDED: "Ran out of ways to keep moving (no fuel or vehicle after repeated fallback scenes).",
    DENIED: "Reached the safe zone but was turned away at the gate.",
  };
  const EXPOSURE_UP = { none: "low", low: "medium", medium: "high", high: "contact", contact: "contact" };
  const EVENT_ORDER = ["rabies", "fuel", "r0", "svi", "age"];
  const DANGER_ORDER = ["Low", "Moderate", "High", "Severe"];
  const VICTORY_TYPES = { ALONE: "Survived alone", TOGETHER: "Survived together", TREATED: "Infected but treated", TALKED_IN: "Talked your way in", MISSION: "Side mission hero" };
  const REST_SOURCES = ["rest / waiting"];
  const dangerWord = (i) => (i < 0.03 ? "Low" : i < 0.1 ? "Moderate" : i < 0.25 ? "High" : "Severe");
  const gfmt = (v) => { const r = Math.round(v * 1e6) / 1e6; return String(r); };
  const clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
  const fmtG = (v) => String(Math.round(v * 1e6) / 1e6);
  const signed = (v) => (v >= 0 ? "+" : "") + fmtG(v);
  const optionFlags = (o) => { const out = (o.sets_flags || []).slice(); if (o.sets_flag) out.push(o.sets_flag); return out; };

  const PERK_TEXT = { mechanic: "Your passenger is a mechanic: they'll tune up the car on the way (+15 car).",
    nurse: "Your passenger is a nurse: they'll patch you up on the way (+10 health).",
    lookout: "Your passenger keeps watch out the window: the road ahead is safer (danger ×0.8).",
    forager: "Your passenger knows where to look for supplies (+6 food, +6 water when you part).",
    none: "Your passenger mostly sleeps. No help, but no trouble either." };
  const GAME_NEEDS = { "Dodge the Wrecks": "car", "Black Ice": "cold_car", "Siphon the Fuel": "car", "Hotwire the Vehicle": "no_car" };
  class Game {
    constructor(B, code, seed, pOverride, mode) {
      this.mode = mode === 5 ? 5 : 7;
      const C = this.mode === 5 ? B.content5 : B.content;
      const p = this.p = pOverride || (this.mode === 5 ? B.params5 : B.params);
      this.C = C;
      this.B = B;
      this.rng = new Streams(seed); this.seed = seed;
      this.city = C.cities.find((c) => c.code === code); this.code = code;
      this.attrs = B.attrs; this.fallbacks = B.fallbacks;
      this.eventsContent = {}; (C.events || []).forEach((e) => (this.eventsContent[e.trigger] = e));
      this.rgames = {}; (C.action_minigames || []).forEach((g) => (this.rgames[g.name] = g));
      this.pack = C.pack || {};
      this.pool = B.minigame_order.concat((C.action_minigames || []).map((g) => g.name));
      this.stops = this.mode === 5 ? B.world.routes5[code] : B.world.routes[code]; this.counties = B.world.counties; this.stations = B.world.stations;
      this.svi = B.world.svi || {}; this.ageRef = B.world.age_ref;
      this.totalMi = this.stops[this.stops.length - 1].cum_mi;
      this.strength = this.rng.get("outbreak").uniform(p.outbreak_strength_min, p.outbreak_strength_max);
      this.traj = this.stops.map((s) => new Trajectory(this.counties[s.geoid].density, this.stations[s.station].tavg_f, this.strength, p, this.ageMult(s.geoid), s.i0));
      this.places = [];
      this.nScenes = this.city.scenarios.length;
      const last = this.stops.length - 1;
      for (let i = 0; i < this.nScenes; i++) {
        const d = Math.floor(i / 2) + 1;
        if (i === this.nScenes - 1) this.places.push({ a: last, b: last, mi: this.stops[last].cum_mi, nominal: (d - 1) * 24 + 12 });
        else if (i % 2 === 0) this.places.push({ a: d - 1, b: d - 1, mi: this.stops[d - 1].cum_mi, nominal: (d - 1) * 24 });
        else this.places.push({ a: d - 1, b: d, mi: (this.stops[d - 1].cum_mi + this.stops[d].cum_mi) / 2, nominal: (d - 1) * 24 + 12 });
      }
      this.place = this.places[0];
      this.hour = 0; this.miles = 0; this.fuel = p.start_fuel_gallons; this.vehicle = true; this.veh = null; this.crashWhy = null; this.forksShown = 0; this.fbN = {}; this.fuelOutLeg = -9; this.warnPlace = -9; this.gameDay = -1; this.spare = 0;
      this.health = p.start_health; this.food = p.start_food; this.water = p.start_water;
      this.flags = []; this.infection = null; this.infections = 0; this.injuries = 0; this.savedHours = 0; this.quarantineHours = 0;
      this.pending = []; this.playedCallbacks = []; this.usedBranches = []; this.usedGames = []; this.playedEvents = []; this.storyGame = null; this.recent = []; this.fuelOuts = 0;
      this.history = []; this.ledger = []; this.events = []; this.msgs = [];
      this.ending = null; this.endingDetail = ""; this.sceneIndex = 0;
      this.minigameLog = { HARD: 0, NORMAL: 0, EASY: 0, wins: 0, detours: 0 };
      // ---- v6 storylines
      this.SL = C.storylines || null;
      this.R = (this.SL && this.SL.rules) || null;
      this.routeSL = (this.SL && this.SL.routes && this.SL.routes[code]) || { stops: {}, legs: {} };
      this.bonus = 0; this.companions = 0; this.compStay = false; this.items = []; this.fatigue = 0;
      this.car = this.R ? this.R.car_start : 80; this.lateArrival = false; this.rescueN = {}; this.wet = false; this.siphons = 0; this.lastSiphon = -9;
      this.leg = this.newLeg(); this.pendingSurprise = null; this.usedStory = []; this.noWait = false; this.skipSet = [];
      this.arrivalHour = null; this.vouched = false; this.talked = false; this.victoryType = null; this.outdoors = false;
      this.forks = {}; this.ridePending = false; this.mission = null; this.missionState = null; this.missionK = null;
      this.hard = false; this.woundDue = 0; this.perk = null; this.perksSeen = []; this.routeDone = []; this.callbackBecause = null; this.lastRoll = null;
      if (this.SL && this.SL.missions && this.SL.missions.length) {
        const ms = this.SL.missions;
        this.mission = ms[Math.floor(this.rng.get("mission").random() * ms.length)];
        this.missionK = this.missionStop(this.mission);
      }
    }
    // ---- v6 helpers
    newLeg() { return { danger: 1, surprise: 1, crash: 1, fuel: 1, infx: 1, injx: 1, townfind: 1 }; }
    stopInfo(k) { return this.routeSL.stops[String(k)] || {}; }
    missionStop(m) {
      const st = Object.entries(this.routeSL.stops).map(([k, v]) => [Number(k), v]).sort((x, y) => x[0] - y[0]);
      const mid = st.filter(([k]) => k > 0 && k < this.stops.length - 1);
      if (!mid.length) return null;
      if (m.pickup === "densest") { let best = mid[0]; for (const kv of mid) if (kv[1].density > best[1].density) best = kv; return best[0]; }
      if (m.pickup === "old") { const f = mid.find(([, v]) => v.help); return f ? f[0] : mid[0][0]; }
      if (m.pickup === "rural") { const f = mid.find(([, v]) => v.density < 100); return f ? f[0] : mid[0][0]; }
      return mid[0][0];
    }
    stopPlace(k) { return { a: k, b: k, mi: this.stops[k].cum_mi, nominal: 0 }; }
    dangerHere(place) { return dangerWord(this.local(place)[2]); }
    supplyFactor(k) {
      const R = this.R;
      if (!R) return 1;
      const pl = k == null ? this.place : this.stopPlace(k);
      const I = this.local(pl)[2], svi = this.sviHere(pl) || 0;
      return clamp(1 - R.scarce_I * I - R.scarce_day * (this.day() - 1) - R.scarce_svi * svi, R.supply_floor, 1);
    }
    fuelMult() {
      let m = this.leg.fuel;
      if (this.R && this.car < this.R.car_low) m *= this.R.car_low_fuel_mult;
      if (this.items.includes("carfix")) m *= this.R.carfix_fuel_mult != null ? this.R.carfix_fuel_mult : 1;
      return m;
    }
    // ---- v10: the vehicle you're driving (real EPA fuel economy and manufacturer tank sizes)
    vehProfile() { const V = this.R && this.SL ? this.SL.vehicles : null; return V ? V.profiles[this.veh] || V.profiles[V.start] : null; }
    mpgNow() { const v = this.vehProfile(); return v ? v.mpg : this.p.mpg; }
    tankNow() { const v = this.vehProfile(); return v ? v.tank : this.p.tank_gallons; }
    switchVehicle(key) {
      const V = this.R && this.SL ? this.SL.vehicles : null; if (!V || !V.profiles[key]) return;
      this.veh = key;
      const over = this.fuel - this.tankNow(); if (over > 1e-9) this.change("smaller tank", 0, 0, 0, -over);   // v13: logged, so the numbers add up
      this.msgs.push({ kind: "", text: `You're now driving a ${V.profiles[key].label}${over > 0.05 ? ` (its ${V.profiles[key].tank}-gallon tank holds ${over.toFixed(1)} gal less, so you leave the rest behind)` : ""}.` });
    }
    crashMult() { let m = this.leg.crash; if (this.R && this.fatigue > this.R.fatigue_crash_at) m *= 2; return m; }
    newsParts(k) {
      const pl = this.stopPlace(k), I = this.local(pl)[2], t0 = this.hour;
      this.hour = t0 + 12; const I2 = this.local(pl)[2]; this.hour = t0;
      const trend = I2 >= I * 1.5 ? "surging" : I2 >= I * 1.4 ? "rising fast" : I2 > I * 1.03 ? "rising" : "leveling off";
      const info = this.stopInfo(k), co = this.counties[this.stops[k].geoid];
      return { county: co.name, state: info.state || co.state || "", word: dangerWord(I), trend, I };
    }
    newsLine(k) { const n = this.newsParts(k); return `${n.county}, ${n.state}: ${n.word} and ${n.trend}`; }
    isSiphon(o) { return !!((o.x || {}).siphon) || o.text.toLowerCase().includes("siphon"); }
    partWays() { if (this.companions) { this.companions = 0; this.compStay = false; return true; } return false; }

    ageMult(geoid) {
      const d = this.svi[geoid];
      if (!d || this.ageRef == null) return 1;
      return ageMultiplier(d.pct65, this.ageRef, this.p);
    }
    sviHere(place) { const pl = place || this.place, d = this.svi[this.stops[pl.a].geoid]; return d && d.svi != null ? d.svi : null; }
    pct65Here(place) { const pl = place || this.place, d = this.svi[this.stops[pl.a].geoid]; return d ? d.pct65 : null; }

    day() { return Math.floor((this.hour + 8) / 24) + 1; }
    isNight() {   // v23: dark = before civil dawn or after civil dusk where you are (real January daylight); 20:00-06:00 if unknown
      const h = (8 + this.hour) % 24, dl = this.R && this.B.world.daylight ? this.B.world.daylight[this.stops[this.place.a].geoid] : null;
      if (!dl) return h >= 20 || h < 6;
      return h >= dl.dusk || h < dl.dawn;
    }
    outbreakDay() { return this.p.outbreak_start_day + this.hour / 24; }
    local(place) {
      const pl = place || this.place, t = this.outbreakDay();
      const a = this.traj[pl.a].at(t);
      if (pl.a === pl.b) return a;
      const b = this.traj[pl.b].at(t);
      return [0, 1, 2, 3].map((j) => (a[j] + b[j]) / 2);
    }
    placeLabel(place) {
      const pl = place || this.place;
      if (pl.a === pl.b) return this.stops[pl.a].label;
      return `Between ${this.stops[pl.a].label} and ${this.stops[pl.b].label}`;
    }
    weather(place) {
      const pl = place || this.place;
      const s1 = this.stations[this.stops[pl.a].station], s2 = this.stations[this.stops[pl.b].station];
      const temp = (s1.tavg_f + s2.tavg_f) / 2;
      const snow = s1.snow_in == null || s2.snow_in == null ? null : (s1.snow_in + s2.snow_in) / 2;
      return [temp, snow];
    }
    hoursBehind() { return this.hour - this.places[this.sceneIndex].nominal; }
    fmtHour(h) {
      const t = 8 + h, d = Math.floor(t / 24) + 1, hh = Math.floor(t % 24), mm = Math.min(59, Math.floor((t % 1) * 60 + 1e-6));   // v14.3: minutes round down, so the clock never shows 23:00 at 23:59
      return `Day ${d} ${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
    }

    change(source, health = 0, food = 0, water = 0, fuel = 0) {
      const p = this.p, old = [this.health, this.food, this.water, this.fuel];
      this.health = clamp(this.health + health, 0, p.max_health);
      this.food = clamp(this.food + food, 0, p.max_food);
      this.water = clamp(this.water + water, 0, p.max_water);
      this.fuel = clamp(this.fuel + fuel, 0, this.tankNow());
      const real = [this.health - old[0], this.food - old[1], this.water - old[2], this.fuel - old[3]];
      if (real.some((x) => Math.abs(x) > 1e-9))
        this.ledger.push({ day: this.day(), hour: this.hour, source, health: real[0], food: real[1], water: real[2], fuel: real[3] });
      if (this.health <= 0 && !this.ending) this.end("DIED", source);
      return real;
    }
    injuryWhy(a, what) {
      const exp = (a || {}).exposure || "", setting = (a || {}).setting || "";
      let cause;
      if (exp === "high" || exp === "contact") cause = "an infected lunged at you";
      else if (setting === "vehicle") cause = "you were thrown against the door";
      else if (this.weather()[0] <= 32 && setting === "open") cause = "you slipped on the ice";
      else cause = "you cut yourself on broken glass";
      return `${cause} (${what})`;
    }
    hurt(amount, source, why) {
      this.msgs.push({ kind: "bad", text: `-${fmtG(amount)} health: ${why}`, why, health: -amount, source });
      this.change(source, -amount);
    }
    advance(hours, source) {
      if (hours <= 0 || this.ending) return;
      if (this.R && this.arrivalHour != null) {   // v7: time at the gate is screening; the clock stops before the deadline
        this.quarantineHours += hours;
        hours = Math.max(0, Math.min(hours, this.p.deadline_hours - 1 / 60 - this.hour));
        if (hours <= 0) return;
      }
      let late = false;
      if (this.R && this.arrivalHour == null && this.hour + hours > this.p.deadline_hours) { hours = Math.max(0, this.p.deadline_hours - 1 / 60 - this.hour); late = true; }   // v7: the trip ends at the deadline
      const mult = this.R ? 1 + (this.R.companion_step != null ? this.R.companion_step : 0.5) * this.companions : 1;
      const p = this.p, fr = p.food_drain_per_12h / 12 * mult, wr = p.water_drain_per_12h / 12 * mult;
      const hFood0 = Math.max(0, hours - this.food / fr), hWater0 = Math.max(0, hours - this.water / wr);
      this.hour += hours;
      this.change("hunger & thirst", 0, -fr * hours, -wr * hours);
      const dmg = p.starving_damage_per_12h * hFood0 / 12 + p.dehydrated_damage_per_12h * hWater0 / 12;
      if (dmg > 0) {
        const why = "you ran out of " + (hFood0 > 0 && hWater0 > 0 ? "food and water" : hFood0 > 0 ? "food" : "water");
        this.msgs.push({ kind: "bad", text: `-${dmg.toFixed(1)} health: ${why}`, why, health: -dmg });
        this.change("starving / dehydrated", -dmg);
      }
      if (this.R && !this.ending) this.v6Tick(hours, source);
      this.checkInfection();
      if (late && !this.ending) this.end("TOO_LATE", "the safe zone closed at midnight before you got there");
    }
    v6Tick(hours, source) {
      const R = this.R, resting = REST_SOURCES.includes(source);
      this.fatigue = resting ? 0 : Math.min(100, this.fatigue + R.fatigue_per_h * hours);
      const temp = this.weather()[0];
      if (temp <= 32) {
        let coldH = this.outdoors ? hours : 0;
        if (resting && !this.outdoors) {
          if (this.vehicle && this.fuel > 0) {
            const need = R.heater_gal_per_h * hours, burn = Math.min(this.fuel, need);
            this.change("car heater", 0, 0, 0, -burn);
            coldH = need > 0 ? hours * (1 - burn / need) : 0;
            if (burn > 0.05) this.msgs.push({ kind: "", text: `The heater kept you warm (${burn.toFixed(1)} gal of fuel).` });
          } else if (!this.vehicle) coldH = hours;
        }
        if (coldH > 0 && !this.items.includes("coat")) {
          const hp = temp < 25 ? R.cold_hp[1] : R.cold_hp[0];
          const dmg = hp * coldH * (this.wet ? R.wet_mult : 1);
          this.change("cold", 0, 0, -R.cold_water * coldH);
          this.msgs.push({ kind: "bad", text: `-${dmg.toFixed(1)} health: exposed to the cold (${temp.toFixed(0)}°F)`, why: "exposed to the cold", health: -dmg, source: "cold" });
          this.change("cold", -dmg);
        }
      }
      if (resting) this.wet = false;
      if (this.mission && this.missionState === "carrying" && this.mission.per_day) {
        const pd = this.mission.per_day;
        this.change("side mission", 0, (pd.food || 0) * hours / 24, (pd.water || 0) * hours / 24);
      }
    }
    checkInfection() {
      const inf = this.infection;
      if (!inf || inf.treated || this.ending) return;
      const p = this.p, age = this.hour - inf.at;
      let warnAt = p.incubation_hours_player - p.warning_hours_before_onset;
      if (this.flags.includes("SYMPTOM_LIST")) warnAt -= p.symptom_list_hours;
      if (!inf.warned && age >= warnAt) {
        inf.warned = true;
        this.msgs.push({ kind: "bad", text: `A fever is building and the ${this.wword()} throbs. You've been infected.` });
        this.tryTreatment("medicine in your pack");
      }
      if (!inf.treated && age >= p.incubation_hours_player) this.end("TURNED", `infected at ${this.fmtHour(inf.at)}, untreated at onset`);
    }
    tryTreatment(how) {
      const cure = this.B.cure_flags.find((f) => this.flags.includes(f));
      if (!cure || !this.infection || this.infection.treated) return false;
      this.flags.splice(this.flags.indexOf(cure), 1);
      return this.treat(how);
    }
    wword() { return this.infection && this.infection.kind === "bite" ? "bite" : "scratch"; }   // v18: bites and scratches work the same; only the words and the effect differ
    treat(how) {   // v22: treating costs water and time, and a bite is harder to clean than a scratch
      const p = this.p, bite = this.infection && this.infection.kind === "bite";
      if (p.treat_water) this.change(`cleaning the ${this.wword()}`, 0, 0, -p.treat_water, 0);
      if (p.treat_hours) this.hour += p.treat_hours;
      const ok = this.rng.get("treat").random() < (bite && p.bite_treatment_success != null ? p.bite_treatment_success : p.treatment_success);
      this.events.push({ hour: this.hour, type: "treatment", ok });
      if (ok) { this.infection.treated = true; this.msgs.push({ kind: "good", treat: "ok", text: `You treated the ${this.wword()} with ${how}. The infection didn't take hold.` }); }
      else this.msgs.push({ kind: "bad", treat: "fail", text: `The treatment (${how}) didn't work. The ${this.wword()} is getting worse.` });
      return ok;
    }
    end(kind, detail = "") {
      if (!this.ending) { this.ending = kind; this.endingDetail = detail; this.events.push({ hour: this.hour, type: "ending", ending: kind }); }
    }

    optionAttrs(scene, o) {
      let a;
      if (o.attrs) a = o.attrs;
      else {
        const key = `${scene.id}:${o.letter}` + (o._alt ? ":alt" : "");
        if (!(key in this.attrs)) throw new Error(`No decision attributes for option ${key}`);
        a = this.attrs[key];
      }
      return this.effectiveAttrs(o, a);
    }
    effectiveAttrs(o, a0) {
      const a = Object.assign({}, a0);
      if (this.flags.includes("CROWD_SMART") && a.exposure === "high") a.exposure = "medium";
      if (this.flags.includes("NEXT_SHELTER_CONTACT") && a.activity === "shelter") a.exposure = "contact";
      if (this.flags.includes("ALERTED")) a.exposure = EXPOSURE_UP[a.exposure];
      if (o.svi_delay) { const svi = this.sviHere(); a.hours = a.hours + o.svi_delay * (this.p.svi_delay_base + this.p.svi_delay_slope * (svi == null ? 0 : svi)); }
      const g = o.gate || {};
      if (g.needs_fuel) { if (this.fuel >= g.needs_fuel) a.fuel_gal = -g.fuel_cost; else a.hours = a.hours + g.else_hours; }
      return a;
    }
    injuryBreakdown(o, a, night) {
      const p = this.p, [temp, snow] = this.weather();
      const base = o.injury_chance / 100;
      let w = 1;
      if (a.setting === "open") {
        w = 1 + (this.items.includes("coat") ? 0 : p.weather_cold_slope * Math.max(0, 32 - temp));   // winter gear takes the cold out of the risk
        if (snow != null) w += p.weather_snow_slope * snow;
        w = Math.min(p.weather_mult_max, w);
      }
      const act = p.activity_injury_mult[a.activity], tm = night ? p.night_injury_mult : 1;
      const mx = this.missionState === "carrying" && this.mission.injx != null ? this.mission.injx : 1;
      const rk = this.R && o.rating === "RISKY" && this.R.risky_inj_mult != null ? this.R.risky_inj_mult : 1;   // v8: risks pay off ~60%
      return { base, weather: w, activity: act, time: tm, p: Math.min(p.injury_cap, base * w * act * tm * rk * this.leg.injx * mx), temp_f: temp, snow_in: snow, damage: o.damage };
    }
    infectionBreakdown(a, night, o) {
      const p = this.p, I = this.local()[2];
      const k = p.k_by_exposure[a.exposure], setting = p.setting_mult[a.setting], nm = night ? p.night_infection_mult : 1, gear = p.gear_mult;
      const rm = o && p.infection_rating_mult && p.infection_rating_mult[o.rating] != null ? p.infection_rating_mult[o.rating] : 1;   // v21: risky choices carry most of the infection risk
      const lam = k * I * a.hours * setting * nm * gear * this.leg.danger * this.leg.infx * rm * (p.infection_scale != null ? p.infection_scale : 1);
      return { k, prevalence: I, hours: a.hours, setting, night: nm, gear, rating: rm, p: 1 - Math.exp(-lam) };
    }
    expectedOption(scene, o, night) {
      const a = this.optionAttrs(scene, o), inj = this.injuryBreakdown(o, a, night), inf = this.infectionBreakdown(a, night, o);
      const harm = (o.harm || {}).health || 0;
      const sick = this.infection != null && !this.infection.treated;
      return { a, p_injury: inj.p, exp_damage: inj.p * o.damage + harm, p_infection: inf.p, hours: a.hours - a.travel_hours_saved,
        food: o.food || 0, water: o.water || 0, heal: o.heal || 0, fuel: a.fuel_gal, cure: sick ? this.cureChance(o) : 0 };
    }
    cureChance(o) {
      const x = o.x || {};
      if (o.treat || x.woundcure) return this.p.treatment_success;
      return (x.woundcare || 0) / 100;
    }

    condition(cond) {
      const p = this.p;
      if (cond === "low_fuel") return this.vehicle && this.fuel < p.low_fuel_gal;
      if (cond === "infected_symptoms") return !!(this.infection && (this.infection.warned || this.infection.known) && !this.infection.treated);
      if (cond === "behind") return this.hoursBehind() > p.behind_hours;
      if (cond === "low_health") return this.health < p.low_health;
      return false;
    }
    // v15: in the player demo, a choice that would give a medkit or medicine gives none, so the cliffhanger holds
    noMedOption(o, scene) {
      const a = o.attrs || {}, x = o.x || {}, MED = (f) => this.B.cure_flags.includes(f) || /^MED/.test(f);
      const items = x.items || [], flags = optionFlags(o);
      const gives = a.medicine || o.medicine_chance || /"items":\[[^\]]*"(medkit|medicine)"/.test(JSON.stringify(x)) || flags.some(MED);
      if (!gives) return o;
      const n = Object.assign({}, o, { attrs: Object.assign({}, a, { medicine: false }), medicine_chance: 0,
        sets_flag: o.sets_flag && MED(o.sets_flag) ? null : o.sets_flag, sets_flags: (o.sets_flags || []).filter((f) => !MED(f)) });
      if (o.x) n.x = Object.assign({}, x, { items: items.filter((i) => i !== "medkit" && i !== "medicine") });
      const usesOwn = /\b(your|the) first-aid kit\b|\bpills? in your\b/i.test(o.text || "") && !/\b(take|grab|find|check|search|raid)\b/i.test(o.text || "");
      const isCallback = (this.city.callbacks || []).some((c) => c.id === (scene && scene.id));
      if (!usesOwn && !isCallback) { n.note = "Someone got here first. The medical supplies are already gone."; n.heal = 0; }
      return n;
    }
    visibleOptions(scene) {
      const out = [];
      for (const o of scene.options) {
        if (o.unlock_flag && !this.flags.includes(o.unlock_flag)) continue;
        if (o.condition && !this.condition(o.condition)) continue;
        if (o.requires_flag && !this.flags.includes(o.requires_flag)) {
          const alt = Object.assign({}, o.alt, { letter: o.letter, sets_flag: null, sets_flags: null, minigame: null, _alt: true });
          if (alt.injury_chance == null) alt.injury_chance = o.injury_chance;
          if (alt.damage == null) alt.damage = o.damage;
          if (alt.rating == null) alt.rating = o.rating;
          out.push(alt);
        } else out.push(o);
      }
      if (this.noMeds) return out.map((o) => this.noMedOption(o, scene));   // v15: the player demo never hands out a medkit
      return this.R ? this.v6Options(scene, out) : out;
    }
    v6Options(scene, out) {
      const R = this.R, res = [];
      for (let o of out) {
        if (this.isSiphon(o)) {
          if (this.siphons >= R.siphon_max) continue;
          else if (this.lastSiphon === this.history.length - 1) o = Object.assign({}, o, { disabled: "You siphoned on your last choice. Try something else this time." });
        }
        if ((o.x || {}).woundcure && !this.B.cure_flags.some((f) => this.flags.includes(f))) o = Object.assign({}, o, { disabled: "You don't have medicine. A pharmacy, clinic or first-aid kit can get you some." });
        if (((o.x || {}).items || []).includes("-1") && !this.items.length) o = Object.assign({}, o, { disabled: "You have nothing to give." });   // v9
        res.push(o);
      }
      const stat = (this.SL.premise || {})[scene.id];
      if (stat) {
        const have = { fuel: this.fuel / this.tankNow(), food: this.food / this.p.max_food, water: this.water / this.p.max_water }[stat];
        if (have >= R.stat_ok_share) {
          const txt = { fuel: "Your tank is fine. Skip this and drive on", food: "You have plenty of food. Keep moving", water: "You have plenty of water. Keep moving" }[stat];
          res.push(this.plainOption(String.fromCharCode(65 + res.length), txt, "BEST", `You checked your ${stat}: +${gfmt(R.stat_bonus)} bonus points`, { bonus: R.stat_bonus }));
        }
      }
      if (scene.kind === "route" && scene.skip_to != null) {
        const t = scene.skip_to;
        res.push(this.plainOption(String.fromCharCode(65 + res.length), `Drive all night past ${this.stopInfo(scene.from + 1).short || "the next stop"} to ${this.stopInfo(t).short || "the one after"}`,
          "RISKY", "Skip a checkpoint · crash chance doubles · no rest", { skip: true, crash: 2 }));
      }
      return res;
    }
    plainOption(letter, text, rating, note, x) {
      return { letter, text, rating, note, food: 0, water: 0, heal: 0, injury_chance: 0, damage: 0, x,
        attrs: { activity: "travel", hours: 0, exposure: "low", setting: "vehicle", fuel_gal: 0, vehicle: "", miles_bonus: 0, travel_hours_saved: 0, denied_entry: false, medicine: false, evidence: "v6 rule" } };
    }
    async ask(ui, scene, kind) {
      if (this.R && kind !== "wound" && this.woundDue > 0 && this.infection && !this.infection.treated && !this.ending) {
        await this.woundCheck(ui);
        if (this.ending) return scene.options[0];
      }
      const options = this.visibleOptions(scene);
      const letter = await ui.choose(this, scene, options, kind);
      const o = options.find((x) => x.letter === letter);
      const result = this.resolve(scene, o, kind);
      this.history.push([scene.id, o.letter, o.rating]);
      await ui.outcome(this, scene, o, result);
      if (o.minigame) this.storyGame = o.minigame;   // the story moment picks the next dice-roll mini game
      // Every multiple-choice answer counts (main, event, callback, detour): a mini game follows every second one.
      if (!this.R || kind === "main" || kind === "local") this.recent.push(o.weather_rating || o.rating);
      if (this.recent.length >= 2 && !this.ending) {
        if (this.R && this.R.one_game_a_day && this.gameDay === this.day()) this.recent = this.recent.slice(-2);   // v13: one mini game a day, so days feel predictable
        else { if (this.R) this.gameDay = this.day(); await this.pairRoll(ui); }
      }
      return o;
    }
    async woundCheck(ui) {   // v7: after a scratch from the infected, a chance to treat it within the next 3 turns
      const o = await this.ask(ui, this.SL.pools["WD-01"], "wound");
      this.woundDue = this.infection && this.infection.treated ? 0 : this.woundDue - 1;   // v10: a failed try keeps the turns you have left
    }
    resolve(scene, o, kind) {
      const p = this.p;
      this.msgs = [];
      this.outdoors = false;
      const a = this.optionAttrs(scene, o);
      const night = kind === "main" ? scene.time === "Night" : this.isNight();
      const inj = this.injuryBreakdown(o, a, night), inf = this.infectionBreakdown(a, night, o);
      const rInj = this.rng.get("injury").random(), rInf = this.rng.get("infection").random();
      const result = { injury: inj, infection: inf, attrs: a, hurt: false, infected: false, roll_injury: rInj, roll_infection: rInf, hour_before: this.hour,
        before: { health: this.health, food: this.food, water: this.water, fuel: this.fuel, miles: this.miles, li: this.ledger.length } };
      if (this.flags.includes("NEXT_SHELTER_CONTACT") && a.activity === "shelter") this.flags.splice(this.flags.indexOf("NEXT_SHELTER_CONTACT"), 1);
      if (this.flags.includes("ALERTED")) {
        this.flags.splice(this.flags.indexOf("ALERTED"), 1);
        this.msgs.push({ kind: "bad", text: `The noise from earlier drew them closer (exposure was ${a.exposure}).` });
      }
      if (rInj < inj.p) {
        result.hurt = true; this.injuries += 1;
        this.hurt(o.damage * (this.R && this.R.damage_mult != null ? this.R.damage_mult : 1) * (this.R && this.hard && this.R.hard_damage ? this.R.hard_damage : 1), `injury (${scene.id})`, this.injuryWhy(a, o.text));
      }
      if (rInf < inf.p && !this.noInfect && (!this.infection || this.infection.treated)) {   // v25.2: the player demo saves its only scratch for the cliffhanger   // v18: a treated wound doesn't protect you from the next one
        result.infected = true;
        const wk = this.rng.get("wound_type").random() < (p.bite_share != null ? p.bite_share : 0.4) ? "bite" : "scratch";
        result.wound = wk;
        this.infection = { at: this.hour, warned: false, treated: false, known: true, kind: wk };
        this.infections += 1;
        this.events.push({ hour: this.hour, type: "infected", scene: scene.id });
        if (this.R) this.woundDue = wk === "bite" && p.bite_wound_turns != null ? p.bite_wound_turns : (this.R.wound_turns != null ? this.R.wound_turns : 3);   // v22: a bite gives fewer turns
        if (wk === "bite" && p.bite_damage) this.change("the bite", -p.bite_damage, 0, 0, 0);   // v22: a bite also hurts right away
        this.msgs.push({ kind: "bad", infection: true, text: `${this.infection.kind === "bite" ? "One of the infected bit you during this." : "One of the infected scratched you during this."} You are infected: without treatment you will turn in about ${fmtG(this.p.incubation_hours_player)} hours. Treatment works 90% of the time: medicine, a medic or clinic, or the safe-zone screening.` });
        this.tryTreatment("the medicine in your pack");
      }
      if (o.harm && !this.ending) this.hurt(o.harm.health, `cost (${scene.id})`, o.harm.reason);
      const gains = { health: o.heal || 0, food: o.food || 0, water: o.water || 0 };
      let fuel = a.fuel_gal;
      if (this.R && a.activity === "scavenge" && !scene.id.startsWith("FB-")) {
        const sf = this.supplyFactor();
        if (gains.food > 0) gains.food = gains.food * sf;
        if (gains.water > 0) gains.water = gains.water * sf;
        if (fuel > 0 && fuel < this.tankNow()) fuel = fuel * sf;
      }
      if (fuel >= this.tankNow()) fuel = this.tankNow() - this.fuel;
      if (gains.health || gains.food || gains.water || fuel) {
        this.change(`supplies (${scene.id})`, gains.health, gains.food, gains.water, fuel);
        let txt = Object.entries(gains).filter(([, v]) => v).map(([k, v]) => `${signed(v)} ${k}`).join(", ");
        if (fuel) txt = (txt ? txt + ", " : "") + `${fuel >= 0 ? "+" : ""}${fuel.toFixed(1)} gal fuel`;
        this.msgs.push({ kind: Math.min(gains.health, gains.food, gains.water, fuel) >= 0 ? "good" : "bad", text: txt });
      }
      if (a.vehicle === "lost" && this.vehicle) {
        this.vehicle = false;
        this.msgs.push({ kind: "bad", text: "You no longer have a vehicle." });
      } else if (a.vehicle === "gained") {
        if (!this.vehicle) this.msgs.push({ kind: "good", text: "You have a vehicle again." });
        this.vehicle = true;
        if (this.fuel < p.found_vehicle_min_fuel) this.change("found vehicle's tank", 0, 0, 0, p.found_vehicle_min_fuel - this.fuel);
      }
      if (a.miles_bonus > 0) {
        const gain = Math.min(a.miles_bonus, this.totalMi - this.miles);
        this.miles += gain;
        this.msgs.push({ kind: "good", text: `You cover ${gain.toFixed(0)} extra miles.` });
      }
      if (a.travel_hours_saved > 0) this.savedHours += a.travel_hours_saved;
      if (a.medicine && !this.flags.includes("MED_KIT")) {
        this.flags.push("MED_KIT");
        this.msgs.push({ kind: "good", text: "You now carry medicine (cures an infection before onset, 90%)." });
      }
      if (o.medicine_chance) {
        if (this.rng.get("medicine").random() < o.medicine_chance && !this.flags.includes("MED_KIT")) {
          this.flags.push("MED_KIT");
          this.msgs.push({ kind: "good", text: "You find medicine in the next town." });
        } else this.msgs.push({ kind: "bad", text: "No medicine to be found." });
      }
      if (o.treat) {
        if (this.infection && !this.infection.treated) this.treat("the medics' treatment");
        else this.msgs.push({ kind: "good", text: "The medics check you over: no infection." });
      }
      for (const flag of o.clears_flags || []) if (this.flags.includes(flag)) this.flags.splice(this.flags.indexOf(flag), 1);
      for (const flag of optionFlags(o)) {
        if (!this.flags.includes(flag)) {
          this.flags.push(flag);
          for (const cb of this.city.callbacks)
            if (cb.trigger_flag === flag && !this.playedCallbacks.includes(cb.id)) this.pending.push([cb.delay, cb]);
        }
      }
      const g = o.gate;
      if (g) {
        this.quarantineHours = g.quarantine_h || 0;
        if (g.needs_fuel) this.msgs.push(a.fuel_gal < 0 ? { kind: "good", text: "The captain takes your fuel." } : { kind: "bad", text: `Not enough fuel (${this.fuel.toFixed(1)} gal): you wait for the morning boat.` });
      }
      if (this.infection && this.infection.warned && !this.infection.treated) this.tryTreatment("the medicine you just found");
      if (a.denied_entry && scene.id === this.city.scenarios[this.city.scenarios.length - 1].id) this.end("DENIED", o.note);
      let extraH = 0;
      if (this.R) {
        if (this.isSiphon(o)) { this.siphons += 1; this.lastSiphon = this.history.length; }
        extraH = this.applyX(o.x || {}, scene);
        if ((o.x || {}).crash > 1) this.crashWhy = o.x.crash_why || o.text;
        const V = this.SL ? this.SL.vehicles : null, vk = V ? V.options[`${scene.id}:${o.letter}`] : null;
        if (vk && this.vehicle) this.switchVehicle(vk);
      }
      this.outdoors = this.outdoors || a.setting === "open";
      this.advance(a.hours + extraH, `time (${scene.id})`);
      this.outdoors = false;
      result.msgs = this.msgs; result.hour_after = this.hour;
      this.events.push({ hour: this.hour, type: "choice", scene: scene.id, rating: o.rating, p_injury: inj.p, p_infection: inf.p, hurt: result.hurt, infected: result.infected, health: this.health });
      return result;
    }

    // ---- v6 effects
    carChange(d) {
      if (this.R && this.R.car_off) return;   // v8: no car condition in play
      this.car = clamp(this.car + d, 0, 100);
      if (this.car <= 0 && this.vehicle) { this.vehicle = false; this.msgs.push({ kind: "bad", text: "The car is wrecked. You're on foot." }); }
    }
    addItem(it) {
      const R = this.R;
      if (it === "random") { const pool = this.noMeds ? ["coat", "map", "fuelcan"] : ["coat", "medkit", "map", "fuelcan"]; it = pool[Math.floor(this.rng.get("story_item").random() * pool.length)]; }
      if (this.noMeds && (it === "medkit" || it === "medicine")) return;   // v15: the player demo never hands out medicine (random outcomes included)
      if (it === "-1") { if (this.items.length) { const lost = this.items.pop(); this.msgs.push({ kind: "bad", text: `You lost your ${lost}.` }); } return; }
      if (it === "medkit") {   // v9: a first-aid kit also holds medicine for one scratch
        this.change("medkit", R.medkit_heal);
        if (R.medkit_medicine && !this.flags.includes("MED_KIT")) { this.flags.push("MED_KIT"); this.msgs.push({ kind: "good", text: `First-aid kit: +${gfmt(R.medkit_heal)} health, and it has medicine for one scratch or bite.` }); }
        else this.msgs.push({ kind: "good", text: `First-aid kit: +${gfmt(R.medkit_heal)} health.` });
      }
      else if (it === "fuelcan") { this.change("fuel can", 0, 0, 0, R.fuelcan_gal); this.msgs.push({ kind: "good", text: `Fuel can: +${gfmt(R.fuelcan_gal)} gal.` }); }
      else if (it === "medicine") { if (!this.flags.includes("MED_KIT")) this.flags.push("MED_KIT"); this.msgs.push({ kind: "good", text: "You now carry medicine (cures an infection before onset, 90%)." }); }
      else if (!this.items.includes(it)) {
        this.items.push(it);
        this.msgs.push({ kind: "good", text: { coat: "You have a warm coat: no more cold damage outdoors.", map: "You have a map: you can see the outbreak two stops ahead.", carfix: "Car fixed: it uses 10% less fuel now." }[it] || `You got: ${it}.` });
      }
    }
    applyX(x, scene) {
      const R = this.R;
      let extra = 0;
      if (x.bonus > 0) { this.bonus += x.bonus; this.msgs.push({ kind: x.bonus > 0 ? "good" : "bad", text: `${x.bonus > 0 ? "+" : ""}${gfmt(x.bonus)} bonus points` }); }
      for (const it of x.items || []) this.addItem(it);
      if (x.comp) {
        this.companions += Math.floor(x.comp); this.msgs.push({ kind: "", text: `${x.comp === 1 ? "Someone rides" : Math.floor(x.comp) + " people ride"} with you. Food and water go faster until you part ways.` });
        const perks = R.perks || ["none"];
        this.perk = perks[Math.floor(this.rng.get("perk").random() * perks.length)];
        this.perksSeen.push(this.perk);
        this.msgs.push({ kind: this.perk !== "none" ? "good" : "", text: PERK_TEXT[this.perk] });
        if (this.perk === "lookout") this.leg.danger *= 0.8;
      }
      if (x.stay) this.compStay = true;
      if (x.part && this.companions) { this.companions = 0; this.compStay = false; this.perk = null; this.msgs.push({ kind: "", text: "You and your passenger part ways." }); }
      if (x.reveal) {
        if (this.infection && !this.infection.treated) { this.infection.warned = true; this.woundDue = Math.max(this.woundDue, 1); this.msgs.push({ kind: "bad", text: "It's a bite. Treat it soon." }); }
        else this.msgs.push({ kind: "good", text: "It's just a cut from broken glass." });
      }
      if (x.woundcure && !this.tryTreatment("your medicine")) this.msgs.push({ kind: "bad", text: "You have no medicine." });
      if (x.woundcare && this.infection && !this.infection.treated) {
        const wc = (this.p.woundcare_mult != null ? this.p.woundcare_mult : 1) * (this.infection.kind === "bite" && this.p.bite_treatment_success != null ? this.p.bite_treatment_success / this.p.treatment_success : 1);   // v22: field care works less often, and less on a bite
        if (this.p.treat_water) this.change(`cleaning the ${this.wword()}`, 0, 0, -this.p.treat_water, 0);
        if (this.p.treat_hours) this.hour += this.p.treat_hours;
        const ok = this.rng.get("treat").random() < x.woundcare / 100 * wc;
        this.events.push({ hour: this.hour, type: "treatment", ok });
        const pharm = x.woundcare >= 70;
        if (ok) { this.infection.treated = true; this.msgs.push({ kind: "good", treat: "ok", text: pharm ? `You found a first-aid kit at a pharmacy and treated the ${this.wword()}. The infection didn't take hold.` : "The alcohol burned, but it worked. You treated the scratch and the infection didn't take hold." }); }
        else this.msgs.push({ kind: "bad", treat: "fail", text: pharm ? `You couldn't find any medicine. The ${this.wword()} is getting worse.` : `The alcohol didn't clean it out. The ${this.wword()} is getting worse.` });
      }
      for (const k of ["danger", "surprise", "crash", "infx", "injx"]) if (x[k]) this.leg[k] *= x[k];
      if (x.legfuel) this.leg.fuel *= x.legfuel;
      if (x.townfind) this.leg.townfind *= x.townfind;
      if ("fatigue" in x) this.fatigue = x.fatigue === 0 ? 0 : clamp(this.fatigue + x.fatigue, 0, 100);
      if (x.rest) { this.fatigue = 0; this.wet = false; }
      if (x.wet) { this.wet = true; this.msgs.push({ kind: "bad", text: "Your clothes are wet: the cold hurts more until you dry off." }); }
      if (x.dry) this.wet = false;
      if (x.car) this.carChange(x.car);
      if (x.newcar) { this.vehicle = true; this.car = x.newcar[0]; if (this.fuel < x.newcar[1]) this.change("new car's tank", 0, 0, 0, x.newcar[1] - this.fuel);   /* v20: logged */ this.msgs.push({ kind: "good", text: "You have a different car now." }); }
      if (x.noise && !this.flags.includes("ALERTED")) this.flags.push("ALERTED");
      if (x.foodpct) this.change(`trade (${scene.id})`, 0, this.food * x.foodpct / 100);
      if (x.treat) {
        if (this.infection && !this.infection.treated) { this.treat("the medics at the gate"); this.quarantineHours = Math.max(this.quarantineHours, 24); }
        else this.msgs.push({ kind: "good", text: "The medics check you over: no infection." });
      }
      if (x.deny && this.infection && !this.infection.treated) {
        if (this.rng.get("gate_deny").random() < x.deny / 100) this.end("DENIED", `the guards found the ${this.wword()} you hid`);
      }
      if (x.vouch) this.vouched = true;
      if (x.screening) {
        const d = Math.min(this.day(), R.screening_h.length) - 1;
        let h = R.screening_h[d];
        if (x.vouchfast && this.vouched) h = Math.max(0, h - R.vouch_hours);
        extra += h;
        this.msgs.push({ kind: "", text: `Screening takes ${gfmt(h)} h.` });
      }
      if (x.talk) {
        if (this.bonus >= R.talk_bonus) { this.talked = true; this.msgs.push({ kind: "good", text: "A guard recognizes the name of someone you helped. The gate opens." }); }
        else { extra += 8; this.outdoors = true; this.msgs.push({ kind: "bad", text: "Nobody vouches for you. You wait outside until morning." }); }
      }
      if (x.ride) this.ridePending = true;
      for (const key of ["chance", "chance2"]) {
        const ch = x[key];
        if (ch && !this.ending) {
          const branch = this.rng.get("story_chance").random() < ch.p ? ch.a : ch.b;
          extra += this.applyBranch(branch, scene);
        }
      }
      return extra;
    }
    applyBranch(b, scene) {
      let extra = b.h || 0;
      if (b.harm && !this.ending) this.hurt(b.harm, `cost (${scene.id})`, scene.title.toLowerCase());
      if (b.heal) { this.change(`supplies (${scene.id})`, b.heal); this.msgs.push({ kind: "good", text: `+${gfmt(b.heal)} health` }); }
      if (b.food || b.water || b.fuel) {
        this.change(`supplies (${scene.id})`, 0, b.food || 0, b.water || 0, b.fuel || 0);
        this.msgs.push({ kind: Math.min(b.food || 0, b.water || 0, b.fuel || 0) >= 0 ? "good" : "bad", text: ["food", "water", "fuel"].filter((k) => b[k]).map((k) => `${b[k] > 0 ? "+" : ""}${gfmt(b[k])} ${k}`).join(", ") });
      }
      if (b.inj && this.rng.get("story_injury").random() < b.inj[0]) { this.injuries += 1; this.hurt(b.inj[1], `injury (${scene.id})`, this.injuryWhy(null, scene.title)); }
      if (b.lose_car && this.vehicle) { this.vehicle = false; this.msgs.push({ kind: "bad", text: "You lost the car." }); }
      const rest = {}; let any = false;
      for (const [k, v] of Object.entries(b)) if (!["h", "food", "water", "fuel", "inj", "lose_car", "harm", "heal"].includes(k)) { rest[k] = v; any = true; }
      if (any) extra += this.applyX(rest, scene);
      if (extra) this.msgs.push({ kind: extra > 0 ? "bad" : "good", text: `${extra > 0 ? "+" : ""}${gfmt(extra)} h` });
      return extra;
    }
    // ---- v6 story beats
    storyScene(sid) { return this.SL && this.SL.pools ? this.SL.pools[sid] || null : null; }
    async askStory(ui, sid, kind) {
      const sc = this.storyScene(sid);
      if (!sc || this.ending) return null;
      this.usedStory.push(sid);
      return await this.ask(ui, sc, kind);
    }
    async arriveAtStop(ui, k, first = false) {   // v7: news, the passenger's goodbye (and perk), then this stop's own scene
      if (!this.R || this.ending) return;
      if (!first) {
        if (this.companions && !this.routeDone.includes("P")) {
          this.routeDone.push("P");
          await this.askStory(ui, this.routeSL.route.P, "companion");
          if (this.ending) return;
        }
        if (this.companions && !this.compStay) await this.sayGoodbye(ui);
        this.compStay = false;
        this.leg = this.newLeg();
      }
      const msgs = [{ kind: "news", text: "News: " + this.newsLine(k) }];
      if (this.items.includes("map")) for (const kk of [k + 1, k + 2]) if (kk < this.stops.length) msgs.push({ kind: "news", text: "Map, ahead: " + this.newsLine(kk) });
      for (const [day, line] of this.SL.gate_news || []) if (day === this.day()) msgs.push({ kind: "news", text: line });
      await ui.message(this, "Arriving: " + this.stops[k].label, msgs);
      await this.dueRouteScenes(ui, k);
      if (this.ending) return;
      const info = this.stopInfo(k);
      let sid = info.local;
      if (info.local2 && this.rng.get("stop_pick").random() < 0.5) sid = info.local2;   // v8: one of two scenes, by roll
      const lastDay = this.R.short_last_day && k === this.stops.length - 2;   // v13: the last day is just the checkpoint and the gate
      if (sid && !this.usedStory.includes(sid) && !lastDay) await this.askStory(ui, sid, "local");
      await this.rescueCheck(ui);
    }
    async rescueCheck(ui) {   // v8: out of food or water? an emergency scene to restock
      const R = this.R;
      for (const kind of ["food", "water"]) {
        if (this.ending || R.rescue_below == null) return;
        if (this[kind] < R.rescue_below) {
          const ids = this.SL.rescue[kind], n = this.rescueN[kind] || 0;
          this.rescueN[kind] = n + 1;
          await this.ask(ui, this.SL.pools[ids[n % ids.length]], "rescue");
        }
      }
    }
    async sayGoodbye(ui) {
      const perk = this.perk;
      this.msgs = [];
      if (perk === "mechanic") { const got = this.change("passenger (mechanic)", 0, 0, 0, 4)[3]; this.msgs.push({ kind: "good", text: `Before leaving, the mechanic tops off your tank from a spare can: +${got.toFixed(1)} gallons.` }); }
      else if (perk === "nurse") { this.change("passenger (nurse)", 10); this.msgs.push({ kind: "good", text: "The nurse cleaned and bandaged your cuts: +10 health." }); }
      else if (perk === "forager") { this.change("passenger (forager)", 0, 6, 6); this.msgs.push({ kind: "good", text: "Your passenger leaves you what they found: +6 food, +6 water." }); }
      this.msgs.push({ kind: "", text: "Your passengers thank you and go their own way." });
      this.companions = 0; this.perk = null;
      await ui.message(this, "Arrived", this.msgs);
    }
    async dueRouteScenes(ui, k) {   // v7: this route's callback, fatigue and car scenes, once each
      const rs = this.routeSL.route, cb = this.SL.pools[rs.CB];
      if (!this.routeDone.includes("CB") && cb.after.at === this.stopInfo(k).short) await this.playCallback(ui, cb);
      if (rs.F && this.fatigue > this.R.fatigue_crash_at && !this.routeDone.includes("F") && !this.ending) { this.routeDone.push("F"); await this.askStory(ui, rs.F, "fatigue"); }
      if (rs.C && this.vehicle && this.car < this.R.car_low && !this.routeDone.includes("C") && !this.ending) { this.routeDone.push("C"); await this.askStory(ui, rs.C, "car"); }
    }
    async playCallback(ui, cb) {
      let af = cb.after;
      const trig = af.triggers || [af];
      let hit = null;
      for (const h of this.history) {   // v8: any of 2-3 earlier choices can earn it; the first one counts
        const t = trig.find((t) => h[0] === t.scene && t.letters.includes(h[1]));
        if (t) { hit = h; af = t; break; }
      }
      this.routeDone.push("CB");
      if (!hit || this.ending) return;
      const when = this.events.find((e) => e.type === "choice" && e.scene === af.scene);
      const day = Math.floor((((when || {}).hour || 0) + 8) / 24) + 1;
      const place = (this.SL.pools[af.scene] || {}).stop || "";
      this.callbackBecause = `Because you ${af.phrase} in ${place} on Day ${day}…`;
      const sc = Object.assign({}, cb, { because: this.callbackBecause });
      this.usedStory.push(cb.id);
      await this.ask(ui, sc, "callback");
    }
    async stopScenes(ui, k) {   // v7: the side-mission pickup, after the day's scenes
      if (!this.R) return;
      if (this.mission && this.missionState == null && k === this.missionK && !this.ending) await this.offerMission(ui);
    }
    async offerMission(ui) {
      const m = this.mission, b = m.bonus;
      const sc = { id: m.id, title: "Side mission: " + m.name, text: `${m.goal} ${m.catch}`, kind: "mission",
        options: [this.plainOption("A", "Take it on", "OKAY", `+${b} points at the safe zone · mission badge`, {}),
          this.plainOption("B", "Not this trip", "OKAY", "No mission", {}),
          this.plainOption("C", "Take it, but ask for supplies up front", "OKAY", `+5 food, +5 water now · +${Math.floor(b * 0.6)} points at the safe zone`, {}),
          this.plainOption("D", "Point them to someone else", "OKAY", "+20 points now", { bonus: 20 })] };
      sc.options[2].food = 5; sc.options[2].water = 5;
      if (m.pickup_hours) for (const j of [0, 2]) sc.options[j].attrs = Object.assign({}, sc.options[j].attrs, { hours: m.pickup_hours });
      const o = await this.ask(ui, sc, "mission");
      this.missionState = o.letter === "A" || o.letter === "C" ? "carrying" : "declined";
      if (o.letter === "C") this.mission = Object.assign({}, m, { bonus: Math.floor(b * 0.6) });
    }
    async routeChoice(ui, i, k) {
      const leg = this.routeSL.legs[String(k)];
      if (!leg || this.ending) return;
      if (!this.riskyLeg(k)) {   // v8: an easy stretch, so you just drive on
        await ui.message(this, "On the road", [{ kind: "", text: `The road to ${this.stops[k + 1].label} looks clear. You drive on.` }]);
        return;
      }
      const sc = Object.assign({}, leg), t = k + 2;
      if (t <= this.stops.length - 1 && this.vehicle) {
        const need = (this.stops[t].cum_mi - this.miles) / this.mpgNow() * this.fuelMult();
        if (this.fuel >= need) sc.skip_to = t;
      }
      const o = await this.ask(ui, sc, "route");
      this.forks[leg.id] = o.letter;
      if (this.ending) return;
      let dest = k + 1;
      if ((o.x || {}).skip) {
        dest = t;
        const j = 2 * t < this.nScenes - 1 ? 2 * t : this.nScenes - 1;
        this.skipSet = []; for (let q = i + 1; q < j; q++) this.skipSet.push(q);
        this.noWait = true; this.msgs = [];
        await ui.message(this, "Driving through", [{ kind: "", text: `You'll drive straight through to ${this.stops[t].label}. No stops tonight.` }]);
      }
    }
    fillSpare(need) { if (this.fuel < need) this.spare = need - this.fuel + 1; }   // v13: a stretch longer than one tank: fill spare cans too
    pickFallback(kind) {   // v11: several scenes per kind, used in turn so they don't repeat
      const pool = this.R && this.fallbacks.pools ? this.fallbacks.pools[kind] : null;
      if (!pool || !pool.length) return this.fallbacks[kind];
      const n = this.fbN[kind] || 0; this.fbN[kind] = n + 1; return pool[n % pool.length];
    }
    async fuelPlan(ui, i, target) {   // v11: never two fuel emergencies in a row, and a warning when the tank won't reach
      const R = this.R;
      if (!R || !R.fuel_warn || !this.vehicle || this.fuel <= 1e-9 || this.ending) return;
      const need = (target.mi - this.miles) / this.mpgNow() * this.fuelMult();
      if (this.fuel >= need) return;
      const here = this.stops[this.place.a], name = here.short || here.label;
      if (this.fuelOutLeg === i - 1) {
        this.msgs = []; this.change("fuel found in town", 0, 0, 0, need - this.fuel + 1);
        await ui.message(this, "Fuel", [{ kind: "good", text: `A station in ${name} still has gas. You fill up enough to reach the next stop.` }]);
        return;
      }
      if (i - this.warnPlace < (this.p.fuel_scene_gap != null ? this.p.fuel_scene_gap : 2)) {   // warned recently: just stop for gas (v20: the gap is a parameter)
        this.msgs = []; this.change("fuel found in town", 0, 0, 0, need + (this.p.auto_fill_margin_gal != null ? this.p.auto_fill_margin_gal : 1.5) - this.fuel); this.fillSpare(need);   // v20: just enough to reach the next stop
        this.advance(0.5, "gas stop");
        await ui.message(this, "Fuel", [{ kind: "", text: `Your tank won't reach the next stop, so you stop for gas in ${name} and get just enough to make it (30 min).` }].concat(this.msgs));
        return;
      }
      if (this.fallbacks.low_fuel) {
        this.warnPlace = i;
        const miles = this.fuel * this.mpgNow() / this.fuelMult();
        const sc = Object.assign({}, this.pickFallback("low_fuel"), { because: `Your tank will only get you about ${miles.toFixed(0)} of the ${(target.mi - this.miles).toFixed(0)} miles to the next stop.` });
        const fo = await this.ask(ui, sc, "fallback");
        const need2 = (target.mi - this.miles) / this.mpgNow() * this.fuelMult();
        if (((fo.attrs || {}).fuel_gal || 0) > 0 && this.vehicle && this.fuel < need2 && !this.ending) { this.change("fuel found in town", 0, 0, 0, Math.max(need2 + 1, this.tankNow() * 0.9) - this.fuel); this.fillSpare(need2); }   // stopping for gas fills you up
      }
    }
    riskyLeg(k) {   // v8: forks only on risky stretches
      const R = this.R;
      if (R.fork_danger == null || k + 1 >= this.stops.length) return true;
      const nxt = this.stopInfo(k + 1), miles = this.stops[k + 1].cum_mi - this.stops[k].cum_mi;
      const I = this.local(this.stopPlace(k + 1))[2];
      const risky = I >= R.fork_danger || nxt.cold === "Bitter" || !!nxt.mountain || miles >= R.fork_miles;
      if (risky && R.fork_max != null) { if (this.forksShown >= R.fork_max) return false; this.forksShown += 1; }   // v10: about two forks per trip
      return risky;
    }
    async gate(ui) {   // v7: this route's callback (if earned) and its gate scene; someone who vouched saves 2 h
      if (!this.R || this.ending) return;
      this.arrivalHour = this.hour;
      const rs = this.routeSL.route, cb = this.SL.pools[rs.CB];
      let cbPlayed = false;
      if (!this.routeDone.includes("CB") && cb.after.at === "gate") { await this.playCallback(ui, cb); cbPlayed = true; }
      if (this.ending) return;
      if (cbPlayed && this.R.short_last_day) return;   // v13: the callback takes the checkpoint's place, so the last day has at most 2 scenes
      const sc = Object.assign({}, this.SL.pools[rs.G]);
      if (this.vouched) sc.options = sc.options.map((o) => Object.assign({}, o, { attrs: Object.assign({}, o.attrs, { hours: Math.max(0, o.attrs.hours - this.R.vouch_hours) }), note: o.note + " (2 h faster: someone vouched for you)" }));
      this.usedStory.push(sc.id);
      await this.ask(ui, sc, "gate");
    }

    speedMph(place, night) {
      const p = this.p, [temp, snow] = this.weather(place);
      let slow = 1 + p.cold_speed_slope * Math.max(0, 32 - temp);
      if (snow != null) slow += p.snow_speed_slope * snow;
      return p.base_speed_mph / slow * (night ? p.night_speed_factor : 1);
    }
    async travelTo(ui, i) {
      const p = this.p, target = this.places[i], nightLeg = i % 2 === 0;
      let used = 0;
      await this.fuelPlan(ui, i, target);
      while (this.miles < target.mi - 1e-6 && !this.ending) {
        const dist = target.mi - this.miles;
        if (this.ridePending) {     // v6: carried to the next stop by someone else
          this.ridePending = false;
          const rideH = dist / 40;
          this.miles = target.mi;
          this.events.push({ hour: this.hour, type: "ride", miles: dist, hours: rideH });
          this.msgs = [{ kind: "good", text: `You ride ${dist.toFixed(0)} miles in ${rideH.toFixed(1)} h.` }];
          this.advance(rideH, "riding");
          await ui.message(this, "On the road", this.msgs);
          continue;
        }
        if (this.vehicle && this.fuel <= 1e-9 && this.spare > 1e-9) {   // v13: the spare cans you filled for a stretch longer than one tank
          const add = this.spare; this.spare = 0; this.change("spare fuel cans", 0, 0, 0, add);
          await ui.message(this, "On the road", [{ kind: "", text: `You pour in the spare gas cans you filled at the last stop (+${add.toFixed(1)} gal).` }]);
          continue;
        }
        if (!this.vehicle || this.fuel <= 1e-9) {
          if (used >= p.max_fallbacks_per_leg) { this.end("STRANDED", `${dist.toFixed(0)} miles short of the next stop`); return; }
          used += 1;
          let kind = !this.vehicle ? "no_vehicle" : "out_of_fuel";
          if (kind === "out_of_fuel") {
            this.fuelOuts += 1;
            if (this.fuelOuts >= 3 && this.fallbacks.stuck) { kind = "stuck"; this.fuelOuts = 0; }
            else if (this.R && this.siphons >= this.R.siphon_max && this.fallbacks.dry) kind = "dry";   // v7: no siphoning left
          }
          if (kind === "out_of_fuel" || kind === "stuck" || kind === "dry") this.fuelOutLeg = i;
          const fo = await this.ask(ui, this.pickFallback(kind), "fallback");
          if (this.ending) return;
          if (fo.attrs && fo.attrs.ride_mph) {          // hitchhike / evacuation bus: carried to the next stop
            const rideMi = target.mi - this.miles, rideH = rideMi / fo.attrs.ride_mph;
            this.miles = target.mi;
            this.events.push({ hour: this.hour, type: "ride", miles: rideMi, hours: rideH });
            this.msgs = [{ kind: "good", text: `You ride ${rideMi.toFixed(0)} miles to the next stop in ${rideH.toFixed(1)} h.` }];
            this.advance(rideH, "riding");
            await ui.message(this, "On the road", this.msgs);
          }
          continue;
        }
        const mph = this.speedMph(target, nightLeg);
        const fm = this.fuelMult();
        const driveMi = Math.min(dist, this.fuel * this.mpgNow() / fm);
        let hours = driveMi / mph;
        const credit = Math.min(this.savedHours, hours * 0.5);
        this.savedHours -= credit; hours -= credit;
        const wm = 1 + p.cold_speed_slope * Math.max(0, 32 - this.weather(target)[0]);
        const VR = this.R && this.SL && this.SL.vehicles ? this.SL.vehicles.rules : null;
        let rate = p.road_risk_per_hour;
        if (VR) { const snow = this.weather(target)[1] || 0; rate = VR.road_risk_per_hour * (1 + VR.snow_crash_slope * snow) * ((this.vehProfile() || {}).awd ? VR.awd_crash_mult : 1); }   // v10: snow raises it, AWD/4WD lowers it (game assumption)
        const pRoad = 1 - Math.exp(-rate * wm * hours * this.crashMult());
        const r = this.rng.get("road").random();
        this.miles += driveMi;
        this.change("fuel used driving", 0, 0, 0, -driveMi / this.mpgNow() * fm);
        this.events.push({ hour: this.hour, type: "drive", miles: driveMi, hours, mph, p_road: pRoad });
        this.msgs = [{ kind: "", text: `You drive ${driveMi.toFixed(0)} miles in ${hours.toFixed(1)} h (${(driveMi / this.mpgNow()).toFixed(1)} gal of fuel).`, drive: { miles: driveMi, hours } }];
        this.advance(hours, "driving");
        if (r < pRoad && !this.ending) {
          const snow = this.weather(target)[1] || 0;
          const why = snow >= 5 ? "you slid on the snowy road and hit the guardrail" : nightLeg ? "you swerved to miss a stalled car and hit the ditch" : "you hit a patch of ice and spun into the ditch";
          this.hurt(p.road_damage, "road accident", why); this.msgs[this.msgs.length - 1].cause = this.crashWhy; this.msgs[this.msgs.length - 1].to = this.stops[target.b].short || this.stops[target.b].label;
          if (this.R) this.carChange(-15);
          if (VR && this.vehicle && this.rng.get("wreck").random() < VR.wreck_chance) {   // v10: a bad crash wrecks the car
            this.vehicle = false; this.msgs.push({ kind: "bad", wreck: true, text: "The car is wrecked. You'll need another way to keep going." });
          }
        }
        this.crashWhy = null;
        await ui.message(this, "On the road", this.msgs);
      }
      if (this.ending) return;
      this.place = target;
      this.lateArrival = this.hour - target.nominal >= 10;   // v8: 6 p.m. or later on the stop's day
      if (i % 2 === 0 && this.vehicle) {
        let gal = this.rng.get("town_fuel").uniform(p.town_fuel_min, p.town_fuel_max);
        if (this.R) gal *= this.supplyFactor() * this.leg.townfind * (this.R.town_fuel_mult != null ? this.R.town_fuel_mult : 1) * (p.town_fuel_scale != null ? p.town_fuel_scale : 1);
        const got = this.change("fuel scavenged in town", 0, 0, 0, gal)[3];
        this.fuelOuts = 0;
        let fd = 0, wt = 0;
        if (this.R && this.R.town_food_min != null) {   // v8: small food and water finds, shrinking as the outbreak grows
          const R = this.R, sf = this.supplyFactor() * this.leg.townfind;
          fd = this.rng.get("town_food").uniform(R.town_food_min, R.town_food_max) * sf;
          wt = this.rng.get("town_water").uniform(R.town_water_min, R.town_water_max) * sf;
          const ch = this.change("food and water found in town", 0, fd, wt); fd = ch[1]; wt = ch[2];
        }
        if (got > 0 || fd > 0 || wt > 0) {
          const bits = got > 0 ? [`${got.toFixed(1)} gallons of fuel`] : [];
          if (fd > 0.05) bits.push(`${fd.toFixed(0)} food`);
          if (wt > 0.05) bits.push(`${wt.toFixed(0)} water`);
          const txt = bits.length === 1 ? bits[0] : bits.slice(0, -1).join(", ") + " and " + bits[bits.length - 1];
          await ui.message(this, "In town", [{ kind: "good", text: `You scavenge ${txt}.` }]);
        }
      } else if (this.vehicle && this.R && this.R.town_fuel_mid && (p.town_fuel_midday != null ? p.town_fuel_midday : 1) > 0) {   // v11: the midday stops have a little gas too
        let gal = this.rng.get("town_fuel_mid").uniform(p.town_fuel_min, p.town_fuel_max);
        gal *= this.supplyFactor() * this.leg.townfind * this.R.town_fuel_mid * (p.town_fuel_midday != null ? p.town_fuel_midday : 1);
        const got = this.change("fuel scavenged in town", 0, 0, 0, gal)[3];
        if (got > 0.05) await ui.message(this, "On the way", [{ kind: "good", text: `You find ${got.toFixed(1)} gallons of fuel.` }]);
      }
      if (this.hour < target.nominal && !this.noWait) {
        this.msgs = [];
        this.advance(target.nominal - this.hour, "rest / waiting");
        if (this.msgs.length) await ui.message(this, "Resting", this.msgs);
      }
    }

    eventDue(i) {
      const p = this.p;
      for (const trig of EVENT_ORDER) {
        const ev = this.eventsContent[trig];
        if (!ev || this.playedEvents.includes(ev.id)) continue;
        let ok;
        if (trig === "rabies") ok = !!(this.infection && !this.infection.warned && !this.infection.treated && !this.B.cure_flags.some((f) => this.flags.includes(f)));
        else if (trig === "fuel") ok = i % 2 === 0 && this.vehicle && this.fuel < p.fuel_event_threshold;
        else if (trig === "r0") ok = i === 5;
        else if (trig === "svi") { const s = this.sviHere(); ok = i < this.nScenes - 1 && s != null && s >= p.svi_event_threshold; }
        else { const a65 = this.pct65Here(); ok = i < this.nScenes - 1 && a65 != null && a65 >= p.age_event_threshold; }
        if (ok) return ev;
      }
      return null;
    }
    eventScene(ev) {
      const s = Object.assign({}, ev);
      if (ev.trigger === "r0") { const r0 = this.traj[this.place.a].r0(this.outbreakDay()); s.text = ev.text.replace("[local R0]", r0.toFixed(0)); s.r0 = r0; }
      if (ev.trigger === "svi") { const svi = this.sviHere(); s.svi = svi; s.delay_h = this.p.svi_delay_base + this.p.svi_delay_slope * svi; }
      if (ev.trigger === "age") s.pct65 = this.pct65Here();
      s.county = this.counties[this.stops[this.place.a].geoid].name;
      return s;
    }

    applyFx(name, fx) {
      const src = `minigame (${name})`;
      if (fx.heal || fx.food || fx.water || fx.fuel) this.change(src, fx.heal || 0, fx.food || 0, fx.water || 0, fx.fuel || 0);
      if (fx.saved) this.savedHours += fx.saved;
      if (fx.flag && !this.flags.includes(fx.flag)) this.flags.push(fx.flag);
      if (fx.vehicle && !this.vehicle) {
        this.vehicle = true;
        this.msgs.push({ kind: "good", text: "You have a vehicle again." });
        if (this.R && this.SL && this.SL.vehicles) this.switchVehicle(this.SL.vehicles.hotwire);
        if (this.fuel < this.p.found_vehicle_min_fuel) this.change("found vehicle's tank", 0, 0, 0, this.p.found_vehicle_min_fuel - this.fuel);
      }
    }
    applyPack(name, items) {
      const got = [], b0 = [this.health, this.food, this.water, this.fuel];
      for (const it of this.pack.items || []) if (items.includes(it.name)) { this.applyFx(name, it.effect); got.push(it.name); }
      this.msgs.push({ kind: got.length ? "good" : "", text: "Packed: " + (got.length ? got.join(", ") : "nothing") });
      // v12: say exactly what the pack added (and when a stat was already full)
      const d = [["health", this.health - b0[0]], ["food", this.food - b0[1]], ["water", this.water - b0[2]], ["gal fuel", this.fuel - b0[3]]].filter(([, v]) => v > 0.05).map(([k, v]) => `+${k === "gal fuel" ? v.toFixed(1) : Math.round(v)} ${k}`);
      const kept = got.filter((n) => ["Medkit", "Crowbar", "Batteries"].includes(n));
      if (got.length) this.msgs.push({ kind: "good", text: `Your supplies went up: ${d.length ? d.join(", ") : "nothing new (you were already full)"}.${kept.length ? ` Saved for later: ${kept.join(", ").toLowerCase()}.` : ""}` });
    }
    async actionGame(ui, name, tier, story = false) {
      if (story && this.usedGames.includes(name)) return;
      const p = this.p;
      if (!this.usedGames.includes(name)) this.usedGames.push(name);
      this.minigameLog[tier] += 1;
      const live = await ui.minigame(this, name, tier, false);
      const r = this.rng.get("minigame_win").random();
      let win = live == null ? r < p.minigame_win_prob_sim[tier] : !!live.win;
      const extra = (live && live.bonus) || {};
      const G = this.rgames[name];
      let fx = G.fx[win ? "win" : "fail"];
      this.msgs = [];
      if (!win && G.crowbar && this.flags.includes("CROWBAR")) {
        this.flags.splice(this.flags.indexOf("CROWBAR"), 1);
        this.msgs.push({ kind: "good", text: "You pry it open with the crowbar, and the crowbar snaps." });
        win = true; fx = G.fx.win;
      }
      if (win) {
        this.minigameLog.wins += 1;
        this.msgs.push({ kind: "good", text: "Good job! " + G.win_text + "." });
        this.applyFx(name, fx);
        if (fx.flag === "MED_KIT") this.msgs.push({ kind: "good", text: "You now carry medicine (cures an infection before onset, 90%)." });
        if (fx.reveal && this.infection && !this.infection.warned && !this.infection.treated) {
          this.infection.warned = true;
          this.msgs.push({ kind: "bad", text: "Up close, you find a bite mark. You're infected, but you know early." });
          this.tryTreatment("medicine in your pack");
        } else if (fx.reveal) this.msgs.push({ kind: "good", text: "No bite marks. It's just a wound." });
      }
      if (fx.pack || "pack" in extra) {
        const items = "pack" in extra ? extra.pack : win ? this.pack.best[tier].items : [];
        this.applyPack(name, items);
      }
      if (!win && extra.in_time) this.msgs.push({ kind: "", text: "You packed in time, but it wasn't a smart load. No harm done." });
      else if (!win) {
        if (tier === "EASY") this.msgs.push({ kind: "", text: "Not this time, but no harm done (EASY)." });
        else {
          if (fx.harm) this.hurt(fx.harm, `minigame (${name})`, fx.reason);
          if (fx.hours) { this.msgs.push({ kind: "bad", text: `+${fmtG(fx.hours)} h: ${fx.reason}` }); this.advance(fx.hours, `minigame (${name})`); }
          if (fx.alert && !this.flags.includes("ALERTED")) {
            this.flags.push("ALERTED");
            this.msgs.push({ kind: "bad", text: "NOISE: the infected heard you. Your next choice is one exposure level riskier." });
          }
        }
      }
      this.events.push({ hour: this.hour, type: "minigame", name, tier, win });
      await ui.message(this, `Mini game: ${name} (${tier})`, this.msgs);
    }
    gameFits(name) {   // v7: mini games match where you are
      const need = GAME_NEEDS[name];
      if (!this.R || !need) return true;
      if (need === "car") return this.vehicle;
      if (need === "no_car") return !this.vehicle || this.car < this.R.car_low;
      return this.vehicle && !!this.stopInfo(this.place.a).cold;
    }
    async miniGame(ui, tier, double = false) {
      const p = this.p;
      const pool = this.pool.filter((g) => this.gameFits(g) && !(this.banGames && this.banGames.includes(g)));   // banGames: the player demo leaves out games that hand you a medkit
      let unused = pool.filter((g) => !this.usedGames.includes(g));
      if (!unused.length) { this.usedGames = []; unused = pool.slice(); }
      let name = unused[Math.floor(this.rng.get("minigame_pick").random() * unused.length)];
      if (this.storyGame && !this.usedGames.includes(this.storyGame) && pool.includes(this.storyGame)) name = this.storyGame;
      this.storyGame = null;
      if (this.rgames[name]) { await this.actionGame(ui, name, tier); return; }
      this.usedGames.push(name); this.minigameLog[tier] += 1;
      const live = await ui.minigame(this, name, tier, double);
      const r = this.rng.get("minigame_win").random();
      let win, bonus;
      if (live == null) { win = r < p.minigame_win_prob_sim[tier]; bonus = {}; } else { win = live.win; bonus = live.bonus || {}; }
      this.msgs = [];
      if (bonus && (bonus.health || bonus.food || bonus.water))
        this.change(`minigame bonus (${name})`, bonus.health || 0, bonus.food || 0, bonus.water || 0);
      const reward = this.B.minigames[name];
      const dmgR = this.rng.get("minigame_dmg").random();
      if (win) {
        this.minigameLog.wins += 1;
        if (tier === "HARD") {
          this.change(`minigame (${name})`, p.hard_win_health);
          this.msgs.push({ kind: "good", text: `Good job! You escaped unhurt. +${fmtG(p.hard_win_health)} health` });
        } else {
          let amt = p.minigame_reward[tier] * (double ? 2 : 1);
          if (reward === "fuel") amt = amt / 5;
          this.change(`minigame (${name})`, reward === "health" ? amt : 0, reward.includes("food") ? amt : 0, reward.includes("water") ? amt : 0, reward === "fuel" ? amt : 0);
          this.msgs.push({ kind: "good", text: `Good job! +${fmtG(amt)} ${reward === "fuel" ? "gal fuel" : reward}` });
        }
      } else if (tier !== "EASY") {
        const [lo, hi] = tier === "HARD" ? p.hard_loss_damage : p.normal_loss_damage;
        const dmg = lo + Math.floor(dmgR * (hi - lo + 1));
        this.hurt(dmg, `minigame (${name})`, `you lost the ${name} mini game`);
      } else this.msgs.push({ kind: "", text: "Failed, but no harm done." });
      this.events.push({ hour: this.hour, type: "minigame", name, tier, win });
      await ui.message(this, `Mini game: ${name} (${tier})`, this.msgs);
    }
    async pairRoll(ui) {
      const bad = this.recent.filter((r) => r === "RISKY" || r === "WORST").length;
      const pair = bad === 2 ? "risky" : bad === 1 ? "mixed" : "good";
      const roll = Math.floor(this.rng.get("roll").random() * 100) + 1;
      const last = this.recent[this.recent.length - 1];
      this.recent = [];
      if (this.R) {      // team rule: 1-39 HARD, 40-80 NORMAL, 81-100 EASY, shifted by your last two answers (and Hard mode)
        if (this.arrivalHour != null) return;      // v7: no mini games at the safe zone
        const shifted = roll + { good: 10, mixed: 0, risky: -10 }[pair] + (this.hard ? (this.R.hard_roll != null ? this.R.hard_roll : -10) : 0);
        const tier = shifted < 40 ? "HARD" : shifted <= 80 ? "NORMAL" : "EASY";
        this.lastRoll = { roll, shifted, pair, tier };
        await this.miniGame(ui, tier);
        return;
      }
      if (pair === "risky") {
        await this.miniGame(ui, roll <= 70 ? "HARD" : "NORMAL");
        if (roll > 70 && !this.ending) {
          const d = this.day();
          const fits = this.city.branches.filter((b) => b.days[0] <= d && d <= b.days[1] && !this.usedBranches.includes(b.id));
          fits.sort((x, y) => (x.type !== last) - (y.type !== last));
          if (fits.length) { this.usedBranches.push(fits[0].id); this.minigameLog.detours += 1; await this.ask(ui, fits[0], "detour"); }
        }
      } else if (pair === "mixed") await this.miniGame(ui, roll <= 50 ? "NORMAL" : "EASY");
      else await this.miniGame(ui, "EASY", roll > 50);
    }
    async detour(ui, last) {
      const d = this.day();
      const fits = this.city.branches.filter((b) => b.days[0] <= d && d <= b.days[1] && !this.usedBranches.includes(b.id));
      fits.sort((x, y) => (x.type !== last) - (y.type !== last));
      if (fits.length) { this.usedBranches.push(fits[0].id); this.minigameLog.detours += 1; await this.ask(ui, fits[0], "detour"); }
    }
    async run(ui) {
      if (this.R) return await this.runV7(ui);
      const main = this.city.scenarios;
      for (let i = 0; i < main.length; i++) {
        const s = main[i];
        this.sceneIndex = i;
        if (i > 0) {
          await this.travelTo(ui, i);
          if (this.ending) break;
          if (this.hour > this.p.deadline_hours) { this.end("TOO_LATE", `arrived near stop ${i + 1} at ${this.fmtHour(this.hour)}`); break; }
        }
        const ev = this.eventDue(i);
        if (ev) {
          this.playedEvents.push(ev.id);
          await this.ask(ui, this.eventScene(ev), "event");
          if (this.ending) break;
        }
        for (const item of this.pending.filter((x) => x[0] <= 0)) {
          this.pending.splice(this.pending.indexOf(item), 1);
          this.playedCallbacks.push(item[1].id);
          await this.ask(ui, item[1], "callback");
          if (this.ending) break;
        }
        if (this.ending) break;
        const o = await this.ask(ui, s, "main");
        const fl = optionFlags(o);
        for (const item of this.pending) if (!fl.includes(item[1].trigger_flag)) item[0] -= 1;
        if (this.ending) break;
      }
      if (!this.ending) this.arrive();
      await ui.end(this);
      return this.ending;
    }
    playsMain(i) {   // v7: Day 1 both main scenes; then the stop scene + the morning main scene; last day: stop scene + the final scene
      const n = this.nScenes;
      return i < 2 || i === n - 1 || (i % 2 === 0 && i !== n - 2);
    }
    async runV7(ui) {
      const main = this.city.scenarios;
      const V0 = this.SL ? this.SL.vehicles : null;
      if (V0) { this.veh = V0.start; this.fuel = Math.min(this.fuel, this.tankNow()); }   // v10: start in the real starting vehicle, full tank
      if (this.hard) { const f = this.R.hard_supply != null ? this.R.hard_supply : 0.9; this.food *= f; this.water *= f; this.fuel *= f; }
      if (this.mission) await ui.message(this, "Side mission available", [{ kind: "", text: `${this.mission.name}: ${this.mission.goal} You'll find it on the way. Reward: +${this.mission.bonus} points.` }]);
      for (let i = 0; i < main.length; i++) {
        if (this.skipSet.includes(i)) continue;
        const s = main[i];
        this.sceneIndex = i;
        if (i > 0) {
          await this.travelTo(ui, i);
          if (this.ending) break;
          if (this.hour > this.p.deadline_hours) { this.end("TOO_LATE", `arrived near stop ${i + 1} at ${this.fmtHour(this.hour)}`); break; }
        }
        if (i === this.nScenes - 1) await this.gate(ui);
        else if (i % 2 === 0) await this.arriveAtStop(ui, this.places[i].a, i === 0);
        if (this.ending) break;
        if (this.playsMain(i)) {
          let sc = s;
          if (this.R && i % 2 === 0 && i >= 2 && i < this.nScenes - 2 && this.lateArrival) sc = main[i + 1];   // v8: after 6 p.m., tonight's scene
          await this.ask(ui, sc, "main"); if (this.ending) break;
        }
        if (i % 2 === 0 && i < this.nScenes - 1) {
          await this.stopScenes(ui, this.places[i].a); if (this.ending) break;
          await this.routeChoice(ui, i, this.places[i].a); if (this.ending) break;
        }
      }
      if (!this.ending) this.arrive();
      await ui.end(this);
      return this.ending;
    }
    arrive() {
      if (this.miles < this.totalMi - 1e-6) { this.end("STRANDED", "the story ended before the player reached the safe zone"); return; }
      const arr = this.arrivalHour != null ? this.arrivalHour : this.hour;
      if (arr > this.p.deadline_hours) { this.end("TOO_LATE", `arrived ${this.fmtHour(arr)}`); return; }
      if (this.infection && !this.infection.treated) {
        const ok = this.rng.get("treat").random() < this.p.treatment_success;
        this.events.push({ hour: this.hour, type: "screening", ok });
        if (ok) { this.infection.treated = true; this.endingDetail = "infected, treated in quarantine at the safe zone"; }
        else { this.end("TURNED", "infection found at the gate; treatment failed"); return; }
      }
      if (this.quarantineHours && !this.endingDetail) this.endingDetail = `admitted after ${fmtG(this.quarantineHours)} h of quarantine`;
      if (this.R) {
        const m = this.mission;
        if (m && this.missionState === "carrying") {
          const lastDay = this.mode === 5 ? 5 : 7;
          if (m.deadline_day && this.day() > lastDay - 1) this.missionState = "failed";
          else { this.missionState = "done"; this.bonus += m.bonus; }
        }
        const treated = !!(this.infection && this.infection.treated);
        this.victoryType = this.talked ? "TALKED_IN" : treated ? "TREATED" : (this.companions || (m && m.together && this.missionState === "done")) ? "TOGETHER" : this.missionState === "done" ? "MISSION" : "ALONE";
      }
      this.end("VICTORY", this.endingDetail || "");
    }
    summary() {
      const ratings = this.history.map((h) => h[2]);
      const choices = {}; RATINGS.forEach((r) => (choices[r] = ratings.filter((x) => x === r).length));
      return { city: this.code, seed: this.seed, ending: this.ending, detail: this.endingDetail, survived: this.ending === "VICTORY",
        hours: this.hour, days: this.hour / 24, health: this.health, food: this.food, water: this.water, fuel: this.fuel,
        miles: this.miles, miles_left: Math.max(0, this.totalMi - this.miles), infections: this.infections, injuries: this.injuries,
        strength: this.strength, choices, minigames: this.usedGames.slice(), callbacks: this.playedCallbacks.slice(), detours: this.usedBranches.slice(),
        events: this.playedEvents.slice(), bonus: this.bonus, victory_type: this.victoryType, mission: this.mission ? this.mission.id : null,
        mission_state: this.missionState, story: this.usedStory.slice(), forks: Object.assign({}, this.forks) };
    }
  }

  // ---------------------------------------------------------------- policies.py
  function scored(g, scene, options, score) {
    const night = scene.day != null && scene.trigger == null ? scene.time === "Night" : g.isNight();
    let best = null, bestS = null;
    for (const o of options) {
      const e = g.expectedOption(scene, o, night);
      let s = score(g, o, e);
      if (scene.id.startsWith("FB-") && e.fuel <= 0 && e.a.vehicle !== "gained" && e.a.miles_bonus <= 0 && !e.a.ride_mph) s += 50;
      if (bestS === null || s < bestS - 1e-12) { best = o; bestS = s; }
    }
    return best.letter;
  }
  function behindSchedule(g) {
    const leftMi = Math.max(0, g.totalMi - g.miles), leftH = g.p.deadline_hours - g.hour;
    const needH = leftMi / g.p.base_speed_mph * 1.4;
    return Math.max(0, needH - leftH + 24);
  }
  const POLICIES = {
    balanced: (g, s, opts) => scored(g, s, opts, (g, o, e) => {
      const hpW = 1 + (1 - g.health / 100) * 2, timeW = 0.5 + behindSchedule(g) / 12;
      const foodW = g.food < 40 ? 0.4 : 0.15, waterW = g.water < 40 ? 0.4 : 0.15, fuelW = g.fuel < 10 ? 1 : 0.2;
      return hpW * e.exp_damage + 60 * e.p_infection - 60 * e.cure + timeW * e.hours - foodW * e.food - waterW * e.water - hpW * 0.5 * e.heal - fuelW * e.fuel;
    }),
    lowest_risk: (g, s, opts) => scored(g, s, opts, (g, o, e) => e.exp_damage + g.p.infection_cost_for_policy * e.p_infection - g.p.infection_cost_for_policy * e.cure + 0.01 * e.hours),
    supplies: (g, s, opts) => scored(g, s, opts, (g, o, e) => {
      const nf = g.food < 30 ? 1.5 : 1, nw = g.water < 30 ? 1.5 : 1, nh = g.health < 40 ? 1.5 : 0.5, nfu = g.fuel < 8 ? 3 : 1;
      return -(nf * e.food + nw * e.water + nh * e.heal + nfu * e.fuel) + 0.3 * e.exp_damage - 60 * e.cure;
    }),
    speed: (g, s, opts) => scored(g, s, opts, (g, o, e) => e.hours - e.a.miles_bonus / 50 + 0.05 * e.exp_damage - 60 * e.cure),
    random: (g, s, opts) => opts[Math.floor(g.rng.get("policy").random() * opts.length)].letter,
    best_rating: (g, s, opts) => { for (const r of RATINGS) for (const o of opts) if (o.rating === r) return o.letter; },
  };
  function stylePolicy(weights) {
    const tot = RATINGS.reduce((a, r) => a + (weights[r] || 0) + 0.5, 0);
    const probs = RATINGS.map((r) => ((weights[r] || 0) + 0.5) / tot);
    return (g, s, opts) => {
      const u = g.rng.get("policy").random();
      let acc = 0, want = RATINGS[3];
      for (let i = 0; i < 4; i++) { acc += probs[i]; if (u < acc) { want = RATINGS[i]; break; } }
      const order = RATINGS.slice().sort((a, b) => Math.abs(RATINGS.indexOf(a) - RATINGS.indexOf(want)) - Math.abs(RATINGS.indexOf(b) - RATINGS.indexOf(want)));
      for (const r of order) for (const o of opts) if (o.rating === r) return o.letter;
    };
  }

  // ---------------------------------------------------------------- sim.py
  function simUI(policy) {
    return { choose: (g, s, o) => policy(g, s, o.filter((x) => !x.disabled)), outcome() {}, minigame() { return null; }, message() {}, end() {} };
  }
  async function playOne(B, city, seed, policy, mode) {
    const g = new Game(B, city, seed, null, mode);
    await g.run(simUI(policy));
    return g;
  }
  // Synchronous runner for Monte Carlo in the page: the sim UI never waits, so promises resolve in order.
  async function monteCarlo(B, city, policy, runs, seed0 = 1, onProgress, mode) {
    const rows = [];
    for (let k = 0; k < runs; k++) {
      rows.push((await playOne(B, city, seed0 + k, policy, mode)).summary());
      if (onProgress && k % 50 === 49) await onProgress(k + 1);
    }
    return summarize(rows);
  }
  function summarize(rows) {
    const n = rows.length, surv = rows.filter((r) => r.survived);
    const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
    const endings = {}; Object.keys(ENDINGS).forEach((k) => (endings[k] = rows.filter((r) => r.ending === k).length / n));
    return { runs: n, survival_rate: surv.length / n, endings, avg_days: mean(rows.map((r) => r.days)),
      avg_health_survivors: mean(surv.map((r) => r.health)), avg_food: mean(rows.map((r) => r.food)), avg_water: mean(rows.map((r) => r.water)),
      avg_fuel: mean(rows.map((r) => r.fuel)), infection_rate: rows.filter((r) => r.infections > 0).length / n,
      avg_miles_left: mean(rows.map((r) => r.miles_left)), avg_injuries: mean(rows.map((r) => r.injuries)) };
  }

  const API = { VICTORY_TYPES, dangerWord, Mulberry32, Streams, fnv1a, Trajectory, densityMultiplier, coldMultiplier, ageMultiplier, Game, POLICIES, stylePolicy, simUI, playOne, monteCarlo, summarize, ENDINGS, RATINGS };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  else root.ZombieSim = API;
})(typeof window !== "undefined" ? window : globalThis);
