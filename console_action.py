"""Console versions of the 8 action mini games (used by play.py).

Each play_*() returns (win, extra). extra may hold {"pack": [...], "in_time": bool} for Backpack Packing.
Timed games read the keyboard without blocking (select on Mac/Linux, msvcrt on Windows), so the
timer keeps running while you type.
"""
import random
import sys
import time

try:                       # Windows
    import msvcrt
except ImportError:        # Mac / Linux
    msvcrt = None
    import select

ITEMS = None   # filled from the content file by play()


def poll_line(timeout):
    """Return a typed line (without the newline) if Enter was pressed within `timeout` seconds, else None."""
    end = time.time() + max(0.0, timeout)
    if msvcrt is None:
        r, _, _ = select.select([sys.stdin], [], [], max(0.0, timeout))
        return sys.stdin.readline().rstrip("\n") if r else None
    buf = ""
    while time.time() < end:
        if msvcrt.kbhit():
            ch = msvcrt.getwche()
            if ch in "\r\n":
                print()
                return buf
            buf = buf[:-1] if ch == "\b" else buf + ch
        else:
            time.sleep(0.01)
    return None


def drain():
    """Throw away anything typed early (so an early Enter can't count later)."""
    while poll_line(0) is not None:
        pass


def banner(name, tier, lines):
    print("\n" + "*" * 70 + f"\nMINI GAME ({tier}): {name}")
    for line in lines:
        print("  " + line)
    input("Press Enter to start... ")


# ---------------------------------------------------------------- reflex
def panic_typing(tier):
    words, secs = {"EASY": (3, 9), "NORMAL": (4, 6), "HARD": (5, 5)}[tier]
    seq = random.sample(["LOCK", "BOLT", "PUSH", "RUN", "BRACE", "JAM", "HOLD", "WEDGE", "SLAM", "BAR", "NAIL", "SHOVE"], words)
    banner("Panic Typing", tier, ["Type the sequence and press Enter before the door gives way.", f"You have {secs} seconds. Capitals, spaces and dashes don't matter."])
    print("\n   " + " - ".join(seq) + "\n")
    t0, target = time.time(), "".join(seq)
    while True:
        line = poll_line(secs - (time.time() - t0))
        if line is None:
            print("Too slow! They broke through.")
            return (False, {})
        if "".join(c for c in line.upper() if c.isalpha()) == target:
            print(f"Good job! Locked in {time.time() - t0:.1f} s.")
            return (True, {})
        print("Wrong! Try again, fast.")


def heartbeat(tier):
    steps, miss, zone, speed = {"EASY": (3, 2, 0.24, 0.7), "NORMAL": (4, 1, 0.16, 0.95), "HARD": (5, 0, 0.12, 1.25)}[tier]
    banner("Heartbeat Stealth", tier, ["A marker * slides along the bar. The quiet zone is shown with ===.",
                                         "Press Enter only when * is inside ===. Outside makes noise.",
                                         f"{steps} quiet steps to win; {miss} mistake(s) allowed."])
    drain()
    good = bad = 0
    zc, t0, width = 0.5, time.time(), 30
    while True:
        t = time.time() - t0
        ph = (t * speed) % 2
        pos = ph if ph <= 1 else 2 - ph
        lo, hi = zc - zone / 2, zc + zone / 2
        bar = "".join("*" if abs(i / (width - 1) - pos) < 0.5 / width else ("=" if lo <= i / (width - 1) <= hi else "-") for i in range(width))
        beat = "thump..." if int(t * 1.6) % 2 == 0 else "        "
        sys.stdout.write(f"\r  [{bar}]  {beat}  steps {good}/{steps}  noise {bad}/{miss}   ")
        sys.stdout.flush()
        if poll_line(0.05) is not None:
            if lo <= pos <= hi:
                good += 1
                zc = random.uniform(0.2 + zone / 2, 0.8 - zone / 2)
                print("\n  Quiet step.")
                if good >= steps:
                    print("Good job! You slipped past.")
                    return (True, {})
            else:
                bad += 1
                print("\n  CREAK! That made noise.")
                if bad > miss:
                    print("The horde heard you.")
                    return (False, {})


def quick_draw(tier):
    limit, forgive = {"EASY": (1.0, 1), "NORMAL": (0.8, 0), "HARD": (0.6, 0)}[tier]
    banner("Quick-Draw Reaction", tier, ["Wait for STRIKE NOW!, then press Enter as fast as you can.",
                                          f"Too early = you flinch. Slower than {limit} s = it gets you."])
    while True:
        drain()
        print("\nGet ready...")
        if poll_line(random.uniform(2, 6)) is not None:
            if forgive:
                forgive -= 1
                print("You flinched! (forgiven once on EASY)")
                continue
            print("FLINCH! You moved too early.")
            return (False, {})
        print("\n   >>> STRIKE NOW! <<<\n")
        t0 = time.time()
        line = poll_line(limit)
        rt = time.time() - t0
        if line is not None and rt <= limit:
            print(f"Good job! {rt * 1000:.0f} ms. You struck first.")
            return (True, {})
        print("Too slow! It got to you.")
        return (False, {})


