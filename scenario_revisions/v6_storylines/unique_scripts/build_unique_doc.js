// Builds the Zombie Escape v6 new-storylines scenario doc (7-day or 5-day) from content{mode}.json.
const fs = require("fs");
const MODE = +process.argv[2]; const D = JSON.parse(fs.readFileSync(`/home/claude/v6/unique${MODE}_v8.json`, "utf8"));
const { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, ShadingType, BorderStyle,
  HeadingLevel, PageOrientation, AlignmentType, Footer, PageNumber } = require("docx");

const W = 13680;
const border = { style: BorderStyle.SINGLE, size: 4, color: "B7C3CC" };
const borders = { top: border, bottom: border, left: border, right: border };
const RCOL = { BEST: "2E7D32", OKAY: "1565C0", RISKY: "B26A00", WORST: "C62828" };
const RWORD = { BEST: "BEST", OKAY: "OKAY", RISKY: "RISKY", WORST: "BAD" };
const run = (t, o = {}) => new TextRun({ text: String(t), font: "Arial", size: o.size || 17, bold: o.bold, italics: o.italics, color: o.color || "1A1A1A" });
const P = (t, o = {}) => new Paragraph({ spacing: { after: 120 }, keepNext: o.keepNext, children: [run(t, { size: o.size || 20, bold: o.bold, italics: o.italics, color: o.color })] });
const H1 = (t, brk = true) => new Paragraph({ heading: HeadingLevel.HEADING_1, pageBreakBefore: brk, children: [new TextRun(t)] });
const H2 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun(t)] });
const H3 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_3, children: [new TextRun(t)] });
let tno = 0;
function T(title, headers, rows, fr, size = 17) {
  const tot = fr.reduce((a, b) => a + b, 0);
  const widths = fr.map((f) => Math.floor(W * f / tot));
  widths[widths.length - 1] += W - widths.reduce((a, b) => a + b, 0);
  const cell = (v, i, head, shade) => {
    const parts = Array.isArray(v) ? v : [typeof v === "object" && v !== null ? v : { text: v == null ? "" : String(v) }];
    return new TableCell({ borders, width: { size: widths[i], type: WidthType.DXA },
      shading: head ? { fill: "1F2F3D", type: ShadingType.CLEAR, color: "auto" } : shade ? { fill: "EEF2F5", type: ShadingType.CLEAR, color: "auto" } : undefined,
      margins: { top: 45, bottom: 45, left: 80, right: 80 },
      children: [new Paragraph({ children: parts.map((p) => run(p.text, { size, bold: head || p.bold, italics: p.italics, color: head ? "FFFFFF" : p.color })) })] });
  };
  const out = [];
  if (title) { tno += 1; out.push(new Paragraph({ keepNext: true, spacing: { before: 160, after: 70 }, children: [run(`Table ${tno}. ${title}`, { size: 20, bold: true, color: "C25E00" })] })); }
  out.push(new Table({ width: { size: W, type: WidthType.DXA }, columnWidths: widths,
    rows: [new TableRow({ tableHeader: true, children: headers.map((h, i) => cell(h, i, true)) }),
      ...rows.map((r, k) => new TableRow({ cantSplit: true, children: r.map((v, i) => cell(v, i, false, k % 2 === 1)) }))] }));
  out.push(new Paragraph({ spacing: { after: 100 }, children: [] }));
  return out;
}
const kids = [];
const add = (...x) => x.flat().forEach((y) => kids.push(y));
const fmt = (n) => Number(n).toLocaleString("en-US");
let SEC = 0;
const pct = (x, d = 1) => (x * 100).toFixed(d) + "%";
const R = D.rules, M = MODE, LAST = M === 5 ? 5 : 7;
const DCOL = { Low: "2E7D32", Moderate: "1565C0", High: "B26A00", Severe: "C62828" };
const ALL = {}; ["surprise", "help", "cold", "scarce", "companion", "five_only", "rain", "mountain", "walkers", "callbacks", "gate", "fatigue", "cars"].forEach((k) => D[k].forEach((s) => (ALL[s.id] = s)));
const LOCAL = D.routes.flatMap((r) => r.stops.flatMap((s) => [s.local, s.local2].filter(Boolean)));
const RS = D.routes.flatMap((r) => r.route_scenes);
const LEGS = D.routes.flatMap((r) => r.legs);
const EVERY = [...LOCAL, ...RS, ...LEGS, ...D.rescue];
const V8 = D.rules.v8;
const bullet = (t) => new Paragraph({ numbering: { reference: "b", level: 0 }, spacing: { after: 60 }, children: [run(t, { size: 20 })] });

