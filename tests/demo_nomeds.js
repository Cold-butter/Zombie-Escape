// v15: with the player demo's no-medicine rule on, even a player who always picks the medical choice never ends up with medicine.
global.window = globalThis;
require(require("path").join(__dirname, "..", "web", "data.js"));
const B = window.GAME_DATA, Z = require(require("path").join(__dirname, "..", "web", "sim.js"));
const MED_TEXT = /medic|first-aid|pharmacy|hospital|medkit|supply boxes/i;
const pol = (g, s, opts) => (opts.find((o) => MED_TEXT.test(o.text)) || opts[Math.floor(g.rng.get("pol").random() * opts.length)]).letter;
(async () => {
  const out = { on: 0, off: 0, runs: 0 };
  for (const c of B.content.cities) for (let seed = 1; seed <= 12; seed++) for (const on of [true, false]) {
    const g = new Z.Game(B, c.code, seed, null, 7); g.noMeds = on; g.banGames = ["Backpack Packing", "Pick the Lock"];
    await g.run(Object.assign(Z.simUI(pol), { minigame() { return null; } }));
    const has = g.flags.some((f) => B.cure_flags.includes(f) || /^MED/.test(f)) || g.items.includes("medkit");
    if (has) out[on ? "on" : "off"] += 1; out.runs += 1;
  }
  console.log(JSON.stringify(out));
})();