# ---------------------------------------------------------------- puzzle
def pick_lock(tier):
    """Turn the pick (a number 0-100). The lock tells you cold, cool, warm or hot. Set every pin."""
    pins, width, allowed = {"EASY": (2, 12, 2), "NORMAL": (3, 9, 2), "HARD": (4, 6, 1)}[tier]
    banner("Pick the Lock", tier, ["Type where to turn the pick: a number from 0 to 100.",
                                  "The lock says COLD, COOL, WARM or HOT. When it's HOT, type the same number with ! (like 42!) to set the pin.",
                                  f"{pins} pins. {allowed} slips allowed."])
    spot, set_, slips = random.randint(5, 95), 0, 0
    while set_ < pins:
        g = input(f"Pick position (pin {set_ + 1} of {pins}): ").strip()
        go = g.endswith("!")
        try:
            v = int(g.rstrip("!"))
        except ValueError:
            print("  A number from 0 to 100, like 50 or 50!")
            continue
        d = abs(v - spot)
        if go:
            if d <= width / 2:
                set_ += 1
                print(f"  Click. Pin {set_} set.")
                spot = random.randint(5, 95)
            else:
                slips += 1
                print("  It slips." + ("" if slips <= allowed else ""))
                if slips > allowed:
                    print("The pick snapped.")
                    return (False, {})
        else:
            print("  " + ("HOT" if d <= width / 2 else "WARM" if d <= 15 else "COOL" if d <= 35 else "COLD"))
    print("Good job! The lock clicks open.")
    return (True, {})


def hotwire(tier):
    moves, half = {"EASY": (4, True), "NORMAL": (3, False), "HARD": (3, False)}[tier]
    terms = ["BATTERY", "IGNITION", "STARTER"]
    roles = random.sample(terms + ["FRAYED"], 4)

    def scramble(w):
        if half:
            mid = list(w[1:-1]); random.shuffle(mid)
            return "-".join(w[0] + "".join(mid) + w[-1])
        while True:
            s = list(w); random.shuffle(s)
            if "".join(s) != w:
                return "-".join(s)
    wires = [{"color": c, "role": r, "tag": scramble(r), "done": False} for c, r in zip(["Red", "Blue", "Yellow", "Green"], roles)]
    banner("Hotwire the Vehicle", tier, ["Match each wire to its terminal. Each wire's tag is its terminal name, scrambled.",
                                          "One wire is FRAYED and live: don't touch it.", f"Type a move like 1A (wire 1 to terminal A). {moves} moves."])
    for i, w in enumerate(wires, 1):
        print(f"  {i}. {w['color']:6s} wire   tag: {w['tag']}")
    for i, t in enumerate(terms):
        print(f"  {'ABC'[i]}. {t}")
    while moves:
        m = input(f"Move ({moves} left): ").strip().upper()
        if len(m) != 2 or m[0] not in "1234" or m[1] not in "ABC":
            print("  Type a wire number and a terminal letter, like 2B.")
            continue
        w, t = wires[int(m[0]) - 1], terms["ABC".index(m[1])]
        if w["done"]:
            print("  That wire is already connected.")
            continue
        moves -= 1
        if w["role"] == "FRAYED":
            print("ZAP! That was the frayed, live wire.")
            return (False, {})
        if w["role"] == t:
            w["done"] = True
            print(f"  Connected {w['color']} -> {t}.")
            if sum(x["done"] for x in wires) == 3:
                print("Good job! The engine turns over.")
                return (True, {})
        else:
            print(f"  Spark! {w['color']} doesn't go to {t}.")
    print("The engine flooded.")
    return (False, {})


