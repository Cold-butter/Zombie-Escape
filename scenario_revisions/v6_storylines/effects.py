"""Game effects for every new-storyline option (v6), in a small token language read by tools/build_storylines.py.

Tokens (space separated):
  h=N          hours the choice takes (negative = time saved)       fuel=N   gallons (+/-)
  food=N water=N heal=N                                             inj=P/D  injury chance % / damage
  harm=D       certain health loss                                  exp=low|medium|high|contact
  set=open|vehicle|shelter   act=travel|scavenge|contact|social|shelter
  bonus=N      bonus points                                         item=coat|map|fuelcan|medkit|medicine|carfix|random
  comp=N       N people ride with you to the next stop ("stay" keeps them)    part   your companion leaves
  danger=X surprise=X crash=X legfuel=X   multipliers for the rest of this leg
  wet / dry    wet clothes (cold damage x1.5) / dry off             car=N    car condition +/- N
  fatigue=0    fatigue reset                                        rest     counts as sleep
  lose_car     lose the vehicle                                     newcar=C/G  new car: condition C, G gallons
  noise        next choice one exposure level riskier               infx=X   infection risk multiplier this leg
  treat        medical treatment if infected                        deny=P   if infected: P% turned away (DENIED)
  vouch        gate screening faster later                          talk     let in if bonus >= 150
  ride         carried to the next stop (vehicle lost)              skip     drive past the next checkpoint
  chance=P{...}{...}   with probability P% apply the first block, otherwise the second
"""

