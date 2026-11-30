"""Version 4 action mini games: the team's 8 reflex, puzzle and resource games, and where each plays in the story.

They replace the 10 step-by-step "realistic" mini games from version 2. Failure never ends the game:
it costs health, time, fuel, an item (the crowbar breaks) or makes NOISE (the ALERTED flag makes your
next choice one exposure level riskier). On EASY a failure costs nothing.
"""

# Items for Backpack Packing: name, slots, score value, effect (applied when packed)
PACK_ITEMS = [
    {"name": "Medkit", "slots": 3, "value": 9, "effect": {"flag": "MED_KIT"}, "label": "cures an infection before symptoms (90%)"},
    {"name": "Fuel can", "slots": 4, "value": 7, "effect": {"fuel": 5}, "label": "+5 gal fuel"},
    {"name": "Water jug", "slots": 3, "value": 6, "effect": {"water": 15}, "label": "+15 water"},
    {"name": "Crowbar", "slots": 4, "value": 6, "effect": {"flag": "CROWBAR"}, "label": "pries open a locked door once (then it breaks)"},
    {"name": "Canned food", "slots": 2, "value": 5, "effect": {"food": 10}, "label": "+10 food"},
    {"name": "Bandages", "slots": 1, "value": 3, "effect": {"heal": 5}, "label": "+5 health"},
    {"name": "Energy bars", "slots": 1, "value": 3, "effect": {"food": 5}, "label": "+5 food"},
    {"name": "Batteries", "slots": 1, "value": 2, "effect": {"flag": "BATTERIES"}, "label": "+2 turns in Radio Frequency Tuning"},
]
PACK_SLOTS = {"EASY": 12, "NORMAL": 10, "HARD": 8}
PACK_SECONDS = {"EASY": 40, "NORMAL": 30, "HARD": 20}
PACK_WIN_SHARE = 0.8   # win = at least 80% of the best possible value


def best_pack(slots):
    """0/1 knapsack over PACK_ITEMS (deterministic: ties keep the earlier item order)."""
    n = len(PACK_ITEMS)
    best = {0: (0, [])}
    table = [(0, [])] * (slots + 1)
    for i, it in enumerate(PACK_ITEMS):
        new = list(table)
        for s in range(it["slots"], slots + 1):
            v, items = table[s - it["slots"]]
            if v + it["value"] > new[s][0]:
                new[s] = (v + it["value"], items + [it["name"]])
        table = new
    return max(table, key=lambda x: x[0])


