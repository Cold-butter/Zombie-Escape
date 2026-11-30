# v8: a second scene for every stop (the game rolls which one you get), and callbacks that 2-3 different choices can trigger.
# Same format as routes_a/b/c: (title, theme, text, [(choice, rating, effect) x4]). Landmarks are real; events are fiction.

EXTRA = {
 "NYC": {
  "Pocono Mountains": ("The Abandoned Toll Booth", "Danger", "The toll plaza at the Delaware Water Gap is abandoned. One booth door hangs open next to a vending machine still lit up.", [
    ("Break the vending machine glass for snacks", "RISKY", "+10 food · NOISE next scene · injury 20%, −10 health"),
    ("Check the booth for a first-aid box", "BEST", "+0.3 h · medkit"),
    ("Drive through the empty lane without stopping", "OKAY", "No cost"),
    ("Watch the treeline before you move", "OKAY", "+0.5 h · next leg's danger ×0.9")]),
  "Toledo": ("The Bait Shop", "Water", "A bait shop on the Maumee River still has cases of bottled water behind the counter. The back door is propped open.", [
    ("Load up every water case", "RISKY", "+20 water · injury 20%, −10 health"),
    ("Take two cases and leave quickly", "BEST", "+0.3 h · +10 water"),
    ("Check the back door before going in", "OKAY", "+0.5 h · +15 water"),
    ("Skip it: the open door feels wrong", "OKAY", "No cost")]),
  "Joliet area": ("The Route 66 Diner", "Food", "A diner off old Route 66 has a cold grill but a stocked pantry. A trucker inside is eating canned peaches by flashlight.", [
    ("Share the pantry with the trucker", "BEST", "+0.5 h · +12 food · next leg's danger ×0.9"),
    ("Grab cans while he isn't looking", "WORST", "+15 food · −40 bonus points"),
    ("Trade fuel for a bag of cans", "OKAY", "−2 gal fuel · +12 food"),
    ("Eat a hot meal on his camp stove", "OKAY", "+1 h · +8 food · +5 health")]),
  "Davenport / Quad Cities": ("The Stuck Lock", "Helping", "At a lock and dam on the Mississippi, a barge is stuck inside the lock. The crew waves for help freeing the gate.", [
    ("Help crank the lock gate open", "BEST", "+1 h · +10 food · +40 bonus points"),
    ("Trade water for fuel from the barge", "OKAY", "−5 water · +5 gal fuel"),
    ("Drive on across the bridge", "OKAY", "No cost"),
    ("Climb aboard to search the cargo", "RISKY", "+0.5 h · +15 food · injury 25%, −10 health")]),
  "North Platte": ("Ice on the River Bridge", "Helping", "The bridge over the North Platte River is iced over. A pickup has slid into the rail, and two kids sit in the cab.", [
    ("Pull the pickup free with your tow rope", "BEST", "+1 h · +60 bonus points"),
    ("Drive the kids to the shelter in town", "OKAY", "2 passengers to the next stop (food and water ×2) · +80 bonus points"),
    ("Report it at the next gas station", "OKAY", "+20 bonus points"),
    ("Inch past on the icy shoulder", "RISKY", "On schedule · crash chance doubles")]),
  "Rock Springs": ("The Bite-Check Shelter", "Shelter", "The county fairgrounds are an aid shelter: hot showers, cots and a water tank. Everyone gets checked for bites at the door.", [
    ("Get checked and stay the night", "BEST", "+6 h · counts as sleep · +10 water · dry off"),
    ("Fill your water jugs and go", "OKAY", "+0.5 h · +15 water"),
    ("Skip the bite check and sneak to the tank", "RISKY", "+15 water · 30%: caught (held 2 h)"),
    ("Keep driving toward Utah", "OKAY", "No cost")]),
 },
 "BOS": {
  "Hudson Valley": ("The Academy Gate", "Helping", "Cadets at the military academy's gate are handing out water and field rations, but only to drivers who help unload a truck.", [
    ("Unload the truck for an hour", "BEST", "+1 h · +10 food · +10 water"),
    ("Ask for rations without helping", "OKAY", "50%: +5 food"),
    ("Ask the cadets about the roads south", "OKAY", "+0.3 h · next leg's danger ×0.8"),
    ("Wave and drive past the gate", "OKAY", "No cost")]),
  "Harrisburg": ("The Capitol Supply Line", "Scarce supplies", "The Pennsylvania Capitol is a supply depot now. A line wraps around the dome, and a volunteer says the water truck is empty.", [
    ("Wait in the food line", "OKAY", "+2 h · +15 food"),
    ("Direct traffic for a share", "BEST", "+1.5 h · +10 food · +5 water · +30 bonus points"),
    ("Look for a river pump instead", "RISKY", "+0.5 h · +15 water · injury 20%, −10 health"),
    ("Skip the crowds", "OKAY", "No cost")]),
  "Nashville": ("The Riverboat Kitchen", "Food", "On the Cumberland River, a riverboat is serving hot meals to anyone who can fix its generator.", [
    ("Fix the generator", "RISKY", "+1 h · +15 food · 30%: a shock (−10 health)"),
    ("Pay with fuel for a meal", "OKAY", "−2 gal fuel · +10 food"),
    ("Ask the cook for leftovers", "BEST", "+0.5 h · +8 food"),
    ("Head back to the car", "OKAY", "No cost")]),
  "Memphis": ("The Glass Pyramid Store", "Scarce supplies", "The giant glass pyramid by the river is a hunting and camping store. Its doors are smashed, but the camping aisle looks untouched.", [
    ("Grab water filters and canned food", "RISKY", "+0.5 h · +10 food · +15 water · injury 25%, −10 health"),
    ("Take only a coat from the front rack", "BEST", "+0.2 h · coat"),
    ("Search the boat aisle for a gas can", "OKAY", "+0.5 h · +4 gal fuel"),
    ("Stay out: glass and shadows everywhere", "OKAY", "No cost")]),
  "Amarillo": ("The Steakhouse Freezer", "Food", "A famous steakhouse with a giant cowboy sign has a walk-in freezer full of meat and no power.", [
    ("Cook what you can on the grill", "BEST", "+1 h · +20 food"),
    ("Take frozen steaks to thaw later", "OKAY", "+0.3 h · +10 food"),
    ("Trade some meat to truckers for fuel", "OKAY", "+0.5 h · +5 gal fuel"),
    ("Leave: the smell is drawing them in", "OKAY", "No cost · danger ×0.9")]),
  "Santa Rosa area": ("The Route 66 Car Museum", "Scarce supplies", "A Route 66 car museum is full of polished old cars. A few still have gas in their tanks.", [
    ("Siphon the classic cars", "RISKY", "+6 gal fuel · counts as a siphon · injury 15%, −10 health"),
    ("Search the gift shop for snacks and water", "BEST", "+0.3 h · +5 food · +10 water"),
    ("Sleep inside the locked museum", "OKAY", "+6 h · counts as sleep"),
    ("Admire the cars and move on", "OKAY", "No cost")]),
 },
 "PIT": {
  "Indianapolis": ("The Canal Walk", "Water", "Downtown's canal walk is quiet. The water is clean and still, and a kayak rental hut has bottled water inside.", [
    ("Grab the bottled water from the hut", "BEST", "+0.3 h · +12 water"),
    ("Boil canal water at a picnic grill", "OKAY", "+1 h · +15 water"),
    ("Paddle a kayak downstream to scout", "RISKY", "+1 h · next leg's danger ×0.8 · wet clothes"),
    ("Head back to the highway", "OKAY", "No cost")]),
  "St. Louis": ("The Old Brewery Tanks", "Water", "A giant old brewery near downtown still has tanks of clean water. Two workers guard the gate.", [
    ("Ask the workers to fill your jugs", "BEST", "+0.5 h · +20 water"),
    ("Offer food for water and news", "OKAY", "−5 food · +15 water · next leg's danger ×0.9"),
    ("Climb the back fence", "RISKY", "+20 water · 30%: caught (held 2 h)"),
    ("Keep going west", "OKAY", "No cost")]),
  "Goodland": ("The Giant Easel", "Food", "A giant painting of sunflowers stands on a towering easel outside town. Below it, a farm family sells eggs and water from a truck.", [
    ("Buy eggs and water with spare fuel", "OKAY", "−2 gal fuel · +10 food · +10 water"),
    ("Help them load hay for a share", "BEST", "+1 h · +12 food · +8 water"),
    ("Ask about the road to Denver", "OKAY", "+0.3 h · next leg's danger ×0.9"),
    ("Drive on toward Colorado", "OKAY", "No cost")]),
  "Summit County (Rockies)": ("The Ski Town Grocery", "Mountain", "A ski-town grocery in Frisco is half-buried in snow. The front is blocked, but the loading dock is clear.", [
    ("Dig in through the front", "OKAY", "+1.5 h · +15 food · cold"),
    ("Try the loading dock", "RISKY", "+0.5 h · +20 food · injury 25%, −10 health"),
    ("Trade with skiers sheltering in the lodge", "BEST", "−5 water · +12 food"),
    ("Push on before the pass closes", "OKAY", "No cost")]),
  "Grand Junction, CO to Utah desert": ("The Orchard Fruit Stand", "Food", "In Palisade, peach orchards line the road. A fruit stand still has jars of preserves and jugs of cider on the shelf.", [
    ("Take jars and jugs and leave a note", "BEST", "+0.3 h · +12 food · +10 water · +20 bonus points"),
    ("Clear the whole stand", "OKAY", "+20 food · +15 water · −30 bonus points"),
    ("Search the farmhouse for fuel", "RISKY", "+0.5 h · +5 gal fuel · injury 20%, −10 health"),
    ("Keep driving into the desert", "OKAY", "No cost")]),
  "Las Vegas approach": ("The Desert Truck Stop", "Water", "A desert truck stop near the Nevada line has a working ice machine and a cooler of sports drinks. Coyotes circle the dumpsters.", [
    ("Fill up on ice and drinks", "BEST", "+0.3 h · +15 water"),
    ("Raid the kitchen for food too", "RISKY", "+0.5 h · +10 food · +10 water · injury 20%, −10 health"),
    ("Trade for a full gas can", "OKAY", "−8 food · +5 gal fuel"),
    ("Don't stop this close to Vegas", "OKAY", "No cost")]),
 },
 "SLC": {
  "Laramie": ("The Old Prison Walls", "Shelter", "Survivors have locked themselves inside the old territorial prison museum. Its stone walls are the safest in town.", [
    ("Ask to shelter inside for the night", "BEST", "+6 h · counts as sleep · −5 food (shared)"),
    ("Trade water for a map of safe roads", "OKAY", "−5 water · map"),
    ("Help them barricade the yard", "OKAY", "+1 h · +40 bonus points · injury 10%, −5 health"),
    ("Keep driving east", "OKAY", "No cost")]),
  "Kearney / Grand Island": ("The Bird Blind", "Food", "A wildlife viewing blind on the Platte River holds a birdwatchers' stash: snacks, water and a camp heater.", [
    ("Take the snacks and water", "BEST", "+0.3 h · +8 food · +8 water"),
    ("Warm up by the heater for an hour", "OKAY", "+1 h · dry off"),
    ("Wait for the river fog to lift", "OKAY", "+1 h · next leg's danger ×0.8"),
    ("Wade the river to a farmhouse", "RISKY", "+1 h · +15 food · wet clothes")]),
  "Quad Cities": ("The Riverfront Soup Truck", "Food", "On the Davenport riverfront, a food truck is still serving soup to anyone with something to trade.", [
    ("Trade water for soup", "OKAY", "−5 water · +12 food"),
    ("Help serve the line for a meal", "BEST", "+1 h · +10 food · +30 bonus points"),
    ("Swipe a crate from the back", "WORST", "+15 food · −50 bonus points"),
    ("Move on toward Illinois", "OKAY", "No cost")]),
  "Cleveland": ("The Music Museum Plaza", "Danger", "A glass music museum on the lake is lit up, its speakers blasting old rock songs. Infected crowd the plaza.", [
    ("Cut the museum's power", "RISKY", "+0.5 h · injury 25%, −15 health · danger ×0.7 tonight"),
    ("Use the noise to slip past downtown", "BEST", "On schedule · danger ×0.8 this leg"),
    ("Grab water from the lobby café", "RISKY", "+15 water · injury 30%, −10 health"),
    ("Take the long way around downtown", "OKAY", "+1 h")]),
  "Morris County suburbs": ("The Reservoir Pump House", "Water", "A pump house on a reservoir still runs on a generator. A utility worker guards it with a rake.", [
    ("Ask the worker for clean water", "BEST", "+0.5 h · +15 water"),
    ("Fix the fuel line on his generator", "OKAY", "+1 h · +20 water · +30 bonus points"),
    ("Fill up while he's looking away", "WORST", "+15 water · −40 bonus points"),
    ("Drive on toward the harbor", "OKAY", "No cost")]),
  "Bayonne / Hudson County": ("The Fishing Pier", "Food", "From a Bayonne pier you can see the harbor islands. A fishing crew is cleaning their catch on the dock.", [
    ("Trade fuel for fish", "OKAY", "−2 gal fuel · +15 food"),
    ("Help clean fish for a share", "BEST", "+1 h · +12 food"),
    ("Ask the crew about the safe zone line", "OKAY", "+0.3 h · faster screening at the gate"),
    ("Keep your distance from the crowd", "OKAY", "No cost")]),
 },
 "JAC": {
  "Rock Springs": ("The Butte Lookout", "Scouting", "A rocky butte above Rock Springs has a gravel road to the top. A ranger's truck sits up there with its radio crackling.", [
    ("Drive up and listen to the ranger radio", "BEST", "+0.5 h · next leg's danger ×0.8"),
    ("Search the truck for supplies", "RISKY", "+0.5 h · +8 food · +8 water · injury 20%, −10 health"),
    ("Siphon the ranger's tank", "RISKY", "+5 gal fuel · counts as a siphon"),
    ("Stay on the highway", "OKAY", "No cost")]),
  "Omaha": ("The Old Market Bakery", "Food", "In Omaha's Old Market, a bakery has bread cooling on racks. The baker is still baking for anyone who walks in.", [
    ("Take a loaf and thank the baker", "BEST", "+0.3 h · +10 food"),
    ("Carry flour sacks for more bread", "OKAY", "+1 h · +18 food"),
    ("Ask the baker about the bridges east", "OKAY", "+0.3 h · next leg's danger ×0.9"),
    ("Skip it: the crowd at the door is big", "OKAY", "No cost")]),
  "Des Moines": ("Under the Gold Dome", "Water", "Under the gold-domed capitol, the Guard is purifying river water. They need someone to carry jugs up the hill.", [
    ("Carry jugs for an hour", "BEST", "+1 h · +20 water"),
    ("Take a few jugs and go", "OKAY", "+0.3 h · +8 water"),
    ("Get a bite check while you're here", "OKAY", "+1 h · faster screening at the gate"),
    ("Keep driving toward Illinois", "OKAY", "No cost")]),
  "Cleveland": ("The Stuck River Bridges", "Danger", "The lift bridges over the Cuyahoga River are raised and stuck. A barge crew offers to carry you and your car across.", [
    ("Pay the crew with food", "OKAY", "−10 food · −1 h"),
    ("Help them pole the barge across", "BEST", "+0.5 h · +30 bonus points"),
    ("Drive south around the river", "OKAY", "+1.5 h"),
    ("Jump a half-lowered bridge", "WORST", "Injury 50%, −25 health")]),
  "Buffalo": ("The Wing Bar", "Food", "A wing bar near downtown has its fryers running on a generator. The owner feeds anyone who shovels the lot.", [
    ("Shovel the lot for a hot meal", "BEST", "+1 h · +15 food · +5 health"),
    ("Buy a bucket of wings with fuel", "OKAY", "−2 gal fuel · +12 food"),
    ("Ask about the road east", "OKAY", "+0.3 h · next leg's danger ×0.9"),
    ("Skip the crowd at the bar door", "OKAY", "No cost")]),
  "Worcester": ("The Reservoir Dam", "Water", "The Wachusett Reservoir sits behind a chain fence. Boston's water comes from here, and a work crew guards the dam.", [
    ("Ask the crew to fill your jugs", "BEST", "+0.5 h · +20 water"),
    ("Trade food for water and road news", "OKAY", "−5 food · +15 water · next leg's danger ×0.9"),
    ("Cut the fence and fill up yourself", "RISKY", "+20 water · 30%: caught (held 2 h)"),
    ("Drive on to Boston", "OKAY", "No cost")]),
 },
 "SEA": {
  "Spokane": ("The Giant Red Wagon", "Helping", "In the riverfront park, a giant red wagon slide sits under snow. Families shelter in a pavilion nearby with a food stockpile.", [
    ("Trade water for food at the pavilion", "OKAY", "−5 water · +12 food"),
    ("Clear snow off the pavilion roof", "BEST", "+1 h · +10 food · +40 bonus points"),
    ("Sleep in the pavilion", "OKAY", "+6 h · counts as sleep · −5 food (shared)"),
    ("Keep going east", "OKAY", "No cost")]),
  "Billings": ("The Sugar Factory", "Food", "A sugar beet factory steams on the edge of town. Workers trade bags of sugar and canned goods for help.", [
    ("Help unload beets for an hour", "BEST", "+1 h · +15 food"),
    ("Trade fuel for canned goods", "OKAY", "−2 gal fuel · +12 food"),
    ("Grab sugar bags from the loading dock", "RISKY", "+10 food · injury 20%, −10 health"),
    ("Head back to I-90", "OKAY", "No cost")]),
  "Rapid City / Black Hills": ("The Dinosaur Hill", "Shelter", "Giant concrete dinosaurs stand on a hill above Rapid City. Someone has set up a lookout camp between their legs.", [
    ("Trade food for a look at the roads", "OKAY", "−5 food · next leg's danger ×0.8"),
    ("Join the camp for the night", "BEST", "+6 h · counts as sleep · −5 food (shared)"),
    ("Search the gift shop at the bottom", "RISKY", "+0.5 h · +8 food · +8 water · injury 20%, −10 health"),
    ("Roll on toward the Badlands", "OKAY", "No cost")]),
  "La Crosse": ("The Painted Tanks", "Water", "Six huge storage tanks painted like cans stand by the river. Workers say they hold clean water now.", [
    ("Fill your jugs from the tank valve", "BEST", "+0.5 h · +20 water"),
    ("Trade food for a full drum", "OKAY", "−8 food · +25 water"),
    ("Help the workers patch a leak", "OKAY", "+1 h · +15 water · +30 bonus points"),
    ("Cross the river and keep going", "OKAY", "No cost")]),
  "Indianapolis": ("The Dinosaur Museum", "Helping", "Giant dinosaur statues burst out of a children's museum wall. Inside, volunteers are handing out water to families.", [
    ("Ask for water for the road", "OKAY", "+0.5 h · +10 water"),
    ("Help run the kids' corner for an hour", "BEST", "+1 h · +10 water · +8 food · +30 bonus points"),
    ("Search the museum café", "RISKY", "+12 food · injury 20%, −10 health"),
    ("Keep heading for the river", "OKAY", "No cost")]),
  "Ohio River crossing (CVG)": ("The Farm Stand", "Food", "A farm stand south of the river sells apples and well water. The farmer only wants fuel.", [
    ("Trade 2 gallons for food and water", "OKAY", "−2 gal fuel · +10 food · +10 water"),
    ("Split wood for a share instead", "BEST", "+1 h · +10 food · +10 water"),
    ("Fill up at the well when he isn't looking", "WORST", "+15 water · −40 bonus points"),
    ("Drive on to the river", "OKAY", "No cost")]),
 },
 "AUS": {
  "Little Rock": ("The River Market Hall", "Food", "Little Rock's river market food hall is open. Vendors cook on camp stoves and trade meals for anything useful.", [
    ("Trade water for a hot meal", "OKAY", "−5 water · +12 food · +5 health"),
    ("Wash dishes for a meal and a jug", "BEST", "+1 h · +10 food · +10 water"),
    ("Ask the vendors about the bridges east", "OKAY", "+0.3 h · next leg's danger ×0.9"),
    ("Head east toward Memphis", "OKAY", "No cost")]),
  "Nashville": ("The Temple in the Park", "Water", "A full-size copy of a Greek temple stands in a city park. Survivors have turned its columns into a rainwater station.", [
    ("Fill up at the rain barrels", "BEST", "+0.3 h · +15 water"),
    ("Help set up more barrels", "OKAY", "+1 h · +20 water · +30 bonus points"),
    ("Trade fuel for food too", "OKAY", "−2 gal fuel · +12 food"),
    ("Keep heading east", "OKAY", "No cost")]),
  "Shenandoah Valley": ("The Ridge Overlook", "Scouting", "From an overlook on the ridge road, smoke rises from three valley towns. One town has no smoke at all.", [
    ("Head for the town with no smoke", "RISKY", "+1 h · 50%: +15 food · 50%: an empty town (injury 20%, −10 health)"),
    ("Scout the valley with binoculars first", "BEST", "+0.5 h · next leg's danger ×0.8"),
    ("Fill your bottles at a ridge spring", "OKAY", "+0.5 h · +12 water"),
    ("Drive straight down to the interstate", "OKAY", "No cost")]),
  "Harrisburg / Hershey": ("The Farm Market", "Food", "A farm market near town has shelves of canned vegetables and fresh milk. The farmers ask for help with chores.", [
    ("Help with chores for an hour", "BEST", "+1 h · +15 food · +10 water"),
    ("Trade fuel for jars", "OKAY", "−2 gal fuel · +12 food"),
    ("Ask to sleep in the barn", "OKAY", "+6 h · counts as sleep"),
    ("Keep driving north", "OKAY", "No cost")]),
  "Portsmouth area": ("The Shipyard Gate", "Helping", "Sailors at the naval shipyard gate hand out sealed water and ration packs, but only after a bite check.", [
    ("Get checked and take the rations", "BEST", "+1 h · +10 food · +10 water"),
    ("Skip the check and ask for water only", "OKAY", "50%: +10 water"),
    ("Ask about the road to Maine", "OKAY", "+0.3 h · next leg's danger ×0.9"),
    ("Avoid the soldiers and drive on", "OKAY", "No cost")]),
  "Bangor, ME": ("The Frozen River", "Food", "The Penobscot River is frozen solid. Ice-fishing shacks dot the river, and smoke rises from one with a full catch inside.", [
    ("Walk out and trade for fish", "RISKY", "+0.5 h · +15 food · 20%: the ice cracks (wet clothes)"),
    ("Wait on shore for the fishers to come in", "OKAY", "+1 h · +10 food"),
    ("Warm up in an empty shack", "OKAY", "+1 h · dry off"),
    ("Head straight for the airport gate", "OKAY", "No cost")]),
 },
}

