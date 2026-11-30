// Builds the Zombie Escape v6 new-storylines scenario doc (7-day or 5-day) from content{mode}.json.
const fs = require("fs");
const MODE = +process.argv[2]; const D = JSON.parse(fs.readFileSync(`/home/claude/v6/content${MODE}.json`, "utf8"));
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
  new Paragraph({ spacing: { after: 160 }, children: [new TextRun({ text: "Faster or safer routes · outbreak news · surprise scenes by danger · helping people · supplies that run out · cold that hurts", size: 24, color: "C25E00", font: "Arial" })] }),
  P(`These scenes add to the existing ${M}-day scenarios; nothing already written is removed. The player travels alone. If they give someone a ride or hitchhike with someone, that person rides along and their food and water run out faster until the person leaves.`),
  P("Every scene and choice is short so a player can read the scene, all options and the dashboard within the 20-second timer. Real numbers come from the game's data (Census, NOAA, CDC SVI 2022) and from the game's outbreak model run on that data. Every multiplier, threshold, point value and item below is a game-design assumption (fictional) and is marked that way.", { italics: true }),
  P("Ratings (BEST, OKAY, RISKY, BAD) are for the team only. The game never shows them to the player.", { size: 18, color: "555555" }));

const counts = { legs: D.routes.reduce((a, r) => a + r.legs.length, 0), sur: D.surprise.length, help: D.help.length, cold: D.cold.length, scarce: D.scarce.length, comp: D.companion.length, five: D.five_only.length };
add(H1(`${++SEC}. ` + "What's new at a glance", false),
  T("New storylines", ["Feature", "What the player sees", "Real data behind it", "Scenes in this doc"], [
    ["Faster or safer route", "Before every leg: interstate through town, back roads around it, or a third choice (convoy, night drive or waiting for a plow).", "Next county's density, January temperature and snowfall; modeled danger", `${counts.legs} (one per leg on every route)`],
    ["Outbreak news", "On arrival: one line, e.g. “Scott County, Iowa: High and rising”.", "The game's SEIR model for that county (spread speed uses density, temperature and 65+ share; the starting level is a fictional assumption tied to density and day)", "One per stop"],
    ["Surprise scenes", "Random scenes on the road (blocked road, horde at a gas station). More likely in dangerous counties.", "Odds come from the county's modeled infectious share", `${counts.sur} in the pool`],
    ["Helping people", "Older or stranded people ask for help. Helping costs time and supplies but earns bonus points or an item.", "Counties where 18%+ of residents are 65 or older (CDC SVI 2022)", `${counts.help} in the pool`],
    ["Supplies run out", "Town finds shrink as the outbreak grows; empty pumps and ration lines appear late.", "Modeled infectious share, day of the trip, SVI score", `${counts.scarce} in the pool`],
    ["Cold that hurts", "Outdoors or sleeping without heat costs health and water each hour. A coat, shelter or a running heater stops it.", "NOAA January normal temperature at each stop", `${counts.cold} in the pool`],
    ["Passengers", "Anyone riding with you makes food and water drain faster; some scenes only happen while you have company.", "—", `${counts.comp} in the pool`],
    ...(M === 5 ? [["5-day only", "Three final-push scenes for the shorter trip.", "—", `${counts.five}`]] : []),
    ["Rain and freezing rain", "Flooded underpasses, soaked clothes (cold hurts more), glazed roads.", `NOAA January precipitation (${D.thresholds.wet} in or more)`, `${D.rain.length} in the pool`],
    ["Mountain passes", "Closed passes, steep grades that burn fuel, thin air.", `NOAA station elevation (${fmt(D.thresholds.mountain)} m or higher)`, `${D.mountain.length} in the pool`],
    ["People on foot", "Walkers on the shoulder, empty car lots, crowded trains.", `CDC SVI: households with no vehicle (${D.thresholds.nocar}% or more)`, `${D.walkers.length} in the pool`],
    ["Choices that come back", "People you helped (or cheated) show up again later.", "—", `${D.callbacks.length} callback scenes`],
    ["The safe zone changes", "Daily radio updates from the gate; gate scenes at the end.", "—", `${D.gate_news.length} radio updates, ${D.gate.length} gate scenes`],
    ["More than one ending", "Seven endings instead of survived or died.", "—", `${D.endings.length} endings`],
    ["Side missions", "One optional goal per run for bonus points.", "Some use density or 65+ share to place pickups", `${D.missions.length} missions`],
    ["What other players chose", "At each fork: the share of players who took each road.", "Stored past attempts", "Every route choice"],
    ["Fatigue and car condition", "Two new dashboard meters.", "—", `${D.fatigue.length + D.cars.length} scenes`],
  ], [1.1, 3, 2, 1.2]),
  T("Reading time (checked for every scene in this doc)", ["Limit", "Target", "Longest in this doc"], [
    ["Scene text", "30 words or fewer", `${Math.max(...[...D.routes.flatMap((r) => r.legs), ...Object.values(ALL)].map((s) => s.text.split(/\s+/).length))} words`],
    ["Each choice", "10 words or fewer", `${Math.max(...[...D.routes.flatMap((r) => r.legs), ...Object.values(ALL)].flatMap((s) => s.options.map((o) => o.text.split(/\s+/).length)))} words`],
    ["Choices per scene", "3", "3"],
  ], [1.5, 1.5, 1.5]),
  P("A note on mini games: every new scene is a multiple-choice scene, so it counts toward the “mini game after every second answer” rule. Days with extra scenes will also have more mini games.", { size: 18 }));

