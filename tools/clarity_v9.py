"""v9 clarity pass: exact text replacements so every scene reads clearly (and no scene states a temperature).
Applied to the main scenes (content JSON) and the storyline sources (scenario_revisions/v7_routes/*.py). Safe to rerun."""
import json, os, glob

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
FIX = {
    # 7-day main scenes
    "An empty diner, an SUV idling with its door wide open, and people waving from an apartment lobby.": "Nearby you see an empty diner, an SUV idling with its door wide open, and people waving from an apartment lobby.",
    "Snow Shoe, Pennsylvania. A truck stop roars with a generator and bright lights.": "You stop in Snow Shoe, Pennsylvania. A truck stop is lit up and running on a loud generator.",
    "Give the guards your name from the Fort Lee survivor list": "Ask the guards to find your name on the Fort Lee survivor list",
    "Show the dorm's stamped skills roster": "Show the skills list the Worcester dorm stamped for you",
    # 5-day main scenes
    "Austin, the warmest start on any route. ": "Austin. ",
    "Summit County, Colorado: the coldest January normal on the route, and 18 inches of snow.": "Summit County, Colorado, high in the Rockies, with 18 inches of snow in a normal January.",
    "Las Vegas, the warmest gate on any route. ": "Las Vegas. ",
    "Nashville, a mild January morning. ": "Nashville, on a January morning. ",
    "La Crosse, Wisconsin, the coldest stop on the route. ": "La Crosse, Wisconsin. ",
    "Bangor, the coldest gate on any route, with 18.6 inches of January snow.": "Bangor, where about 19 inches of snow falls in a normal January.",
    "Portsmouth, New Hampshire, with 17 inches of January snow.": "Portsmouth, New Hampshire, where about 17 inches of snow falls in a normal January.",
    "Salt Lake City; the blizzard is 20 miles west.": "Salt Lake City. A blizzard is 20 miles to the west.",
    "The rich man's snowcats rumble past toward the only open pass.": "A rich man's private snowcats (tracked snow vehicles) rumble past toward the only open pass.",
    "A crowd of the preacher's followers has parked cars across the overpass.": "Followers of a preacher on the radio have parked cars across the overpass.",
    "A stolen RV with college students is parked at a gas station, loading everything they can carry.": "A group of college students in a stolen RV is parked at a gas station, loading everything they can carry.",
    "They 'inspect' cars and keep what they like. A Patrol pass costs a favor: fixing their generator.": "They call themselves the Patrol. They \"inspect\" cars and keep what they like. A pass to get through costs a favor: fixing their generator.",
    "Chain law. A ski lodge's lights are on;": "Chains are required. A ski lodge's lights are on, and",
    "Soldiers are turning back anyone without chains: the pass ahead is \"chain law\".": "Soldiers are turning back anyone without tire chains, because chains are required on the pass ahead.",
    "Wait at the tunnel for CDOT to open it": "Wait at the tunnel for the state road crew to open it",
    "A CDOT truck with a radio is parked by the slide.": "A state road-crew truck with a radio is parked by the slide.",
    "Use the CDOT radio to ask about the road ahead": "Use the road crew's radio to ask about the road ahead",
    "Climb over the slide to the CDOT truck for fuel": "Climb over the slide to the road crew's truck for fuel",
    "A broken-down tour bus outside the fairgrounds; the driver says the bus has fuel but won't start.": "A tour bus has broken down outside the fairgrounds. The driver says it has fuel but won't start.",
    "I-80 at Lincoln. The truck stop's lights still work on a generator. Inside: a trucker": "You stop at a truck stop on I-80 in Lincoln. Its lights still work on a generator. Inside are a trucker",
    "In the dispatcher's office: a printed freight timetable, a vending machine, and a locked first-aid cabinet.": "The dispatcher's office has a printed freight timetable, a vending machine and a locked first-aid cabinet.",
    "I-40 at Jackson. A rest area with a vending room.": "You pull into a rest area on I-40 near Jackson, Tennessee. It has a vending room.",
    "Between Cheyenne and Sidney, Nebraska, the storm catches you. Visibility: zero.": "Between Cheyenne and Sidney, Nebraska, the storm catches you, and you can't see anything.",
    "An outlet mall with its lights on and its doors chained.": "An outlet mall has its lights on, but its doors are chained shut.",
    # storyline sources (stop scenes)
    "Drive on before the noise draws more": "Drive on before the noise draws more infected",
    "From the top you could spot a clear road west, or a herd moving between the trains.": "From the top you could spot a clear road west, or a group of infected moving between the trains.",
    "Wait in North Bend for chains-required to lift": "Wait in North Bend until chains are no longer required",
    "The roar hides your noise, and theirs too.": "The roar hides the sound of your footsteps, but it also hides the sound of the infected.",
    "Skip it: everyone knows this place": "Skip it: a famous place like this draws crowds",
    "Too crowded: keep moving": "It's too crowded, so keep moving",
    "Inside, a shelter is handing out water to families.": "Inside, volunteers are handing out water to families.",
}


def fix(t):
    if not isinstance(t, str):
        return t
    for a, b in FIX.items():
        t = t.replace(a, b)
    return t


def walk(x):
    if isinstance(x, dict):
        return {k: walk(v) for k, v in x.items()}
    if isinstance(x, list):
        return [walk(v) for v in x]
    return fix(x)


if __name__ == "__main__":
    n = 0
    for f in ("scenarios_v2.json", "scenarios_5day.json"):
        p = os.path.join(ROOT, "content", f)
        a = open(p).read()
        d = walk(json.loads(a))
        b = json.dumps(d, indent=1, ensure_ascii=False)
        if b != a:
            n += 1
            open(p, "w").write(b)
    for p in glob.glob(os.path.join(ROOT, "scenario_revisions", "v7_routes", "*.py")):
        a = open(p).read()
        b = a
        for x, y in FIX.items():
            b = b.replace(x, y)
        if b != a:
            n += 1
            open(p, "w").write(b)
    print("files updated:", n)