function scene(s, trigger) {
  const out = [];
  out.push(new Paragraph({ keepNext: true, spacing: { before: 200, after: 40 }, children: [run(`${s.id} · ${s.title}`, { size: 22, bold: true, color: "1F2F3D" }), ...(trigger ? [run(`   ${trigger}`, { size: 17, italics: true, color: "666666" })] : [])] }));
  out.push(new Paragraph({ keepNext: true, spacing: { after: 60 }, children: [run(s.text, { size: 20 })] }));
  if (s.data) out.push(new Paragraph({ keepNext: true, spacing: { after: 60 }, children: [run("Real data: " + s.data, { size: 16, color: "555555", italics: true })] }));
  out.push(...T(null, ["", "Choice (what the player reads)", "Rating", "Effect (shown on the dashboard after)"],
    s.options.map((o) => [o.letter, o.text, { text: RWORD[o.rating], bold: true, color: RCOL[o.rating] }, o.fx]), [0.25, 2.6, 0.6, 4.2], 17));
  return out;
}

// ================================================================ title
add(new Paragraph({ spacing: { after: 60 }, children: [new TextRun({ text: `Zombie Escape: New Storylines (${M}-Day Mode)`, bold: true, size: 52, color: "1F2F3D", font: "Arial" })] }),
  new Paragraph({ spacing: { after: 160 }, children: [new TextRun({ text: "Two scenes written for every stop · real roads at the risky forks · emergency food and water scenes · route-only passenger, callback and gate scenes · nothing repeats", size: 24, color: "C25E00", font: "Arial" })] }),
  P(`These scenes run alongside the ${M}-day main scenarios (see the next section for how a day is built). The player travels alone. If they give someone a ride or hitchhike with someone, that person rides along and their food and water run out faster until the person leaves.`),
  P("No scene, fork choice or title appears twice in this script: every stop has its own scene built around a real local landmark, and every fork names the real roads on that stretch. The landmarks and roads are real; everything that happens there is fiction.", { size: 20 }),
  P("Every scene and choice is short so a player can read the scene, all options and the dashboard within the 30-second timer (no timer in Relaxed mode). Real numbers come from the game's data (Census, NOAA, CDC SVI 2022) and from the game's outbreak model run on that data. Every multiplier, threshold, point value and item below is a game-design assumption (fictional) and is marked that way.", { italics: true }),
  P("Ratings (BEST, OKAY, RISKY, BAD) are hidden while the player chooses. Players never see rating words. After each choice the game explains what happened and what caused it (for example the cold, the dark, crowds, or how risky the move was), and the points breakdown says why each point was earned or lost. Ratings mean best for surviving the whole trip: every choice was played to the end of the trip in simulation (200 trips per choice), and the rating follows the survival rate. Developers see the rating in developer mode and in the run lookup.", { size: 18, color: "555555" }));

