"""New storylines for Zombie Escape v6 (scenario design only; no game build).

Real data per stop comes from stops.json (Census density, NOAA January normals, CDC SVI 2022, share aged 65+,
and the game's SEIR model run on that data). Every multiplier, threshold and point value below is a GAME-DESIGN
ASSUMPTION (fictional), labeled as such in the docs.
"""
import json, math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

S = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "stops.json")))
AVG65 = 16.1   # average share aged 65+ across the game's 44 counties (CDC SVI 2022 layer)

# ---------------------------------------------------------------- rules (assumptions)
RULES = {
    7: dict(fast_mult=1.25, safe_mult=0.6, safe_hours=2.0, safe_fuel=15, surprise_base=0.10, surprise_k=1.2, surprise_cap=0.60,
            scarce_I=1.0, scarce_day=0.04, scarce_svi=0.20, cold_hp=(1.0, 2.0), cold_water=1.0, companion=1.5),
    5: dict(fast_mult=1.25, safe_mult=0.6, safe_hours=1.5, safe_fuel=15, surprise_base=0.15, surprise_k=1.5, surprise_cap=0.70,
            scarce_I=1.0, scarce_day=0.07, scarce_svi=0.20, cold_hp=(1.5, 3.0), cold_water=1.5, companion=1.5),
}


def word(I):
    return "Low" if I < 0.03 else "Moderate" if I < 0.1 else "High" if I < 0.25 else "Severe"


def surprise_p(mode, I):
    r = RULES[mode]
    return min(r["surprise_cap"], r["surprise_base"] + r["surprise_k"] * I)


def supply(mode, I, day, svi):
    r = RULES[mode]
    return max(0.35, min(1.0, 1 - r["scarce_I"] * I - r["scarce_day"] * (day - 1) - r["scarce_svi"] * (svi or 0)))


def cold_tier(t):
    return "Bitter" if t < 25 else "Cold" if t <= 32 else None


def short(label):
    return label.split(",")[0].split(" (")[0].replace(" safe zone", "").replace(" approach", "").strip()


def news(s, mode):
    return f"{s['county']}, {s['state']}: {s['word']} and {s['trend']}"


# ---------------------------------------------------------------- option helper
def o(letter, text, rating, fx, extra=None):
    d = {"letter": letter, "text": text, "rating": rating, "fx": fx}
    if extra:
        d.update(extra)
    return d


# ---------------------------------------------------------------- 1. route choice (one per leg)
def route_choice(mode, code, i, a, b):
    r = RULES[mode]
    nb = short(b["label"])
    dense = b["density"] >= 1000
    cold = cold_tier(b["tavg"])
    hi = b["word"] in ("High", "Severe")
    lines = [f"{nb} is {b['leg_in']:,} miles ahead. Radio: {b['county']}, {b['word']} and {b['trend']}."]
    if dense:
        lines.append(f"The interstate runs through a county of {b['density']:,} people per square mile.")
    elif cold and (b["snow"] or 0) >= 10:
        lines.append(f"January snowfall there averages {b['snow']} in.")
    elif cold:
        lines.append(f"January there averages {b['tavg']}°F.")
    else:
        lines.append("The back roads add hours but skip the town center.")
    A = o("A", "Interstate straight through", "RISKY" if hi else "OKAY",
          f"On schedule · danger ×{r['fast_mult']} this leg · surprise odds ×{r['fast_mult']}")
    B = o("B", "Back roads around town", "BEST" if hi else "OKAY",
          f"+{r['safe_hours']:g} h · +{r['safe_fuel']}% fuel · danger ×{r['safe_mult']} · town finds −25%")
    k = (i + len(code)) % 3
    if cold and (b["snow"] or 0) >= 10 and k == 0:
        C = o("C", "Wait for a plow, then the interstate", "WORST",
              "+4 h parked · cold costs health and water unless the heater runs (fuel)")
    elif k == 1 or not hi:
        C = o("C", "Follow a convoy; a driver rides with you", "OKAY",
              f"+1 h · danger ×0.8 · passenger: food and water drain ×{r['companion']} until {nb} · they share 1 item")
    else:
        C = o("C", "Drive the interstate at night, lights off", "RISKY",
              "−2 h · danger ×0.7 · crash chance doubles (injury 20%, −15 health)")
    if C["text"].startswith("Drive the interstate at night"):
        D = o("D", "Follow a convoy; a driver rides with you", "OKAY",
              f"+1 h · danger ×0.8 · passenger: food and water drain ×{r['companion']} until {nb} · they share 1 item")
    else:
        D = o("D", "Drive the interstate at night, lights off", "RISKY",
              "−2 h · danger ×0.7 · crash chance doubles (injury 20%, −15 health)")
    return {"id": f"{code}-R{i + 1}", "title": f"Fork Before {nb}", "text": " ".join(lines), "options": [A, B, C, D],
            "data": f"{b['county']}, {b['state']}: {b['density']:,}/sq mi · Jan {b['tavg']}°F · SVI {b['svi']:.2f} · 65+ {b['pct65']}%"}