# name, category, best for, goal, how it works (browser), console version, tiers, win text, fail text, fx
GAMES = [
    {"name": "Panic Typing", "category": "Reflex", "best_for": "Barricades, chases, holding a door",
     "goal": "Type the barricade words before they break in.",
     "how": "Type the words you see, then press Enter.",
     "tiers": "EASY 3 words, 9 s | NORMAL 4 words, 6 s | HARD 5 words, 5 s",
     "win_text": "The door holds. +5 health from the rest behind it",
     "fail_text": "They break through: -10 health and NOISE",
     "fx": {"win": {"heal": 5}, "fail": {"harm": 10, "alert": True, "reason": "they forced the door open"}}},
    {"name": "Heartbeat Stealth", "category": "Reflex", "best_for": "Sneaking past a horde, hiding",
     "goal": "Sneak past the horde.",
     "how": "Press SPACE when the marker is in the quiet zone. Each good press is a step.",
     "tiers": "EASY 3 steps, 2 mistakes allowed, wide zone | NORMAL 4 steps, 1 mistake | HARD 5 steps, no mistakes, fast marker",
     "win_text": "You slip past. Saves 1 h",
     "fail_text": "They hear you: -5 health and NOISE",
     "fx": {"win": {"saved": 1}, "fail": {"harm": 5, "alert": True, "reason": "a loose step gave you away"}}},
    {"name": "Quick-Draw Reaction", "category": "Reflex", "best_for": "Fights and close calls",
     "goal": "Strike the instant you see STRIKE NOW!",
     "how": "Wait, then press SPACE when STRIKE NOW! flashes. Not before.",
     "tiers": "EASY 1.0 s to react, one flinch forgiven | NORMAL 0.8 s | HARD 0.6 s",
     "win_text": "You strike first. Saves 1 h",
     "fail_text": "It gets a hand on you: -12 health and NOISE",
     "fx": {"win": {"saved": 1}, "fail": {"harm": 12, "alert": True, "reason": "it got a hand on you (deep scratch)"}}},
    {"name": "Pick the Lock", "category": "Puzzle", "best_for": "Pharmacies, lockers, bunkers, locked cabinets",
     "goal": "Crack the 3-digit code (no repeated digits).",
     "how": "Type a guess. Clues show digits in the right spot and digits in the wrong spot.",
     "tiers": "EASY 6 guesses | NORMAL 5 guesses | HARD 4 guesses",
     "win_text": "It opens: a medkit and +10 food",
     "fail_text": "The alarm goes off: +1 h hiding and NOISE (a crowbar pries it open instead, then breaks)",
     "crowbar": True,
     "fx": {"win": {"flag": "MED_KIT", "food": 10}, "fail": {"hours": 1, "alert": True, "reason": "the keypad alarm went off and you hid until it stopped"}}},
    {"name": "Hotwire the Vehicle", "category": "Puzzle", "best_for": "Abandoned cars and trucks, a car that won't start",
     "goal": "Start the car.",
     "how": "Unscramble each wire's tag, then click the wire and its terminal. Never touch the FRAYED wire.",
     "tiers": "EASY 4 moves, easy tags | NORMAL 3 moves | HARD 3 moves, harder tags",
     "win_text": "The engine turns over: a working vehicle and 2 h saved",
     "fail_text": "Sparks and a blaring horn: +1 h, -5 health and NOISE",
     "fx": {"win": {"saved": 2, "vehicle": True}, "fail": {"hours": 1, "harm": 5, "alert": True, "reason": "sparks and a blaring horn drew them in"}}},
    {"name": "Backpack Packing", "category": "Puzzle", "best_for": "Scavenging stores, houses and supply rooms",
     "goal": "Pack the most useful load.",
     "how": "Click items to pack (each uses slots), then press Done.",
     "tiers": "EASY 12 slots, 40 s | NORMAL 10 slots, 30 s | HARD 8 slots, 20 s. Win = at least 80% of the best possible load",
     "win_text": "A smart load (you keep every item you packed)",
     "fail_text": "Too slow: you leave with nothing and make NOISE",
     "fx": {"win": {"pack": True}, "fail": {"alert": True, "reason": "you took too long and they found you"}}},
    {"name": "Steady Hand", "category": "Resource", "best_for": "Wounds, bites, medics",
     "goal": "Stitch the wound.",
     "how": "Press SPACE when the shrinking ring touches the green circle.",
     "tiers": "EASY 6 stitches, 3 mistakes allowed, wide circle | NORMAL 8 stitches, 2 mistakes | HARD 10 stitches, 1 mistake, faster ring",
     "win_text": "Clean stitches: +10 health (and if you were bitten, you find the bite now)",
     "fail_text": "The stitches tear: -8 health",
     "fx": {"win": {"heal": 10, "reveal": True}, "fail": {"harm": 8, "reason": "the stitches tore and it bled"}}},
    {"name": "Radio Frequency Tuning", "category": "Resource", "best_for": "Radios, broadcasts, calling for help",
     "goal": "Tune to the rescue frequency.",
     "how": "Use the dial buttons or W/S (±1.0) and A/D (±0.2). Each turn uses battery.",
     "tiers": "EASY 12 turns | NORMAL 9 turns | HARD 7 turns, more static. Batteries from Backpack Packing add 2 turns",
     "win_text": "Clear contact: route intel and 2 h saved",
     "fail_text": "The battery dies: +1 h",
     "fx": {"win": {"saved": 2, "flag": "RADIO_INTEL"}, "fail": {"hours": 1, "reason": "the battery died before you found the signal"}}},
]