const counts = { legs: D.routes.reduce((a, r) => a + r.legs.length, 0), sur: D.surprise.length, help: D.help.length, cold: D.cold.length, scarce: D.scarce.length, comp: D.companion.length, five: D.five_only.length };
add(H1(`${++SEC}. ` + "How the game plays (built into the game)", false),
  P("Everything in this script is now in the game. These are the rules the game follows.", { size: 20 }),
  T("A day in the game", ["Day", "Scene 1", "Scene 2", "Also"], [
    ["Day 1", "Main morning scene (start city)", "Main night scene", "Road fork before leaving if the stretch ahead is risky; mini game after the second scene"],
    [`Days 2 to ${M - 1}`, "This stop's scene: one of two written for the stop, picked at random by a roll", "The day's main morning scene, or that day's night scene if you reached the stop after 6 p.m.", "Road fork only on risky stretches; mini game after the second scene; side mission pickup"],
    [`Day ${M}`, "The last stop's scene (one of two)", "The final scene at the safe zone", "This route's gate scene first; no mini games at the safe zone"],
  ], [0.8, 2.2, 2.4, 2.8]),
  P(`Still two scenes a day. Arriving late (6 p.m. or later) swaps the day's morning scene for its night scene, so a slow day plays out at night. Road forks, the gate, mini games, and short "moment" scenes (a scratch to treat, an empty tank, running out of food or water, your passenger, the route's callback) are extra. ${M === 5 ? "The 5-day game ends at midnight on Day 5: it can never reach Day 6." : "The game ends at midnight on Day 7."}`, { size: 18 }),
  T("What changed in this version", ["Change", "How it works now"], [
    ["Forks only where it's risky", `A fork appears only when the next stop is at Severe outbreak (${pct(V8.fork_danger, 0)}+ infectious), Bitter cold (below 25°F), on a mountain pass, or more than ${fmt(V8.fork_miles)} miles away. Otherwise the game says the road looks clear and you drive on. About 4 forks per trip instead of ${M === 5 ? 5 : 7}.`],
    ["Two scenes per stop", "Every stop has two scenes written for it (section 5). A roll picks which one plays, so a replay of the same route can be different."],
    ["Food and water emergencies", `Like the fuel emergencies: if food or water is below ${V8.rescue_below} when you reach a stop, an emergency scene gives you a way to restock (section 6). Towns also give a little food and water (${V8.town_food_min}–${V8.town_food_max} each), shrinking as the outbreak grows.`],
    ["Risky choices", `A risky choice now pays off about 60% of the time (injury chance on risky choices ×${V8.risky_inj_mult}), and pays +50 points when it does.`],
    ["Callbacks", "Each route's callback can be earned by any of 2 to 4 earlier choices (section 4)."],
    ["Removed", "Fatigue and car condition (and their scenes). Siphons still have a limit, but the counter is hidden."],
    ["Hard mode", `${Math.round((1 - V8.hard_supply) * 100)}% fewer supplies at the start (was 20%), tougher mini games, score ×1.5.`],
    ["Clear explanations (v9)", "No rating words for players. Each outcome names its cause; points lines explain every gain or loss; food, water, health and points are always whole numbers; developer notes (flag names) are hidden from players."],
    ["Treating a scratch (v9)", "A treatment you can't use is greyed out with a reason. A first-aid kit now also holds medicine for one scratch. The wound scene always offers a pharmacy or clinic, shows how many turns are left, and the dashboard counts down (\u201cScratched \u00b7 treat within 2 turns\u201d)."],
    ["Forks on the map (v9)", "During a fork the map zooms to the stretch ahead and draws each choice as a lettered path with its extra hours and risk. Hovering a choice highlights its path; phones get a small map above the choices. The paths are simple curves, not exact road shapes."],
    ["Weather bubble (v9)", "A bubble above the map shows the current county and its NOAA January average temperature and snowfall. Scenes no longer state temperatures."],
    ["Run numbers (v9)", "Every run gets a short run number (for example K7M2Q) shown at the top of the game and on the end screen. In developer mode, Settings \u2192 Look up a run shows the route, every stop, every choice, health changes and why points were gained or lost."],
    ["Screen effects (v9)", "Claw marks and an alert when scratched, a cracked-glass jolt for crashes, frost at the edges while the cold costs health, a green fade when the infection takes hold, and the gate opening when you reach the safe zone. Text only when Background motion is off."],
    ["Radio mini game (v9)", "Shows your channel and the rescue channel; the dial moves only in uneven steps (for example +2.5, \u22121.5, +0.7, \u22120.4), so players work out the combination before the battery dies."],
  ], [1.3, 5]),
  T("Other rules added from the team's list", ["Rule", "How it works"], [
    ["Treat a scratch", "If one of the infected scratches you, a \u201cThe Scratch\u201d scene appears within the next 3 turns: medicine (90%), a clinic (+2 h, 70%), burn it clean (\u221210 health, 50%), or wait (asked again, up to 3 times)."],
    ["Why you got hurt", "Every injury says why, e.g. \u201can infected lunged at you\u201d, \u201cyou slipped on the ice\u201d."],
    ["Siphoning", "At most 3 times a trip, never twice in a row. After the 3rd, siphon choices disappear and an empty tank brings \u201cBone Dry\u201d: hike for fuel, trade food at a farmhouse, ride with a trucker, or coast downhill."],
    ["Passengers", "Anyone you give a ride to drains food and water faster. Each rolls a random skill: mechanic (+4 gallons of fuel), nurse (+10 health), lookout (danger \u00d70.8), forager (+6 food and water), or nothing."],
    ["Side missions", "Four choices: take it on (full points), take it but ask for supplies up front (+5 food, +5 water now, 60% of the points), point them elsewhere (+20 now), or not this trip. Finishing earns a badge."],
    ["Mini games", "Fit the setting (no car games on foot; Black Ice only where it freezes), never at the safe zone, and fit the screen. Lose one and you get one more try. The dice roll shows only in developer mode."],
    ["Points", "Choices (+30 best, +15 okay, +50 for a risky choice that works), streaks (\u00d71.5 from 3 in a row), quick answers (+10 under 10 s; not in Relaxed mode), mini game wins (+25/+40/+60), helping people and missions. One pop-up per choice; the update card shows the points above the stat tiles (tap for the breakdown). Hard mode \u00d71.5."],
    ["Final score", "1,000 for surviving + 4 \u00d7 health + half of food and water + 3 \u00d7 hours to spare + up to 300 for distance + all points above, counted up line by line on the end screen with a title (e.g. The Good Samaritan, Speed Demon, Lone Wolf)."],
    ["Class play", "Up to 5 players take turns on one device. The session code is now in Settings behind the developer password. The presenter's live scoreboard (developer mode only) shows top scores, most people helped, shortest survival, how people died, and a winner screen; without a code it shows everyone's runs from today. The main menu shows Legends of the Road: the top 3 scores for each start city (Legend, Hero, Fighter)."],
    ["Badges", "Lone Survivor, Brought Them Home, Special Delivery, Last-Minute Cure, Silver Tongue, Roadkill, One of Them, Locked Out, End of the Road, Denied Entry."],
    ["Live survival odds", "Developer mode only: after every answer the game replays the run so far and simulates 200 sensible finishes from that exact moment. The end screen shows the odds trail and a \u201cWhat if?\u201d replay of the biggest moments."],
  ], [1.2, 5]));