# ---------------------------------------------------------------- 2. surprise scenes (odds from the county's infectious share)
SURPRISE = [
    # id, title, min danger, cold only, text, options
    ("SX-01", "Blocked Road", "Low", False, "A jackknifed semi blocks both lanes. Something moves in the trailer.",
     [o("A", "Back up and take the frontage road", "BEST", "+1 h · +1 gal fuel"),
      o("B", "Squeeze past on the shoulder", "RISKY", "Injury 25%, −15 health · on schedule"),
      o("C", "Search the cab for supplies", "WORST", "+10 food · exposure HIGH, injury 40%, −20 health"),
      o("D", "Wait for a tow crew to clear it", "OKAY", "+1.5 h · exposure medium")]),
    ("SX-02", "Horde at the Gas Station", "High", False, "The pumps work, but a dozen infected shuffle between them.",
     [o("A", "Leave and find another station", "BEST", "+1.5 h · +1 gal fuel"),
      o("B", "Honk to draw them off, then fill up", "RISKY", "+8 gal fuel · injury 30%, −15 health"),
      o("C", "Fill up fast and hope", "WORST", "+12 gal fuel · exposure HIGH, injury 50%, −20 health"),
      o("D", "Siphon from a car at the edge of the lot", "RISKY", "+5 gal fuel · injury 20%, −10 health")]),
    ("SX-03", "Car Alarm", "Moderate", False, "You bump a parked SUV. Its alarm screams down the empty street.",
     [o("A", "Drive away now", "BEST", "+0.5 h · NOISE next scene"),
      o("B", "Smash the horn wires to stop it", "OKAY", "Injury 15%, −10 health"),
      o("C", "Wait to see what comes", "WORST", "+1 h · exposure HIGH"),
      o("D", "Kill your lights and coast around the corner", "OKAY", "+0.5 h · injury 10%, −5 health")]),
    ("SX-04", "Ambush at the Rest Stop", "Moderate", False, "Two men wave you into the rest stop. One holds a tire iron behind his back.",
     [o("A", "Keep driving", "BEST", "No cost"),
      o("B", "Stop, but keep the engine running", "RISKY", "50%: trade (+5 water); 50%: −10 food, injury 20%"),
      o("C", "Get out and talk", "WORST", "Lose 1 item · injury 35%, −15 health"),
      o("D", "Turn around and take the last exit", "OKAY", "+1 h · −1 gal fuel")]),
    ("SX-05", "Overturned School Bus", "High", False, "A bus lies on its side. The windows are dark, and the doors are open.",
     [o("A", "Steer wide and keep going", "BEST", "+0.5 h"),
      o("B", "Grab the first-aid kit by the driver's seat", "RISKY", "+Medkit · injury 30%, −15 health"),
      o("C", "Climb in to check for survivors", "WORST", "+1.5 h · exposure HIGH, infection risk ×2"),
      o("D", "Honk from the car to see if anyone answers", "RISKY", "NOISE next scene · 30%: +5 food")]),
    ("SX-06", "Sirens Drawing Them", "High", False, "An ambulance siren loops on a dead battery. The infected are walking toward it, and toward you.",
     [o("A", "Turn off and wait in a side lot", "OKAY", "+1 h · exposure LOW"),
      o("B", "Drive through before the crowd forms", "RISKY", "On schedule · injury 25%, −10 health"),
      o("C", "Use the noise: loot the pharmacy nearby", "RISKY", "+Medicine · +1 h · exposure HIGH"),
      o("D", "Take a side street the long way around", "BEST", "+1 h · −1 gal fuel")]),
    ("SX-07", "Bridge Out", "Low", False, "The bridge deck has collapsed into the river. The detour sign points into a dark neighborhood.",
     [o("A", "Follow the detour sign", "OKAY", "+1 h · exposure MEDIUM"),
      o("B", "Backtrack to the last exit", "BEST", "+2 h · +2 gal fuel"),
      o("C", "Cross the rail bridge on foot with your bag", "WORST", "Lose the car · −3 h saved · injury 40%"),
      o("D", "Wait for a Guard truck to lead a crossing", "OKAY", "+3 h · exposure medium")]),
    ("SX-08", "Pileup on the Ice", "Low", True, "Black ice. Cars ahead slide into a pileup, and you're next.",
     [o("A", "Brake gently and steer for the snowbank", "BEST", "Injury 10%, −5 health · +0.5 h"),
      o("B", "Brake hard", "RISKY", "Injury 35%, −15 health · car damaged (+20% fuel use)"),
      o("C", "Swerve into the median", "WORST", "Injury 50%, −20 health · stuck +2 h in the cold"),
      o("D", "Ease off the gas and ride the rumble strip", "OKAY", "Injury 20%, −10 health · car −10")]),
    ("SX-09", "Crowd at the Pharmacy", "High", False, "People are fighting over the last shelf of medicine. Some of them are coughing.",
     [o("A", "Leave it", "BEST", "No cost"),
      o("B", "Trade food for one box of pills", "OKAY", "−10 food · +Medicine · exposure MEDIUM"),
      o("C", "Push to the front", "WORST", "+Medicine · injury 30%, infection risk ×2"),
      o("D", "Wait for the crowd to thin out", "RISKY", "+2 h · 50%: medicine")]),
    ("SX-10", "Fire in the Lanes", "Moderate", False, "Smoke rolls across the highway from a burning warehouse. You can't see the lanes.",
     [o("A", "Pull over until it clears", "OKAY", "+1.5 h · exposure LOW"),
      o("B", "Drive slowly through the smoke", "RISKY", "Injury 20%, −10 health"),
      o("C", "Take the frontage road", "BEST", "+1 h · +1 gal fuel"),
      o("D", "Push through fast with the windows up", "WORST", "Injury 35%, −15 health · car −10")]),
    ("SX-11", "Fake Roadblock", "High", False, "Cones and a hand-painted sign: TOLL, FOOD ONLY. Three people with bats wait behind it.",
     [o("A", "Pay the toll", "OKAY", "−15 food"),
      o("B", "Turn around and take back roads", "BEST", "+1.5 h · +2 gal fuel"),
      o("C", "Floor it through the cones", "RISKY", "Injury 30%, −15 health · on schedule"),
      o("D", "Talk them down to a smaller toll", "RISKY", "−8 food · injury 20%, −10 health")]),
    ("SX-12", "Horde in the Underpass", "Severe", False, "The underpass is packed shoulder to shoulder. They haven't seen you yet.",
     [o("A", "Reverse slowly and find another way", "BEST", "+1.5 h"),
      o("B", "Wait for them to drift", "OKAY", "+2 h · exposure MEDIUM"),
      o("C", "Ram through", "WORST", "Injury 60%, −25 health · car damaged"),
      o("D", "Honk from a distance to draw them out", "RISKY", "+1 h · NOISE · injury 25%, −10 health")]),
    ("SX-13", "Dark Exit", "Moderate", False, "Every light at the exit is out. You need gas, and the station's door hangs open.",
     [o("A", "Skip it and drive on", "OKAY", "−1 gal fuel buffer"),
      o("B", "Siphon from a car in the lot", "OKAY", "+5 gal fuel · +1 h · injury 15%"),
      o("C", "Go inside for the cash-register keys", "RISKY", "+10 gal fuel · exposure HIGH"),
      o("D", "Check the lost-and-found box by the door", "OKAY", "+0.5 h · 50%: a coat")]),
    ("SX-14", "Whiteout", "Low", True, "Snow erases the road. Your wipers can't keep up.",
     [o("A", "Pull over with the engine running", "OKAY", "+2 h · −1.5 gal fuel (heater) · no cold damage"),
      o("B", "Creep along at 15 mph", "RISKY", "+1 h · injury 20%, −10 health"),
      o("C", "Shut off the engine and wait", "WORST", "+2 h · cold costs health and water each hour"),
      o("D", "Follow a truck's taillights closely", "RISKY", "On schedule · crash chance doubles")]),
]

