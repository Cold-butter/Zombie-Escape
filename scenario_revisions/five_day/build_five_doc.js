// Builds the Zombie Escape 5-Day Mode Scenarios Word doc from /tmp/five.json.
const fs = require("fs");
const D = JSON.parse(fs.readFileSync("/tmp/five.json", "utf8"));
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

// ================================================================ title
add(new Paragraph({ spacing: { after: 60 }, children: [new TextRun({ text: "Zombie Escape: 5-Day Mode Scenarios", bold: true, size: 56, color: "1F2F3D", font: "Arial" })] }),
  new Paragraph({ spacing: { after: 160 }, children: [new TextRun({ text: "A faster second way to play: same 7 routes, new stories, the 8 action mini games with 5-day twists, and the same roll of the dice", size: 26, color: "C25E00", font: "Arial" })] }),
  P("How these scenes play in the game now: Day 1 plays both its morning and night scene. On Days 2 to 4, each day is the stop's own scene (see the New Storylines script) plus that day's morning scene here; the night scenes of Days 2 to 4 and the Day 5 morning scene are kept in this script but no longer play. Day 5 ends with the final safe-zone scene (05N) by midnight; the game never reaches Day 6.", { bold: true }),
  P("This document is the scenario script for a 5-day mode. Every route keeps its real start city, safe zone, Census counties, NOAA January weather and OSRM road miles, but the player has 5 days instead of 7, so each day covers about 450 miles. Every route has a new storyline for a player traveling alone, with a Day 1 helper who gives you an item and stays behind, a rival who keeps getting in your way, and two early choices that pay off later."),
  P("Labels: REAL = downloaded data (Census, NOAA, OSRM, CDC SVI); FICTIONAL = an invented game rule; the ratings BEST / OKAY / RISKY / BAD (BAD = WORST in the game files) are hidden from the player until after the choice."),
  new Paragraph({ spacing: { before: 160, after: 80 }, children: [new TextRun({ text: "Contents", bold: true, size: 26, font: "Arial" })] }),
  ...["1. 5-day mode at a glance", "2. Rules: time, ratings, the roll of the dice", "3. The 5-day stops (real data)", "4. Action mini games: the 5-day twists",
    ...D.routes.map((r, i) => `${5 + i}. ${r.code}: ${r.name} (${r.start} → ${r.end})`), "12. Story moments that pick the next mini game", "13. Story continuity notes"]
    .map((t) => new Paragraph({ spacing: { after: 40 }, children: [run(t, { size: 21 })] })));

// ================================================================ 1
add(H1("1. 5-day mode at a glance"),
  T("7-day mode vs 5-day mode", ["Item", "7-day mode", "5-day mode"], [
    ["Deadline", "Safe zone seals at midnight on Day 7", "Safe zone seals at midnight on Day 5 (the Army moved the deadline up)"],
    ["Routes", "7 routes, 2,230–2,416 road miles", "The same 7 routes and safe zones"],
    ["Daily distance", "About 330 miles a day", "About 450 miles a day; some days are 700–800 miles"],
    ["Stops", "8 stops: start, a stop each morning of Days 2–7, safe zone", "6 stops: start, a stop each morning of Days 2–5, safe zone (chosen from the same real stops)"],
    ["Main scenes per route", "14 (Days 1–7, Morning and Night)", "10 (Days 1–5, Morning and Night)"],
    ["Detours and callbacks", "Per route, as in the 7-day doc", "2 detours + 2 callbacks per route"],
    ["Story", "One storyline per route", "New storylines: the player travels alone; each route has a Day 1 helper who gives an item and stays behind, a rival, and 2 early flags that pay off later"],
    ["Mini games", "18 games (8 action + 10 arcade); one after every second multiple-choice answer", "The same 18 games, the 8 action games with a 5-day twist each; one after every second multiple-choice answer"],
    ["Roll of the dice", "Sets the mini game's difficulty from your last two answers", "Same table"],
    ["Feel", "A long survival trip", "A race: less time to rest, more driving, more pressure on fuel"],
  ], [1.3, 2.5, 3.2]));