add(H1(`${++SEC}. ` + "What's new at a glance"),
  T("New storylines", ["Feature", "What the player sees", "Real data behind it", "Scenes in this doc"], [
    ["Two scenes for every stop", "Each stop has two scenes set at real local landmarks; a roll picks one. Examples: an auto plant lot in Toledo, painted cars in an Amarillo field, the free ice water in Wall.", "The stop's county data table still drives cold damage, supplies and danger", `${LOCAL.length} stop scenes`],
    ["Food and water emergencies", "When food or water runs low, an emergency scene gives a way to restock.", "—", `${D.rescue.length} scenes`],
    ["Roads that match the map", "Before every leg: the real interstate, a real back road, and two choices that exist only on that stretch (a ferry, a tollway, a truck stop, a snow gate).", "Next county's density, January temperature and snowfall; modeled danger", `${LEGS.length} forks`],
    ["Route-only scenes", "Each route has its own passenger, callback and gate scene, written for that part of the country.", "—", `${RS.length} scenes`],
    ["Outbreak news", "On arrival: one line, e.g. “Scott County, Iowa: High and rising”.", "The game's SEIR model for that county", "One per stop"],
    ["Cold, rain, mountains", "Cold hurts each hour outdoors; wet clothes make it worse; climbs burn more fuel.", "NOAA January normals and station elevation", "Rules apply at every stop"],
    ["Supplies run out", "Town finds shrink as the outbreak grows.", "Modeled infectious share, day of the trip, SVI score", "Rule applies at every stop"],
    ["Passengers you choose", "Anyone you give a ride to makes food and water drain faster until the next stop.", "—", "One passenger scene per route"],
    ["More than one ending", "Seven endings instead of survived or died.", "—", `${D.endings.length} endings`],
    ["Side missions", "One optional goal per run for bonus points.", "Some use density or 65+ share to place pickups", `${D.missions.length} missions`],
  ], [1.1, 3, 2, 1.2]),
  T("Reading time (checked for every scene in this doc)", ["Limit", "Target", "Longest in this doc"], [
    ["Scene text", "30 words or fewer", `${Math.max(...EVERY.map((s) => s.text.split(/\s+/).length))} words`],
    ["Each choice", "10 words or fewer", `${Math.max(...EVERY.flatMap((s) => s.options.map((o) => o.text.split(/\s+/).length)))} words`],
    ["Choices per scene", "4", "4"],
    ["Repeated scenes or choices", "None", `${new Set(EVERY.flatMap((s) => s.options.map((o) => o.text))).size === EVERY.flatMap((s) => s.options).length ? "None" : "Some"}`],
  ], [1.5, 1.5, 1.5]),
  P("A note on mini games: every new scene is a multiple-choice scene, so it counts toward the “mini game after every second answer” rule. Days with extra scenes will also have more mini games.", { size: 18 }));