# Each route's callback can now be triggered by 2-3 earlier choices: (scene id, letters, what you did)
CALLBACK_TRIGGERS = {
 "NYC": [("NYC-L4", ["A"], "pushed the wreck aside with the tractor"), ("NYC-L4", ["B"], "gave the farmer a ride home"),
         ("NYC-L4b", ["A"], "helped the barge crew through the lock"), ("NYC-L3b", ["A"], "shared the diner's pantry with a trucker")],
 "BOS": [("BOS-L3", ["D"], "warned the band and gave them a ride"), ("BOS-L4", ["B"], "helped push the bus off the bridge"),
         ("BOS-L5", ["C"], "painted a warning for the next driver"), ("BOS-L1b", ["A"], "unloaded the cadets' truck")],
 "PIT": [("PIT-L2", ["A"], "gave the mother water"), ("PIT-L3", ["A"], "helped someone down from the grain elevator"),
         ("PIT-L3b", ["B"], "helped a farm family load hay")],
 "SLC": [("SLC-L4", ["A"], "threw a man on the ice your tow rope"), ("SLC-L1", ["A"], "splinted a camper's broken leg"),
         ("SLC-L5", ["A"], "filled sandbags for the soldiers")],
 "JAC": [("JAC-L4", ["C"], "traded fairly with the market vendor"), ("JAC-L3", ["A"], "helped in the fairground barns"),
         ("JAC-L5b", ["A"], "shoveled the wing bar's lot")],
 "SEA": [("SEA-L4", ["A"], "jump-started a stranded family's car"), ("SEA-L5", ["B"], "passed out rations at Monument Circle"),
         ("SEA-L1b", ["B"], "cleared snow off the shelter roof")],
 "AUS": [("AUS-L3", ["B"], "helped check the cave tunnel"), ("AUS-L5", ["B"], "helped crank the lift bridge down"),
         ("AUS-L2", ["D"], "helped run the hotel kitchen")],
}