// ================================================================ 2
add(H1("2. Rules: time, ratings, the roll of the dice"),
  T("Rating ladder (same as the 7-day revised scenarios)", ["Rating", "Typical time", "Injury chance", "Role"], [
    ["BEST", "1.5–2 h", "0–15%", "Careful and slower. In 5-day mode, the extra time hurts more, so BEST is not always free."],
    ["OKAY", "1 h", "10–25%", "A real middle choice."],
    ["RISKY", "0.5 h", "30–50%", "The fastest option; often pays more."],
    ["BAD", "varies", "50–80%", "Loses on the numbers; often looks tempting (a TRAP)."],
  ], [0.8, 1, 1, 4]),
  T("The roll of the dice (difficulty), the same in both modes", ["Your last two answers", "Roll (1–100)", "What happens"], [
    ["Any two answers", "1–39", "HARD mini game"],
    ["Any two answers", "40–80", "NORMAL mini game"],
    ["Any two answers", "81–100", "EASY mini game"],
    ["Both BEST or OKAY", "+10 to the roll", "Good play makes an easier game more likely"],
    ["Both RISKY or BAD", "−10 to the roll", "Risky play makes a harder game more likely; if the game isn't HARD, a detour scene follows"],
    ["When", "—", "A mini game ALWAYS follows every second multiple-choice answer (main scenes, events, callbacks and detours all count), whatever the player picked. Outdoor options use their weather rating."],
  ], [1.8, 1, 4]),
  T("Other rules", ["Rule", "How it works"], [
    ["Third empty tank", "Running out of fuel a third time without a town refuel in between brings the scene Empty Again: take another car, hitchhike to the next stop, catch an evacuation bus (fictional), or walk."],
    ["Story moments", "Options never say a mini game follows. Some options are story moments for a game (section 12): if the player picks one, the next dice-roll game is that game (if not played yet); otherwise it's drawn at random from the 16."],
    ["Failure never ends the game", "A lost mini game costs health, time, an item, or makes NOISE (your next choice is one exposure level riskier). EASY losses cost nothing."],
    ["Flags", "Two early choices per route set a flag. A later option needs the flag (marked 'needs FLAG'); without it, that option costs more, as listed. Each flag also triggers a callback scene."],
    ["Final gate", "Day 5 Night is the safe-zone gate. Bad choices cost time or health, not the game. Everyone is screened: infected players go to quarantine and treatment (90%), and quarantine time doesn't count against the deadline."],
    ["Wounds are always set up", "Any scene that talks about a scratch, cut or bite on the player or a passenger only plays after a scene that showed it happening (see section 13)."],
  ], [1.5, 5]));

// ================================================================ 3
add(H1("3. The 5-day stops (real data)"),
  P("Each morning stop is the real 7-day stop closest to an even share of the route. Night scenes happen between that morning's stop and the next one. County, population density (Census 2023), January normal temperature and snowfall (NOAA 1991–2020) and road miles (OSRM) are real."));
for (const r of D.routes) {
  const st = D.stops[r.code];
  add(H2(`${r.code}: ${r.start} → ${r.end} (${fmt(st[5].miles)} road miles)`),
    T(null, ["Day", "Morning stop", "County", "Road mile", "Drive to next stop", "Density /sq mi", "Jan °F", "Jan snow (in)", "CDC SVI"],
      st.map((s) => [s.day === "SZ" ? "Day 5 Night (gate)" : `Day ${s.day}`, s.label, s.county, fmt(s.miles), s.leg ? `${fmt(s.leg)} mi` : "—", fmt(s.density), s.temp.toFixed(1), s.snow == null ? "not published" : s.snow.toFixed(1), s.svi == null ? "n/a" : s.svi.toFixed(2)]),
      [1, 2, 1.8, 0.8, 1, 0.9, 0.6, 0.8, 0.6]));
}