// ================================================================ rules
const r = R;
add(H1(`${++SEC}. ` + "Rules for the new storylines"),
  H2("Traveling alone, and passengers you choose"),
  T("Who rides with you", ["Situation", "Food and water drain", "Ends", "Notes"], [
    ["Alone (default)", "Normal", "—", "All scenes are written for one traveler."],
    ["1 person rides with you (convoy driver, hitchhiker, someone you help)", `×${r.companion}`, "At the next stop, unless you ask them to stay", "Unlocks the route's passenger scene."],
    ["2 people ride with you (e.g. the stalled couple)", "×2", "At the next stop", "Each extra person adds ×0.5."],
    ["You hitchhike in someone else's vehicle", `×${r.companion}`, "When the ride ends", "You share your supplies with the driver."],
  ], [2.2, 1, 1.4, 2]),
  H2("Faster or safer route (risky stretches only)"),
  T("Route choice effects (game-design assumptions)", ["Choice", "Time", "Fuel", "Danger on this leg", "Other"], [
    ["Interstate straight through", "On schedule", "Normal", `×${r.fast_mult}`, "—"],
    ["Back roads around town", `+${r.safe_hours} h`, `+${r.safe_fuel}%`, `×${r.safe_mult}`, "Town finds −25% (fewer stores on back roads)"],
    ["Choices C and D", "Varies", "Varies", "Varies", "Different on every fork: written for that stretch of road (see each route)"],
  ], [1.6, 0.8, 0.8, 1, 2.4]),
  P("“Danger” multiplies the county's modeled infectious share in the game's infection-risk formula, so it changes the chance of being scratched or bitten. Each player can take a different mix of fast and safe legs, so no two trips feel the same. Choices C and D never repeat from one fork to the next.", { size: 18 }),
  H2("Outbreak news"),
  P("On arrival at each stop the dashboard shows one news line: county, state, the danger word, and how fast the modeled share grows over the next 12 hours (“rising” under +40%, “rising fast” +40–50%, “surging” +50% or more). Danger words: Low (under 3%), Moderate (3–10%), High (10–25%), Severe (25%+), the same as the “Danger here” meter. Section 5 lists the line for every stop as the model predicts it at the scheduled arrival time; a slower player sees higher numbers.", { size: 18 }),
  T("Optional radio lines (fictional flavor, one per day)", ["Line"], D.news_extra.map((x) => [x]), [1]),
  H2("One scene for each stop"),
  P("Every stop between the start and the safe zone has one scene written for that place. It plays on arrival, after the outbreak news and before the main scene. The landmark is real; what happens there is fiction. The 5-day mode uses the same route's scenes for the stops it visits, so a place plays the same scene in both modes but never twice in one trip.", { size: 18 }),
  H2("Supplies run out as the outbreak grows"),
  T("Town supply factor (game-design assumption)", ["Formula", "What it changes", "Floor"], [
    [`Supply = 1 − ${r.scarce_I} × infectious share − ${r.scarce_day} × (day − 1) − ${r.scarce_svi} × SVI score`, "Multiplies the fuel and food found at each morning town (today 8–16 gallons of fuel). Below 45%, the stop scene\u2019s food and fuel gains are halved (assumption).", "20%"],
  ], [3, 3, 0.6]),
  P("Fuel is easy early and scarce late: section 5 shows the supply factor at every stop. Counties with a high CDC vulnerability (SVI) score give less.", { size: 18 }),
  H2("Cold weather hurts"),
  T("Cold exposure (NOAA January normals; damage values are assumptions)", ["January normal at the stop", "Tier", "Each hour outdoors or asleep without heat", "Stops it"], [
    ["Below 25°F", "Bitter", `−${r.cold_hp[1]} health, −${r.cold_water} water`, "A coat; shelter; the car heater (about 1 gal of fuel per 2 h, assumption)"],
    ["25–32°F", "Cold", `−${r.cold_hp[0]} health, −${r.cold_water} water`, "Same"],
    ["Above 32°F", "—", "No cold damage", "—"],
  ], [1.4, 0.7, 2, 2.6]),
  P("Health lost to cold is logged as “exposed to the cold”, so the end page can say “Died of exposure” when cold caused most of the damage.", { size: 18 }),
  H2("Helping people"),
  P("Helping scenes always cost something (time, food, water, fuel or risk) and pay back with bonus points, an item, or both. Walking away is always safe, and sometimes costs points.", { size: 18 }),
  T("Items (fictional)", ["Item", "What it does"], [
    ["Coat", "No cold damage outdoors."], ["Medkit", "+20 health once."], ["Medicine", "Treats a scratch once (same rule as now)."],
    ["Map", "Shows the next 2 counties' news lines ahead of time."], ["Fuel can", "+5 gallons once."], ["Car fixed", "Fuel use −10% for the rest of the trip."],
  ], [1, 4]),
  T("Score change", ["Part", "Points"], [["Current score", "1,000 if you survive + 4 × health + half of food and water + 3 × hours to spare + up to 300 for distance"], ["New: bonus points", "From helping scenes (−150 to +200). Shown on the end page as “People you helped”."]], [1, 4]));

