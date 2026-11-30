"""Turns the effect text shown in the scripts (e.g. "+1 h · +5 gal fuel · injury 15%, −10 health") into game tokens
(the token language in ../v6_storylines/effects.py). Anything the reader can't translate raises, so every option's
effect in the game matches what the script says."""
import re

M = "−"   # the minus sign used in the scripts


def num(s):
    return float(s.replace(M, "-").replace("+", ""))


def frag(f, ctx):
    """One ' · ' fragment -> list of tokens."""
    f = f.strip().rstrip(".")
    lo = f.lower()
    t = []
    if lo in ("no cost", "no change", "on schedule", "normal danger", "arrive tonight", "screened on board",
              "see what's ahead", "see the gate's wait time ahead", "the lodge goes dark", "town finds −25%",
              "food and water drain back to normal", "no stores on the parkway", "no stores on the way", "no passing",
              "shorter bridge line"):
        return t
    m = re.fullmatch(r"(\d+)%: (.+)", f)
    if m:                                        # "50%: +5 water" or "30%: a trap (injury, −15 health)"
        inner = m.group(2)
        par = re.search(r"\((.*)\)$", inner)
        body = par.group(1) if par else inner
        body = re.sub(r"injury, −(\d+) health", r"injury 100%, −\1 health", body)
        body = re.sub(r"car −(\d+), injury (\d+)%$", r"car −\1, injury \2%, −10 health", body)
        toks = []
        for part in re.split(r", (?=[+a-z]|−(?![\d.]+ health))", body):
            toks += frag(part, ctx)
        if not toks:
            toks = frag(inner, ctx)
        return [f"chance={m.group(1)}{{{' '.join(toks)}}}{{}}"]
    m = re.fullmatch(r"([+−][\d.]+) h(, then a full night's sleep)?(, then \+([\d.]+) h)?( screening)?", f)
    if m:
        h = num(m.group(1)) + (float(m.group(4)) if m.group(4) else 0)
        t.append(f"h={h:g}")
        if m.group(2):
            t += ["h=+6", "rest", "set=shelter"]
        return t
    m = re.fullmatch(r"(?:caught(?: cutting in)?: )?held ([\d.]+) h", lo)
    if m:
        return [f"h={m.group(1)}"]
    if lo == "see the next 2 counties' news":
        return ["item=map"]
    if lo == "works like a coat":
        return ["item=coat"]
    m = re.fullmatch(r"(?:.*?)([+−]?[\d.]+) (gal fuel|food|water|health)\b(?: \(.*\))?.*", f)
    if m and not lo.startswith("injury") and "passenger" not in lo:
        v, k = num(m.group(1)), m.group(2)
        if not m.group(1)[0] in "+−":            # "he gives you 4 gal fuel"
            v = abs(v)
        key = {"gal fuel": "fuel", "health": "heal" if v > 0 else "harm"}.get(k, k)
        return [f"{key}={abs(v) if key == 'harm' else v:g}"]
    m = re.search(r"injury (\d+)%(?:, −(\d+) health)?", lo)
    if m:
        return [f"inj={m.group(1)}/{m.group(2) or 10}"]
    if lo in ("injury", "a fight (injury"):
        return ["inj=100/15"]
    m = re.fullmatch(r"([+−]\d+) bonus points", f)
    if m:
        return [f"bonus={num(m.group(1)):g}"]
    if "counts as a siphon" in lo:
        return ["siphon"]
    if lo.startswith("counts as sleep"):
        return ["rest"] + ([] if ctx.get("has_h") else ["h=6"]) + (["set=vehicle"] if ctx.get("car_sleep") else ["set=shelter"])
    if lo in ("no cold damage", "no cold damage tonight"):
        return ["set=shelter"]
    if lo == "cold":
        return ["set=open"]
    if lo in ("medkit", "medicine", "coat", "map"):
        return [f"item={lo}"]
    if "wetsuit" in lo:
        return ["item=coat"]
    if lo == "lose 1 item":
        return ["item=-1"]
    m = re.search(r"danger ×([\d.]+)", lo)
    if m:
        return [f"danger={m.group(1)}"]
    m = re.search(r"crash chance (doubles|halved|×([\d.]+))", lo)
    if m:
        v = {"doubles": "2", "halved": "0.5"}.get(m.group(1), m.group(2))
        return [f"crash={v}"]
    if "normal crash chance" in lo or "no wind crash risk" in lo:
        return ["crash=0.5"]
    m = re.search(r"car ([+−]\d+)", lo)
    if m:
        return [f"car={num(m.group(1)):g}"]
    m = re.search(r"new car \(condition (\d+)\)(?: with)? (\d+) gal|new car \(condition (\d+), (\d+) gal\)", lo)
    if m:
        c, g = (m.group(1), m.group(2)) if m.group(1) else (m.group(3), m.group(4))
        return [f"newcar={c}/{g}"]
    if lo.startswith("noise"):
        return ["noise"]
    m = re.search(r"(\d) passengers to the next stop", lo)
    if m:
        return [f"comp={m.group(1)}"]
    if lo.startswith("passenger to the next stop") or lo.startswith("passenger until"):
        return ["comp=1"]
    if lo.startswith("passenger leaves"):
        return ["part"]
    if lo == "fatigue reset":
        return ["fatigue=0"]
    m = re.fullmatch(r"fatigue ([+−]\d+)", lo)
    if m:
        return [f"fatigue={num(m.group(1)):g}"]
    if lo == "wet clothes":
        return ["wet"]
    if lo == "dry off":
        return ["dry"]
    m = re.search(r"fuel use −(\d+)% this leg", lo)
    if m:
        return [f"legfuel={1 - int(m.group(1)) / 100:g}"]
    m = re.search(r"fuel \+(\d+)%", lo)
    if m:
        return [f"legfuel={1 + int(m.group(1)) / 100:g}"]
    m = re.search(r"infection risk ×([\d.]+)", lo)
    if m:
        return [f"infx={m.group(1)}"]
    if "screening" in lo:
        return ["vouch"]
    if lo == "you leave the car":
        return ["lose_car"]
    m = re.search(r"exposure (low|medium|high)", lo)
    if m:
        return [f"exp={m.group(1)}"]
    m = re.search(r"town finds −(\d+)%", lo)
    if m:
        return [f"townfind={1 - int(m.group(1)) / 100:g}"]
    if lo.startswith("one lane") or lo.startswith("rough road"):
        return frag(f.split(": ", 1)[1], ctx) if ": " in f else []
    if ": " in f:                                # "ice: crash chance ×1.5", "rough road: car −10"
        return frag(f.split(": ", 1)[1], ctx)
    raise ValueError(f"can't read effect '{f}'")


# Effects that are clearer by hand than by reading the text
MANUAL = {
    ("SEA-P", "A"): "reveal",
    ("JAC-G", "C"): "h=1",
    ("SEA-L5", "D"): "chance=50{food=15}{inj=100/15}",
    ("BOS-P", "C"): "h=0.5 chance=30{harm=5 infx=3}{}",
    ("NYC-L1", "A"): "h=7 rest set=shelter",
    ("PIT-R4", "D"): "h=0.5 danger=0.7",
}


def tokens(sid, letter, fx, text=""):
    if (sid, letter) in MANUAL:
        return MANUAL[(sid, letter)]
    parts = [p for p in fx.split(" · ")]
    ctx = {"has_h": any(re.fullmatch(r"[+−][\d.]+ h.*", p.strip()) for p in parts) or "night" in text.lower(),
           "car_sleep": "in the car" in text.lower() or "camp" in text.lower()}
    out = []
    for p in parts:
        out += frag(p, ctx)
    return " ".join(out)