// ================================================================ 4
const TWISTS = [
  ["Panic Typing", "Rolling Barricade", "The sequence (LOCK - BOLT - PUSH - RUN) flashes for 2 seconds and then hides. Type it from memory while you brace the door (or the back of a moving truck).", "EASY 3 words, 9 s | NORMAL 4 words, 6 s | HARD 5 words, 5 s", "The door holds: +5 health", "−10 health and NOISE"],
  ["Heartbeat Stealth", "Two Heartbeats", "Two markers slide along the bar: your steps and your breathing, at different speeds. Press only when BOTH are in the quiet zone.", "EASY 3 steps, 2 mistakes | NORMAL 4 steps, 1 mistake | HARD 5 steps, 0 mistakes", "You slip past: 1 h saved", "−5 health and NOISE"],
  ["Quick-Draw Reaction", "Decoys", "Fake cues flash before the real one (STRIKE?, a shadow, headlights). Press only on STRIKE NOW!; pressing on a decoy is a flinch.", "EASY 1.0 s, one flinch forgiven, 1 decoy | NORMAL 0.8 s, 2 decoys | HARD 0.6 s, 3 decoys", "You strike first: 1 h saved", "−12 health and NOISE"],
  ["Pick the Lock", "Shaky Hands", "Turn the pick until the lock glows hot, then press SPACE to set each pin. The sweet spot moves a little after each pin.", "EASY 2 pins | NORMAL 3 pins | HARD 4 pins, narrow sweet spot", "Medkit and +10 food", "+1 h and NOISE (a crowbar opens it instead, then breaks)"],
  ["Hotwire the Vehicle", "Diesel Rig", "A fourth terminal, GLOW PLUG: connect it before the STARTER. One extra move.", "EASY 5 moves, easy tags | NORMAL 4 moves | HARD 4 moves, harder tags", "A working vehicle (often with fuel) and 2 h saved", "+1 h, −5 health and NOISE"],
  ["Backpack Packing", "Grab and Go", "Items come one at a time: take or leave each within 5 seconds. A bar shows how many backpack slots are used and free. Win = 80% of the best possible load.", "EASY 12 slots | NORMAL 10 slots | HARD 8 slots", "You keep every item you took", "Too slow: nothing, and NOISE"],
  ["Steady Hand", "Bumpy Road", "Press SPACE when the shrinking ring touches the green circle. On the bumpy road, the ring's speed changes from stitch to stitch.", "EASY 6 stitches, 3 mistakes | NORMAL 8, 2 | HARD 10, 1", "+10 health; finds a hidden bite early", "−8 health"],
  ["Radio Frequency Tuning", "Channel Hop", "Halfway through, the broadcast jumps to a new frequency (announced through the static). You get 5 extra seconds of battery to follow it.", "EASY 25 seconds | NORMAL 20 | HARD 16 (batteries +4)", "Route intel: 2 h saved", "+1 h"],
];
add(H1("4. Action mini games: the 5-day twists"),
  P("5-day mode uses the same 18 mini games as 7-day mode (8 action + 10 arcade). The 8 action games each get one twist that fits a faster, more desperate trip. The stakes are the same, so failure still never ends the game."),
  T("The 8 games and their 5-day twist", ["Game", "5-day twist", "How the twist works", "Tiers", "Win", "Lose (nothing on EASY)"], TWISTS, [1.1, 0.9, 2.8, 1.6, 1.1, 1.2]));

// ================================================================ routes
function stopLabel(r, s) {
  const st = D.stops[r.code];
  if (s.stop != null) { const x = st[s.stop]; return `Where: ${x.label} (${x.county}). NOAA January normal ${x.temp.toFixed(1)}°F.`; }
  if (s.day && s.time === "Night") { const a = st[s.day - 1], b = st[s.day]; return `Where: between ${a.label} and ${b.label}. NOAA January normals ${a.temp.toFixed(1)}°F and ${b.temp.toFixed(1)}°F.`; }
  return null;
}
function effects(o) {
  const fx = (o.fx || "").replace(/(^|;\s*)(sets|needs) [A-Z_]+/g, "").replace(/^;\s*/, "").trim();
  const parts = [{ text: `injury ${o.injury}% (−${o.damage}); ${o.hours} h${fx ? "; " + fx : ""}` }];
  if (o.requires) parts.push({ text: ` [needs ${o.requires}]`, bold: true, color: "1F5E8C" });
  if (o.flag) parts.push({ text: ` [sets ${o.flag}]`, bold: true, color: "2E7D32" });

  return parts;
}
function sceneTable(s) {
  return T(null, ["Opt", "Choice", "Rating", "Looks", "Effects", "Why it plays out"],
    s.options.map((o) => [o.letter, o.text,
      { text: RWORD[o.rating], bold: true, color: RCOL[o.rating] }, o.looks ? o.looks.toUpperCase() : "", effects(o), o.why]),
    [0.4, 2.3, 0.6, 0.6, 2.2, 2.3], 16);
}
let ch = 5;
for (const r of D.routes) {
  const st = D.stops[r.code];
  add(H1(`${ch}. ${r.code}: ${r.name} (${r.start} → ${r.end}, ${fmt(st[5].miles)} road miles)`), P(r.premise),
    T(null, ["Story piece", "Who / what"], [["Day 1 helper (a stranger; does not travel with you)", r.companion], ["Rival (strangers)", r.rival],
      ...Object.entries(r.flags).map(([f, d]) => [`Flag ${f}`, d])], [1.2, 5]));
  ch += 1;
  add(H2("Main story"));
  for (const s of r.main) {
    add(H3(`${s.id} · Day ${s.day} ${s.time} · ${s.title}`));
    const w = stopLabel(r, s); if (w) add(P(w, { size: 17, color: "555555" }));
    add(P(s.text, { italics: true }), sceneTable(s));
  }
  add(H2("Detours (from a risky roll)"));
  for (const s of r.detours) { add(H3(`${s.id} · ${s.title} (Days ${s.day[0]}–${s.day[1]})`), P(s.text, { italics: true }), sceneTable(s)); }
  add(H2("Callbacks (from early choices)"));
  for (const s of r.callbacks) { add(H3(`${s.id} · ${s.title} (after flag ${s.trigger}, ${s.delay} main scene${s.delay > 1 ? "s" : ""} later)`), P(s.text, { italics: true }), sceneTable(s)); }
}