// ================================================================ rules, part 2 (team suggestions)
add(H1(`${++SEC}. ` + "More rules: weather, terrain, people on foot, meters, endings and replay"),
  H2("Rain and freezing rain"),
  P(`Stops whose NOAA January precipitation normal is ${D.thresholds.wet} inches or more are marked ☂. Wet clothes make cold damage ×1.5 until you dry off (assumption).`, { size: 18 }),
  H2("Mountain passes"),
  P(`Stops whose weather station sits at ${fmt(D.thresholds.mountain)} m or higher are marked ▲. Climbs there burn 20% to 40% more fuel (assumption).`, { size: 18 }),
  H2("People on foot"),
  P(`Where ${D.thresholds.nocar}% or more of households have no vehicle (CDC SVI 2022), marked ◆, there are fewer cars to take when your tank runs dry (half as often, assumption). New York County is the extreme case at 77.9%.`, { size: 18 }),
  H2("Fatigue and car condition"),
  P("Removed in this version: the game no longer tracks fatigue or car condition, and their scenes are gone.", { size: 18 }),
  H2("Choices that come back"),
  P("Callback scenes play later in the same trip, only if the player made the earlier choice. They use the game's existing callback system.", { size: 18 }),
  T("Callbacks (one per route; any one of the earlier choices earns it)", ["Scene", "Plays if earlier you…", "What happens"], RS.filter((c) => c.id.endsWith("-CB")).map((c) => [`${c.id} ${c.title}`, (c.triggers || []).map((t) => `${t.phrase} (${t.scene} ${t.letters.join("/")})`).join("; ") || c.when, c.text]), [1.2, 2.4, 2.6]),
  H2("The safe zone changes while you travel"),
  T("Daily radio updates from the gate (fictional)", ["Day", "Radio line"], D.gate_news.map((g) => [String(g[0]), g[1]]), [0.4, 5]),
  P("Each route has its own gate scene (in its route section). Gate rules: screening time grows each day; a scratch found at the gate means you're held for treatment.", { size: 18 }),
  H2("More than one ending"),
  T("Endings", ["Ending", "How you get it", "Epilogue (one line)"], D.endings, [1.3, 2.3, 3]),
  H2("Side missions (one per run, optional)"),
  T("Side missions (fictional)", ["ID", "Mission", "Goal", "The catch", "Reward"], D.missions, [0.5, 1.1, 2, 2.4, 1.5]),
  H2("What other players chose"),
  P("At each route choice, once 5 or more runs exist for that route and mode, the dashboard shows the share of players who took each road. It comes from the stored past attempts. Example:", { size: 18 }),
  P(D.fork_sample, { size: 18, italics: true, color: "555555" }),
);