# Callback scenes reworded so any of the triggers fits (the game adds "Because you … on Day N" above the text)
CALLBACKS = {
 "NYC": ("A Thank-You on the Road", "Callback", "Near Omaha, a pickup flashes its lights. Someone you helped back east radioed ahead, and the driver brings you a can of fuel.", [
    ("Take the fuel", "BEST", "+5 gal fuel"), ("Ask for road news instead", "OKAY", "Next leg's danger ×0.8"),
    ("Take half and ask for news", "OKAY", "+3 gal fuel · next leg's danger ×0.9"), ("Tell him to keep it for his family", "OKAY", "+30 bonus points")]),
 "BOS": ("Someone Remembers You", "Callback", "At the Albuquerque gate, someone in line recognizes you and tells the guards what you did on the road.", [
    ("Ask them to vouch for you", "BEST", "Gate screening 2 h faster"), ("Thank them and chat in line", "OKAY", "+20 bonus points"),
    ("Wave and keep your place", "OKAY", "No change"), ("Share some water with them", "OKAY", "−5 water · +30 bonus points")]),
 "PIT": ("Word from the Road", "Callback", "At the Las Vegas gate, a soldier reads a radio note: someone you helped on the road called in your plate as a friendly.", [
    ("Ask the soldier to fast-track you", "BEST", "Gate screening 2 h faster"), ("Ask whether they made it", "OKAY", "+20 bonus points"),
    ("Say nothing", "OKAY", "No change"), ("Leave them a note at the gate", "OKAY", "+30 bonus points")]),
 "SLC": ("Word Reached the Harbor", "Callback", "At the ferry, a Coast Guard crewman recognizes you from a radio report about what you did on the road.", [
    ("Accept a seat on his boat", "BEST", "Gate screening 2 h faster"), ("Ask how they heard about you", "OKAY", "+20 bonus points"),
    ("Wave and wait your turn", "OKAY", "No change"), ("Send food back with the crew", "OKAY", "−5 food · +30 bonus points")]),
 "JAC": ("A Familiar Face", "Callback", "At the Boston Harbor dock, someone working the ration line remembers you from the road.", [
    ("Ask him to vouch for you", "BEST", "Gate screening 2 h faster"), ("Trade with him again", "OKAY", "−5 water · +10 food"),
    ("Nod and stay in line", "OKAY", "No change"), ("Give him a gift for his help", "OKAY", "Lose 1 item · +40 bonus points")]),
 "SEA": ("Blankets at the Gate", "Callback", "At the Cincinnati gate, people you helped on the road are handing out blankets to the line.", [
    ("Ask the helpers to vouch for you", "BEST", "Gate screening 2 h faster"), ("Take a blanket", "OKAY", "Coat"),
    ("Smile and keep your spot", "OKAY", "No change"), ("Help them hand out blankets", "OKAY", "+0.5 h · +40 bonus points")]),
 "AUS": ("Word Travels North", "Callback", "Near Bangor, a radio call comes through: people you helped on the road have told the Maine gate about you.", [
    ("Ask the gate to expect you", "BEST", "Gate screening 2 h faster"), ("Thank them on the radio", "OKAY", "+20 bonus points"),
    ("Ignore the call", "OKAY", "No change"), ("Pass along road news for them", "OKAY", "+30 bonus points")]),
}