// ================================================================ rules
const r = R;
add(H1(`${++SEC}. ` + "Rules for the new storylines"),
  H2("Traveling alone, and passengers you choose"),
  T("Who rides with you", ["Situation", "Food and water drain", "Ends", "Notes"], [
    ["Alone (default)", "Normal", "—", "All scenes are written for one traveler."],
    ["1 person rides with you (convoy driver, hitchhiker, someone you help)", `×${r.companion}`, "At the next stop, unless you ask them to stay", "Unlocks passenger scenes (section 9)."],
    ["2 people ride with you (e.g. the stalled couple)", "×2", "At the next stop", "Each extra person adds ×0.5."],
    ["You hitchhike in someone else's vehicle", `×${r.companion}`, "When the ride ends", "You share your supplies with the driver."],
  ], [2.2, 1, 1.4, 2]),
  H2("Faster or safer route (every leg)"),
  T("Route choice effects (game-design assumptions)", ["Choice", "Time", "Fuel", "Danger on this leg", "Other"], [
    ["Interstate straight through", "On schedule", "Normal", `×${r.fast_mult}`, `Surprise odds ×${r.fast_mult}`],
    ["Back roads around town", `+${r.safe_hours} h`, `+${r.safe_fuel}%`, `×${r.safe_mult}`, "Town finds −25% (fewer stores on back roads)"],
    ["Follow a convoy", "+1 h", "Normal", "×0.8", `A passenger rides with you (food and water ×${r.companion})`],
    ["Night drive, lights off", "−2 h", "Normal", "×0.7", "Crash chance doubles"],
    ["Wait for a plow (snowy stops)", "+4 h", "Heater fuel, if run", "Normal", "Cold damage if the heater is off"],
  ], [1.6, 0.8, 0.8, 1, 2.4]),
  P("“Danger” multiplies the county's modeled infectious share in the game's infection-risk formula, so it changes the chance of being scratched or bitten. Each player can take a different mix of fast and safe legs, so no two trips feel the same.", { size: 18 }),
  H2("Outbreak news"),
  P("On arrival at each stop the dashboard shows one news line: county, state, the danger word, and how fast the modeled share grows over the next 12 hours (“rising” under +40%, “rising fast” +40–50%, “surging” +50% or more). Danger words: Low (under 3%), Moderate (3–10%), High (10–25%), Severe (25%+), the same as the “Danger here” meter. Section 4 lists the line for every stop as the model predicts it at the scheduled arrival time; a slower player sees higher numbers.", { size: 18 }),
  T("Optional radio lines (fictional flavor, one per day)", ["Line"], D.news_extra.map((x) => [x]), [1]),
  H2("Surprise scenes (odds from the county's infectious share)"),
  T("Surprise odds per leg (game-design assumption)", ["Formula", "Example"], [
    [`Chance = ${r.surprise_base} + ${r.surprise_k} × infectious share (max ${pct(r.surprise_cap, 0)}). Interstate ×${r.fast_mult}; back roads ×${r.safe_mult}.`, `At 5% infectious: ${pct(Math.min(r.surprise_cap, r.surprise_base + r.surprise_k * 0.05), 0)}. At 25%: ${pct(Math.min(r.surprise_cap, r.surprise_base + r.surprise_k * 0.25), 0)}.`],
    ["Which scene: drawn from the pool, only scenes whose minimum danger is at or below the county's danger word; ice and whiteout scenes only at cold stops. No repeats in one trip.", "So a dense county late in the trip can draw the horde scenes; an early rural county can't."],
  ], [3, 2]),
  H2("Supplies run out as the outbreak grows"),
  T("Town supply factor (game-design assumption)", ["Formula", "What it changes", "Floor"], [
    [`Supply = 1 − ${r.scarce_I} × infectious share − ${r.scarce_day} × (day − 1) − ${r.scarce_svi} × SVI score`, "Multiplies the fuel and food found at each morning town (today 8–16 gallons of fuel). Below 45%, a scarcity scene can appear.", "20%"],
  ], [3, 3, 0.6]),
  P("Fuel is easy early and scarce late: section 4 shows the supply factor at every stop. Counties with a high CDC vulnerability (SVI) score give less.", { size: 18 }),
  H2("Cold weather hurts"),
  T("Cold exposure (NOAA January normals; damage values are assumptions)", ["January normal at the stop", "Tier", "Each hour outdoors or asleep without heat", "Stops it"], [
    ["Below 25°F", "Bitter", `−${r.cold_hp[1]} health, −${r.cold_water} water`, "A coat; shelter; the car heater (about 1 gal of fuel per 2 h, assumption)"],
    ["25–32°F", "Cold", `−${r.cold_hp[0]} health, −${r.cold_water} water`, "Same"],
    ["Above 32°F", "—", "No cold damage", "—"],
  ], [1.4, 0.7, 2, 2.6]),
  P("Health lost to cold is logged as “exposed to the cold”, so the end page can say “Died of exposure” when cold caused most of the damage.", { size: 18 }),
  H2("Helping people"),
  P(`Helping scenes appear at stops where at least 18% of residents are 65 or older (the average across the game's 44 counties is ${D.avg65}%). Helping always costs something (time, food, water, fuel or risk) and pays back with bonus points, a needed item, or both. Driving past is always safe, and sometimes costs points.`, { size: 18 }),
  T("Items (fictional)", ["Item", "What it does"], [
    ["Coat", "No cold damage outdoors."], ["Medkit", "+20 health once."], ["Medicine", "Treats a scratch once (same rule as now)."],
    ["Map", "Shows the next 2 counties' news lines ahead of time."], ["Fuel can", "+5 gallons once."], ["Car fixed", "Fuel use −10% for the rest of the trip."],
  ], [1, 4]),
  T("Score change", ["Part", "Points"], [["Current score", "1,000 if you survive + 4 × health + half of food and water + 3 × hours to spare + up to 300 for distance"], ["New: bonus points", "From helping scenes (−150 to +200). Shown on the end page as “People you helped”."]], [1, 4]));