SURPRISE = {
    "SX-01": {"A": "h=1 fuel=-1", "B": "inj=25/15", "C": "food=10 exp=high inj=40/20 h=0.5", "D": "h=1.5 exp=medium"},
    "SX-02": {"A": "h=1.5 fuel=-1", "B": "fuel=8 inj=30/15 h=0.5 exp=medium", "C": "fuel=12 exp=high inj=50/20 h=0.3", "D": "fuel=5 inj=20/10 h=0.5 exp=medium siphon"},
    "SX-03": {"A": "h=0.5 noise", "B": "inj=15/10", "C": "h=1 exp=high", "D": "h=0.5 inj=10/5"},
    "SX-04": {"A": "", "B": "chance=50{water=5}{food=-10 inj=20/10}", "C": "item=-1 inj=35/15 exp=medium", "D": "h=1 fuel=-1"},
    "SX-05": {"A": "h=0.5", "B": "item=medkit inj=30/15 exp=medium", "C": "h=1.5 exp=high infx=2", "D": "noise chance=30{food=5}{}"},
    "SX-06": {"A": "h=1 exp=low set=vehicle", "B": "inj=25/10", "C": "item=medicine h=1 exp=high", "D": "h=1 fuel=-1"},
    "SX-07": {"A": "h=1 exp=medium", "B": "h=2 fuel=-2", "C": "lose_car h=-3 inj=40/15", "D": "h=3 exp=medium"},
    "SX-08": {"A": "inj=10/5 h=0.5", "B": "inj=35/15 car=-20", "C": "inj=50/20 h=2 car=-25", "D": "inj=20/10 car=-10"},
    "SX-09": {"A": "", "B": "food=-10 item=medicine exp=medium", "C": "item=medicine inj=30/10 infx=2 exp=high", "D": "h=2 exp=medium chance=50{item=medicine}{}"},
    "SX-10": {"A": "h=1.5 set=vehicle", "B": "inj=20/10", "C": "h=1 fuel=-1", "D": "inj=35/15 car=-10"},
    "SX-11": {"A": "food=-15", "B": "h=1.5 fuel=-2", "C": "inj=30/15 car=-10", "D": "food=-8 inj=20/10 exp=medium"},
    "SX-12": {"A": "h=1.5", "B": "h=2 exp=medium", "C": "inj=60/25 car=-30", "D": "h=1 noise inj=25/10"},
    "SX-13": {"A": "", "B": "fuel=5 h=1 inj=15/8 siphon", "C": "fuel=10 exp=high h=0.5", "D": "h=0.5 exp=medium chance=50{item=coat}{}"},
    "SX-14": {"A": "h=2 fuel=-1.5 set=vehicle", "B": "h=1 inj=20/10", "C": "h=2 set=open", "D": "crash=2"},
}
HELP = {
    "HX-01": {"A": "h=1 comp=2 bonus=80 item=coat", "B": "water=-10 bonus=30", "C": "bonus=-20", "D": "h=1.5 bonus=60"},
    "HX-02": {"A": "h=1.5 bonus=100 item=medkit", "B": "h=0.5 bonus=30", "C": "", "D": "water=-10 bonus=40"},
    "HX-03": {"A": "fuel=-5 bonus=120 item=map", "B": "h=3 exp=medium bonus=200", "C": "bonus=10", "D": "h=2 fuel=-3 bonus=150"},
    "HX-04": {"A": "h=1.5 exp=medium bonus=100 food=10 set=open", "B": "h=0.5 noise bonus=40", "C": "", "D": "h=0.5 bonus=30"},
    "HX-05": {"A": "h=0.5 inj=10/5 item=carfix bonus=40", "B": "food=-10 item=carfix", "C": "", "D": "comp=1 item=carfix bonus=50"},
    "HX-06": {"A": "h=0.5 exp=medium bonus=60 water=10", "B": "water=-10 bonus=20", "C": "", "D": "h=0.5 noise bonus=20"},
    "HX-07": {"A": "h=1 fuel=6 bonus=60 set=open", "B": "comp=1 fuel=6 bonus=80", "C": "", "D": "fuel=-2 bonus=50"},
    "HX-08": {"A": "h=1 exp=medium bonus=80 food=15 set=open", "B": "water=-15 bonus=40", "C": "", "D": "food=-10 bonus=40"},
    "HX-09": {"A": "h=1.5 set=open bonus=80 item=coat", "B": "food=-10 bonus=30", "C": "", "D": "h=0.5 bonus=40"},
    "HX-10": {"A": "comp=1 item=medicine bonus=100", "B": "food=-10 item=medicine", "C": "", "D": "water=-5 bonus=40"},
}
COLD = {
    "CX-01": {"A": "fuel=-2 rest", "B": "h=1 set=open rest", "C": "rest exp=high set=shelter", "D": "fuel=-5 rest"},
    "CX-02": {"A": "h=1 set=open", "B": "h=0.5 exp=medium", "C": "lose_car h=2 set=open", "D": "h=3 set=vehicle"},
    "CX-03": {"A": "item=coat", "B": "item=coat h=0.5 exp=medium", "C": "", "D": "food=-5 item=coat"},
    "CX-04": {"A": "h=0.5 fuel=-0.5", "B": "h=1 set=open", "C": "inj=30/10 car=-10 chance=30{h=2}{}", "D": "h=2 set=vehicle"},
    "CX-05": {"A": "comp=1 bonus=60", "B": "item=-1 bonus=30", "C": "", "D": "h=1 fuel=-1 bonus=80"},
    "CX-06": {"A": "h=2 fuel=-1", "B": "inj=20/10", "C": "h=3 set=open rest", "D": "h=3 rest exp=medium set=shelter"},
    "CX-07": {"A": "h=0.5 fuel=-0.5", "B": "crash=2", "C": "h=0.5 exp=medium", "D": "h=0.2"},
    "CX-08": {"A": "rest exp=high set=shelter", "B": "water=15 exp=medium", "C": "fuel=-2 rest", "D": "h=1 dry"},
}
SCARCE = {
    "PX-01": {"A": "fuel=5 h=1 inj=15/8 siphon", "B": "h=6 fuel=12", "C": "", "D": "h=1 chance=50{fuel=8}{}"},
    "PX-02": {"A": "h=2 food=20 water=20 exp=medium", "B": "food=20 inj=40/15 exp=medium", "C": "", "D": "fuel=-3 food=15"},
    "PX-03": {"A": "food=15 exp=high h=0.5", "B": "food=5 water=5", "C": "", "D": "h=0.5 exp=medium chance=50{food=10}{} inj=20/10"},
    "PX-04": {"A": "foodpct=-50 fuel=5", "B": "foodpct=-100 fuel=5", "C": "", "D": "item=-1 food=15"},
    "PX-05": {"A": "bonus=20", "B": "food=5 bonus=20", "C": "food=10 inj=30/10", "D": "water=-5 food=10"},
    "PX-06": {"A": "h=1 fuel=15 inj=15/8", "B": "h=0.5 fuel=5", "C": "chance=30{lose_car}{fuel=15}", "D": ""},
    "PX-07": {"A": "h=1 food=15 bonus=40", "B": "food=8", "C": "food=15 bonus=-40", "D": ""},
}
COMPANION = {
    "KX-01": {"A": "food=-10 bonus=20", "B": "food=-5", "C": "part bonus=-20", "D": "h=1 exp=medium chance=50{food=10}{}"},
    "KX-02": {"A": "h=0.5 part", "B": "part bonus=-20", "C": "infx=2", "D": "infx=1.5"},
    "KX-03": {"A": "fatigue=0", "B": "", "C": "fatigue=0 chance=15{h=2}{}", "D": "h=0.5 fatigue=0"},
    "KX-04": {"A": "item=random part", "B": "bonus=40 part", "C": "stay", "D": "item=-1 bonus=40 part"},
    "KX-05": {"A": "inj=10/10", "B": "inj=20/10", "C": "part bonus=-150", "D": "h=1"},
}
FIVE_ONLY = {
    "FX-01": {"A": "h=2 fuel=10 exp=medium", "B": "fuel=6 inj=20/10 siphon", "C": "", "D": "food=-10 fuel=5"},
    "FX-02": {"A": "h=2 danger=0.5", "B": "chance=30{h=2}{}", "C": "h=1 fuel=-2 surprise=1.5", "D": "h=1.5"},
    "FX-03": {"A": "h=-6 crash=2 surprise=1.5", "B": "h=4 rest", "C": "h=-6 fuel=2 set=open", "D": "h=2 fatigue=0"},
}
RAIN = {
    "RX-01": {"A": "h=1 fuel=-1", "B": "chance=40{h=3 car=-20}{}", "C": "wet exp=medium chance=30{item=random}{} set=open", "D": "h=2"},
    "RX-02": {"A": "h=0.5 dry", "B": "fuel=-1 dry", "C": "wet", "D": "h=1.5 dry exp=medium"},
    "RX-03": {"A": "h=2 fuel=-1", "B": "crash=3", "C": "h=1 exp=medium", "D": "h=1"},
    "RX-04": {"A": "fuel=-2 rest", "B": "rest exp=high set=shelter", "C": "rest wet", "D": "h=0.5 rest set=shelter"},
    "RX-05": {"A": "chance=30{h=2}{}", "B": "h=1.5 fuel=-2", "C": "h=2 wet inj=10/8 set=open", "D": "h=3"},
}
MOUNTAIN = {
    "MX-01": {"A": "food=-15 h=1", "B": "inj=35/20 car=-15", "C": "h=3 fuel=-3", "D": "h=5 set=vehicle"},
    "MX-02": {"A": "h=0.5 legfuel=1.2", "B": "legfuel=1.4 chance=25{h=1}{}", "C": "fuel=1 crash=1.5", "D": "h=0.5 car=5"},
    "MX-03": {"A": "h=1 water=-10", "B": "injx=1.5", "C": "h=2 rest", "D": "water=-5 h=0.5"},
    "MX-04": {"A": "h=3", "B": "chance=20{lose_car}{}", "C": "food=-10 h=1", "D": "h=3 fuel=-2"},
}
WALKERS = {
    "WX-01": {"A": "h=0.5", "B": "comp=1 bonus=60", "C": "water=-15 exp=high bonus=60 set=open", "D": "bonus=20"},
    "WX-02": {"A": "h=1 chance=50{newcar=60/6}{}", "B": "food=-10 h=1", "C": "lose_car", "D": "newcar=50/5 inj=20/10 h=1"},
    "WX-03": {"A": "ride exp=high", "B": "", "C": "fuel=6", "D": "h=1"},
    "WX-04": {"A": "h=0.5 bonus=40 food=5 set=open", "B": "", "C": "fuel=-3 food=15", "D": "water=-10 bonus=40"},
}
CALLBACKS = {
    "CB-01": {"A": "vouch", "B": "bonus=20", "C": "", "D": "water=-5 bonus=30"},
    "CB-02": {"A": "food=-10", "B": "chance=50{}{h=1.5}", "C": "h=1.5", "D": "item=-1"},
    "CB-03": {"A": "", "B": "inj=50/15 infx=3 exp=contact", "C": "noise bonus=30", "D": "h=1 exp=medium"},
    "CB-04": {"A": "fuel=5", "B": "item=map", "C": "bonus=40", "D": "food=15"},
    "CB-05": {"A": "food=-10 bonus=20", "B": "", "C": "chance=40{h=2}{}", "D": "h=1 bonus=40"},
    "CB-06": {"A": "h=0.5 car=30", "B": "item=fuelcan", "C": "h=2", "D": "h=1 car=20"},
}
# when each callback plays: (scene that triggers it, letters)
CALLBACK_TRIGGERS = {
    "CB-01": ("HX-01", "A"), "CB-02": ("PX-04", "AB"), "CB-03": ("KX-02", "B"),
    "CB-04": ("HX-03", "A"), "CB-05": ("PX-07", "C"), "CB-06": ("HX-05", "A"),
}
GATE = {
    "GZ-01": {"A": "screening", "B": "screening vouchfast", "C": "food=-20 chance=50{h=0.5}{screening}", "D": "water=-10 bonus=40 vouch"},
    "GZ-02": {"A": "treat h=1", "B": "deny=60", "C": "treat h=1", "D": "h=0.5 deny=20"},
    "GZ-03": {"A": "h=8 set=open", "B": "talk", "C": "chance=40{}{h=8 set=open}", "D": "h=2 bonus=60 vouch"},
}
FATIGUE = {
    "FT-01": {"A": "h=3 rest", "B": "crash=2", "C": "fatigue=0", "D": "h=1 fatigue=0"},
    "FT-02": {"A": "h=4 rest", "B": "water=-5 fatigue=-30", "C": "inj=30/20", "D": "h=0.3 exp=medium"},
}
CARS = {
    "CR-01": {"A": "h=1.5 car=30", "B": "crash=1.5", "C": "car=-20", "D": "food=-10 car=25"},
    "CR-02": {"A": "h=0.5 exp=medium car=5", "B": "car=-30", "C": "newcar=60/4", "D": "h=1 car=-5"},
}
POOL_DEFAULTS = {  # activity, setting, exposure when the tokens don't say
    "SX": ("travel", "vehicle", "low"), "HX": ("social", "open", "low"), "CX": ("travel", "vehicle", "low"),
    "PX": ("scavenge", "open", "medium"), "KX": ("travel", "vehicle", "low"), "FX": ("travel", "vehicle", "low"),
    "RX": ("travel", "vehicle", "low"), "MX": ("travel", "vehicle", "low"), "WX": ("social", "open", "low"),
    "CB": ("social", "open", "low"), "GZ": ("shelter", "shelter", "low"), "FT": ("travel", "vehicle", "low"),
    "CR": ("travel", "open", "low"),
}