# Emergency scenes when food or water runs out (like the fuel ones). Three of each, used in turn.
RESCUE = {
 "food": [
  ("Empty Stomach", "Food", "You're down to your last {N} food and your hands are shaking. A closed rest stop and a farmhouse with a lit window are both close by.", [
    ("Knock at the farmhouse and ask for a meal", "BEST", "+1 h · +15 food"),
    ("Break into the rest-stop vending machines", "RISKY", "+12 food · NOISE next scene · injury 20%, −10 health"),
    ("Trade water for food at the farmhouse", "OKAY", "−8 water · +15 food"),
    ("Keep driving hungry", "WORST", "No change")]),
  ("The Church Pantry", "Food", "You're almost out of food, down to your last {N}. A small church on the edge of town has a sign: FOOD FOR TRAVELERS.", [
    ("Line up at the pantry", "BEST", "+1.5 h · +18 food"),
    ("Help stack boxes for extra cans", "OKAY", "+2 h · +22 food"),
    ("Take a bag from the porch and go", "RISKY", "+10 food · −30 bonus points"),
    ("Skip it and push on", "WORST", "No change")]),
  ("Orchard in Winter", "Food", "You're down to your last {N} food. An orchard by the road still has apples stored in a cold barn.", [
    ("Fill a bag from the barn", "BEST", "+0.5 h · +12 food"),
    ("Look for the owner to ask first", "OKAY", "+1 h · +15 food · +20 bonus points"),
    ("Search the farmhouse too", "RISKY", "+1 h · +20 food · injury 25%, −10 health"),
    ("Drive on without stopping", "WORST", "No change")]),
  ("The Grocery Truck", "Food", "You're down to your last {N} food. A delivery truck sits jackknifed across the shoulder, its back door hanging open.", [
    ("Take what's left of the canned goods", "BEST", "+1 h · +15 food"),
    ("Climb into the cab for the driver's cooler", "RISKY", "+0.5 h · +10 food · injury 25%, −10 health"),
    ("Share the boxes with the family stopped behind you", "OKAY", "+1 h · +10 food · +20 bonus points"),
    ("Leave it and keep driving", "WORST", "No change")]),
  ("The Shelter Kitchen", "Food", "You're almost out of food, down to your last {N}. A school gym has become a shelter, and volunteers are handing out hot soup at the door.", [
    ("Line up for soup and a bag of bread", "BEST", "+1.5 h · +16 food"),
    ("Help serve for an hour for a bigger share", "OKAY", "+2.5 h · +22 food · +30 bonus points"),
    ("Grab a box from the storage room and slip out", "RISKY", "+12 food · injury 20%, −10 health"),
    ("Skip it to stay away from the crowd", "WORST", "No change")]),
  ("Fishing Shack", "Food", "You're down to your last {N} food. An ice-fishing shack on a frozen pond has a cooler and a stack of canned chili inside.", [
    ("Take the canned chili", "BEST", "+0.5 h · +12 food"),
    ("Fish through the open hole for an hour", "OKAY", "+1.5 h · +14 food"),
    ("Walk out farther on the ice to the bigger shacks", "RISKY", "+1 h · +20 food · injury 30%, −12 health"),
    ("Drive on without stopping", "WORST", "No change")]),
 ],
 "water": [
  ("Dry Throat", "Water", "You're down to your last {N} water. A creek runs under the next bridge, and a gas station sits dark up the road.", [
    ("Boil creek water on the shoulder", "BEST", "+1 h · +15 water"),
    ("Check the gas station cooler", "RISKY", "+15 water · injury 20%, −10 health"),
    ("Trade food for bottles at a farmhouse", "OKAY", "−8 food · +15 water"),
    ("Keep driving thirsty", "WORST", "No change")]),
  ("The Fire Station", "Water", "You're almost out of water, down to your last {N}. Firefighters at a small station are filling jugs from their tank truck.", [
    ("Ask them to fill your jugs", "BEST", "+0.5 h · +18 water"),
    ("Help them roll hoses for extra", "OKAY", "+1.5 h · +22 water · +20 bonus points"),
    ("Fill up from the hydrant out back", "RISKY", "+15 water · 30%: caught (held 2 h)"),
    ("Skip it and push on", "WORST", "No change")]),
  ("Snow on the Roof", "Water", "You're down to your last {N} water. Clean snow is piled on a barn roof beside the road.", [
    ("Melt snow over a small fire", "BEST", "+1.5 h · +15 water"),
    ("Melt it on the engine and keep moving", "OKAY", "+0.5 h · +8 water"),
    ("Climb up for the cleanest snow", "RISKY", "+1 h · +20 water · injury 25%, −10 health"),
    ("Drive on without stopping", "WORST", "No change")]),
  ("The Water Tower", "Water", "You're down to your last {N} water. A small town's water tower still has a working spigot at its base, and people are filling bottles.", [
    ("Wait your turn at the spigot", "BEST", "+1 h · +16 water"),
    ("Help carry jugs for an older couple first", "OKAY", "+1.5 h · +16 water · +20 bonus points"),
    ("Cut to the front of the line", "RISKY", "+14 water · injury 25%, −10 health"),
    ("Skip it and push on", "WORST", "No change")]),
  ("Bottled Water Pallet", "Water", "You're almost out of water, down to your last {N}. Behind a closed big-box store, a pallet of bottled water sits by the loading dock.", [
    ("Take a few cases and go", "BEST", "+0.5 h · +15 water"),
    ("Load up as much as you can carry", "RISKY", "+1 h · +22 water · injury 25%, −10 health"),
    ("Leave a few cases for the next people", "OKAY", "+0.5 h · +12 water · +20 bonus points"),
    ("Drive on without stopping", "WORST", "No change")]),
  ("The Ice Machine", "Water", "You're down to your last {N} water. A motel's ice machine is full, and the power is still on.", [
    ("Fill your bags with ice and let it melt as you drive", "BEST", "+0.5 h · +14 water"),
    ("Search the motel rooms for bottled water too", "RISKY", "+1 h · +20 water · injury 25%, −10 health"),
    ("Boil the ice in the motel kitchen first", "OKAY", "+1.5 h · +16 water"),
    ("Keep driving thirsty", "WORST", "No change")]),
 ],
}