def backpack(tier, pack):
    slots, secs, best = pack["slots"][tier], pack["seconds"][tier], pack["best"][tier]["value"]
    need = pack["win_share"] * best
    banner("Backpack Packing", tier, [f"Pack the most useful load into {slots} slots within {secs} seconds.",
                                       f"Type item numbers separated by spaces, then Enter (e.g. 1 3 5). Win = value {need:.0f}+."])
    for i, it in enumerate(pack["items"], 1):
        print(f"  {i}. {it['name']:12s} {it['slots']} slot(s)  value {it['value']:2d}  ({it['label']})")
    t0 = time.time()
    while True:
        line = poll_line(secs - (time.time() - t0))
        if line is None:
            print("Time's up! You dropped the bag and ran.")
            return (False, {"pack": [], "in_time": False})
        try:
            idx = sorted({int(x) - 1 for x in line.replace(",", " ").split()})
            chosen = [pack["items"][i] for i in idx if 0 <= i < len(pack["items"])]
        except ValueError:
            print("  Numbers only, please.")
            continue
        if not chosen:
            print("  Pick at least one item (numbers 1-8).")
            continue
        used = sum(i["slots"] for i in chosen)
        if used > slots:
            print(f"  That's {used} slots: only {slots} fit. Try again.")
            continue
        v = sum(i["value"] for i in chosen)
        win = v >= need
        print(f"{'Good job! ' if win else ''}Value {v} of a possible {best}." + ("" if win else " You keep what you packed."))
        return (win, {"pack": [i["name"] for i in chosen], "in_time": True})


# ---------------------------------------------------------------- resource
def steady_hand(tier):
    # console timing is looser than the browser (each press is a letter + Enter)
    n, miss, lo, hi = {"EASY": (8, 3, 0.3, 2.2), "NORMAL": (10, 2, 0.4, 1.8), "HARD": (14, 1, 0.5, 1.4)}[tier]
    banner("Steady Hand", tier, ["Stitch the wound: type A then Enter, D then Enter, A, D... in turn.",
                                  f"Keep a steady pace: {lo}-{hi} s between presses. Too fast bleeds, too slow lets infection in.",
                                  f"{n} stitches; {miss} mistake(s) allowed."])
    drain()
    need, done, bad, last = "A", 0, 0, None
    while done < n:
        line = poll_line(hi * 2.5 if last else 30)
        now = time.time()
        if line is None:
            bad += 1
            print(f"  Too slow: infection is setting in. ({bad}/{miss})")
            last = now
        else:
            k = line.strip().upper()[:1]
            if k != need:
                bad += 1
                print(f"  Slipped! Press {need}. ({bad}/{miss})")
            elif last is not None and now - last < lo:
                bad += 1
                last = now
                print(f"  Too fast: it's bleeding. ({bad}/{miss})")
            elif last is not None and now - last > hi:
                bad += 1
                last = now
                need = "D" if need == "A" else "A"
                print(f"  Too slow: infection is setting in. ({bad}/{miss})")
            else:
                done += 1
                last = now
                need = "D" if need == "A" else "A"
                print(f"  Stitch {done}/{n}. Next: {need}")
        if bad > miss:
            print("The wound tore open.")
            return (False, {})
    print("Good job! Clean stitches.")
    return (True, {})


def radio(tier, batteries=False):
    turns, fog = {"EASY": (12, 0.35), "NORMAL": (9, 0.5), "HARD": (7, 0.7)}[tier]
    turns += 2 if batteries else 0
    while True:
        start = round(random.uniform(90, 106), 1)
        a, b = random.randint(-6, 6), random.randint(-2, 2)
        target = round(start + a + 0.2 * b, 1)
        if 3 <= abs(a) + abs(b) <= turns - 3 and 88 <= target <= 108:
            break
    banner("Radio Frequency Tuning", tier, [f"Find the rescue net on {target:.1f} MHz before the battery dies.",
                                             "Type W (+1.0), S (-1.0), D (+0.2) or A (-0.2) and Enter. Several letters = several turns.",
                                             f"{turns} battery turns" + (" (2 extra from your batteries)." if batteries else ".")])
    cur = start
    while turns:
        clear = max(0.0, 1 - abs(cur - target) / 8)
        shown = "".join("#" if c != "." and random.random() < fog * (1 - clear) else c for c in f"{cur:.1f}")
        print(f"  dial {shown} MHz   signal {'|' * int(clear * 20):20s}  turns {turns}")
        for c in input("  > ").strip().upper():
            if c in "WSDA" and turns:
                cur = min(108.0, max(88.0, round(cur + {"W": 1, "S": -1, "D": 0.2, "A": -0.2}[c], 1)))
                turns -= 1
                if abs(cur - target) < 0.05:
                    print(f"Good job! Locked on {target:.1f} MHz.")
                    return (True, {})
    print(f"The battery died at {cur:.1f} MHz.")
    return (False, {})


def play(name, tier, game):
    """Run one action mini game in the console. Returns (win, extra)."""
    fn = {"Panic Typing": panic_typing, "Heartbeat Stealth": heartbeat, "Quick-Draw Reaction": quick_draw,
          "Pick the Lock": pick_lock, "Hotwire the Vehicle": hotwire, "Steady Hand": steady_hand}.get(name)
    if fn:
        return fn(tier)
    if name == "Backpack Packing":
        return backpack(tier, game.pack)
    if name == "Radio Frequency Tuning":
        return radio(tier, "BATTERIES" in game.flags)
    raise KeyError(name)
