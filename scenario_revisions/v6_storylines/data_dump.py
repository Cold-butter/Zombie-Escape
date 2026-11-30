import json, sys, os
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
from zombie_sim.sim import assets, assets5
from zombie_sim.engine import Game
def word(I): return "Low" if I < 0.03 else "Moderate" if I < 0.1 else "High" if I < 0.25 else "Severe"
out = {}
for mode, A in ((7, assets()), (5, assets5())):
    w, c, a, f = A
    out[mode] = {}
    for city in c["cities"]:
        g = Game(w, c, a, f, city["code"], 1)
        rows = []
        for pl in g.places:
            if pl["a"] != pl["b"]: continue
            k = pl["a"]
            if rows and rows[-1]["k"] == k: continue
            st = g.stops[k]; g.hour = pl["nominal"]; I = g.local(pl)[2]
            g.hour = pl["nominal"] + 12; I2 = g.local(pl)[2]
            co = w["counties"][st["geoid"]]; sv = w["svi"].get(st["geoid"], {}); ws = w["stations"][st["station"]]
            rows.append({"k": k, "day": int((pl["nominal"] + 8) // 24) + 1, "label": st["label"], "county": co["name"], "state": co["state"],
                         "density": round(co["density"]), "tavg": ws["tavg_f"], "snow": ws["snow_in"], "station": ws["label"], "prcp": ws["prcp_in"], "elev": ws["elev_m"], "nocar": sv.get("pct_no_vehicle"),
                         "svi": sv.get("svi"), "pct65": sv.get("pct65"), "I": I, "word": word(I),
                         "trend": "surging" if I2 >= I * 1.5 else "rising fast" if I2 >= I * 1.4 else "rising" if I2 > I * 1.03 else "leveling off" if I2 >= I * 0.97 else "falling", "leg_mi": round(st.get("leg_mi", 0)), "cum_mi": round(st["cum_mi"])})
        out[mode][city["code"]] = {"start": city["start"], "end": city["end"], "stops": rows}
json.dump(out, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "stops.json"), "w"), indent=1)
for mode in (7, 5):
    for code, r in out[mode].items():
        print(mode, code, " | ".join(f"{s['label'][:16]} d{s['day']} {s['tavg']}F 65+{s['pct65']} svi{s['svi']} {s['I']*100:.2f}% {s['word']} {s['trend']}" for s in r["stops"]))
