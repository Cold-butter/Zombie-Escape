"""Build web/towns.js for the "How Would Your Town Do?" page and the end-screen best/avoid areas.

Two modes, chosen automatically:
- FULL: every U.S. county, when these files are in data/raw/ (download links in data/data_sources.md):
    co-est2023-alldata.csv                 Census Vintage 2023 county population estimates
    2023_Gaz_counties_national.txt (or .zip) Census Gazetteer: land area and internal point
    SVI_2022_US_county.csv                 CDC/ATSDR Social Vulnerability Index 2022, counties
    national_place_by_county2020.txt       Census places by county (city search)
    tab20_zcta520_county20_natl.txt        Census ZCTA-to-county relationship (ZIP search)
- ROUTE: only the 44 route counties already in data/ (city_data.csv, svi_data.csv, route_data.csv).

No weather is used: the town ratings leave climate out on purpose.
Run: python3 tools/build_towns.py
"""
import csv, io, json, os, re, zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, "data", "raw")
OUT = os.path.join(ROOT, "web", "towns.js")
SQM_PER_SQMI = 2589988.110336

ST = {"01": ("AL", "Alabama"), "02": ("AK", "Alaska"), "04": ("AZ", "Arizona"), "05": ("AR", "Arkansas"), "06": ("CA", "California"), "08": ("CO", "Colorado"),
      "09": ("CT", "Connecticut"), "10": ("DE", "Delaware"), "11": ("DC", "District of Columbia"), "12": ("FL", "Florida"), "13": ("GA", "Georgia"), "15": ("HI", "Hawaii"),
      "16": ("ID", "Idaho"), "17": ("IL", "Illinois"), "18": ("IN", "Indiana"), "19": ("IA", "Iowa"), "20": ("KS", "Kansas"), "21": ("KY", "Kentucky"), "22": ("LA", "Louisiana"),
      "23": ("ME", "Maine"), "24": ("MD", "Maryland"), "25": ("MA", "Massachusetts"), "26": ("MI", "Michigan"), "27": ("MN", "Minnesota"), "28": ("MS", "Mississippi"),
      "29": ("MO", "Missouri"), "30": ("MT", "Montana"), "31": ("NE", "Nebraska"), "32": ("NV", "Nevada"), "33": ("NH", "New Hampshire"), "34": ("NJ", "New Jersey"),
      "35": ("NM", "New Mexico"), "36": ("NY", "New York"), "37": ("NC", "North Carolina"), "38": ("ND", "North Dakota"), "39": ("OH", "Ohio"), "40": ("OK", "Oklahoma"),
      "41": ("OR", "Oregon"), "42": ("PA", "Pennsylvania"), "44": ("RI", "Rhode Island"), "45": ("SC", "South Carolina"), "46": ("SD", "South Dakota"), "47": ("TN", "Tennessee"),
      "48": ("TX", "Texas"), "49": ("UT", "Utah"), "50": ("VT", "Vermont"), "51": ("VA", "Virginia"), "53": ("WA", "Washington"), "54": ("WV", "West Virginia"),
      "55": ("WI", "Wisconsin"), "56": ("WY", "Wyoming")}


# Connecticut's 2020 city and ZIP files use its old counties; the 2023 data uses planning regions.
# Each old county goes to the planning region holding most of it (approximate, for search only).
CT_OLD = {"09001": "09190", "09003": "09110", "09005": "09160", "09007": "09130", "09009": "09170", "09011": "09180", "09013": "09110", "09015": "09150"}
TYPE_RX = re.compile(r"\s+(city and borough|consolidated government|metropolitan government|metro government|unified government|urban county|city|town|village|borough|CDP|municipality|comunidad|zona urbana)\b.*$", re.I)


def clean_place(name):
    nm = re.sub(r"\s*\(balance\)", "", name).strip()
    base = TYPE_RX.sub("", nm).strip()
    out = [base] if base else []
    if re.search(r"government|urban county", nm, re.I) and re.search(r"[-/]", base):
        out.append(re.split(r"[-/]", base)[0].strip())   # Nashville-Davidson -> also Nashville
    if base.startswith("Urban "):
        out.append(base[6:])   # Urban Honolulu -> Honolulu
    if base == "New York":
        out.append("New York City")
    return out


def num(x, nd=None):
    try:
        v = float(x)
    except (TypeError, ValueError):
        return None
    if v < -900:   # SVI uses -999 for "no data"
        return None
    return round(v, nd) if nd is not None else v


def raw(name):
    p = os.path.join(RAW, name)
    return p if os.path.exists(p) else None


def read_text(path):
    if path.endswith(".zip"):
        with zipfile.ZipFile(path) as z:
            n = [x for x in z.namelist() if x.endswith(".txt")][0]
            return z.read(n).decode("utf-8-sig", "replace")
    return open(path, encoding="utf-8-sig", errors="replace").read()


def full_mode():
    need = {"pop": raw("co-est2023-alldata.csv"), "gaz": raw("2023_Gaz_counties_national.txt") or raw("2023_Gaz_counties_national.zip"),
            "svi": raw("SVI_2022_US_county.csv"), "place": raw("national_place_by_county2020.txt"), "zcta": raw("tab20_zcta520_county20_natl.txt")}
    return need if need["pop"] and need["gaz"] else None