# ---------------------------------------------------------------- 3. helping scenes (stops with a high 65+ share)
HELP = [
    ("HX-01", "Stalled Couple", "An older couple stands by a dead sedan. He is shivering; she asks for a ride to the next town.",
     [o("A", "Give them a ride", "OKAY", "+1 h · passengers to next stop: food and water drain ×2 · +80 bonus points · they give you a coat"),
      o("B", "Give them water and directions", "OKAY", "−10 water · +30 bonus points"),
      o("C", "Drive past", "BEST", "No cost · −20 bonus points"),
      o("D", "Drive them to the shelter at the next exit", "OKAY", "+1.5 h · +60 bonus points")]),
    ("HX-02", "Oxygen Tank", "A man on oxygen waves from his porch. His tank is almost empty, and the clinic is 20 minutes away.",
     [o("A", "Drive him to the clinic", "OKAY", "+1.5 h · +100 bonus points · clinic gives you a medkit"),
      o("B", "Call his number on the radio for help", "OKAY", "+0.5 h · +30 bonus points"),
      o("C", "Keep going", "BEST", "No cost"),
      o("D", "Give him water and a blanket", "OKAY", "−10 water · +40 bonus points")]),
    ("HX-03", "Retirement Home Bus", "A retirement home bus is out of gas. Twelve residents wait inside, and the driver is gone.",
     [o("A", "Give the bus 5 gallons", "OKAY", "−5 gal fuel · +120 bonus points · a resident gives you a map (shows the next 2 counties' danger)"),
      o("B", "Drive the bus to the shelter yourself", "WORST", "+3 h · exposure MEDIUM · +200 bonus points"),
      o("C", "Tell them where the shelter is", "BEST", "+10 bonus points"),
      o("D", "Lead the bus to the shelter in your car", "OKAY", "+2 h · −3 gal fuel · +150 bonus points")]),
    ("HX-04", "Lost Husband", "A woman says her husband wandered off; he has memory loss. Fresh footprints lead toward the tree line.",
     [o("A", "Help her search", "RISKY", "+1.5 h · exposure MEDIUM · +100 bonus points · she gives you 10 food"),
      o("B", "Search from the car with your horn", "OKAY", "+0.5 h · NOISE · +40 bonus points"),
      o("C", "Wish her luck and leave", "BEST", "No cost"),
      o("D", "Radio the Guard to look for him", "OKAY", "+0.5 h · +30 bonus points")]),
    ("HX-05", "Old Mechanic", "An old mechanic offers to fix your car if you carry his heavy toolbox to his truck.",
     [o("A", "Carry it", "OKAY", "+0.5 h · injury 10% · car fixed: fuel use −10% for the rest of the trip · +40 bonus points"),
      o("B", "Pay him in food instead", "OKAY", "−10 food · car fixed"),
      o("C", "No time", "BEST", "No cost"),
      o("D", "Give him and his toolbox a ride", "OKAY", "Passenger to next stop (food and water ×1.5) · car fix kit · +50 bonus points")]),
    ("HX-06", "Porch Light", "A porch light blinks SOS. Inside, an older woman can't reach her medicine on a high shelf.",
     [o("A", "Go in and help", "RISKY", "+0.5 h · exposure MEDIUM · +60 bonus points · she gives you 10 water"),
      o("B", "Leave water at the door", "OKAY", "−10 water · +20 bonus points"),
      o("C", "Drive on", "BEST", "No cost"),
      o("D", "Honk and wait to see who comes out", "RISKY", "+0.5 h · NOISE next scene · +20 bonus points")]),
    ("HX-07", "Veteran's Truck", "A veteran in his 70s is stuck in a ditch. He offers half his diesel if you pull him out.",
     [o("A", "Tow him out", "OKAY", "+1 h · +6 gal fuel · +60 bonus points"),
      o("B", "Give him a ride; leave the truck", "OKAY", "Passenger to next stop (food and water ×1.5) · +6 gal fuel · +80 bonus points"),
      o("C", "Leave", "BEST", "No cost"),
      o("D", "Give him 2 gallons from your tank", "OKAY", "−2 gal fuel · +50 bonus points")]),
    ("HX-08", "Church Shelter", "A church shelter of older residents needs someone to haul water from the pump down the street.",
     [o("A", "Haul water for an hour", "OKAY", "+1 h · exposure MEDIUM · +80 bonus points · a hot meal (+15 food)"),
      o("B", "Leave two jugs and go", "OKAY", "−15 water · +40 bonus points"),
      o("C", "Keep moving", "BEST", "No cost"),
      o("D", "Drop off food instead", "OKAY", "−10 food · +40 bonus points")]),
    ("HX-09", "Snowed-In Farmhouse", "Smoke rises from a farmhouse buried to the windows. An older farmer is shoveling alone.",
     [o("A", "Shovel with him", "OKAY", "+1.5 h · cold costs health unless you have a coat · +80 bonus points · he gives you a coat"),
      o("B", "Leave food on the porch", "OKAY", "−10 food · +30 bonus points"),
      o("C", "Drive by", "BEST", "No cost"),
      o("D", "Tell the plow crew where he is", "OKAY", "+0.5 h · +40 bonus points")]),
    ("HX-10", "Pharmacist", "A retired pharmacist is giving out insulin and antibiotics. She needs a driver to the next town.",
     [o("A", "Drive her there", "OKAY", "Passenger to next stop (food and water ×1.5) · +Medicine · +100 bonus points"),
      o("B", "Trade for antibiotics", "OKAY", "−10 food · +Medicine"),
      o("C", "Pass", "BEST", "No cost"),
      o("D", "Give her directions and some water", "OKAY", "−5 water · +40 bonus points")]),
]