// ================================================================ rules, part 2 (team suggestions)
add(H1(`${++SEC}. ` + "More rules: weather, terrain, people on foot, meters, endings and replay"),
  H2("Rain and freezing rain"),
  P(`Stops whose NOAA January precipitation normal is ${D.thresholds.wet} inches or more get rain scenes. If the January normal is also 32°F or colder, freezing rain can appear. Wet clothes make cold damage ×1.5 until you dry off (assumption).`, { size: 18 }),
  H2("Mountain passes"),
  P(`Stops whose weather station sits at ${fmt(D.thresholds.mountain)} m or higher get mountain scenes: closed passes, steep grades (climb fuel +20% to +40%, assumption) and thin air. The elevation is the station's, not a specific pass.`, { size: 18 }),
  H2("People on foot"),
  P(`Where ${D.thresholds.nocar}% or more of households have no vehicle (CDC SVI 2022), more people walk and ask for rides, and there are fewer cars to take when your tank runs dry (the “take another car” option in Empty Again works half as often there, assumption). New York County is the extreme case at 77.9%.`, { size: 18 }),
  H2("Fatigue and car condition (two new meters)"),
  T("New dashboard meters (assumptions)", ["Meter", "How it works", "Status"], D.meters, [1, 4.5, 0.6]),
  H2("Choices that come back"),
  P("Callback scenes play later in the same trip, only if the player made the earlier choice. They use the game's existing callback system.", { size: 18 }),
  T("Callbacks", ["Scene", "Plays if earlier you…", "What happens"], D.callbacks.map((c) => [`${c.id} ${c.title}`, c.after, c.text]), [1.2, 2, 3]),
  H2("The safe zone changes while you travel"),
  T("Daily radio updates from the gate (fictional)", ["Day", "Radio line"], D.gate_news.map((g) => [String(g[0]), g[1]]), [0.4, 5]),
  P("Gate scenes (section on gate scenes below) use these rules: screening time grows each day; a scratch found at the gate means you're held for treatment.", { size: 18 }),
  H2("More than one ending"),
  T("Endings", ["Ending", "How you get it", "Epilogue (one line)"], D.endings, [1.3, 2.3, 3]),
  H2("Side missions (one per run, optional)"),
  T("Side missions (fictional)", ["ID", "Mission", "Goal", "The catch", "Reward"], D.missions, [0.5, 1.1, 2, 2.4, 1.5]),
  H2("What other players chose"),
  P("At each route choice, once 5 or more runs exist for that route and mode, the dashboard shows the share of players who took each road. It comes from the stored past attempts. Example:", { size: 18 }),
  P(D.fork_sample, { size: 18, italics: true, color: "555555" }),
);