// ================================================================ placement summary
const rows = [];
for (const r of D.routes) for (const kind of ["main", "detours", "callbacks"]) for (const s of r[kind]) for (const o of s.options)
  if (o.minigame) rows.push([r.code, s.id, o.letter, { text: RWORD[o.rating], color: RCOL[o.rating], bold: true }, o.minigame[0], o.minigame[1]]);
const count = {}; rows.forEach((x) => (count[x[4]] = (count[x[4]] || 0) + 1));
add(H1("12. Story moments that pick the next mini game"),
  P(`These ${rows.length} options are story moments for a particular game. The player is never told. If they pick one, the next dice-roll mini game (after the player's next pair of answers) is that game, if it hasn't been played yet; otherwise the game is drawn at random. Either way, the roll of the dice sets the difficulty.`),
  T("Story moments by game", ["Game", "Story moments"], Object.entries(count).sort((a, b) => b[1] - a[1]).map(([g, n]) => [g, String(n)]), [3, 1]),
  T("Every story moment", ["Route", "Scene", "Option", "Rating", "Next mini game", "The story moment (5-day twist)"], rows, [0.6, 0.9, 0.5, 0.6, 1.4, 4]));

// ================================================================ continuity
add(H1("13. Story continuity notes"),
  P("Every scratch, cut or bite in a scene is shown happening first, so nothing refers to an injury the player never saw."),
  T("Where each wound is set up", ["Route", "Wound", "Set up in", "Referred to in"], [
    ["NYC", "A freight worker's gashed hand", "NYC5-CB1: shown in the same scene", "NYC5-CB1"],
    ["NYC", "The trucker's bite", "NYC5-03N: shown in the same scene", "NYC5-03N"],
    ["BOS", "Scratch on your neck", "BOS5-02N: a hand rakes your neck in the crush at the Bristol speedway gate", "BOS5-CB1 (you check it with the paramedic's bag; plays after 02N)"],
    ["BOS", "The girl's cut leg", "BOS5-03M: shown in the same scene", "BOS5-03M"],
    ["PIT", "The man's cut forearm", "PIT5-03N: you watch him climb through a broken window", "PIT5-03N"],
    ["SLC", "The volunteer's dog bite", "SLC5-03M: shown in the same scene (the dog is barking in his truck)", "SLC5-03M"],
    ["SLC", "Your white fingertips", "Cold exposure on the Wyoming and Nebraska days (21.9–25.9°F)", "SLC5-CB1"],
    ["JAC", "The woman's gash", "JAC5-03M: from a car crash that morning, shown in the scene", "JAC5-03M"],
    ["SEA", "The hiker's split scalp", "SEA5-03M: he fell on the ice that morning, shown in the scene", "SEA5-03M"],
    ["AUS", "The cut on your hand", "AUS5-01M: you slice it on the hood latch of the nurse's car", "AUS5-CB1 (you check it with her ER kit)"],
    ["AUS", "The student's cut arm", "AUS5-03M: from the RV windshield, shown in the scene", "AUS5-03M"],
    ["All", "Gate screening", "Every gate screens everyone; no gate option assumes you're hiding a bite", "Day 5 Night gates"],
  ], [0.6, 1.6, 3, 2]));

const doc = new Document({
  creator: "Zombie Escape team", title: "Zombie Escape 5-Day Mode Scenarios",
  styles: { default: { document: { run: { font: "Arial", size: 20 } } },
    paragraphStyles: [
      { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true, run: { font: "Arial", size: 32, bold: true, color: "1F2F3D" }, paragraph: { spacing: { before: 120, after: 140 }, keepNext: true, outlineLevel: 0 } },
      { id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true, run: { font: "Arial", size: 26, bold: true, color: "C25E00" }, paragraph: { spacing: { before: 200, after: 80 }, keepNext: true, outlineLevel: 1 } },
      { id: "Heading3", name: "Heading 3", basedOn: "Normal", next: "Normal", quickFormat: true, run: { font: "Arial", size: 21, bold: true, color: "1F2F3D" }, paragraph: { spacing: { before: 160, after: 60 }, keepNext: true, outlineLevel: 2 } },
    ] },
  sections: [{ properties: { page: { size: { width: 12240, height: 15840, orientation: PageOrientation.LANDSCAPE }, margin: { top: 1080, bottom: 1080, left: 1080, right: 1080 } } },
    footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: "Zombie Escape 5-day scenarios · page ", size: 16, color: "666666" }), new TextRun({ children: [PageNumber.CURRENT], size: 16, color: "666666" })] })] }) },
    children: kids }],
});
Packer.toBuffer(doc).then((b) => { fs.writeFileSync(process.argv[2], b); console.log("ok", tno, "titled tables"); });