// ================================================================ routes
add(H1(`${++SEC}. ` + "Route by route: stop scenes, forks and route-only scenes"));
D.routes.forEach((rt, ri) => {
  if (ri > 0) add(new Paragraph({ pageBreakBefore: true, children: [] }));
  add(H2(`${rt.start} → ${rt.end}`));
  add(T(`${rt.start} route: real data and modeled outbreak at the scheduled arrival`, ["Day", "Stop", "County", "People / sq mi", "Jan °F", "Jan precip / snow (in)", "Elev. (m)", "No car", "SVI", "65+", "Modeled infectious", "News line", "Town supply"],
    rt.stops.map((s) => [String(s.day), s.short, `${s.county}, ${s.state}`, fmt(s.density), String(s.tavg) + (s.cold ? ` (${s.cold})` : ""), `${s.prcp ?? "—"}${s.wet ? " ☂" : ""} / ${s.snow ?? "—"}`, `${fmt(Math.round(s.elev))}${s.mountain ? " ▲" : ""}`, `${s.nocar ?? "—"}%${s.walkers ? " ◆" : ""}`, (s.svi ?? 0).toFixed(2), `${s.pct65}%${s.help ? " ★" : ""}`, pct(s.I), { text: `${s.word} and ${s.trend}`, bold: true, color: DCOL[s.word] }, pct(s.supply, 0)]),
    [0.3, 1.1, 1.3, 0.7, 0.7, 0.75, 0.55, 0.5, 0.4, 0.5, 0.6, 1.3, 0.55], 14));
  add(P(`★ 65+ share 18%+ · ☂ January precipitation ${D.thresholds.wet} in+ · ▲ station ${fmt(D.thresholds.mountain)} m+ · ◆ ${D.thresholds.nocar}%+ of households have no car.`, { size: 16, color: "555555" }));
  add(T("Story beats by stop", ["Day", "Stop", "On arrival (news)", "This stop's scenes (one is rolled)", "Leaving: fork (risky stretches only)"],
    rt.stops.map((s, i) => [String(s.day), s.short, s.news, s.local ? `${s.local.id} ${s.local.title}${s.local2 ? ` or ${s.local2.id} ${s.local2.title}` : ""}` : (i === rt.stops.length - 1 ? `${rt.code}-G (gate)` : "Main scenario only"), rt.legs[i] ? `${rt.legs[i].id} ${rt.legs[i].title}` : "—"]),
    [0.35, 1.2, 2.2, 2.6, 1.6], 16));
  add(H3("Stop scenes on this route (two per stop; the game rolls which one plays)"));
  rt.stops.filter((s) => s.local).forEach((s) => { add(scene(s.local, `Scene 1 of 2 · ${s.local.theme} · ${s.short}`)); if (s.local2) add(scene(s.local2, `Scene 2 of 2 · ${s.local2.theme} · ${s.short}`)); });
  add(H3("Forks: the roads into each stop (shown only when the stretch is risky)"));
  rt.legs.forEach((l) => add(scene(l, `before leg ${l.id.split("R")[1]}`)));
  add(H3("Route-only scenes"));
  rt.route_scenes.forEach((x) => add(scene(x, x.when)));
});

add(H1(`${++SEC}. Food and water emergencies`),
  P(`These play on arrival at a stop when food or water is below ${V8.rescue_below} (fictional threshold), like the fuel emergencies. Three of each are used in turn.`, { size: 18 }));
D.rescue.forEach((x) => add(scene(x, /FOOD/.test(x.id) ? "Food below the threshold" : "Water below the threshold")));

