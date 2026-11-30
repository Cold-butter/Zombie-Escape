# Unique, place-specific scenes for the storyline scripts (doc only; not in the game).
# Each stop gets its own local scene, each fork names that stretch's real roads, and each
# route has its own passenger, fatigue, car, callback and gate scenes. Nothing repeats.
# Scene: (title, theme, text, [(choice, rating, effect) x4]).  Fork: dest -> (road line, A, B, C, D)
# where A/B are (text) and keep the game's interstate / back-road effects; C/D are (text, rating, effect).

FAST = "On schedule · danger ×1.25 this leg"
SAFE = "+2 h · +15% fuel · danger ×0.6 · town finds −25%"

R = {}

R["NYC"] = dict(
 stops={
  "Pocono Mountains": ("The Ski Lodge Fire", "Cold", "A ski lodge glows on the dark mountain. Its generator hums and the lobby fireplace is lit. Nobody answers the door.", [
    ("Check every room, then sleep by the fire", "BEST", "+1 h, then a full night's sleep · no cold damage"),
    ("Go straight to sleep by the fire", "RISKY", "Counts as sleep · 25%: something upstairs (injury, −15 health)"),
    ("Siphon the generator's fuel tank", "RISKY", "+5 gal fuel · counts as a siphon · the lodge goes dark"),
    ("Raid the rental shop for warm gear", "OKAY", "+0.5 h · coat · injury 15%, −10 health")]),
  "Toledo": ("The Auto Plant Lot", "Scarce supplies", "Rows of brand-new SUVs sit outside a car assembly plant. A guard shack holds the keys. Each tank has about a gallon.", [
    ("Drain a gallon from five of them", "OKAY", "+1.5 h · +5 gal fuel · counts as a siphon"),
    ("Swap your car for a new SUV", "RISKY", "New car (condition 100) with 1 gal · +0.5 h"),
    ("Take the guard shack's first-aid kit", "BEST", "+0.3 h · medkit"),
    ("Leave: the lot is too open", "OKAY", "No cost")]),
  "Joliet area": ("The Riverboat Casino", "Danger", "Survivors have barricaded a riverboat casino on the Des Plaines River. Slot machines chime nonstop, drawing infected to the gangway.", [
    ("Cut the casino's power at the shore box", "BEST", "+0.5 h · injury 15%, −10 health · survivors share 10 food"),
    ("Run the gangway to trade for food", "RISKY", "+10 food · injury 35%, −15 health"),
    ("Drive on before the noise draws more infected", "OKAY", "No cost"),
    ("Honk to pull the infected off the gangway", "WORST", "NOISE next scene · +40 bonus points · injury 30%, −15 health")]),
  "Davenport / Quad Cities": ("The Tractor Dealership", "Helping", "An older farmer waves you into a Moline tractor dealership. A wreck blocks his lane home, and his bad hip keeps him off the tractor.", [
    ("Drive the tractor and push the wreck aside", "BEST", "+1 h · +60 bonus points · he gives you 4 gal fuel"),
    ("Give him a ride home", "OKAY", "Passenger to the next stop (food and water ×1.5) · +40 bonus points"),
    ("Point him to the Guard post", "OKAY", "+10 bonus points"),
    ("Take the dealership's fuel and go", "WORST", "+5 gal fuel · −50 bonus points")]),
  "North Platte": ("The Rail Yard Tower", "Scouting", "A visitor tower looks over North Platte's giant rail yard. From the top you could spot a clear road west, or a group of infected moving between the trains.", [
    ("Climb up and scout the roads", "BEST", "+0.5 h · next leg's danger ×0.8"),
    ("Search the gift shop for snacks", "OKAY", "+0.3 h · +5 food"),
    ("Sleep on the locked top floor", "OKAY", "Counts as sleep · danger ×0.7 tonight"),
    ("Cross the rail yard on foot as a shortcut", "RISKY", "−1 h · injury 30%, −15 health")]),
  "Rock Springs": ("Wild Horses on I-80", "Surprise", "A band of wild horses stands on the dark interstate, spooked by something in the sagebrush. They won't move.", [
    ("Wait with your lights off until they move", "BEST", "+1 h"),
    ("Honk and roll through slowly", "RISKY", "NOISE next scene · crash chance ×1.5"),
    ("Go around on the frontage road", "OKAY", "+0.5 h · car −5"),
    ("Get out and see what spooked them", "WORST", "Injury 40%, −20 health · 50%: +5 food from an empty camp")]),
 },
 forks={
  "Pocono Mountains": ("Two ways out of the city: the George Washington Bridge or the tunnels under the Hudson.",
    "Take I-80 west across New Jersey", "Take US-46 through the river towns",
    ("Leave by the Holland Tunnel and take I-78", "OKAY", "+1 h · danger ×0.9 · if it jams there's no turning back (injury 10%, −10 health)"),
    ("Cross the George Washington Bridge behind a Guard truck", "BEST", "+1.5 h · danger ×0.7")),
  "Toledo": ("Pennsylvania is 300 miles of hills and snow between you and Ohio.",
    "Take I-80 straight across Pennsylvania", "Take US-6 across northern Pennsylvania",
    ("Take the Pennsylvania Turnpike, toll gates up", "OKAY", "Normal danger · 30%: a jam at a toll plaza (+1 h)"),
    ("Ride behind a salt truck on I-80", "BEST", "+1 h · crash chance halved · danger ×0.9")),
  "Joliet area": ("Past Toledo, the roads squeeze between Lake Michigan and the Indiana steel towns.",
    "Take the Indiana Toll Road (I-80/90)", "Take US-20 through the lake towns",
    ("Cut through Gary on the Borman Expressway", "RISKY", "−0.5 h · danger ×1.5 this leg"),
    ("Rest first in Elkhart's empty RV lots", "OKAY", "+2 h · counts as sleep · 50%: +5 gal fuel from a parked RV")),
  "Davenport / Quad Cities": ("West of Joliet, the land flattens into farm country all the way to the Mississippi.",
    "Stay on I-80 west", "Follow the Illinois River on county roads",
    ("Take I-88, the tollway, to Moline", "BEST", "+0.5 h · danger ×0.8 (the toll road is emptier)"),
    ("Follow a grain train on the gravel service road", "OKAY", "+1.5 h · danger ×0.7 · car −5")),
  "North Platte": ("Iowa and eastern Nebraska roll past in long, empty miles.",
    "Take I-80 across Iowa and Nebraska", "Take US-34 across southern Iowa",
    ("Shelter overnight at a Lincoln football stadium", "OKAY", "+2 h · counts as sleep · danger ×0.8"),
    ("Ride along with a cattle hauler; the driver joins you", "OKAY", "+0.5 h · danger ×0.8 · passenger until North Platte (food and water ×1.5) · +3 gal fuel")),
  "Rock Springs": ("Wyoming's I-80 closes in high wind and snow; gates drop across the on-ramps.",
    "Take I-80 over the Wyoming plains", "Take US-30 through Medicine Bow",
    ("Wait in Cheyenne for the wind warning to lift", "OKAY", "+3 h · no wind crash risk this leg"),
    ("Drive around a closed snow gate", "WORST", "On schedule · crash chance doubles · 30%: Guard turns you back (+2 h)")),
  "Salt Lake City": ("The last stretch drops out of the mountains into the Salt Lake valley.",
    "Take I-80 down Parleys Canyon", "Take US-40 to Heber, then US-189 down Provo Canyon",
    ("Stop at the Evanston weigh station for Guard news", "OKAY", "+0.5 h · see the gate's wait time ahead"),
    ("Follow the rail line through Echo Canyon", "RISKY", "+1 h · danger ×0.7 · rough road: car −10")),
 },
 passenger=("Truckers on the CB", "Passenger", "Your passenger finds a CB radio under the seat. Truckers are calling out road warnings, and your passenger wants to answer every one.", [
    ("Let them relay the warnings", "BEST", "Next leg's danger ×0.8"),
    ("Turn it off to stay quiet", "OKAY", "No change"),
    ("Ask a trucker to trade fuel", "RISKY", "+4 gal fuel · 30%: the trucker tails you (danger ×1.2)"),
    ("Drop your passenger at a truck stop", "OKAY", "Passenger leaves · food and water drain back to normal")]),
 fatigue=("The Straight Road", "Fatigue", "West of Kearney, I-80 runs perfectly straight for hours. Your eyes keep closing.", [
    ("Sleep 2 hours at a rest area", "BEST", "+2 h · fatigue reset"),
    ("Chew coffee beans from the glovebox", "OKAY", "Fatigue −20"),
    ("Open the window to the freezing air", "RISKY", "Fatigue −15 · −5 health (cold)"),
    ("Push on, counting mile markers", "WORST", "Crash chance doubles this leg")]),
 car=("The Wyoming Shimmy", "Car trouble", "Across Wyoming, the car shakes hard at 60 mph. A wheel weight flew off on the ice.", [
    ("Slow to 45 and keep going", "OKAY", "+1 h · car −5"),
    ("Rebalance it at a Rawlins tire shop", "BEST", "+1.5 h · car +20"),
    ("Ignore it", "WORST", "Car −20 · crash chance ×1.5"),
    ("Swap in the spare from the trunk", "OKAY", "+0.5 h · car +10")]),
 callback=("The Farmer's Thank-You", "Callback", "Near Omaha, a pickup flashes its lights. It's the farmer's son, sent with a can of fuel to thank you for clearing his lane.", "NYC-L4 (pushed the wreck with the tractor)", [
    ("Take the fuel", "BEST", "+5 gal fuel"),
    ("Ask for road news instead", "OKAY", "Next leg's danger ×0.8"),
    ("Take half and ask for news", "OKAY", "+3 gal fuel · next leg's danger ×0.9"),
    ("Tell him to keep it for the farm", "OKAY", "+30 bonus points")]),
 gate=("Parleys Canyon Checkpoint", "Gate", "At the mouth of Parleys Canyon, soldiers stop every car before the Salt Lake valley. A medic points a thermometer at your face.", [
    ("Roll down the window and let them check", "BEST", "+0.5 h screening"),
    ("Tell them which counties you crossed", "OKAY", "+1 h · faster bite screening"),
    ("Ask to skip ahead: you're low on water", "RISKY", "−1 h · 50%: sent to the back (+2 h)"),
    ("Try the frontage road around the checkpoint", "WORST", "Caught: held 3 h · −50 bonus points")]),
)

