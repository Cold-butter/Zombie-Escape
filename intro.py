"""Zombie Escape: intro sequence for the terminal game.

An intercepted Emergency Broadcast / CDC terminal log that starts clean and degrades as the outbreak worsens.
Built-in libraries only: sys, time, random, os, and winsound on Windows (with a safe fallback everywhere else).

Readability rule: every static glitch is a temporary flicker that resolves into the exact original letter.
Once a line finishes typing, every word of the backstory is shown exactly as written.

Run on its own with:  python intro.py      (play.py runs it before the main menu; use --no-intro to skip)
"""
import os
import random
import sys
import time

try:                      # Windows: real beeps. Everywhere else: the terminal bell, or silence
    import winsound
except ImportError:       # macOS / Linux
    winsound = None

GLYPHS = "#%~@"
WIDTH = 74

PARTS = [
    {   # Part 1: clean signal, 0% corruption
        "title": "USDA / CDC AGRICULTURAL BULLETIN",
        "stamp": "LOG 01 // DAY -21 // 06:12 CST // SIGNAL: CLEAN",
        "corruption": 0.0,
        "text": ("The outbreak began in rural Nebraska, where an unfamiliar fungus spread through corn used as cattle feed. "
                 "The organism survived digestion and established itself in the animals’ nervous and glandular tissues. "
                 "Infected cattle showed no obvious symptoms, allowing them to pass inspection before their meat entered the national food supply."),
    },
    {   # Part 2: minor interference, about 15% corruption
        "title": "CDC EPIDEMIOLOGICAL UPDATE // URGENT",
        "stamp": "LOG 02 // DAY -9 // 23:47 CST // SIGNAL: INTERFERENCE",
        "corruption": 0.15,
        "text": ("Humans and household pets were initially exposed by eating contaminated beef or handling it during preparation. "
                 "Many animals became asymptomatic carriers, harboring the infection in their saliva without developing the neurological illness seen in humans. "
                 "Once the organism adapted to its new hosts, bites and other contact with infected saliva became the primary means of transmission."),
    },
    {   # Part 3: heavy degradation, about 40% corruption
        "title": "CIVIL EMERGENCY BROADCAST",
        "stamp": "LOG 03 // DAY 0 // 04:03 CST // SIGNAL: FAILING",
        "corruption": 0.40,
        "text": ("For several days, infected people appeared healthy while the fungus spread along their peripheral nerves and into the brain. "
                 "The first symptoms—fever, confusion, agitation, and loss of impulse control—were easily mistaken for an acute illness or drug-induced psychosis. "
                 "The final stage brought catastrophic neurological damage: victims became violently aggressive, largely unresponsive to pain, and driven to attack anyone nearby."),
    },
]


class Settings:
    def __init__(self):
        self.mute = False
        self.skip = False


# ------------------------------------------------------------------ sound (never crashes)
def _beep(freq, ms, s):
    if s.mute:
        return
    try:
        if winsound is not None:
            winsound.Beep(int(freq), int(ms))
        else:
            sys.stdout.write("\a")
            sys.stdout.flush()
            time.sleep(ms / 1000.0)
    except Exception:      # no audio device, or the terminal refuses: stay silent
        pass


def chime(s):
    """A clean opening chime (Part 1)."""
    for f in (880, 1320):
        _beep(f, 120, s)


def ebs_alarm(s, long=False):
    """The Emergency Broadcast System two-tone alert (Parts 2 and 3)."""
    if s.mute:
        return
    if winsound is None:   # a terminal bell is the only sound we can make here
        _beep(0, 150, s)
        return
    for _ in range(3 if long else 1):
        _beep(853, 260, s)
        _beep(960, 260, s)


def static_click(s):
    """A very short, low-frequency static chirp."""
    if s.mute or winsound is None:   # \a on every flicker would be unbearable; stay quiet off Windows
        return
    try:
        winsound.Beep(random.randint(110, 240), random.randint(12, 22))
    except Exception:
        pass