# ---------------------------------------------------------------- 4. cold scenes (January normal ≤ 32°F)
COLD = [
    ("CX-01", "Night in the Car", "It's dark and freezing. You need sleep, but the car is cold.",
     [o("A", "Run the heater in short bursts", "BEST", "−2 gal fuel · no cold damage · +rest"),
      o("B", "Sleep in your coat (if you have one)", "OKAY", "No cold damage with a coat; without one, cold costs health and water each hour"),
      o("C", "Find a warming center", "RISKY", "+Rest · exposure HIGH (crowd)"),
      o("D", "Run the heater all night", "WORST", "−5 gal fuel · counts as sleep")]),
    ("CX-02", "Frozen Fuel Line", "The engine coughs and dies. The fuel line has iced up.",
     [o("A", "Warm the line with the heater blower", "OKAY", "+1 h · cold damage while you work"),
      o("B", "Pour in gas-line antifreeze from a station", "BEST", "+0.5 h · exposure MEDIUM"),
      o("C", "Push on foot to the next exit", "WORST", "Lose the car · cold costs health and water"),
      o("D", "Wait for the sun to warm it", "RISKY", "+3 h parked in the cold")]),
    ("CX-03", "Lost and Found", "A truck stop's lost-and-found box has a heavy parka in it.",
     [o("A", "Take the parka", "BEST", "+Coat: no cold damage outdoors"),
      o("B", "Take the parka and look for gloves", "RISKY", "+Coat · +0.5 h · exposure MEDIUM"),
      o("C", "Leave it", "WORST", "No coat"),
      o("D", "Trade a can of food for it", "OKAY", "−5 food · coat")]),
    ("CX-04", "Snow-Buried Exit", "Your exit ramp is drifted shut. The next one is 12 miles on.",
     [o("A", "Drive to the next exit", "BEST", "+0.5 h · +0.5 gal fuel"),
      o("B", "Dig through", "OKAY", "+1 h · cold costs health and water unless you have a coat"),
      o("C", "Ram the drift", "RISKY", "Injury 30%, −10 health · stuck chance 30%"),
      o("D", "Wait for a plow", "OKAY", "+2 h parked in the cold")]),
    ("CX-05", "Hypothermic Hitchhiker", "A man in jeans and sneakers is walking in the snow. His lips are blue.",
     [o("A", "Pick him up", "OKAY", "Passenger to next stop (food and water ×1.5) · +60 bonus points · he hotwires (+1 extra try)"),
      o("B", "Give him your spare blanket", "OKAY", "−1 item · +30 bonus points"),
      o("C", "Keep driving", "BEST", "No cost"),
      o("D", "Drive him to the warming center a mile back", "OKAY", "+1 h · −1 gal fuel · +80 bonus points")]),
    ("CX-06", "Ice Storm", "Freezing rain coats the windshield. Power lines sag over the road.",
     [o("A", "Wait it out in a parking garage", "OKAY", "+2 h · heater −1 gal fuel"),
      o("B", "Drive slowly", "RISKY", "Injury 20%, −10 health"),
      o("C", "Sleep in the car without heat", "WORST", "+3 h · cold costs health and water each hour"),
      o("D", "Wait in a motel lobby", "RISKY", "+3 h · counts as sleep · exposure medium")]),
    ("CX-07", "Numb Fingers", "Your fingers are numb after pumping gas in the wind. You can barely hold the keys.",
     [o("A", "Warm up in the car before driving", "BEST", "+0.5 h · −0.5 gal fuel"),
      o("B", "Drive anyway", "RISKY", "Crash chance doubles this leg"),
      o("C", "Use the gas-station hand dryer inside", "OKAY", "+0.5 h · exposure MEDIUM"),
      o("D", "Pull spare socks over your hands", "OKAY", "+0.2 h")]),
    ("CX-08", "Warming Center", "A school gym is open as a warming center. It's warm, loud and crowded.",
     [o("A", "Sleep there", "RISKY", "+Rest · no cold damage · exposure HIGH"),
      o("B", "Fill your water and leave", "OKAY", "+15 water · exposure MEDIUM"),
      o("C", "Sleep in the car instead", "OKAY", "Heater −2 gal fuel, or cold damage"),
      o("D", "Warm up for an hour, then drive on", "BEST", "+1 h · dry off")]),
]

# ---------------------------------------------------------------- 5. scarcity scenes (town supply factor below 60%)
SCARCE = [
    ("PX-01", "Empty Pumps", "Every pump reads EMPTY. A hand-written sign says: TANKER DUE TOMORROW.",
     [o("A", "Siphon from abandoned cars", "OKAY", "+5 gal fuel · +1 h · injury 15%"),
      o("B", "Wait for the tanker", "WORST", "+6 h · then +12 gal fuel"),
      o("C", "Drive on with what you have", "RISKY", "No cost now · may run dry"),
      o("D", "Ask the owner about hidden fuel", "OKAY", "+1 h · 50%: +8 gal fuel")]),
    ("PX-02", "Ration Line", "The National Guard is handing out rations (fictional). The line wraps around the block.",
     [o("A", "Wait in line", "OKAY", "+2 h · +20 food · +20 water · exposure MEDIUM"),
      o("B", "Cut in near the front", "RISKY", "+20 food · fight chance 40%, −15 health"),
      o("C", "Skip it", "BEST", "No cost"),
      o("D", "Trade fuel for a ration box", "OKAY", "−3 gal fuel · +15 food")]),
    ("PX-03", "Picked-Over Grocery", "The grocery store's shelves are bare except for the back stockroom.",
     [o("A", "Search the stockroom", "RISKY", "+15 food · exposure HIGH"),
      o("B", "Check the vending machines", "OKAY", "+5 food · +5 water"),
      o("C", "Move on", "BEST", "No cost"),
      o("D", "Check behind the deli counter", "RISKY", "+0.5 h · 50%: +10 food · injury 20%, −10 health")]),
    ("PX-04", "Price Gouger", "A man is selling gas from cans. His price: all your food for 5 gallons.",
     [o("A", "Haggle: half your food", "OKAY", "−50% food · +5 gal fuel"),
      o("B", "Pay his price", "WORST", "−all food · +5 gal fuel"),
      o("C", "Walk away", "BEST", "No cost"),
      o("D", "Trade him a spare item instead", "OKAY", "Lose 1 item · +15 food")]),
    ("PX-05", "Last Can", "One can of soup is left on the shelf. Another traveler reaches for it too.",
     [o("A", "Let them have it", "BEST", "+20 bonus points"),
      o("B", "Split it", "OKAY", "+5 food · +20 bonus points"),
      o("C", "Grab it first", "RISKY", "+10 food · fight chance 30%, −10 health"),
      o("D", "Offer them water for it", "OKAY", "−5 water · +10 food")]),
    ("PX-06", "Tanker Truck", "A fuel tanker sits abandoned on the shoulder. The valve is rusted.",
     [o("A", "Work the valve open", "OKAY", "+1 h · +15 gal fuel · injury 15%"),
      o("B", "Fill one can and go", "BEST", "+0.5 h · +5 gal fuel"),
      o("C", "Shoot the valve open", "WORST", "Fire risk 30%: lose the car"),
      o("D", "Leave it: someone may be watching", "OKAY", "No cost")]),
    ("PX-07", "Food Bank Closing", "A food bank is closing its doors for good. One volunteer is still loading boxes.",
     [o("A", "Help load boxes, then take one", "OKAY", "+1 h · +15 food · +40 bonus points"),
      o("B", "Ask for a box", "OKAY", "+8 food"),
      o("C", "Take a box while she isn't looking", "WORST", "+15 food · −40 bonus points"),
      o("D", "Leave and keep driving", "OKAY", "No cost")]),
]