R["BOS"] = dict(
 stops={
  "Hudson Valley": ("The Cider House", "Scarce supplies", "A Hudson Valley cider house has crates of apples and jugs of cider. The owner is gone. A sign says: TAKE WHAT YOU NEED.", [
    ("Take one crate and leave a note", "BEST", "+10 food · +10 water · +20 bonus points"),
    ("Fill the whole trunk", "RISKY", "+25 food · +15 water · car −5 · 30%: the owner returns (−30 bonus points)"),
    ("Take nothing", "OKAY", "No cost"),
    ("Sleep in the cold storage room", "OKAY", "Counts as sleep · −5 health (cold)")]),
  "Harrisburg": ("Sirens on the River", "Surprise", "Sirens wail from the nuclear plant on the Susquehanna. A recording says it's only a test, but people are fleeing and clogging the bridges.", [
    ("Wait it out in a parking garage", "OKAY", "+1.5 h · danger ×0.8"),
    ("Join the crowd crossing the river", "RISKY", "On schedule · injury 25%, −10 health"),
    ("Take a back road north to a quiet bridge", "BEST", "+1 h · −1 gal fuel"),
    ("Ask a state trooper what's going on", "OKAY", "+0.5 h · see the next 2 counties' news")]),
  "Nashville": ("Broadway Neon", "Danger", "On Nashville's Broadway, a band is still playing in an empty bar. The music carries for blocks, and infected are gathering outside.", [
    ("Sneak in the back for the kitchen's food", "RISKY", "+15 food · injury 30%, −15 health"),
    ("Cut the bar's power from the alley", "BEST", "+0.5 h · the street goes quiet (danger ×0.7 tonight)"),
    ("Drive past without stopping", "OKAY", "No cost"),
    ("Warn the band and offer them a ride", "OKAY", "2 passengers to the next stop (food and water ×2) · +80 bonus points")]),
  "Memphis": ("The M Bridge", "Danger", "The lit bridge over the Mississippi, shaped like a giant M, is the only way west. Halfway across, a broken-down bus blocks two lanes.", [
    ("Squeeze past on the shoulder", "RISKY", "On schedule · car −10 · injury 15%, −10 health"),
    ("Help push the bus aside", "BEST", "+1 h · +60 bonus points · injury 15%, −10 health"),
    ("Back up and wait for the Guard", "OKAY", "+2 h"),
    ("Search the bus for supplies", "WORST", "+10 food · injury 40%, −20 health")]),
  "Amarillo": ("Painted Cars in a Field", "Surprise", "West of Amarillo, ten old cars stand nose-down in a field, covered in spray paint. Someone painted WATER HERE and an arrow on one.", [
    ("Follow the arrow carefully", "OKAY", "+0.5 h · 50%: +15 water · 30%: a trap (injury, −15 health)"),
    ("Leave it: arrows can be traps", "OKAY", "No cost"),
    ("Paint a warning for the next driver", "BEST", "+0.2 h · +30 bonus points"),
    ("Search the whole field fast", "RISKY", "+0.3 h · 50%: +10 water · injury 25%, −10 health")]),
  "Santa Rosa area": ("The Blue Hole", "Water", "Santa Rosa's Blue Hole is a deep, clear spring. The water is ice-cold and clean. The dive shop beside it is boarded up.", [
    ("Fill every bottle you have", "BEST", "+0.5 h · +25 water"),
    ("Break into the dive shop", "RISKY", "+0.5 h · 50%: a wetsuit (works like a coat) · injury 20%, −10 health"),
    ("Wash up and drink your fill", "OKAY", "+0.5 h · +10 water · +5 health · wet clothes"),
    ("Keep moving: the spring is too open", "OKAY", "No cost")]),
 },
 forks={
  "Hudson Valley": ("Leaving Boston, the Berkshire hills stand between you and the Hudson.",
    "Take the Mass Pike (I-90) west", "Take US-20 through the Berkshire towns",
    ("Take I-84 through Hartford", "OKAY", "+0.5 h · danger ×1.1 · 50%: +4 gal fuel in Hartford"),
    ("Take the Mohawk Trail (Route 2)", "RISKY", "+2 h · danger ×0.6 · icy hills: crash chance ×1.5")),
  "Harrisburg": ("From the Hudson, the roads run southwest through Pennsylvania's coal valleys.",
    "Take I-84 and I-81 south", "Take US-209 down the Delaware valley",
    ("Cross the Hudson on the Bear Mountain Bridge", "OKAY", "−0.5 h · 30%: the bridge is closed (+1 h)"),
    ("Take I-78 past the Allentown warehouses", "RISKY", "On schedule · danger ×1.2 · 50%: +10 food")),
  "Nashville": ("The long Appalachian valley leads south toward Tennessee.",
    "Take I-81 south down the valley", "Take US-460 through Lynchburg",
    ("Cut over the Blue Ridge on US-58", "OKAY", "+1.5 h · danger ×0.6 · mountain fuel +20%"),
    ("Follow a line of freight trucks", "BEST", "+1 h · danger ×0.8 · a driver gives you 5 gal fuel")),
  "Memphis": ("Between Nashville and Memphis lie 200 miles of Tennessee hills and river bottoms.",
    "Take I-40 west", "Take the two-lane highway through Jackson",
    ("Start down the Natchez Trace Parkway", "OKAY", "+2.5 h · danger ×0.5 · no stores on the parkway"),
    ("Siphon from cars at an I-40 rest area", "RISKY", "+0.5 h · +4 gal fuel · counts as a siphon")),
  "Amarillo": ("West of Memphis, the road crosses Arkansas and Oklahoma into the Texas Panhandle.",
    "Take I-40 across Arkansas and Oklahoma", "Take US-64 through the Ozark foothills",
    ("Shelter overnight at the Oklahoma City fairgrounds", "OKAY", "+3 h · counts as sleep · danger ×0.8"),
    ("Follow old Route 66 through the Oklahoma towns", "BEST", "+1.5 h · danger ×0.7 · 50%: +5 food at a diner")),
  "Santa Rosa area": ("New Mexico starts with wide-open ranch country and strong winds.",
    "Take I-40 west into New Mexico", "Take the frontage roads past the ranches",
    ("Pump old motel tanks in Tucumcari", "OKAY", "+0.5 h · 50%: +6 gal fuel"),
    ("Race west ahead of a dust storm", "RISKY", "−1 h · crash chance doubles (dust)")),
  "Albuquerque safe zone": ("Albuquerque sits past the mountains, through Tijeras Canyon.",
    "Take I-40 through Tijeras Canyon", "Take US-285 to Santa Fe, then I-25 south",
    ("Take the Turquoise Trail (NM-14) through Madrid", "OKAY", "+1.5 h · danger ×0.6 · 50%: +5 water at a shop"),
    ("Wait at Clines Corners for the gate's call-in time", "BEST", "+1 h · see the gate's wait time ahead")),
 },
 passenger=("The Hand-Painted Sign", "Passenger", "In an Oklahoma town, your passenger spots a church with a hand-painted FOOD sign and begs you to stop.", [
    ("Stop for 30 minutes", "OKAY", "+0.5 h · +10 food"),
    ("Say no and keep moving", "OKAY", "No change"),
    ("Let them go in alone while you wait", "RISKY", "+0.5 h · 30%: they come back scratched"),
    ("Drop them off at the church", "BEST", "Passenger leaves · +30 bonus points")]),
 fatigue=("The Panhandle Stare", "Fatigue", "The Texas Panhandle is flat for hours. You catch yourself drifting onto the rumble strip.", [
    ("Pull over and nap 90 minutes", "BEST", "+1.5 h · fatigue reset"),
    ("Turn the radio up loud", "RISKY", "Fatigue −10 · NOISE next scene"),
    ("Drink a soda from the cooler", "OKAY", "−2 water · fatigue −15"),
    ("Keep going", "WORST", "Crash chance doubles this leg")]),
 car=("The Boiling Radiator", "Car trouble", "Climbing the Ozark hills, steam pours from your hood. The radiator is boiling over.", [
    ("Let it cool and top it off with water", "BEST", "+1 h · −5 water · car +10"),
    ("Run the heater on high to pull off heat", "OKAY", "Car −10 · fatigue +10"),
    ("Pour in melted snow from a ditch", "OKAY", "+0.5 h · car +5"),
    ("Push on to the next town", "WORST", "Car −25")]),
 callback=("The Band Plays Again", "Callback", "At the Albuquerque gate, a familiar guitar starts up. The band you warned in Nashville is playing for the people in line.", "BOS-L3 (warned the band and gave them a ride)", [
    ("Ask them to vouch for you", "BEST", "Gate screening 2 h faster"),
    ("Sing along", "OKAY", "+20 bonus points"),
    ("Wave and keep your place", "OKAY", "No change"),
    ("Share some water with them", "OKAY", "−5 water · +30 bonus points")]),
 gate=("The Big I Checkpoint", "Gate", "Soldiers have closed the Big I, where I-40 meets I-25 in Albuquerque. Screening tents stand under the overpasses.", [
    ("Wait in the I-40 line", "OKAY", "+2 h"),
    ("Ask a soldier which line moves faster", "BEST", "+0.5 h, then +1 h"),
    ("Leave the car and walk to the tents", "RISKY", "−1 h · you leave the car · exposure medium"),
    ("Cut over to the I-25 line", "WORST", "Caught cutting in: held 3 h")]),
)

