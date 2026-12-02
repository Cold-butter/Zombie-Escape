"""v23: real January daylight for every county in the game, from NOAA's solar position equations.

Writes data/daylight_data.csv with, for each county (at its Census internal point):
  sunrise / sunset and civil dawn / dusk (sun 6 degrees below the horizon), in local standard time,
  for the game's date (January 15). The game treats "night" as before civil dawn or after civil dusk.
Method: NOAA Global Monitoring Laboratory solar calculator equations (Meeus, Astronomical Algorithms).
No download needed: it only uses each county's latitude and longitude from data/city_data.csv.
"""
import csv, math, os

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
DATE = (2026, 1, 15)
# local standard time offset (hours from UTC) by state FIPS, with the counties on the other side of a time-zone line
TZ_STATE = {"36": -5, "42": -5, "39": -5, "17": -6, "19": -6, "31": -6, "56": -7, "49": -7, "25": -5, "47": -6, "48": -6,
            "35": -7, "18": -5, "29": -6, "20": -6, "08": -7, "32": -8, "34": -5, "53": -8, "30": -7, "46": -6, "55": -6,
            "05": -6, "51": -5, "33": -5, "23": -5}
TZ_COUNTY = {"20181": -7, "46103": -7}   # Sherman County, KS and Pennington County, SD use Mountain time


def julian_day(y, m, d):
    if m <= 2:
        y, m = y - 1, m + 12
    a = y // 100
    return int(365.25 * (y + 4716)) + int(30.6001 * (m + 1)) + d + (2 - a + a // 4) - 1524.5


def sun(y, m, d, lat, lon, tz):
    T = (julian_day(y, m, d) + 0.5 - tz / 24 - 2451545.0) / 36525   # at local noon
    L0 = (280.46646 + T * (36000.76983 + 0.0003032 * T)) % 360
    M = 357.52911 + T * (35999.05029 - 0.0001537 * T)
    e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T)
    C = (math.sin(math.radians(M)) * (1.914602 - T * (0.004817 + 0.000014 * T)) + math.sin(math.radians(2 * M)) * (0.019993 - 0.000101 * T)
         + math.sin(math.radians(3 * M)) * 0.000289)
    lam = L0 + C - 0.00569 - 0.00478 * math.sin(math.radians(125.04 - 1934.136 * T))
    eps0 = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60
    eps = eps0 + 0.00256 * math.cos(math.radians(125.04 - 1934.136 * T))
    decl = math.degrees(math.asin(math.sin(math.radians(eps)) * math.sin(math.radians(lam))))
    yy = math.tan(math.radians(eps / 2)) ** 2
    eot = 4 * math.degrees(yy * math.sin(2 * math.radians(L0)) - 2 * e * math.sin(math.radians(M)) + 4 * e * yy * math.sin(math.radians(M)) * math.cos(2 * math.radians(L0))
                          - 0.5 * yy * yy * math.sin(4 * math.radians(L0)) - 1.25 * e * e * math.sin(2 * math.radians(M)))
    noon = 720 - 4 * lon - eot + tz * 60   # minutes after local midnight

    def ha(zenith):
        c = math.cos(math.radians(zenith)) / (math.cos(math.radians(lat)) * math.cos(math.radians(decl))) - math.tan(math.radians(lat)) * math.tan(math.radians(decl))
        return math.degrees(math.acos(max(-1, min(1, c))))
    rise, civ = ha(90.833), ha(96)
    h = lambda mins: round(mins / 60, 3)
    return {"sunrise": h(noon - 4 * rise), "sunset": h(noon + 4 * rise), "civil_dawn": h(noon - 4 * civ), "civil_dusk": h(noon + 4 * civ)}


def main():
    rows = list(csv.DictReader(open(os.path.join(ROOT, "data", "city_data.csv"), newline="", encoding="utf-8")))
    out = []
    for r in rows:
        g = r["geoid"].zfill(5)
        tz = TZ_COUNTY.get(g, TZ_STATE[g[:2]])
        lat, lon = float(r["internal_point_lat"]), float(r["internal_point_lon"])
        out.append({"geoid": g, "county_name": r["county_name"], "state_name": r["state_name"], "lat": lat, "lon": lon, "utc_offset_std": tz,
                    "date": "%04d-%02d-%02d" % DATE, **sun(*DATE, lat, lon, tz)})
    path = os.path.join(ROOT, "data", "daylight_data.csv")
    with open(path, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(out[0]))
        w.writeheader(); w.writerows(out)
    print(f"wrote {path}: {len(out)} counties")


if __name__ == "__main__":
    main()