# ---------------------------------------------------------------- 6. companion scenes (only while someone rides with you)
COMPANION = [
    ("KX-01", "Extra Mouth", "Your passenger asks, quietly, if there's anything left to eat.",
     [o("A", "Share a full meal", "OKAY", "−10 food · +20 bonus points"),
      o("B", "Share half", "BEST", "−5 food"),
      o("C", "Say there's nothing", "RISKY", "They leave at the next stop · −20 bonus points"),
      o("D", "Stop and look for food together", "RISKY", "+1 h · 50%: +10 food · exposure medium")]),
    ("KX-02", "The Scratch", "Your passenger keeps his sleeve pulled down. There's blood on the cuff.",
     [o("A", "Ask to see his arm", "BEST", "If it's a scratch: drop him at the clinic (+0.5 h)"),
      o("B", "Leave him at the next exit", "OKAY", "Passenger leaves · −20 bonus points"),
      o("C", "Ignore it", "WORST", "Your infection risk ×2 until he leaves"),
      o("D", "Ask him to ride in the back seat", "RISKY", "Infection risk ×1.5 this leg")]),
    ("KX-03", "Second Driver", "Your passenger offers to drive so you can sleep.",
     [o("A", "Let her drive", "BEST", "Rest while moving: +rest, no hours lost"),
      o("B", "Drive yourself", "OKAY", "No change"),
      o("C", "Hand over the keys and the map", "RISKY", "+Rest · 15%: she takes a wrong turn (+2 h)"),
      o("D", "Take turns driving every hour", "OKAY", "+0.5 h · fatigue reset")]),
    ("KX-04", "Goodbye", "At the stop, your passenger thanks you and presses something into your hand.",
     [o("A", "Accept it", "BEST", "+1 random item (coat, medkit, map or fuel can)"),
      o("B", "Tell them to keep it", "OKAY", "+40 bonus points"),
      o("C", "Ask them to stay with you", "RISKY", "Passenger stays (food and water ×1.5) · +1 extra hand in fights"),
      o("D", "Give them a parting gift", "OKAY", "Lose 1 item · +40 bonus points")]),
    ("KX-05", "Hands Full", "The infected surround the car at a stop sign. Your passenger grabs the tire iron.",
     [o("A", "Let them fight beside you", "OKAY", "Injury risk halved for you · passenger injured 30%"),
      o("B", "Drive through", "RISKY", "Injury 20%, −10 health"),
      o("C", "Push them out as bait", "WORST", "Escape safely · −150 bonus points"),
      o("D", "Back up and find another road", "BEST", "+1 h")]),
]

FIVE_ONLY = [
    ("FX-01", "Last Fuel Before the Gates", "The final station before the safe zone has one working pump and a long line.",
     [o("A", "Wait your turn", "OKAY", "+2 h · +10 gal fuel · exposure MEDIUM"),
      o("B", "Siphon in the lot", "RISKY", "+6 gal fuel · injury 20%"),
      o("C", "Skip it: you should make it", "RISKY", "Run dry 40% (if under 6 gal)"),
      o("D", "Trade food for a few gallons", "OKAY", "−10 food · +5 gal fuel")]),
    ("FX-02", "Rolling Roadblock", "Military trucks are slowing all traffic to 30 mph for the last 100 miles (fictional).",
     [o("A", "Stay in the column", "BEST", "+2 h · danger ×0.5"),
      o("B", "Pass on the shoulder", "RISKY", "On schedule · 30% stopped and searched (+2 h)"),
      o("C", "Take county roads", "OKAY", "+1 h · +2 gal fuel · surprise odds ×1.5"),
      o("D", "Pull over and let it pass", "OKAY", "+1.5 h")]),
    ("FX-03", "Night Sprint", "You could drive through the night and arrive by dawn, if nothing goes wrong.",
     [o("A", "Sprint", "RISKY", "−6 h · crash chance doubles · surprise odds ×1.5"),
      o("B", "Sleep 4 hours first", "BEST", "+4 h · +rest"),
      o("C", "Sprint with the heater off to save fuel", "WORST", "−6 h · +2 gal saved · cold damage each hour"),
      o("D", "Sleep 2 hours, then sprint", "OKAY", "+2 h · fatigue reset")]),
]

NEWS_EXTRA = [
    "Radio: “Stay off the interstates near city centers.”",
    "Radio: “Shelters are full. Carry your own water.”",
    "Radio: “Fuel deliveries suspended east of the river.” (fictional)",
    "Radio: “If you are traveling alone, do not stop for strangers.”",
    "Radio: “Older residents needing rides, call the county line.” (fictional)",
    "Radio: “Overnight temperatures dangerous. Do not sleep outdoors.”",
]


def build(mode):
    R = S[str(mode)]
    out = {"mode": mode, "rules": RULES[mode], "routes": []}
    for code, rt in R.items():
        st = rt["stops"]
        rows = []
        for i, s in enumerate(st):
            s = dict(s)
            s["short"] = short(s["label"])
            s["news"] = news(s, mode)
            s["surprise"] = surprise_p(mode, s["I"])
            s["supply"] = supply(mode, s["I"], s["day"], s["svi"])
            s["cold"] = cold_tier(s["tavg"])
            s["help"] = (s["pct65"] or 0) >= 18.0
            rows.append(s)
        # placement: one of each kind at most per stop; the final safe-zone stop gets only its news line
        hc = cc = pc = 0
        ri = list(R).index(code)
        for i, s in enumerate(rows):
            s["place"] = []
            if i == len(rows) - 1 or (i > 0 and rows[i]["cum_mi"] == rows[i - 1]["cum_mi"]):
                continue
            want = []
            if mode == 5 and i == len(rows) - 2:
                want.append("FX-01")
            if mode == 5 and s["day"] == 4:
                want.append("FX-03")
            if s["help"]:
                want.append(HELP[(hc + ri * 3) % len(HELP)][0]); hc += 1
            if s["cold"] and (s["cold"] == "Bitter" or i % 2 == 0):
                want.append(COLD[(cc + ri * 2) % len(COLD)][0]); cc += 1
            if s["supply"] < 0.45:
                want.append(SCARCE[(pc + ri * 2) % len(SCARCE)][0]); pc += 1
            s["place"] = want[:2]          # at most 2 new scenes per stop, so each day stays readable
        legs = []
        for i in range(len(rows) - 1):
            a, b = rows[i], dict(rows[i + 1])
            if b["cum_mi"] == a["cum_mi"]:
                continue
            b["leg_in"] = b["cum_mi"] - a["cum_mi"]
            legs.append(route_choice(mode, code, len(legs), a, b))
        out["routes"].append({"code": code, "start": rt["start"], "end": rt["end"], "stops": rows, "legs": legs})
    return out


def scenes_of(lst, mode):
    res = []
    for item in lst:
        if len(item) == 6:
            sid, title, lvl, cold, text, opts = item
            res.append({"id": sid, "title": title, "min": lvl, "cold": cold, "text": text, "options": opts})
        else:
            sid, title, text, opts = item
            res.append({"id": sid, "title": title, "text": text, "options": opts})
    return res