// ================================================================ routes
add(H1(`${++SEC}. ` + "Route by route: data, news lines and where new scenes go"));
D.routes.forEach((rt, ri) => {
  if (ri > 0) add(new Paragraph({ pageBreakBefore: true, children: [] }));
  add(H2(`${rt.start} → ${rt.end}`));
  add(T(`${rt.start} route: real data and modeled outbreak at the scheduled arrival`, ["Day", "Stop", "County", "People / sq mi", "Jan °F", "Jan precip / snow (in)", "Elev. (m)", "No car", "SVI", "65+", "Modeled infectious", "News line", "Surprise odds", "Town supply"],
    rt.stops.map((s) => [String(s.day), s.short, `${s.county}, ${s.state}`, fmt(s.density), String(s.tavg) + (s.cold ? ` (${s.cold})` : ""), `${s.prcp ?? "—"}${s.wet ? " ☂" : ""} / ${s.snow ?? "—"}`, `${fmt(Math.round(s.elev))}${s.mountain ? " ▲" : ""}`, `${s.nocar ?? "—"}%${s.walkers ? " ◆" : ""}`, (s.svi ?? 0).toFixed(2), `${s.pct65}%${s.help ? " ★" : ""}`, pct(s.I), { text: `${s.word} and ${s.trend}`, bold: true, color: DCOL[s.word] }, pct(s.surprise, 0), pct(s.supply, 0)]),
    [0.3, 1.1, 1.3, 0.7, 0.7, 0.75, 0.55, 0.5, 0.4, 0.5, 0.6, 1.15, 0.55, 0.5], 14));
  add(P(`★ helping scenes (65+ share 18%+) · ☂ rain scenes (January precipitation ${D.thresholds.wet} in+) · ▲ mountain scenes (station ${fmt(D.thresholds.mountain)} m+) · ◆ people-on-foot scenes (${D.thresholds.nocar}%+ of households have no car). Each stop gets at most one weather/terrain scene and one people/supplies scene. Modeled infectious share is the game's SEIR model, not measured case counts.`, { size: 16, color: "555555" }));
  add(T("New story beats by stop", ["Day", "Stop", "On arrival (news)", "New scenes placed here", "Leaving: route choice"],
    rt.stops.map((s, i) => [String(s.day), s.short, s.news, s.place.length ? s.place.map((id) => `${id} ${ALL[id].title}`).join("; ") : "—", rt.legs[i] ? `${rt.legs[i].id} ${rt.legs[i].title}` : "—"]),
    [0.35, 1.2, 2.2, 2.4, 1.6], 16));
  add(H3("Route choices on this route"));
  rt.legs.forEach((l) => add(scene(l, `before leg ${l.id.split("R")[1]}`)));
});