def build_full(f):
    pop = {}
    with open(f["pop"], encoding="latin-1") as fh:
        for r in csv.DictReader(fh):
            if r["SUMLEV"] != "050":
                continue
            g = r["STATE"].zfill(2) + r["COUNTY"].zfill(3)
            if g[:2] in ST:
                pop[g] = (r["CTYNAME"], int(r["POPESTIMATE2023"]))
    gaz = {}
    for r in csv.DictReader(io.StringIO(read_text(f["gaz"])), delimiter="\t"):
        r = {k.strip(): v.strip() for k, v in r.items() if k}
        gaz[r["GEOID"].zfill(5)] = (int(r["ALAND"]) / SQM_PER_SQMI, float(r["INTPTLAT"]), float(r["INTPTLONG"]))
    svi = {}
    if f["svi"]:
        with open(f["svi"], encoding="utf-8-sig") as fh:
            for r in csv.DictReader(fh):
                svi[r["FIPS"].zfill(5)] = (num(r.get("RPL_THEMES"), 2), num(r.get("EP_AGE65"), 1), num(r.get("EP_NOVEH"), 1))
    counties = []
    for g, (name, p) in sorted(pop.items()):
        if g not in gaz:
            continue
        land, lat, lon = gaz[g]
        s = svi.get(g, (None, None, None))
        counties.append([g, name, ST[g[:2]][0], p, round(land, 1), round(lat, 3), round(lon, 3), s[0], s[1], s[2]])
    have = {c[0] for c in counties}
    popg = {c[0]: c[3] for c in counties}
    places = []
    if f["place"]:
        cand = {}
        for line in read_text(f["place"]).splitlines()[1:]:
            parts = line.split("|")
            if len(parts) < 8:
                continue
            st, stfp, cofp, name = parts[0], parts[1], parts[2], parts[6]
            g = CT_OLD.get(stfp.zfill(2) + cofp.zfill(3), stfp.zfill(2) + cofp.zfill(3))
            if g not in have:
                continue
            for nm in clean_place(name):
                cand.setdefault((nm.lower(), st), (nm, set()))[1].add(g)
        for (k, st), (nm, gs) in sorted(cand.items()):
            places.append([nm, st, max(gs, key=lambda x: popg.get(x, 0))])   # a city in several counties: its most populous county
    zips = []
    if f["zcta"]:
        best = {}
        for line in read_text(f["zcta"]).splitlines()[1:]:
            parts = line.split("|")
            if len(parts) < 17 or not parts[1].strip():
                continue
            z, g, area = parts[1].strip(), CT_OLD.get(parts[9].strip().zfill(5), parts[9].strip().zfill(5)), float(parts[16] or 0)
            if g in have and (z not in best or area > best[z][1]):
                best[z] = (g, area)
        zips = [[z, g] for z, (g, a) in sorted(best.items())]
    return counties, places, zips, "full"


def build_route():
    city = {r["geoid"]: r for r in csv.DictReader(open(os.path.join(ROOT, "data", "city_data.csv")))}
    svi = {r["geoid"]: r for r in csv.DictReader(open(os.path.join(ROOT, "data", "svi_data.csv")))}
    counties = []
    for g, r in sorted(city.items()):
        s = svi.get(g, {})
        counties.append([g, r["county_name"], ST[g[:2]][0], int(r["pop_estimate_2023"]), round(int(r["land_area_sq_m"]) / SQM_PER_SQMI, 1),
                         round(float(r["internal_point_lat"]), 3), round(float(r["internal_point_lon"]), 3),
                         num(s.get("svi_overall"), 2), num(s.get("pct_age65"), 1), num(s.get("pct_no_vehicle"), 1)])
    places, seen = [], set()
    for r in csv.DictReader(open(os.path.join(ROOT, "data", "route_data.csv"))):
        lab = re.sub(r"\s*\(.*?\)", "", r["stop_label"]); lab = re.sub(r"\s+safe zone", "", lab, flags=re.I)
        m = re.match(r"(.+?),\s*([A-Z]{2})$", lab.strip())
        if not m:
            continue
        for nm in re.split(r"\s*/\s*|\s+to\s+", m.group(1)):
            nm = re.sub(r"\s+area$", "", nm).strip()
            key = (nm.lower(), m.group(2))
            if nm and key not in seen:
                seen.add(key); places.append([nm, m.group(2), r["county_geoid"]])
    return counties, places, [], "route"


def akhi():
    src = "/home/claude/markmarkoh/datamaps/src/js/data/usa.json"
    keep = os.path.join(ROOT, "data", "ak_hi_outline.json")
    if os.path.exists(src):
        G = json.load(open(src)); out = {}
        for f in G["features"]:
            if f["id"] in ("AK", "HI"):
                g = f["geometry"]; polys = [g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"]
                out[f["id"]] = [[[[round(x if x < 0 else x - 360, 2), round(y, 2)] for x, y in ring] for ring in poly] for poly in polys]
        json.dump(out, open(keep, "w"), separators=(",", ":"))
    return json.load(open(keep))


def main():
    f = full_mode()
    counties, places, zips, mode = build_full(f) if f else build_route()
    ages = [c[8] for c in counties if c[8] is not None]
    data = {"v": 1, "mode": mode, "ageMean": round(sum(ages) / len(ages), 2) if ages else 17.0,
            "states": {v[0]: v[1] for v in ST.values()},
            "fields": ["geoid", "name", "st", "pop", "land_sqmi", "lat", "lon", "svi", "pct65", "pct_noveh"],
            "counties": counties, "places": places, "zips": zips, "akhi": akhi()}
    with open(OUT, "w") as fh:
        fh.write("// Generated by tools/build_towns.py. Census population and land area, CDC SVI 2022. No weather.\n")
        fh.write("window.__ZE_TOWNS = " + json.dumps(data, separators=(",", ":")) + ";\n")
    print(f"{mode}: {len(counties)} counties, {len(places)} places, {len(zips)} ZIPs -> {OUT} ({os.path.getsize(OUT) // 1024} KB)")


if __name__ == "__main__":
    main()