def all_content(mode):
    d = build(mode)
    d["surprise"] = scenes_of(SURPRISE, mode)
    d["help"] = scenes_of(HELP, mode)
    d["cold"] = scenes_of(COLD, mode)
    d["scarce"] = scenes_of(SCARCE, mode)
    d["companion"] = scenes_of(COMPANION, mode)
    d["five_only"] = scenes_of(FIVE_ONLY, mode) if mode == 5 else []
    d["news_extra"] = NEWS_EXTRA
    d["avg65"] = AVG65
    d["rain"] = scenes_of(RAIN, mode); d["mountain"] = scenes_of(MOUNTAIN, mode); d["walkers"] = scenes_of(WALKERS, mode)
    d["callbacks"] = [{"id": c[0], "after": c[1], "title": c[2], "text": c[3], "options": c[4]} for c in CALLBACKS]
    d["gate_news"] = [g for g in GATE_NEWS if mode == 7 or g[0] <= 4]
    if mode == 5:
        d["gate_news"] = [(1, GATE_NEWS[0][1]), (2, GATE_NEWS[1][1]), (3, GATE_NEWS[2][1]), (4, GATE_NEWS[4][1].replace("Final day tomorrow", "Final day tomorrow"))]
    d["gate"] = scenes_of(GATE, mode); d["endings"] = ENDINGS; d["missions"] = MISSIONS
    d["fatigue"] = scenes_of(FATIGUE, mode); d["cars"] = scenes_of(CARS, mode); d["meters"] = METERS; d["fork_sample"] = FORK_SAMPLE
    d["thresholds"] = {"wet": WET_IN, "mountain": MOUNTAIN_M, "nocar": NOCAR_PCT}
    build_more(mode, d)
    return d


# ================================================================ v6b additions (team suggestions 1-10)
WET_IN, MOUNTAIN_M, NOCAR_PCT = 3.0, 1500, 10.0   # thresholds chosen from the game's own data (assumptions)

RAIN = [
    ("RX-01", "Flooded Underpass", "Brown water fills the underpass. A car is stalled halfway in, hazards blinking.",
     [o("A", "Turn around and find higher ground", "BEST", "+1 h · +1 gal fuel"),
      o("B", "Drive through slowly", "RISKY", "40%: engine floods, car stuck +3 h"),
      o("C", "Wade over to check the stalled car", "WORST", "Wet clothes · exposure MEDIUM · 30%: +1 item"),
      o("D", "Wait for the water to drop", "OKAY", "+2 h")]),
    ("RX-02", "Soaked Through", "You're soaked from loading the car in the rain. Your teeth start to chatter.",
     [o("A", "Change into dry clothes in the car", "BEST", "+0.5 h · dry"),
      o("B", "Crank the heater and drive", "OKAY", "−1 gal fuel · dry in 1 h"),
      o("C", "Ignore it", "WORST", "Wet clothes: cold damage ×1.5 until you dry off"),
      o("D", "Dry out at a laundromat", "OKAY", "+1.5 h · dry off · exposure medium")]),
    ("RX-03", "Freezing Rain", "Rain freezes the moment it lands. The road shines like glass.",
     [o("A", "Wait it out under an overpass", "OKAY", "+2 h · heater −1 gal fuel"),
      o("B", "Creep along on the shoulder", "RISKY", "Crash chance ×3 this leg"),
      o("C", "Sand the tires with kitty litter from a store", "OKAY", "+1 h · exposure MEDIUM · crash chance normal"),
      o("D", "Follow a sand truck", "BEST", "+1 h")]),
    ("RX-04", "Leaking Roof", "The motel roof leaks onto the bed. The only dry room is the lobby, where others are sleeping.",
     [o("A", "Sleep in the car", "OKAY", "Heater −2 gal fuel, or cold damage"),
      o("B", "Sleep in the lobby", "RISKY", "+Rest · exposure HIGH"),
      o("C", "Sleep in the wet bed", "WORST", "+Rest · wet clothes"),
      o("D", "Find a dry room down the hall", "OKAY", "+0.5 h · counts as sleep")]),
    ("RX-05", "Mudslide", "A hillside has slid across the road. Fresh mud, and tire tracks going around it.",
     [o("A", "Follow the tire tracks", "RISKY", "30%: stuck in mud +2 h"),
      o("B", "Backtrack to the highway", "BEST", "+1.5 h · +2 gal fuel"),
      o("C", "Dig a path", "OKAY", "+2 h · wet clothes · injury 10%"),
      o("D", "Wait for the road crew", "OKAY", "+3 h")]),
]

MOUNTAIN = [
    ("MX-01", "Pass Closed", "A sign at the bottom of the pass: CLOSED, CHAINS REQUIRED. Your tires are bald.",
     [o("A", "Buy chains from a stranded trucker", "OKAY", "−15 food · pass open · +1 h"),
      o("B", "Try the pass anyway", "RISKY", "Crash 35%, −20 health · on schedule if you make it"),
      o("C", "Take the long valley route", "BEST", "+3 h · +3 gal fuel"),
      o("D", "Wait for the pass to reopen", "WORST", "+5 h parked in the cold")]),
    ("MX-02", "Steep Grade", "The road climbs for miles. The fuel gauge drops faster than it should.",
     [o("A", "Drive slowly in low gear", "BEST", "+0.5 h · climb fuel +20%"),
      o("B", "Floor it to the top", "RISKY", "Climb fuel +40% · overheat 25% (+1 h)"),
      o("C", "Coast the downhill side to save gas", "OKAY", "Fuel −1 gal saved · crash chance ×1.5"),
      o("D", "Stop halfway to cool the engine", "OKAY", "+0.5 h · car +5")]),
    ("MX-03", "Thin Air", "Up high, you're winded after a short walk. Your head pounds.",
     [o("A", "Rest and drink water", "BEST", "+1 h · −10 water"),
      o("B", "Push on", "RISKY", "Injury chance ×1.5 until you descend"),
      o("C", "Descend to a lower town for the night", "OKAY", "+2 h · +rest"),
      o("D", "Drink water and drive slower", "OKAY", "−5 water · +0.5 h")]),
    ("MX-04", "Avalanche Warning", "A ranger's truck blocks the road. He says the slope above could go any minute.",
     [o("A", "Wait for him to clear it", "OKAY", "+3 h · safe"),
      o("B", "Drive past while he isn't looking", "WORST", "20%: buried, lose the car"),
      o("C", "Offer him food for a shortcut", "OKAY", "−10 food · +1 h · he shows a forest road"),
      o("D", "Take the long valley road", "OKAY", "+3 h · −2 gal fuel")]),
]