# where each game plays in the story: (scene, option letter, game, why)
PLACEMENT = {
    "NYC": [("NYC-01M", "A", "Quick-Draw Reaction", "Infected lunge at you as you run for the bridge"),
            ("NYC-01N", "B", "Panic Typing", "Barricading the diner doors"),
            ("NYC-03N", "D", "Backpack Packing", "Packing what you can carry from the big-box store"),
            ("NYC-04M", "D", "Heartbeat Stealth", "Staying silent in the ditch while the crowd passes"),
            ("NYC-04N", "C", "Hotwire the Vehicle", "The semi's ignition is jammed: hotwire it"),
            ("NYC-06N", "B", "Pick the Lock", "The armory locker has a keypad"),
            ("NYC-CB1", "B", "Steady Hand", "Cleaning and closing the cut on your arm"),
            ("NYC-R2", "C", "Radio Frequency Tuning", "Tuning in the meteorologist's broadcast")],
    "BOS": [("BOS-01M", "A", "Quick-Draw Reaction", "Something grabs at you on the run to the airport"),
            ("BOS-02M", "D", "Radio Frequency Tuning", "Holding the DJ's fading signal"),
            ("BOS-03M", "C", "Pick the Lock", "The pharmacy's locked drug cabinet"),
            ("BOS-03N", "A", "Panic Typing", "Barricading the visitor center"),
            ("BOS-06N", "C", "Heartbeat Stealth", "Sneaking through the kitchen"),
            ("BOS-R1", "D", "Backpack Packing", "Packing supplies from the empty cabins"),
            ("BOS-CB2", "A", "Steady Hand", "Cleaning and closing the hitchhiker's cut")],
    "PIT": [("PIT-01M", "A", "Heartbeat Stealth", "Slipping onto the incline railway unseen"),
            ("PIT-03N", "B", "Pick the Lock", "The meat locker has a keypad lock"),
            ("PIT-04M", "C", "Backpack Packing", "Packing the storage room's gas cans and water"),
            ("PIT-W1", "B", "Panic Typing", "Locking the car doors as they reach you"),
            ("PIT-W1", "D", "Quick-Draw Reaction", "Fighting your way to the car with a tire iron"),
            ("PIT-04N", "F", "Steady Hand", "Holding still while the medics clean the bite"),
            ("PIT-07N", "E", "Radio Frequency Tuning", "Finding the gate's emergency frequency")],
    "SLC": [("SLC-02M", "D", "Backpack Packing", "Grabbing groceries while the infected are frozen"),
            ("SLC-02N", "D", "Heartbeat Stealth", "Sneaking in through the side door"),
            ("SLC-03M", "C", "Pick the Lock", "The medical boxes are in a coded case"),
            ("SLC-04M", "A", "Hotwire the Vehicle", "Starting an abandoned truck at the back of the lot"),
            ("SLC-04M", "D", "Quick-Draw Reaction", "Grabbing from the trailer in the middle of the fight"),
            ("SLC-06M", "E", "Radio Frequency Tuning", "Finding the ski-patrol channel"),
            ("SLC-W2", "A", "Panic Typing", "Locking up as the raiders close in"),
            ("SLC-CB2", "A", "Steady Hand", "Cleaning the swollen hand")],
    "JAC": [("JAC-01M", "C", "Quick-Draw Reaction", "An infected lunges as you run to the sheriff"),
            ("JAC-01N", "A", "Heartbeat Stealth", "Hiding at the refuge visitor center"),
            ("JAC-03N", "F", "Steady Hand", "Holding still for the medic"),
            ("JAC-04M", "C", "Hotwire the Vehicle", "The battery died in the barn: hotwire the old farm truck"),
            ("JAC-06N", "B", "Backpack Packing", "Packing the freezer haul"),
            ("JAC-R1", "A", "Pick the Lock", "The mine's tool cage has a combination lock"),
            ("JAC-CB2", "C", "Radio Frequency Tuning", "Signaling the pilot back")],
    "SEA": [("SEA-01M", "A", "Backpack Packing", "Stocking up at the grocery store"),
            ("SEA-02M", "C", "Pick the Lock", "The hospital's drug cabinet"),
            ("SEA-03N", "D", "Heartbeat Stealth", "Through the fence to the pumps"),
            ("SEA-05M", "D", "Hotwire the Vehicle", "The battery is dead in the record cold: hotwire it"),
            ("SEA-06N", "F", "Steady Hand", "Holding still while the medic treats the bite"),
            ("SEA-07N", "D", "Quick-Draw Reaction", "Running for another entrance"),
            ("SEA-W1", "C", "Panic Typing", "Locking every door before they reach the car")],
    "AUS": [("AUS-01M", "D", "Backpack Packing", "The warehouse store stock-up"),
            ("AUS-04M", "D", "Heartbeat Stealth", "Sneaking into their camp"),
            ("AUS-05M", "B", "Pick the Lock", "The factory office safe"),
            ("AUS-05N", "F", "Steady Hand", "The ski patrol medic needs you to hold still"),
            ("AUS-06N", "B", "Quick-Draw Reaction", "A sentry swings at you on the gangway"),
            ("AUS-07M", "E", "Radio Frequency Tuning", "Raising the captain's cousin on the radio"),
            ("AUS-07N", "B", "Panic Typing", "Jamming the fence gap shut behind you")],
}