add(H1(`${++SEC}. Data sources and assumptions`),
  T("Real data used", ["Data", "Source", "Used for"], [
    ["Population and land area", "U.S. Census Bureau county estimates (2023)", "People per square mile; the outbreak model's starting level"],
    ["January temperature, precipitation and snowfall; station elevation", "NOAA 1991–2020 climate normals (nearest station to each stop)", "Cold tiers, rain scenes, snow mentions, mountain scenes"],
    ["Households with no vehicle", "CDC/ATSDR SVI 2022", "People-on-foot scenes"],
    ["Vulnerability (SVI) and share aged 65+", "CDC/ATSDR Social Vulnerability Index 2022", "Town supply factor; helping scenes"],
    ["Routes and distances", "OpenStreetMap routing (already in the game)", "Leg lengths in route choices"],
    ["Landmarks and road names", "Real places and highways on each route", "Settings for the stop scenes and forks; everything that happens there is fiction"],
    ["Infectious share", "The game's SEIR model run on the data above (not real case counts)", "News lines, danger on each leg, supply factor"],
  ], [1.6, 2.4, 2.4]),
  T("Game-design assumptions (fictional)", ["Assumption", "Value"], [
    ["Interstate / back-road danger", `×${r.fast_mult} / ×${r.safe_mult}`], ["Back-road time and fuel", `+${r.safe_hours} h, +${r.safe_fuel}%`],
    ["Supply factor", `1 − ${r.scarce_I}×share − ${r.scarce_day}×(day−1) − ${r.scarce_svi}×SVI, floor 20%`],
    ["Cold damage per hour", `${r.cold_hp[0]} / ${r.cold_hp[1]} health and ${r.cold_water} water (Cold / Bitter)`], ["Passenger drain", `×${r.companion} per extra person ×0.5 more`],
    ["Helping threshold", "65+ share ≥ 18%"], ["Car heater fuel", "About 1 gallon per 2 hours"], ["Rain / mountain / no-car thresholds", `${D.thresholds.wet} in · ${fmt(D.thresholds.mountain)} m · ${D.thresholds.nocar}%`], ["Wet clothes", "Cold damage ×1.5 until dry"], ["Climb fuel", "+20% to +40%"],
    ["Forks", `Only before a stop at ${pct(V8.fork_danger, 0)}+ infectious, Bitter cold, a mountain, or ${fmt(V8.fork_miles)}+ miles`], ["Risky choices", `Injury chance ×${V8.risky_inj_mult} (pays off about 60% of the time)`], ["Emergency scenes", `Food or water below ${V8.rescue_below}`], ["Hard mode", `${Math.round((1 - V8.hard_supply) * 100)}% fewer starting supplies`],
    ["Gate screening times, side missions, endings, freight trains", "Fictional story elements"],
    ["National Guard rations, evacuation buses, radio lines", "Fictional story elements"],
  ], [2.5, 3]));

const doc = new Document({
  creator: "Zombie Escape team", title: `Zombie Escape New Storylines (${M}-Day)`,
  numbering: { config: [{ reference: "b", levels: [{ level: 0, format: "bullet", text: "•", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 360, hanging: 240 } } } }] }] },
  styles: { default: { document: { run: { font: "Arial", size: 20 } } },
    paragraphStyles: [
      { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true, run: { font: "Arial", size: 32, bold: true, color: "1F2F3D" }, paragraph: { spacing: { before: 120, after: 140 }, keepNext: true, outlineLevel: 0 } },
      { id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true, run: { font: "Arial", size: 26, bold: true, color: "C25E00" }, paragraph: { spacing: { before: 200, after: 80 }, keepNext: true, outlineLevel: 1 } },
      { id: "Heading3", name: "Heading 3", basedOn: "Normal", next: "Normal", quickFormat: true, run: { font: "Arial", size: 21, bold: true, color: "1F2F3D" }, paragraph: { spacing: { before: 160, after: 60 }, keepNext: true, outlineLevel: 2 } },
    ] },
  sections: [{ properties: { page: { size: { width: 12240, height: 15840, orientation: PageOrientation.LANDSCAPE }, margin: { top: 1080, bottom: 1080, left: 1080, right: 1080 } } },
    footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: `Zombie Escape new storylines (${M}-day) · page `, size: 16, color: "666666" }), new TextRun({ children: [PageNumber.CURRENT], size: 16, color: "666666" })] })] }) },
    children: kids }],
});
Packer.toBuffer(doc).then((b) => { fs.writeFileSync(process.argv[3], b); console.log("ok", tno, "titled tables"); });