WALKERS = [
    ("WX-01", "People Walking the Shoulder", "Dozens of people walk along the highway shoulder with suitcases. Few cars here; many households never had one.",
     [o("A", "Drive past carefully", "BEST", "+0.5 h"),
      o("B", "Give one person a ride", "OKAY", "Passenger to next stop · +60 bonus points"),
      o("C", "Stop and hand out water", "RISKY", "−15 water · exposure HIGH · +60 bonus points"),
      o("D", "Tell them where the nearest shelter is", "OKAY", "+20 bonus points")]),
    ("WX-02", "No Cars to Take", "You need another car, but the lots are empty. People here took transit.",
     [o("A", "Check the bus depot", "OKAY", "+1 h · 50%: a working van, 6 gal"),
      o("B", "Buy a bike from a shop", "OKAY", "−10 food · bike: 12 mph, no fuel"),
      o("C", "Join the walkers", "WORST", "On foot · +rest stops"),
      o("D", "Hotwire an abandoned car", "RISKY", "A worn car with 5 gal · +1 h · injury 20%, −10 health")]),
    ("WX-03", "Crowded Train Platform", "A freight train is moving people out of the city (fictional). The platform is packed.",
     [o("A", "Ride the train one stop", "RISKY", "Leave your car · ride to next stop · exposure HIGH"),
      o("B", "Keep your car", "BEST", "No cost"),
      o("C", "Trade a seat on the train for fuel", "OKAY", "Sell your spot: +6 gal fuel"),
      o("D", "Follow the tracks by road", "OKAY", "+1 h")]),
    ("WX-04", "Grocery Cart Caravan", "A family pushes grocery carts of supplies down the road. One cart has a flat wheel.",
     [o("A", "Help fix it", "OKAY", "+0.5 h · +40 bonus points · +5 food"),
      o("B", "Wave and drive on", "BEST", "No cost"),
      o("C", "Trade them fuel for food", "OKAY", "−3 gal fuel · +15 food"),
      o("D", "Give them water and drive on", "OKAY", "−10 water · +40 bonus points")]),
]

CALLBACKS = [
    ("CB-01", "HX-01 (gave the couple a ride)", "Familiar Faces", "At the safe zone gate, the couple you drove waves from inside the fence.",
     [o("A", "Ask them to vouch for you", "BEST", "Gate screening 2 h faster"),
      o("B", "Wave back and wait your turn", "OKAY", "+20 bonus points"),
      o("C", "Ignore them", "OKAY", "No change"),
      o("D", "Thank them and share some water", "OKAY", "−5 water · +30 bonus points")]),
    ("CB-02", "PX-04 (cheated or haggled with the price gouger)", "The Gouger Again", "The man who sold you gas is now running a roadblock. He remembers you.",
     [o("A", "Pay what he asks", "OKAY", "−10 food"),
      o("B", "Remind him you paid fair last time", "OKAY", "50%: he lets you through"),
      o("C", "Turn around", "BEST", "+1.5 h"),
      o("D", "Offer to trade an item", "OKAY", "Lose 1 item")]),
    ("CB-03", "KX-02 (left the scratched passenger)", "He Followed You", "Someone stumbles toward your car. It's the passenger you left, and his eyes are wrong.",
     [o("A", "Drive away now", "BEST", "No cost"),
      o("B", "Try to help him", "WORST", "Injury 50% · infection risk ×3"),
      o("C", "Honk to warn others nearby", "OKAY", "NOISE · +30 bonus points"),
      o("D", "Lock the doors and wait", "RISKY", "+1 h · exposure medium")]),
    ("CB-04", "HX-03 (fueled the retirement home bus)", "The Bus Returns", "The retirement home bus passes you on the shoulder, then stops. The driver jogs back with a fuel can.",
     [o("A", "Accept the fuel", "BEST", "+5 gal fuel"),
      o("B", "Ask for a map instead", "OKAY", "+Map"),
      o("C", "Tell them to keep it", "OKAY", "+40 bonus points"),
      o("D", "Ask for food instead", "OKAY", "+15 food")]),
    ("CB-05", "PX-07 (took a box while the volunteer wasn't looking)", "Recognized", "The food bank volunteer is working the ration line. She points at you.",
     [o("A", "Apologize and return some food", "OKAY", "−10 food · +20 bonus points"),
      o("B", "Leave the line", "OKAY", "No rations today"),
      o("C", "Deny it", "RISKY", "40%: guards turn you away"),
      o("D", "Offer to help load boxes", "BEST", "+1 h · +40 bonus points")]),
    ("CB-06", "HX-05 (carried the mechanic's toolbox)", "Roadside Repair", "Your engine stalls. A truck pulls over: it's the old mechanic.",
     [o("A", "Let him fix it", "BEST", "+0.5 h · car condition +30"),
      o("B", "Ask for spare parts", "OKAY", "+Fuel can"),
      o("C", "Wave him on", "WORST", "+2 h fixing it yourself"),
      o("D", "Ask him to check the brakes too", "OKAY", "+1 h · car +20")]),
]

GATE_NEWS = [
    (1, "Radio, safe zone: “Gates open. Screening takes about 1 hour.”"),
    (3, "Radio, safe zone: “Screening now takes about 4 hours. Bring your own water.”"),
    (4, "Radio, safe zone: “Anyone with a scratch will be held for treatment.”"),
    (5, "Radio, safe zone: “Gate lines are long. Arrive before the final evening.”"),
    (6, "Radio, safe zone: “Final day tomorrow. Gates seal at midnight.”"),
]
GATE = [
    ("GZ-01", "Screening Line", "The screening line at the gate is hours long. The sun is going down.",
     [o("A", "Wait your turn", "OKAY", "+the day's screening time"),
      o("B", "Show a helped person's thanks (callback)", "BEST", "Screening 2 h faster (if CB-01)"),
      o("C", "Bribe a guard with food", "RISKY", "−20 food · 50%: through in 30 min"),
      o("D", "Help the guards hand out water", "OKAY", "−10 water · +40 bonus points · faster screening")]),
    ("GZ-02", "Scratch Check", "A medic checks your arms and neck under a lamp.",
     [o("A", "Show everything", "BEST", "If scratched: held and treated (works 90%)"),
      o("B", "Hide the bandage", "WORST", "If found (60%): turned away"),
      o("C", "Ask for treatment first", "OKAY", "+1 h · treatment before screening"),
      o("D", "Argue that it's just a cut", "RISKY", "+0.5 h · if infected: 20% turned away")]),
    ("GZ-03", "Full Gate", "A guard says the gate is full for tonight. Come back in the morning.",
     [o("A", "Wait until morning", "RISKY", "+8 h · cold damage unless the heater runs"),
      o("B", "Talk your way in", "OKAY", "Bonus points over 150: let in (Talked Your Way In ending)"),
      o("C", "Try the side gate", "RISKY", "40%: in · 60%: turned away"),
      o("D", "Volunteer in the screening tent", "OKAY", "+2 h · +60 bonus points · faster screening")]),
]

ENDINGS = [
    ("Survived alone", "Reach the safe zone before the gates seal, alone.", "You walk through the gate by yourself. The lights are on."),
    ("Survived together", "Reach the safe zone with a passenger.", "You walk in side by side. Somebody made it because of you."),
    ("Infected but treated", "Reach the gate scratched; treatment works.", "A week in the clinic. You're one of the lucky ones."),
    ("Talked your way in", "Arrive when the gate is full, with 150+ bonus points.", "A guard recognizes the name of someone you helped. The gate opens."),
    ("Side mission hero", "Survive and finish the side mission.", "You hand over what you carried 2,000 miles. People cheer."),
    ("Too late", "Arrive after the gates seal.", "The gate is sealed. You hear the radio from the other side."),
    ("Didn't make it / Turned", "Health reaches 0, or the infection turns you.", "Same as now, with the cause in one sentence."),
]