// ================================================================ pools
const pool = (title, intro, list, trig) => { add(H1(`${++SEC}. ${title}`), P(intro, { size: 18 })); list.forEach((s) => add(scene(s, trig(s)))); };
pool("Surprise scene pool", "Drawn at random on a leg, using the odds in section 2. “Minimum danger” is the lowest county danger word that can draw the scene.", D.surprise, (s) => `minimum danger: ${s.min}${s.cold ? " · cold stops only" : ""}`);
pool("Helping scenes", "Placed at stops marked ★ in section 4 (65+ share 18% or more). Bonus points add to the score.", D.help, () => "65+ share 18% or more");
pool("Cold scenes", "Placed at Cold and Bitter stops (section 4). Damage follows the cold table in section 2.", D.cold, () => "January normal 32°F or colder");
pool("Scarcity scenes", "Placed where the town supply factor drops below 45%.", D.scarce, () => "town supply under 45%");
pool("Passenger scenes", "Only while someone rides with you. One can appear per leg (50% chance, assumption).", D.companion, () => "only with a passenger");
pool("Rain scenes", `Placed at stops marked ☂ (January precipitation ${D.thresholds.wet} in or more). RX-03 needs a cold stop too.`, D.rain, (s) => s.id === "RX-03" ? "wet and 32°F or colder" : "wet stops");
pool("Mountain scenes", `Placed at stops marked ▲ (station elevation ${fmt(D.thresholds.mountain)} m or more).`, D.mountain, () => "mountain stops");
pool("People-on-foot scenes", `Placed at stops marked ◆ (${D.thresholds.nocar}% or more of households have no car).`, D.walkers, () => "high no-car share");
pool("Callback scenes", "Only if the player made the earlier choice named here.", D.callbacks, (s) => "after " + s.after);
pool("Gate scenes", "At the safe zone. GZ-01 always; GZ-02 if scratched; GZ-03 if arriving on the final evening.", D.gate, (s) => ({ "GZ-01": "always", "GZ-02": "if scratched", "GZ-03": "final evening" })[s.id]);
pool("Fatigue and car scenes", "Fatigue scenes when the meter is above 70; car scenes when car condition is below 50.", [...D.fatigue, ...D.cars], (s) => s.id.startsWith("FT") ? "fatigue above 70" : "car condition below 50");
if (M === 5) pool("5-day only scenes", "FX-01 plays on the last stop before the safe zone and FX-03 on Day 4. FX-02 replaces a surprise scene on the final leg when the destination is Severe.", D.five_only, (s) => ({ "FX-01": "last stop before the safe zone", "FX-02": "final leg, Severe destination", "FX-03": "Day 4" })[s.id]);

add(H1(`${++SEC}. Data sources and assumptions`),
  T("Real data used", ["Data", "Source", "Used for"], [
    ["Population and land area", "U.S. Census Bureau county estimates (2023)", "People per square mile; the outbreak model's starting level"],
    ["January temperature, precipitation and snowfall; station elevation", "NOAA 1991–2020 climate normals (nearest station to each stop)", "Cold tiers, rain scenes, snow mentions, mountain scenes"],
    ["Households with no vehicle", "CDC/ATSDR SVI 2022", "People-on-foot scenes"],
    ["Vulnerability (SVI) and share aged 65+", "CDC/ATSDR Social Vulnerability Index 2022", "Town supply factor; helping scenes"],
    ["Routes and distances", "OpenStreetMap routing (already in the game)", "Leg lengths in route choices"],
    ["Infectious share", "The game's SEIR model run on the data above (not real case counts)", "News lines, surprise odds, supply factor"],
  ], [1.6, 2.4, 2.4]),
  T("Game-design assumptions (fictional)", ["Assumption", "Value"], [
    ["Interstate / back-road danger", `×${r.fast_mult} / ×${r.safe_mult}`], ["Back-road time and fuel", `+${r.safe_hours} h, +${r.safe_fuel}%`],
    ["Surprise odds", `${r.surprise_base} + ${r.surprise_k} × share, max ${pct(r.surprise_cap, 0)}`], ["Supply factor", `1 − ${r.scarce_I}×share − ${r.scarce_day}×(day−1) − ${r.scarce_svi}×SVI, floor 20%`],
    ["Cold damage per hour", `${r.cold_hp[0]} / ${r.cold_hp[1]} health and ${r.cold_water} water (Cold / Bitter)`], ["Passenger drain", `×${r.companion} per extra person ×0.5 more`],
    ["Helping threshold", "65+ share ≥ 18%"], ["Car heater fuel", "About 1 gallon per 2 hours"], ["Rain / mountain / no-car thresholds", `${D.thresholds.wet} in · ${fmt(D.thresholds.mountain)} m · ${D.thresholds.nocar}%`], ["Wet clothes", "Cold damage ×1.5 until dry"], ["Climb fuel", "+20% to +40%"],
    ["Fatigue and car condition", "See the meters table"], ["Gate screening times, side missions, endings, freight trains", "Fictional story elements"],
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