# Side missions as the game runs them (pickup rule, catch, reward)
MISSIONS = [
    {"id": "SM-01", "name": "Insulin Run", "goal": "Carry insulin to the safe zone clinic.", "pickup": "first",
     "catch": "Keeping it cool costs 5 water a day.", "per_day": {"water": -5}, "bonus": 150},
    {"id": "SM-02", "name": "Radio Part", "goal": "Find a radio part for the safe zone's tower.", "pickup": "densest",
     "catch": "Searching the electronics store takes 1 hour.", "pickup_hours": 1, "bonus": 120},
    {"id": "SM-03", "name": "Letters Home", "goal": "Deliver a bag of letters to the safe zone post office.", "pickup": "first",
     "catch": "The heavy bag makes injuries a little more likely (×1.1).", "injx": 1.1, "bonus": 100},
    {"id": "SM-04", "name": "Find the Lost Dog", "goal": "Bring a lost dog to its family at the safe zone.", "pickup": "old",
     "catch": "The dog eats 2 food a day.", "per_day": {"food": -2}, "bonus": 120, "together": True},
    {"id": "SM-05", "name": "Medical Samples", "goal": "Carry blood samples to the safe zone lab (fictional).", "pickup": "first",
     "catch": "They spoil unless you arrive before the last day.", "deadline_day": "last-1", "bonus": 200},
    {"id": "SM-06", "name": "Seed Bank", "goal": "Carry seed packets from a farm to the safe zone.", "pickup": "rural",
     "catch": "Picking them up takes 1 hour.", "pickup_hours": 1, "bonus": 100},
]