MISSIONS = [
    ("SM-01", "Insulin Run", "Carry insulin to the safe zone clinic.", "Keep it cold: avoid sleeping in heated rooms with it (or use a cooler from a store).", "+150 bonus points"),
    ("SM-02", "Radio Part", "Find a radio part for the safe zone's tower.", "Check one electronics store on the way (scene appears at a dense stop).", "+120 bonus points · gate news is always accurate"),
    ("SM-03", "Letters Home", "Deliver a bag of letters to the safe zone post office.", "The bag takes 2 slots in your pack the whole trip.", "+100 bonus points"),
    ("SM-04", "Find Grandma's Dog", "A child asks you to bring her lost dog to the safe zone.", "The dog is at a stop with a high 65+ share; it eats 2 food a day.", "+120 bonus points · Survived Together ending"),
    ("SM-05", "Medical Samples", "Carry blood samples for the safe zone's lab (fictional).", "Arrive before Day 6 (5-day mode: Day 4) or they spoil.", "+200 bonus points"),
    ("SM-06", "Seed Bank", "Carry seed packets from a farm stop to the safe zone.", "Pick them up at a rural stop (density under 100 per sq mi).", "+100 bonus points"),
]

FATIGUE = [
    ("FT-01", "Heavy Eyes", "You've been awake 18 hours. The lane lines blur.",
     [o("A", "Pull over and sleep 3 hours", "BEST", "+3 h · fatigue reset"),
      o("B", "Open the window and keep going", "RISKY", "Crash chance ×2 until you sleep"),
      o("C", "Let your passenger drive (if any)", "OKAY", "Fatigue reset while moving"),
      o("D", "Rest at a rest stop for 1 hour", "OKAY", "+1 h · fatigue reset")]),
    ("FT-02", "Microsleep", "Your head snaps up. You drifted onto the rumble strip.",
     [o("A", "Stop now and sleep", "BEST", "+4 h · fatigue reset"),
      o("B", "Drink the last energy drink", "OKAY", "−5 water · fatigue −30 for 4 h"),
      o("C", "Push on", "WORST", "Crash 30%, −20 health"),
      o("D", "Pull over and walk around the car", "OKAY", "+0.3 h · exposure medium")]),
]
CARS = [
    ("CR-01", "Grinding Brakes", "The brakes grind every time you stop. Car condition is low.",
     [o("A", "Swap pads at an empty repair shop", "OKAY", "+1.5 h · car condition +30"),
      o("B", "Drive gently", "OKAY", "Crash chance ×1.5"),
      o("C", "Ignore it", "RISKY", "Car condition −20"),
      o("D", "Trade food for a fix at a garage", "OKAY", "−10 food · car +25")]),
    ("CR-02", "Flat Tire", "A loud bang. The car pulls hard to the right.",
     [o("A", "Put on the spare", "BEST", "+0.5 h · exposure MEDIUM"),
      o("B", "Drive on the rim to the next exit", "RISKY", "Car condition −30"),
      o("C", "Take a car from the shoulder", "OKAY", "New car: condition 60, 4 gal"),
      o("D", "Plug it with a kit from a store", "OKAY", "+1 h · car −5")]),
]

FORK_SAMPLE = "Back roads: 62% of players · Interstate: 30% · Convoy: 8% (from 47 runs on this route)"

METERS = [
    ("Fatigue", "0–100. +4 per hour awake; sleep resets it. Above 70: crash chance ×2 and a fatigue scene can appear.", "New"),
    ("Car condition", "0–100, starts at 80. Crashes, rams and bad roads lower it. Below 50: fuel use +20%; at 0 the car stops.", "New"),
]


try:   # the side missions exactly as the game runs them
    import effects as _E
    MISSIONS = [(m["id"], m["name"], m["goal"], m["catch"], f"+{m['bonus']} bonus points" + (" · Survived Together ending" if m.get("together") else "")) for m in _E.MISSIONS]
except ImportError:
    pass


def build_more(mode, d):
    """Placement for the new pools: each stop gets at most one 'environment' scene and one 'people/supplies' scene."""
    env_i = soc_i = 0
    for ri, rt in enumerate(d["routes"]):
        used = set()
        for i, s in enumerate(rt["stops"]):
            s["wet"] = (s.get("prcp") or 0) >= WET_IN
            s["mountain"] = (s.get("elev") or 0) >= MOUNTAIN_M
            s["walkers"] = (s.get("nocar") or 0) >= NOCAR_PCT
            if i == len(rt["stops"]) - 1 or (i > 0 and s["cum_mi"] == rt["stops"][i - 1]["cum_mi"]):
                s["place"] = []
                continue
            old = s["place"]
            soc = [x for x in old if x[:2] in ("FX", "HX", "PX")]
            env = [x for x in old if x[:2] == "CX"]
            if s["mountain"]:
                env = [MOUNTAIN[(env_i + ri) % len(MOUNTAIN)][0]]; env_i += 1
            elif s["wet"] and s["cold"]:
                env = ["RX-03"] if i % 2 == 0 else [RAIN[(env_i + ri) % len(RAIN)][0]]; env_i += 1
            elif s["wet"]:
                env = [RAIN[(env_i + ri) % len(RAIN)][0]]; env_i += 1
            if s["walkers"] and not soc:
                soc = [WALKERS[(soc_i + ri) % len(WALKERS)][0]]; soc_i += 1
            for lst, pool in ((env, RAIN + MOUNTAIN + COLD), (soc, WALKERS + HELP + SCARCE)):
                if lst and lst[0] in used and lst[0][:2] not in ("FX",):
                    same = [x[0] for x in pool if x[0][:2] == lst[0][:2] and x[0] not in used]
                    lst[0] = same[0] if same else lst[0]
            s["place"] = (env[:1] + soc[:1])
            used.update(s["place"])
    return d


if __name__ == "__main__":
    import re
    for mode in (7, 5):
        d = all_content(mode)
        json.dump(d, open(f"/home/claude/v6/content{mode}.json", "w"), indent=1, ensure_ascii=False)
        # length check for the 20-second timer
        longest = []
        scenes = [x for r in d["routes"] for x in r["legs"]] + d["surprise"] + d["help"] + d["cold"] + d["scarce"] + d["companion"] + d["five_only"] + d["rain"] + d["mountain"] + d["walkers"] + d["callbacks"] + d["gate"] + d["fatigue"] + d["cars"]
        for s in scenes:
            nw = len(s["text"].split()); no = max(len(x["text"].split()) for x in s["options"])
            longest.append((nw, no, s["id"]))
        print(mode, "scenes", len(scenes), "max text words", max(longest)[0:3], "max option words", max(longest, key=lambda x: x[1]))