# ------------------------------------------------------------------ screen helpers
def clear():
    os.system("cls" if os.name == "nt" else "clear")


def border(warn=False):
    if not warn:
        return "+" + "-" * (WIDTH - 2) + "+"
    tag = " [SIGNAL UNSTABLE] "
    left = (WIDTH - 2 - len(tag)) // 2
    return "+" + "-" * left + tag + "-" * (WIDTH - 2 - left - len(tag)) + "+"


def wrap(text, width):
    words, lines, line = text.split(" "), [], ""
    for w in words:
        if len(line) + len(w) + (1 if line else 0) > width:
            lines.append(line)
            line = w
        else:
            line = f"{line} {w}" if line else w
    if line:
        lines.append(line)
    return lines


def type_line(line, corruption, s):
    """Typewriter effect. Corruption adds brief static flickers that always resolve to the real letter."""
    out = sys.stdout
    out.write("| ")
    for ch in line:
        if s.skip:
            out.write(ch)
            continue
        if corruption and ch != " " and random.random() < corruption * 0.45:
            for _ in range(random.randint(1, 2 if corruption < 0.3 else 3)):   # flicker...
                out.write(random.choice(GLYPHS))
                out.flush()
                static_click(s)
                time.sleep(random.uniform(0.02, 0.05))
                out.write("\b")
        out.write(ch)                                                          # ...then the exact letter
        out.flush()
        delay = 0.022
        if corruption and random.random() < corruption * 0.25:                 # slight stutter
            delay += random.uniform(0.06, 0.16 + corruption * 0.3)
        time.sleep(delay)
    out.write(" " * (WIDTH - 3 - len(line)) + "|\n")
    out.flush()


def transmission(part, n, s):
    clear()
    warn = part["corruption"] >= 0.3
    if n == 1:
        chime(s)
    else:
        ebs_alarm(s, long=warn)
    print(border(warn))
    head = f" INTERCEPTED TRANSMISSION {n}/3 // {part['title']}"
    print("|" + head[: WIDTH - 2].ljust(WIDTH - 2) + "|")
    print("|" + (" " + part["stamp"])[: WIDTH - 2].ljust(WIDTH - 2) + "|")
    print(border(warn))
    for line in wrap(part["text"], WIDTH - 4):
        type_line(line, part["corruption"], s)
    print(border(warn))


def ask_options(s):
    clear()
    print(border())
    print("|" + " ZOMBIE ESCAPE // EMERGENCY ARCHIVE".ljust(WIDTH - 2) + "|")
    print(border())
    try:
        a = input(" [MUTE AUDIO? Y/N] ").strip().lower()
        s.mute = a.startswith("y")
        b = input(" [PRESS S TO SKIP, OR ENTER TO WATCH] ").strip().lower()
        s.skip = b.startswith("s")
    except EOFError:          # no keyboard (e.g. piped input): show it quietly and instantly
        s.mute, s.skip = True, True


def pause(prompt, s):
    if s.skip:
        return
    try:
        input(f"\n {prompt}")
    except EOFError:
        pass


def run_intro():
    s = Settings()
    ask_options(s)
    if s.skip:
        clear()
        print(" Transmission archive skipped.\n")
        return
    for i, part in enumerate(PARTS, 1):
        transmission(part, i, s)
        if i < len(PARTS):
            pause("[PRESS ENTER TO DECRYPT NEXT LOG...]", s)
    # the last broadcast cuts off into the main menu
    time.sleep(0.8)
    sys.stdout.write("\n " + "".join(random.choice(GLYPHS) for _ in range(WIDTH - 4)) + "\n")
    sys.stdout.write(" [CARRIER LOST]\n")
    sys.stdout.flush()
    static_click(s)
    time.sleep(1.2)
    clear()


if __name__ == "__main__":
    run_intro()
