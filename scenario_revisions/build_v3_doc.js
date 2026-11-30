// Builds the Zombie Escape v3 Feature Breakdown Word doc from /tmp/v3doc.json (exported from the game data and mc_results.json).
const fs = require("fs");
const D = JSON.parse(fs.readFileSync("/tmp/v3doc.json", "utf8"));
const P = D.P;
const { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, ShadingType, BorderStyle,
  HeadingLevel, PageOrientation, AlignmentType, Footer, PageNumber, PageBreak } = require("docx");

const W = 13680; // landscape letter, 0.75" margins
const border = { style: BorderStyle.SINGLE, size: 4, color: "B7C3CC" };
const borders = { top: border, bottom: border, left: border, right: border };
const Para = (text, opts = {}) => new Paragraph({ spacing: { after: 120 }, ...opts, children: [new TextRun({ text, ...(opts.run || {}) })] });
const H1 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_1, pageBreakBefore: true, children: [new TextRun(t)] });
const H2 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun(t)] });
let tno = 0;
function T(title, headers, rows, fr) {
  tno += 1;
  const tot = fr.reduce((a, b) => a + b, 0);
  const widths = fr.map((f) => Math.floor(W * f / tot));
  widths[widths.length - 1] += W - widths.reduce((a, b) => a + b, 0);
  const cell = (txt, i, head, shade) => new TableCell({
    borders, width: { size: widths[i], type: WidthType.DXA },
    shading: head ? { fill: "1F2F3D", type: ShadingType.CLEAR, color: "auto" } : shade ? { fill: "EEF2F5", type: ShadingType.CLEAR, color: "auto" } : undefined,
    margins: { top: 50, bottom: 50, left: 90, right: 90 },
    children: String(txt == null ? "" : txt).split("\n").map((line) => new Paragraph({ children: [new TextRun({ text: line, size: 17, bold: head, color: head ? "FFFFFF" : "1A1A1A", font: "Arial" })] })),
  });
  return [
    new Paragraph({ keepNext: true, spacing: { before: 200, after: 80 }, children: [new TextRun({ text: `Table ${tno}. ${title}`, bold: true, size: 20, color: "C25E00" })] }),
    new Table({ width: { size: W, type: WidthType.DXA }, columnWidths: widths,
      rows: [new TableRow({ tableHeader: true, children: headers.map((h, i) => cell(h, i, true)) }),
        ...rows.map((r, k) => new TableRow({ cantSplit: true, children: r.map((v, i) => cell(v, i, false, k % 2 === 1)) }))] }),
    new Paragraph({ spacing: { after: 120 }, children: [] }),
  ];
}
const pct = (v, d = 1) => (v * 100).toFixed(d) + "%";
const num = (v, d = 0) => Number(v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
const kids = [];
const add = (...x) => x.flat().forEach((y) => kids.push(y));
const CODES = ["NYC", "BOS", "PIT", "SLC", "JAC", "SEA", "AUS"];
const cityName = Object.fromEntries(D.cities.map(([c, s, e]) => [c, `${s} → ${e}`]));
const R = D.mc.results;
const POL = { balanced: "Balanced (player stand-in)", lowest_risk: "Lowest risk", supplies: "Max supplies", speed: "Max speed", random: "Random", best_rating: "Always BEST (oracle)" };
const avg = (pol, f) => CODES.reduce((a, c) => a + f(R[pol][c]), 0) / CODES.length;

// ================================================================ title
const SECTIONS = ["1. The game at a glance", "2. What changed: version 1 → 2 → 3", "3. Backend data: what was downloaded", "4. Backend data: how each piece is used",
  "5. The outbreak model (SEIR) and arrival seeding", "6. Route data, stop by stop (one table per route)", "7. Probabilities: injury and infection",
  "8. Infection timeline and treatment", "9. Choices: option letters and option effects", "10. Real-data events", "11. Travel, clock, fuel, food, water and health",
  "12. Game menu (title screen)", "13. In-game screens: scene card, timer, pause, status dashboard", "14. Player mode vs developer mode",
  "15. Rolls, classic mini games and realistic mini games", "16. Callbacks, detours and fallback scenes", "17. Endings and the end screen",
  "18. Monte Carlo results (version 3)", "19. Technical pieces: files, tests, how to run and host"];
add(new Paragraph({ spacing: { after: 60 }, children: [new TextRun({ text: "Zombie Escape v3", bold: true, size: 56, color: "1F2F3D" })] }),
  new Paragraph({ spacing: { after: 200 }, children: [new TextRun({ text: "Feature breakdown: what is in each feature and how it works, one table per part", size: 28, color: "C25E00" })] }),
  Para("This document covers the current game (version 3): the revised scenarios, the CDC Social Vulnerability Index data, the status dashboard, pause, metric units, developer mode, the 10 realistic mini games and the new arrival seeding of the outbreak. Each part has its own table."),
  Para("Labels used throughout: REAL = downloaded data; FICTIONAL = an invented game assumption; CALCULATED = computed from the other two; DECISION = comes from the player's choice or the story design."),
  new Paragraph({ spacing: { before: 200, after: 80 }, children: [new TextRun({ text: "Contents", bold: true, size: 26 })] }),
  ...SECTIONS.map((t) => new Paragraph({ spacing: { after: 40 }, children: [new TextRun({ text: t, size: 21 })] })));

// ================================================================ 1
add(H1(SECTIONS[0]),
  T("Game summary", ["Item", "Detail"], [
    ["Goal", "Drive from your start city to a safe zone about 2,200–2,400 road miles away before it seals at midnight on Day 7: alive, and not turned."],
    ["Routes", D.cities.map(([c, s, e]) => `${c}: ${s} → ${e}`).join("\n")],
    ["Story", "14 main scenes per route (Day 1–7, Morning and Night), plus detours, callbacks and 5 real-data events. 140 scenes in all, from the revised scenarios document."],
    ["Choices", "Options A–D in every scene, plus E (unlocked by an earlier choice), F/G (only in certain conditions) and R (rest). 20-second timer with pause."],
    ["Player resources", `Health ${P.start_health}, food ${P.start_food}, water ${P.start_water}, fuel ${P.start_fuel_gallons} gal (full tank), vehicle yes/no, miles left, the clock`],
    ["Risks", "Injury (choice × weather × activity × night) and infection (local outbreak × exposure × hours × setting × night) are separate rolls"],
    ["Outbreak", "Each of the 8 counties on a route has its own SEIR curve. In v3 each county's starting level is set from when you arrive (5% on Day 1 rising to 35% on Day 7, ±10 points for density)."],
    ["Mini games", "18 in the pool: 8 classic arcade games and 10 realistic step-by-step skills. A roll every 2 main choices; some options also launch a story-linked game. None repeats."],
    ["Endings", "Victory, Died, Turned, Too late, Stranded, Turned away at the gate"],
    ["Modes", "Player mode (no formulas, SEIR hidden until the end) and developer mode (password; no timer; every number shown)"],
    ["Versions", "Browser game (artifact link, one HTML file, GitHub Pages or server.py) and console game (play.py). Python and browser run the same rules; a test checks they match."],
  ], [1, 5]));

// ================================================================ 2
add(H1(SECTIONS[1]),
  T("Version history", ["Area", "Version 1", "Version 2", "Version 3 (current)"], [
    ["Scenarios", "Original 140 scenes, A–D options", "Revised scenarios doc: inline option effects, unlocks, conditions, rest options, fixed costs with reasons, treatment options, final gates", "Same as v2"],
    ["Data", "Census population/area, NOAA January normals, OSRM road distances", "+ CDC SVI 2022 (SVI, % aged 65+, % no vehicle), published R0 and rabies timing tables", "Same as v2"],
    ["Outbreak start", "Every county 0.001% infectious", "Same as v1", "Each county's start solved from your arrival time: 5% → 35% target, ±10 points for density, never below 2%"],
    ["Spread speed", "Density × cold × outbreak strength × winter ramp", "+ age multiplier (% aged 65+)", "Same as v2"],
    ["Events", "None", "5 real-data events: rabies window, last pump, radio doctor (R0), gridlock (SVI), nursing home bus (age)", "Same as v2"],
    ["Mini games", "8 classic games", "+ 10 realistic interactive games; story-linked games; clearer Goal/Controls/To win instructions", "Same as v2"],
    ["Screens", "Outcome screen + separate travel screens (Enter pressed many times)", "One status dashboard between scenes (one Enter), pause with 30 s cooldown, °C/metric toggle, reason for every health loss, BEST/OKAY/RISKY/BAD outcome badge", "Same as v2; developer notes show each county's starting level"],
    ["Hidden vs shown", "Ratings toggle on the title screen", "Player mode hides formulas and SEIR until the end; password-protected developer mode", "Same as v2"],
    ["End screen", "Timeline, ledger, Monte Carlo", "+ larger timeline with legend below and dashed/dotted lines, every health loss and why, all-stops SEIR chart, R0 vs real diseases", "Same as v2"],
    ["Careful-play survival (Monte Carlo)", "—", "96.9%", pct(avg("balanced", (r) => r.survival_rate))],
    ["Careful-play infection rate", "—", "27.3%", pct(avg("balanced", (r) => r.infection_rate))],
  ], [1.2, 1.6, 2.6, 2.4]));

// ================================================================ 3
add(H1(SECTIONS[2]),
  Para("Every value below was downloaded from the source named. Nothing in the data files was estimated. Where a source did not publish a value, the game treats it as missing, never as zero."),
  T("Downloaded datasets", ["Dataset", "Source", "Year / period", "Geography", "Variables taken", "File"], [
    ["County population", "U.S. Census Bureau, Vintage 2023 county population estimates", "July 1, 2023", "County (FIPS)", "POPESTIMATE2023, county and state names", "data/city_data.csv"],
    ["County land area and location", "Census TIGERweb, State_County MapServer", "Current boundaries", "County", "Land area (m²), internal point latitude/longitude", "data/city_data.csv"],
    ["January climate normals", "NOAA NCEI U.S. Climate Normals", "1991–2020", "Weather station", "January average temperature, precipitation, snowfall; station elevation", "data/weather_data.csv"],
    ["Road distances", "OSRM routing engine on OpenStreetMap data", "Queried Nov 2026", "Stop to stop", "Driving distance and free-flow time per leg", "data/route_data.csv"],
    ["Social Vulnerability Index", "CDC/ATSDR SVI 2022, county layer", "2022 (ACS 2018–2022 inputs)", "County (44 route counties)", "RPL_THEMES (overall SVI), EP_AGE65 (% aged 65+), EP_NOVEH (% households with no vehicle)", "data/svi_data.csv"],
    ["Real-disease R0", "Published studies (Guerra 2017; Biggerstaff 2014; Liu 2020; Liu & Rocklöv 2021; Hampson 2009)", "Various", "Disease", "R0 central value and range, citation", "data/r0_reference.csv"],
    ["Rabies timing", "CDC MMWR 2008 and 2010 (ACIP)", "Various", "Disease", "Incubation range, treatment schedule", "data/rabies_reference.csv"],
  ], [1.2, 2, 1, 1, 2.2, 1.1]),
  T("Data that is NOT in the game", ["Dataset", "Status", "What the game does instead"], [
    ["Separate Census age file (age_data.csv)", "Not created: the Census ACS API now needs a key", "Uses the SVI file's % aged 65+ column (same ACS source)"],
    ["OpenStreetMap gas stations, hospitals, stores", "Not collected", "Town fuel is a labeled fictional rule: 8–16 gallons at each Morning stop"],
    ["Real outbreak data", "Not applicable", "The zombie is invented; all spread rates are labeled fictional"],
    ["Snowfall normal for some stations", "NOAA does not publish one", "Left blank; the snow term is skipped and the screen says so"],
  ], [1.5, 1.5, 3]));

// ================================================================ 4
add(H1(SECTIONS[3]),
  T("From downloaded value to game effect", ["Data item", "Kind", "Transformation", "Used in", "Effect on the game"], [
    ["County population", "REAL", "Population ÷ land sq mi = density", "SEIR spread speed; arrival seeding tilt; outbreak panel counts", "Crowded counties spread faster and get a higher target at arrival (up to +10 points)"],
    ["County land area", "REAL", "÷ 2,589,988 = square miles", "Density", "Same as above"],
    ["January temperature", "REAL", "Used directly", "SEIR cold multiplier; outdoor injury weather factor; driving speed; realistic mini games (cold hands)", "Cold crowds people indoors (faster spread), raises outdoor injury risk below 32°F, slows driving, slows mini-game controls"],
    ["January snowfall", "REAL (may be blank)", "Blank = skipped", "Injury weather factor; driving speed", "More snow = higher outdoor injury risk and slower driving"],
    ["Station elevation", "REAL", "Meters → feet", "Make Water Safe mini game", "Above 6,500 ft the boil must last 3 minutes instead of 1 (CDC rule)"],
    ["Road distance per leg", "REAL", "Meters → miles; summed", "Travel, fuel, miles left, victory check; compass bearing in the map game", "How long each drive takes and how much fuel it burns"],
    ["Overall SVI", "REAL", "Used directly (0–1)", "Gridlock event (SVI ≥ 0.75); congestion delay on some options", "Delay = 2 + 6 × SVI hours. Changes evacuation difficulty only, never infection or survival odds directly"],
    ["% aged 65+", "REAL", "1 + 0.01 × (county % − route mean 16.08%), clamped 0.9–1.1", "SEIR spread speed; Nursing Home event (≥ 20%)", "Older counties spread slightly faster (fictional rule on a real input)"],
    ["Published R0 values", "REAL", "None", "Radio Doctor event; end-screen comparison table", "Puts the zombie's fictional R0 next to measles, flu, COVID-19 and rabies"],
    ["Rabies timing", "REAL", "None", "Rabies event; the 90% treatment-before-symptoms idea", "Explains why a bite can be cured before symptoms (story analogy)"],
  ], [1.2, 0.8, 1.6, 1.8, 2.6]));

// ================================================================ 5
add(H1(SECTIONS[4]),
  Para("Each county on a route has its own outbreak curve. The curve splits the population into four groups and is solved hour by hour (RK4 method, 1-hour steps). Counties are modeled on their own: no infected people travel between them."),
  T("The four groups (SEIR)", ["Group", "Meaning", "How people move", "Setting"], [
    ["S: Susceptible", "Not bitten yet", "Bitten at rate β × S × I", "—"],
    ["E: Exposed", "Bitten, not a zombie yet", "Turn infectious after about 1 day", `incubation ${P.incubation_days} day (FICTIONAL)`],
    ["I: Infectious", "Zombies who are biting", "Removed at rate γ", `γ = ${P.gamma} per day (FICTIONAL)`],
    ["R: Removed", "Out of the picture", "—", "—"],
  ], [1, 1.5, 2, 1.5]),
  T("Spread speed β = base × density × cold × age × outbreak strength × winter ramp", ["Factor", "Rule", "Range", "Kind"], [
    ["Base", `${P.beta_base} bites per zombie per day`, "—", "FICTIONAL"],
    ["Density", `1 + ${P.density_slope} × log10(density ÷ ${P.density_ref})`, `${P.density_mult_min}–${P.density_mult_max}`, "REAL input, FICTIONAL rule"],
    ["Cold", `+${P.cold_slope * 100}% per °F below ${P.cold_ref_f}°F (crowding indoors); very cold weather stiffens zombies (with a floor)`, "—", "REAL input, FICTIONAL rule"],
    ["Age", `1 + ${P.age_slope} × (% aged 65+ − ${D.age_ref.toFixed(2)})`, `${P.age_mult_min}–${P.age_mult_max}`, "REAL input, FICTIONAL rule"],
    ["Outbreak strength", "Random for each playthrough", `${P.outbreak_strength_min}–${P.outbreak_strength_max}`, "FICTIONAL"],
    ["Winter ramp", `+${P.winter_ramp_per_day * 100}% per outbreak day`, "—", "FICTIONAL"],
    ["R0 shown on screen", "β ÷ γ (effective R = R0 × S)", "—", "CALCULATED"],
  ], [1.2, 3, 1, 1.4]),
  H2("Arrival seeding (new in version 3)"),
  Para("Before v3, every county started at 0.001% infectious, so the first days were nearly risk-free, tiny rural counties stayed safe all week, and big cities reached about 60% by the time you arrived. In v3 each route stop gets its own starting level, solved so the county is near a target when you are scheduled to arrive."),
  T("How each county's starting level is set", ["Step", "Rule", "Kind"], [
    ["1. Arrival time", "Stop k (0–6) = Day k+1 at 08:00; the safe zone = Day 7 at 20:00", "DECISION"],
    ["2. Base target", `${pct(P.seed_target_day1, 0)} infectious on Day 1, rising in a straight line to ${pct(P.seed_target_day7, 0)} on Day 7 evening`, "FICTIONAL"],
    ["3. Density tilt", `+${P.seed_density_tilt * 100} points × clamp(log10(density ÷ 100) ÷ 2, −1, 1): 1 person/sq mi → −10 points, 100 → 0, 10,000+ → +10 points`, "REAL input, FICTIONAL rule"],
    ["4. Limits", `Target kept between ${pct(P.seed_target_min, 0)} and ${pct(P.seed_target_max, 0)}`, "FICTIONAL"],
    ["5. Solve", "Try starting levels from 0.0000001% upward, find the first that reaches the target at arrival, then narrow it down 30 times (bisection). Done once when the data loads.", "CALCULATED"],
    ["6. During play", "The random outbreak strength (±10%) still moves each run a little above or below target, and the curve keeps growing, so arriving late is still worse", "FICTIONAL"],
    ["Story framing", "The outbreak reached each county at a different time", "FICTIONAL"],
  ], [1.2, 4, 1.2]),
  T("Effect of arrival seeding: infectious share at your scheduled arrival", ["Route", "v2 Day 1 stop", "v3 Day 1 stop", "v2 Day 4 stop", "v3 Day 4 stop", "v2 safe zone", "v3 safe zone"], [
    ["NYC", "1.5%", pct(D.routes.NYC[0].arr), "7.9%", pct(D.routes.NYC[3].arr), "56.5%", pct(D.routes.NYC[7].arr)],
    ["BOS", "0.9%", pct(D.routes.BOS[0].arr), "4.4%", pct(D.routes.BOS[3].arr), "48.1%", pct(D.routes.BOS[7].arr)],
    ["PIT", "0.6%", pct(D.routes.PIT[0].arr), "0.6%", pct(D.routes.PIT[3].arr), "20.2%", pct(D.routes.PIT[7].arr)],
    ["SLC", "0.4%", pct(D.routes.SLC[0].arr), "7.2%", pct(D.routes.SLC[3].arr), "61.3%", pct(D.routes.SLC[7].arr)],
    ["JAC", "0.1%", pct(D.routes.JAC[0].arr), "9.2%", pct(D.routes.JAC[3].arr), "63.8%", pct(D.routes.JAC[7].arr)],
    ["SEA", "0.2%", pct(D.routes.SEA[0].arr), "2.5%", pct(D.routes.SEA[3].arr), "61.7%", pct(D.routes.SEA[7].arr)],
    ["AUS", "0.2%", pct(D.routes.AUS[0].arr), "2.6%", pct(D.routes.AUS[3].arr), "35.3%", pct(D.routes.AUS[7].arr)],
  ], [1, 1, 1, 1, 1, 1, 1]));

// ================================================================ 6
add(H1(SECTIONS[5]),
  Para("Each route has 8 stops: the start city, the place for each morning of Days 2–7, and the safe zone. Population and density are Census; temperature is the NOAA January normal at the nearest station; SVI and % aged 65+ are CDC SVI 2022; the target, starting level and arrival share are calculated (v3 arrival seeding, outbreak strength 1.0)."));
for (const code of CODES) {
  add(H2(`${code}: ${cityName[code]}`),
    T(`${code} route stops`, ["Stop", "Place / county", "Road miles", "Density /sq mi", "Jan °F", "SVI", "% 65+", "Target at arrival", "Starting level", "Infectious at arrival", "R0 at arrival"],
      D.routes[code].map((s) => [s.k === 7 ? "Safe zone" : `${s.k + 1} (Day ${s.k + 1})`, `${s.label}\n${s.county}`, num(s.miles), num(s.density), Number(s.temp).toFixed(1),
        s.svi == null ? "n/a" : Number(s.svi).toFixed(2), s.pct65 == null ? "n/a" : Number(s.pct65).toFixed(1), pct(s.target), (s.i0 * 100).toPrecision(2) + "%", pct(s.arr), Number(s.r0).toFixed(1)]),
      [0.8, 2.2, 0.8, 0.9, 0.6, 0.6, 0.6, 0.9, 0.9, 0.9, 0.7]));
}

// ================================================================ 7
add(H1(SECTIONS[6]),
  T("Injury chance (separate from infection)", ["Part", "Rule", "Kind"], [
    ["Formula", `min(${P.injury_cap}, base × weather × activity × time of day)`, "CALCULATED"],
    ["Base", "The option's own injury chance from the scenario (e.g. 10–60%)", "DECISION"],
    ["Weather (outdoor options only)", `1 + ${P.weather_cold_slope} per °F below 32°F + snow term; capped at ×${P.weather_mult_max}`, "REAL input, FICTIONAL rule"],
    ["Activity", Object.entries(P.activity_injury_mult).map(([k, v]) => `${k} ×${v}`).join(", "), "FICTIONAL"],
    ["Night", `×${P.night_injury_mult}`, "FICTIONAL"],
    ["If hurt", "Lose the option's damage points, with the option's reason shown", "DECISION"],
  ], [1.2, 4, 1.2]),
  T("Infection chance", ["Part", "Rule", "Kind"], [
    ["Formula", "1 − exp(−k × I × hours × setting × night × gear)", "CALCULATED"],
    ["k (how close you get)", Object.entries(P.k_by_exposure).map(([k, v]) => `${k} ${v}`).join(", "), "FICTIONAL"],
    ["I", "Infectious share in that county right now (SEIR curve)", "CALCULATED"],
    ["Hours", "How long the option takes", "DECISION"],
    ["Setting", Object.entries(P.setting_mult).map(([k, v]) => `${k} ×${v}`).join(", "), "FICTIONAL"],
    ["Night", `×${P.night_infection_mult}`, "FICTIONAL"],
    ["Gear", `×${P.gear_mult} (slot for future protective gear)`, "FICTIONAL"],
    ["Flags that change it", "CROWD_SMART: high exposure counts as medium. NEXT_SHELTER_CONTACT: the next shelter option counts as contact.", "DECISION"],
    ["Example", "Medium contact, 2 hours outdoors at night, 10% infectious: 1 − exp(−0.2 × 0.10 × 2 × 1 × 1.25) ≈ 4.9%", "CALCULATED"],
  ], [1.2, 4, 1.2]));

// ================================================================ 8
add(H1(SECTIONS[7]),
  T("What happens after a bite", ["Stage", "When", "What the player sees", "Rule"], [
    ["Bitten", "The hidden infection roll succeeds", "Nothing", "A hidden timer starts (only developer mode shows it)"],
    ["Symptoms", `${P.incubation_hours_player - P.warning_hours_before_onset} hours after the bite (6 h earlier with SYMPTOM_LIST)`, "\"A fever is building and the bite throbs.\" Options marked \"you have symptoms\" appear", `${P.warning_hours_before_onset} h warning before onset`],
    ["Onset", `${P.incubation_hours_player} hours after the bite`, "Ending: TURNED", "Only if still untreated"],
    ["Medicine in your pack", "Used automatically when symptoms start or when found while symptomatic", "\"Treated with … The fever breaks.\" or \"didn't work\"", `${pct(P.treatment_success, 0)} cure (FICTIONAL, rabies-treatment analogy)`],
    ["Treatment options", "Options marked treat (e.g. medics)", "Medics check you; cure if infected", `${pct(P.treatment_success, 0)} cure`],
    ["Rabies event", "Plays if you're infected, not yet symptomatic and have no cure item", "The Treatment Window scene", "Lets you start treatment early"],
    ["Treat a Wound mini game", "On a win", "You find the bite mark early", "Symptoms revealed now, so medicine can be used before onset"],
    ["Safe-zone gate", "On arrival if still infected", "Quarantine and treatment", `One more ${pct(P.treatment_success, 0)} roll; failure = TURNED`],
  ], [1.2, 1.8, 2, 1.8]));

// ================================================================ 9
add(H1(SECTIONS[8]),
  T("Option letters", ["Letter", "When it appears", "Tag on screen"], [
    ["A–D", "Always (the core four options, each with a hidden rating BEST / OKAY / RISKY / WORST)", "—"],
    ["E", "Unlocked by a flag from an earlier choice", "\"unlocked by an earlier choice\""],
    ["F / G", "Only when a condition is true: low fuel (< 5 gal with a vehicle), symptoms, behind schedule (> 12 h late), low health (< 40)", "\"low fuel\", \"you have symptoms\", \"you're behind schedule\", \"low health\""],
    ["R", "Rest option on Night scenes (except the last night)", "\"rest\""],
    ["Keys", "The letter, or 1–7 by position", "—"],
  ], [0.8, 4, 2]),
  T("What an option can do (option fields)", ["Field", "What it does", "Example"], [
    ["hours, exposure, setting, activity", "Feed the injury and infection formulas and the clock", "2 h, medium contact, open, scavenge"],
    ["food, water, heal, fuel", "Change supplies", "+20 food, +3 gal"],
    ["vehicle lost / gained, miles bonus, travel hours saved", "Change travel", "Lose the car; +40 miles"],
    ["harm", "A fixed health cost with a stated reason", "−5 health: \"cold, wet night outdoors\""],
    ["treat", "90% cure if infected", "The medics' treatment"],
    ["medicine, medicine_chance", "Gives a medicine kit (always or by chance)", "50% chance to find medicine in town"],
    ["svi_delay", "Adds congestion hours: factor × (2 + 6 × SVI)", "Gridlock on a high-SVI route"],
    ["gate", "Final-gate rules: quarantine hours (not counted against the deadline) or a fuel price", "Boat captain wants 5 gal"],
    ["sets_flags / unlock_flag", "Sets a flag that unlocks later options or callbacks", "RADIO_INTEL"],
    ["minigame", "Launches a story-linked realistic mini game after the outcome", "Change a Flat in the Dark"],
    ["weather_rating", "Outdoor options use a weather-adjusted rating for the mini-game roll", "OKAY → RISKY in a blizzard"],
  ], [1.6, 3, 2]));

// ================================================================ 10
const evWhen = { rabies: "You're infected, not yet symptomatic, with no cure item", fuel: "Morning stop, you have a vehicle, fuel < 8 gal", r0: "Day 3 Night (scene 6); text shows the local R0", svi: "SVI ≥ 0.75 at this stop (not the last scene)", age: "% aged 65+ ≥ 20 at this stop (not the last scene)" };
add(H1(SECTIONS[9]),
  Para("At most one event plays per scene, before callbacks and the main scene, in this priority order: rabies, fuel, R0, SVI, age. Each plays once per game."),
  T("The 5 real-data events", ["Event", "Triggers when", "Data", "Options (rating)"],
    ["rabies", "fuel", "r0", "svi", "age"].map((t) => D.events.find((e) => e.trigger === t)).map((e) =>
      [`${e.id}\n${e.title}`, evWhen[e.trigger], e.data, e.options.map((o) => `${o[0]}. ${o[1]} (${o[2] === "WORST" ? "BAD" : o[2]})`).join("\n")]),
    [1.2, 1.6, 1.6, 3.2]),
  T("Where the SVI and age events can trigger", ["Route", "SVI event (SVI ≥ 0.75)", "Age event (65+ ≥ 20%)"],
    CODES.map((c) => [c, D.routes[c].filter((s) => s.k < 7 && s.svi != null && s.svi >= 0.75).map((s) => `${s.label} (${Number(s.svi).toFixed(2)})`).join(", ") || "none",
      D.routes[c].filter((s) => s.k < 7 && s.pct65 != null && s.pct65 >= 20).map((s) => `${s.label} (${Number(s.pct65).toFixed(1)}%)`).join(", ") || "none"]),
    [1, 3, 3]));

// ================================================================ 11
add(H1(SECTIONS[10]),
  T("Travel, clock and resources", ["Feature", "How it works", "Kind"], [
    ["Clock", "Starts Day 1 08:00; every option and drive adds hours. The safe zone seals at Day 7 midnight (TOO_LATE after that).", "DECISION / FICTIONAL"],
    ["Schedule", "Morning scenes are at the day's stop; Night scenes are halfway to the next stop. Arriving early = resting until the scheduled time.", "DECISION"],
    ["Driving speed", `${P.base_speed_mph} mph, slowed by cold (${P.cold_speed_slope * 100}% per °F below 32°F) and snow; ×${P.night_speed_factor} at night`, "REAL input, FICTIONAL rule"],
    ["Fuel", `${P.mpg} miles per gallon, ${P.tank_gallons}-gal tank. Town fuel ${P.town_fuel_min}–${P.town_fuel_max} gal at each Morning stop (if you have a vehicle).`, "FICTIONAL"],
    ["Road accidents", `Chance per drive hour ${P.road_risk_per_hour} × cold factor; −${P.road_damage} health ("you slid off the icy road")`, "FICTIONAL"],
    ["No fuel / no vehicle", `A fallback scene plays (up to ${P.max_fallbacks_per_leg} per leg), then STRANDED`, "DECISION"],
    ["Food and water", `Drain ${P.food_drain_per_12h} food and ${P.water_drain_per_12h} water per 12 hours; the dashboard says how much was used`, "FICTIONAL"],
    ["Starving / dehydrated", `At 0: −${P.starving_damage_per_12h} (food) or −${P.dehydrated_damage_per_12h} (water) health per 12 h, with the reason shown`, "FICTIONAL"],
    ["Health", `Starts ${P.start_health}, max ${P.max_health}; 0 = DIED. Every loss goes through one function that records a reason.`, "—"],
  ], [1.3, 4, 1.3]));

// ================================================================ 12
add(H1(SECTIONS[11]),
  T("Title screen", ["Control", "What it does"], [
    ["City buttons (7)", "Start a route. Each shows the road miles, start-county density and January temperature (in the chosen units)."],
    ["Seed box", "Optional number: the same seed + the same choices = the same game (for testing and comparing)."],
    ["Metric units", "Switches °F/miles/gallons to °C/km/liters everywhere, including story text. Also a button in the top bar during play. Remembered on this browser."],
    ["Developer mode", "Password box + Unlock. The page stores only a SHA-256 hash of the password. It is a convenience lock for a class project, not real security."],
    ["How to play", "Keys: option letter or 1–7, Enter once to continue, P to pause (30-second cooldown)."],
  ], [1.3, 5]));

// ================================================================ 13
add(H1(SECTIONS[12]),
  T("Screens during play", ["Screen / part", "What it shows", "How it works"], [
    ["Top bar", "Day and time, place, hours until the gates seal, health, food, water, fuel, miles left, danger here", "Updates after every step. In player mode \"Danger here\" is a word (Low / Moderate / High / Severe), not a percentage."],
    ["Route map", "The 8 stops, the road driven (orange), your position", "Hover a stop for its county. Heat colors (infection) only in developer mode and at the end."],
    ["Scene card", "Day/time or event tag, title, story text, options", "Tags: Callback, Detour, On the road, Event · real data at this stop"],
    ["20-second timer", "A shrinking bar (orange → yellow → red)", "At 0 a random option is picked (\"Too slow!\")"],
    ["Pause", "P or the Pause button", "Stops the timer and blurs the options. After resuming, pause is locked for 30 seconds (the button counts down)."],
    ["Status dashboard", "One screen between scenes: 6 stat tiles with +/− changes, food/water used, the outcome, every travel message", "Replaces the old separate outcome and travel screens, so one Enter moves on"],
    ["Outcome block", "Badge BEST / OKAY / RISKY / BAD, the option, a short explanation", "Then \"Health −X: reason\", \"Health +X\" or \"Health unchanged\" with why"],
    ["Travel messages", "On the road (miles, hours, fuel), In town (fuel found), Resting", "Any health loss on the road shows its reason"],
    ["Enter key", "One press continues", "Held-down Enter (key repeat) is ignored"],
  ], [1.3, 2.4, 3]));

// ================================================================ 14
add(H1(SECTIONS[13]),
  T("What each mode shows", ["Item", "Player mode", "Developer mode"], [
    ["Choice timer", "20 seconds, with pause", "No timer"],
    ["Option ratings and base injury chance", "Hidden before choosing; rating badge shown after", "Shown on every option, with the linked mini game"],
    ["\"How this was calculated\" table", "Hidden", "Open on every outcome: injury and infection formulas, rolls, time, travel, fixed costs"],
    ["SEIR outbreak panel and map heat colors", "Hidden until the end screen", "Shown all game"],
    ["Live multipliers row", "Hidden", "Injury multiplier, infection chance per hour, age multiplier, SVI"],
    ["Event data line", "Hidden", "Data source, local R0, SVI and delay, % aged 65+"],
    ["\"How it's built\" code notes", "Hidden", "Engine files, random streams, SEIR factors, this county's starting level, formulas, flags, hidden infection state"],
    ["Realistic mini-game time limit", "Yes", "No limit"],
    ["End screen", "Everything revealed", "Same"],
  ], [2, 2, 3]));

// ================================================================ 15
add(H1(SECTIONS[14]),
  T("The roll after every 2 main choices", ["Last two choices", "Roll 0–100", "Result"], [
    ["Both RISKY/WORST", "0–60", "HARD mini game"],
    ["Both RISKY/WORST", "61–100", "A detour scene (or NORMAL game if none left)"],
    ["One risky, one good", "0–50 / 51–100", "NORMAL / EASY mini game"],
    ["Both BEST/OKAY", "0–50 / 51–100", "EASY / EASY with double reward"],
    ["Note", "—", "Outdoor options use their weather rating. The game is picked at random from the 18-game pool; none repeats."],
  ], [2, 1.2, 3.5]),
  T("Stakes by tier (classic games)", ["Tier", "Win", "Lose"], [
    ["HARD", `+${P.hard_win_health} health`, `−${P.hard_loss_damage[0]} to −${P.hard_loss_damage[1]} health`],
    ["NORMAL", `+${P.minigame_reward.NORMAL} of the game's reward (food, water or health)`, `−${P.normal_loss_damage[0]} to −${P.normal_loss_damage[1]} health`],
    ["EASY", `+${P.minigame_reward.EASY} (double on a double-reward roll)`, "Nothing"],
  ], [1, 3, 3]),
  T("The 8 classic mini games", ["Game", "Goal", "Controls", "To win"], [
    ["Lock the Door", "Lock the door before it gives way", "SPACE, Enter or LOCK", "Press while the marker is in the green zone: 2 locks before 2 misses"],
    ["Escape the Horde", "Reach the exit (E)", "Arrows, WASD or the pad", "Reach E before an infected (Z) reaches you; cars (#) block"],
    ["Dodge the Wrecks", "Survive to the end of the road", "Left/Right, A/D or lane buttons", "Don't hit a wreck or infected; water bottles are a bonus"],
    ["Barricade the Door", "Nail 6 boards", "Type the falling word (auto-nails when right)", "6 words; words allowed to reach the door: HARD 0, NORMAL 1, EASY 2"],
    ["Safe or Unsafe?", "Keep only safe supplies", "S / U or buttons", "4 of 5 correct"],
    ["Count the Infected", "Count only the red Z", "Type the count, Enter (15 s)", "2 rounds within 2 of the real number; exact = \"Good job!\""],
    ["Crack the Supply Locker", "Find the code (1–20)", "Type a guess, Enter; HIGHER/LOWER hints", "HARD 4 guesses/15 s, NORMAL 5/25 s, EASY 6/45 s"],
    ["Decode the Radio", "Unscramble the broadcast", "Type the word, Enter", "2 words; HARD 8 s, NORMAL 12 s, EASY 20 s each"],
  ], [1.3, 1.6, 1.8, 2.6]),
  H2("The 10 realistic mini games"),
  Para("Each realistic game follows real-world steps in order. Some steps are \"pick the right next step\" cards (keys 1–5); others are hands-on: tap SPACE, hold SPACE to keep a gauge in the green, stop a climbing bar in a window, tune a dial with the arrow keys, or press in rhythm. Wrong steps cost time and add noise; the noise meter fills faster where more infected are around (local infectious share). If the noise reaches 100 or time runs out, you fail. EASY shows the full checklist; NORMAL hides the next step; HARD shows only the step count and adds a twist. Instructions open with Goal, Controls, To win, Watch out, Real data and Stakes."),
  T("Realistic mini games", ["Game", "Steps (what you do)", "Real data used in the game", "Win", "Lose (nothing on EASY)"], [
    ["Change a Flat in the Dark", "Wedge the opposite wheel → loosen nuts with the tire down (tap) → jack at the frame point → hold the light steady (hold) → lower and tighten in a star. HARD: a seized nut.", "Cold hands (NOAA temperature); noise (local infection)", "No cost", "+3 h, −10 health: the car slipped off the jack"],
    ["Jump-Start a Dead Battery", "Clamps in the safe order (red dead +, red good +, black good −, black bare metal) → crank in short bursts (hold). HARD: scrape terminals.", "Below 20°F the battery needs more cranking", "Saves 2 h of driving", "Lose the vehicle"],
    ["Treat a Wound", "Gloves → firm pressure (hold in green) → rinse with clean water → look for bite marks → bandage, note the time. HARD: a second wound.", "Reveals a hidden infection early", "+10 health; bite found early if infected", "−10 health: the wound kept bleeding"],
    ["Cold Emergency Triage", "Check speech, skin, fingers → out of the wind → remove wet clothes → dry layers → warm sweet drink. HARD: rewarm frostbite gently.", "Cold hands", "+10 health", "−15 health: a cold injury got worse"],
    ["Make Water Safe", "Clearest moving source → filter through cloth → stop a rolling boil at the right time → cool, store covered. HARD: the stove sputters.", "Station elevation: 1 minute, or 3 minutes above 6,500 ft (CDC)", "+30 water", "−15 health: sick from unsafe water"],
    ["Siphon Fuel", "Feed the hose past the valve (tune) → can below the tank → pump the bulb in rhythm → stop at 85–98% full.", "Cold hands; noise", "+8 gal fuel", "−8 health: a gasoline spill"],
    ["Put On Tire Chains", "Lay flat, no twists → drape → hook inside first → hook outside → tighten (hold) → drive 10 ft and retighten. HARD: both tires.", "Cold hands", "No cost", "−15 health: the car slid on the grade"],
    ["Navigate by Map and Compass", "Orient the map to north (rotate) → mark your county → roads around the closure → follow the bearing → check landmarks.", "Your real current county and the compass bearing from the real coordinates to your next stop", "Saves 3 h", "+1 h, −1.6 gal: a 40-mile wrong turn"],
    ["Find the Emergency Broadcast", "Tune 162.400–162.550 MHz until the static clears (hold still) → write down the safe zone, the closing time and the weather. HARD: the signal drifts.", "Real NOAA Weather Radio frequencies; your real safe zone; the January normal temperature", "Saves 2 h; RADIO_INTEL flag", "Nothing"],
    ["Snowed In: Carbon Monoxide", "Dig out (tap) → clear the tailpipe → crack a downwind window → run the engine about 10 minutes → stay awake (rhythm).", "Cold hands", "+10 health", "−15 health: carbon monoxide in the car"],
  ], [1.3, 3, 1.7, 1.1, 1.4]));

// ================================================================ 16
add(H1(SECTIONS[15]),
  T("Extra scene types", ["Type", "When it plays", "How it works"], [
    ["Callback", "A flag set by an earlier choice, after its delay", "Plays before the next main scene: something from earlier comes back"],
    ["Detour", "The roll after two risky choices (61–100)", "A branch scene that fits the current day; not repeated"],
    ["Fallback", "Out of fuel or no vehicle during a drive", `On-foot or find-fuel scene; up to ${P.max_fallbacks_per_leg} per leg, then STRANDED`],
    ["Event", "A real-data trigger (section 10)", "Plays before callbacks and the main scene"],
    ["Story-linked mini game", "After an option that names a realistic game", "NORMAL tier; skipped if already played"],
  ], [1.2, 2.2, 3.4]));

// ================================================================ 17
add(H1(SECTIONS[16]),
  T("Endings", ["Ending", "When"], [
    ["VICTORY", "Reached the safe zone alive, not turned, before Day 7 midnight (quarantine time doesn't count against the deadline)"],
    ["DIED", "Health reached 0"],
    ["TURNED", "Infection reached onset untreated, or treatment failed at the gate"],
    ["TOO_LATE", "Past Day 7 midnight before arriving"],
    ["STRANDED", "No fuel or vehicle after repeated fallback scenes, or the story ended short of the safe zone"],
    ["DENIED", "Turned away at the final gate by your choice"],
  ], [1, 5]),
  T("End screen", ["Part", "What it shows"], [
    ["Headline and stats", "Ending, why, final health/food/water/fuel, miles left, days used, picks by rating, injuries, infected, mini games won, events played"],
    ["Trip timeline", "Large chart of health, food, water and fuel over time. Legend below the chart; each line has its own color, dash style (solid, dashed, dotted, dash-dot) and marker shape. Markers for infection, treatment, ending and the gate deadline."],
    ["Every health loss, and why", "Time, amount and reason for each loss"],
    ["Whole-trip ledger", "In / out / net for each resource and health by cause"],
    ["Outbreak model (revealed)", "Infectious share over the week at all 8 stops, with distinct line styles, and the full S/E/I/R panel beside the map"],
    ["R0 comparison", "Your route's fictional zombie R0 (Day 1 and at the end) vs published R0 for measles, flu, COVID-19 and rabies"],
    ["Monte Carlo", "500 simulated trips on your route per strategy, including \"Your style\" (your mix of choices)"],
  ], [1.5, 5]));

// ================================================================ 18
const pols = ["balanced", "lowest_risk", "best_rating", "supplies", "speed", "random"];
add(H1(SECTIONS[17]),
  Para(`${D.mc.runs_per_route.toLocaleString()} simulated games per route per strategy, the same seeds for every strategy. Mini games are simulated with fixed win chances (HARD 35%, NORMAL 60%, EASY 85%). These are probabilities inside the game's fictional model, not real-world survival odds.`),
  T("Survival by strategy (all 7 routes)", ["Strategy", "Survival", "Infected at least once", "Died", "Turned", "Too late", "Stranded", "Avg days"],
    pols.map((p) => [POL[p], pct(avg(p, (r) => r.survival_rate)), pct(avg(p, (r) => r.infection_rate)), pct(avg(p, (r) => r.endings.DIED)), pct(avg(p, (r) => r.endings.TURNED)),
      pct(avg(p, (r) => r.endings.TOO_LATE)), pct(avg(p, (r) => r.endings.STRANDED)), avg(p, (r) => r.avg_days).toFixed(2)]),
    [2, 1, 1.2, 0.8, 0.8, 0.8, 0.8, 0.8]),
  T("Survival by route", ["Strategy", ...CODES], pols.map((p) => [POL[p], ...CODES.map((c) => pct(R[p][c].survival_rate, 0))]), [2, 1, 1, 1, 1, 1, 1, 1]),
  T("Version 2 vs version 3", ["Strategy", "v2 survival", "v3 survival", "v2 infected", "v3 infected"], [
    [POL.balanced, "96.9%", pct(avg("balanced", (r) => r.survival_rate)), "27.3%", pct(avg("balanced", (r) => r.infection_rate))],
    [POL.lowest_risk, "96.9%", pct(avg("lowest_risk", (r) => r.survival_rate)), "26.0%", pct(avg("lowest_risk", (r) => r.infection_rate))],
    [POL.best_rating, "94.6%", pct(avg("best_rating", (r) => r.survival_rate)), "36.4%", pct(avg("best_rating", (r) => r.infection_rate))],
    [POL.random, "11.5%", pct(avg("random", (r) => r.survival_rate)), "34.9%", pct(avg("random", (r) => r.infection_rate))],
  ], [2, 1, 1, 1, 1]),
  T("What the results mean", ["Finding", "Explanation"], [
    ["Infections are more common", "Arrival seeding removes the safe early days and the safe rural stops"],
    ["Careless play is punished harder", "Random choices turn almost twice as often as in v2"],
    ["Careful play still survives about 96%", "Most infections are caught and cured in time (90% treatments, the rabies event, the wound check, the gate). The next lever for difficulty is the cure side."],
    ["Max supplies runs out of time", "Scavenging everything costs hours; most runs miss the Day 7 deadline"],
    ["Max speed dies", "Fast options are the injury-heavy ones"],
  ], [2, 5]));

// ================================================================ 19
add(H1(SECTIONS[18]),
  T("Files", ["File / folder", "What it is"], [
    ["data/*.csv + data_sources.md", "The real data and where every number came from"],
    ["content/scenarios_v2.json", "The revised story: scenes, options and effects, events, realistic mini games (built by tools/build_content_v2.py)"],
    ["zombie_sim/params.py", "Every fictional coefficient in one place, including the v3 seeding settings"],
    ["zombie_sim/data_loader.py", "Reads and checks the CSVs; seed_routes() sets each stop's starting level"],
    ["zombie_sim/seir.py", "SEIR curves, R0, arrival_day, seed_target, calibrate_i0"],
    ["zombie_sim/engine.py", "Game rules: clock, travel, injury, infection, events, mini games, endings"],
    ["web/sim.js", "The browser copy of the engine (tested to match Python)"],
    ["web/game.js, web/realgames.js, web/index.html", "Screens, dashboard, pause, units, developer mode, charts and all mini games"],
    ["web/zombie_escape_full_game.html", "The whole game in one file (double-click to play)"],
    ["play.py, server.py", "Console game; self-hosted web server"],
    ["tools/monte_carlo_report.py", "The survival report (reports/survival_report.md)"],
  ], [2, 5]),
  T("Tests", ["Test", "What it checks"], [
    ["tests/ (75 tests)", "Data loading, SEIR math, game rules, v2 features (unlocks, conditions, treatment, events, mini games), v3 seeding hits its targets"],
    ["tests/test_parity.py", "210 seeded games in Python and JavaScript give identical choices, endings, mini games and events"],
    ["tests/browser_playthrough.py", "Plays all 7 routes in headless Chrome (one in developer mode), checks for page errors and that the SEIR panel stays hidden in player mode"],
  ], [2, 5]),
  T("How to run and host (no domain needed)", ["Option", "How"], [
    ["Play now", "Open the artifact link, or double-click web/zombie_escape_full_game.html"],
    ["On your computer", "python server.py → http://localhost:8000"],
    ["Same Wi-Fi", "python server.py --host 0.0.0.0 → http://<your-ip>:8000"],
    ["GitHub Pages (free)", "Settings → Pages → Deploy from branch main, folder / (root) → https://<username>.github.io/<repo>/"],
    ["Console", "python play.py --city NYC --seed 42 (add --debug to see every calculation)"],
    ["Rebuild after changes", "python tools/build_web.py, then python -m pytest -q tests"],
  ], [2, 5]));

const doc = new Document({
  creator: "Zombie Escape team", title: "Zombie Escape v3 Feature Breakdown",
  styles: { default: { document: { run: { font: "Arial", size: 20 } } },
    paragraphStyles: [
      { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true, run: { font: "Arial", size: 34, bold: true, color: "1F2F3D" }, paragraph: { spacing: { before: 120, after: 160 }, keepNext: true, outlineLevel: 0 } },
      { id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true, run: { font: "Arial", size: 26, bold: true, color: "C25E00" }, paragraph: { spacing: { before: 240, after: 100 }, keepNext: true, outlineLevel: 1 } },
    ] },
  sections: [{ properties: { page: { size: { width: 12240, height: 15840, orientation: PageOrientation.LANDSCAPE }, margin: { top: 1080, bottom: 1080, left: 1080, right: 1080 } } },
    footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: "Zombie Escape v3 · page ", size: 16, color: "777777" }), new TextRun({ children: [PageNumber.CURRENT], size: 16, color: "777777" })] })] }) },
    children: kids }],
});
Packer.toBuffer(doc).then((b) => { fs.writeFileSync(process.argv[2] || "/home/claude/Zombie_Escape_v3_Feature_Breakdown.docx", b); console.log("ok", tno, "tables"); });