R["PIT"] = dict(
 stops={
  "Indianapolis": ("The Speedway Garages", "Scarce supplies", "The famous racetrack's garages are locked, but fuel drums sit behind the fence. Infected wander the empty grandstands.", [
    ("Roll one drum out quietly", "BEST", "+1 h · +8 gal fuel · injury 15%, −10 health"),
    ("Climb the fence for two drums", "RISKY", "+15 gal fuel · injury 35%, −15 health"),
    ("Search the souvenir stand", "OKAY", "+0.5 h · +5 food"),
    ("Skip it: the grandstands echo", "OKAY", "No cost")]),
  "St. Louis": ("Under the Arch", "Helping", "Hundreds wait on the riverfront under the Gateway Arch for Guard barges. A mother with two kids asks if you have water.", [
    ("Give her water", "BEST", "−10 water · +60 bonus points"),
    ("Offer her family a ride west", "OKAY", "3 passengers to the next stop (food and water ×2.5) · +100 bonus points"),
    ("Ask her about the barge schedule", "OKAY", "+0.5 h · next leg's danger ×0.9"),
    ("Leave before others ask", "OKAY", "No cost")]),
  "Goodland": ("The Grain Elevator", "Surprise", "A tall grain elevator stands over Goodland. Wind howls across the plains, and someone waves a flashlight from the top.", [
    ("Climb up and help them down", "BEST", "+1 h · +50 bonus points · injury 15%, −10 health"),
    ("Shout up to ask what they can see", "OKAY", "+0.3 h · next leg's danger ×0.9"),
    ("Drive on", "OKAY", "No cost"),
    ("Shelter from the wind inside the elevator", "RISKY", "Counts as sleep · 30%: grain dust (−10 health)")]),
  "Summit County (Rockies)": ("The Frozen Reservoir", "Mountain", "The road around a frozen mountain reservoir is jammed with stalled cars. Ice fishermen's tracks cross straight to the far shore.", [
    ("Drive across the ice", "WORST", "−1 h · 30%: the ice cracks (car −40, wet clothes)"),
    ("Walk past the jam to find a free car", "RISKY", "New car (condition 60, 4 gal) · injury 20%, −10 health · cold"),
    ("Wait for the jam to clear", "OKAY", "+2 h · cold"),
    ("Take the long road around", "BEST", "+1 h · −2 gal fuel")]),
  "Grand Junction, CO to Utah desert": ("No Services Ahead", "Scarce supplies", "In Green River, Utah, a sign warns of no services for over 100 miles. The last station is out of gas but still sells water.", [
    ("Trade food for all the water you can carry", "BEST", "−5 food · +15 water"),
    ("Siphon cars in the closed motel lot", "RISKY", "+5 gal fuel · counts as a siphon · injury 15%, −10 health"),
    ("Wait for the fuel truck that's 'coming soon'", "OKAY", "+3 h · 50%: +8 gal fuel"),
    ("Drive the stretch slowly to save fuel", "OKAY", "+1 h · fuel use −15% this leg")]),
  "Las Vegas approach": ("The Narrow Gorge", "Danger", "I-15 squeezes through a steep river gorge. A rockslide left one lane open, and a car sits in it with its doors open.", [
    ("Check the car slowly", "RISKY", "+0.3 h · 50%: +5 water · injury 25%, −15 health"),
    ("Push it aside with your bumper", "OKAY", "Car −10"),
    ("Wait for someone else to move it", "OKAY", "+1.5 h"),
    ("Walk ahead and scout first", "BEST", "+0.5 h · danger ×0.8 this leg")]),
 },
 forks={
  "Indianapolis": ("West of Pittsburgh, the old National Road runs beside the interstate across Ohio.",
    "Take I-70 west through Columbus", "Take US-40, the old National Road",
    ("Detour past the Dayton air base gates", "OKAY", "+1 h · danger ×0.8 · 50%: Guard rations (+10 food)"),
    ("Fill up at a Richmond, Indiana truck stop", "OKAY", "+0.5 h · +5 gal fuel · danger ×1.1")),
  "St. Louis": ("Southern Illinois is flat farmland all the way to the Mississippi.",
    "Take I-70 west across Illinois", "Take US-40 through Vandalia",
    ("Cross the river upstream at Alton", "BEST", "+1 h · danger ×0.7"),
    ("Wait for a Guard barge at the riverfront", "OKAY", "+2 h · danger ×0.6 · screened on board")),
  "Goodland": ("Missouri and Kansas stretch 400 miles west of the river.",
    "Take I-70 across Missouri and Kansas", "Take US-24 through the Kansas farm towns",
    ("Take US-36 across northern Kansas", "OKAY", "+2.5 h · danger ×0.5 · few towns: town finds −50%"),
    ("Race a prairie windstorm on I-70", "RISKY", "−1 h · crash chance ×1.5")),
  "Summit County (Rockies)": ("Past Denver, I-70 climbs straight into the Rockies.",
    "Take I-70 into the mountains", "Take US-40 through Hugo and Limon",
    ("Chain up in Georgetown before the climb", "BEST", "+1 h · crash chance halved on the climb"),
    ("Skip Denver on the E-470 toll road", "OKAY", "+0.5 h · danger ×0.7")),
  "Grand Junction, CO to Utah desert": ("West of the Divide, I-70 follows the Colorado River through tight canyons.",
    "Take I-70 through Glenwood Canyon", "Take the frontage roads along the river",
    ("Wait out a rockslide closure in the canyon", "OKAY", "+2 h · danger ×0.8"),
    ("Fuel up in Rifle before the empty stretch", "BEST", "+0.5 h · +5 gal fuel")),
  "Las Vegas approach": ("Southern Utah is red rock and long gaps between towns.",
    "Take I-70 west, then I-15 south", "Take US-89 through the Utah valleys",
    ("Fill water jugs at a Green River ranger station", "OKAY", "+0.5 h · +10 water"),
    ("Cut through the one-lane tunnel road near Zion", "RISKY", "+2 h · danger ×0.5 · one lane: no passing")),
  "Las Vegas safe zone": ("The desert opens up below you. The city glows on the horizon.",
    "Take I-15 the rest of the way", "Take NV-169 through the Moapa Valley",
    ("Stop at Mesquite for water and news", "OKAY", "+1 h · +10 water · 30%: a scuffle (injury, −10 health)"),
    ("Follow an Air Force convoy from Nellis", "BEST", "+1 h · danger ×0.6 · faster gate screening")),
 },
 passenger=("Stopping at Every Car", "Passenger", "In the Utah desert, your passenger wants to stop at every abandoned car to look for food.", [
    ("Let them check one", "OKAY", "+0.5 h · 50%: +5 food"),
    ("Keep moving", "OKAY", "No change"),
    ("Search them together", "RISKY", "+1 h · +10 food · injury 20%, −10 health"),
    ("Drop them at the next ranger station", "BEST", "Passenger leaves · +30 bonus points")]),
 fatigue=("Kansas at Midnight", "Fatigue", "Western Kansas is pitch-black, and the white line hypnotizes you. You just missed your exit.", [
    ("Sleep in a church parking lot", "BEST", "+3 h · fatigue reset · danger ×0.9"),
    ("Sing out loud", "OKAY", "Fatigue −10"),
    ("Slap your face and push on", "WORST", "Crash chance ×1.5"),
    ("Stop for coffee at a truck stop", "OKAY", "+0.5 h · fatigue −25 · −3 food")]),
 car=("Thin Air, Weak Engine", "Car trouble", "Near the Continental Divide, your engine sputters and loses power in the thin air.", [
    ("Shift low and crawl up", "OKAY", "+1 h · fuel +20% this leg"),
    ("Pull over and clean the air filter", "BEST", "+0.5 h · car +10"),
    ("Floor it", "WORST", "Car −20"),
    ("Turn back for a lower road", "OKAY", "+2 h")]),
 callback=("Word from the Riverfront", "Callback", "At the Las Vegas gate, a soldier reads a radio note: the mother you gave water to under the Arch called in your plate as a friendly.", "PIT-L2 (gave the mother water)", [
    ("Ask the soldier to fast-track you", "BEST", "Gate screening 2 h faster"),
    ("Ask whether her family made it", "OKAY", "+20 bonus points"),
    ("Say nothing", "OKAY", "No change"),
    ("Leave her a note at the gate", "OKAY", "+30 bonus points")]),
 gate=("The Welcome Sign Gate", "Gate", "The safe zone gate stands under the old Welcome to Las Vegas sign. A bright billboard flashes: WAIT TIME 3 HOURS.", [
    ("Get in line", "OKAY", "+3 h"),
    ("Hand out water to people in line", "BEST", "−10 water · +2 h · +60 bonus points · faster screening"),
    ("Try the airport entrance instead", "RISKY", "−1 h · 50%: turned back (+2 h)"),
    ("Argue with the guard", "WORST", "Held 4 h")]),
)
