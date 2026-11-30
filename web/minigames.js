// Zombie Escape - all 18 mini games, drawn with smooth vector graphics (no ASCII, no glitch effects).
// 10 arcade games (the dice roll's classic pool) + 8 action games (reflex, puzzle, resource), each action game
// with a 5-day twist. Every game reads time from a pause-aware clock (K.now) and ignores keys while paused.
// Each game returns { win, bonus, note }. The engine turns a loss into health, time, an item or NOISE.
(function () {
  "use strict";
  window.ZE_GAMES = function (H) {
    const { el, esc, K, sfx } = H;
    const C = { bg: "#0f1418", panel: "#182027", line: "#2a3540", ink: "#eef2f4", muted: "#93a1ad", red: "#ff5b4f", ice: "#7cc4ff", sand: "#e8c27a", safe: "#4fd1a1", violet: "#b49cff" };
    const rnd = (a, b) => a + Math.random() * (b - a), rint = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v)), lerp = (a, b, t) => a + (b - a) * t;
    const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const ease = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);

    // ---------------------------------------------------------------- drawing kit
    function stage(area, w, h) {
      const wrap = el("div", "mg-stage"); const c = document.createElement("canvas");
      const dpr = Math.min(2, window.devicePixelRatio || 1); c.width = w * dpr; c.height = h * dpr; c.style.aspectRatio = `${w} / ${h}`;
      const x = c.getContext("2d"); x.scale(dpr, dpr); wrap.appendChild(c); area.appendChild(wrap);
      return { c, x, w, h };
    }
    function rr(x, X, Y, W, Hh, r) { r = Math.min(r, W / 2, Hh / 2); x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + W, Y, X + W, Y + Hh, r); x.arcTo(X + W, Y + Hh, X, Y + Hh, r); x.arcTo(X, Y + Hh, X, Y, r); x.arcTo(X, Y, X + W, Y, r); x.closePath(); }
    function fillRR(x, X, Y, W, Hh, r, fill) { rr(x, X, Y, W, Hh, r); x.fillStyle = fill; x.fill(); }
    function txt(x, s, X, Y, o = {}) { x.fillStyle = o.color || C.ink; x.font = `${o.weight || 600} ${o.size || 16}px ${o.font || "Inter, system-ui, sans-serif"}`; x.textAlign = o.align || "center"; x.textBaseline = "middle"; x.fillText(s, X, Y); }
    function bg(s) { const g = s.x.createLinearGradient(0, 0, 0, s.h); g.addColorStop(0, "#141b21"); g.addColorStop(1, "#0c1115"); s.x.fillStyle = g; s.x.fillRect(0, 0, s.w, s.h); }
    function glowDot(x, X, Y, r, color, blur = 14) { x.save(); x.shadowColor = color; x.shadowBlur = blur; x.fillStyle = color; x.beginPath(); x.arc(X, Y, r, 0, Math.PI * 2); x.fill(); x.restore(); }
    function figure(x, X, Y, s, color, t = 0) {   // a simple person/infected silhouette
      x.save(); x.translate(X, Y); x.rotate(Math.sin(t * 6) * 0.05);
      x.fillStyle = color; x.beginPath(); x.arc(0, -s * 0.9, s * 0.32, 0, Math.PI * 2); x.fill();
      rr(x, -s * 0.32, -s * 0.55, s * 0.64, s * 0.95, s * 0.28); x.fill(); x.restore();
    }
    // HUD row (DOM): labelled bars that stay sharp
    // v12: small item drawings used by several games (canvas), plus SVG icons for the backpack cards
    function item(x, kind, X, Y, k = 1) {
      x.save(); x.translate(X, Y); x.scale(k, k); x.lineJoin = "round";
      const can = (body, top) => { fillRR(x, -11, -14, 22, 28, 4, body); fillRR(x, -11, -14, 22, 5, 3, top); fillRR(x, -11, -3, 22, 8, 0, "rgba(255,255,255,.22)"); };
      if (kind === "can") can("#c9a46a", "#e2c48e");
      else if (kind === "dentcan") { can("#b59460", "#d6b27a"); x.fillStyle = "#6e5532"; x.beginPath(); x.moveTo(11, -6); x.lineTo(3, -1); x.lineTo(11, 5); x.fill(); }
      else if (kind === "bulgecan") { x.fillStyle = "#b59460"; x.beginPath(); x.ellipse(0, 0, 15, 15, 0, 0, Math.PI * 2); x.fill(); fillRR(x, -9, -16, 18, 5, 3, "#d6b27a"); }
      else if (kind === "bottle") { fillRR(x, -8, -10, 16, 26, 5, "rgba(124,196,255,.85)"); fillRR(x, -4, -17, 8, 8, 2, "#2f6ea0"); fillRR(x, -8, 0, 16, 6, 0, "#e8f4ff"); }
      else if (kind === "jug" || kind === "cloudy") { fillRR(x, -12, -10, 24, 26, 6, kind === "cloudy" ? "#9a9a7a" : "rgba(124,196,255,.9)"); fillRR(x, -4, -17, 8, 8, 2, "#cfd8df"); x.strokeStyle = "#cfd8df"; x.lineWidth = 3; x.beginPath(); x.arc(8, -4, 6, -1.2, 1.2); x.stroke(); }
      else if (kind === "kit") { fillRR(x, -14, -11, 28, 22, 4, "#eef2f4"); fillRR(x, -3, -8, 6, 16, 1, "#e3261b"); fillRR(x, -8, -3, 16, 6, 1, "#e3261b"); }
      else if (kind === "carton") { fillRR(x, -9, -12, 18, 26, 2, "#eef2f4"); x.fillStyle = "#cfd8df"; x.beginPath(); x.moveTo(-9, -12); x.lineTo(0, -20); x.lineTo(9, -12); x.fill(); fillRR(x, -9, -2, 18, 6, 0, "#7cc4ff"); }
      else if (kind === "bar") { fillRR(x, -16, -6, 32, 12, 3, "#c8a24a"); fillRR(x, -8, -6, 16, 12, 0, "#7a4f2a"); }
      else if (kind === "bread") { fillRR(x, -15, -9, 30, 18, 8, "#c9945a"); [[-6, -2], [5, 3], [8, -4]].forEach(([a, b]) => { x.fillStyle = "#5f8f3a"; x.beginPath(); x.arc(a, b, 3.5, 0, Math.PI * 2); x.fill(); }); }
      else if (kind === "jar") { fillRR(x, -10, -10, 20, 24, 5, "#b9773e"); fillRR(x, -11, -15, 22, 6, 2, "#e3261b"); }
      else if (kind === "puddle") { x.fillStyle = "#6b6a45"; x.beginPath(); x.ellipse(0, 6, 17, 7, 0, 0, Math.PI * 2); x.fill(); x.fillStyle = "#8d8b5a"; x.beginPath(); x.ellipse(-4, 4, 6, 2, 0, 0, Math.PI * 2); x.fill(); }
      else if (kind === "box") { fillRR(x, -13, -11, 26, 22, 2, "#d9b46a"); fillRR(x, -13, -3, 26, 6, 0, "#e3261b"); }
      else if (kind === "chicken") { x.fillStyle = "#e9b9a4"; x.beginPath(); x.ellipse(0, 2, 15, 11, 0, 0, Math.PI * 2); x.fill(); fillRR(x, 10, -6, 9, 4, 2, "#f1e3d6"); [[-4, 0], [4, 5]].forEach(([a, b]) => { x.fillStyle = "#9fb36a"; x.beginPath(); x.arc(a, b, 2.5, 0, Math.PI * 2); x.fill(); }); }
      x.restore();
    }
    const ICON = {   // SVG icons for the backpack
      "Medkit": '<rect x="5" y="10" width="30" height="22" rx="4" fill="#eef2f4"/><rect x="17" y="13" width="6" height="16" fill="#e3261b"/><rect x="12" y="18" width="16" height="6" fill="#e3261b"/><rect x="15" y="6" width="10" height="5" rx="2" fill="none" stroke="#cfd8df" stroke-width="2"/>',
      "Fuel can": '<path d="M9 12 L16 6 H31 V34 H9 Z" fill="#e3261b"/><rect x="20" y="3" width="8" height="5" rx="1" fill="#cfd8df"/><path d="M13 16 L27 30 M27 16 L13 30" stroke="#a51b13" stroke-width="2"/>',
      "Water jug": '<rect x="8" y="11" width="22" height="24" rx="6" fill="#7cc4ff"/><rect x="15" y="4" width="8" height="8" rx="2" fill="#cfd8df"/><path d="M30 15 a6 6 0 0 1 0 12" fill="none" stroke="#cfd8df" stroke-width="3"/><rect x="8" y="21" width="22" height="4" fill="#e8f4ff"/>',
      "Crowbar": '<path d="M9 33 L29 9 q4-4 7 0" fill="none" stroke="#93a1ad" stroke-width="4" stroke-linecap="round"/>',
      "Canned food": '<rect x="10" y="8" width="20" height="26" rx="4" fill="#c9a46a"/><rect x="10" y="8" width="20" height="5" rx="3" fill="#e2c48e"/><rect x="10" y="18" width="20" height="8" fill="#e8f4ff" opacity=".5"/>',
      "Bandages": '<rect x="6" y="12" width="28" height="20" rx="3" fill="#e9d9bf"/><circle cx="20" cy="22" r="6" fill="#fff"/><circle cx="20" cy="22" r="2" fill="#cfd8df"/><rect x="6" y="12" width="28" height="4" fill="#d1bd99"/>',
      "Energy bars": '<rect x="4" y="15" width="32" height="11" rx="3" fill="#c8a24a"/><rect x="13" y="15" width="14" height="11" fill="#7a4f2a"/><path d="M4 15 l-2 2 l2 2 l-2 2 l2 2 M36 15 l2 2 l-2 2 l2 2 l-2 2" stroke="#c8a24a" fill="none"/>',
      "Batteries": '<rect x="7" y="13" width="24" height="14" rx="3" fill="#2f3a4a" stroke="#e8c27a" stroke-width="2"/><rect x="31" y="17" width="4" height="6" fill="#e8c27a"/><rect x="9" y="15" width="10" height="10" fill="#4fd1a1"/>',
    };
    const icon = (name) => ICON[name] ? `<svg class="bp-ico" viewBox="0 0 40 40" aria-hidden="true">${ICON[name]}</svg>` : "";
    function hud(area, items) {
      const row = el("div", "mg-hud"); const refs = {};
      items.forEach(([k, label]) => { const b = el("div", "mg-meter", `<span>${label}</span><i><b></b></i><em></em>`); row.appendChild(b); refs[k] = { bar: b.querySelector("b"), val: b.querySelector("em"), box: b }; });
      area.appendChild(row);
      return { set(k, frac, val, tone) { const r = refs[k]; r.bar.style.width = clamp(frac, 0, 1) * 100 + "%"; r.val.textContent = val; r.box.dataset.tone = tone || ""; } };
    }
    function note(area, text) { const n = el("div", "mg-note", text || ""); area.appendChild(n); return (t, tone) => { n.textContent = t; n.dataset.tone = tone || ""; }; }
    function buttons(area, labels, cls = "btn ghost") { const row = el("div", "mg-row"); const bs = labels.map((l) => { const b = el("button", cls, l); row.appendChild(b); return b; }); area.appendChild(row); return bs; }
    // frame loop on the pause-aware clock; resolve by calling end(result)
    function run(update, draw) {
      return new Promise((resolve) => {
        let last = K.now(), done = false; const myGen = H.gen ? H.gen() : 0;
        const end = (r) => { if (!done) { done = true; H.setKey(null); H.setKeyUp(null); resolve(r); } };
        (function f() {
          if (done) return;
          if (H.gen && H.gen() !== myGen) { done = true; return; }   // run abandoned from the pause menu
          const now = K.now(), dt = K.paused() ? 0 : Math.min(0.05, (now - last) / 1000); last = now;
          if (!K.paused()) update(dt, now / 1000, end);
          draw(now / 1000);
          if (!done) requestAnimationFrame(f);
        })();
      });
    }
    const press = (e) => e.key === " " || e.key === "Enter";
    const keys = (fn) => H.setKey((e) => (K.paused() ? undefined : fn(e)));

    // ================================================================ ARCADE GAMES (classic pool)
    const A = {};
    A["Lock the Door"] = async (area, tier) => {
      const sp = { EASY: 0.55, NORMAL: 0.8, HARD: 1.1 }[tier], zone = { EASY: 0.22, NORMAL: 0.16, HARD: 0.11 }[tier];
      const s = stage(area, 640, 240), say = note(area, "Press SPACE or LOCK when the bolt is inside the glowing zone.");
      const [btn] = buttons(area, ["LOCK"], "btn");
      let pos = 0, dir = 1, locks = 0, misses = 0, zc = 0.5, flash = 0, flashCol = C.safe, round = 1;
      const hit = () => {
        if (Math.abs(pos - zc) <= zone / 2) { locks++; flash = 0.4; flashCol = C.safe; sfx("lock"); say(`Locked! ${locks} of 2.`, "good"); zc = rnd(0.25, 0.75); }
        else { misses++; flash = 0.4; flashCol = C.red; sfx("bad"); say(`Missed! ${misses} of 2 misses.`, "bad"); }
        round++;
      };
      btn.onclick = () => !K.paused() && hit(); keys((e) => { if (press(e)) { hit(); return true; } });
      return run((dt, t, end) => {
        pos += dir * sp * dt; if (pos > 1) { pos = 1; dir = -1; } if (pos < 0) { pos = 0; dir = 1; }
        flash = Math.max(0, flash - dt);
        if (locks >= 2) end({ win: true, note: "The door is bolted." }); else if (misses >= 2) end({ win: false, note: "The door gave way." });
      }, (t) => {
        bg(s); const x = s.x, X0 = 80, W = 480, Y = 120;
        const sh = locks < 2 ? Math.sin(t * 38) * (1.2 + misses * 1.6) : 0;   // v12: the door shakes harder after each miss
        x.save(); x.translate(sh, 0);
        fillRR(x, 236, 6, 168, 92, 6, "#2a1f17"); fillRR(x, 244, 10, 152, 80, 4, "#5a4230");
        [[254, 16], [324, 16], [254, 52], [324, 52]].forEach(([a, b]) => fillRR(x, a, b, 62, 30, 3, "#4d3828"));
        glowDot(x, 384, 52, 4, "#c9a46a", 0);
        for (let i = 0; i < 2; i++) { const slid = i < locks; fillRR(x, slid ? 392 : 374, 24 + i * 40, 22, 9, 3, slid ? C.safe : "#93a1ad"); }
        x.restore();
        x.fillStyle = "#05080a"; x.fillRect(244, 90, 152, 7);
        if (locks < 2) for (let i = 0; i < 2; i++) { const fx = 256 + ((t * 26 + i * 70) % 128); x.fillStyle = "rgba(120,20,20,.75)"; x.beginPath(); x.ellipse(fx, 94, 11, 3, 0, 0, Math.PI * 2); x.fill(); }
        fillRR(x, X0, Y - 14, W, 28, 14, "#1d2830");
        x.save(); x.shadowColor = C.safe; x.shadowBlur = 18; fillRR(x, X0 + W * (zc - zone / 2), Y - 14, W * zone, 28, 14, "rgba(79,209,161,.55)"); x.restore();
        fillRR(x, X0 + W * pos - 9, Y - 24, 18, 48, 9, flash > 0 ? flashCol : C.ink);
        for (let i = 0; i < 2; i++) { glowDot(x, 290 + i * 60, 190, 9, i < locks ? C.safe : "#2a3540", i < locks ? 12 : 0); }
        txt(x, `misses ${misses}/2`, 320, 222, { color: C.muted, size: 13, weight: 500 });
      });
    };

    A["Escape the Horde"] = async (area, tier) => {
      // Bigger lot (15 × 9) and slower infected: they step on every other move of yours (HARD: 2 of every 3).
      const COLS = 15, ROWS = 9, nz = { EASY: 2, NORMAL: 3, HARD: 4 }[tier], zEvery = { EASY: 2, NORMAL: 2, HARD: 1.5 }[tier];
      const s = stage(area, 660, 396), cell = 44, ox = (660 - COLS * cell) / 2, oy = 0;
      const say = note(area, "Reach the green EXIT. The infected move slower than you.");
      const pad = el("div", "mg-pad", `<button data-d="0,-1" aria-label="up">▲</button><button data-d="-1,0" aria-label="left">◀</button><button data-d="1,0" aria-label="right">▶</button><button data-d="0,1" aria-label="down">▼</button>`); area.appendChild(pad);
      const cars = new Set(); while (cars.size < 22) { const c = rint(1, COLS - 2) + "," + rint(0, ROWS - 1); if (c !== "1,4" && c !== "0,4") cars.add(c); }
      const P = { x: 0, y: 4, dx: 0, dy: 4 }, exit = { x: COLS - 1, y: rint(0, ROWS - 1) };
      cars.delete(`${exit.x},${exit.y}`);
      const reach = () => { const seen = new Set(["0,4"]), q = [[0, 4]]; while (q.length) { const [a0, b0] = q.shift(); if (a0 === exit.x && b0 === exit.y) return true; for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k2 = `${a0 + u},${b0 + v}`; if (a0 + u >= 0 && b0 + v >= 0 && a0 + u < COLS && b0 + v < ROWS && !cars.has(k2) && !seen.has(k2)) { seen.add(k2); q.push([a0 + u, b0 + v]); } } } return false; };
      while (!reach()) cars.delete([...cars][rint(0, cars.size - 1)]);
      const limit = { EASY: 45, NORMAL: 38, HARD: 32 }[tier], hb = hud(area, [["time", "Before they surround you"]]); let tt = 0;
      const Z = []; while (Z.length < nz) { const z = { x: rint(7, COLS - 1), y: rint(0, ROWS - 1) }; if (!cars.has(`${z.x},${z.y}`) && !(z.x === exit.x && z.y === exit.y)) Z.push(Object.assign(z, { dx: z.x, dy: z.y })); }
      let state = null, steps = 0, zAcc = 0;
      const free = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS && !cars.has(`${x},${y}`);
      const move = (mx, my) => {
        if (state) return;
        const nx = P.x + mx, ny = P.y + my; if (!free(nx, ny)) { sfx("bump"); return; }
        P.x = nx; P.y = ny; sfx("step");
        if (P.x === exit.x && P.y === exit.y) { state = { win: true, note: "You made it out." }; sfx("good"); return; }
        if (Z.some((z) => z.x === P.x && z.y === P.y)) { state = { win: false, note: "You walked into them." }; sfx("bad"); return; }
        steps++; zAcc += 1 / zEvery; if (zAcc < 1 - 1e-9) return; zAcc -= 1;   // the infected only move on some of your steps
        Z.forEach((z, i) => { if (tier === "EASY" && i % 2 === 1 && Math.random() < 0.4) return;
          const opts = [[Math.sign(P.x - z.x), 0], [0, Math.sign(P.y - z.y)]].filter(([a, b]) => (a || b) && free(z.x + a, z.y + b));
          if (opts.length) { const [a, b] = opts[Math.abs(P.x - z.x) >= Math.abs(P.y - z.y) ? 0 : opts.length - 1]; z.x += a; z.y += b; } });
        if (Z.some((z) => z.x === P.x && z.y === P.y)) { state = { win: false, note: "They caught you." }; sfx("bad"); }
      };
      pad.querySelectorAll("button").forEach((b) => (b.onclick = () => { if (!K.paused()) { const [a, c] = b.dataset.d.split(",").map(Number); move(a, c); } }));
      keys((e) => { const m = { ArrowUp: [0, -1], w: [0, -1], W: [0, -1], ArrowDown: [0, 1], s: [0, 1], S: [0, 1], ArrowLeft: [-1, 0], a: [-1, 0], A: [-1, 0], ArrowRight: [1, 0], d: [1, 0], D: [1, 0] }[e.key]; if (m) { move(...m); return true; } });
      let hold = 0;
      return run((dt, t, end) => {
        [P, ...Z].forEach((o) => { o.dx = lerp(o.dx, o.x, Math.min(1, dt * 14)); o.dy = lerp(o.dy, o.y, Math.min(1, dt * 14)); });
        if (!state) { tt += dt; hb.set("time", 1 - tt / limit, `${Math.max(0, limit - tt).toFixed(0)} s`, tt / limit > 0.7 ? "bad" : ""); if (tt > limit) { state = { win: false, note: "The horde surrounded the lot." }; sfx("lose"); } }
        if (state) { hold += dt; if (hold > 0.5) end(state); }
      }, (t) => {
        bg(s); const x = s.x;
        for (let i = 0; i < COLS; i++) for (let j = 0; j < ROWS; j++) fillRR(x, ox + i * cell + 3, oy + j * cell + 3, cell - 6, cell - 6, 10, (i + j) % 2 ? "#151d23" : "#18212a");
        x.save(); x.shadowColor = C.safe; x.shadowBlur = 20; fillRR(x, ox + exit.x * cell + 6, oy + exit.y * cell + 6, cell - 12, cell - 12, 12, "rgba(79,209,161,.35)"); x.restore();
        txt(x, "EXIT", ox + exit.x * cell + cell / 2, oy + exit.y * cell + cell / 2, { color: C.safe, size: 11, weight: 800 });
        cars.forEach((k) => { const [i, j] = k.split(",").map(Number); fillRR(x, ox + i * cell + 5, oy + j * cell + 9, cell - 10, cell - 18, 7, "#34424f"); fillRR(x, ox + i * cell + 11, oy + j * cell + 13, cell - 22, cell - 26, 4, "#4b5d6c"); });
        Z.forEach((z) => figure(x, ox + z.dx * cell + cell / 2, oy + z.dy * cell + cell / 2 + 10, 19, C.red, t));
        const px = ox + P.dx * cell + cell / 2, py = oy + P.dy * cell + cell / 2;   // v12: dark lot, your flashlight lights the way
        const fg = x.createRadialGradient(px, py, 70, px, py, 320); fg.addColorStop(0, "rgba(0,0,0,0)"); fg.addColorStop(1, "rgba(0,0,0,.5)"); x.fillStyle = fg; x.fillRect(0, 0, s.w, s.h);
        x.save(); x.shadowColor = C.safe; x.shadowBlur = 24 + Math.sin(t * 4) * 8; txt(x, "EXIT", ox + exit.x * cell + cell / 2, oy + exit.y * cell + cell / 2, { color: C.safe, size: 12, weight: 900 }); x.restore();
        glowDot(x, px, py, 10, C.ice, 16);
      });
    };

    A["Dodge the Wrecks"] = async (area, tier) => {
      const dur = { EASY: 16, NORMAL: 20, HARD: 24 }[tier], speed = { EASY: 260, NORMAL: 330, HARD: 410 }[tier], gap = { EASY: 0.85, NORMAL: 0.65, HARD: 0.5 }[tier];
      const s = stage(area, 480, 520), lanes = [120, 240, 360];
      const say = note(area, "LEFT / RIGHT (or A / D, or the buttons) to change lanes. Blue bottles are a bonus.");
      const [bl, br] = buttons(area, ["◀ Left", "Right ▶"]);
      let lane = 1, lx = lanes[1], obs = [], spawn = 0.6, tt = 0, bottles = 0, off = 0, state = null;
      const go = (d) => { if (!state) { lane = clamp(lane + d, 0, 2); sfx("tick"); } };
      bl.onclick = () => !K.paused() && go(-1); br.onclick = () => !K.paused() && go(1);
      keys((e) => { if (["ArrowLeft", "a", "A"].includes(e.key)) { go(-1); return true; } if (["ArrowRight", "d", "D"].includes(e.key)) { go(1); return true; } });
      let hold = 0;
      return run((dt, t, end) => {
        if (state) { hold += dt; if (hold > 0.6) end(state); return; }
        tt += dt; off = (off + speed * dt) % 80; lx = lerp(lx, lanes[lane], Math.min(1, dt * 16));
        spawn -= dt;
        if (spawn <= 0) { spawn = gap * rnd(0.8, 1.3); const l = rint(0, 2), kind = Math.random() < 0.18 ? "water" : Math.random() < 0.5 ? "zombie" : "wreck"; obs.push({ l, y: -40, kind }); }
        obs.forEach((o) => (o.y += speed * dt));
        for (const o of obs) if (!o.gone && Math.abs(o.y - 440) < 34 && Math.abs(lanes[o.l] - lx) < 40) {
          if (o.kind === "water") { o.gone = true; bottles++; sfx("good"); say(`Water bottle! (${bottles})`, "good"); }
          else { state = { win: false, note: "You hit a " + (o.kind === "zombie" ? "zombie." : "wreck."), bonus: { water: bottles * 2 } }; sfx("crash"); }
        }
        obs = obs.filter((o) => o.y < 560 && !o.gone);
        if (tt >= dur && !state) { state = { win: true, note: `You cleared the road${bottles ? ` with ${bottles} bottle${bottles > 1 ? "s" : ""}` : ""}.`, bonus: { water: bottles * 2 } }; sfx("win"); }
      }, (t) => {
        const x = s.x; bg(s); fillRR(x, 60, -10, 360, 540, 0, "#1b232b");
        x.strokeStyle = "rgba(238,242,244,.25)"; x.lineWidth = 4; x.setLineDash([30, 50]); x.lineDashOffset = -off;
        [180, 300].forEach((X) => { x.beginPath(); x.moveTo(X, 0); x.lineTo(X, 520); x.stroke(); }); x.setLineDash([]);
        obs.forEach((o) => { const X = lanes[o.l];
          if (o.kind === "wreck") { fillRR(x, X - 34, o.y - 28, 68, 56, 12, "#465665"); fillRR(x, X - 24, o.y - 16, 48, 22, 6, "#2a3540"); }
          else if (o.kind === "zombie") figure(x, X, o.y + 18, 34, C.red, t);
          else { glowDot(x, X, o.y, 12, C.ice, 16); } });
        fillRR(x, lx - 28, 412, 56, 64, 14, C.ink); fillRR(x, lx - 20, 422, 40, 20, 6, "#2a3540");
        glowDot(x, lx - 16, 474, 4, C.sand, 10); glowDot(x, lx + 16, 474, 4, C.sand, 10);
        x.fillStyle = "rgba(255,255,255,.75)"; for (let i = 0; i < 46; i++) { const sx = (i * 53 + t * 30 * (i % 3 + 1)) % 480, sy = (i * 97 + t * 200 * (1 + i % 2)) % 520; x.fillRect(sx, sy, 2.5, 2.5); }   // v12: snow
        const wp = (Math.sin(t * 2.4) + 1) / 2, wa = -2.3 + wp * 1.9; x.strokeStyle = "rgba(20,24,28,.6)"; x.lineWidth = 5; x.lineCap = "round"; x.beginPath(); x.moveTo(120, 530); x.lineTo(120 + Math.cos(wa) * 330, 530 + Math.sin(wa) * 330); x.stroke();
        x.strokeStyle = "rgba(230,240,248,.55)"; x.lineWidth = 1.5; x.beginPath(); x.moveTo(468, 70); x.lineTo(430, 92); x.lineTo(404, 88); x.moveTo(430, 92); x.lineTo(422, 126); x.moveTo(430, 92); x.lineTo(470, 120); x.stroke();
        x.strokeStyle = "#0a0e11"; x.lineWidth = 20; rr(x, 0, 0, 480, 520, 46); x.stroke();
        fillRR(x, 70, 12, 340, 8, 4, "#2a3540"); fillRR(x, 70, 12, 340 * clamp(tt / dur, 0, 1), 8, 4, C.safe);
      });
    };

    A["Barricade the Door"] = async (area, tier) => {
      const WORDS = ["NAIL", "BOARD", "BRACE", "HAMMER", "PLANK", "BOLT", "WEDGE", "SCREW", "BEAM", "LOCK", "CHAIN", "BAR"];
      const allow = { EASY: 2, NORMAL: 1, HARD: 0 }[tier], fall = { EASY: 45, NORMAL: 60, HARD: 78 }[tier];
      const s = stage(area, 640, 320);
      const inp = el("input", "mg-input"); inp.setAttribute("aria-label", "Type the falling word"); inp.autocomplete = "off"; inp.spellcheck = false; area.appendChild(inp);
      const say = note(area, "Type a falling word to nail it. It nails itself the moment it's spelled right.");
      setTimeout(() => inp.focus({ preventScroll: true }), 50);
      const pool = shuffle(WORDS); let words = [], next = 0, nailed = 0, reached = 0, spawn = 0, state = null, hold = 0;
      inp.addEventListener("input", () => { if (K.paused() || state) return; const v = inp.value.toUpperCase().trim(); const w = words.find((q) => q.w === v && !q.done); if (w) { w.done = true; nailed++; inp.value = ""; sfx("lock"); say(`Nailed ${nailed} of 6.`, "good"); } else sfx("type"); });
      inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); inp.value = ""; } });
      return run((dt, t, end) => {
        if (state) { hold += dt; if (hold > 0.6) { inp.disabled = true; end(state); } return; }
        spawn -= dt; if (spawn <= 0 && next < 10) { spawn = { EASY: 2.6, NORMAL: 2.1, HARD: 1.7 }[tier]; words.push({ w: pool[next++ % pool.length], x: rnd(110, 530), y: 20, done: false }); }
        words.forEach((w) => { if (!w.done) w.y += fall * dt; if (!w.done && w.y > 270 && !w.hit) { w.hit = true; reached++; sfx("thump"); say(`One reached the door (${reached} of ${allow} allowed).`, "bad"); } });
        words = words.filter((w) => !w.done && !w.hit);
        if (nailed >= 6) { state = { win: true, note: "The door is boarded up." }; sfx("win"); }
        else if (reached > allow) { state = { win: false, note: "They broke through the boards." }; sfx("lose"); }
      }, (t) => {
        const x = s.x; bg(s);
        fillRR(x, 170, 226, 300, 94, 4, "#2a1f17"); fillRR(x, 180, 232, 280, 90, 3, "#4a3626");   // v12: the doorway
        words.forEach((w) => { if (w.y > 196) { const hx = clamp(w.x, 196, 444), up = clamp((w.y - 196) / 74, 0, 1) * 20; for (let f = 0; f < 4; f++) fillRR(x, hx - 12 + f * 7, 236 - up, 5, up + 6, 2, "#7d8c6a"); } });
        for (let i = 0; i < nailed; i++) { x.save(); x.translate(320, 244 + i * 13); x.rotate(i % 2 ? 0.05 : -0.05); fillRR(x, -150, -6, 300, 12, 3, "#8a6a4a"); glowDot(x, -138, 0, 2.5, "#cfd8df", 0); glowDot(x, 138, 0, 2.5, "#cfd8df", 0); x.restore(); }
        words.forEach((w) => { x.font = "800 20px Inter, sans-serif"; const tw = x.measureText(w.w).width + 28; fillRR(x, w.x - tw / 2, w.y - 18, tw, 36, 18, "#24313c"); txt(x, w.w, w.x, w.y, { size: 20, weight: 800, color: C.sand }); });
      });
    };

    A["Safe or Unsafe?"] = async (area, tier) => {
      const ITEMS = [["Sealed bottled water", true, "bottle"], ["Canned beans, no dents", true, "can"], ["Bulging, dented can", false, "bulgecan"], ["Open milk carton", false, "carton"], ["Granola bars in foil", true, "bar"],
        ["Bread with green spots", false, "bread"], ["Unopened peanut butter", true, "jar"], ["Water from a ditch", false, "puddle"], ["Sealed crackers", true, "box"], ["Thawed, warm chicken", false, "chicken"]];
      let fly = null;
      const per = { EASY: 5.5, NORMAL: 4, HARD: 3 }[tier], list = shuffle(ITEMS).slice(0, 5);
      const s = stage(area, 640, 240), say = note(area, "S = safe, U = unsafe (or the buttons). Get 4 of 5 right before each item reaches the end.");
      const [bs, bu] = buttons(area, ["Safe (S)", "Unsafe (U)"]);
      let k = 0, tItem = 0, right = 0, state = null, hold = 0, flash = 0, flashCol = C.safe;
      const answer = (safe) => { if (state || k >= list.length) return; const ok = safe === list[k][1]; fly = { kind: list[k][2], from: lerp(60, 520, tItem / per) + 28, safe, a: 0 }; if (ok) { right++; sfx("good"); } else sfx("bad"); flash = 0.35; flashCol = ok ? C.safe : C.red; say(ok ? "Correct." : `Wrong: that was ${list[k][1] ? "safe" : "unsafe"}.`, ok ? "good" : "bad"); k++; tItem = 0; };
      bs.onclick = () => !K.paused() && answer(true); bu.onclick = () => !K.paused() && answer(false);
      keys((e) => { const q = e.key.toUpperCase(); if (q === "S") { answer(true); return true; } if (q === "U") { answer(false); return true; } });
      return run((dt, t, end) => {
        if (state) { hold += dt; if (hold > 0.6) end(state); return; }
        flash = Math.max(0, flash - dt); tItem += dt; if (fly) { fly.a += dt / 0.5; if (fly.a >= 1) fly = null; }
        if (tItem > per) { sfx("bad"); say("Too slow: it went past.", "bad"); k++; tItem = 0; }
        if (k >= list.length) state = { win: right >= 4, note: `${right} of 5 correct.` };
      }, () => {
        const x = s.x; bg(s); fillRR(x, 30, 150, 580, 18, 9, "#1d2830");
        if (k < list.length) { const px = lerp(60, 520, tItem / per); fillRR(x, px - 10, 70, 250, 70, 16, flash > 0 ? flashCol : "#24313c"); item(x, list[k][2], px + 26, 105, 1.25); txt(x, list[k][0], px + 140, 105, { size: 15, weight: 700 }); }
        fillRR(x, 40, 186, 50, 44, 12, "#3b4a3a"); fillRR(x, 48, 180, 34, 10, 5, "#2c382b"); txt(x, "PACK", 65, 240, { size: 11, color: C.muted, weight: 700 });   // v12: your pack and the trash bin
        fillRR(x, 556, 184, 44, 46, 6, "#3a4450"); fillRR(x, 550, 178, 56, 8, 3, "#4b5763"); txt(x, "TRASH", 578, 240, { size: 11, color: C.muted, weight: 700 });
        if (fly) { const tx = fly.safe ? 65 : 578, fx = lerp(fly.from, tx, fly.a), fy = lerp(105, 200, fly.a) - Math.sin(fly.a * Math.PI) * 40; item(x, fly.kind, fx, fy, 1 - fly.a * 0.4); if (!fly.safe) { x.strokeStyle = C.red; x.lineWidth = 4; x.beginPath(); x.moveTo(fx - 12, fy - 12); x.lineTo(fx + 12, fy + 12); x.moveTo(fx + 12, fy - 12); x.lineTo(fx - 12, fy + 12); x.stroke(); } }
        for (let i = 0; i < 5; i++) glowDot(x, 260 + i * 30, 205, 7, i < k ? C.ice : "#2a3540", 0);
      });
    };

    A["Count the Infected"] = async (area, tier) => {
      const s = stage(area, 640, 300), say = note(area, "Count only the RED figures. White ones are survivors.");
      const inp = el("input", "mg-input"); inp.inputMode = "numeric"; inp.setAttribute("aria-label", "How many infected?"); inp.placeholder = "How many red?"; area.appendChild(inp); inp.disabled = true;
      const [sub] = buttons(area, ["Submit"]);
      const roundCfg = { EASY: [5, 9, 3], NORMAL: [7, 12, 5], HARD: [9, 15, 7] }[tier];
      const binoc = document.createElement("canvas"); binoc.width = 680; binoc.height = 340;   // v12: binocular view (a dark mask with two lens holes)
      { const m = binoc.getContext("2d"); m.fillStyle = "rgba(4,6,8,.94)"; m.fillRect(0, 0, 680, 340); m.globalCompositeOperation = "destination-out"; [235, 445].forEach((cx) => { m.beginPath(); m.arc(cx, 170, 172, 0, Math.PI * 2); m.fill(); }); }
      let round = 0, phase = "watch", tp = 0, crowd = [], nz = 0, wins = 0, state = null, hold = 0;
      const start = () => { nz = rint(roundCfg[0], roundCfg[1]); crowd = []; for (let i = 0; i < nz; i++) crowd.push({ z: true }); for (let i = 0; i < roundCfg[2]; i++) crowd.push({ z: false }); crowd = shuffle(crowd).map((c, i) => Object.assign(c, { x: -40 - (i % 6) * 70 - rnd(0, 40), y: 70 + Math.floor(i / 6) * 60 + rnd(-12, 12), v: rnd(85, 110) })); phase = "watch"; tp = 0; inp.value = ""; inp.disabled = true; };
      const submit = () => {
        if (phase !== "answer" || K.paused()) return; const g = parseInt(inp.value, 10); if (!Number.isFinite(g)) { say("Type a number first.", "bad"); return; }
        const ok = Math.abs(g - nz) <= 2; if (ok) wins++; sfx(ok ? "good" : "bad");
        say(g === nz ? `Good job! Exactly ${nz}.` : ok ? `Close enough: there were ${nz}.` : `There were ${nz}.`, ok ? "good" : "bad");
        round++; if (round >= 2 || !ok) state = { win: wins >= 2, note: `${wins} of 2 counts within 2.` }; else { phase = "pause"; tp = 0; }
      };
      sub.onclick = submit; inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); submit(); } });
      start();
      return run((dt, t, end) => {
        if (state) { hold += dt; if (hold > 1) end(state); return; }
        tp += dt;
        if (phase === "watch") { crowd.forEach((c) => (c.x += c.v * dt * 2.2)); if (crowd.every((c) => c.x > 700)) { phase = "answer"; tp = 0; inp.disabled = false; inp.focus({ preventScroll: true }); say("How many red figures? (15 seconds)"); } }
        else if (phase === "answer" && tp > 15) { state = { win: false, note: "Out of time." }; sfx("bad"); }
        else if (phase === "pause" && tp > 1.2) { start(); say("Round 2: count the red figures."); }
      }, (t) => { const x = s.x; bg(s); fillRR(x, 0, 268, 640, 32, 0, "#161e25"); crowd.forEach((c) => figure(x, c.x, c.y, 30, c.z ? C.red : C.ink, t + c.y)); if (phase === "answer") txt(x, "?", 320, 150, { size: 64, weight: 800, color: C.muted });
        if (phase === "watch") { const wx = Math.sin(t * 2.6) * 4, wy = Math.cos(t * 3.1) * 3; x.drawImage(binoc, wx - 20, wy - 20); x.strokeStyle = "rgba(20,26,30,.9)"; x.lineWidth = 6; [215, 425].forEach((cx) => { x.beginPath(); x.arc(cx + wx, 150 + wy, 172, 0, Math.PI * 2); x.stroke(); }); } });
    };

    A["Flashlight Search"] = async (area, tier) => {
      // Move your light over a dark room to find 3 supplies. Light on an infected shape for too long and it wakes.
      const [secs, wakeAt, nz] = { EASY: [30, 1.6, 1], NORMAL: [24, 1.1, 2], HARD: [18, 0.8, 3] }[tier];
      const s = stage(area, 640, 300), say = note(area, "Move the mouse (or arrow keys) to shine your light. Find 3 supplies. Keep the light off the sleepers.");
      const h = hud(area, [["time", "Time"], ["found", "Found"]]);
      const items = [], Z = [], R = 46, pos = { x: 320, y: 150 }, held = {};
      const free = (X, Y) => items.concat(Z).every((o) => Math.hypot(o.x - X, o.y - Y) > 70);
      while (items.length < 3) { const X = rnd(50, 590), Y = rnd(50, 260); if (free(X, Y)) items.push({ x: X, y: Y, got: 0, done: false, kind: ["can", "jug", "kit"][items.length] }); }
      while (Z.length < nz) { const X = rnd(50, 590), Y = rnd(50, 260); if (free(X, Y)) Z.push({ x: X, y: Y, lit: 0 }); }
      let tt = 0, found = 0, state = null, hold = 0;
      s.c.addEventListener("pointermove", (e) => { const r = s.c.getBoundingClientRect(); pos.x = (e.clientX - r.left) / r.width * 640; pos.y = (e.clientY - r.top) / r.height * 300; });
      s.c.style.cursor = "none"; window.__ZE_PROBE = () => ({ items: items.filter((it) => !it.done).map((it) => [it.x, it.y]), Z: Z.map((z) => [z.x, z.y]), state: !!state });
      H.setKey((e) => { if (K.paused()) return; if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) { held[e.key] = true; return true; } });
      H.setKeyUp((e) => { held[e.key] = false; });
      return run((dt, t, end) => {
        if (state) { hold += dt; if (hold > 0.8) end(state); return; }
        tt += dt; const v = 260 * dt;
        pos.x = clamp(pos.x + ((held.ArrowRight ? v : 0) - (held.ArrowLeft ? v : 0)), 0, 640); pos.y = clamp(pos.y + ((held.ArrowDown ? v : 0) - (held.ArrowUp ? v : 0)), 0, 300);
        items.forEach((it) => { if (it.done) return; if (Math.hypot(it.x - pos.x, it.y - pos.y) < R * 0.7) { it.got += dt; if (it.got > 0.6) { it.done = true; it.at = tt; found++; sfx("good"); say(`Found ${found} of 3.`, "good"); } } else it.got = Math.max(0, it.got - dt); });
        Z.forEach((z) => { if (Math.hypot(z.x - pos.x, z.y - pos.y) < R) { z.lit += dt; if (z.lit > wakeAt * 0.5 && z.lit - dt <= wakeAt * 0.5) { sfx("tick"); say("It's stirring. Move the light!", "bad"); } } else z.lit = Math.max(0, z.lit - dt * 0.5); if (z.lit > wakeAt && !state) { state = { win: false, note: "Your light woke it up." }; sfx("lose"); } });
        if (found >= 3 && !state) { state = { win: true, note: "You found everything and slipped out." }; sfx("win"); }
        if (tt > secs && !state) { state = { win: false, note: "The batteries died." }; sfx("lose"); }
        h.set("time", 1 - tt / secs, `${Math.max(0, Math.ceil(secs - tt))} s`, tt / secs > 0.7 ? "bad" : ""); h.set("found", found / 3, `${found}/3`, found ? "good" : "");
      }, (t) => {
        const x = s.x; x.fillStyle = "#06090b"; x.fillRect(0, 0, 640, 300);
        x.save(); x.beginPath(); x.arc(pos.x, pos.y, R, 0, Math.PI * 2); x.clip();
        const g = x.createRadialGradient(pos.x, pos.y, 4, pos.x, pos.y, R); g.addColorStop(0, "#3a3a30"); g.addColorStop(1, "#16170f"); x.fillStyle = g; x.fillRect(0, 0, 640, 300);
        for (let i = 0; i < 8; i++) fillRR(x, 20 + i * 80, 30, 60, 240, 6, "#22231a");
        items.forEach((it) => { if (!it.done) { item(x, it.kind, it.x, it.y, 1.1); if (it.got > 0) fillRR(x, it.x - 14, it.y + 20, 28 * it.got / 0.6, 4, 2, C.safe); } });
        Z.forEach((z) => figure(x, z.x, z.y + 12, 26, z.lit > wakeAt * 0.5 ? C.red : "#5a5f52", t));
        x.restore();
        x.strokeStyle = "rgba(232,194,122,.6)"; x.lineWidth = 2; x.beginPath(); x.arc(pos.x, pos.y, R, 0, Math.PI * 2); x.stroke();
        fillRR(x, 572, 236, 54, 50, 12, "#3b4a3a"); fillRR(x, 582, 228, 34, 12, 6, "#2c382b"); txt(x, "PACK", 599, 294, { size: 10, color: C.muted, weight: 700 });   // v12: what you find goes into your pack
        let slot = 0; items.forEach((it) => { if (!it.done) return; const a = clamp((tt - it.at) / 0.6, 0, 1); const fx = lerp(it.x, 586 + slot * 14, a), fy = lerp(it.y, 256, a) - Math.sin(a * Math.PI) * 30; item(x, it.kind, fx, fy, lerp(1.1, 0.55, a)); slot++; });
      });
    };

    A["Hold the Signal"] = async (area, tier) => {
      // A green band drifts along the dial. Keep the needle inside it until the message comes through.
      const [need, band, drift, secs] = { EASY: [6, 0.22, 0.16, 25], NORMAL: [7, 0.17, 0.21, 25], HARD: [8, 0.14, 0.25, 25] }[tier];   // v12: HARD was nearly impossible
      const s = stage(area, 640, 220), say = note(area, "Hold LEFT/RIGHT (or the buttons) to keep the red needle inside the moving green band.");
      const [bl, br] = buttons(area, ["◀ Left", "Right ▶"]);
      const h = hud(area, [["sig", "Message"], ["time", "Time"]]);
      let needle = 0.5, bc = 0.5, bv = drift, held = 0, tt = 0, state = null, hold = 0, dir = 0, kL = false, kR = false, bLd = false, bRd = false;
      const sync = () => { dir = ((kR || bRd) ? 1 : 0) - ((kL || bLd) ? 1 : 0); };   // v12: each key/button tracked on its own
      window.__ZE_PROBE = () => ({ needle, bc, state: !!state });
      bl.addEventListener("pointerdown", () => { bLd = true; sync(); }); br.addEventListener("pointerdown", () => { bRd = true; sync(); });
      ["pointerup", "pointerleave", "pointercancel"].forEach((ev) => { bl.addEventListener(ev, () => { bLd = false; sync(); }); br.addEventListener(ev, () => { bRd = false; sync(); }); });
      const isL = (e) => e.key === "ArrowLeft" || e.key === "a" || e.key === "A", isR = (e) => e.key === "ArrowRight" || e.key === "d" || e.key === "D";
      H.setKey((e) => { if (K.paused()) return; if (isL(e)) { kL = true; sync(); return true; } if (isR(e)) { kR = true; sync(); return true; } });
      H.setKeyUp((e) => { if (isL(e)) { kL = false; sync(); } if (isR(e)) { kR = false; sync(); } });
      return run((dt, t, end) => {
        if (state) { hold += dt; if (hold > 0.8) end(state); return; }
        tt += dt; bc += bv * dt; if (bc > 0.85 || bc < 0.15) { bv = -bv; bc = clamp(bc, 0.15, 0.85); } if (Math.random() < dt * 0.6) bv = (Math.random() < 0.5 ? -1 : 1) * drift * rnd(0.6, 1.3);
        needle = clamp(needle + dir * 0.55 * dt, 0, 1);
        const inside = Math.abs(needle - bc) <= band / 2;
        held = inside ? held + dt : Math.max(0, held - dt * 0.35);
        if (held >= need && !state) { state = { win: true, note: "The voice comes through: the road ahead is clear." }; sfx("win"); }
        if (tt > secs && !state) { state = { win: false, note: "Only static. The signal is gone." }; sfx("lose"); }
        h.set("sig", held / need, `${Math.round(held / need * 100)}%`, inside ? "good" : ""); h.set("time", 1 - tt / secs, `${Math.max(0, Math.ceil(secs - tt))} s`, tt / secs > 0.7 ? "bad" : "");
      }, (t) => {
        const x = s.x; bg(s); const X0 = 60, W = 520, inside = Math.abs(needle - bc) <= band / 2;
        fillRR(x, 34, 64, 572, 96, 18, "#4a3426"); fillRR(x, 40, 70, 560, 84, 14, "#5b4130");   // v12: the radio's wooden case
        [[24, 112], [616, 112]].forEach(([a, b]) => { x.fillStyle = "#2a1f17"; x.beginPath(); x.arc(a, b, 16, 0, Math.PI * 2); x.fill(); x.fillStyle = "#c9a46a"; x.beginPath(); x.arc(a, b, 5, 0, Math.PI * 2); x.fill(); });
        fillRR(x, X0, 90, W, 40, 12, inside ? "#20352c" : "#1d2830");
        x.fillStyle = "rgba(255,214,140,.25)"; for (let i = 0; i <= 20; i++) x.fillRect(X0 + W * i / 20 - 1, 132, 2, i % 5 ? 5 : 9);
        x.save(); x.shadowColor = C.safe; x.shadowBlur = inside ? 22 : 8; fillRR(x, X0 + W * (bc - band / 2), 90, W * band, 40, 12, "rgba(79,209,161,.55)"); x.restore();
        fillRR(x, X0 + W * needle - 3, 76, 6, 68, 3, C.red);
        x.strokeStyle = `rgba(124,196,255,${inside ? 0.9 : 0.3})`; x.lineWidth = 2; x.beginPath();
        for (let i = 0; i <= 640; i += 4) { const n = inside ? 0 : (Math.random() - 0.5) * 18; const y = 185 + Math.sin(i / 16 + t * 6) * (inside ? 12 : 4) + n; i ? x.lineTo(i, y) : x.moveTo(i, y); } x.stroke();
        txt(x, inside ? "Signal clear" : "Static", 320, 45, { size: 22, weight: 800, color: inside ? C.safe : C.muted });
        if (!inside) { x.fillStyle = "rgba(220,230,240,.35)"; for (let i = 0; i < 120; i++) x.fillRect(Math.random() * 640, Math.random() * 220, 2, 2); }
      });
    };

    A["Siphon the Fuel"] = async (area, tier) => {
      // Hold to pump; let go before the can overflows. Fill 3 cans.
      const [need, spd, zone] = { EASY: [3, 0.45, 0.16], NORMAL: [3, 0.6, 0.12], HARD: [4, 0.8, 0.09] }[tier];
      const s = stage(area, 640, 240), say = note(area, "Hold SPACE (or the button) to pump. Let go when the fuel is in the green band. Don't overflow.");
      const [b] = buttons(area, ["Hold to pump"], "btn");
      let lvl = 0, pumping = false, cans = 0, spills = 0, state = null, hold = 0, tt = 0, target = rnd(0.62, 0.86);
      const secs = 40, hh = hud(area, [["time", "Time"]]);
      window.__ZE_PROBE = () => ({ lvl, target, zone, pumping, state: !!state });
      const allowed = tier === "HARD" ? 1 : 2;
      const release = () => {   // v12: what you see in the green counts (small tolerance at the edges)
        if (!pumping || state) return; pumping = false;
        if (lvl < 0.05) return;
        if (Math.abs(lvl - target) <= zone / 2 + 0.015) { cans++; sfx("good"); say(`Can ${cans} of ${need} filled.`, "good"); }
        else { spills++; sfx("bad"); say(lvl > target ? `Too much: it spilled. ${allowed - spills >= 0 ? allowed - spills : 0} more mistakes allowed.` : `Not full enough. ${allowed - spills >= 0 ? allowed - spills : 0} more mistakes allowed.`, "bad"); }
        lvl = 0; target = rnd(0.62, 0.86);
        if (cans >= need) { state = { win: true, note: "Cans full. Back on the road." }; sfx("win"); }
        else if (spills > allowed) { state = { win: false, note: "Fuel all over the ground, and the smell carries." }; sfx("lose"); }
      };
      b.addEventListener("pointerdown", () => { if (!K.paused() && !state) pumping = true; }); b.addEventListener("pointerup", release); b.addEventListener("pointerleave", release);
      H.setKey((e) => { if (K.paused()) return; if (e.key === " ") { if (!state) pumping = true; return true; } });
      H.setKeyUp((e) => { if (e.key === " ") release(); });
      return run((dt, t, end) => {
        if (state) { hold += dt; if (hold > 0.8) end(state); return; }
        tt += dt; hh.set("time", 1 - tt / secs, `${Math.max(0, Math.ceil(secs - tt))} s`, tt / secs > 0.7 ? "bad" : "");
        if (tt > secs && !state) { state = { win: false, note: "Someone's coming. You leave with what you have." }; sfx("lose"); return; }
        if (pumping) { lvl += spd * dt; if (lvl >= 1) { lvl = 1; release(); } }
      }, (t) => {
        const x = s.x; bg(s); const X = 250, Y = 30, W = 140, Hh = 180;
        fillRR(x, X, Y, W, Hh, 16, "#24313c");
        x.save(); x.shadowColor = C.safe; x.shadowBlur = 14; fillRR(x, X - 10, Y + Hh * (1 - target - zone / 2), W + 20, Hh * zone, 6, "rgba(79,209,161,.45)"); x.restore();
        const inZone = Math.abs(lvl - target) <= zone / 2 + 0.015;
        if (lvl > 0) { x.save(); rr(x, X, Y, W, Hh, 16); x.clip(); x.fillStyle = lvl > target + zone / 2 + 0.015 ? C.red : inZone ? C.safe : C.sand; x.fillRect(X, Y + Hh * (1 - lvl), W, Hh * lvl); x.restore(); }   // v12: drawn exactly at the real level
        x.strokeStyle = "rgba(255,255,255,.18)"; x.lineWidth = 2; rr(x, X, Y, W, Hh, 16); x.stroke();
        // v12: the car's fuel gauge: the needle climbs as the cans fill
        const prog = Math.min(1, (cans + (pumping ? Math.min(lvl, target) / target : 0)) / need), gx = 525, gy = 150, gr = 70;
        x.lineWidth = 6; x.strokeStyle = "#3a4854"; x.beginPath(); x.arc(gx, gy, gr, Math.PI, 2 * Math.PI); x.stroke();
        x.strokeStyle = C.safe; x.beginPath(); x.arc(gx, gy, gr, Math.PI, Math.PI + Math.PI * prog); x.stroke();
        txt(x, "E", gx - gr + 6, gy + 18, { size: 14, weight: 800, color: C.red }); txt(x, "F", gx + gr - 6, gy + 18, { size: 14, weight: 800 });
        const a = Math.PI + Math.PI * prog; x.strokeStyle = C.red; x.lineWidth = 4; x.lineCap = "round"; x.beginPath(); x.moveTo(gx, gy); x.lineTo(gx + Math.cos(a) * (gr - 12), gy + Math.sin(a) * (gr - 12)); x.stroke(); glowDot(x, gx, gy, 6, "#cfd8df", 0);
        txt(x, "⛽ your tank", gx, gy + 40, { size: 13, color: C.muted, weight: 600 });
        for (let i = 0; i < need; i++) glowDot(x, 80 + i * 32, 80, 10, i < cans ? C.safe : "#2a3540", i < cans ? 12 : 0);
        txt(x, `cans ${cans}/${need}`, 120, 50, { size: 14, color: C.muted, weight: 600 });
        txt(x, `mistakes ${spills}/${allowed}`, 120, 120, { size: 14, color: spills ? C.red : C.muted, weight: 500 });
        if (pumping) txt(x, "pumping…", 320, 225, { size: 13, color: C.muted, weight: 500 });
      });
    };

    A["Black Ice"] = async (area, tier) => {
      // The car slides on ice. Steer against the slide to stay between the lane lines until the road is clear.
      const [secs, push, laneW] = { EASY: [12, 0.9, 0.42], NORMAL: [14, 1.2, 0.36], HARD: [16, 1.55, 0.3] }[tier];
      const s = stage(area, 640, 260), say = note(area, "Hold LEFT/RIGHT (or A/D) to steer against the slide. Stay inside the lane.");
      const [bl, br] = buttons(area, ["◀ Steer left", "Steer right ▶"]);
      const h = hud(area, [["road", "Road left"], ["grip", "Grip"]]);
      let posx = 0, vel = 0, slide = 0, dir = 0, tt = 0, out = 0, state = null, hold = 0, scroll = 0; const trail = [];
      window.__ZE_PROBE = () => ({ posx, vel, state: !!state });
      [[-1, bl], [1, br]].forEach(([d, b]) => { b.addEventListener("pointerdown", () => (dir = d)); b.addEventListener("pointerup", () => (dir = 0)); b.addEventListener("pointerleave", () => (dir = 0)); });
      H.setKey((e) => { if (K.paused()) return; if (e.key === "ArrowLeft" || e.key.toUpperCase() === "A") { dir = -1; return true; } if (e.key === "ArrowRight" || e.key.toUpperCase() === "D") { dir = 1; return true; } });
      H.setKeyUp((e) => { if (["ArrowLeft", "ArrowRight", "a", "A", "d", "D"].includes(e.key)) dir = 0; });
      return run((dt, t, end) => {
        if (state) { hold += dt; if (hold > 0.8) end(state); return; }
        tt += dt; scroll += dt * 300;
        if (Math.random() < dt * 1.2) slide = (Math.random() < 0.5 ? -1 : 1) * push * rnd(0.6, 1);
        vel += (slide + dir * 1.8) * dt; vel *= 0.96; posx += vel * dt;
        const outside = Math.abs(posx) > laneW / 2;
        out = outside ? out + dt : Math.max(0, out - dt * 0.5);
        if (out > 0.9 && !state) { state = { win: false, note: "The car spins into the ditch." }; sfx("lose"); }
        if (tt >= secs && !state) { state = { win: true, note: "Grip comes back. You're through the ice." }; sfx("win"); }
        h.set("road", 1 - tt / secs, `${Math.max(0, Math.ceil(secs - tt))} s`); h.set("grip", 1 - out / 0.9, outside ? "sliding!" : "ok", outside ? "bad" : "good");
      }, (t) => {
        const x = s.x; bg(s); const cx = 320, W = 520;
        fillRR(x, cx - W / 2, 0, W, 260, 0, "#c9d6df");
        x.fillStyle = "rgba(255,255,255,.5)"; for (let i = 0; i < 30; i++) { const yy = (i * 37 + scroll * 0.7) % 260; x.fillRect(cx - W / 2 + ((i * 97) % W), yy, 40, 2); }
        const lw = W * laneW; x.fillStyle = "#e8c27a"; for (let y = -40 + (scroll % 40); y < 260; y += 40) { x.fillRect(cx - lw / 2 - 3, y, 6, 22); x.fillRect(cx + lw / 2 - 3, y, 6, 22); }
        for (let i = 0; i < 7; i++) { const iy = ((i * 83 + scroll) % 340) - 40, ix = cx - W / 2 + 40 + ((i * 151) % (W - 80)); x.fillStyle = `rgba(190,225,255,${0.35 + 0.25 * Math.sin(t * 5 + i)})`; x.beginPath(); x.ellipse(ix, iy, 46, 14, 0.2, 0, Math.PI * 2); x.fill(); x.fillStyle = "rgba(255,255,255,.7)"; x.fillRect(ix - 20 + ((t * 60 + i * 9) % 40), iy - 2, 8, 2); }   // v12: shimmering black ice
        const carX = cx + posx * W, ang = clamp(vel * 0.8, -0.5, 0.5);
        trail.push(carX); if (trail.length > 26) trail.shift();
        x.strokeStyle = "rgba(40,48,56,.45)"; x.lineWidth = 4; [-14, 14].forEach((o) => { x.beginPath(); trail.forEach((tx, i) => { const y = 226 + (trail.length - 1 - i) * 3.2; i ? x.lineTo(tx + o, y) : x.moveTo(tx + o, y); }); x.stroke(); });
        [[0, 0], [640, 0]].forEach(([a, b]) => { const fg = x.createRadialGradient(a, b, 4, a, b, 90); fg.addColorStop(0, "rgba(235,245,255,.75)"); fg.addColorStop(1, "rgba(235,245,255,0)"); x.fillStyle = fg; x.fillRect(a ? 540 : 0, 0, 100, 100); });
        x.save(); x.translate(carX, 190); x.rotate(ang); fillRR(x, -22, -36, 44, 72, 10, Math.abs(posx) > laneW / 2 ? C.red : "#2f3a4a"); fillRR(x, -16, -24, 32, 20, 5, "#7cc4ff"); x.restore();
      });
    };

    // ================================================================ ACTION GAMES (with 5-day twists)
    const B = {};
    B["Panic Typing"] = async (area, tier, env) => {
      const cfg = { EASY: [3, 9], NORMAL: [4, 6], HARD: [5, 5] }[tier], twist = env.mode === 5;
      const seq = shuffle(["LOCK", "BOLT", "PUSH", "RUN", "BRACE", "JAM", "HOLD", "WEDGE", "SLAM", "BAR", "NAIL", "SHOVE"]).slice(0, cfg[0]), target = seq.join("");
      const s = stage(area, 640, 220), h = hud(area, [["time", "Time"]]);
      const inp = el("input", "mg-input"); inp.setAttribute("aria-label", "Type the sequence"); inp.autocomplete = "off"; inp.spellcheck = false; area.appendChild(inp);
      const MEM = 4;   // v12: 4 seconds to memorize, with a countdown; typing time starts when the words hide
      const say = note(area, twist ? `Memorize these ${seq.length} words. They disappear in ${MEM} seconds, then type them from memory.` : "Type the words in order. Capitals, spaces and dashes don't matter.");
      setTimeout(() => inp.focus({ preventScroll: true }), 50);
      const norm = (v) => v.toUpperCase().replace(/[^A-Z]/g, ""); let tt = 0, state = null, shake = 0, hold = 0, mem = 0;
      inp.addEventListener("input", () => { if (K.paused()) return; sfx("type"); if (norm(inp.value) === target && !state) { state = { win: true, note: `Locked in ${tt.toFixed(1)} s.` }; sfx("lock"); } });
      inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); if (norm(inp.value) !== target && !state) { shake = 0.3; sfx("bad"); say("Wrong! Fix it fast.", "bad"); } } });
      return run((dt, t, end) => {
        if (state) { hold += dt; if (hold > 0.5) { inp.disabled = true; end(state); } return; }
        if (twist && mem < MEM) { mem += dt; inp.disabled = true; if (mem >= MEM) { inp.disabled = false; inp.focus({ preventScroll: true }); say("The words are hidden. Type them from memory!", "bad"); sfx("tick"); } return; }
        tt += dt; shake = Math.max(0, shake - dt); h.set("time", 1 - tt / cfg[1], `${Math.max(0, cfg[1] - tt).toFixed(1)} s`, tt / cfg[1] > 0.66 ? "bad" : "");
        if (tt > cfg[1]) { state = { win: false, note: "They broke through." }; sfx("crash"); }
      }, (t) => {
        const x = s.x; bg(s); const f = clamp(tt / cfg[1], 0, 1), dx = shake ? rnd(-4, 4) : 0;
        fillRR(x, 250 + dx, 18, 140, 140, 12, "#3a2c22"); fillRR(x, 262 + dx, 30, 116, 116, 8, "#47362a");
        for (let i = 0; i < 3; i++) { const w = 20 + f * 50; fillRR(x, 390 + dx, 44 + i * 36, w, 12, 6, "#6f8f5e"); }
        const show = !twist || mem < MEM; txt(x, show ? seq.join(" – ") : "• ".repeat(seq.length).trim() + "   (type them from memory)", 320, 190, { size: show ? 26 : 18, weight: 800, color: show ? C.sand : C.muted });
        if (twist && mem < MEM) txt(x, `Memorize! Hiding in ${Math.ceil(MEM - mem)}…`, 320, 214, { size: 14, weight: 800, color: C.red });
      });
    };

    B["Heartbeat Stealth"] = async (area, tier, env) => {
      const cfg = { EASY: [3, 2, 0.24, 0.6], NORMAL: [4, 1, 0.17, 0.8], HARD: [5, 0, 0.13, 1.05] }[tier], twist = env.mode === 5;
      const s = stage(area, 640, 240), h = hud(area, [["steps", "Quiet steps"], ["noise", "Noise"]]);
      const say = note(area, twist ? "Two markers: your steps and your breathing. Press SPACE only when BOTH are in the quiet zone." : "Press SPACE or STEP only when the marker is in the quiet zone.");
      const [btn] = buttons(area, ["STEP"], "btn");
      const M = [{ p: 0, d: 1, v: cfg[3] }]; if (twist) M.push({ p: 0.7, d: -1, v: cfg[3] * 0.72 });
      let zc = 0.5, steps = 0, miss = 0, state = null, hold = 0, flash = 0, fc = C.safe;
      const step = () => { if (state) return; const ok = M.every((m) => Math.abs(m.p - zc) <= cfg[2] / 2);
        if (ok) { steps++; flash = 0.3; fc = C.safe; sfx("step"); zc = rnd(0.2 + cfg[2] / 2, 0.8 - cfg[2] / 2); if (steps >= cfg[0]) { state = { win: true, note: "You slipped past." }; sfx("win"); } }
        else { miss++; flash = 0.4; fc = C.red; sfx("creak"); say(`Creak! That made noise (${miss} of ${cfg[1]} allowed).`, "bad"); if (miss > cfg[1]) { state = { win: false, note: "The horde heard you." }; sfx("lose"); } } };
      btn.onclick = () => !K.paused() && step(); keys((e) => { if (press(e)) { step(); return true; } });
      let beat = 0;
      return run((dt, t, end) => {
        if (state) { hold += dt; if (hold > 0.6) end(state); return; }
        M.forEach((m) => { m.p += m.d * m.v * dt; if (m.p > 1) { m.p = 1; m.d = -1; } if (m.p < 0) { m.p = 0; m.d = 1; } });
        flash = Math.max(0, flash - dt); beat += dt; if (beat > 0.85) { beat = 0; sfx("thump"); }
        h.set("steps", steps / cfg[0], `${steps}/${cfg[0]}`); h.set("noise", (miss + 0.0001) / (cfg[1] + 1), `${miss}/${cfg[1]}`, miss ? "bad" : "");
      }, (t) => {
        const x = s.x; bg(s); const pulse = Math.pow(Math.max(0, Math.sin(t * Math.PI * 2 / 0.85)), 8);
        glowDot(x, 320, 52, 14 + pulse * 7, C.red, 10 + pulse * 20);
        const X0 = 70, W = 500, Y = 140; fillRR(x, X0, Y - 16, W, 32, 16, "#1d2830");
        x.save(); x.shadowColor = C.safe; x.shadowBlur = 16; fillRR(x, X0 + W * (zc - cfg[2] / 2), Y - 16, W * cfg[2], 32, 16, "rgba(79,209,161,.45)"); x.restore();
        M.forEach((m, i) => fillRR(x, X0 + W * m.p - 7, Y - 26 + i * 6, 14, 52 - i * 12, 7, flash > 0 ? fc : i ? C.violet : C.ink));
        if (twist) { txt(x, "steps", 70, 205, { size: 12, color: C.ink, align: "left" }); txt(x, "breath", 120, 205, { size: 12, color: C.violet, align: "left" }); }
      });
    };

    B["Quick-Draw Reaction"] = async (area, tier, env) => {
      const cfg = { EASY: [1.0, 1, 1], NORMAL: [0.8, 0, 2], HARD: [0.6, 0, 3] }[tier], twist = env.mode === 5;
      const s = stage(area, 640, 240), say = note(area, twist ? "Decoys flash first. Strike ONLY on STRIKE NOW!" : "Wait for STRIKE NOW!, then press SPACE / STRIKE as fast as you can.");
      const [btn] = buttons(area, ["STRIKE"], "btn");
      let phase = "wait", tt = 0, goAt = rnd(2, 6), forgive = cfg[1], state = null, hold = 0, rt = 0;
      const decoys = twist ? Array.from({ length: cfg[2] }, () => ({ at: rnd(0.8, goAt - 0.3), label: ["STRIKE?", "WAIT…", "SHADOW", "NOT YET"][rint(0, 3)] })) : [];
      const hit = () => {
        if (state) return;
        if (phase === "wait") { if (forgive > 0) { forgive--; tt = 0; goAt = rnd(2, 5); sfx("bad"); say("You flinched! (forgiven once on EASY) Wait for it…", "bad"); return; } state = { win: false, note: "You flinched and alerted them." }; sfx("lose"); return; }
        rt = tt - goAt; if (rt <= cfg[0]) { state = { win: true, note: `Reaction time ${Math.round(rt * 1000)} ms.` }; sfx("strike"); } };
      btn.onclick = () => !K.paused() && hit(); keys((e) => { if (press(e)) { hit(); return true; } });
      return run((dt, t, end) => {
        if (state) { hold += dt; if (hold > 0.9) end(state); return; }
        tt += dt; if (phase === "wait" && tt >= goAt) { phase = "go"; sfx("alarm"); }
        if (phase === "go" && tt - goAt > cfg[0]) { state = { win: false, note: "Too slow: it got to you first." }; sfx("lose"); }
      }, (t) => {
        const x = s.x; bg(s);
        if (state && state.win) { txt(x, `${Math.round(rt * 1000)} ms`, 320, 120, { size: 56, weight: 800, color: C.safe }); return; }
        if (phase === "go") { x.fillStyle = "rgba(255,91,79,.18)"; x.fillRect(0, 0, s.w, s.h); txt(x, "STRIKE NOW!", 320, 120, { size: 58, weight: 900, color: C.red }); return; }
        const d = decoys.find((q) => tt > q.at && tt < q.at + 0.45);
        if (d) txt(x, d.label, 320, 120, { size: 48, weight: 800, color: "rgba(238,242,244,.55)" });
        else { txt(x, "Get ready…", 320, 110, { size: 40, weight: 700, color: C.muted }); txt(x, "don't move", 320, 160, { size: 15, weight: 500, color: C.muted }); }
      });
    };

    B["Pick the Lock"] = async (area, tier, env) => {
      // Turn the pick; the lock glows warmer and shakes as you get close. Press SPACE at the sweet spot, once per pin.
      const twist = env.mode === 5;
      const [pins, width, secs] = { EASY: [2, 0.12, 40], NORMAL: [3, 0.09, 40], HARD: [4, 0.065, 40] }[tier];
      const s = stage(area, 640, 260), say = note(area, "Turn the pick with LEFT/RIGHT (or the buttons). The lock glows warmer as you get close. Press SPACE at the sweet spot.");
      const [bl, bt, br] = buttons(area, ["◀ Turn", "Try pin (SPACE)", "Turn ▶"]);
      const h = hud(area, [["pins", "Pins"], ["time", "Time"]]);
      let ang = 0.5, spot = rnd(0.15, 0.85), set = 0, slips = 0, dir = 0, tt = 0, state = null, hold = 0, flash = 0, fc = C.safe;
      const allowed = tier === "HARD" ? 1 : 2;
      const heat = () => clamp(1 - Math.abs(ang - spot) / 0.45, 0, 1);
      window.__ZE_PROBE = () => ({ heat: heat(), ang, state: !!state });
      const tryPin = () => {
        if (state || K.paused()) return;
        if (Math.abs(ang - spot) <= width / 2) { set++; flash = 0.35; fc = C.safe; sfx("lock"); say(`Pin ${set} of ${pins} set.`, "good"); spot = twist ? clamp(spot + rnd(-0.25, 0.25), 0.1, 0.9) : rnd(0.15, 0.85); if (set >= pins) { state = { win: true, note: "The lock clicks open." }; sfx("win"); } }
        else { slips++; flash = 0.35; fc = C.red; sfx("bad"); say(slips > allowed ? "The pick snaps." : `It slips. ${allowed - slips} more slips allowed.`, "bad"); if (slips > allowed) { state = { win: false, note: "The pick snapped." }; sfx("lose"); } }
      };
      [[-1, bl], [1, br]].forEach(([d, b]) => { b.addEventListener("pointerdown", () => (dir = d)); b.addEventListener("pointerup", () => (dir = 0)); b.addEventListener("pointerleave", () => (dir = 0)); });
      bt.onclick = tryPin;
      H.setKey((e) => { if (K.paused()) return; if (e.key === " " || e.key === "Enter") { tryPin(); return true; } if (e.key === "ArrowLeft" || e.key.toUpperCase() === "A") { dir = -1; return true; } if (e.key === "ArrowRight" || e.key.toUpperCase() === "D") { dir = 1; return true; } });
      H.setKeyUp((e) => { if (["ArrowLeft", "ArrowRight", "a", "A", "d", "D"].includes(e.key)) dir = 0; });
      return run((dt, t, end) => {
        if (state) { hold += dt; if (hold > 0.8) end(state); return; }
        tt += dt; ang = clamp(ang + dir * 0.35 * dt, 0, 1); flash = Math.max(0, flash - dt);
        if (tt > secs && !state) { state = { win: false, note: "Footsteps. You give up on the lock." }; sfx("lose"); }
        h.set("pins", set / pins, `${set}/${pins}`, set ? "good" : ""); h.set("time", 1 - tt / secs, `${Math.max(0, Math.ceil(secs - tt))} s`, tt / secs > 0.7 ? "bad" : "");
      }, (t) => {
        const x = s.x; bg(s); const hh = heat(), shake = hh > 0.75 ? (Math.random() - 0.5) * 6 * hh : 0;
        const col = `rgb(${Math.round(60 + 195 * hh)},${Math.round(90 + 60 * hh)},${Math.round(120 - 80 * hh)})`;
        const open = state && state.win ? 1 : 0;   // v12: a padlock: pins click up as you set them, the shackle pops open when you win
        x.strokeStyle = "#93a1ad"; x.lineWidth = 13; x.beginPath(); x.arc(320 + shake, 72 - open * 22, 40, Math.PI, 2 * Math.PI); x.lineTo(360 + shake, 92 - open * 22); x.moveTo(280 + shake, 72 - open * 22); x.lineTo(280 + shake, open ? 60 : 92); x.stroke();
        x.save(); x.shadowColor = col; x.shadowBlur = 10 + 30 * hh; fillRR(x, 256 + shake, 70, 128, 96, 18, col); x.restore();
        for (let i = 0; i < pins; i++) { const px = 320 - (pins - 1) * 14 + i * 28; fillRR(x, px - 5 + shake, 78 - (i < set ? 6 : 0), 10, 18, 3, i < set ? C.safe : "#22303a"); }
        x.fillStyle = "#0c1115"; x.beginPath(); x.arc(320 + shake, 120, 11, 0, Math.PI * 2); x.fill(); fillRR(x, 315 + shake, 120, 10, 26, 4, "#0c1115");
        x.save(); x.translate(320, 128); x.rotate(-Math.PI * 0.75 + ang * Math.PI * 1.5); fillRR(x, -2.5, -86, 5, 64, 3, flash ? fc : C.ink); x.restore();
        txt(x, hh > 0.9 ? "Hot!" : hh > 0.6 ? "Warm" : hh > 0.3 ? "Cool" : "Cold", 320, 210, { size: 20, weight: 800, color: col });
        for (let i = 0; i < pins; i++) glowDot(x, 320 - (pins - 1) * 18 + i * 36, 240, 8, i < set ? C.safe : "#2a3540", i < set ? 10 : 0);
        txt(x, `slips ${slips}/${allowed}`, 560, 30, { size: 13, color: slips ? C.red : C.muted, weight: 500 });
      });
    };

    B["Hotwire the Vehicle"] = async (area, tier, env) => {
      const twist = env.mode === 5, half = tier === "EASY";
      const TERMS = twist ? ["BATTERY", "IGNITION", "GLOW PLUG", "STARTER"] : ["BATTERY", "IGNITION", "STARTER"];
      const COLORS = twist ? ["Red", "Blue", "Yellow", "Green", "White"] : ["Red", "Blue", "Yellow", "Green"];
      const hex = { Red: "#ff5b4f", Blue: "#7cc4ff", Yellow: "#e8c27a", Green: "#4fd1a1", White: "#eef2f4" };
      let moves = (half ? 4 : 3) + (twist ? 1 : 0);
      const roles = shuffle(TERMS.concat(["FRAYED"]));
      const scr = (w) => { const L = w.replace(" ", "").split(""); if (half) return (L[0] + shuffle(L.slice(1, -1)).join("") + L[L.length - 1]).split("").join("-"); let o; do { o = shuffle(L).join(""); } while (o === L.join("")); return o.split("").join("-"); };
      const wires = COLORS.map((c, i) => ({ color: c, role: roles[i], tag: scr(roles[i]), done: false }));
      const ds = stage(area, 640, 120); let zapT = -9, startT = -9;   // v12: the dashboard wakes up as wires connect
      const dash = (now) => {
        if (!ds.c.isConnected) return; const x = ds.x, t = now / 1000, n = wires.filter((q) => q.done).length, on = state && state.win;
        x.fillStyle = "#0b1014"; x.fillRect(0, 0, 640, 120); fillRR(x, 20, 10, 600, 100, 22, "#161e25");
        const sweep = on ? clamp((t - startT) / 0.8, 0, 1) : 0, needleA = on ? Math.PI + Math.PI * (sweep < 0.5 ? sweep * 2 : 2 - sweep * 2) * 0.9 + Math.PI * 0.05 : Math.PI + 0.08;
        [[150, 78], [490, 78]].forEach(([gx, gy], gi) => { x.strokeStyle = "#2f3a46"; x.lineWidth = 5; x.beginPath(); x.arc(gx, gy, 52, Math.PI, 2 * Math.PI); x.stroke(); x.strokeStyle = on ? C.safe : "#3a4854"; x.lineWidth = 3; x.beginPath(); x.moveTo(gx, gy); x.lineTo(gx + Math.cos(needleA + gi * 0.1) * 44, gy + Math.sin(needleA + gi * 0.1) * 44); x.stroke(); txt(x, gi ? "RPM" : "MPH", gx, gy + 18, { size: 11, color: C.muted, weight: 700 }); });
        ["🔋", "⚙", "⛽", "💡"].forEach((ic, i) => { const lit = i < n || on; x.globalAlpha = lit ? 1 : 0.25; txt(x, ic, 264 + i * 38, 50, { size: 20 }); x.globalAlpha = 1; if (lit && !on) glowDot(x, 264 + i * 38, 70, 3, C.sand, 8); });
        if (on) { x.fillStyle = "rgba(255,240,180,.25)"; x.beginPath(); x.moveTo(300, 100); x.lineTo(250, 120); x.lineTo(390, 120); x.lineTo(340, 100); x.fill(); txt(x, "ENGINE ON", 320, 92, { size: 14, weight: 900, color: C.safe }); }
        if (t - zapT < 0.35) { x.fillStyle = "rgba(255,91,79,.35)"; x.fillRect(0, 0, 640, 120); }
        requestAnimationFrame(dash);
      };
      requestAnimationFrame(dash);
      const wrap = el("div", "hw"); area.appendChild(wrap); const cw = el("div", "hw-col"), ct = el("div", "hw-col"); wrap.append(cw, ct);
      const say = note(area, `Pick a wire, then a terminal. ${moves} moves.${twist ? " Diesel: connect GLOW PLUG before STARTER." : ""}`);
      let sel = null, state = null;
      return new Promise((resolve) => {
        const finish = (r) => { state = r; H.setKey(null); wrap.querySelectorAll("button").forEach((b) => (b.disabled = true)); setTimeout(() => resolve(r), 900); };
        const wb = wires.map((w, i) => { const b = el("button", "hw-wire", `<span class="k">${i + 1}</span><i style="background:${hex[w.color]}"></i><span>${w.color} wire</span><small>tag: ${w.tag}</small>`); b.onclick = () => pickW(i); cw.appendChild(b); return b; });
        const tb = TERMS.map((t, i) => { const b = el("button", "hw-term", `<span class="k">${"ABCD"[i]}</span>${t}`); b.onclick = () => pickT(t); ct.appendChild(b); return b; });
        function pickW(i) { if (state || K.paused() || wires[i].done) return; sel = i; sfx("click"); wb.forEach((b, k) => b.classList.toggle("sel", k === i)); say(`${wires[i].color} wire selected. Now a terminal.`); }
        function pickT(t) {
          if (state || K.paused()) return; if (sel == null) { say("Pick a wire first.", "bad"); return; }
          const w = wires[sel]; moves--;
          if (w.role === "FRAYED") { zapT = performance.now() / 1000; sfx("zap"); say("ZAP! The frayed, live wire.", "bad"); finish({ win: false, note: "You grabbed the frayed wire." }); return; }
          const glowFirst = t === "STARTER" && twist && !wires.some((q) => q.role === "GLOW PLUG" && q.done);
          if (w.role === t && !glowFirst) { w.done = true; sfx("lock"); wb[sel].classList.add("ok"); tb[TERMS.indexOf(t)].classList.add("ok"); tb[TERMS.indexOf(t)].disabled = true; say(`Connected ${w.color} → ${t}. ${moves} move${moves === 1 ? "" : "s"} left.`, "good"); }
          else { zapT = performance.now() / 1000; sfx("spark"); say(glowFirst && w.role === t ? "The glow plug isn't warm yet: the starter won't catch." : `Spark! ${w.color} doesn't go to ${t}.`, "bad"); }
          sel = null; wb.forEach((b) => b.classList.remove("sel"));
          if (wires.filter((q) => q.done).length === TERMS.length) { startT = performance.now() / 1000; sfx("engine"); finish({ win: true, note: "The engine turns over." }); return; }
          if (moves <= 0) { sfx("lose"); finish({ win: false, note: "The engine flooded." }); }
        }
        keys((e) => { const i = "12345".indexOf(e.key); if (i >= 0 && i < wires.length) { pickW(i); return true; } const j = "ABCD".indexOf(e.key.toUpperCase()); if (e.key.length === 1 && j >= 0 && j < TERMS.length) { pickT(TERMS[j]); return true; } });
      });
    };

    B["Backpack Packing"] = async (area, tier, env) => {
      const PK = env.pack, slots = PK.slots[tier], best = PK.best[tier].value, need = Math.ceil(PK.win_share * best), twist = env.mode === 5;
      const items = PK.items, picked = new Set(); const used = () => items.filter((i) => picked.has(i.name)).reduce((a, i) => a + i.slots, 0), value = () => items.filter((i) => picked.has(i.name)).reduce((a, i) => a + i.value, 0);
      const h = hud(area, [["slots", "Slots"], ["value", "Value"], ["time", "Time"]]);
      const PER = 5;
      const say = note(area, twist ? `Your pack holds ${slots} slots. Take (T) or leave (L) each item within ${PER} s.` : `Click items (or 1–8) to pack. Win = value ${need}+. Press Done (Enter) before time runs out.`);
      if (twist) {
        const card = el("div", "bp-one"); area.appendChild(card); const [tk, lv] = buttons(area, ["Take (T)", "Leave (L)"]);
        const order = shuffle(items); let k = 0, tItem = 0, state = null, hold = 0;
        const cap = el("div", "bp-cap"); area.insertBefore(cap, card);
        const show = () => {
          const it = order[k], u = used(), free = slots - u, fits = it && it.slots <= free;
          cap.innerHTML = `<div class="bp-bag">${Array.from({ length: slots }, (_, q) => `<i class="${q < u ? "full" : it && q < u + it.slots ? (fits ? "next" : "over") : ""}"></i>`).join("")}</div><span>Backpack: <b>${u} of ${slots}</b> slots used · <b>${free}</b> free · item ${Math.min(k + 1, order.length)} of ${order.length}</span>`;
          card.innerHTML = it ? `${icon(it.name)}<b>${esc(it.name)}</b><span>needs <b>${it.slots}</b> slot${it.slots > 1 ? "s" : ""} · value ${it.value} · ${fits ? '<em class="ok">fits</em>' : '<em class="no">won\'t fit</em>'}</span><small>${esc(it.label)}</small>` : "";
        };
        const decide = (take) => { if (state || K.paused() || k >= order.length) return; const it = order[k]; if (take) { if (used() + it.slots > slots) { sfx("bad"); say(`No room for ${it.name}.`, "bad"); } else { picked.add(it.name); sfx("good"); } } else sfx("tick"); k++; tItem = 0; show(); };
        tk.onclick = () => decide(true); lv.onclick = () => decide(false); keys((e) => { const q = e.key.toUpperCase(); if (q === "T") { decide(true); return true; } if (q === "L") { decide(false); return true; } });
        show();
        return run((dt, t, end) => {
          if (state) { hold += dt; if (hold > 0.8) end(state); return; }
          tItem += dt; if (tItem > PER && k < order.length) { sfx("tick"); k++; tItem = 0; show(); }
          h.set("slots", used() / slots, `${used()}/${slots}`); h.set("value", value() / best, `${value()} (win ${need}+)`, value() >= need ? "good" : ""); h.set("time", 1 - tItem / PER, `${Math.max(0, PER - tItem).toFixed(1)} s`, tItem / PER > 0.7 ? "bad" : "");
          if (k >= order.length) { const v = value(), win = v >= need; sfx(win ? "win" : "bad"); state = { win, bonus: { pack: [...picked], in_time: true }, note: `Value ${v} of a possible ${best}.` }; }
        }, () => {});
      }
      const grid = el("div", "bp-grid"); area.appendChild(grid); const [doneBtn] = buttons(area, ["Done packing"], "btn");
      const cards = items.map((it, i) => { const b = el("button", "bp-item", `<span class="k">${i + 1}</span>${icon(it.name)}<b>${esc(it.name)}</b><span class="sl">${"▮".repeat(it.slots)} ${it.slots} slot${it.slots > 1 ? "s" : ""}</span><span class="val">value ${it.value}</span><small>${esc(it.label)}</small>`); b.onclick = () => toggle(i); grid.appendChild(b); return b; });
      let state = null, tt = 0, hold = 0; const secs = PK.seconds[tier];
      const toggle = (i) => { if (state || K.paused()) return; const it = items[i]; if (picked.has(it.name)) picked.delete(it.name); else if (used() + it.slots > slots) { sfx("bad"); say(`No room: ${it.name} needs ${it.slots} slots.`, "bad"); return; } else picked.add(it.name); sfx("click"); cards[i].classList.toggle("on", picked.has(it.name)); };
      const fin = (inTime) => { if (state) return; const v = value(), win = inTime && v >= need; sfx(win ? "win" : "bad"); state = { win, bonus: { pack: inTime ? [...picked] : [], in_time: inTime }, note: !inTime ? "Time's up: you dropped the bag and ran." : `Value ${v} of a possible ${best}.` }; grid.querySelectorAll("button").forEach((b) => (b.disabled = true)); doneBtn.disabled = true; };
      doneBtn.onclick = () => !K.paused() && fin(true);
      keys((e) => { const i = "12345678".indexOf(e.key); if (e.key.length === 1 && i >= 0) { toggle(i); return true; } if (e.key === "Enter") { fin(true); return true; } });
      return run((dt, t, end) => {
        if (state) { hold += dt; if (hold > 0.8) end(state); return; }
        tt += dt; h.set("slots", used() / slots, `${used()}/${slots}`); h.set("value", value() / best, `${value()} (win ${need}+)`, value() >= need ? "good" : ""); h.set("time", 1 - tt / secs, `${Math.max(0, secs - tt).toFixed(0)} s`, tt / secs > 0.75 ? "bad" : "");
        if (tt >= secs) fin(false);
      }, () => {});
    };

    B["Steady Hand"] = async (area, tier, env) => {
      // A ring closes in on the wound. Press when it is on the green circle: one press = one stitch.
      // v13: at most 6 points to finish. Inside the dark green band = 1 point; the ring right on the bright green line = 2 points
      const cfg = { EASY: [4, 3, 15, 1.7], NORMAL: [5, 2, 11, 1.5], HARD: [6, 1, 8, 1.3] }[tier], twist = env.mode === 5, PERFECT = 3.5;
      const [need, allowed, band, per0] = cfg, R0 = 92, RT = 34;
      const s = stage(area, 640, 240), say = note(area, `Press SPACE when the white ring is inside the dark green band (1 point), or right on the bright green line (2 points). Get ${cfg[0]} points.${twist ? " Bumpy road: the ring speed changes." : ""}`);
      const [bt] = buttons(area, ["Stitch (SPACE)"], "btn");
      let n = 0, miss = 0, state = null, hold = 0, flash = 0, fc = C.safe, wait = 1.2, r = R0, per = per0, shake = 0, armed = false;
      const nextRing = (gap) => { wait = gap; r = R0; armed = false; per = twist ? per0 * rnd(0.7, 1.25) : per0; if (twist) shake = 0.35; };
      const mistake = (why) => { miss++; flash = 0.35; fc = C.red; sfx("bad"); say(miss > allowed ? why : `${why} (${allowed - miss} more allowed)`, "bad"); if (miss > allowed) { state = { win: false, note: "The wound tore open." }; sfx("lose"); } else nextRing(0.5); };
      const press = () => {
        if (state || K.paused()) return;
        if (!armed) { say("Wait for the ring.", ""); return; }
        if (Math.abs(r - RT) <= band) { const perfect = Math.abs(r - RT) <= PERFECT; n = Math.min(need, n + (perfect ? 2 : 1)); flash = 0.25; fc = C.safe; sfx("stitch"); say(perfect ? `Perfect stitch! +2 (${n} of ${need} points)` : `Stitch +1 (${n} of ${need} points)`, "good"); if (n >= need) { state = { win: true, note: "Clean stitches." }; sfx("win"); } else nextRing(0.35); }
        else mistake(r > RT ? "Too early." : "Too late.");
      };
      bt.onclick = press; keys((e) => { if (e.key === " " || e.key === "Enter" || "aAdD".includes(e.key)) { press(); return true; } });
      window.__ZE_PROBE = () => ({ armed, r, RT, band, state: !!state, n });   // read-only view for the automated browser test
      return run((dt, t, end) => {
        if (state) { hold += dt; if (hold > 0.7) end(state); return; }
        flash = Math.max(0, flash - dt); shake = Math.max(0, shake - dt);
        if (wait > 0) { wait -= dt; return; }
        armed = true; r -= (R0 - RT + band * 2) / per * dt;
        if (r < RT - band) mistake("Too late.");
      }, () => {
        const x = s.x; bg(s); const cx = 320 + (shake ? rnd(-3, 3) : 0), cy = 112 + (shake ? rnd(-3, 3) : 0);
        x.strokeStyle = "#a8483f"; x.lineWidth = 5; x.lineCap = "round"; x.beginPath(); x.moveTo(cx - 70, cy + 4); x.quadraticCurveTo(cx, cy - 8, cx + 70, cy + 6); x.stroke();
        x.save(); x.strokeStyle = "rgba(40,120,90,.55)"; x.lineWidth = band * 2; x.beginPath(); x.arc(cx, cy, RT, 0, Math.PI * 2); x.stroke(); x.restore();
        x.save(); x.shadowColor = "#8affd0"; x.shadowBlur = 10; x.strokeStyle = "#8affd0"; x.lineWidth = PERFECT * 2 - 2; x.beginPath(); x.arc(cx, cy, RT, 0, Math.PI * 2); x.stroke(); x.restore();
        if (armed && !state) { x.strokeStyle = flash ? fc : "#ffffff"; x.lineWidth = 4; x.beginPath(); x.arc(cx, cy, Math.max(2, r), 0, Math.PI * 2); x.stroke(); }
        for (let i = 0; i < need; i++) { const px = 320 - (need - 1) * 14 + i * 28; fillRR(x, px - 9, 214, 18, 8, 4, i < n ? C.safe : "#2a3540"); }
        txt(x, `Points ${n}/${need}`, 90, 30, { size: 15, color: C.muted, align: "left" }); txt(x, `Mistakes ${miss}/${allowed}`, 550, 30, { size: 15, color: miss ? C.red : C.muted, align: "right" });
        if (!armed && !state && n === 0) txt(x, "Get ready…", 320, 190, { size: 15, color: C.sand });
      });
    };

    B["Radio Frequency Tuning"] = async (area, tier, env) => {   // v9: uneven dial steps, so reaching the channel takes a little math
      const twist = env.mode === 5; const base = { EASY: 25, NORMAL: 20, HARD: 16 }[tier];
      const total = base + (env.batteries ? 4 : 0) + (twist ? 5 : 0); let left = total;
      const STEPS = { EASY: [1.0, -1.0, 0.3, -0.2], NORMAL: [2.5, -1.5, 0.7, -0.4], HARD: [2.3, -1.7, 0.9, -0.6] }[tier];
      const KEYS = ["1", "2", "3", "4"];
      const TOL = { EASY: 0.2, NORMAL: 0.1, HARD: 0.1 }[tier];   // v12: landing in the green band on the dial counts
      const tenth = (v) => Math.round(v * 10) / 10;
      const pick = (from) => { let t2; do { t2 = tenth(from + rnd(-6.5, 6.5)); } while (Math.abs(t2 - from) < 2.4 || t2 < 88 || t2 > 108); return t2; };
      let cur = tenth(rnd(91, 105)), target = pick(cur), hopped = false, state = null, hold = 0, shown = cur, presses = 0;
      const s = stage(area, 640, 220), h = hud(area, [["sig", "Signal"], ["bat", "Battery"]]);
      const say = note(area, `Tune from your channel to the rescue channel before the battery dies.${twist ? " It may hop to a new channel halfway." : ""} The dial only moves in these steps, so plan the combination. Keys 1–4 or the buttons.`);
      const row = el("div", "mg-row"); STEPS.forEach((d, i) => { const bt = el("button", "btn ghost", `${d > 0 ? "+" : "−"}${Math.abs(d).toFixed(1)} <small>${KEYS[i]}</small>`); bt.onclick = () => turn(d); row.appendChild(bt); }); area.appendChild(row);
      function turn(d) {
        if (state || K.paused()) return; cur = clamp(tenth(cur + d), 80, 116); presses++; sfx("dial");
        if (Math.abs(cur - target) <= TOL + 1e-6) { state = { win: true, note: `Locked on ${target.toFixed(1)} MHz in ${presses} turns, with ${Math.ceil(left)} s of battery left.` }; sfx("win"); }
      }
      keys((e) => { const i = KEYS.indexOf(e.key); if (i >= 0) { turn(STEPS[i]); return true; } });
      return run((dt, t, end) => {
        if (state) { hold += dt; if (hold > 0.8) end(state); return; }
        left = Math.max(0, left - dt);
        if (twist && !hopped && left <= total / 2) { hopped = true; target = pick(cur); sfx("static"); say(`The broadcast hopped! New rescue channel: ${target.toFixed(1)} MHz.`, "bad"); }
        if (left <= 0) { state = { win: false, note: `The battery died at ${cur.toFixed(1)} MHz. The rescue channel was ${target.toFixed(1)} MHz.` }; sfx("lose"); return; }
        shown = lerp(shown, cur, Math.min(1, dt * 10)); const clear = clamp(1 - Math.abs(cur - target) / 8, 0, 1);
        h.set("sig", clear, `${Math.round(clear * 100)}%`, clear > 0.9 ? "good" : ""); h.set("bat", left / total, `${Math.ceil(left)} s`, left <= 4 ? "bad" : "");
      }, (t) => {
        const x = s.x; bg(s); const clear = clamp(1 - Math.abs(cur - target) / 8, 0, 1), diff = tenth(target - cur);
        x.strokeStyle = `rgba(124,196,255,${0.25 + clear * 0.5})`; x.lineWidth = 2; x.beginPath();
        for (let i = 0; i <= 640; i += 3) { const n = (1 - clear) * (Math.sin(i * 0.37 + t * 17) * 0.6 + Math.sin(i * 0.11 - t * 9) * 0.4); const y = 186 + Math.sin(i / 22 + t * 4) * 10 * clear + n * 14; i ? x.lineTo(i, y) : x.moveTo(i, y); } x.stroke();
        txt(x, "YOU'RE ON", 170, 36, { size: 15, weight: 800, color: C.muted || "#93a1ad" });
        txt(x, `${shown.toFixed(1)} MHz`, 170, 84, { size: 46, weight: 800, color: clear > 0.99 ? C.safe : C.ink });
        txt(x, "RESCUE CHANNEL", 470, 36, { size: 15, weight: 800, color: C.safe });
        txt(x, `${target.toFixed(1)} MHz`, 470, 84, { size: 46, weight: 800, color: C.safe });
        txt(x, "→", 320, 80, { size: 40, weight: 800, color: "#5d7180" });
        if (tier === "EASY") txt(x, `Difference: ${diff > 0 ? "+" : diff < 0 ? "−" : ""}${Math.abs(diff).toFixed(1)}`, 320, 128, { size: 18, weight: 700, color: "#cfe6ff" });
        const PX = 46, sx = (v) => clamp(320 + (v - target) * PX, 40, 600);   // v12: zoomed dial (about ±6 MHz); the green band is exactly the winning range
        fillRR(x, 40, 148, 560, 4, 2, "#2a3540");
        for (let m = Math.ceil(target - 6); m <= target + 6; m++) { const X = sx(m); if (X > 40 && X < 600) { x.fillStyle = "#4b5966"; x.fillRect(X - 1, 140, 2, 8); txt(x, String(m), X, 132, { size: 10, color: "#5d7180", weight: 600 }); } }
        x.save(); x.shadowColor = C.safe; x.shadowBlur = 12; fillRR(x, sx(target - TOL) - 3, 140, (TOL * 2) * PX + 6, 20, 6, "rgba(79,209,161,.55)"); x.restore();
        fillRR(x, sx(shown) - 2, 136, 4, 28, 2, C.red);
        if (Math.abs(cur - target) > 6) txt(x, cur < target ? "◀ you're off the dial" : "you're off the dial ▶", cur < target ? 110 : 530, 172, { size: 11, color: C.red, weight: 700 });
      });
    };

    const ALL = Object.assign({}, A, B);
    return { names: Object.keys(ALL), play: (area, name, tier, env) => ALL[name](area, tier, env || {}), isAction: (n) => n in B };
  };
})();
