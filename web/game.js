// Zombie Escape - the page: title menu (7-day / 5-day, sound, units, developer mode, past attempts), the
// in-game dashboard, pause (60 s cooldown), the route map with real state outlines, the status dashboard
// between scenes, mini game hosting, and the end screen with clear charts and comparisons.
// All game rules live in sim.js (identical to the Python engine); the mini games live in minigames.js.
(function () {
  "use strict";
  const B = window.GAME_DATA, Z = window.ZombieSim;
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, html) => { const n = document.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; return n; };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmt = (v, d = 0) => Number(v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
  const pct = (v, d = 1) => (v * 100).toFixed(d) + "%";
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const store = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage unavailable */ } } };

  let mode = store.get("ze_mode", 7), dev = false, devUnlocked = false, metric = store.get("ze_metric", false), current = null;
  let hard = store.get("ze_hard", false), players = 1, group = null, startPerk = store.get("ze_perk", "");
  let relaxed = store.get("ze_relaxed", false), motion = store.get("ze_motion", true), tipsSeen = store.get("ze_tips", []);
  const TIMER = 45, TIMER_HARD = 30;   // v14: 45 seconds to decide, 30 on Hard (demo, 5-day and 7-day)
  const timerFor = (g) => (g && g.hard ? TIMER_HARD : TIMER);   // v12: more time to read and decide (was 30)   // seconds to answer, counted from when the scene appears (Relaxed mode: no timer)
  let trace = null, pts = null, lastKind = "", chooseAt = 0, oddsJob = 0, oddsHist = [], heartbeatOn = false, lowWarned = {};
  const queue = []; let snap = null, healthLog = [], styleLog = [], storyWhy = null, runLog = [], moments = [], visited = [], forkStats = null;
  let runId = "", runDetail = [];   // v9: a short run number on screen, and every step of the run for the developer lookup
  const newRunId = () => Array.from({ length: 5 }, () => "23456789ABCDEFGHJKMNPQRSTUVWXYZ"[Math.floor(Math.random() * 31)]).join("");
  const P = () => (mode === 5 ? B.params5 : B.params);

  // ================================================================ screen effects for a few big moments (v9)
  // scratched, a crash, freezing, the infection taking hold, and reaching the safe zone. Each is short and never covers the
  // choices for long. With Background motion off (or reduced motion), only the text alert shows.
  const reducedMotion = () => !motion || !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const FX = (() => {
    const still = () => !motion || (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    const layer = () => { let n = document.getElementById("fx"); if (!n) { n = document.createElement("div"); n.id = "fx"; n.setAttribute("aria-hidden", "true"); document.body.appendChild(n); } return n; };
    const flash = (html, cls, ms) => { const n = document.createElement("div"); n.className = "fx-item " + cls; n.innerHTML = html; layer().appendChild(n); setTimeout(() => n.remove(), ms); return n; };
    function banner(text, cls = "", ms = 1700) {
      const b = document.createElement("div"); b.className = "fx-banner " + cls + (text.length > 48 ? " long" : ""); b.setAttribute("role", "alert"); b.textContent = text; document.body.appendChild(b);
      setTimeout(() => b.classList.add("shrink"), ms); setTimeout(() => b.remove(), ms + 700);
    }
    function shake(px = 10) { if (still()) return; document.body.classList.remove("fx-shake"); void document.body.offsetWidth; document.body.style.setProperty("--shake", px + "px"); document.body.classList.add("fx-shake"); setTimeout(() => document.body.classList.remove("fx-shake"), 450); }
    const claws = (col) => `<svg viewBox="0 0 100 100" preserveAspectRatio="none">${[0, 1, 2].map((i) => `<path class="claw" d="M${18 + i * 14},${8 + i * 3} C${34 + i * 14},${34 + i * 2} ${50 + i * 14},${58 - i * 2} ${66 + i * 14},${92 - i * 4}" stroke="${col}" stroke-width="${9 - i * 1.5}" fill="none" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`).join("")}</svg>`;
    return {
      scratch() {
        sfx("slash");
        if (!still()) { flash(claws("#ff2d2d"), "fx-claws", 1600); shake(8); flash("", "fx-redtint", 2200); }
        banner("You've been scratched! Treat it within 3 turns.", "red");
        const chip = $("inf-chip"); if (chip) { chip.classList.remove("fade", "pulse"); void chip.offsetWidth; chip.classList.add("pulse"); }
      },
      bite() {   // v18: crimson flash + jolt, teeth marks slam onto the corners, double-vision snap; then a pulsing vignette and creeping veins
        sfx("slash"); setTimeout(() => sfx("heartbeat"), 650);
        if (!still()) {
          shake(16); flash("", "fx-biteflash", 900);
          // v18.2 (style B): one big human-style bite in the middle of the screen: two arches of flat tooth prints over heavy bruising
          const arch = (top) => Array.from({ length: 10 }, (_, i) => {
            const deg = top ? 205 + i * (130 / 9) : 25 + i * (130 / 9), th = deg * Math.PI / 180, x = 50 + 34 * Math.cos(th), y = 50 + 19 * Math.sin(th);
            const w = i === 0 || i === 9 ? 4.6 : 6, h = i > 2 && i < 7 ? 2.8 : 3.6, r = (deg + 90).toFixed(0);
            return `<rect x="${(x - w / 2 - 1).toFixed(1)}" y="${(y - h / 2 - 1).toFixed(1)}" width="${w + 2}" height="${h + 2}" rx="1.6" transform="rotate(${r} ${x.toFixed(1)} ${y.toFixed(1)})" fill="rgba(120,0,25,.45)"/>` +
              `<rect x="${(x - w / 2).toFixed(1)}" y="${(y - h / 2).toFixed(1)}" width="${w}" height="${h}" rx="1.1" transform="rotate(${r} ${x.toFixed(1)} ${y.toFixed(1)})" fill="url(#bw)" stroke="#3a0006" stroke-width=".6"/>`; }).join("");
          const biteSvg = `<svg viewBox="0 0 100 100"><defs><radialGradient id="bw"><stop offset="0" stop-color="#3a0008"/><stop offset=".7" stop-color="#7a0a12"/><stop offset="1" stop-color="#b0141e"/></radialGradient>
            <radialGradient id="bruise"><stop offset="0" stop-color="rgba(140,0,30,.65)"/><stop offset=".55" stop-color="rgba(90,0,50,.4)"/><stop offset="1" stop-color="rgba(0,0,0,0)"/></radialGradient></defs>
            <ellipse cx="50" cy="50" rx="46" ry="32" fill="url(#bruise)"/>${arch(true)}${arch(false)}</svg>`;
          flash(`<div class="bitemark">${biteSvg}</div>`, "fx-bitemarks", 2600);
          document.body.classList.remove("fx-double"); void document.body.offsetWidth; document.body.classList.add("fx-double"); setTimeout(() => document.body.classList.remove("fx-double"), 520);
          const veins = Array.from({ length: 22 }, (_, i) => {   // short branching veins that stay near the edges
            const side = i % 4, k = 4 + ((i * 41) % 92), dir = [[0, 1], [-1, 0], [0, -1], [1, 0]][side], wob = (n) => ((i * 13 + n * 7) % 7) - 3;
            let [x, y] = [[k, 0], [100, k], [k, 100], [0, k]][side], d = `M${x},${y}`, br = "";
            for (let n = 0; n < 4; n++) { x += dir[0] * (2 + n) + (dir[1] ? wob(n) * 0.8 : 0); y += dir[1] * (2 + n) + (dir[0] ? wob(n) * 0.8 : 0); d += ` L${x.toFixed(1)},${y.toFixed(1)}`;
              if (n === 1) br = `M${x.toFixed(1)},${y.toFixed(1)} L${(x + dir[0] * 4 + dir[1] * 4).toFixed(1)},${(y + dir[1] * 4 + dir[0] * 4).toFixed(1)}`; }
            const dl = `style="animation-delay:${((i % 6) * 0.1).toFixed(1)}s"`;
            return `<path d="${d}" ${dl}/><path class="br" d="${br}" ${dl}/>`; }).join("");
          setTimeout(() => flash(`<div class="vig"></div><svg class="veins" viewBox="0 0 100 100" preserveAspectRatio="none">${veins}</svg>`, "fx-bitepulse", 2600), 700);
        }
        banner("You've been bitten! Treat it within 2 turns.", "red");
        const chip = $("inf-chip"); if (chip) { chip.classList.remove("fade", "pulse"); void chip.offsetWidth; chip.classList.add("pulse"); }
        setTimeout(() => document.body.classList.add("bitten"), still() ? 0 : 2800);
      },
      wound(g) { if (g && g.infection && g.infection.kind === "bite") this.bite(); else this.scratch(); },
      crash() { sfx("crash"); if (still()) { banner("Crash!", "red"); return; } shake(16); flash(`<svg viewBox="0 0 100 100" preserveAspectRatio="none"><g stroke="rgba(230,240,248,.85)" stroke-width="1.4" fill="none" vector-effect="non-scaling-stroke">${Array.from({ length: 11 }, (_, i) => { const a = i / 11 * 6.283 + 0.2, r1 = 18 + (i % 3) * 9; return `<path vector-effect="non-scaling-stroke" d="M58,44 L${(58 + Math.cos(a) * 9).toFixed(1)},${(44 + Math.sin(a) * 9).toFixed(1)} L${(58 + Math.cos(a + 0.1) * r1).toFixed(1)},${(44 + Math.sin(a + 0.1) * r1).toFixed(1)} L${(58 + Math.cos(a - 0.05) * 80).toFixed(1)},${(44 + Math.sin(a - 0.05) * 80).toFixed(1)}"/>`; }).join("")}<circle cx="58" cy="44" r="4" vector-effect="non-scaling-stroke"/></g></svg>`, "fx-crack", 1300); },
      healed(text) { sfx("good"); banner(text, "green", 3400); document.body.classList.remove("bitten", "bitten-hot"); const chip = $("inf-chip"); if (chip) chip.classList.add("fade"); },
      failed(text) { sfx("bad"); banner(text, "red", 3400); },
      async turnedBite() {   // v18.2 (style E): the untreated bite rots: green-black punctures with veins spreading out, then the screen dims
        if (still()) return; sfx("heartbeat");
        const veins = Array.from({ length: 16 }, (_, i) => { const a = i / 16 * 6.283, x = 50 + 30 * Math.cos(a), y = 50 + 17 * Math.sin(a), x2 = 50 + 48 * Math.cos(a + 0.15), y2 = 50 + 36 * Math.sin(a + 0.15), j = ((i * 37) % 9) - 4;
          return `<path class="rv" d="M${x.toFixed(1)},${y.toFixed(1)} Q${((x + x2) / 2 + j).toFixed(1)},${((y + y2) / 2 - j).toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}"/><path class="rv br" d="M${((x + x2) / 2).toFixed(1)},${((y + y2) / 2).toFixed(1)} l${(j * 1.5).toFixed(1)},${(-j * 1.2 + 3).toFixed(1)}"/>`; }).join("");
        const holes = [true, false].map((top) => Array.from({ length: 8 }, (_, i) => { const deg = top ? 205 + i * (130 / 7) : 25 + i * (130 / 7), th = deg * Math.PI / 180, x = 50 + 34 * Math.cos(th), y = 50 + 19 * Math.sin(th);
          return `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="2.8" ry="4" transform="rotate(${(deg + 90).toFixed(0)} ${x.toFixed(1)} ${y.toFixed(1)})" fill="#1b2a08" stroke="#6a9a1e" stroke-width=".8"/>`; }).join("")).join("");
        flash(`<div class="bitemark"><svg viewBox="0 0 100 100"><defs><radialGradient id="rot"><stop offset="0" stop-color="rgba(70,110,20,.7)"/><stop offset=".6" stop-color="rgba(40,70,10,.3)"/><stop offset="1" stop-color="rgba(0,0,0,0)"/></radialGradient></defs>
          <ellipse cx="50" cy="50" rx="48" ry="36" fill="url(#rot)"/>${veins}${holes}</svg></div>`, "fx-rotbite", 3000);
        flash("", "fx-dim", 3000); setTimeout(() => sfx("heartbeat"), 900); setTimeout(() => sfx("heartbeat"), 1700); await sleep(2700);
      },
      async turned() { if (still()) return; sfx("heartbeat"); flash(claws("#7bd96b"), "fx-claws green slow", 2600); flash("", "fx-dim", 2600); setTimeout(() => sfx("heartbeat"), 900); setTimeout(() => sfx("heartbeat"), 1700); await sleep(2300); },
      async safe() { if (still()) return; sfx("win"); flash(`<div class="gate l"></div><div class="gate r"></div><div class="light"></div>`, "fx-gate", 2300); await sleep(1900); },
      // v11: one animation per ending
      async shut(word) {   // v18: the gate slams, the stamp lands and both hold; then fade to black, and the score screen fades in from black
        if (still()) return; sfx("bad");
        const n = flash(`<div class="gate l"></div><div class="gate r"></div><div class="stamp">${word}</div>`, "fx-shut", 60000);
        setTimeout(() => { sfx("glass"); shake(10); }, 1150);
        await sleep(4400);
        const blk = document.createElement("div"); blk.className = "fx-black"; document.body.appendChild(blk);
        await blk.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 800, fill: "forwards" }).finished.catch(() => {});
        n.remove();
        return async () => { await blk.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 800, fill: "forwards" }).finished.catch(() => {}); blk.remove(); };
      },
      async thirst() {   // v14: cracking and dusting: a figure dries out, cracks like sun-baked mud, then crumbles into sand that settles on the ground
        if (still()) return; sfx("bad");
        const W = innerWidth, H = innerHeight, cv = document.createElement("canvas"), dpr = Math.min(2, devicePixelRatio || 1);
        cv.width = W * dpr; cv.height = H * dpr; cv.style.cssText = "position:fixed;inset:0;width:100vw;height:100vh;z-index:9500;pointer-events:none";
        document.body.appendChild(cv); const x = cv.getContext("2d"); x.scale(dpr, dpr);
        const S = Math.min(W, H) * 0.0036, cx = W / 2, ground = H * 0.82, top = ground - 175 * S;
        const body = new Path2D(), P = (px, py) => [cx + px * S, top + py * S];
        body.arc(...P(0, 18), 15 * S, 0, 6.283);
        const poly = (pts) => { const p = new Path2D(); pts.forEach(([a, b], i) => (i ? p.lineTo(...P(a, b)) : p.moveTo(...P(a, b)))); p.closePath(); body.addPath(p); };
        poly([[-17, 38], [17, 38], [24, 46], [20, 100], [11, 100], [9, 178 - 3], [-1, 175], [-3, 108], [-5, 175], [-15, 175], [-13, 100], [-20, 100], [-24, 46]]);
        poly([[-24, 46], [-38, 92], [-33, 96], [-17, 60]]); poly([[24, 46], [38, 92], [33, 96], [17, 60]]);
        // cracks: a jittered network of short segments, drawn inside the body only
        const cracks = []; let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
        for (let i = 0; i < 26; i++) { let px = -26 + rnd() * 52, py = 4 + rnd() * 170; const seg = [[px, py]]; for (let k = 0; k < 4; k++) { px += (rnd() - 0.5) * 22; py += (rnd() - 0.3) * 18; seg.push([px, py]); } cracks.push(seg); }
        const lerp = (a, b, t) => a + (b - a) * t, col = (t) => `rgb(${lerp(42, 196, t) | 0},${lerp(48, 146, t) | 0},${lerp(56, 92, t) | 0})`;
        const drawBody = (dry, crackT) => { x.save(); x.fillStyle = col(dry); x.fill(body); x.clip(body); x.strokeStyle = `rgba(70,40,18,${0.85 * crackT})`; x.lineWidth = 1.6 * S;
          cracks.forEach((sg) => { const n = Math.max(1, Math.round(sg.length * crackT)); x.beginPath(); sg.slice(0, n).forEach(([a, b], i) => (i ? x.lineTo(...P(a, b)) : x.moveTo(...P(a, b)))); x.stroke(); });
          // wrinkles: short pale lines as it shrinks
          x.strokeStyle = `rgba(240,210,160,${0.35 * dry})`; x.lineWidth = 1 * S; for (let i = 0; i < 14; i++) { const py = 30 + i * 10; x.beginPath(); x.moveTo(...P(-12, py)); x.quadraticCurveTo(...P(0, py + 3), ...P(12, py)); x.stroke(); }
          x.restore(); };
        const groundLine = () => { x.fillStyle = "rgba(40,30,20,.55)"; x.fillRect(0, ground, W, H - ground); };
        const backdrop = (a) => { x.fillStyle = `rgba(30,18,8,${0.55 * a})`; x.fillRect(0, 0, W, H); };
        const t0 = performance.now(), frame = () => new Promise((r) => requestAnimationFrame(r));
        // 1) dry out and crack (0 to 1.9 s)
        for (;;) { const t = (performance.now() - t0) / 1000; if (t > 1.9) break; x.clearRect(0, 0, W, H); backdrop(Math.min(1, t / 0.5)); groundLine(); drawBody(Math.min(1, t / 1.2), Math.max(0, Math.min(1, (t - 0.5) / 1.2))); await frame(); }
        sfx("thump");
        // 2) crumble from the head down into sand particles that fall and pile up
        x.clearRect(0, 0, W, H); drawBody(1, 1);
        const img = x.getImageData(0, 0, cv.width, cv.height).data, parts = [], step = Math.max(2, Math.round(3 * dpr));
        for (let py = Math.floor(top * dpr) - 20; py < ground * dpr; py += step) for (let px = Math.floor((cx - 45 * S) * dpr); px < (cx + 45 * S) * dpr; px += step) {
          const i = (py * cv.width + px) * 4; if (img[i + 3] > 40) parts.push({ x: px / dpr, y: py / dpr, vx: 0, vy: 0, c: `rgb(${img[i]},${img[i + 1]},${img[i + 2]})`, go: (py / dpr - top) / (ground - top) * 1.4 + rnd() * 0.25, s: 0.8 + rnd() * 1.6, rest: false }); }
        const pile = new Float32Array(Math.ceil(W)); const t1 = performance.now();
        const dust = setInterval(() => bandNoise(0.18, 0.05, 900 + Math.random() * 1200, 0.6), 160);
        for (;;) { const t = (performance.now() - t1) / 1000; if (t > 2.9) break; x.clearRect(0, 0, W, H); backdrop(1); groundLine();
          for (const q of parts) { if (!q.rest && t > q.go) { q.vy += 0.35 + q.s * 0.05; q.vx += (rnd() - 0.45) * 0.25; q.x += q.vx; q.y += q.vy; const gx = Math.max(0, Math.min(W - 1, q.x | 0)), gy = ground - pile[gx]; if (q.y >= gy) { q.y = gy; q.rest = true; pile[gx] += 0.55; if (gx > 0) pile[gx - 1] += 0.2; if (gx < W - 1) pile[gx + 1] += 0.2; } }
            x.fillStyle = q.c; x.fillRect(q.x, q.y, q.s, q.s); }
          x.fillStyle = `rgba(210,170,120,${0.07 * Math.min(1, t)})`; x.beginPath(); x.ellipse(cx, ground - 8 * S, 40 * S * (1 + t * 0.4), 12 * S, 0, 0, 6.283); x.fill();
          await frame(); }
        clearInterval(dust); await sleep(500);
        await cv.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 500, fill: "forwards" }).finished.catch(() => {}); cv.remove();
      },
      async hunger() { if (still()) return; sfx("heartbeat"); flash("", "fx-drain", 3000); setTimeout(() => sfx("heartbeat"), 1200); await sleep(2800); },
      async cold() { if (still()) return; sfx("bad"); flash("", "fx-ice", 3000); await sleep(2800); },
      async flatline() { if (still()) return; sfx("heartbeat"); setTimeout(() => sfx("heartbeat"), 700); setTimeout(() => sfx("beep"), 1500);
        flash(`<svg viewBox="0 0 400 100" preserveAspectRatio="none"><path class="ekg" d="M0,50 L60,50 L70,30 L80,72 L90,50 L150,50 L160,22 L172,80 L182,50 L400,50" fill="none" stroke="#ff4b4b" stroke-width="3" vector-effect="non-scaling-stroke"/></svg>`, "fx-ekg", 3900); await sleep(3700); },
      async empty() { if (still()) return; sfx("bad"); flash(`<div class="gauge"><span class="e">E</span><span class="f">F</span><i class="needle"></i><b>EMPTY</b></div>`, "fx-gauge", 3000); await sleep(2800); },
    };
  })();

  // ================================================================ background: drifting fog, walkers on the horizon, red edge glow by danger
  // The walkers walk in place: they never come closer and never leave the screen. Motion can be turned off in Settings.
  const BG = (() => {
    const cv = document.getElementById("bg"), x = cv ? cv.getContext("2d") : null;
    const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let on = motion && !reduce, W = 0, H = 0, dpr = 1, raf = 0, last = 0, t = 0;
    const rnd = (a, b) => a + Math.random() * (b - a);
    const walkers = Array.from({ length: 9 }, (_, i) => ({ fx: (i + 0.5) / 9 + rnd(-0.03, 0.03), s: rnd(0.75, 1.15), ph: rnd(0, 6.28), sp: rnd(1.3, 2.1), lean: rnd(0.12, 0.3), arm: rnd(0.6, 1), lim: Math.random() < 0.35, dir: Math.random() < 0.5 ? -1 : 1, a: rnd(0.45, 0.75) }));
    const fog = Array.from({ length: 7 }, (_, i) => ({ x: Math.random(), y: rnd(0.55, 0.95), r: rnd(0.25, 0.5), v: rnd(0.004, 0.012) * (i % 2 ? 1 : -1), a: rnd(0.05, 0.11) }));
    function size() { if (!cv) return; dpr = Math.min(1.5, window.devicePixelRatio || 1); W = window.innerWidth; H = window.innerHeight; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); x.setTransform(dpr, 0, 0, dpr, 0, 0); draw(); }
    function walker(w, gx, gy) {   // one silhouette, drawn with curves; legs, arms and head move with the step cycle
      const k = 62 * w.s * Math.max(0.65, Math.min(1.25, H / 800)), p = t * w.sp + w.ph, step = Math.sin(p), lift = Math.abs(Math.cos(p));
      x.save(); x.translate(gx, gy - lift * k * 0.03); x.scale(w.dir, 1); x.globalAlpha = w.a;
      x.fillStyle = "#05080a"; x.strokeStyle = "#05080a"; x.lineCap = "round"; x.lineJoin = "round";
      const hip = [0, -k * 0.48], sh = [k * w.lean * 0.5, -k * 0.86];
      // legs (one drags when limping)
      const leg = (sw, thick) => { x.lineWidth = k * thick; x.beginPath(); x.moveTo(hip[0], hip[1]); const knee = [hip[0] + sw * k * 0.16, hip[1] + k * 0.25]; x.quadraticCurveTo(knee[0] + k * 0.04, knee[1], hip[0] + sw * k * 0.22, 0); x.stroke(); };
      leg(step, 0.1); leg(w.lim ? -0.25 - step * 0.2 : -step, 0.095);
      // torso: hunched
      x.lineWidth = k * 0.17; x.beginPath(); x.moveTo(hip[0], hip[1]); x.quadraticCurveTo(hip[0] + k * 0.02, (hip[1] + sh[1]) / 2, sh[0], sh[1]); x.stroke();
      // arms reaching forward, swaying
      const arm = (o, len) => { x.lineWidth = k * 0.07; x.beginPath(); x.moveTo(sh[0], sh[1] + k * 0.04); const ex = sh[0] + k * 0.22 * w.arm, ey = sh[1] + k * (0.1 + o); x.quadraticCurveTo(sh[0] + k * 0.12, sh[1] + k * 0.12, ex, ey); x.lineTo(ex + k * 0.12 * len, ey + k * 0.05 + Math.sin(p * 0.5 + o * 6) * k * 0.03); x.stroke(); };
      arm(0.02 + step * 0.03, 1); arm(0.1 - step * 0.03, w.lim ? 0.4 : 0.9);
      // head, tilted and bobbing
      x.beginPath(); x.ellipse(sh[0] + k * 0.08, sh[1] - k * 0.1 + Math.sin(p * 2) * k * 0.012, k * 0.085, k * 0.1, 0.35 + Math.sin(p) * 0.06, 0, 6.29); x.fill();
      x.restore();
    }
    function draw() {
      if (!x) return; const playing = document.body.classList.contains("playing");
      x.clearRect(0, 0, W, H);
      const sky = x.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, "#0d1418"); sky.addColorStop(0.62, "#141d22"); sky.addColorStop(1, "#090d10"); x.fillStyle = sky; x.fillRect(0, 0, W, H);
      const moon = x.createRadialGradient(W * 0.78, H * 0.18, 0, W * 0.78, H * 0.18, H * 0.35); moon.addColorStop(0, "rgba(190,215,230,.10)"); moon.addColorStop(1, "rgba(190,215,230,0)"); x.fillStyle = moon; x.fillRect(0, 0, W, H);
      const gy = H * 0.86;
      const gh = (i) => gy - Math.sin(i * 1.7) * 6 - (i % 5 === 0 ? 10 : 0), ground = (px) => { const f = px / W * 24, i = Math.floor(f); return gh(i) + (gh(i + 1) - gh(i)) * (f - i); };
      x.fillStyle = "#070a0c"; x.beginPath(); x.moveTo(0, gy); for (let i = 0; i <= 24; i++) x.lineTo(W * i / 24, gh(i)); x.lineTo(W, H); x.lineTo(0, H); x.fill();
      walkers.forEach((w) => walker(w, w.fx * W, ground(w.fx * W) + 3));
      fog.forEach((f) => { const cx = ((f.x + t * f.v) % 1 + 1) % 1 * (W * 1.6) - W * 0.3, cy = f.y * H, r = f.r * Math.max(W, H);
        const gr = x.createRadialGradient(cx, cy, 0, cx, cy, r); gr.addColorStop(0, `rgba(150,170,180,${f.a * (playing ? 0.7 : 1)})`); gr.addColorStop(1, "rgba(150,170,180,0)"); x.fillStyle = gr; x.fillRect(cx - r, cy - r, r * 2, r * 2); });
      if (playing) { x.fillStyle = "rgba(11,15,18,.45)"; x.fillRect(0, 0, W, H); }
    }
    let lastDraw = 0;
    function loop(now) { raf = 0; if (!on) return; const dt = Math.min(0.1, (now - (last || now)) / 1000); last = now; t += dt; if (now - lastDraw > 33) { lastDraw = now; draw(); } raf = requestAnimationFrame(loop); }
    function setMotion(m) { on = !!m && !reduce; document.body.classList.toggle("still", !on); if (on && !raf) { last = 0; raf = requestAnimationFrame(loop); } else draw(); }
    function setDanger(I, health) {   // red glow at the edges: bigger and faster as the danger rises
      const lvl = I >= 0.25 ? 3 : I >= 0.1 ? 2 : I >= 0.03 ? 1 : 0, low = health != null && health < 30 ? 1 : 0;
      const st = document.body.style;
      st.setProperty("--glow-a", [0.10, 0.2, 0.32, 0.45][lvl] + low * 0.08);
      st.setProperty("--glow-size", [40, 60, 90, 120][lvl] + "px"); st.setProperty("--glow-spread", [2, 6, 12, 20][lvl] + "px");
      st.setProperty("--glow-s", [4.5, 3.2, 2, 1.1][lvl] - low * 0.3 + "s");
    }
    if (cv) { window.addEventListener("resize", size); size(); setMotion(on); }
    return { setMotion, setDanger, redraw: draw };
  })();

  // ================================================================ pause-aware clock + pause
  const PAUSE_COOLDOWN = 60;
  let paused = false, pauseStart = 0, pausedTotal = 0, lastResume = -1e9;
  const K = { now: () => performance.now() - pausedTotal - (paused ? performance.now() - pauseStart : 0), paused: () => paused };
  function canPause() { return !paused && (performance.now() - lastResume) / 1000 >= PAUSE_COOLDOWN; }
  function setPause(on) {
    if (!current || current.ending) return;
    if (on && !canPause()) return;
    if (on) { paused = true; pauseStart = performance.now(); sfx("pause"); showVeil(); }
    else if (paused) { pausedTotal += performance.now() - pauseStart; paused = false; lastResume = performance.now(); sfx("resume"); hideVeil(); }
    pauseLabel();
  }
  function pauseLabel() {
    const b = $("pausebtn"); if (!b) return;
    if (!current || current.ending) { b.textContent = "Pause"; b.disabled = true; b.removeAttribute("data-cd"); return; }
    const cd = Math.ceil(PAUSE_COOLDOWN - (performance.now() - lastResume) / 1000);
    if (paused) { b.textContent = "Resume"; b.disabled = false; b.removeAttribute("data-cd"); }
    else if (cd > 0) { b.textContent = "Pause"; b.disabled = true; b.dataset.cd = `${cd}s`; }
    else { b.textContent = "Pause"; b.disabled = false; b.removeAttribute("data-cd"); }
  }
  setInterval(pauseLabel, 500);
  function showVeil() {
    const v = el("div", "paused-veil", `<h2>Paused</h2><p class="hint">The scene is hidden while you're paused. Your stats are in the bar above and your route is below. Pause as long as you like; after you resume, pause is locked for ${PAUSE_COOLDOWN} seconds.</p>`);
    v.id = "veil";
    const tiles = statTiles(current, true); v.appendChild(tiles);
    const m = el("div", "map"); v.appendChild(m); renderMap(m, current);
    const row = el("div", "controls"); const b = el("button", "btn", "Resume (P)"); b.onclick = () => setPause(false);
    const x = el("button", "btn ghost", "Exit to main menu"); row.append(b, x); v.appendChild(row);
    x.onclick = () => {
      row.innerHTML = `<span class="hint">Leave this run? It won't be saved to your past attempts.</span>`;
      const yes = el("button", "btn danger", "Yes, exit"), no = el("button", "btn ghost", "Keep playing");
      yes.onclick = exitToMenu; no.onclick = () => { hideVeil(); showVeil(); }; row.append(yes, no); no.focus();
    };
    $("screen").appendChild(v);
  }
  function hideVeil() { const v = $("veil"); if (v) v.remove(); }
  let gen = 0;   // bumped when a run is abandoned: anything still running from that run stops quietly
  let softPaused = false;
  function softPause(on) {   // the clock stops while a menu or settings window is open (no veil, no cooldown)
    if (on) { if (!paused && current && !current.ending) { paused = true; softPaused = true; pauseStart = performance.now(); } }
    else if (softPaused) { pausedTotal += performance.now() - pauseStart; paused = false; softPaused = false; }
  }
  function openModal(html) { const m = $("modal"), card = $("modal-card"); card.innerHTML = html; m.classList.remove("hidden"); return card; }
  function closeModal() { $("modal").classList.add("hidden"); softPause(false); }
  function confirmMenu() {
    softPause(true);
    const card = openModal(`<h2 style="font-size:26px">Leave this game?</h2><p class="text">Your current game will not be saved. Are you sure you want to go back to the main menu?</p><div class="controls"><button class="btn danger" id="m-yes">Yes, go to the main menu</button><button class="btn ghost" id="m-no">Keep playing</button></div>`);
    card.querySelector("#m-yes").onclick = () => { closeModal(); exitToMenu(); };
    card.querySelector("#m-no").onclick = closeModal; card.querySelector("#m-no").focus();
  }
  function openSettings(target) {
    if (!target) softPause(true); else { $("modal-card").innerHTML = ""; $("modal").classList.add("hidden"); }   // v16: the menu has its own Settings page
    const card = (target ? (html) => { target.innerHTML = html; return target; } : openModal)(`<div class="row" style="justify-content:space-between"><h2 style="font-size:26px">Settings</h2><button class="btn ghost small" id="s-close">Close</button></div>
      <h3 style="font-size:16px;margin:14px 0 6px">Sound</h3>
      <div class="row"><label class="switch"><input type="checkbox" id="s-music"> Music</label><input type="range" id="s-vm" min="0" max="1" step="0.05" aria-label="Music volume"></div>
      <div class="row"><label class="switch"><input type="checkbox" id="s-fx"> Sound effects</label><input type="range" id="s-vf" min="0" max="1" step="0.05" aria-label="Effects volume"></div>
      <div class="hint" id="music-state"></div>
      <h3 style="font-size:16px;margin:14px 0 6px">Display</h3>
      <label class="switch"><input type="checkbox" id="s-metric"> Metric units (°C, km, liters)</label>
      <label class="switch"><input type="checkbox" id="s-relaxed"> Relaxed mode: no timer on choices</label>
      <label class="switch"><input type="checkbox" id="s-motion"> Background motion (fog, walkers, red glow)</label>
      <label class="switch"><input type="checkbox" id="s-howto"> Show "How to play" at the start of each run</label>
      <h3 style="font-size:16px;margin:14px 0 6px">Developer mode</h3>
      <div class="row ${devUnlocked ? "hidden" : ""}" id="dev-lock"><input type="password" id="devpw" placeholder="Password" autocomplete="off" aria-label="Developer password"><button class="btn ghost small" id="devgo" type="button">Unlock</button></div>
      <label class="switch ${devUnlocked ? "" : "hidden"}" id="dev-toggle-row"><input type="checkbox" id="dev-toggle"> Developer mode is ${devAccess ? "on" : "off"}</label>
      <div class="hint" id="devstate">${devUnlocked ? (devAccess ? "Developer mode is on." : "Developer mode is off.") : ""}</div>
      <div id="presenter" class="${devAccess ? "" : "hidden"}"><h3 style="font-size:16px;margin:14px 0 6px">Look up a run</h3>
        <div class="row"><input type="text" id="p-run" maxlength="6" placeholder="Run #, e.g. K7M2Q" aria-label="Run number" style="text-transform:uppercase"><button class="btn small" id="p-run-go" type="button">Show the breakdown</button></div>
        <div class="hint">Every player sees their run number at the top of the game and on the end screen. The breakdown lists the route, every stop, every choice, health changes, and why points were gained or lost.</div>
</div></div>
      <p class="hint" style="margin-top:12px">The game clock is stopped while this window is open.</p>`);
    const q = (id) => card.querySelector(id);
    q("#s-music").checked = snd.music; q("#s-fx").checked = snd.fx; q("#s-vm").value = snd.vm; q("#s-vf").value = snd.vf; q("#s-metric").checked = metric;
    q("#s-music").onchange = (e) => { snd.music = e.target.checked; saveSnd(); if (snd.music) startMusic(); };
    q("#s-fx").onchange = (e) => { snd.fx = e.target.checked; saveSnd(); sfx("select"); };
    q("#s-vm").oninput = (e) => { snd.vm = +e.target.value; saveSnd(); };
    q("#s-vf").oninput = (e) => { snd.vf = +e.target.value; saveSnd(); }; q("#s-vf").onchange = () => sfx("good");
    q("#s-metric").onchange = (e) => setUnits(e.target.checked);
    const rgo = q("#p-run-go"); if (rgo) { rgo.onclick = () => runLookup(q("#p-run").value); q("#p-run").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); runLookup(q("#p-run").value); } }); }
    q("#s-relaxed").checked = relaxed; q("#s-relaxed").onchange = (e) => { relaxed = e.target.checked; store.set("ze_relaxed", relaxed); };
    q("#s-howto").checked = !store.get("ze_skip_tut", false); q("#s-howto").onchange = (e) => { store.set("ze_skip_tut", !e.target.checked); };   // v24.2: opt back in after "don't show again"
    q("#s-motion").checked = motion; q("#s-motion").onchange = (e) => { motion = e.target.checked; store.set("ze_motion", motion); BG.setMotion(motion); };
    q("#devgo").onclick = tryUnlock; q("#devpw").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); tryUnlock(); } });
    q("#dev-toggle").checked = devAccess; q("#dev-toggle").onchange = (e) => setAccess(e.target.checked);
    q("#s-close").onclick = closeModal; musicState();
    if (target) { q("#s-close").remove(); card.querySelectorAll("p.hint").forEach((x) => { if (/game clock is stopped/.test(x.textContent)) x.remove(); }); }
  }
  function exitToMenu() {
    softPaused = false;
    if (paused) { pausedTotal += performance.now() - pauseStart; paused = false; }
    hideVeil(); gen++; current = null; keyHandler = null; keyUpHandler = null; queue.length = 0; healthLog = []; storyWhy = null; group = null; oddsJob++; heartbeatOn = false; document.body.classList.remove("mg-on");
    lastResume = -1e9; pauseLabel(); sfx("click"); showHome(); window.scrollTo(0, 0);
  }
  const stale = (g) => g !== current;
  const never = () => new Promise(() => {});

  // keys: one handler at a time; P pauses; key repeat of Enter/Space ignored
  let keyHandler = null, keyUpHandler = null;
  document.addEventListener("keydown", (e) => {
    if (e.target && e.target.id === "devpw") return;
    if ((e.key === "p" || e.key === "P") && current && !current.ending && !(e.target && e.target.tagName === "INPUT")) { setPause(!paused); e.preventDefault(); return; }
    if (paused) return;
    if (e.repeat && (e.key === "Enter" || e.key === " ")) { if (keyHandler) e.preventDefault(); return; }
    if (keyHandler && keyHandler(e) === true) e.preventDefault();
  });
  document.addEventListener("keyup", (e) => { if (!paused && keyUpHandler && keyUpHandler(e) === true) e.preventDefault(); });

  // ================================================================ sound: music file + synthesized effects
  const snd = store.get("ze_sound", { music: true, fx: true, vm: 0.18, vf: 0.5 });
  const music = $("music"); let musicOK = null, actx = null;
  music.volume = snd.vm;
  let triedJs = false;
  music.addEventListener("error", () => { if (!triedJs) { triedJs = true; loadMusicJs(); return; } musicOK = false; musicState(); });
  music.addEventListener("canplay", () => { musicOK = true; musicState(); });
  // Prefer music.js (the MP3 as base64, played from a blob: URL) when present; otherwise music.mp3 next to the page.
  function loadMusicJs() {
    const sc = document.createElement("script"); sc.src = "music.js";
    sc.onload = () => {
      try {
        if (!window.ZE_MUSIC) return;
        const bin = atob(window.ZE_MUSIC), u8 = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
        const wasPlaying = !music.paused; window.ZE_MUSIC = null;
        music.src = URL.createObjectURL(new Blob([u8], { type: "audio/mpeg" })); musicOK = null; music.load();
        if (wasPlaying || current) startMusic();
      } catch (e) {}
    };
    sc.onerror = () => { musicOK = false; musicState(); };
    document.head.appendChild(sc);
  }
  function musicState() { const ms = $("music-state"); if (!ms) return; ms.textContent = musicOK === false ? "Music file not found: add music.mp3 next to the page." : !music.paused ? "Now playing: music by Liborio Conti" : "Music starts when you click or press a key anywhere."; }
  function startMusic() { if (!snd.music || !music.paused) return; music.volume = snd.vm; const p = music.play(); if (p && p.catch) p.catch(() => {}); }
  music.addEventListener("play", () => { const h = $("music-hint"); if (h) h.classList.add("hidden"); musicState(); });
  function saveSnd() { store.set("ze_sound", snd); music.volume = snd.vm; if (!snd.music) music.pause(); else startMusic(); musicState(); }
  function ac() { if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { actx = null; } } if (actx && actx.state === "suspended") actx.resume(); return actx; }
  function tone(f, d, type = "sine", g = 0.2, slide = 0, delay = 0) {
    const a = ac(); if (!a) return; const t = a.currentTime + delay, o = a.createOscillator(), v = a.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), t + d);
    v.gain.setValueAtTime(0.0001, t); v.gain.exponentialRampToValueAtTime(g * snd.vf, t + 0.01); v.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(v).connect(a.destination); o.start(t); o.stop(t + d + 0.05);
  }
  function noise(d, g = 0.15, hp = 800) {
    const a = ac(); if (!a) return; const n = a.createBufferSource(), buf = a.createBuffer(1, a.sampleRate * d, a.sampleRate), ch = buf.getChannelData(0);
    for (let i = 0; i < ch.length; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / ch.length);
    const f = a.createBiquadFilter(); f.type = "highpass"; f.frequency.value = hp; const v = a.createGain(); v.gain.value = g * snd.vf;
    n.buffer = buf; n.connect(f).connect(v).connect(a.destination); n.start();
  }
  // v14: a crash: tires screech, a heavy hit, then glass shattering and tinkling down
  function crashSound() {
    const a = ac(); if (!a || !snd.fx) return; const t0 = a.currentTime, V = snd.vf;
    // screech: two detuned saws through a narrow band, wobbling, plus scraped rubber noise
    [1450, 1530].forEach((f, i) => {
      const o = a.createOscillator(), bp = a.createBiquadFilter(), v = a.createGain(), lfo = a.createOscillator(), lg = a.createGain();
      o.type = "sawtooth"; o.frequency.setValueAtTime(f, t0); o.frequency.linearRampToValueAtTime(f * 0.82, t0 + 0.75);
      lfo.frequency.value = 23 + i * 7; lg.gain.value = 60; lfo.connect(lg).connect(o.frequency);
      bp.type = "bandpass"; bp.frequency.value = f * 1.6; bp.Q.value = 6;
      v.gain.setValueAtTime(0.0001, t0); v.gain.exponentialRampToValueAtTime(0.06 * V, t0 + 0.05); v.gain.setValueAtTime(0.06 * V, t0 + 0.6); v.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.8);
      o.connect(bp).connect(v).connect(a.destination); o.start(t0); lfo.start(t0); o.stop(t0 + 0.85); lfo.stop(t0 + 0.85);
    });
    bandNoise(0.8, 0.12, 2600, 3);
    // impact at 0.78 s: low thump and a crunch
    const hit = t0 + 0.78;
    { const o = a.createOscillator(), v = a.createGain(); o.type = "sine"; o.frequency.setValueAtTime(95, hit); o.frequency.exponentialRampToValueAtTime(38, hit + 0.35);
      v.gain.setValueAtTime(0.0001, hit); v.gain.exponentialRampToValueAtTime(0.5 * V, hit + 0.01); v.gain.exponentialRampToValueAtTime(0.0001, hit + 0.45); o.connect(v).connect(a.destination); o.start(hit); o.stop(hit + 0.5); }
    setTimeout(() => { noise(0.35, 0.4, 120); bandNoise(0.25, 0.3, 900, 0.8); }, 780);
    // glass: a bright burst, then many short high pings scattering down
    setTimeout(() => { noise(0.3, 0.22, 4200); for (let i = 0; i < 22; i++) tone(3200 + Math.random() * 4200, 0.05 + Math.random() * 0.12, i % 3 ? "triangle" : "sine", 0.03 + Math.random() * 0.03, -400 * Math.random(), Math.random() * 0.9); }, 820);
  }
  // v13.1: a radio connection for the backstory: a filtered hiss underneath, squelch at key-up and release, a tuning sweep, crackles and dropouts
  function radioBed(level) {
    const a = ac(); if (!a || !snd.fx) return { set() {}, dropout() {}, stop() {} };
    const len = a.sampleRate * 2, buf = a.createBuffer(1, len, a.sampleRate), ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
    const n = a.createBufferSource(); n.buffer = buf; n.loop = true;
    const hp = a.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 350;
    const lp = a.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 3200;
    const bp = a.createBiquadFilter(); bp.type = "peaking"; bp.frequency.value = 1700; bp.gain.value = 6;
    const v = a.createGain(); v.gain.value = 0.0001;
    n.connect(hp).connect(lp).connect(bp).connect(v).connect(a.destination); n.start();
    const base = () => level * snd.vf;
    v.gain.exponentialRampToValueAtTime(Math.max(0.0002, base()), a.currentTime + 0.6);
    return {
      set(l) { level = l; v.gain.setTargetAtTime(Math.max(0.0002, base()), a.currentTime, 0.2); },
      dropout(ms) { const t = a.currentTime; v.gain.cancelScheduledValues(t); v.gain.setValueAtTime(0.0002, t); v.gain.setValueAtTime(Math.max(0.0002, base() * 1.6), t + ms / 1000); v.gain.setTargetAtTime(Math.max(0.0002, base()), t + ms / 1000, 0.1); },
      stop() { const t = a.currentTime; v.gain.cancelScheduledValues(t); v.gain.setTargetAtTime(0.0001, t, 0.15); try { n.stop(t + 0.8); } catch (e) {} },
    };
  }
  function bandNoise(d, g, f, q = 1.2) {
    const a = ac(); if (!a || !snd.fx) return; const n = a.createBufferSource(), buf = a.createBuffer(1, Math.max(1, a.sampleRate * d), a.sampleRate), ch = buf.getChannelData(0);
    for (let i = 0; i < ch.length; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / ch.length, 1.5) * (Math.random() < 0.12 ? 2.2 : 1);
    const b = a.createBiquadFilter(); b.type = "bandpass"; b.frequency.value = f; b.Q.value = q; const v = a.createGain(); v.gain.value = g * snd.vf;
    n.buffer = buf; n.connect(b).connect(v).connect(a.destination); n.start();
  }
  const RADIO = {
    squelch: () => { bandNoise(0.22, 0.32, 2200, 0.8); tone(1900, 0.03, "square", 0.03, 0, 0.2); },
    release: () => { bandNoise(0.16, 0.26, 2600, 0.9); },
    crackle: () => { bandNoise(0.05 + Math.random() * 0.1, 0.2, 1500 + Math.random() * 2000, 2); },
    tuneIn: () => { tone(2600, 1.0, "sine", 0.035, -1700); tone(3100, 0.7, "sine", 0.02, -2300, 0.15); bandNoise(1.0, 0.18, 1800, 0.6); },
    alert: () => { tone(853, 0.55, "sine", 0.045); tone(960, 0.55, "sine", 0.045); },
    tick: () => tone(2100 + Math.random() * 200, 0.012, "triangle", 0.018),
    // v14: a broken-signal hiss that holds for the whole scramble, chopping in and out, until the word decodes
    breakHold: () => {
      const a = ac(); if (!a || !snd.fx) return () => {};
      const len = a.sampleRate, buf = a.createBuffer(1, len, a.sampleRate), ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * (Math.random() < 0.06 ? 2.4 : 1);
      const n = a.createBufferSource(); n.buffer = buf; n.loop = true;
      const bp = a.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 1900; bp.Q.value = 0.7;
      const v = a.createGain(), lvl = 0.16 * snd.vf; v.gain.value = 0.0001;
      const lfo = a.createOscillator(), lg = a.createGain(); lfo.type = "square"; lfo.frequency.value = 11 + Math.random() * 6; lg.gain.value = lvl * 0.55;
      lfo.connect(lg).connect(v.gain); n.connect(bp).connect(v).connect(a.destination);
      const t = a.currentTime; v.gain.setTargetAtTime(lvl, t, 0.02); n.start(); lfo.start();
      const wob = setInterval(() => { bp.frequency.setTargetAtTime(1200 + Math.random() * 1800, a.currentTime, 0.05); lfo.frequency.setTargetAtTime(8 + Math.random() * 12, a.currentTime, 0.05); }, 120);
      return () => { clearInterval(wob); const e = a.currentTime; v.gain.cancelScheduledValues(e); v.gain.setTargetAtTime(0.0001, e, 0.04); try { n.stop(e + 0.3); lfo.stop(e + 0.3); } catch (x) {} };
    },
  };
  const SFX = {
    slash: () => { noise(0.18, 0.3, 2400); tone(900, 0.16, "sawtooth", 0.08, -700); }, glass: () => { noise(0.35, 0.3, 3000); tone(1800, 0.12, "triangle", 0.06, -900, 0.05); },
    click: () => tone(900, 0.05, "triangle", 0.12), tick: () => tone(700, 0.04, "square", 0.06), type: () => tone(1200 + Math.random() * 300, 0.025, "square", 0.04),
    select: () => tone(520, 0.08, "triangle", 0.15), good: () => { tone(660, 0.1, "triangle", 0.16); tone(990, 0.14, "triangle", 0.14, 0, 0.08); },
    bad: () => tone(180, 0.22, "sawtooth", 0.12, -60), win: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.18, "triangle", 0.15, 0, i * 0.09)),
    lose: () => [330, 262, 196].forEach((f, i) => tone(f, 0.25, "sine", 0.18, 0, i * 0.14)), lock: () => { noise(0.05, 0.2, 2000); tone(220, 0.09, "square", 0.1); },
    step: () => tone(140, 0.06, "sine", 0.18), creak: () => tone(300, 0.35, "sawtooth", 0.08, -180), thump: () => tone(70, 0.18, "sine", 0.35, -20),
    strike: () => { noise(0.08, 0.25, 600); tone(160, 0.12, "square", 0.12, -80); }, crash: () => crashSound(), bump: () => tone(110, 0.06, "square", 0.08),
    spark: () => noise(0.12, 0.2, 3000), zap: () => { noise(0.25, 0.3, 2500); tone(1800, 0.2, "sawtooth", 0.08, -1500); }, engine: () => tone(60, 0.8, "sawtooth", 0.15, 40),
    beep: () => tone(1000, 0.08, "square", 0.08), alarm: () => [0, 0.18, 0.36].forEach((d) => tone(880, 0.12, "square", 0.1, 0, d)), dial: () => tone(1500, 0.02, "square", 0.04),
    static: () => noise(0.4, 0.12, 1500), stitch: () => tone(1300, 0.03, "triangle", 0.08), countdown: () => tone(440, 0.1, "sine", 0.18), go: () => tone(880, 0.18, "sine", 0.2),
    heartbeat: () => { tone(62, 0.12, "sine", 0.5); tone(58, 0.12, "sine", 0.4, 0, 0.2); },
    pause: () => tone(400, 0.12, "sine", 0.12, -150), resume: () => tone(300, 0.12, "sine", 0.12, 200), infected: () => [220, 207].forEach((f, i) => tone(f, 0.5, "sawtooth", 0.08, 0, i * 0.2)),
  };
  function sfx(name) { if (snd.fx && SFX[name]) try { SFX[name](); } catch (e) { /* audio blocked */ } }

  // ================================================================ units
  const uT = (f, d = 1) => (metric ? ((f - 32) * 5 / 9).toFixed(d) + "°C" : f.toFixed(d) + "°F");
  const uD = (mi, d = 0) => (metric ? fmt(mi * 1.609344, d) + " km" : fmt(mi, d) + " mi");
  const uDn = (mi) => (metric ? fmt(mi * 1.609344) : fmt(mi));
  const uV = (gal, d = 1) => (metric ? (gal * 3.785411).toFixed(d) + " L" : gal.toFixed(d) + " gal");
  // Story text: every unit is wrapped in a span holding both versions, so the °F/°C switch updates it in place.
  const NUMW = { a: 1, one: 1, two: 2, three: 3, four: 4, five: 5, "half a": 0.5, "a quarter": 0.25, quarter: 0.25 };
  const num = (v) => parseFloat(String(v).replace(/,/g, ""));
  const r1 = (v) => (Math.abs(v) < 10 ? (Math.round(v * 10) / 10).toString() : fmt(v));
  const UNIT_RULES = [
    [/(-?\d+(?:\.\d+)?)\s?°F/g, (m, v) => ((+v - 32) * 5 / 9).toFixed(0) + "°C"],
    [/(\d+) degrees (colder|warmer)/g, (m, v, w) => Math.round(+v * 5 / 9) + " °C " + w],
    [/(\d[\d,]*(?:\.\d+)?)(\s|-)(miles?|mi)\b/g, (m, v, sp) => r1(num(v) * 1.609344) + sp + (sp === "-" ? "kilometer" : "km")],
    [/(\d[\d,]*(?:\.\d+)?)(\s|-)(gallons?|gal)\b/g, (m, v, sp) => r1(num(v) * 3.785411) + sp + (sp === "-" ? "liter" : "L")],
    [/(\d+(?:\.\d+)?)(\s|-)(feet|foot|ft)\b/g, (m, v, sp) => r1(+v * 0.3048) + sp + (sp === "-" ? "meter" : "m")],
    [/(\d+(?:\.\d+)?)(\s|-)(inches|inch)\b/g, (m, v, sp) => r1(+v * 2.54) + sp + "cm"],
    [/(\d+)\s?mph\b/g, (m, v) => fmt(+v * 1.609344) + " km/h"],
    [/(\d+)\s?mpg\b/g, (m, v) => (+v * 0.425144).toFixed(1) + " km/L"],
    [/\b(half a|a quarter|quarter|a|one|two|three|four|five)( |-)(miles?)\b/g, (m, w, sp) => r1(NUMW[w] * 1.609344) + " km"],
    [/\b(a|one|two|three)( )(inches|inch)\b/g, (m, w) => r1(NUMW[w] * 2.54) + " cm"],
    [/\ba gallon or two\b/g, () => "4 to 8 liters"],
    [/\b(a)( )(gallon)\b/g, () => "4 L"],
  ];
  const UNIT_RE = new RegExp(UNIT_RULES.map(([re]) => "(?:" + re.source + ")").join("|"), "g");
  function convOne(m) { for (const [re, f] of UNIT_RULES) { const r = new RegExp("^(?:" + re.source + ")$"); const mm = m.match(r); if (mm) return f(...mm); } return m; }
  function convText(s) { s = String(s); return metric ? s.replace(UNIT_RE, convOne) : s; }
  // whole numbers for health, food, water and points everywhere text comes from the engine (fuel and hours keep one decimal)
  const WHOLE = (s) => String(s).replace(/([+\-−]?)(\d+\.\d+)(\s*(?:health|food|water|bonus points|points|pts)\b)/g, (m, sg, n, rest) => sg + Math.round(+n) + rest)
    .replace(/(\d+\.\d{2,})(\s*(?:gal|gallons|h\b|hours|miles|mi\b))/g, (m, n, rest) => (+n).toFixed(1) + rest);
  const T = (s) => esc(WHOLE(s)).replace(UNIT_RE, (m) => { const c = convOne(m); return c === m ? m : `<span class="u" data-i="${m}" data-m="${c}">${metric ? c : m}</span>`; });
  const U = (f, ...a) => { const m0 = metric; metric = false; const i = f(...a); metric = true; const m = f(...a); metric = m0; return `<span class="u" data-i="${esc(i)}" data-m="${esc(m)}">${esc(m0 ? m : i)}</span>`; };
  const UL = (us, si) => `<span class="u" data-i="${esc(us)}" data-m="${esc(si)}">${esc(metric ? si : us)}</span>`;
  function setUnits(m) {
    metric = m; store.set("ze_metric", metric);
    document.querySelectorAll("span.u").forEach((sp) => (sp.textContent = metric ? sp.dataset.m : sp.dataset.i));
    if (current) hud(current); else if (!$("title").classList.contains("hidden")) titleScreen();
  }

  // ================================================================ developer mode
  const DEV_HASH = "67ad69dd5b96051c542b083bebafc6be5be0ace4a70e5fecab20c816f0d4aff4";   // SHA-256 only: a convenience lock, not security
  function sha256(ascii) {
    const rr = (v, n) => (v >>> n) | (v << (32 - n)), maxWord = 2 ** 32, words = [], bitLen = ascii.length * 8;
    let hash = [], k = [], pc = 0, result = ""; const comp = {};
    for (let c = 2; pc < 64; c++) if (!comp[c]) { for (let i = 0; i < 313; i += c) comp[i] = c; hash[pc] = (Math.pow(c, 0.5) * maxWord) | 0; k[pc++] = (Math.pow(c, 1 / 3) * maxWord) | 0; }
    ascii += "\x80"; while (ascii.length % 64 - 56) ascii += "\x00";
    for (let i = 0; i < ascii.length; i++) { const j = ascii.charCodeAt(i); if (j >> 8) return ""; words[i >> 2] |= j << ((3 - i) % 4) * 8; }
    words[words.length] = (bitLen / maxWord) | 0; words[words.length] = bitLen;
    for (let j = 0; j < words.length;) {
      const w = words.slice(j, (j += 16)), old = hash; hash = hash.slice(0, 8);
      for (let i = 0; i < 64; i++) {
        const w15 = w[i - 15], w2 = w[i - 2], a = hash[0], e = hash[4];
        const t1 = hash[7] + (rr(e, 6) ^ rr(e, 11) ^ rr(e, 25)) + ((e & hash[5]) ^ (~e & hash[6])) + k[i] + (w[i] = i < 16 ? w[i] : (w[i - 16] + (rr(w15, 7) ^ rr(w15, 18) ^ (w15 >>> 3)) + w[i - 7] + (rr(w2, 17) ^ rr(w2, 19) ^ (w2 >>> 10))) | 0);
        const t2 = (rr(a, 2) ^ rr(a, 13) ^ rr(a, 22)) + ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
        hash = [(t1 + t2) | 0].concat(hash); hash[4] = (hash[4] + t1) | 0;
      }
      for (let i = 0; i < 8; i++) hash[i] = (hash[i] + old[i]) | 0;
    }
    for (let i = 0; i < 8; i++) for (let j = 3; j + 1; j--) { const b = (hash[i] >> (j * 8)) & 255; result += (b < 16 ? "0" : "") + b.toString(16); }
    return result;
  }
  function setDev(on) {
    dev = !!on && devUnlocked; document.body.classList.toggle("devmode", dev);

    const pr = $("presenter"); if (pr) pr.classList.toggle("hidden", !devAccess);
    presenterMenu(devAccess || dev || presenter);   // v18.3: the Jump to a screen menu shows as soon as developer mode is on, no run needed
    if (current) { hud(current); if (dev) computeOdds(current); }
  }
  function setAccess(on) {   // v18.4: the developer's own on/off switch (separate from Player view / Dev view for a run)
    devAccess = !!on && devUnlocked; document.body.classList.toggle("dev-access", devAccess);
    if (!devAccess) setPresenter(false);
    setDev(devAccess);
    const t = $("dev-toggle"); if (t) { t.checked = devAccess; $("dev-toggle-row").lastChild.textContent = devAccess ? " Developer mode is on" : " Developer mode is off"; }
    const ds = $("devstate"); if (ds) ds.textContent = devAccess ? "Developer mode is on." : "Developer mode is off.";
    presenterMenu(devAccess);
    const sb = $("dev-start"); if (sb) sb.querySelectorAll("[data-view]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.view === devView));
  }
  function tryUnlock() {
    if (sha256($("devpw").value) === DEV_HASH) { devUnlocked = true; $("dev-lock").classList.add("hidden"); $("dev-toggle-row").classList.remove("hidden"); setAccess(true); sfx("good"); }
    else { $("devstate").textContent = "Wrong password."; sfx("bad"); }
    $("devpw").value = "";
  }

  // ================================================================ map: real state outlines (datamaps US topology via topojson)
  const ABBR = { Alabama: "AL", Arizona: "AZ", Arkansas: "AR", California: "CA", Colorado: "CO", Connecticut: "CT", Delaware: "DE", "District of Columbia": "DC", Florida: "FL", Georgia: "GA", Idaho: "ID", Illinois: "IL", Indiana: "IN", Iowa: "IA", Kansas: "KS", Kentucky: "KY", Louisiana: "LA", Maine: "ME", Maryland: "MD", Massachusetts: "MA", Michigan: "MI", Minnesota: "MN", Mississippi: "MS", Missouri: "MO", Montana: "MT", Nebraska: "NE", Nevada: "NV", "New Hampshire": "NH", "New Jersey": "NJ", "New Mexico": "NM", "New York": "NY", "North Carolina": "NC", "North Dakota": "ND", Ohio: "OH", Oklahoma: "OK", Oregon: "OR", Pennsylvania: "PA", "Rhode Island": "RI", "South Carolina": "SC", "South Dakota": "SD", Tennessee: "TN", Texas: "TX", Utah: "UT", Vermont: "VT", Virginia: "VA", Washington: "WA", "West Virginia": "WV", Wisconsin: "WI", Wyoming: "WY" };
  function albers(lon, lat) {
    const r = Math.PI / 180, p1 = 29.5 * r, p2 = 45.5 * r, p0 = 23 * r, l0 = -96 * r, n = (Math.sin(p1) + Math.sin(p2)) / 2, Cc = Math.cos(p1) ** 2 + 2 * n * Math.sin(p1);
    const rho0 = Math.sqrt(Cc - 2 * n * Math.sin(p0)) / n, rho = Math.sqrt(Cc - 2 * n * Math.sin(lat * r)) / n, th = n * (lon * r - l0);
    return [rho * Math.sin(th), rho0 - rho * Math.cos(th)];
  }
  const VB = { w: 960, h: 600 };
  const BOX = (() => { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let lon = -125; lon <= -66.5; lon += 0.5) for (const lat of [24.3, 49.4, 37]) { const [x, y] = albers(lon, lat); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return { x0, x1, y0, y1 }; })();
  const sc = Math.min((VB.w - 30) / (BOX.x1 - BOX.x0), (VB.h - 30) / (BOX.y1 - BOX.y0));
  const proj = (lon, lat) => { const [x, y] = albers(lon, lat); return [15 + (x - BOX.x0) * sc + ((VB.w - 30) - (BOX.x1 - BOX.x0) * sc) / 2, VB.h - 15 - (y - BOX.y0) * sc - ((VB.h - 30) - (BOX.y1 - BOX.y0) * sc) / 2]; };
  let STATES = null, statesTried = false; const STATE_C = {};
  async function loadStates() {
    if (STATES || statesTried) return STATES;
    const local = window.__ZE_STATES;   // v16: bundled outlines (us-states.js), so the map works without internet
    if (!local) for (let i = 0; i < 40 && !(window.topojson && window.Datamap && window.Datamap.prototype.usaTopo); i++) await sleep(150);
    statesTried = true;
    try {
      const feats = local ? local.map((f) => ({ id: f.id, properties: { name: f.name }, geometry: { type: "MultiPolygon", coordinates: f.p } }))
        : (() => { const topo = window.Datamap.prototype.usaTopo, key = Object.keys(topo.objects)[0]; return window.topojson.feature(topo, topo.objects[key]).features; })();
      STATES = feats.filter((f) => f.id !== "AK" && f.id !== "HI" && f.geometry).map((f) => {
        const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
        let big = polys[0][0]; polys.forEach((pl) => { if (pl[0].length > big.length) big = pl[0]; });   // label at the main ring's average point
        const pp = big.map(([lo, la]) => proj(lo, la)); STATE_C[f.id] = [pp.reduce((a, q) => a + q[0], 0) / pp.length, pp.reduce((a, q) => a + q[1], 0) / pp.length];
        const d = polys.map((poly) => poly.map((ring) => "M" + ring.map(([lo, la]) => proj(lo, la).map((v) => v.toFixed(1)).join(",")).join("L") + "Z").join("")).join("");
        return { id: f.id, name: (f.properties && f.properties.name) || f.id, d };
      });
    } catch (e) { STATES = null; }
    return STATES;
  }
  const routeStops = (code, m) => (m === 5 ? B.world.routes5[code] : B.world.routes[code]);
  function statesOf(stops) { return new Set(stops.map((s) => ABBR[B.world.counties[s.geoid].state]).filter(Boolean)); }
  // The view box: the whole country, or zoomed to a route's bounding box (kept at the map's 8:5 shape).
  function viewFor(stops) {
    if (!stops) return [0, 0, VB.w, VB.h];
    const pts = stops.map((s) => proj(s.lon, s.lat)); let x0 = Math.min(...pts.map((p) => p[0])), x1 = Math.max(...pts.map((p) => p[0])), y0 = Math.min(...pts.map((p) => p[1])), y1 = Math.max(...pts.map((p) => p[1]));
    let w = Math.max(160, (x1 - x0) * 1.3), h = Math.max(100, (y1 - y0) * 1.3); if (w / h > VB.w / VB.h) h = w * VB.h / VB.w; else w = h * VB.w / VB.h;
    w = Math.min(w, VB.w); h = Math.min(h, VB.h);
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; return [clamp(cx - w / 2, 0, VB.w - w), clamp(cy - h / 2, 0, VB.h - h), w, h];
  }
  function svgMap(opts) {
    const v = opts.view || [0, 0, VB.w, VB.h], z = v[2] / VB.w, n = (x) => (x * z).toFixed(2);   // z keeps lines, dots and labels the same size on screen
    const parts = [`<svg viewBox="${v.map((q) => q.toFixed(1)).join(" ")}" role="img" aria-label="${esc(opts.label || "Route map")}">`];
    if (STATES) parts.push(STATES.map((s) => `<path d="${s.d}" fill="${opts.hi && opts.hi.has(s.id) ? "#22313c" : "#172028"}" stroke="#33434f" stroke-width="${n(1)}"><title>${esc(s.name)}</title></path>`).join(""));
    else parts.push(`<rect width="${VB.w}" height="${VB.h}" fill="#141b21" rx="18"/>`);
    if (STATES && z < 0.8 && opts.hi) STATES.filter((s) => opts.hi.has(s.id)).forEach((s) => { const c = STATE_C[s.id]; if (c) parts.push(`<text x="${c[0].toFixed(1)}" y="${c[1].toFixed(1)}" fill="#5d7180" font-size="${n(22)}" font-weight="800" text-anchor="middle" font-family="Inter">${s.id}</text>`); });
    for (const r of opts.routes) {
      const pts = r.stops.map((s) => proj(s.lon, s.lat)), d = "M" + (r.line || r.stops).map((s) => proj(s.lon, s.lat)).map((p) => p.map((v) => v.toFixed(1)).join(",")).join("L");   // v14: the line can bend through towns between stops
      parts.push(`<path d="${d}" fill="none" stroke="${r.color}" stroke-width="${n(r.w || 3)}" stroke-linecap="round" stroke-linejoin="round" opacity="${r.op || 0.9}" ${r.dash ? `stroke-dasharray="${r.dash.split(" ").map((q) => n(+q)).join(" ")}"` : ""}/>`);
      if (r.dots) pts.forEach((p, i) => { const last = i === pts.length - 1; parts.push(`<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${n(last ? 9 : 7)}" fill="${r.dotColors ? r.dotColors[i] : last ? "#4fd1a1" : "#eef2f4"}" stroke="${last ? "#4fd1a1" : "#0b0f12"}" stroke-width="${n(last ? 3 : 2)}"><title>${esc(r.stops[i].label)}</title></circle>`); if (r.labels) parts.push(`<text x="${(p[0] + 10 * z).toFixed(1)}" y="${(p[1] - 10 * z).toFixed(1)}" fill="#eef2f4" font-size="${n(18)}" font-weight="700" font-family="Inter">${last ? "SAFE" : i + 1}</text>`); });
      if (r.start) { const p = pts[0]; parts.push(`<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${n(6)}" fill="${r.color}"/>`); }
    }
    if (opts.forks) {   // v9: each fork choice drawn as its own lettered path (simple curves, not exact road shapes)
      const F = opts.forks, [x0, y0] = F.from, [x1, y1] = F.to, dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
      const fs = L * 0.07, sw = L * 0.014;
      parts.push(`<circle cx="${x0.toFixed(1)}" cy="${y0.toFixed(1)}" r="${(sw * 1.6).toFixed(1)}" fill="#eef2f4"/><circle cx="${x1.toFixed(1)}" cy="${y1.toFixed(1)}" r="${(sw * 1.8).toFixed(1)}" fill="#4fd1a1"/>`);
      F.roads.forEach((r, i) => {
        const b = r.bend * L * FORK_SPREAD, cx = (x0 + x1) / 2 + nx * b, cy = (y0 + y1) / 2 + ny * b, mx = (x0 + 2 * cx + x1) / 4, my = (y0 + 2 * cy + y1) / 4;
        const tw = r.label.length * fs * 0.56 + fs * 0.9;
        parts.push(`<g class="fork-road" data-i="${i}"><path d="M${x0.toFixed(1)},${y0.toFixed(1)}Q${cx.toFixed(1)},${cy.toFixed(1)} ${x1.toFixed(1)},${y1.toFixed(1)}" fill="none" stroke="${r.color}" stroke-width="${sw.toFixed(2)}" stroke-linecap="round"/>
          <rect x="${(mx - tw / 2).toFixed(1)}" y="${(my - fs * 0.8).toFixed(1)}" width="${tw.toFixed(1)}" height="${(fs * 1.6).toFixed(1)}" rx="${(fs * 0.4).toFixed(1)}" fill="#0b0f12" stroke="${r.color}" stroke-width="${(sw * 0.5).toFixed(2)}"/>
          <text x="${mx.toFixed(1)}" y="${(my + fs * 0.36).toFixed(1)}" fill="#eef2f4" font-size="${fs.toFixed(1)}" font-weight="800" text-anchor="middle" font-family="Inter">${esc(r.label)}</text></g>`);
      });
    }
    if (opts.me) parts.push(`<circle cx="${opts.me[0].toFixed(1)}" cy="${opts.me[1].toFixed(1)}" r="${n(16)}" fill="rgba(255,91,79,.25)"><animate attributeName="r" values="${n(10)};${n(20)};${n(10)}" dur="1.8s" repeatCount="indefinite"/></circle><circle cx="${opts.me[0].toFixed(1)}" cy="${opts.me[1].toFixed(1)}" r="${n(8)}" fill="#ff5b4f" stroke="#fff" stroke-width="${n(2)}"/>`);
    parts.push("</svg>"); return parts.join("");
  }
  let mapZoom = store.get("ze_mapzoom2", "near");
  function zoomButton(box, rerender) {
    const b = el("button", "btn ghost small mapzoom", mapZoom === "near" ? "Show whole route" : "Zoom to next stop"); b.type = "button";
    b.onclick = () => { mapZoom = mapZoom === "near" ? "route" : "near"; store.set("ze_mapzoom2", mapZoom); sfx("click"); rerender(); };
    box.appendChild(b);
  }
  let statesLoading = null, lastHero = null;
  function kickStates() { if (!statesLoading) statesLoading = loadStates().then(() => { if (current) { renderMap($("map"), current); const v = document.querySelector("#veil .map"); if (v) renderMap(v, current); } else heroMap(lastHero); }); }
  const DCOL = { Low: "#4fd1a1", Moderate: "#7cc4ff", High: "#e8c27a", Severe: "#ff5b4f" };
  let forkView = null;   // set while a fork is on screen
  const FORK_COL = ["#ff5b4f", "#7cc4ff", "#e8c27a", "#b49cff", "#4fd1a1", "#ff8f7a"];
  function safetyTag(o) {   // v10: one plain tag per road, from its danger and crash risk (no percentages)
    const n = String(o.note || ""), x = o.x || {}, dm = /danger ×([\d.]+)/.exec(n);
    const d = x.danger || (dm ? +dm[1] : 1), c = x.crash || (/crash chance doubles/.test(n) ? 2 : 1), v = d * Math.sqrt(c);
    return v < 0.95 ? "Safer" : v > 1.05 ? "Riskier" : "Average";
  }
  function forkLabel(o, letter) {
    const n = String(o.note || ""), h = /([+−-]\s?\d+(?:\.\d+)?)\s?h\b/.exec(n);
    const hours = h ? `${h[1].replace("-", "−").replace(/\s/, "")} h` : /On schedule|^No cost/.test(n) ? "on time" : "";
    return [letter, hours].filter(Boolean).join(" · ");   // v11: time only; the player judges the risk
  }
  function setForkView(g, s, shown) {
    if (!s || s.from == null || !g.stops[s.from + 1]) { forkView = null; return; }
    const bends = [0, 1, -1, 2, -2, 2.6];
    forkView = { g, k: s.from, roads: shown.map((o, i) => ({ label: forkLabel(o, "ABCDEFG"[i]), color: FORK_COL[i % FORK_COL.length], bend: bends[i] || 0 })) };
  }
  const FORK_SPREAD = 0.34;
  function forkBox(from, to, roads) {   // a view that holds every curve and label, with the map's shape
    const [x0, y0] = from, [x1, y1] = to, dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
    const xs = [x0, x1], ys = [y0, y1];
    roads.forEach((r) => { const b = r.bend * L * FORK_SPREAD * 0.6; xs.push((x0 + x1) / 2 + nx * b); ys.push((y0 + y1) / 2 + ny * b); });
    let bx0 = Math.min(...xs), bx1 = Math.max(...xs), by0 = Math.min(...ys), by1 = Math.max(...ys);
    let w = Math.max(60, (bx1 - bx0) * 1.35), h = Math.max(40, (by1 - by0) * 1.5); if (w / h > VB.w / VB.h) h = w * VB.h / VB.w; else w = h * VB.w / VB.h;
    const cx = (bx0 + bx1) / 2, cy = (by0 + by1) / 2; return [cx - w / 2, cy - h / 2, w, h];
  }
  function highlightFork(i) { document.querySelectorAll(".fork-road").forEach((r) => r.classList.toggle("dim", i != null && +r.dataset.i !== i)); }
  function renderMap(box, g) {
    kickStates();
    const stops = g.stops, pts = stops.map((s) => proj(s.lon, s.lat));
    let k = 0; while (k < stops.length - 1 && stops[k + 1].cum_mi <= g.miles + 1e-6) k++;
    const f = k < stops.length - 1 ? (g.miles - stops[k].cum_mi) / Math.max(1e-9, stops[k + 1].cum_mi - stops[k].cum_mi) : 0;
    // v14: each leg bends through the town its between-stops scene names (Dallas, Memphis...), and you sit in that town at the halfway point
    const WP = ((B.waypoints || {})[g.mode === 5 ? "5" : "7"] || {})[g.code] || {};
    const wpOf = (i) => (i < stops.length - 1 && WP[i] ? WP[i] : null);
    const line = []; stops.forEach((s, i) => { line.push({ lon: s.lon, lat: s.lat, label: s.label }); const w = wpOf(i); if (w) line.push({ lon: w.lon, lat: w.lat, label: w.name }); });
    const lerp = (a, b, t) => ({ lon: a.lon + (b.lon - a.lon) * t, lat: a.lat + (b.lat - a.lat) * t, label: "you" });
    const nextS = stops[k + 1] || stops[k], w = wpOf(k);
    const meLL = !(k < stops.length - 1) ? { lon: stops[k].lon, lat: stops[k].lat, label: "you" } : w ? (f <= 0.5 ? lerp(stops[k], w, f * 2) : lerp(w, nextS, (f - 0.5) * 2)) : lerp(stops[k], nextS, f);
    const me = proj(meLL.lon, meLL.lat);
    const driven = []; stops.slice(0, k + 1).forEach((s, i) => { driven.push({ lon: s.lon, lat: s.lat, label: s.label }); const ww = wpOf(i); if (ww && (i < k || f > 0.5)) driven.push({ lon: ww.lon, lat: ww.lat }); });
    const tk = Math.min(stops.length - 1, k + 1), words = stops.map((s, i) => Z.dangerWord(g.local(g.stopPlace(i))[2]));
    const fv = forkView && forkView.g === g && stops[forkView.k + 1] ? forkView : null;
    const view = fv ? forkBox(pts[fv.k], pts[fv.k + 1], fv.roads) : mapZoom === "near" ? viewFor([meLL, stops[tk], stops[k]]) : mapZoom === "route" ? viewFor(stops) : null;
    box.innerHTML = svgMap({ label: `Route from ${g.city.start} to ${g.city.end}`, hi: statesOf(stops), view,
      forks: fv ? { from: pts[fv.k], to: pts[fv.k + 1], roads: fv.roads } : null,
      routes: [{ stops, line, color: "#7cc4ff", w: 3, op: 0.55, dash: "8 8", dots: true, labels: true, dotColors: words.map((w, i) => (i === stops.length - 1 ? "#0b0f12" : DCOL[w])) }, { stops: driven.concat([meLL]), color: "#ff5b4f", w: 5, op: 1 }], me });
    box.classList.add("zoomable");
    if (!fv) zoomButton(box, () => { if (current) { renderMap($("map"), current); const v = document.querySelector("#veil .map"); if (v) renderMap(v, current); } });
    if (box.id === "map") {
      const atStop = g.place.a === g.place.b, here = atStop ? stops[g.place.a].label : `Between ${stops[g.place.a].label} and ${stops[g.place.b].label}`;
      const tgt = atStop ? Math.min(stops.length - 1, g.place.a + 1) : g.place.b, left = Math.max(0, stops[tgt].cum_mi - g.miles);
      const nm = $("next-mi"), tm = $("total-mi");   // v13: next stop and the whole journey
      if (nm) { const done = g.miles >= g.totalMi - 1e-6; nm.innerHTML = done ? "–" : U(uD, left); $("next-where").textContent = done ? "You've arrived" : `${stops[tgt].label} · ${words[tgt]} danger`;
        tm.innerHTML = U(uD, Math.max(0, g.totalMi - g.miles)); $("total-where").textContent = `to the ${g.city.end} safe zone`; }
      $("locs").innerHTML = `<div><span>Current location:</span> <b>${esc(here)}</b></div>` + (g.miles < g.totalMi - 1e-6 ? `<div><span>Target location:</span> <b>${esc(stops[tgt].label)}</b> <span>· ${U(uD, left)} · ${esc(words[tgt])} danger</span></div>` : `<div><b>You've reached the safe zone.</b></div>`);
      $("map-note").innerHTML = (fv ? `<div class="forknote">Your choices are drawn as lettered paths to ${esc(stops[fv.k + 1].label)}. Each shows how much time it takes. They are simple paths, not exact road shapes.</div>` : "") + `<div class="dkey">${Object.entries(DCOL).map(([w, c]) => `<span><i style="background:${c}"></i>${w}</span>`).join("")}<span>Dots: danger at each stop right now</span></div>` + (g.__ahead && g.__ahead.length ? `<div class="ahead"><b>Your map shows ahead:</b> ${g.__ahead.map(esc).join(" · ")}</div>` : "") + (STATES ? "" : `<div>State outlines didn't load (they come from cdn.jsdelivr.net); the route is still drawn to scale.</div>`);
    }
  }

  // ================================================================ title screen
  // v16: menu screens. Every move between them fades to black and back.
  const SCREENS = ["home", "title", "legends-screen", "settings-screen", "credits-screen", "towns-screen"];
  function menuReset() { document.body.classList.remove("bitten", "bitten-hot");
    document.body.classList.remove("end-on", "playing"); demo = null; demoBar(false);
    $("game").classList.add("hidden"); keyHandler = null; BG.setDanger(0);
  }
  function showOnly(id) { menuReset(); SCREENS.forEach((x) => $(x).classList.toggle("hidden", x !== id)); window.scrollTo(0, 0); }
  let fading = false;
  async function fadeSwap(fn) {
    const f = $("fade-black"); if (!f || fading) { fn(); return; }
    fading = true; f.classList.add("on"); await sleep(360);
    try { await fn(); } finally { await sleep(80); f.classList.remove("on"); await sleep(360); fading = false; }
  }
  function showHome(fade) { const go = () => { showOnly("home"); musicState(); }; return fade === false ? go() : fadeSwap(go); }
  function goStart() { return fadeSwap(() => titleScreen()); }
  function goLegends() { return fadeSwap(async () => { showOnly("legends-screen"); await legendsPage(); }); }
  function goSettings() { return fadeSwap(() => { showOnly("settings-screen"); openSettings($("settings-page")); }); }
  function goCredits() { return fadeSwap(() => { showOnly("credits-screen"); }); }
  function goHowTo() { return fadeSwap(() => { tutorial({ menu: true }); }); }
  async function legendsPage() {
    const box = $("leg-top"); box.innerHTML = `<p class="hint">Loading…</p>`;
    const A = await allAttempts();
    const top = A.list.filter((r) => r.score != null).sort((a, b) => b.score - a.score).slice(0, 10);
    const route = (code) => { const c = B.content.cities.find((x) => x.code === code); return c ? `${c.start} → ${c.end}` : code; };
    box.innerHTML = top.length ? `<table><thead><tr><th>#</th><th class="sc">Score</th><th>Run #</th><th>Game</th><th>Days survived</th><th>Route</th><th>Ending</th></tr></thead><tbody>${top.map((r, i) =>
      `<tr class="r${i + 1}"><td class="rk">${i + 1}</td><td class="sc">${fmt(r.score)}</td><td class="run">${r.run ? "#" + esc(String(r.run).toUpperCase()) : "–"}</td><td>${r.mode}-day${r.hard ? " · Hard" : ""}</td><td>${r.days != null ? `${(Math.round(r.days * 10) / 10).toFixed(1)} of ${r.mode}` : "–"}</td><td>${esc(route(r.city))}</td><td class="hint">${esc(END_NAME[r.ending] || r.ending || "")}</td></tr>`).join("")}</tbody></table>`
      : `<p class="hint" style="margin-top:10px">No scores yet. Finish a 5-day or 7-day game and your best 10 show up here.</p>`;
    const badges = store.get("ze_badges", []), all = Object.entries(BADGE_NAMES);
    $("leg-badge-count").textContent = `${all.filter(([k]) => badges.includes(k)).length} of ${all.length} earned`;
    $("leg-badges").innerHTML = all.map(([k, n]) => { const got = badges.includes(k);
      return `<div class="bdg ${got ? "got" : ""}"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="${got ? "#e8c27a" : "#4a5560"}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="9" r="6"/><path d="M8.5 14.5L7 22l5-3 5 3-1.5-7.5"/></svg>${esc(n)}<span>${got ? "Earned" : "Locked"}</span></div>`; }).join("");
  }
  async function titleScreen() {
    showOnly("title");
    $("m7").setAttribute("aria-pressed", !playDemo && mode === 7); $("m5").setAttribute("aria-pressed", !playDemo && mode === 5); $("mDemo").setAttribute("aria-pressed", playDemo);
    const sg = $("start-go"), sh = $("start-hint");
    const refreshStart = () => { sg.disabled = !selCity; const c = selCity && B.content.cities.find((x) => x.code === selCity); sh.textContent = c ? `${playDemo ? "Demo" : mode + "-day game"} · ${c.start} to ${c.end}` : "Pick a route first."; };
    sg.onclick = () => { if (!selCity) return;
      if (devAccess) { setPresenter(true); setDev(devView === "dev"); walkCity = selCity; startGame(selCity, { walk: true, playerDemo: playDemo }); return; }   // v18.4: developer runs: Player view or Dev view, never saved
      startGame(selCity, { playerDemo: playDemo }); };
    const ds = $("dev-start"); if (ds) { ds.querySelectorAll("[data-view]").forEach((b) => { b.setAttribute("aria-pressed", b.dataset.view === devView); b.onclick = () => { devView = b.dataset.view; sfx("select"); ds.querySelectorAll("[data-view]").forEach((x) => x.setAttribute("aria-pressed", x === b)); }; });
      $("dev-skip").onclick = () => { sfx("select"); startDemo(); }; }
    const box = $("cities"); box.innerHTML = "";
    const content = mode === 5 && !playDemo ? B.content5 : B.content;
    for (const c of content.cities) {
      const stops = routeStops(c.code, playDemo ? 7 : mode), first = B.world.counties[stops[0].geoid], st = B.world.stations[stops[0].station];
      const b = el("button", "city", `<span class="from">${esc(c.start)}</span><span class="to">to ${esc(c.end)}</span><span class="meta">${uD(stops[stops.length - 1].cum_mi)} · January ${uT(st.tavg_f, 0)}</span>`);
      b.setAttribute("aria-pressed", selCity === c.code);
      b.onclick = () => { if (store.get("ze_test_quick", false)) return startGame(c.code, { noIntro: true, playerDemo: playDemo });   // automated tests only
        selCity = c.code; sfx("select"); box.querySelectorAll(".city").forEach((x) => x.setAttribute("aria-pressed", x === b)); heroMap(c.code); refreshStart(); };
      b.ondblclick = () => { selCity = c.code; startGame(c.code, { playerDemo: playDemo }); };
      b.onmouseenter = () => { heroMap(c.code); legendCity = c.code; legends(); };
      box.appendChild(b);
    }
    heroMap(selCity); legends(); progressPanel(); refreshStart();
    $("players").value = players; $("players-n").textContent = players;
  }
  function heroMap(code) {
    lastHero = code; kickStates();
    const COLS = ["#7cc4ff", "#e8c27a", "#b49cff", "#4fd1a1", "#ff8f7a", "#9ad0c2", "#f2a6d0"];
    const routes = B.content.cities.map((c, i) => ({ stops: routeStops(c.code, mode), color: COLS[i], w: code === c.code ? 6 : 2.5, op: code && code !== c.code ? 0.25 : 0.95, start: true, dots: code === c.code }));
    $("hero-map").innerHTML = svgMap({ label: "The seven routes", hi: code ? statesOf(routeStops(code, mode)) : null, routes });
  }
  function bindTitle() {
    $("m7").onclick = () => { mode = 7; playDemo = false; store.set("ze_mode", 7); store.set("ze_demo", false); sfx("select"); titleScreen(); };
    $("m5").onclick = () => { mode = 5; playDemo = false; store.set("ze_mode", 5); store.set("ze_demo", false); sfx("select"); titleScreen(); };
    $("mDemo").onclick = () => { playDemo = true; store.set("ze_demo", true); sfx("select"); titleScreen(); };
    $("menubtn").onclick = () => confirmMenu(); $("setbtn").onclick = () => openSettings(); $("gear").onclick = () => openSettings(); $("setbtn2").onclick = () => openSettings();
    const kick = () => { if (snd.music) startMusic(); ac(); };
    document.addEventListener("pointerdown", kick); document.addEventListener("keydown", kick);
    $("players").value = players; $("players").oninput = (e) => { players = +e.target.value; $("players-n").textContent = players; $("players-hint").textContent = players === 1 ? "player" : "players"; };
    const setHard = (h) => { hard = h; store.set("ze_hard", hard); $("dNormal").setAttribute("aria-pressed", !hard); $("dHard").setAttribute("aria-pressed", hard); sfx("select"); };
    $("dNormal").onclick = () => setHard(false); $("dHard").onclick = () => setHard(true);
    $("dNormal").setAttribute("aria-pressed", !hard); $("dHard").setAttribute("aria-pressed", hard);
    $("home-start").onclick = () => { sfx("select"); goStart(); };
    $("home-howto").onclick = () => { sfx("select"); goHowTo(); };
    $("home-legends").onclick = () => { sfx("select"); goLegends(); };
    $("home-towns").onclick = () => { sfx("select"); goTowns(); };
    $("home-settings").onclick = () => { sfx("select"); goSettings(); };
    $("home-credits").onclick = () => { sfx("select"); goCredits(); };
    document.querySelectorAll("[data-back]").forEach((b) => (b.onclick = () => { sfx("click"); showHome(); }));
    $("pausebtn").onclick = () => setPause(!paused);
    $("detbtn").onclick = () => { const d = $("details"), open = d.classList.toggle("hidden") === false; $("detbtn").setAttribute("aria-expanded", open); sfx("click"); };
    $("leg-btn").onclick = (e) => { e.stopPropagation(); const pop = $("leg-pop"), open = pop.classList.toggle("hidden") === false; $("leg-btn").setAttribute("aria-expanded", open); if (open) legends(); sfx("click"); };
    document.addEventListener("pointerdown", (e) => { const pop = $("leg-pop"); if (!pop.classList.contains("hidden") && !pop.contains(e.target) && e.target.id !== "leg-btn" && !$("leg-btn").contains(e.target)) { pop.classList.add("hidden"); $("leg-btn").setAttribute("aria-expanded", false); } });
    $("leg-city").onchange = (e) => { legendCity = e.target.value; store.set("ze_legcity", legendCity); legends(); };
    const legSet = (h) => { legendHard = h; store.set("ze_leghard", h); $("legN").setAttribute("aria-pressed", !h); $("legH").setAttribute("aria-pressed", h); legends(); };   // v14: Hard scores have their own board
    $("legN").onclick = () => legSet(false); $("legH").onclick = () => legSet(true); $("legN").setAttribute("aria-pressed", !legendHard); $("legH").setAttribute("aria-pressed", legendHard);
    $("modal").onclick = (e) => { if (e.target.id === "modal") closeModal(); };
    music.load(); musicState(); startMusic();
  }
  // ---- how to play (shown the first time)
  function howTo(then) {
    const card = openModal(`<h2 style="font-size:26px">How to play</h2><div class="howto"><ol>
      <li><b>Reach the safe zone before the gates seal</b> (midnight on the last day).</li>
      <li><b>Watch the bars:</b> health, food, water and fuel. If food or water hits 0, you lose health every hour.</li>
      <li><b>Choose your road</b> when the stretch ahead looks dangerous: fast and risky, or slow and safer.</li>
      <li><b>Points:</b> Every decision counts. Make good choices, answer fast, win mini games and help people to score higher, and survive for the biggest bonus.</li>
      <li>If one of the infected scratches you, <b>treat it within 3 turns</b>. A bite is worse: <b>2 turns</b>, and it hurts right away.</li></ol></div>
      <div class="controls"><button class="btn" id="h-go">${then ? "Let's go" : "Got it"}</button></div>`);
    const go = () => { store.set("ze_seen_howto", true); closeModal(); if (then) then(); };
    card.querySelector("#h-go").onclick = go; card.querySelector("#h-go").focus();
  }
  // ---- progress: beaten routes, ending badges, starting perks
  const PERKS = [["", "No perk", 0], ["gallon", "Spare gallons (+2 gal fuel)", 1], ["coat", "Warm coat (no cold damage)", 2], ["medkit", "Medicine (treats one infection)", 3]];
  const BADGE_NAMES = { ALONE: "Lone Survivor", TOGETHER: "Brought Them Home", MISSION: "Special Delivery", TREATED: "Last-Minute Cure", TALKED_IN: "Silver Tongue", DIED: "Roadkill", TURNED: "One of Them", TOO_LATE: "Locked Out", STRANDED: "End of the Road", DENIED: "Denied Entry" };
  // ---- Legends of the Road: the top 3 scores for each start city (this mode)
  let legendCity = store.get("ze_legcity", "NYC"), legendJob = 0, legendHard = !!store.get("ze_leghard", false);
  async function legends() {
    const content = mode === 5 ? B.content5 : B.content, sel = $("leg-city"); if (!sel) return;
    if (!content.cities.some((c) => c.code === legendCity)) legendCity = content.cities[0].code;
    sel.innerHTML = content.cities.map((c) => `<option value="${c.code}" ${c.code === legendCity ? "selected" : ""}>${esc(c.start)}</option>`).join("");
    const job = ++legendJob, box = $("legends");
    if (!box.innerHTML) box.innerHTML = `<p class="hint">Loading…</p>`;
    const A = await allAttempts(); if (job !== legendJob) return;
    const top = A.list.filter((r) => r.city === legendCity && r.mode === mode && !!r.hard === legendHard).sort((a, b) => b.score - a.score).slice(0, 3);
    const MEDALS = [["🥇", "Legend"], ["🥈", "Hero"], ["🥉", "Fighter"]];
    box.innerHTML = MEDALS.map(([m, t], i) => { const r = top[i];
      return r ? `<div class="lg-row"><span class="medal">${m}</span><span class="rank-t">${t}</span><span class="who">${esc(A.name(r))}<span class="hint"> · ${esc(END_NAME[r.ending] || r.ending)}</span></span><span class="pts">${fmt(r.score)}</span></div>`
        : `<div class="lg-row empty"><span class="medal">${m}</span><span class="rank-t">${t}</span><span class="who">Open: this could be you</span><span></span></div>`; }).join("");
  }
  function applyPerk(g, perk) {
    if (perk === "gallon") g.fuel = Math.min(g.p.tank_gallons, g.fuel + 2);
    else if (perk === "coat") { if (!g.items.includes("coat")) g.items.push("coat"); }
    else if (perk === "medkit") { if (!g.flags.includes("MED_KIT")) g.flags.push("MED_KIT"); }
  }
  function progressPanel() {
    const beaten = store.get("ze_beaten", { 7: [], 5: [] }), wins = store.get("ze_wins", 0), badges = store.get("ze_badges", []);
    const mine = beaten[mode] || [], COLS = "#4fd1a1";
    const routes = B.content.cities.map((c) => ({ stops: routeStops(c.code, mode), color: mine.includes(c.code) ? COLS : "#3a4a57", w: mine.includes(c.code) ? 5 : 2.5, op: 0.95, start: true }));
    $("progress-map").innerHTML = svgMap({ label: "Routes you've beaten", routes });
    $("progress-note").textContent = `${mine.length} of 7 routes beaten in ${mode}-day mode (green). ${wins} win${wins === 1 ? "" : "s"} on this device.`;
    $("badges").innerHTML = Object.entries(BADGE_NAMES).map(([k, n]) => `<span class="badge ${badges.includes(k) ? "got" : ""}" title="${badges.includes(k) ? "Earned" : "Not yet"}">${badges.includes(k) ? "★" : "☆"} ${esc(n)}</span>`).join("");
    const opts = PERKS.filter((x) => wins >= x[2]);
    if (!opts.some((x) => x[0] === startPerk)) startPerk = "";
    $("perk-row").innerHTML = opts.length > 1 ? `<label class="hint" for="perk">Starting perk</label><select id="perk" style="padding:8px;border-radius:10px;background:var(--s2);color:var(--ink);border:1px solid var(--line)">${opts.map((x) => `<option value="${x[0]}" ${x[0] === startPerk ? "selected" : ""}>${esc(x[1])}</option>`).join("")}</select>` : `<span class="hint">Win a run to unlock a starting perk (spare gallons, a warm coat, then medicine).</span>`;
    const ps = $("perk"); if (ps) ps.onchange = (e) => { startPerk = e.target.value; store.set("ze_perk", startPerk); };
  }

  // v11: presentation demo: a fixed seed, with the planned choice highlighted at each step
  let demo = null, demoNoSave = false;   // demoNoSave: set by presenter jumps, so a staged run is never saved
  const DEMO = { code: "NYC", seed: 49 };
  async function startDemo() {
    const g0 = new Z.Game(B, DEMO.code, DEMO.seed, null, 7), ui = Z.simUI(Z.POLICIES.balanced), plan = [], ch = ui.choose;
    ui.choose = async (g, sc, o, k) => { const L = await ch(g, sc, o, k); plan.push([sc.id, L]); return L; };
    await g0.run(ui);
    setDev(false);
    startGame(DEMO.code, { skipHowto: true, demo: { seed: DEMO.seed, plan, k: 0, auto: false, off: false, ending: g0.ending } });
  }
  // ---- v12: presenter mode (only after developer mode is unlocked): a menu to jump to any screen
  let presenter = false, walkCity = null, stagedRun = false, devAccess = false, devView = "player";   // v18.4: devAccess = signed in and switched on (shows the dev bubbles on the Start screen)
  const JUMPS = [
    ["Events", [["scratch", "Scratched by an infected"], ["bite", "Bitten by an infected"], ["treated", "Scratch treated (green notice)"], ["treatfail", "Treatment failed (red notice)"], ["crash", "Crash on the road"], ["wreck", "Car wrecked, find another way"], ["lowfuel", "Running low on fuel (warning)"], ["nofuel", "Out of fuel (emergency)"], ["lowwater", "Almost out of water"]]],
    ["Road", [["fork", "Fork in the road (map paths)"], ["demo", "Seeded demo run (with Skip ahead)"]]],
    ["Start of a run", [["intro:tutorial", "Tutorial"], ["intro:story", "Backstory"], ["intro:day", "Day card"], ["intro:cliff", "Demo cliffhanger"]]],
    ["Mini games", []],
    ["Endings", [["end:VICTORY", "Reached the safe zone (confetti)"], ["end:DENIED", "Turned away at the gate"], ["end:TOO_LATE", "Too late: gates sealed"], ["end:thirst", "Died: no water"], ["end:hunger", "Died: no food"], ["end:cold", "Died: the cold"], ["end:injury", "Died: injuries"], ["end:STRANDED", "Stranded: out of fuel"], ["end:TURNED", "Turned: the infection"], ["end:TURNEDBITE", "Turned from an untreated bite"]]],
  ];
  function setPresenter(on) {
    presenter = !!on && devUnlocked;
    if (presenter) setDev(false);
    presenterMenu(presenter);
  }
  function presenterMenu(on) {
    let box = $("presenter-jump");
    if (!on) { if (box) box.remove(); return; }
    if (box) return;
    const games = Object.keys(INFO).concat(["Pick the Lock", "Hotwire the Vehicle", "Backpack Packing", "Radio Frequency Tuning", "Steady Hand", "Panic Typing", "Heartbeat Stealth", "Quick-Draw Reaction"]).filter((n, i, a) => a.indexOf(n) === i);
    JUMPS.find((j) => j[0] === "Mini games")[1] = games.map((n) => ["mini:" + n, n]);   // v24: by name (index 2 was overwriting "Start of a run")
    box = el("div", "presenter-jump"); box.id = "presenter-jump";
    box.innerHTML = `<label for="pj-sel">Walkthrough</label><select id="pj-sel"><option value="">Jump to a screen…</option>${JUMPS.map(([gname, items]) => `<optgroup label="${gname}">${items.map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join("")}</optgroup>`).join("")}<option value="menu">Main menu</option></select>`;
    document.body.appendChild(box);
    const sel = box.querySelector("select"); sel.onchange = () => { const v = sel.value; sel.value = ""; sel.blur(); if (v) presenterJump(v); };
  }
  async function stageGame() {   // a fresh New York run in the background, so every jump starts clean
    closeModal(); hideVeil(); document.querySelectorAll(".confetti, .fx-banner, #fx > *").forEach((n) => n.remove());   // no leftovers from the last screen
    startGame(walkCity || DEMO.code, { skipHowto: true, stage: true });
    await sleep(350);
    queue.length = 0; if (current) snap = snapshot(current);   // drop the staged run's own start-up messages
    screen().innerHTML = ""; keyHandler = null;
    return current;
  }
  async function jumpScene(g, sc, kind) {
    const L = await UI.choose(g, sc, g.visibleOptions(sc), kind); if (stale(g)) return;
    const o = sc.options.find((x) => x.letter === L); const r = g.resolve(sc, o, kind); if (stale(g)) return;
    await UI.outcome(g, sc, o, r); await flush(g);
  }
  const roadMsg = (g, extra) => [{ kind: "", text: "You drive 212 miles in 4.3 h (7.6 gal of fuel)." }, Object.assign({ kind: "bad", health: -8, source: "road accident", why: "you hit a patch of ice and spun into the ditch", to: g.stops[1].short || g.stops[1].label, cause: "Speed through the whiteout" }, extra || {})];
  async function presenterJump(v) {
    if (v === "menu") { current = null; showHome(); return; }
    if (v === "demo") { closeModal(); startDemo(); return; }
    if (v === "intro:tutorial") { await tutorial(); return; }
    if (v === "intro:story") { const ov = await storyScreen(); ov.remove(); return; }
    if (v === "intro:cliff") { const g = await stageGame(); if (!g) return; sampleStyle(g, "DEMO"); g.hour = 30; g.miles = g.totalMi * 0.3; g.health = 72; g.place.a = Math.min(2, g.stops.length - 2); await cliffhanger(g); return; }   // v24: a sample demo run behind it
    const g = await stageGame(); if (!g || stale(g)) return;
    const P = g.SL.pools, done = async () => { if (!stale(g)) presenterNext(); };
    try {
      if (v === "scratch" || v === "bite") {
        g.infection = { at: g.hour, warned: true, treated: false, kind: v }; g.woundDue = v === "bite" ? 2 : 3;
        queue.push({ kind: "msg", title: v === "bite" ? "Bitten" : "Scratched", msgs: [{ kind: "bad", infection: true, text: v === "bite" ? "One of the infected sank its teeth into your forearm. Treat it within 2 turns." : "One of the infected caught your arm. Treat it within 3 turns." }] }); await flush(g);
        if (!stale(g)) await jumpScene(g, P["WD-01"], "wound");
      } else if (v === "treated" || v === "treatfail") {
        g.infection = { at: g.hour, warned: true, treated: v === "treated" }; hud(g);
        queue.push({ kind: "msg", title: "The Scratch", msgs: [v === "treated" ? { kind: "good", treat: "ok", text: "You found a first-aid kit at a pharmacy and treated the scratch. The infection didn't take hold." } : { kind: "bad", treat: "fail", text: "You couldn't find any medicine. The scratch is getting worse." }] }); await flush(g);
      } else if (v === "crash") {
        g.change("road accident", -8); queue.push({ kind: "msg", title: "On the road", msgs: roadMsg(g) }); await flush(g);
      } else if (v === "wreck") {
        g.change("road accident", -8); g.vehicle = false; queue.push({ kind: "msg", title: "On the road", msgs: roadMsg(g).concat([{ kind: "bad", wreck: true, text: "The car is wrecked. You'll need another way to keep going." }]) }); await flush(g);
        if (!stale(g)) await jumpScene(g, g.fallbacks.no_vehicle, "fallback");
      } else if (v === "lowfuel") {
        g.fuel = 5; await jumpScene(g, Object.assign({}, g.fallbacks.pools.low_fuel[0], { because: `Your tank will only get you about ${Math.round(5 * g.mpgNow())} of the 290 miles to the next stop.` }), "fallback");
      } else if (v === "nofuel") {
        g.fuel = 0; await jumpScene(g, g.fallbacks.out_of_fuel, "fallback");
      } else if (v === "lowwater") {
        g.water = 6; await jumpScene(g, P["RS-WATER-1"], "rescue");
      } else if (v === "fork") {
        const legs = Object.values(g.SL.routes[g.code].legs), leg = legs.find((l) => l.from === 1) || legs.find((l) => l.from != null);
        await jumpScene(g, Object.assign({}, leg), "route");
      } else if (v.startsWith("mini:")) {   // through the engine, so the rewards (e.g. packed items) really apply and show
        const name = v.slice(5);
        if (GAMES.isAction(name)) await g.actionGame(UI, name, "NORMAL");
        else { g.storyGame = name; g.gameFits = () => true; await g.miniGame(UI, "NORMAL"); }
        if (!stale(g)) await flush(g);
      } else if (v === "intro:day") {
        await dayCard(g);
      } else if (v.startsWith("end:")) {
        await stageEnding(g, v.slice(4)); return;   // the end screen has its own buttons
      }
    } catch (e) { console.warn("presenter jump", e); }
    await done();
  }
  function sampleStyle(g, k) {   // v24: a believable play style for a jump-to ending, so the outlook panel can show
    const S = { VICTORY: [12, 2, 1, 2, 6, 5, 2], DENIED: [12, 6, 3, 4, 5, 3, 1], TOO_LATE: [12, 5, 2, 5, 5, 3, 1], STRANDED: [10, 3, 1, 2, 6, 1, 1],
      TURNED: [9, 4, 3, 2, 4, 3, 4], TURNEDBITE: [9, 4, 3, 2, 4, 3, 4] }[k] || [8, 4, 2, 3, 4, 2, 1];
    const [n, risky, crowd, night, offers, took, help] = S; styleLog = [];
    for (let i = 0; i < n; i++) styleLog.push({ kind: "main", rating: i < risky ? "RISKY" : i % 3 ? "BEST" : "OKAY", crowd: i >= n - crowd, night: i % 4 === 1 && i / 4 < night, offered: i < offers, took: i < took, help: i % 5 === 2 && Math.floor(i / 5) < help || (help > 2 && i === n - 1), bite: false });
    if (k === "TURNED" || k === "TURNEDBITE") g.events.push({ type: "infected", hour: 50 });
  }
  async function stageEnding(g, k) {
    sampleStyle(g, k);
    const log = (why, source, n = 3) => { for (let i = 0; i < n; i++) healthLog.push({ hour: g.hour, why, amount: 12, source }); };
    g.hour = 96; g.miles = g.totalMi * 0.6;
    if (k === "VICTORY") { g.miles = g.totalMi; g.hour = g.arrivalHour = 150; g.health = 86; g.victoryType = "ALONE"; g.end("VICTORY", ""); }
    else if (k === "DENIED") { g.miles = g.totalMi; g.hour = 150; g.end("DENIED", "The guards turned you away at the gate."); }
    else if (k === "TOO_LATE") { g.miles = g.totalMi * 0.92; g.hour = g.p.deadline_hours; g.end("TOO_LATE", "The gates sealed before you arrived."); }
    else if (k === "STRANDED") { g.fuel = 0; g.end("STRANDED", "120 miles short of the next stop"); }
    else if (k === "TURNED" || k === "TURNEDBITE") { g.infection = { at: 50, warned: true, treated: false, kind: k === "TURNEDBITE" ? "bite" : "scratch" }; g.end("TURNED", "infected and not treated in time"); }
    else { g.health = 0;
      if (k === "thirst") { g.water = 0; log("you ran out of water", "dehydration"); }
      else if (k === "hunger") { g.food = 0; log("you ran out of food", "starvation"); }
      else if (k === "cold") log("exposed to the cold", "cold");
      else log("injured: Climb the fence behind the warehouse", "injury (NYC-03M)");
      g.end("DIED", ""); }
    await UI.end(g);
  }
  function presenterNext() {
    const card = el("div", "card");
    card.innerHTML = `<div class="tag">Presenter mode</div><h2>Pick the next screen</h2><p class="text">Use the <b>Presenter</b> menu in the bottom right to jump to another screen, or start the demo run to play in real time.</p>`;
    const row = el("div", "controls"), a = el("button", "btn", "Start the demo run"), b = el("button", "btn ghost", "Main menu");
    a.onclick = () => startDemo(); b.onclick = () => { current = null; titleScreen(); }; row.append(a, b); card.appendChild(row);
    screen().innerHTML = ""; screen().appendChild(card); window.scrollTo(0, 0);
  }
  const DEMO_STOP = new Set(["route", "wound", "gate"]);   // the big moments: skip-ahead stops here
  function demoBar(on) {
    let b = $("demo-bar");
    if (!on) { if (b) b.remove(); return; }
    if (!b) { b = el("div", "demo-bar"); b.id = "demo-bar"; document.body.appendChild(b); }
    b.innerHTML = demo.off ? `<b>Demo</b> You left the script, so choices are no longer highlighted.` : `<b>Demo run</b> Pick the highlighted choice. <button class="btn small ${demo.auto ? "" : "ghost"}" id="demo-auto" type="button">${demo.auto ? "Skipping ahead…" : "Skip ahead to the next big moment"}</button>`;
    const a = $("demo-auto"); if (a) a.onclick = () => { demo.auto = !demo.auto; demoBar(true); const pick = document.querySelector("#screen button.opt.demo-pick:not([disabled])"); if (demo.auto && pick) pick.click(); else if (demo.auto) { const c = document.querySelector("#screen .controls.stick .btn"); if (c) c.click(); } };
  }
  // ================================================================ v13 start flow: tutorial, backstory, day cards, player demo
  let playDemo = !!store.get("ze_demo", false), selCity = null, shownDay = 0, playerDemoOn = false;
  const BACKSTORY = [
    { hdr: ["USDA / CDC AGRICULTURAL BULLETIN", "LOG 01 · DAY −21 · 06:12"], glitch: 0, bed: 0.03, bursts: 0, crackles: 0,
      text: "The outbreak began in rural Nebraska, where an unfamiliar fungus spread through corn used as cattle feed. The organism survived digestion and established itself in the animals’ nervous and glandular tissues. Infected cattle showed no obvious symptoms, allowing them to pass inspection before their meat entered the national food supply." },
    { hdr: ["CDC EPIDEMIOLOGICAL UPDATE · URGENT", "LOG 02 · DAY −9 · 23:47"], glitch: 0.15, bed: 0.045, bursts: 3, crackles: 0.006,
      text: "Humans and household pets were initially exposed by eating contaminated beef or handling it during preparation. Many animals became asymptomatic carriers, harboring the infection in their saliva without developing the neurological illness seen in humans. Once the organism adapted to its new hosts, bites and other contact with infected saliva became the primary means of transmission." },
    { hdr: ["CIVIL EMERGENCY BROADCAST", "LOG 03 · DAY 0 · 04:03"], glitch: 0.4, bed: 0.06, bursts: 7, crackles: 0.012, dropouts: true, warn: true,
      text: "For several days, infected people appeared healthy while the fungus spread along their peripheral nerves and into the brain. The first symptoms—fever, confusion, agitation, and loss of impulse control—were easily mistaken for an acute illness or drug-induced psychosis. The final stage brought catastrophic neurological damage: victims became violently aggressive, largely unresponsive to pain, and driven to attack anyone nearby." },
  ];
  const GLYPHS = "#%~@&*$";
  async function storyScreen() {   // fog rolls in, then three transmissions; every glitch resolves to the exact text
    const ov = el("div", "story", `<div class="fog"><i></i><i></i><i></i></div><div class="log"><div class="hdr"><span id="st-h1"></span><span id="st-h2"></span></div><div class="body" id="st-body"></div>
      <div class="ctrl"><button class="btn ghost small" id="st-skip" type="button">Skip the story</button><span class="unstable hidden" id="st-un">[SIGNAL UNSTABLE]</span><button class="btn" id="st-next" type="button">Next ›</button></div></div>`);
    ov.style.opacity = 0; document.body.appendChild(ov);
    ov.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 1600, fill: "forwards", easing: "ease-in" }); ov.style.opacity = 1;
    await sleep(1700);
    let skip = false, done = null, bed = null;
    const body = ov.querySelector("#st-body"), next = ov.querySelector("#st-next");
    ov.querySelector("#st-skip").onclick = () => { skip = true; if (done) done(); };
    for (let i = 0; i < BACKSTORY.length && !skip; i++) {
      const P = BACKSTORY[i]; let instant = false;
      ov.querySelector("#st-h1").textContent = P.hdr[0]; ov.querySelector("#st-h2").textContent = P.hdr[1];
      ov.querySelector(".hdr").classList.toggle("warn", !!P.warn); ov.querySelector("#st-un").classList.toggle("hidden", !P.warn);
      next.textContent = i === BACKSTORY.length - 1 ? "Begin ›" : "Next ›"; next.disabled = false;
      body.textContent = "";
      next.onclick = () => { instant = true; };
      const calm = reducedMotion();
      // sound: page 1 opens with a short alert and a tuning sweep; every page keys up with a squelch over a hiss that gets rougher each page
      const wait = async (ms) => { const t = Date.now(); while (Date.now() - t < ms && !instant && !skip) await sleep(30); };
      if (i === 0 && !calm) { RADIO.alert(); await wait(650); if (!instant && !skip) RADIO.tuneIn(); await wait(900); }
      if (bed) bed.set(P.bed); else bed = radioBed(P.bed);
      RADIO.squelch(); await wait(260);
      // glitches: a few bursts of 3-6 letters that scramble for about half a second, then decode left to right (always to the exact text)
      const bursts = new Map();
      if (P.bursts) {
        const starts = []; for (let c = 1; c < P.text.length - 8; c++) if (P.text[c - 1] === " " && /\w/.test(P.text[c])) starts.push(c);
        const gap = Math.floor(starts.length / (P.bursts + 1));
        for (let k = 1; k <= P.bursts; k++) { const c = starts[Math.min(starts.length - 1, k * gap + Math.floor(Math.random() * Math.max(1, gap / 3)))]; let L = 3 + Math.floor(Math.random() * 4), e = c; while (e < P.text.length && e - c < L) e++; bursts.set(c, e); }
      }
      const show = (upto, scr) => { body.textContent = P.text.slice(0, upto); if (scr) { const sp = document.createElement("span"); sp.className = "gl"; sp.textContent = scr; body.appendChild(sp); } };
      const rand = () => GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
      for (let c = 0; c < P.text.length && !skip; c++) {
        if (instant || calm) { body.textContent = P.text; break; }
        if (bursts.has(c)) {
          const e = bursts.get(c), w = P.text.slice(c, e);
          const scram = (keep) => w.split("").map((x, k) => (k < keep || x === " " ? x : rand())).join("");
          const stopBreak = RADIO.breakHold(); if (bed) bed.set(P.bed * 0.35);   // the signal break holds until the word is decoded
          for (let r = 0; r < 3 && !instant && !skip; r++) { show(c, scram(0)); await sleep(150); }
          for (let k = 1; k <= w.length && !instant && !skip; k++) { body.textContent = P.text.slice(0, c + k); const sp = document.createElement("span"); sp.className = "gl"; sp.textContent = scram(w.length).slice(k); body.appendChild(sp); await sleep(70); }
          stopBreak(); if (bed) bed.set(P.bed);
          c = e - 1; continue;
        }
        body.textContent = P.text.slice(0, c + 1);
        if (c % 3 === 0 && P.text[c] !== " ") RADIO.tick();
        if (P.dropouts && Math.random() < 0.004) bed.dropout(150 + Math.random() * 200);
        else if (P.crackles && Math.random() < P.crackles) RADIO.crackle();
        await sleep(18);
      }
      body.textContent = P.text; RADIO.release();
      if (skip) break;
      await new Promise((res) => { done = res; next.onclick = res; keyHandler = (e) => { if (e.key === "Enter" || e.key === " ") { res(); return true; } }; });
      keyHandler = null; done = null;
    }
    keyHandler = null; if (bed) bed.stop();
    return ov;
  }
  // ---- v17 tutorial: the real game screen with practice stats. Coach notes sit at the top; your stats slide in and count up or down.
  //      Nothing here touches your real game: it runs on its own throwaway Game.
  const RATE = { BEST: ["Best", "100", "best"], OKAY: ["Okay", "50", "okay"], RISKY: ["Risky", "150 if unhurt, 0 if hurt", "risky"], WORST: ["Bad", "0", "bad"] };
  const PRACTICE = [
    { title: "Low on water", day: 6, I: 0.06, grow: 1.1, temp: 34, snow: 8,
      set: (g) => { g.water = 19; },
      news: (c) => [`${c}: Moderate`, "Radio, safe zone: “Gates open. Screening takes about 1 hour.”"],
      coach: ["Check your stats first", "Look at <b>Water</b> on the left: less than a day left. When food or water runs out, you lose health every hour. Keep that in mind as you choose."],
      text: "You pull over at a small corner store. The door is open and the lights are off. Something is moving in the back room.",
      options: [
        { text: "Grab water from the cooler by the door and leave", rating: "BEST", hours: 0.5, story: "You grab two cases by the door and you're back in the car in a minute. Nothing followed you.", fx: [["supplies", 0, 0, 45, 0], ["hunger & thirst", 0, -2, -3, 0]] },
        { text: "Search the dark back room for canned food", rating: "RISKY", hurt: true, odds: 30, hours: 1, story: "You find canned food, but something lunges at you in the dark. You get away with a bad cut, and you still have almost no water.", fx: [["supplies", 0, 35, 0, 0], ["injury", -18, 0, 0, 0], ["hunger & thirst", 0, -3, -4, 0]] },
        { text: "Skip it and keep driving", rating: "OKAY", hours: 1.5, miles: 70, story: "You save time, but your water keeps running down with every mile.", fx: [["hunger & thirst", 0, -5, -6, 0], ["fuel used driving", 0, 0, 0, -2.5]] },
        { text: "Trade some fuel with the owner for food and water", rating: "OKAY", hours: 0.5, story: "The owner swaps you food and water for a few gallons of gas. A fair deal, with no risk.", fx: [["trade", 0, 15, 30, -3]] }],
      lesson: ["Watch your stats move", "Your stats slid into the middle and counted to their new values: <b class=\"pos\">green</b> went up, <b class=\"neg\">red</b> went down. Most choices trade one thing for another."] },
    { title: "The danger is rising", day: 34, set: (g) => { g.water = Math.max(g.water, 50); g.food = Math.max(g.food, 40); }, I: 0.18, grow: 1.8, temp: 30, snow: 8,
      news: (c) => [`${c}: High and rising fast`, "Radio: “Stay away from crowds. Shelters in town are filling up.”"],
      coach: ["Read the BREAKING news", "The red banner at the top says the outbreak here is <b>High and rising fast</b>. <b>Danger here</b> (right side) is how many people around you are infected. The higher it is, the more likely a crowd hides one."],
      text: "A church in town is handing out hot meals tonight. The line is long and people are packed in tight. You could use more food.",
      options: [
        { text: "Line up for a hot meal with the crowd", rating: "RISKY", hurt: true, odds: 35, hours: 1.5, story: "A man in line was infected. He grabs your arm before people pull him away. In a real game, a scratch must be treated within 3 turns.", fx: [["supplies", 0, 25, 10, 0], ["injury", -20, 0, 0, 0]] },
        { text: "Take a meal to go and eat in your car", rating: "BEST", hours: 1, story: "You grab a plate at the door and eat with the doors locked. Food without the crowd.", fx: [["supplies", 0, 20, 8, 0]] },
        { text: "Drive out tonight on the open highway", rating: "OKAY", hours: 2.5, miles: 120, story: "You leave before it gets worse. It costs fuel, but you put miles between you and the outbreak.", fx: [["fuel used driving", 0, 0, 0, -4], ["hunger & thirst", 0, -3, -4, 0]] },
        { text: "Wait a day for things to calm down", rating: "WORST", hours: 24, worse: 0.32, story: "It doesn't calm down. A day later the danger is Severe, and you used a full day of food and water waiting.", fx: [["hunger & thirst", 0, -26, -32, 0]] }],
      lesson: ["Danger changes the odds", "When danger is rising, avoid crowds and keep moving. Waiting rarely helps: the outbreak spreads and the clock keeps running toward the gates sealing."] },
    { title: "Below freezing", day: 38, night: true, set: (g) => { g.water = Math.max(g.water, 45); g.food = Math.max(g.food, 40); }, I: 0.06, grow: 1.1, temp: 14, snow: 20,
      news: (c) => [`${c}: Moderate`, "Radio: “Snow tonight. Roads icy after dark.”"],
      coach: ["Check the weather", "The weather bubble at the top right says <b>14°F, bitter cold</b>. Below 32°F you lose health every hour you're outside or without heat, unless you have a coat or winter gear."],
      text: "It's night and 14°F outside. Snow is coming down, and you need to rest before you drive on.",
      options: [
        { text: "Sleep in the car with the heater running", rating: "BEST", hours: 8, story: "Warm and safe all night, but the heater burns fuel.", fx: [["car heater", 0, 0, 0, -2.5], ["rest", 10, 0, 0, 0], ["hunger & thirst", 0, -9, -11, 0]] },
        { text: "Sleep in the car with the engine off to save gas", rating: "WORST", hours: 8, story: "You save gas, but the cold gets into the car. You wake up stiff and shaking.", fx: [["cold", -15, 0, 0, 0], ["hunger & thirst", 0, -9, -11, 0]] },
        { text: "Break into a cabin with a wood stove", rating: "RISKY", hurt: false, odds: 30, hours: 8, story: "The cabin was empty this time, and the stove kept you warm all night. In the dark, it could just as easily have gone the other way.", fx: [["rest", 10, 0, 0, 0], ["hunger & thirst", 0, -9, -11, 0]] },
        { text: "Keep driving through the night", rating: "RISKY", hurt: true, odds: 25, hours: 4, miles: 180, story: "You make good time until the car slides on black ice into a guardrail. You're shaken up, and you never rested.", fx: [["fuel used driving", 0, 0, 0, -6], ["road accident", -12, 0, 0, 0], ["hunger & thirst", 0, -4, -6, 0]] }],
      lesson: ["Cold, snow and night all matter", "Heat costs fuel, the cold costs health, and icy roads at night make crashes more likely."] },
  ];
  function tutorial(opts = {}) {
    return new Promise((resolve) => {
      // v17.1: the overview, scoring and "ready" steps are pop-ups; the three practice choices run on the real game screen
      const save = { pts, snap, lowWarned, hb: heartbeatOn }, total = PRACTICE.length + 3;
      let gone = false, dont = false, step = 0;
      const pg = new Z.Game(B, opts.code || "JAC", 12345, null, opts.mode || 7);
      if (pg.SL && pg.SL.vehicles && pg.tankNow) { pg.veh = pg.SL.vehicles.start; pg.fuel = Math.min(14, pg.tankNow()); }
      pg.hard = false; pg.mission = null; pg.food = 65; pg.health = 100;
      let I = 0.06, grow = 1.1, h0 = 0, wx = [34, 8];
      pg.local = function () { return [0, 0, this.hour >= h0 + 20 ? Math.min(0.6, I * grow) : I]; };
      pg.weather = () => wx;
      pts = { choice: 0, streakPts: 0, speed: 0, minigame: 0, cur: 0, best: 0, risky: 0, wins: 0, games: 0, shown: 0, recent: [] }; lowWarned = { food: true, water: true, fuel: true };
      const county = () => placeTitle(pg);
      const draw = () => { hud(pg); const rn = $("runno"); if (rn) rn.textContent = "Practice run"; };
      const ov = el("div", "stage-over"); document.body.appendChild(ov);
      let popOn = true;
      const popShow = async () => { if (popOn) return; popOn = true; ov.style.display = ""; await fadeTo(ov, 0, 1, 450); };
      const popHide = async () => { if (!popOn) return; popOn = false; await fadeTo(ov, 1, 0, 450); if (!popOn) ov.style.display = "none"; };
      let bb = null;
      const cleanup = () => {
        unlendAll(); screen().innerHTML = ""; document.querySelectorAll(".pop,.flash").forEach((x) => x.remove());
        const bk = $("breaking"); if (bk) bk.classList.add("hidden");
        document.body.classList.remove("tut-on"); keyHandler = null; ov.remove(); if (bb) bb.remove();
        pts = save.pts; snap = save.snap; lowWarned = save.lowWarned; heartbeatOn = save.hb;
      };
      const finish = () => { if (gone) return; gone = true; keyHandler = null; if (dont) store.set("ze_skip_tut", true);
        if (opts.menu) { fadeSwap(() => { cleanup(); showOnly("home"); musicState(); }).then(resolve); return; }   // back to the home screen through black
        const cur = opts.cur, done = () => { cleanup(); resolve(); };
        if (popOn) { if (cur) cur.getAnimations().forEach((a) => a.cancel()), (cur.style.opacity = 1); fadeTo(ov, 1, 0, 500).then(done); }
        else (cur ? fadeTo(cur, 0, 1, 500) : Promise.resolve()).then(done); };
      const dontBox = () => { if (opts.menu) return null; const lb = el("label", "tut-dont", `<input type="checkbox"> Don’t show this again on this device`); const cb = lb.querySelector("input"); cb.checked = dont; cb.onchange = () => { dont = cb.checked; }; return lb; };
      const onNext = (btn, go) => { let done = false; const fire = () => { if (done || gone) return; done = true; keyHandler = null; sfx("click"); go(); };
        btn.onclick = fire; keyHandler = (e) => { if (e.key === "Enter") { fire(); return true; } }; btn.focus({ preventScroll: true }); };
      // ---- pop-up steps
      const frame = (inner, nextLabel, go) => {
        ov.innerHTML = `<div class="tut"><div class="top"><span class="step">How to play · ${step + 1} of ${total}</span>${opts.menu ? "" : `<button class="btn ghost small" id="t-skip" type="button">Skip the tutorial</button>`}</div>${inner}
          <div class="ctrl"><button class="btn" id="t-next" type="button">${nextLabel}</button></div><p class="note">Practice only: nothing you do here changes your real game.</p></div>`;
        const sk = ov.querySelector("#t-skip"); if (sk) sk.onclick = finish;
        const d = dontBox(); if (d) ov.querySelector(".tut").appendChild(d);
        onNext(ov.querySelector("#t-next"), go);
      };
      const whatsWhere = () => { step = 0; frame(`<h2>What's where</h2><p>Your stats run down the left side. News is at the top, your choices are in the middle, and the weather, side mission and route are on the right.</p>
          <div class="tmap"><div class="a">LEFT<br>Points · Gates seal in · Day and time · Health · Food · Water · Fuel</div><div class="b">BREAKING news: how bad the outbreak is</div><div class="c">Weather: January cold and snow</div><div class="e">The story and your 4 choices</div><div class="d">Side mission and your route</div></div>
          <p>Get to the safe zone before the gates seal.</p>`, "How points work ›", rules); };
      const rules = () => { step = 1; frame(`<h2>Points and luck</h2><p>We rated every choice by how well it helps you survive the trip:</p>
          <div class="rate-grid">${Object.values(RATE).map(([n, p, c]) => `<div class="rate ${c}"><b>${n}</b><span>${p}${/^\d+$/.test(p) ? " points" : ""}</span></div>`).join("")}</div>
          <p class="small">Bonuses: 3 good choices in a row, answering in under 10 seconds, winning mini games, and side missions. You never lose points for a choice.</p>
          <ul class="luck"><li><b>Risky choices roll the dice.</b> The same choice can go fine one game and badly the next.</li>
          <li><b>Danger, night and the cold</b> make bad rolls more likely.</li>
          <li><b>Every second choice</b> rolls for a mini game (once a day). Good choices tilt it toward an easier game.</li></ul>`, "Practice a choice ›", () => popHide().then(() => !gone && scene(0)).catch(() => {})); scene(0, true); };
      // ---- live steps: the three practice choices on the real game screen
      const coach = (title, html) => {
        const c = el("div", "coach", `<div class="ctop"><span class="step">How to play · ${step + 1} of ${total}</span>${opts.menu ? "" : `<button class="btn ghost small" id="t-skip" type="button">Skip the tutorial</button>`}</div><h3>${title}</h3><p>${html}</p>`);
        const sk = c.querySelector("#t-skip"); if (sk) sk.onclick = finish; return c;
      };
      const foot = () => { const f = el("div", "tut-foot", `<span class="hint">Practice only: nothing you do here changes your real game.</span>`); const d = dontBox(); if (d) f.appendChild(d); return f; };
      const put = (...nodes) => { screen().innerHTML = ""; nodes.forEach((n) => n && screen().appendChild(n)); window.scrollTo({ top: 0, behavior: "smooth" }); };
      const nextBtn = (card, label, go) => { const row = el("div", "controls"); const b = el("button", "btn", label); b.id = "t-next"; b.type = "button"; row.append(b, el("span", "hint", "Enter to continue")); card.appendChild(row); onNext(b, go); };
      const scene = (k, prep) => {   // prep: draw it behind the pop-up, without taking the keys
        const P = PRACTICE[k];
        if (!prep || k > 0) { pg.hour = Math.max(pg.hour, P.day); if (P.night) while (!pg.isNight()) pg.hour += 1; h0 = pg.hour; I = P.I; grow = P.grow; wx = [P.temp, P.snow]; if (P.set) P.set(pg); }
        else { pg.hour = P.day; h0 = pg.hour; I = P.I; grow = P.grow; wx = [P.temp, P.snow]; if (P.set) P.set(pg); }
        if (!prep) step = 2 + k;
        draw(); setBreaking(pg, P.news(county()));
        const card = el("div", "card scene");
        card.appendChild(el("div", "tag", `Practice · Day ${pg.day()} · ${partOfDay(pg)}`));
        card.appendChild(el("h2", "", esc(county())));
        card.appendChild(el("p", "text", esc(P.text)));
        const list = el("div", "opts"), LET = "ABCD";
        const btns = P.options.map((o, i) => { const b = el("button", "opt", `<span class="k">${LET[i]}</span><span>${esc(o.text)}</span>`); b.type = "button"; b.onclick = () => pick(i); list.appendChild(b); return b; });
        card.appendChild(list);
        card.appendChild(el("div", "controls", `<span class="hint">A B C D or 1–4 to choose · practice: no timer</span>`));
        put(coach(esc(P.coach[0]), P.coach[1]), card, foot());
        if (prep) return;
        let picked = false;
        keyHandler = (e) => { const i = "ABCD1234".indexOf(String(e.key).toUpperCase()); if (i < 0) return; pick(i % 4); return true; };
        const pick = async (i) => {
          if (picked || gone) return; picked = true; keyHandler = null; sfx("click");
          btns.forEach((b, j) => { b.disabled = true; b.classList.toggle("chosen", j === i); });
          const o = P.options[i];
          await sleep(350); if (gone) return;
          snap = snapshot(pg);
          for (const [src, h, f, w, fu] of o.fx) pg.change(src, h, f, w, fu);
          if (o.miles) pg.miles = Math.min(pg.totalMi - 1, pg.miles + o.miles);
          pg.hour += o.hours;
          if (o.worse) { I = o.worse; grow = 1.2; h0 = pg.hour; setBreaking(pg, [`${county()}: Severe and still rising`, "Radio: “Do not stop in town.”"]); }
          const got = o.rating === "BEST" ? 100 : o.rating === "OKAY" ? 50 : o.rating === "RISKY" && !o.hurt ? 150 : 0;
          pts.choice += got; pts.cur = got ? pts.cur + 1 : 0;
          if (o.hurt) { if (o.fx.some((x) => x[0] === "road accident")) setTimeout(() => FX.crash(), 200); sfx("bad"); } else if (got) sfx("good");
          draw();
          const R = RATE[o.rating];
          const card2 = el("div", "card");
          card2.appendChild(el("div", "tag", esc(county())));
          card2.appendChild(el("div", "chose", `You chose: <b>${esc(o.text)}</b>`));
          card2.appendChild(el("p", "explain", esc(o.story)));
          const luck = o.rating === "BEST" ? `<b>Best choice: +100 points.</b> One of the smartest choices for surviving the trip.` : o.rating === "OKAY" ? `<b>Okay choice: +50 points.</b> A sensible, safe choice.` : o.rating === "WORST" ? `<b>Bad choice: 0 points.</b> Other choices were safer for the trip.` : o.hurt ? `<b>Risky choice, bad roll.</b> It had about a ${o.odds}% chance of going wrong, and this time it did, so 0 points. Next game the same choice might go fine.` : `<b>Risky choice, lucky roll.</b> It had about a ${o.odds}% chance of going wrong, but you got away unhurt: +150 points. Next game you might not be so lucky.`;
          card2.appendChild(el("div", "why tut-luck " + (o.rating === "RISKY" ? (o.hurt ? "neg" : "pos") : R[2]), luck));
          card2.appendChild(el("div", "tag changed-tag", `What changed · ${esc(whereNow(pg))}`));
          card2.appendChild(statTiles(pg, false, got));
          const why = changeLines(pg); if (why) card2.appendChild(why);
          put(coach(esc(P.lesson[0]), P.lesson[1]), card2, foot());
          lendStats(card2);
          nextBtn(card2, k + 1 < PRACTICE.length ? "Next practice ›" : "Finish ›", async () => {
            card2.querySelectorAll(".controls").forEach((x) => x.remove());
            await returnStats(card2); if (gone) return;
            if (k + 1 < PRACTICE.length) scene(k + 1); else ready();
          });
        };
      };
      const ready = () => { step = total - 1;
        frame(`<h2>You're ready</h2><p>Check your stats on the left, read the BREAKING news, and look at the weather before you choose. There's no single right answer: every choice is a trade-off, and risky ones roll the dice.</p>
          <p>Your real run starts with full supplies and a timer on each choice (turn the timer off with Relaxed mode in Settings). Get to the safe zone before the gates seal.</p>`, opts.menu ? "Back to menu" : "Start my run ›", finish);
        popShow(); };
      // set the stage: the real game screen sits behind the pop-up
      if (opts.menu) { SCREENS.forEach((x) => $(x).classList.add("hidden")); $("title").classList.add("hidden"); }
      $("game").classList.remove("hidden"); document.body.classList.add("playing", "tut-on");
      snap = snapshot(pg); draw();
      if (opts.menu) { bb = el("button", "back-btn", `<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg> Back`); bb.type = "button"; bb.style.position = "fixed"; bb.style.zIndex = "96"; bb.onclick = finish; document.body.appendChild(bb); }
      whatsWhere();
      if (!opts.menu) ov.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 600 });
      if (opts.cur) setTimeout(() => { if (!gone) opts.cur.getAnimations().forEach((a) => a.cancel()), (opts.cur.style.opacity = 0); }, 650);
    });
  }
  // v13.3: smooth fades. One black curtain sits under the intro, so the dashboard never shows until it fades in at the end.
  const fadeTo = (node, a, b, ms) => { if (reducedMotion()) ms = 1; const an = node.animate([{ opacity: a }, { opacity: b }], { duration: ms, easing: "ease-in-out", fill: "forwards" }); return an.finished.catch(() => {}).then(() => { node.style.opacity = b; }); };
  function curtain(z = 94, opaque = true) { const c = el("div", "curtain"); c.style.cssText = `position:fixed;inset:0;background:#000;z-index:${z};opacity:${opaque ? 1 : 0};display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;color:#fff`; document.body.appendChild(c); return c; }
  async function dayCard(g, cur, keep) {   // fade to black, "Day 3" and "Oklahoma City to Memphis" fade in, hold 3 seconds, fade out, then the game fades back in
    if (stale(g)) return;
    const a = g.place.a, from = g.stops[a], to = g.stops[Math.min(g.stops.length - 1, a + 1)];
    const name = (s) => String(s.short || s.label).replace(/,.*$/, "");
    const own = !cur; if (own) { cur = curtain(97, false); await fadeTo(cur, 0, 1, 600); }
    cur.classList.add("daycard-on");
    const t = el("div", "daytext", `<b>Day ${g.day()}</b><span>${esc(name(from))} to ${esc(name(to))}</span>`); t.style.opacity = 0; cur.appendChild(t);
    await sleep(250); await fadeTo(t, 0, 1, 700);
    await sleep(3000);
    await fadeTo(t, 1, 0, 600); t.remove();
    shownDay = g.day();
    if (own && keep) return cur;   // v14: the caller draws the next scene behind the curtain, then lifts it
    if (own) { await sleep(150); await fadeTo(cur, 1, 0, 700); cur.remove(); }
  }
  async function introFlow(g) {   // tutorial → fade to black → backstory → fade to black → Day 1 card → the dashboard fades in
    const cur = curtain(94, true);
    try {
      if (!store.get("ze_skip_tut", false)) { cur.style.pointerEvents = "none"; await tutorial({ cur, code: g.code, mode: g.mode }); cur.style.pointerEvents = ""; if (stale(g)) return; await sleep(400); }   // v16: players can turn this off for their device
      const ov = await storyScreen(); if (stale(g)) { ov.remove(); return; }
      await fadeTo(ov, 1, 0, 700); ov.remove();
      hud(g); renderMap($("map"), g);
      await sleep(400);
      await dayCard(g, cur); if (stale(g)) return;
      await fadeTo(cur, 1, 0, 900);
    } finally { cur.remove(); }
  }
  // ---- the player demo: 4 scenes and 1 mini game, ending on a cliffhanger
  const FINALE = { id: "DEMO-END", title: "Last Stop Before Dark", text: "The sun is going down when you pull into a quiet gas station off the highway. One pump still works. Behind the building, a dog is barking at something you can't see.",
    options: [["A", "Fill the tank fast and keep your eyes on the road", "Halfway through filling up, the pump clicks off. When you turn around, a man in a torn work jacket is right behind you, and he lunges before you can reach the door."],
      ["B", "Check the station's store for food and water", "The store is dark. You're pulling bottles from the cooler when someone crouched behind the counter grabs your arm."],
      ["C", "Go see what the dog is barking at", "Behind the building, the dog is backing away from a figure slumped against the dumpster. It isn't slumped anymore."],
      ["D", "Siphon from the truck parked behind the station", "You're kneeling by the truck's tank when a hand shoots out from under the trailer and catches your sleeve."]] };
  async function runPlayerDemo(g) {
    playerDemoOn = true;
    const V0 = g.SL.vehicles; if (V0) { g.veh = V0.start; g.fuel = Math.min(g.fuel, g.tankNow()); }
    if (g.hard) { g.food *= 0.9; g.water *= 0.9; g.fuel *= 0.9; }
    g.mission = null; const main = g.city.scenarios; g.sceneIndex = 0;
    g.banGames = ["Backpack Packing", "Pick the Lock"];   // both can put a medkit in your pack, which would spoil the cliffhanger
    g.noMeds = true;   // v15: and no scene choice can hand you a medkit or medicine either
    await g.arriveAtStop(UI, g.places[0].a, true); if (stale(g) || g.ending) return;   // scene 1: the start city's stop scene
    await g.ask(UI, main[0], "main"); if (stale(g) || g.ending) return;               // scene 2 (and the day's mini game)
    await g.travelTo(UI, 1); if (stale(g) || g.ending) return;
    await g.ask(UI, main[1], "main"); if (stale(g) || g.ending) return;               // scene 3
    const n0 = trace.choices.length;
    await g.travelTo(UI, 2); if (stale(g) || g.ending) return;                        // into Day 2
    await g.arriveAtStop(UI, g.places[2].a); if (stale(g) || g.ending) return;        // scene 4: the next town's stop scene
    if (trace.choices.length === n0) { await g.ask(UI, main[2], "main"); if (stale(g) || g.ending) return; }
    const sc = { id: FINALE.id, title: FINALE.title, text: FINALE.text, options: FINALE.options.map(([L, t]) => ({ letter: L, text: t, rating: "OKAY", note: "", food: 0, water: 0, heal: 0, injury_chance: 0, damage: 0, attrs: { activity: "travel", hours: 0.5, exposure: "low", setting: "open" } })) };
    const L = await UI.choose(g, sc, sc.options, "event"); if (stale(g)) return;      // scene 4: the cliffhanger
    const story = FINALE.options.find((o) => o[0] === L)[2];
    g.infection = { at: g.hour, warned: true, treated: false }; g.woundDue = 3; hud(g);
    const card = el("div", "card"); card.innerHTML = `<div class="tag">${esc(FINALE.title)}</div><div class="chose">You chose: <b>${esc(sc.options.find((o) => o.letter === L).text)}</b></div><p class="explain">${esc(story)}</p><div class="alert"><b>You've been scratched.</b> Its nails rake across your forearm.</div>`;
    screen().innerHTML = ""; screen().appendChild(card); sfx("infected"); setTimeout(() => FX.scratch(), 250);
    await sleep(9100); if (stale(g)) return;   // v14: time to read how it happened (1.5 s shorter than v13.1)
    await cliffhanger(g);
  }
  async function cliffhanger(g) {   // exact timings from the team's script
    const c = el("div", "cliff"); c.style.opacity = 0; document.body.appendChild(c);
    c.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 900, fill: "forwards" }); await sleep(900);
    const beat = (text, big) => { c.innerHTML = `<p class="${big ? "cliff-big" : ""}">${esc(text)}</p>`; return c.firstChild; };
    let p = beat("You reach into your medkit for the serum to stop the infection.");
    p.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, fill: "forwards" }); await sleep(500 + 2500);
    p.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 500, fill: "forwards" }); await sleep(500);
    c.innerHTML = ""; await sleep(1000);
    p = beat("You forgot it at home."); p.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, fill: "forwards" }); sfx("heartbeat"); await sleep(500 + 2500);   // v14: fades in and holds as long as the first line
    p.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 500, fill: "forwards" }); await sleep(500);
    c.innerHTML = ""; await sleep(800);
    p = beat("What now?", true); p.style.opacity = 1; await sleep(1500);
    await fadeTo(p, 1, 0, 700); await sleep(400);   // v14.2: "What now?" fades out, then the end screen fades in
    c.innerHTML = `<div class="tbc" style="opacity:0"><h1>Zombie Escape</h1><h2>TO BE CONTINUED…</h2><p class="text" style="color:#cfd8df">That was the demo. Play the full game to find out what happens next.</p>
      ${g ? `<button class="btn gold" id="tbc-stats">📊 See your demo stats</button>` : ""}
      <div class="row" style="justify-content:center;gap:10px"><button class="btn" id="tbc-5">Play 5 days</button><button class="btn" id="tbc-7">Play 7 days</button><button class="btn ghost" id="tbc-menu">Main menu</button></div></div>`;
    fadeTo(c.querySelector(".tbc"), 0, 1, 900); sfx("thump"); playerDemoOn = false;
    const toMenu = (m) => { c.remove(); current = null; if (m) { mode = m; playDemo = false; store.set("ze_mode", m); store.set("ze_demo", false); } if (m) titleScreen(); else showHome(); };
    c.querySelector("#tbc-5").onclick = () => toMenu(5); c.querySelector("#tbc-7").onclick = () => toMenu(7); c.querySelector("#tbc-menu").onclick = () => toMenu(null);
    const sb = c.querySelector("#tbc-stats"); if (sb) sb.onclick = () => { sfx("click"); demoStats(g, toMenu); };   // v24: the demo's own end-of-run stats
  }
  function demoStats(g, toMenu) {   // v24: the normal end-screen breakdown for the demo, plus tips for a full run
    document.querySelectorAll(".demo-stats").forEach((x) => x.remove());
    const ov = el("div", "demo-stats"), card = el("div", "card end reveal ds-card");
    const bd = breakdown(g), parts = bd.parts.filter(([k, v]) => v || k === "Survived"), lastDay = 7, c = styleOf();
    card.appendChild(el("div", "tag", `Demo · ${esc(g.city.start)} → ${esc(g.city.end)} · not saved to Legends of the Road`));
    const h = el("h2", "verdict big-verdict", "YOUR DEMO STATS"); h.style.color = "#ffd166"; card.appendChild(h);
    card.appendChild(el("p", "text why1", `You made it ${Math.round(g.miles / g.totalMi * 100)}% of the way before the scratch. In the full game, reaching the safe zone adds <b>+1,000</b>.`));
    card.appendChild(el("div", "score-reveal", `<span class="lbl">Demo score</span><b id="ds-tot">0</b><div class="chips">${parts.filter(([, v]) => v).map(([k, v]) => `<span>${esc(k)} <i>+${fmt(v)}</i></span>`).join("")}</div>`));
    card.appendChild(el("div", "three", `<div><span>Days on the road</span><b>${Math.min(lastDay, g.day())} <small>of ${lastDay}</small></b></div><div><span>${UL("Miles traveled", "Km traveled")}</span><b>${U(uDn, g.miles)} <small>${Math.round(g.miles / g.totalMi * 100)}%</small></b></div><div><span>Health left</span><b>${Math.round(g.health)} <small>of 100</small></b></div>`));
    let O = null; try { O = outlook(g); } catch (e) { console.warn("outlook", e); }
    const ol = outlookPanel(g, { demo: true }); if (ol) ol.forEach((n) => card.appendChild(n));
    // your choices, by rating
    const ch = styleLog.filter((x) => x.kind !== "wound"), RC = [["BEST", "#4fd1a1"], ["OKAY", "#e8c27a"], ["RISKY", "#ff8f7a"], ["WORST", "#ff5b4f"]];
    const cnt = RC.map(([r, col]) => [r, col, ch.filter((x) => x.rating === r).length]), nC = Math.max(1, ch.length);
    if (dev) card.appendChild(el("div", "sec ds-choices", `<h3 style="font-size:20px">Your ${ch.length} choices</h3><div class="ds-bar">${cnt.filter((x) => x[2]).map(([r, col, n]) => `<i style="flex:${n};background:${col}" title="${r}: ${n}"></i>`).join("")}</div><div class="ds-leg">${cnt.map(([r, col, n]) => `<span><i style="background:${col}"></i>${r[0] + r.slice(1).toLowerCase()} <b>${n}</b></span>`).join("")}</div>`));
    // tips for the full run (a few, only the ones that fit how they played)
    const dF = toDays(g, "food", g.food), dW = toDays(g, "water", g.water);
    const tips = [], pc = (x) => Math.round(x * 100), ts = Math.round((g.p.treatment_success || 0.9) * 10);
    tips.push(`<b>Treat a scratch the first turn you can.</b> In the full game you get a few turns before it turns you, and treatment works ${ts} times out of 10. Hang on to medkits.`);
    if (O) O.changes.filter(([w, p]) => !/wounds/.test(w) && p - O.mid >= 0.03).slice(0, 2).forEach(([w, p]) => tips.push(`<b>${esc(w[0].toUpperCase() + w.slice(1))}.</b> Playing that way would raise your long-run odds from about ${pc(O.mid)}% to ${pc(p)}%.`));
    const low = [["water", dW], ["food", dF]].sort((a, b) => a[1] - b[1])[0];
    if (low[1] < 2.5) tips.push(`<b>Watch your ${low[0]}.</b> You were down to ${fmtD(low[1])} by the end of the demo, and the full run is ${lastDay} days. Take ${low[0]} when it's offered.`);
    if (ch.length && cnt[0][2] / ch.length < 0.5) tips.push(`<b>Look for the safer pick.</b> Only ${cnt[0][2]} of your ${ch.length} choices were the best option. Best choices score the most points and cause the fewest wounds.`);
    if (pts && !pts.minigame) tips.push(`<b>Don't skip the mini games.</b> Winning them adds bonus points and sometimes supplies.`);
    if (tips.length < 3) tips.push(`<b>Plan your fuel.</b> Towns are where you refill, and you'll need more than one tank to reach ${esc(g.city.end)}.`);
    card.appendChild(el("div", "ds-tips", `<h3>Tips for your full run</h3><ul>${tips.slice(0, 4).map((t) => `<li>${t}</li>`).join("")}</ul>`));
    const row = el("div", "controls"); const b5 = el("button", "btn", "Play 5 days"), b7 = el("button", "btn", "Play 7 days"), bb = el("button", "btn ghost", "‹ Back"); bb.id = "ds-back";
    b5.onclick = () => { ov.remove(); toMenu(5); }; b7.onclick = () => { ov.remove(); toMenu(7); }; bb.onclick = () => { ov.remove(); sfx("click"); };
    row.append(b5, b7, bb); card.appendChild(row);
    ov.appendChild(card); document.body.appendChild(ov); ov.scrollTop = 0;
    setTimeout(() => { const tb = $("ds-tot"); if (!tb) return; const t0 = performance.now(); (function up() { const f = Math.min(1, (performance.now() - t0) / 1100), e = 1 - Math.pow(1 - f, 3); tb.textContent = fmt(Math.round(bd.total * e)); if (f < 1) requestAnimationFrame(up); })(); }, 600);
  }
  async function startGame(code, opts = {}) {
    { const bk = $("breaking"); if (bk) bk.classList.add("hidden"); }
    demo = opts.demo || null; demoBar(!!demo); demoNoSave = !!opts.stage || !!demo || !!opts.walk || presenter; stagedRun = !!opts.stage;
    if (players > 1 && !group && !opts.groupTurn && !demo && !opts.stage) { group = { n: players, idx: 0, code, results: [], opts }; return askPlayerName(code); }
    startMusic(); sfx("go");
    SCREENS.forEach((x) => $(x).classList.add("hidden")); $("game").classList.remove("hidden"); $("gear").classList.add("hidden"); window.scrollTo(0, 0);   // v18: no menu page (Settings included) stays above the game
    unlendAll(); document.body.classList.remove("end-on"); screen().innerHTML = ""; document.querySelectorAll(".curtain,.pop,.tipveil").forEach((x) => x.remove()); document.body.classList.add("playing");   // v14: nothing from the last run shows $("details").classList.add("hidden"); $("detbtn").setAttribute("aria-expanded", false);
    const seed = demo ? demo.seed : Math.floor(Math.random() * 1e9);
    const pdemo = !!opts.playerDemo; if (pdemo) demoNoSave = true; playerDemoOn = pdemo;
    const g = new Z.Game(B, code, seed, null, demo || pdemo ? 7 : mode);
    g.hard = demo ? false : hard; applyPerk(g, demo || pdemo ? "" : startPerk);
    if (g.SL && g.SL.vehicles && g.tankNow) { g.veh = g.SL.vehicles.start; g.fuel = Math.min(g.fuel, g.tankNow()); }   // show the real starting tank from the first frame
    runId = newRunId(); runDetail = [];
    current = g; queue.length = 0; leadPrev = null; healthLog = []; styleLog = []; runLog = []; moments = []; visited = []; forkStats = null; storyWhy = null; paused = false; softPaused = false; pausedTotal = 0; lastResume = -1e9;
    trace = { code, seed, mode, hard, perk: startPerk, choices: [], games: [], parts: [], opts: [] };
    pts = { choice: 0, streakPts: 0, speed: 0, minigame: 0, cur: 0, best: 0, risky: 0, wins: 0, games: 0, shown: 0, recent: [] };
    oddsHist = []; oddsJob++; lowWarned = {}; setOdds(null);
    snap = snapshot(g); if (g.tankNow) snap.fuel = Math.min(snap.fuel, g.tankNow());   // v12: the starting tank is the real vehicle's, not a change
    $("route-sub").textContent = `${mode}-day mode${hard ? " · Hard" : ""}${group ? ` · ${group.names[group.idx]}` : ""}${dev ? " · seed " + seed : ""}`;
    allAttempts().then((A) => { if (current !== g) return; const fs = {}; A.list.filter((r) => r.city === code && r.mode === mode && r.forks).forEach((r) => Object.entries(r.forks).forEach(([id, L]) => { (fs[id] ||= {}); fs[id][L] = (fs[id][L] || 0) + 1; })); forkStats = fs; });
    if (dev) computeOdds(g);
    shownDay = 1;
    if (!opts.stage && !demo && !opts.noIntro && !(opts.groupTurn && group && group.idx > 0)) await introFlow(g);
    if (stale(g)) return;
    if (pdemo) { await runPlayerDemo(g); return; }
    await g.run(UI);
  }
  function askPlayerName(code) {
    const i = group.idx, card = openModal(`<h2 style="font-size:26px">Player ${i + 1} of ${group.n}</h2><p class="text">Type a nickname (up to 12 characters). Pass the device to the next player when you're done.</p>
      <div class="name-entry"><input type="text" id="pn" maxlength="12" placeholder="Nickname" autocomplete="off"><button class="btn" id="pn-go">Start</button></div><p class="hint" id="pn-msg"></p>`);
    const inp = card.querySelector("#pn"); inp.value = (group.names && group.names[i]) || ""; inp.focus();
    const go = () => { const v = cleanName(inp.value) || `Player ${i + 1}`; if (v === null) return; if (!okName(v)) { card.querySelector("#pn-msg").textContent = "Please pick a different nickname."; return; }
      (group.names ||= [])[i] = v; closeModal(); startGame(code, Object.assign({}, group.opts || {}, { groupTurn: true, skipHowto: true })); };
    card.querySelector("#pn-go").onclick = go; inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); go(); } });
  }
  const BLOCK = ["fuck", "shit", "bitch", "cunt", "dick", "cock", "pussy", "nigg", "fag", "slut", "whore", "rape", "nazi", "hitler", "retard", "porn", "sex", "penis", "vagina", "boob", "anal", "kkk"];
  const cleanName = (v) => String(v || "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 12);
  const okName = (v) => { const t = v.toLowerCase().replace(/0/g, "o").replace(/1/g, "i").replace(/3/g, "e").replace(/4/g, "a").replace(/5/g, "s").replace(/[^a-z]/g, ""); return !BLOCK.some((b) => t.includes(b)); };

  // ================================================================ top dashboard
  const revealed = (g) => dev || !!g.ending;
  const dangerWord = (I) => (I < 0.03 ? "Low" : I < 0.1 ? "Moderate" : I < 0.25 ? "High" : "Severe");
  function infLeft(g) { const inf = g.infection; if (!inf || inf.treated) return null; return Math.max(0, g.p.incubation_hours_player - (g.hour - inf.at)); }
  function hud(g) {
    const I = g.local()[2], left = Math.max(0, g.totalMi - g.miles), hoursLeft = g.p.deadline_hours - g.hour, show = revealed(g);
    $("when").textContent = g.fmtHour(g.hour) + (g.isNight() ? " · night" : "");
    const rn = $("runno"); if (rn) rn.textContent = "Run #" + runId;
    $("where").textContent = `${whereNow(g)}${g.vehicle ? "" : " · on foot"}`;
    const gh = $("gates-h"); if (gh) { gh.textContent = hoursLeft >= 0 ? `${fmt(Math.floor(hoursLeft))} h` : "Sealed"; const dl = 8 + g.p.deadline_hours; $("gates-sub").textContent = dl % 24 === 0 ? `End of Day ${dl / 24}, at midnight` : `At ${g.fmtHour(g.p.deadline_hours)}`; }
    questBubble(g);
    const il = infLeft(g), chip = $("inf-chip");
    if (il == null) { if (!chip.classList.contains("hidden") && !chip.classList.contains("fade")) { chip.classList.add("fade"); setTimeout(() => { if (infLeft(g) == null) chip.classList.add("hidden"); chip.classList.remove("fade"); }, 1300); } }   // v10: fades as the "treated" banner shows
    else chip.classList.remove("hidden", "fade");
    document.body.classList.toggle("bitten", il != null && g.infection.kind === "bite" && !g.ending);
    document.body.classList.toggle("bitten-hot", il != null && g.infection.kind === "bite" && !g.ending && (g.woundDue === 1 || il <= 8));
    if (il != null) chip.textContent = g.woundDue > 0 ? `${g.infection.kind === "bite" ? "Bitten" : "Scratched"} · treat within ${g.woundDue} turn${g.woundDue === 1 ? "" : "s"}` : `Infected · treat within ${Math.floor(il)} h`;
    $("l-dist").textContent = metric ? "Km left" : "Miles left";
    const vp = g.vehProfile && g.vehProfile(), fl = $("l-fuel"); if (fl) fl.textContent = "Fuel"; const vn = $("veh-name"); if (vn) vn.innerHTML = !g.vehicle ? "On foot" : vp ? `<span class="l">${esc(vp.label)}</span><span class="s">${esc(vp.short || vp.label)}</span>` : "";
    $("v-zword").textContent = dangerWord(I); $("v-zword").style.color = DCOL[dangerWord(I)];
    $("v-rate").textContent = dangerText(g);
    BG.setDanger(I, g.health);
    document.body.classList.toggle("day1", g.day() === 1 && !dev);
    const vals = { health: [Math.round(g.health), g.health], food: [fmtD(toDays(g, "food", g.food)), g.food], water: [fmtD(toDays(g, "water", g.water)), g.water], fuel: [uV(g.fuel), (g.fuel / (g.tankNow ? g.tankNow() : g.p.tank_gallons)) * 100],
      dist: [uDn(left), (g.miles / g.totalMi) * 100], zombie: [pct(I), Math.max(3, Math.min(100, I * 100 / 0.4))] };
    for (const [k, [txt, w]] of Object.entries(vals)) { $("v-" + k).textContent = txt; $("b-" + k).style.width = clamp(w, 0, 100) + "%"; }
    const gear = $("wgear"); if (gear) { const on = !!(g.items && g.items.includes("coat")); gear.classList.toggle("hidden", !on); gear.textContent = on ? "🧥 Winter gear on: the cold can't hurt you" : ""; }   // v14
    extras(g);
    showScore(g); lowCues(g);
    renderMap($("map"), g);
    weatherBubble(g);
    $("outbreak").classList.toggle("hidden", !dev); $("devnotes").classList.toggle("hidden", !dev);   // v13: the SEIR model is for developers only
    if (dev) drawOutbreak(g); if (dev) devNotes(g);
  }

  // ---- v13: the side mission stays on screen for the whole run
  function questBubble(g) {
    const q = $("quest"); if (!q) return;
    const m = g.mission; if (!m) { q.classList.add("hidden"); return; }
    const st = g.missionState, status = st === "carrying" ? "Carrying it: deliver at the safe zone" : st === "done" ? "Delivered" : "";
    q.classList.toggle("hidden", st === "declined");   // v14: points in the top-right corner, no "pick it up" line
    q.innerHTML = `<div class="qtop"><span class="dlbl">Side mission${st === "carrying" ? " · in progress" : st == null ? " · new" : ""}</span><b class="qpts">+${fmt(m.bonus * KIND_X)} pts</b></div><h4>${esc(m.name)}</h4><p>${esc(m.goal)}</p>${status ? `<div class="qrow"><span>${status}</span></div>` : ""}`;
  }
  // ---- weather bubble: the January average (NOAA 1991-2020 normals) for the county you're in
  function weatherBubble(g) {
    const box = $("weather"); if (!box) return;
    const atStop = g.place.a === g.place.b, sa = g.stops[g.place.a], sb = g.stops[g.place.b], ca = g.counties[sa.geoid], cb = g.counties[sb.geoid];
    const [temp, snow] = g.weather(), st = g.stations[sa.station];
    const word = temp < 20 ? "Bitter cold" : temp <= 32 ? "Below freezing" : temp < 45 ? "Cold" : "Mild";
    const ic = temp < 20 ? "🥶" : temp <= 32 ? "❄️" : temp < 45 ? "🌥️" : "🌤️";
    const where = atStop ? `${ca.name}, ${ca.state}` : `Between ${ca.name}, ${ca.state} and ${cb.name}, ${cb.state}`;
    box.className = "card wx" + (temp < 20 ? " bitter" : temp <= 32 ? " cold" : "");
    box.title = atStop ? `NOAA 1991–2020 January normal, ${st.label} station` : "Average of the two stops' NOAA 1991–2020 January normals";
    box.innerHTML = `<div class="t">${U(uT, temp, 0)}<small>${word} · January average</small></div><span class="ic" aria-hidden="true">${ic}</span>
      <div class="w">${esc(where)}${snow != null && snow >= 1 ? ` · about ${U((v) => (metric ? Math.round(v * 2.54) + " cm" : Math.round(v) + " in"), snow)} of snow in a normal January` : ""}</div>
      ${temp <= 32 && !g.items.includes("coat") ? `<div class="warn">Cold costs health every hour you spend outdoors without a coat${g.wet ? ", and more with wet clothes" : ""}.</div>` : ""}`;
  }

  // ---- points: live counter, pops, streaks
  const arcade = () => (pts ? pts.choice + pts.streakPts + pts.speed + pts.minigame : 0);
  function liveScore(g) { return Math.round((arcade() + (g.bonus || 0)) * (g.hard ? 1.5 : 1)); }
  function showScore(g) {
    const b = $("score"), v = liveScore(g);
    if (pts && v !== pts.shown) { b.classList.remove("bump"); void b.offsetWidth; b.classList.add("bump"); pts.shown = v; }
    b.textContent = fmt(v);
    $("streak").textContent = pts && pts.cur >= 3 ? `streak ${pts.cur} · ×1.5` : pts && pts.cur ? `streak ${pts.cur}` : "";
  }
  function whereNow(g) {   // v14: name the town the scene is in when you're between stops
    const wpH = g.place.a !== g.place.b ? (((B.waypoints || {})[g.mode === 5 ? "5" : "7"] || {})[g.code] || {})[g.place.a] : null;
    return wpH ? `Near ${wpH.name}` : g.placeLabel();
  }
  function popup(text, kind = "", anchor = "score") {
    const a = $(anchor); if (!a) return; const r = a.getBoundingClientRect();
    const n = el("div", "pop " + kind, esc(text)); const box = anchor === "score" && innerWidth > 900 ? a.closest(".pts-box") : null, br = box ? box.getBoundingClientRect() : null;   // v13: points float in the score box's corner
    n.style.left = (br ? br.right - 52 : r.left + r.width / 2) + "px"; n.style.top = (br ? br.top + 10 + document.querySelectorAll(".pop").length * 22 : r.bottom + 6 + document.querySelectorAll(".pop").length * 22) + "px";
    document.body.appendChild(n); setTimeout(() => n.remove(), 1700);
  }
  function addPts(n, why, bucket, kind = "good", quiet) {
    if (!pts || !n) return; pts[bucket] += n; pts.recent.push([why, n]);
    if (!quiet) { popup(`+${n} ${why}`, kind); sfx(n >= 40 ? "win" : "good"); }
  }
  // low supplies: a heartbeat under 25 health, a warning beep the first time food, water or fuel runs low
  function lowCues(g) {
    heartbeatOn = !!(g && !g.ending && g.health < 25);
    const lows = { food: g.food < 15, water: g.water < 15, fuel: g.vehicle && g.fuel < 3 };
    for (const [k, on] of Object.entries(lows)) { if (on && !lowWarned[k]) { lowWarned[k] = true; sfx("alarm"); } else if (!on) lowWarned[k] = false; }   // the warning chip shows it
  }
  setInterval(() => { if (heartbeatOn && current && !current.ending && !paused) sfx("heartbeat"); }, 1150);

  // "About 1 in 5 people here are infected, and it's spreading fast (+38% tomorrow)."
  function dangerText(g) {
    const I = g.local()[2]; g.hour += 24; const I2 = g.local()[2]; g.hour -= 24;
    const gp = I > 0 ? Math.round((I2 / I - 1) * 100) : 0;
    const trend = gp >= 25 ? `spreading fast (+${gp}% tomorrow)` : gp >= 5 ? `spreading (+${gp}% tomorrow)` : gp > -5 ? "holding steady" : `slowing down (${gp}% tomorrow)`;
    return I >= 0.005 ? `About 1 in ${Math.max(2, Math.round(1 / I))} people here are infected, and it's ${trend}.` : `Very few people here are infected so far, but it's ${trend}.`;
  }
  // warnings only when they matter (always visible); everything else lives behind the Details button
  function extras(g) {
    const box = $("extras"), wb = $("warns"); if (!g.R) { box.innerHTML = ""; wb.innerHTML = ""; return; }
    const chips = [], warns = [];
    if (!g.vehicle) warns.push(`<span class="xchip warn">On foot</span>`);
    if (g.wet) warns.push(`<span class="xchip warn">Wet clothes: the cold hurts more</span>`);
    if (g.companions) warns.push(`<span class="xchip warn">${g.companions === 1 ? "1 passenger" : g.companions + " passengers"} · food and water ×${1 + 0.5 * g.companions}<button class="btn ghost small" id="partways" type="button">Part ways</button></span>`);
    if (g.food < 15) warns.push(`<span class="xchip warn">Low food</span>`);
    if (g.water < 15) warns.push(`<span class="xchip warn">Low water</span>`);
    if (g.vehicle && g.fuel < 3) warns.push(`<span class="xchip warn">Low fuel</span>`);
    chips.push(`<span class="xchip">${esc(g.placeLabel())}</span>`, `<span class="xchip">Run #${esc(runId)}</span>`);
    chips.push(`<span class="xchip">${esc(fmt(Math.max(0, g.p.deadline_hours - g.hour)))} h until the gates seal</span>`);
    g.items.forEach((it) => chips.push(`<span class="xchip">${{ coat: "Coat", map: "Map", carfix: "Car fixed", medkit: "Medicine", fuelcan: "Fuel can" }[it] || esc(it)}</span>`));
    if (g.mission && g.missionState !== "declined") chips.push(`<span class="xchip" title="Deliver it to the safe zone for the reward and the Special Delivery badge">Side mission: ${esc(g.mission.name)} · ${g.missionState === "carrying" ? `deliver for +${g.mission.bonus} pts` : g.missionState === "done" ? "done" : g.missionState === "failed" ? "failed" : `find it on the way · +${g.mission.bonus} pts`}</span>`);
    if (g.companions && g.perk) chips.push(`<span class="xchip">Passenger: ${{ mechanic: "mechanic", nurse: "nurse", lookout: "lookout", forager: "forager", none: "no special skill" }[g.perk]}</span>`);
    box.innerHTML = chips.join(""); wb.innerHTML = warns.join("");
    const pw = $("partways"); if (pw) pw.onclick = () => { if (g.partWays()) { if (trace) trace.parts.push(trace.choices.length); sfx("click"); queue.push({ kind: "msg", title: "Parting ways", msgs: [{ kind: "", text: "You leave your passenger at the side of the road to save food and water." }] }); hud(g); } };
  }

  // ================================================================ charts (SVG, drawn at real size)
  const LINE_STYLES = [{ c: "#ff5b4f", d: "" }, { c: "#e8c27a", d: "10 6" }, { c: "#7cc4ff", d: "3 5" }, { c: "#b49cff", d: "14 5 3 5" }, { c: "#4fd1a1", d: "" }, { c: "#ff8f7a", d: "10 6" }, { c: "#eef2f4", d: "3 5" }, { c: "#9ad0c2", d: "14 5 3 5" }];
  function lineChart(series, o) {   // series: [{name, pts:[[x,y]], color, dash, w}]
    const W = o.w || 640, Hh = o.h || 240, L = 44, R = 14, Tp = 10, Bt = 28, xmin = o.xmin, xmax = o.xmax, ymax = o.ymax || 1;
    const X = (v) => L + (v - xmin) / (xmax - xmin) * (W - L - R), Y = (v) => Tp + (1 - v / ymax) * (Hh - Tp - Bt);
    let s = `<svg viewBox="0 0 ${W} ${Hh}" role="img" aria-label="${esc(o.label || "chart")}">`;
    for (let i = 0; i <= 4; i++) { const v = ymax * i / 4; s += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="#26323c"/><text x="${L - 6}" y="${Y(v) + 4}" fill="#93a1ad" font-size="11" text-anchor="end">${o.yfmt ? o.yfmt(v) : Math.round(v)}</text>`; }
    (o.xticks || []).forEach(([v, lab]) => (s += `<text x="${X(v)}" y="${Hh - 8}" fill="#93a1ad" font-size="11" text-anchor="middle">${lab}</text>`));
    (o.vlines || []).forEach(([v, col, lab]) => (s += `<line x1="${X(v)}" x2="${X(v)}" y1="${Tp}" y2="${Hh - Bt}" stroke="${col}" stroke-dasharray="4 4"/><text x="${X(v) + 4}" y="${Tp + 10}" fill="${col}" font-size="11">${lab}</text>`));
    series.forEach((se) => { s += `<path d="M${se.pts.map(([a, b]) => `${X(a).toFixed(1)},${Y(b).toFixed(1)}`).join("L")}" fill="none" stroke="${se.color}" stroke-width="${se.w || 2.5}" stroke-dasharray="${se.dash || ""}" stroke-linejoin="round"><title>${esc(se.name)}</title></path>`; });
    return s + "</svg>";
  }
  function legend(series) { return `<div class="legend">${series.map((se) => `<span><svg width="34" height="10" aria-hidden="true"><line x1="1" y1="5" x2="33" y2="5" stroke="${se.color}" stroke-width="3" stroke-dasharray="${se.dash || ""}"/></svg>${esc(se.name)}</span>`).join("")}</div>`; }
  // small multiples for the trip: one panel per stat, step lines, every point sits on its line
  function tripCharts(g) {
    const p = g.p, hmax = Math.max(p.deadline_hours, g.hour), st = { health: p.start_health, food: p.start_food, water: p.start_water, fuel: p.start_fuel_gallons };
    const pts = { health: [[0, st.health]], food: [[0, st.food]], water: [[0, st.water]], fuel: [[0, st.fuel]] };
    for (const l of g.ledger) for (const k of Object.keys(pts)) { if (!l[k]) continue; const prev = pts[k][pts[k].length - 1][1]; pts[k].push([l.hour, prev]); st[k] = clamp(st[k] + l[k], 0, k === "fuel" ? p.tank_gallons : 100); pts[k].push([l.hour, st[k]]); }
    Object.values(pts).forEach((a) => a.push([g.hour, a[a.length - 1][1]]));
    const days = g.mode === 5 ? 5 : 7, ticks = Array.from({ length: days }, (_, i) => [i * 24 + 4, `Day ${i + 1}`]);
    const ev = g.events.filter((e) => e.type === "infected" || e.type === "treatment");
    const defs = [["health", "Health", "#ff5b4f", 100, (v) => Math.round(v)], ["food", "Food", "#e8c27a", 100, (v) => Math.round(v)], ["water", "Water", "#7cc4ff", 100, (v) => Math.round(v)], ["fuel", "Fuel", "#b49cff", p.tank_gallons, (v) => uV(v, 0)]];
    return defs.map(([k, name, col, ymax, f]) => {
      const W = 640, Hh = 120, L = 44, R = 14, Tp = 8, Bt = 24, X = (v) => L + v / hmax * (W - L - R), Y = (v) => Tp + (1 - v / ymax) * (Hh - Tp - Bt);
      const a = pts[k]; const line = a.map(([h, v]) => `${X(h).toFixed(1)},${Y(v).toFixed(1)}`).join("L");
      let s = `<svg viewBox="0 0 ${W} ${Hh}" role="img" aria-label="${name} over the trip">`;
      [0, ymax / 2, ymax].forEach((v) => (s += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="#26323c"/><text x="${L - 6}" y="${Y(v) + 4}" fill="#93a1ad" font-size="11" text-anchor="end">${k === "fuel" ? Math.round(v) : Math.round(v)}</text>`));
      ticks.forEach(([v, lab]) => (s += `<text x="${X(v)}" y="${Hh - 6}" fill="#93a1ad" font-size="11" text-anchor="middle">${lab}</text>`));
      s += `<line x1="${X(p.deadline_hours)}" x2="${X(p.deadline_hours)}" y1="${Tp}" y2="${Hh - Bt}" stroke="#ff5b4f" stroke-dasharray="4 4" opacity=".6"/>`;
      s += `<path d="M${X(0)},${Y(0)}L${line}L${X(g.hour)},${Y(0)}Z" fill="${col}" opacity=".12"/><path d="M${line}" fill="none" stroke="${col}" stroke-width="2.5" stroke-linejoin="round"/>`;
      for (let i = 1; i < a.length - 1; i += 2) { const [h, v] = a[i + 1] || a[i]; s += `<circle cx="${X(h).toFixed(1)}" cy="${Y(v).toFixed(1)}" r="3.5" fill="${col}" stroke="#0b0f12" stroke-width="1.5"><title>${g.fmtHour(h)}: ${f(v)}</title></circle>`; }
      if (k === "health") ev.forEach((e) => (s += `<g><line x1="${X(e.hour)}" x2="${X(e.hour)}" y1="${Tp}" y2="${Hh - Bt}" stroke="${e.type === "infected" ? "#b49cff" : "#4fd1a1"}" stroke-width="2"/><title>${e.type === "infected" ? "Infected" : e.ok ? "Treated" : "Treatment failed"} at ${g.fmtHour(e.hour)}</title></g>`));
      const end = a[a.length - 1][1];
      return `<div class="chart"><h4><span>${name}</span><b style="color:${col}">${f(end)}</b></h4>${s}</svg></div>`;
    }).join("") + `<div class="legend"><span><svg width="24" height="10"><line x1="2" y1="5" x2="22" y2="5" stroke="#ff5b4f" stroke-dasharray="4 4"/></svg>gates seal</span><span><svg width="24" height="10"><line x1="12" y1="0" x2="12" y2="10" stroke="#b49cff" stroke-width="2"/></svg>infected</span><span><svg width="24" height="10"><line x1="12" y1="0" x2="12" y2="10" stroke="#4fd1a1" stroke-width="2"/></svg>treated</span><span>Each dot is a change; hover for the value.</span></div>`;
  }

  // ================================================================ outbreak panel (developer mode, and at the end)
  let inspectStop = null;
  function drawOutbreak(g) {
    const box = $("outbreak"), idx = inspectStop != null ? inspectStop : (g.place.a === g.place.b ? g.place.a : g.place.b);
    const s = g.stops[idx], c = g.counties[s.geoid], st = g.stations[s.station], tr = g.traj[idx], t = g.outbreakDay(), [S, E, I, R] = tr.at(t), sv = g.svi[s.geoid];
    const t0 = g.p.outbreak_start_day, t1 = t0 + g.p.deadline_hours / 24, N = 80;
    const ser = ["Susceptible", "Exposed", "Infectious", "Removed"].map((n, j) => ({ name: n, color: LINE_STYLES[[6, 1, 0, 4][j]].c, dash: LINE_STYLES[j].d, pts: Array.from({ length: N + 1 }, (_, k) => { const tt = t0 + (t1 - t0) * k / N; return [tt, tr.at(tt)[j]]; }) }));
    box.innerHTML = `<h3 style="font-size:16px">Outbreak model (SEIR)</h3><select id="stop-pick" aria-label="Stop" style="margin:8px 0;width:100%;padding:8px;border-radius:10px;background:var(--s2);color:var(--ink);border:1px solid var(--line)">${g.stops.map((x, i) => `<option value="${i}" ${i === idx ? "selected" : ""}>${i === g.stops.length - 1 ? "Safe zone" : "Stop " + (i + 1)}: ${esc(x.label)}</option>`).join("")}</select>
      <table><tr><td>County</td><td class="num">${esc(c.name)}, ${esc(c.state)}</td></tr><tr><td>Density (Census)</td><td class="num">${UL(fmt(c.density) + " /sq mi", fmt(c.density / 2.589988) + " /km²")}</td></tr><tr><td>January normal (NOAA)</td><td class="num">${U(uT, st.tavg_f)}</td></tr>
      <tr><td>SVI 2022 / aged 65+</td><td class="num">${sv && sv.svi != null ? sv.svi.toFixed(2) : "n/a"} / ${sv ? sv.pct65.toFixed(1) + "%" : "n/a"}</td></tr><tr><td>Starting level</td><td class="num">${(tr.i0 * 100).toPrecision(2)}%</td></tr>
      <tr><td>Infectious now</td><td class="num">${pct(I)}</td></tr><tr><td>R0 / effective R</td><td class="num">${tr.r0(t).toFixed(1)} / ${tr.rEffective(t).toFixed(1)}</td></tr></table>
      ${lineChart(ser, { xmin: t0, xmax: t1, ymax: 1, h: 200, yfmt: (v) => Math.round(v * 100) + "%", xticks: Array.from({ length: g.mode === 5 ? 5 : 7 }, (_, i) => [t0 + i + 0.33, "D" + (i + 1)]), vlines: [[t, "#ff5b4f", "now"]], label: "SEIR curves" })}${legend(ser)}`;
    $("stop-pick").onchange = (e) => { inspectStop = +e.target.value; drawOutbreak(g); };
  }
  function devNotes(g) {
    const tr = g.traj[g.place.a];
    $("devnotes").innerHTML = `<h3 style="font-size:16px">How it's built</h3><p class="hint" style="font-size:13px">
      <b>Engine</b> web/sim.js = zombie_sim/engine.py (parity test: 294 games, both modes). <b>Mode</b> ${g.mode}-day: deadline ${g.p.deadline_hours} h, β×${g.mode === 5 ? B.params5.beta_mult : 1}.<br>
      <b>SEIR</b> RK4 1 h steps; β = β0 × density ×${tr.dm.toFixed(2)} × cold ×${tr.cm.toFixed(2)} × age ×${tr.am.toFixed(2)} × outbreak ×${g.strength.toFixed(2)} × winter ramp; start level solved from your arrival time.<br>
      <b>Injury</b> min(0.95, base × weather × activity × night). <b>Infection</b> 1 − exp(−k × I × hours × setting × night). Infection now shown the moment it happens; treatment 90%.<br>
      <b>Flags</b> ${esc(g.flags.join(", ") || "none")} · <b>infection</b> ${g.infection ? (g.infection.treated ? "treated" : "untreated, at " + g.fmtHour(g.infection.at)) : "none"} · seed ${g.seed}</p>`;
  }

  // ================================================================ screens
  const screen = () => $("screen");
  function waitContinue(card, label = "Continue") {
    return new Promise((res) => {
      const b = el("button", "btn", label); const row = el("div", "controls stick"); row.append(b, el("span", "hint", "Enter to continue")); card.appendChild(row);
      b.focus({ preventScroll: true }); let done = false;
      const go = () => { if (done || paused) return; done = true; keyHandler = null; sfx("click"); res(); };
      b.onclick = go; keyHandler = (e) => { if (e.key === "Enter") { go(); return true; } };
      if (demo && demo.auto) setTimeout(() => { if (demo && demo.auto) go(); }, 900);
    });
  }
  // v14.3: time of day from the live clock (night matches the sidebar's "night": 8 p.m. to 6 a.m.)
  const partOfDay = (g) => { const h = (8 + g.hour) % 24; return g.isNight() ? "Night" : h < 12 ? "Morning" : h < 17 ? "Afternoon" : "Evening"; };
  // v14: scenes are headed by where you are (county and state), not a story title
  const PLACE_KINDS = ["main", "local", "callback", "detour", "fallback", "event", "surprise", "story", "companion", "car", "gate", "branch"];
  function placeTitle(g) {
    const pl = g.place, info = (a) => (g.stopInfo ? g.stopInfo(a) : {}) || {}, cs = (o) => (o.county && o.state ? `${o.county}, ${o.state}` : "");
    if (pl.a === pl.b) return cs(info(pl.a)) || g.stops[pl.a].label;
    const wp = (((B.waypoints || {})[g.mode === 5 ? "5" : "7"] || {})[g.code] || {})[pl.a];
    if (wp && wp.county) return wp.county;
    return `Between ${cs(info(pl.a)) || g.stops[pl.a].label} and ${cs(info(pl.b)) || g.stops[pl.b].label}`;
  }
  const KIND = { main: "", callback: "Callback · something from earlier", detour: "Detour · your luck ran out", fallback: "On the road", event: "Event · real data at this stop",
    route: "Choose your road", surprise: "Surprise · the road ahead", story: "On the road", companion: "Your passenger", fatigue: "Exhausted", car: "Car trouble", gate: "The safe zone gate", mission: "Side mission", wound: "Your wound · treat it within 3 turns", rescue: "Running on empty" };
  // short tips the first time a feature shows up (once per device)
  const TIPS = { first: "Tip: pick an answer within 45 seconds (30 on Hard) (or turn on Relaxed mode in Settings). Your points, time left, health, food, water and fuel are on the left. The timer is paused while you read tips like this one.",
    route: "Tip: the map shows each road and how much time it takes. Read the choices and decide for yourself.",
    mission: "Tip: a side mission is optional. Deliver it to the safe zone for bonus points.",
    rescue: "Tip: you're almost out. Emergency scenes like this one give you a way to restock.",
    wound: "Tip: treat a scratch within 3 turns and a bite within 2, or the infection takes hold. Treating it uses some water and time.",
    minigame: "You get two chances to win for every minigame." };
  function firstTip() {   // v14.2: only the time limit for the difficulty this player picked
    const lim = relaxed ? "There's no timer in Relaxed mode, so take your time on each decision." : `You have ${timerFor(current)} seconds to make each decision.`;
    return `${lim} Your points, time left, health, food, water and fuel are on the left. The timer is paused while you read tips like this one.`;
  }
  function tip(key) {   // v13: the screen dims and the timer stops until the player closes the tip
    if (!TIPS[key] || tipsSeen.includes(key) || dev || presenter || store.get("ze_test_quick", false)) return null;
    tipsSeen.push(key); store.set("ze_tips", tipsSeen);
    document.querySelectorAll(".tipveil").forEach((n) => n.remove());
    const text = key === "first" ? firstTip() : TIPS[key];
    const v = el("div", "tipveil"), n = el("div", "tipbox tipcard", `<div class="dlbl">Hint</div><p>${esc(text)}</p><button class="btn" type="button">Got it</button>`);
    v.appendChild(n); document.body.appendChild(v); softPause(true);
    const kh = (e) => { e.stopImmediatePropagation(); e.preventDefault(); if (!e.repeat && (e.key === "Enter" || e.key === "Escape" || e.key === " ")) close(); };
    const close = () => { v.remove(); softPause(false); window.removeEventListener("keydown", kh, true); };
    window.addEventListener("keydown", kh, true);   // no keys reach the choices while the tip is open
    n.querySelector("button").onclick = close;
    setTimeout(() => n.querySelector("button").focus({ preventScroll: true }), 50);
    return null;
  }
  // v14: food and water shown as days on hand (what you'd eat or drink per day alone; more with passengers)
  const dayRate = (g, k) => ((k === "food" ? g.p.food_drain_per_12h : g.p.water_drain_per_12h) * 2) * (g.R ? 1 + (g.R.companion_step != null ? g.R.companion_step : 0.5) * (g.companions || 0) : 1);
  const toDays = (g, k, v) => v / dayRate(g, k);
  const fmtD = (d, signed) => { const a = Math.abs(d), n = a < 9.95 ? a.toFixed(1) : a.toFixed(0); return `${signed ? (d >= 0 ? "+" : "−") : ""}${n} ${n === "1.0" ? "day" : "days"}`; };
  const ICON = {
    points: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#f2c14e" d="M12 2l3 6.5 7 .8-5.2 4.8 1.5 7L12 17.6 5.7 21.1l1.5-7L2 9.3l7-.8z"/></svg>',
    health: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#ff5b4f" d="M9 2.5h6v6.5h6.5v6H15v6.5H9V15H2.5V9H9z"/></svg>',
    food: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12.4" r="6.9" fill="#f7f9fa" stroke="#c3ccd4" stroke-width=".8"/><circle cx="12" cy="12.4" r="4.5" fill="none" stroke="#dbe2e7" stroke-width=".8"/><g fill="none" stroke="#c5cdd5" stroke-linecap="round"><path d="M2.3 3.3v3.9M3.5 3.3v3.9M4.7 3.3v3.9" stroke-width=".7"/><path d="M2.3 7.2q1.2 1.7 2.4 0" stroke-width=".8"/><path d="M3.5 8.4V21" stroke-width="1.3"/></g><path d="M20.6 3c-1.4 1.1-1.8 4.2-1.8 7.8h1.8z" fill="#d7dee4" stroke="#b8c1c9" stroke-width=".4"/><path d="M19.7 10.8V21" stroke="#c5cdd5" stroke-width="1.4" stroke-linecap="round"/></svg>',
    water: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9.8" y="1.5" width="4.4" height="2.8" rx="1" fill="#d7ecff"/><path fill="#7cc4ff" d="M9.3 4.8h5.4l1.8 3.2v12.4a2.1 2.1 0 0 1-2.1 2.1H9.6a2.1 2.1 0 0 1-2.1-2.1V8z"/><rect x="7.5" y="11" width="9" height="5" fill="#d7ecff" opacity=".6"/></svg>',
    fuel: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#ff5b4f" d="M5 6.5h8.5L18 11v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8.5a2 2 0 0 1 2-2z"/><rect x="5" y="2.8" width="6" height="2.6" rx="1" fill="#b8322a"/><path d="M15.5 3.2l4.3 4.3" stroke="#b8322a" stroke-width="2.2" stroke-linecap="round"/><path d="M7 11.5l6 6M13 11.5l-6 6" stroke="#ffd9d5" stroke-width="1.5"/></svg>',
  };
  const TIME_SRC = new Set(["hunger & thirst", "fuel used driving", "car heater", "cold", "side mission"]);   // what happens just because time passes
  function snapshot(g) { return { health: g.health, food: g.food, water: g.water, fuel: g.fuel, left: Math.max(0, g.totalMi - g.miles), hour: g.hour, li: g.ledger.length }; }
  // Plain words for every reason a stat moves (from the engine's ledger)
  function sourceWords(src, g, k) {
    if (src === "hunger & thirst") return (k === "water" ? "drinking" : "eating") + (g.companions ? " (with passengers)" : "");
    if (src === "food and water found in town") return k === "water" ? "water found in town" : "food found in town";
    if (src === "fuel used driving") return "driving";
    if (src === "car heater") return "running the heater";
    if (src === "cold") return "the cold";
    if (src === "starving / dehydrated") return "running out of food or water";
    if (src === "road accident") return "a crash on the road";
    if (src === "fuel scavenged in town") return "fuel found in town";
    if (src === "side mission") return "side mission upkeep";
    if (/^passenger/.test(src)) return "your passenger's help";
    if (/^minigame/.test(src)) return "the mini game";
    if (/^injury|^cost/.test(src)) return "getting hurt";
    if (/^supplies|^trade|^found vehicle|^medkit|^fuel can/.test(src)) return "your choice";
    return src;
  }
  function changeLines(g) {   // v14: one line per stat: the net change, then where it came from
    const sums = { health: {}, food: {}, water: {}, fuel: {} };
    for (const l of g.ledger.slice(snap.li || 0)) for (const k of Object.keys(sums)) if (Math.abs(l[k]) > 0.05) { const w = sourceWords(l.source, g, k); sums[k][w] = (sums[k][w] || 0) + l[k]; }
    const names = { health: "Health", food: "Food", water: "Water", fuel: "Fuel" }, out = [];
    const amt = (k, v) => (k === "fuel" ? `${v >= 0 ? "+" : "−"}${U(uV, Math.abs(v))}` : k === "health" ? `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(0)}` : fmtD(toDays(g, k, v), true));
    const list = (a) => (a.length <= 1 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]);
    for (const [k, by] of Object.entries(sums)) {
      const parts = Object.entries(by).filter(([, v]) => Math.abs(v) >= (k === "fuel" ? 0.05 : 0.5)).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
      if (!parts.length) continue;
      const net = parts.reduce((a, [, v]) => a + v, 0), gains = parts.filter(([, v]) => v > 0).map(([w]) => w), losses = parts.filter(([, v]) => v < 0).map(([w]) => w);
      const small = k === "fuel" ? Math.abs(net) < 0.1 : k === "health" ? Math.abs(net) < 0.5 : Math.abs(toDays(g, k, net)) < 0.05;
      const sumOf = (sgn) => parts.filter(([, v]) => sgn * v > 0).reduce((a, [, v]) => a + v, 0);
      const lost = sumOf(-1), got = sumOf(1), big = (v) => (k === "fuel" ? Math.abs(v) >= 0.1 : k === "health" ? Math.abs(v) >= 0.5 : Math.abs(toDays(g, k, v)) >= 0.05);
      // v14.4: when something used a stat and something else gave it back, show both amounts, not just the net (a full drive refilled in town used to read "no change")
      // v15: one combined number per stat; what used it and what gave it back follow in words
      const why = gains.length && losses.length && big(lost) && big(got) ? `${list(losses)}, with ${list(gains)}` : null;
      const txt = why ? (small ? `<b>${names[k]}</b> no change <span class="hint">(${esc(why)} evened out)</span>` : `<b>${names[k]}</b> <b class="${net > 0 ? "pos" : "neg"}">${amt(k, net)}</b> after ${esc(why)}`)
        : small ? `<b>${names[k]}</b> no change`
        : net > 0 ? `<b>${names[k]}</b> <b class="pos">${amt(k, net)}</b> from ${esc(list(gains))}`
        : `<b>${names[k]}</b> <b class="neg">${amt(k, net)}</b> from ${esc(list(losses))}`;
      out.push(`<div>${txt}</div>`);
    }
    return out.length ? el("div", "changes", out.join("")) : null;
  }
  function flashMeters(g) {
    const d = { health: g.health - snap.health, food: g.food - snap.food, water: g.water - snap.water, fuel: g.fuel - snap.fuel };
    const used = { health: 0, food: 0, water: 0, fuel: 0 };   // v14.4: the gross loss, so a drive refilled in town still flashes
    for (const l of g.ledger.slice(snap.li || 0)) for (const k of Object.keys(used)) if (l[k] < 0) used[k] += l[k];
    for (const [k, v] of Object.entries(d)) {
      const lim = k === "fuel" ? 0.1 : 0.5, mixed = used[k] <= -lim && v - used[k] >= lim;
      if (Math.abs(v) < lim && !mixed) continue;
      const m = $("v-" + k); if (!m) continue; const box = m.closest(".meter"); box.querySelectorAll(".flash").forEach((x) => x.remove());
      const n = (x) => (k === "fuel" ? Math.abs(x).toFixed(1) : Math.abs(x).toFixed(0));
      const f = el("span", "flash", mixed ? `−${n(used[k])} +${n(v - used[k])}` : `${v > 0 ? "+" : "−"}${n(v)}`); f.style.color = mixed ? "var(--warn, #e0a030)" : v > 0 ? "var(--safe)" : "var(--red)";
      box.appendChild(f); setTimeout(() => f.remove(), 2700);
      box.classList.remove("bump"); void box.offsetWidth; box.classList.add("bump"); setTimeout(() => box.classList.remove("bump"), 1900);   // v12: easier to see what changed
    }
  }
  function statTiles(g, still, ptsGot) {   // v14: icons, food and water in days; data-k lets the sidebar stats slide into these tiles
    const now = snapshot(g), base = still ? now : snap, d = (k) => now[k] - base[k];
    const tile = (k, label, val, delta, txt, goodUp = true, from = "") => `<div class="tile" data-k="${k}" data-from="${esc(from)}"><span>${ICON[k] ? `<i class="ti">${ICON[k]}</i>` : ""}${label}</span><b>${val}</b><i class="${Math.abs(delta) < 0.005 ? "" : (delta > 0) === goodUp ? "pos" : "neg"}">${Math.abs(delta) < 0.005 ? (still ? "&nbsp;" : "no change") : txt}</i></div>`;
    const sg = (v) => (v >= 0 ? "+" : "−") + Math.abs(v).toFixed(0);
    const fd = toDays(g, "food", d("food")), wd = toDays(g, "water", d("water"));
    const tiles = [];
    if (ptsGot != null && !still) tiles.push(tile("points", "Points", fmt(liveScore(g)), ptsGot, `+${fmt(ptsGot)}`, true, fmt(liveScore(g) - ptsGot)));
    tiles.push(tile("health", "Health", Math.round(now.health), d("health"), sg(d("health")), true, Math.round(base.health)),
      tile("food", "Food", fmtD(toDays(g, "food", now.food)), Math.abs(fd) < 0.05 ? 0 : fd, fmtD(fd, true), true, fmtD(toDays(g, "food", base.food))),
      tile("water", "Water", fmtD(toDays(g, "water", now.water)), Math.abs(wd) < 0.05 ? 0 : wd, fmtD(wd, true), true, fmtD(toDays(g, "water", base.water))),
      tile("fuel", "Fuel", U(uV, now.fuel), Math.abs(d("fuel")) < 0.05 ? 0 : d("fuel"), (d("fuel") >= 0 ? "+" : "−") + U(uV, Math.abs(d("fuel"))), true, U(uV, base.fuel)),
      tile("left", UL("Miles left", "Km left"), U(uDn, now.left), -d("left"), "−" + U(uDn, Math.abs(d("left")))));
    if (still) tiles.push(tile("clock", "Clock", g.fmtHour(g.hour).replace("Day ", "D"), 0, ""));
    return el("div", "tiles", tiles.join(""));
  }
  // v14: the sidebar's points and stats slide into the update card, count to their new values, and slide back on Continue
  const LEND = { points: () => { const s = $("score"); return s && (s.closest(".pts-box") || s); }, health: () => $("v-health") && $("v-health").closest(".meter"), food: () => $("v-food") && $("v-food").closest(".meter"), water: () => $("v-water") && $("v-water").closest(".meter"), fuel: () => $("v-fuel") && $("v-fuel").closest(".meter") };
  function lendStats(card) {
    const calm = reducedMotion();
    card.querySelectorAll(".tile[data-k]").forEach((t) => {
      const get = LEND[t.dataset.k]; if (!get) return; const src = get(); if (!src || !src.offsetParent) return;
      const sr = src.getBoundingClientRect(), tr = t.getBoundingClientRect();
      src.classList.add("lent"); t._src = src; if (t.dataset.k === "points") document.querySelectorAll(".pop").forEach((x) => x.remove());
      if (calm) return;
      t.animate([{ transform: `translate(${sr.left - tr.left}px, ${sr.top - tr.top}px)`, opacity: 0.5 }, { transform: "none", opacity: 1 }], { duration: 650, easing: "cubic-bezier(.2,.8,.2,1)" });
      const b = t.querySelector("b"), to = b.textContent, from = t.dataset.from;
      if (from && from !== to) { b.textContent = from; t.classList.add("counting"); setTimeout(() => { b.textContent = to; t.classList.remove("counting"); t.classList.add("landed"); }, 900); }
    });
  }
  async function returnStats(card) {
    const tiles = [...card.querySelectorAll(".tile[data-k]")].filter((t) => t._src);
    if (!tiles.length) return;
    if (!reducedMotion()) {
      await Promise.all(tiles.map((t) => { const sr = t._src.getBoundingClientRect(), tr = t.getBoundingClientRect();
        return t.animate([{ transform: "none", opacity: 1 }, { transform: `translate(${sr.left - tr.left}px, ${sr.top - tr.top}px)`, opacity: 0.2 }], { duration: 450, easing: "cubic-bezier(.5,0,.75,0)", fill: "forwards" }).finished.catch(() => {}); }));
    }
    tiles.forEach((t) => t._src.classList.remove("lent"));
  }
  const unlendAll = () => document.querySelectorAll(".lent").forEach((x) => x.classList.remove("lent"));
  const isHurt = (m) => m.health && m.health < 0;
  // ---- plain-language explanations (v9): what happened and what caused it. Players never see rating words.
  const SIM_NOTE = /\s*(But )?[Aa]cross simulated trips[^.]*\.(\s*)$/;
  const isFx = (n) => /(^|\s)[+−-]\d|×|\binjury \d|%:|^No cost$|^No change|^On schedule/.test(n || "");
  function leadText(o) {   // the story reason for the choice (written notes), or the reason inside an effect list
    const n = String(o.note || "").replace(SIM_NOTE, "").replace(/\s*(?:Sets|Clears|Unlocks|Needs)\s+[A-Z][A-Z0-9_]+(?:(?:,| and| or)\s+[A-Z][A-Z0-9_]+)*[^.]*\./g, "").replace(/\s*\(?(?:Sets|sets) [A-Z][A-Z0-9_]{3,}\)?/g, "").trim();
    if (!n) return "";
    if (!isFx(n)) return n;
    const why = /\(([^)]{4,})\)/.exec(n), dm = /danger ×([\d.]+)/.exec(n);
    const out = [];
    if (why) {
      const reason = why[1].replace(/^./, (c) => c.toUpperCase());
      out.push(dm && +dm[1] < 1 ? `${reason}, so you're less likely to run into the infected.` : dm && +dm[1] > 1 ? `${reason}, so you're more likely to run into the infected.` : reason.replace(/[.!]?$/, "."));
    } else if (dm) out.push(+dm[1] < 1 ? "The road ahead is less dangerous now." : "The road ahead is more dangerous now.");
    const plain = [[/counts as sleep/, "You got some sleep."], [/faster screening/, "You'll get through the safe-zone screening faster."], [/crash chance doubles/, "Crashes are twice as likely on this stretch."],
      [/NOISE/, "The noise may draw the infected to your next stop."], [/dry off/, "You dried off."], [/infection risk ×0\.|infx=0\./, "You're less likely to catch the infection for a while."]];
    for (const [re, t] of plain) if (re.test(n)) out.push(t);
    if (o.x && o.x.crash > 1 && !/crash chance doubles/.test(n)) out.push("Driving this way makes a crash more likely on the next stretch.");
    return out.join(" ");
  }
  const hasCoat = (g) => !!(g && g.items && g.items.includes("coat"));
  const ACT = { scavenge: "searching a place you didn't know", contact: "getting close to people who could be infected", travel: "being out on the road", social: "dealing with strangers", shelter: "staying put" };
  const EXPO = { contact: "you were face to face with strangers", high: "you were around a lot of people", medium: "you spent time near other people", low: "you kept your distance from people" };
  function causeText(o, r, g) {   // why the outcome went the way it did, from the numbers the engine used
    const i = r.injury, a = r.attrs, bits = [];
    if (r.hurt) {
      const f = [ACT[a.activity] || "what you did"];
      if (i.weather > 1.05) f.push(hasCoat(g) ? "the snow (your winter gear kept the cold off)" : `the ${i.snow_in > 2 ? "cold and snow" : "cold"} (about ${U(uT, i.temp_f, 0)} here in January)`);
      if (i.time > 1) f.push("the dark");
      if (o.rating === "RISKY" || (o.injury_chance || 0) >= 25) f.push("how risky the move was");
      if (f.length > 1) bits.push(`What made it dangerous: ${f.slice(0, -1).join(", ")} and ${f[f.length - 1]}.`);
    }
    if (r.infected) {
      const n = r.infection.prevalence >= 0.005 ? `about 1 in ${Math.max(2, Math.round(1 / r.infection.prevalence))} people here are infected` : "a few people here are infected";
      bits.push(`One of the infected ${r.wound === "bite" ? "bit" : "scratched"} you: ${n}, and ${EXPO[a.exposure] || "you were exposed"}${a.setting === "open" ? " out in the open" : ""}${i.time > 1 ? " after dark" : ""}.`);
    }
    if (a.hours >= 1.5) bits.push(`It took about ${Math.round(a.hours)} hours out of your trip to the safe zone.`);
    return bits.join(" ");
  }
  // v14: design notes said "the player"; players read "you"
  function youify(n) {
    const IRR = { is: "are", was: "were", has: "have", does: "do", goes: "go" };
    let t = String(n);
    t = t.replace(/\b([Tt])he player's\b/g, (m, c) => (c === "T" ? "Your" : "your"));
    t = t.replace(/\b([Tt])he player (is|was|has|does|goes)\b/g, (m, c, v) => (c === "T" ? "You " : "you ") + IRR[v]);
    t = t.replace(/\b([Tt])he player ((?:also |still |now |just |then |only |never |barely )?)([a-z]+?)(ies|es|s)\b/g, (m, c, adv, stem, suf) => {
      let v = suf === "ies" ? stem + "y" : suf === "es" && /(ss|sh|ch|x|z|o)$/.test(stem) ? stem : suf === "es" ? stem + "e" : stem;
      return (c === "T" ? "You " : "you ") + adv + v;
    });
    t = t.replace(/\b([Tt])he player\b/g, (m, c) => (c === "T" ? "You" : "you"));
    if (/\b[Tt]he player\b/.test(String(n))) t = t.replace(/\btheir (arm|arms|hand|hands|leg|legs|foot|feet|head|face|car|gear|bag|pack|supplies|own|clothes|coat)\b/g, "your $1").replace(/\bwarned them\b/g, "warned you").replace(/\bthemselves\b/g, "yourself");
    t = t.replace(/\byou are now\b/g, "you're now").replace(/\bYou are\b/g, "You're");
    return t;
  }
  // v15: a message that is only numbers ("-6 food, +6.0 gal fuel", "First-aid kit: +10 health.") belongs in What changed, not in the story
  const STAT = String.raw`[+−-]\s?\d+(?:\.\d+)?\s?(?:days? of )?(?:food|water|gal(?:lons)?(?: of)?(?: fuel)?|health)\b`;
  const STAT_RE = new RegExp(`^(?:[A-Z][\\w -]{0,24}:\\s*)?${STAT}[^a-z]*(?:(?:,| and | ·)\\s*${STAT}[^a-z]*)*$`, "i");
  const statOnly = (m) => STAT_RE.test(String(m.text || "").trim());
  function outcomeBlock(it) {
    const { o, r, s } = it, box = el("div", "sec"), g = current;
    box.appendChild(el("div", "tag", esc(s.__where || s.title)));
    box.appendChild(el("div", "chose", `You chose: <b>${T(o.text)}</b>`));
    const lead = youify(leadText(o)), cause = causeText(o, r, g);
    if (lead || cause) box.appendChild(el("p", "explain", `${T(lead)}${lead && cause ? " " : ""}${cause}`));
    if (((r.attrs || {}).hours || 0) >= 1.5 && (g.__timeTips = (g.__timeTips || 0) + 1) <= 2) box.appendChild(el("div", "why tipline", "Tip: keep an eye on when the gates seal (top left) when a choice takes hours."));
    const inf = r.msgs.filter((m) => m.infection); inf.forEach((m) => box.appendChild(el("div", "alert", `<b>You've been ${r.wound === "bite" ? "bitten" : "scratched"}.</b> Treat it within ${r.wound === "bite" ? 2 : 3} turns, or the infection takes hold. Medicine, a pharmacy or clinic, or the safe-zone screening can treat it.`)));
    const hurts = r.msgs.filter(isHurt), dH = it.healthAfter - r.before.health;
    const reasons = hurts.filter((m) => /^injury/.test(String(m.source || ""))).map((m) => esc(injuryLine(m, o, r, s)));   // v15: the story of the injury only; the numbers are in What changed
    if (o._timedOut) box.appendChild(el("div", "why neg", "<b>Too slow!</b> Time ran out, so a choice was made for you."));
    if (dH < -0.05 && reasons.length) box.appendChild(el("div", "why neg", reasons.join("<br>")));
    const rest = r.msgs.filter((m) => !isHurt(m) && !m.infection && !/bonus points/.test(m.text || "") && !statOnly(m)); if (rest.length) box.appendChild(msgList(rest));
    if (false && r._after) {   // v15: off; What changed at the bottom has the numbers   // v13: exactly what this choice did to your supplies (the tiles above also include driving and time passing)
      const d = [["Food", r._after.food - r.before.food, o.food, g.p.max_food], ["Water", r._after.water - r.before.water, o.water, g.p.max_water], ["Fuel", r._after.fuel - r.before.fuel, null, null]].filter(([, v]) => Math.abs(v) >= 0.5);
      const parts = d.map(([k, v, nom, cap]) => { const n = k === "Fuel" ? `${U(uV, Math.abs(v))} of fuel` : `${fmtD(toDays(g, k.toLowerCase(), v)).replace(/^/, "about ")} of ${k.toLowerCase()}`;
        const why = nom > 0 && v > 0 && v < nom * 0.85 ? ((k === "Food" ? r._after.food : r._after.water) >= cap - 0.5 ? " (you were already nearly full)" : " (less than usual: supplies are scarce here now)") : "";
        return [v > 0, `<b>${n}</b>${why}`]; });
      const got = parts.filter((x) => x[0]).map((x) => x[1]), cost = parts.filter((x) => !x[0]).map((x) => x[1]);
      const and = (a) => (a.length <= 1 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]);
      const sent = [got.length ? `You came away with ${and(got)}.` : "", cost.length ? `It cost you ${and(cost)}.` : ""].filter(Boolean).join(" ");
      if (sent) box.appendChild(el("div", "why choicefx", sent));
    }
    if (dev) { const sim = SIM_NOTE.exec(String(o.note || "")); box.appendChild(el("div", "dev", `Rating: ${o.rating}${sim ? " · " + esc(sim[0].trim()) : ""}`)); }
    if (dev) { const dd = el("details", "calc"); dd.innerHTML = `<summary>How this was calculated (developer mode)</summary>${calcTable(o, r)}`; box.appendChild(dd); }
    return box;
  }
  // v10: an injury line that fits what you were doing (shown after "−X health")
  const pick = (arr, key) => { let h = 0; for (const c of String(key)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return arr[h % arr.length]; };
  function injuryLine(m, o, r, s) {
    const src = String(m.source || ""), txt = `${o.text} ${s.text || ""}`.toLowerCase(), a = (r && r.attrs) || {};
    if (!/^injury/.test(src)) { const w = String(m.why || "").replace(/ \([^)]*\)$/, ""); return w.replace(/^./, (c) => c.toUpperCase()).replace(/[.!]?$/, "."); }
    if (a.exposure === "high" || a.exposure === "contact") return pick(["An infected man lunged at you. You fell hard and cut your arm pulling free.", "Someone in the crowd shoved you to the ground when an infected rushed in. You landed hard on your wrist."], s.id + o.letter);
    if (a.setting === "vehicle" || a.activity === "travel") {
      if (/tunnel|traffic|jam|bridge|gridlock|stalled|cars?\b/.test(txt)) return "You slammed on the brakes to avoid hitting the car ahead and smashed your head against the steering wheel.";
      return pick(["You slammed on the brakes and hit your head on the steering wheel.", "You swerved hard and your hand cracked against the window.", "You jerked the wheel to miss something in the road and wrenched your shoulder."], s.id + o.letter);
    }
    if (a.activity === "scavenge") return pick(["You tripped over a fallen rack and cut your knee.", "A shelf gave way while you searched and cut your hand.", "You stepped on broken glass in the dark aisle and cut your foot."], s.id + o.letter);
    if (a.setting === "open" && r.injury && r.injury.temp_f <= 32) return "You slipped on the ice and landed hard on your wrist.";
    return pick(["You cut your hand on broken glass.", "You twisted your ankle on the uneven ground."], s.id + o.letter);
  }
  const msgList = (msgs) => { const m = el("div", "msgs"); msgs.forEach((x) => m.appendChild(el("div", "msg " + (x.kind || ""), T(x.text)))); return m; };
  function setBreaking(g, lines) {
    const b = $("breaking"), live = $("breaking-live"); if (!b) return;
    const clean = lines.map((t) => String(t).replace(/^News:\s*/, ""));
    live.innerHTML = clean.map((t, i) => i === 0 ? `<b>● ${esc(t)}</b>` : `<span>${esc(t)}</span>`).join("");
    const first = g.hour < 1;   // v13.3: the banner keeps one size; new news pulses the tag instead of resizing anything
    b.title = clean.join(" · ");
    b.classList.remove("hidden");
    b.querySelector(".tag-b").animate([{ transform: "scale(1)" }, { transform: "scale(1.08)" }, { transform: "scale(1)" }], { duration: 500, iterations: first ? 3 : 1 });
    live.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 450, easing: "ease-out" });
    if (!first) sfx("tick");
  }
  // v13: driving, fuel stops, town finds and rest are one "On the road" section, not five
  const TRAVEL = new Set(["On the road", "Fuel", "Resting", "On the way", "In town", "Driving through", "Arrived"]);
  function mergeTravel(items) {
    const out = [];
    for (const it of items) {
      const prev = out[out.length - 1];
      if (it.kind === "msg" && TRAVEL.has(it.title) && prev && prev.kind === "msg" && prev._travel) { prev.msgs = prev.msgs.concat(it.msgs); continue; }
      if (it.kind === "msg" && TRAVEL.has(it.title)) { out.push(Object.assign({}, it, { title: "On the road", _travel: true, msgs: it.msgs.slice() })); continue; }
      out.push(it);
    }
    // v14: the What changed lines already give fuel, food and water, so the road section keeps only the story
    const SAME = /^(You (scavenge|find) .*(gallons?|food|water)|Fuel can: |The heater kept you warm|Before leaving, the mechanic tops off)/;
    for (const it of out) if (it._travel) it.msgs = it.msgs.map((m) => (m.text && !isHurt(m) && !m.infection ? Object.assign({}, m, { text: String(m.text).replace(/\s*\(\d+(\.\d+)? gal of fuel\)/, "") }) : m)).filter((m) => !(m.text && SAME.test(m.text) && !isHurt(m) && !m.infection));
    return out.filter((it) => !(it._travel && !it.msgs.length));
  }
  // v14: after a mini game, a short wrap-up: what you won, or what you missed out on
  let lastMini = null;
  const PRAISE = { "Safe or Unsafe?": "picking the safe choices", "Lock the Door": "locking the door in time", "Escape the Horde": "getting away from the horde", "Dodge the Wrecks": "dodging the wrecks", "Barricade the Door": "holding the door",
    "Count the Infected": "counting them right", "Flashlight Search": "finding the supplies in the dark", "Hold the Signal": "holding the signal", "Siphon the Fuel": "filling the cans without spilling", "Black Ice": "keeping the car on the road",
    "Panic Typing": "holding the door", "Heartbeat Stealth": "staying quiet", "Quick-Draw Reaction": "striking first", "Pick the Lock": "opening the lock", "Hotwire the Vehicle": "getting the engine started",
    "Backpack Packing": "packing smart", "Steady Hand": "the clean stitches", "Radio Frequency Tuning": "finding the signal" };
  function miniGains(g, m) {
    const and = (x) => (x.length <= 1 ? x.join("") : x.slice(0, -1).join(", ") + " and " + x[x.length - 1]), out = [];
    const G = g.rgames && g.rgames[m.name];
    if (G) {
      const fx = G.fx.win || {};
      if (fx.heal) out.push(`${fx.heal} health`); if (fx.food) out.push(`about ${fmtD(toDays(g, "food", fx.food))} of food`); if (fx.water) out.push(`about ${fmtD(toDays(g, "water", fx.water))} of water`);
      if (fx.fuel) out.push(`${U(uV, fx.fuel)} of fuel`); if (fx.flag === "MED_KIT") out.push("a medkit"); if (fx.flag === "RADIO_INTEL") out.push("route news from the radio");
      if (fx.saved) out.push(`${fx.saved} ${fx.saved === 1 ? "hour" : "hours"} saved`); if (fx.vehicle) out.push("a working vehicle"); if (fx.pack) out.push("the supplies you packed");
    } else {
      const kind = B.minigames[m.name] || "", p = g.p;
      if (m.tier === "HARD") out.push(`${p.hard_win_health} health`);
      else { let amt = (p.minigame_reward[m.tier] || 0) * (m.double ? 2 : 1); if (kind === "fuel") amt /= 5;
        if (kind === "health") out.push(`${Math.round(amt)} health`); if (kind.includes("food")) out.push(`about ${fmtD(toDays(g, "food", amt))} of food`); if (kind.includes("water")) out.push(`about ${fmtD(toDays(g, "water", amt))} of water`); if (kind === "fuel") out.push(`${U(uV, amt)} of fuel`); }
    }
    return and(out);
  }
  function miniWrap(g, m) {
    const gains = miniGains(g, m);
    if (m.win) return `Great job ${PRAISE[m.name] || "on that one"}! You earned ${fmt(m.pts)} points${gains ? ` and ${gains}` : ""}${m.retried ? " (half points for the second try)" : ""}.`;
    return `Winning would have gotten you ${gains ? gains + " and " : ""}${fmt(m.pts)} points, which could have helped you reach the safe zone.${m.tier === "EASY" ? " No harm done this time." : ""}`;
  }
  function msgBlock(it) {
    const box = el("div", "sec"); box.appendChild(el("div", "tag", esc(it.title)));
    const mm = /^Mini game: (.*) \((EASY|NORMAL|HARD)\)$/.exec(it.title || "");
    if (mm && lastMini && lastMini.name === mm[1] && current) {
      box.firstChild.textContent = `Mini game: ${mm[1]}`;
      box.appendChild(el("p", "explain " + (lastMini.win ? "pos" : "neg"), esc(miniWrap(current, lastMini))));
      it = Object.assign({}, it, { msgs: it.msgs.filter((m) => !/^(Good job!|Failed, but no harm done)/.test(String(m.text || ""))) });
      lastMini = null;
    }
    const inf = it.msgs.filter((m) => m.infection); inf.forEach((m) => box.appendChild(el("div", "alert", `<b>You've been infected.</b> ${T(m.text)}`)));
    const rest = it.msgs.filter((m) => !isHurt(m) && !m.infection && !m.wreck && !statOnly(m)); if (rest.length) box.appendChild(msgList(rest));
    const hurts = it.msgs.filter((m) => isHurt(m) && (m.source === "road accident" || /^injury/.test(String(m.source || ""))));   // v15: numbers live in What changed
    if (hurts.length) box.appendChild(el("div", "why neg", hurts.map((m) => m.source === "road accident"
      ? `<b>On the road${m.to ? " to " + esc(m.to) : ""}:</b> ${esc(m.why)}.${m.cause ? ` Your choice to “${esc(m.cause)}” made a crash more likely.` : ""}`
      : `${T(String(m.why).replace(/^./, (c) => c.toUpperCase()))}.`).join("<br>")));
    const wr = it.msgs.filter((m) => m.wreck); if (wr.length) box.appendChild(msgList(wr));   // v10: the wreck comes after the crash that caused it
    return box;
  }
  function calcTable(o, r) {
    const i = r.injury, f = r.infection, a = r.attrs;
    return `<table><tr><td>Rating</td><td>${o.rating}${o.weather_rating ? " / weather " + o.weather_rating : ""}</td></tr><tr><td>Injury</td><td>min(0.95, ${i.base.toFixed(2)} × ${i.weather.toFixed(2)} × ${i.activity.toFixed(2)} × ${i.time.toFixed(2)}) = <b>${pct(i.p)}</b> · roll ${r.roll_injury.toFixed(3)}</td></tr>
      <tr><td>Infection</td><td>1 − exp(−${f.k} × ${f.prevalence.toFixed(4)} × ${(+f.hours).toFixed(2)} h × ${f.setting} × ${f.night}) = <b>${pct(f.p, 2)}</b> · roll ${r.roll_infection.toFixed(3)} (${a.exposure}, ${a.setting})</td></tr>
      <tr><td>Time</td><td>${(+a.hours).toFixed(2)} h · ${esc(a.evidence || "")}</td></tr></table>`;
  }
  async function flush(g) {
    if (!queue.length) { snap = snapshot(g); return; }
    hud(g);
    let items = mergeTravel(queue.splice(0));
    items = items.filter((it) => it.kind === "outcome").concat(items.filter((it) => it.kind !== "outcome"));   // v15: "You chose" first, then On the road and the rest
    // v13: arrival news goes to the BREAKING banner at the top; the side mission lives in its own bubble
    const news = []; items.forEach((it) => { if (it.kind === "msg" && /^Arriving/.test(it.title)) { news.push(...it.msgs.filter((m) => m.kind === "news")); it.msgs = it.msgs.filter((m) => m.kind !== "news"); } });
    items = items.filter((it) => !(it.kind === "msg" && (it.title === "Side mission available" || (/^Arriving/.test(it.title) && !it.msgs.length))));
    if (news.length) {   // v14: the banner holds one county (where you are) plus radio news; the map's look-ahead goes under the route map
      const ahead = news.filter((m) => /^Map, ahead:/.test(m.text)), rest = news.filter((m) => !/^Map, ahead:/.test(m.text));
      g.__ahead = ahead.map((m) => String(m.text).replace(/^Map, ahead:\s*/, ""));
      setBreaking(g, rest.slice(0, 2).map((m) => m.text));
    }
    if (!items.length) { snap = snapshot(g); hud(g); return; }
    items.forEach((it) => (it.kind === "outcome" ? it.r.msgs : it.msgs).filter(isHurt).forEach((m) => healthLog.push({ hour: g.hour, why: m.why, amount: -m.health, source: m.source || "" })));
    const allMsgs = items.flatMap((it) => (it.kind === "outcome" ? it.r.msgs : it.msgs));
    if (allMsgs.some((m) => m.infection)) { sfx("infected"); setTimeout(() => FX.wound(g), 250); }
    else if (allMsgs.some((m) => m.source === "road accident" || /crash/i.test(m.why || ""))) setTimeout(() => FX.crash(), 250);
    if (demo && demo.auto && allMsgs.some((m) => m.infection || m.treat || m.source === "road accident" || m.wreck)) { demo.auto = false; demoBar(true); }   // a big moment: stop skipping
    const tr = allMsgs.find((m) => m.treat);   // v10: say clearly whether the scratch was treated
    if (tr) setTimeout(() => (tr.treat === "ok" ? FX.healed(tr.text) : FX.failed(tr.text)), 250);
    const card = el("div", "card");
    for (const it of items) card.appendChild(it.kind === "outcome" ? outcomeBlock(it) : msgBlock(it));   // v13.3: what happened first, the numbers after
    card.appendChild(el("div", "tag changed-tag", `What changed · ${esc(whereNow(g))}`));
    let ptsGotCard = null, ptsLine = null;
    if (pts && pts.recent.length) {   // (a line with 0 points still explains why)   // points earned since the last update, above the stat tiles; tap for the breakdown
      const tot = pts.recent.reduce((a, x) => a + x[1], 0), d = el("details", "pts-line");
      d.innerHTML = `<summary>Why you earned these points <span class="hint">(tap)</span></summary><div class="pts-break">${pts.recent.map(([w, n]) => `<div><b class="${n > 0 ? "pos" : n < 0 ? "neg" : ""}">${n > 0 ? "+" : n < 0 ? "−" : ""}${fmt(Math.abs(Math.round(n)))}</b> ${esc(w)}</div>`).join("")}${g.hard ? "<div>All points ×1.5 for Hard mode</div>" : ""}</div>`;
      ptsLine = d; ptsGotCard = Math.round(tot * (g.hard ? 1.5 : 1)); pts.recent = [];
    }
    card.appendChild(statTiles(g, false, ptsGotCard));
    const why = changeLines(g); if (why) card.appendChild(why);
    if (ptsLine) card.appendChild(ptsLine);
    hud(g);
    screen().innerHTML = ""; screen().appendChild(card); window.scrollTo({ top: 0, behavior: "smooth" });
    lendStats(card);
    await waitContinue(card, g.ending ? "See how it ended" : "Continue");
    card.querySelectorAll(".controls").forEach((x) => x.remove());   // v14: one press; the stats slide home
    await returnStats(card);
    snap = snapshot(g);
  }

  // v17: a short lead-in line so scenes read as one trip: why you're in the car, out of it, or on foot
  let leadPrev = null;
  const LEAD_KINDS = ["main", "local", "event", "callback", "detour", "surprise", "story", "companion", "fallback", "branch"];
  const ROAD_RE = /\b(road|roads|highway|interstate|I-\d+|pass|canyon|bridge|traffic|cars?|truck|gauge|tank|shoulder|driv\w*|lanes?|turnpike|ramps?|pileup|interchange|checkpoint|spike strip|tire|engine|windshield|exit|route|freeway|blizzard|whiteout|gas station|toll)\b/i;
  const pickOne = (id, list) => { let h = 0; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return list[h % list.length]; };
  function leadFor(g, s, kind) {
    if (!LEAD_KINDS.includes(kind) || !g.place || !g.stops) return "";
    const pl = g.place, atStop = pl.a === pl.b, key = `${pl.a}-${pl.b}`, town = String((g.stops[atStop ? pl.a : pl.b] || {}).label || "town").split(",")[0];
    const from = String((g.stops[pl.a] || {}).label || "town").split(",")[0];
    const road = ROAD_RE.test(String(s.text || "")), car = !!g.vehicle, prev = leadPrev;
    leadPrev = { key, road, car, id: s.id };
    if (!prev) return "";
    const moved = prev.key !== key, id = s.id || "";
    if (!car) {
      if (prev.car) return "With no car now, you go on on foot.";
      return moved ? pickOne(id, [`On foot, you make it to ${atStop ? town : "the next stretch of road"}.`, "You keep walking, staying off the open road when you can.", `Hours of walking later, you reach ${atStop ? town : "another stretch of road"}.`]) : "";
    }
    if (road) {
      if (!prev.road && !moved) return pickOne(id, [`Back in the car, you head out of ${from}.`, "You get back in the car and pull onto the road.", "You lock up, start the engine, and drive on."]);
      if (!prev.road) return pickOne(id, ["Back in the car, you keep driving.", "You get back on the road.", "You climb back in the car and drive on."]);
      if (moved && atStop) return pickOne(id, [`You drive on toward ${town}.`, `Back on the road toward ${town}.`]);
      return "";
    }
    // a place: a store, a shelter, a landmark. Say why you stopped and got out.
    if (atStop && moved) return pickOne(id, [`You reach ${town}, park on a side street, and get out to look around on foot.`, `You roll into ${town} and leave the car where you can see it. You go the rest of the way on foot.`, `In ${town}, you park near the edge of town and walk in to see what's left.`, `You pull into ${town} and ask a man boarding up his window where to find supplies. He points you here.`]);
    if (atStop) return prev.road ? pickOne(id, [`Before you leave ${town}, you stop and get out to check one more place.`, `You circle back through ${town} and park to take a look.`]) : pickOne(id, [`Still in ${town}, you drive a few blocks to check another spot.`, `You walk a few more blocks through ${town}.`]);
    return pickOne(id, ["Down the road, something makes you pull over and get out.", `A few hours out of ${from}, you stop the car and get out to take a look.`, "Driving on, you pull off the road to check it out on foot.", "You need a break from the road, so you pull off and get out."]);
  }
  const UI = {
    async choose(g, s, opts, kind) {
      if (kind === "wound" && g.infection && g.infection.kind === "bite") s = Object.assign({}, s, { title: String(s.title).replace(/Scratch/g, "Bite"), text: String(s.text).replace(/scratch/g, "bite") });   // v18
      if (stale(g)) return never();
      await flush(g);   // v13.3: finish the last choice's explanation first, then the new day
      if (stale(g)) return never();
      let cover = null;
      if (!demo && !stagedRun && g.day() > shownDay && !g.ending) { cover = await dayCard(g, null, true); if (cover) { screen().innerHTML = ""; hud(g); renderMap($("map"), g); } }
      if (stale(g)) { if (cover) cover.remove(); return never(); }
      if (cover) setTimeout(() => { sleep(150).then(() => fadeTo(cover, 1, 0, 700)).then(() => cover.remove()); }, 0);   // lifts once the scene below is drawn
      return new Promise((resolve) => {
        hud(g);
        const card = el("div", "card scene" + (kind === "mission" ? " mission-card" : ""));   // v14: the side mission offer wears the bubble's purple
        card.appendChild(el("div", "tag", esc(kind === "main" ? `Day ${g.day()} · ${partOfDay(g)}` : kind === "local" ? `Day ${g.day()} · ${s.stop}` : KIND[kind] || kind)));   // v14.3: the day always comes from the live clock, same as the sidebar
        const tp = tip(trace && trace.choices.length === 0 ? "first" : { route: "route", mission: "mission", rescue: "rescue", wound: "wound" }[kind] || "") ;   // v15: the Details tip is gone with the Details button if (tp) card.appendChild(tp);
        s.__where = PLACE_KINDS.includes(kind) ? placeTitle(g) : null;
        card.appendChild(el("h2", "", s.__where ? esc(s.__where) : T(s.title)));
        { const ld = leadFor(g, s, kind); if (ld) card.appendChild(el("div", "lead", esc(ld))); }
        if (s.because) card.appendChild(el("div", "because", T(s.because)));
        if (kind === "wound") card.appendChild(el("div", "because", `Turns left to treat it: <b>${g.woundDue}</b>. ${g.flags.some((f) => B.cure_flags.includes(f)) ? "You have medicine." : "You don't have medicine, but a pharmacy or clinic in town can treat it."}`));
        const rk = /^RS-WATER/.test(s.id) ? "water" : "food", rd = fmtD(toDays(g, rk, Math.max(0, rk === "water" ? g.water : g.food)));   // v14: rescue scenes say how many days you have left
        const sTxt = String(s.text || "").replace(/\{N\} (food|water)\b/g, (m, w) => `${rd} of ${w}`).replace(/\{N\}/g, `${rd} of ${rk}`);   // v10: rescue scenes say how much you have left
        card.appendChild(el("p", "text", T(sTxt)));
        if (dev && kind === "event") card.appendChild(el("div", "dev", `data: ${esc(s.data || "")}${s.r0 != null ? ` · local R0 ${s.r0.toFixed(2)}` : ""}${s.svi != null ? ` · SVI ${s.svi.toFixed(3)}` : ""}`));
        if (kind === "route" && forkStats && forkStats[s.id]) {
          const fs = forkStats[s.id], tot = Object.values(fs).reduce((a, b) => a + b, 0);
          if (tot >= 5) card.appendChild(el("div", "others", "Other players here: " + s.options.filter((o) => fs[o.letter]).sort((a, b) => fs[b.letter] - fs[a.letter]).map((o) => `${T(o.text.split(/[,;]/)[0])} ${Math.round(fs[o.letter] / tot * 100)}%`).join(" · ") + ` (${tot} runs)`));
        }
        const timed = !dev && !relaxed && !demo && !presenter, timer = el("div", "timer", "<i></i>"); if (timed) card.appendChild(timer);
        const list = el("div", "opts");
        const order = opts.map((o, i) => i); for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }   // no letter is always the safe one
        const shown = order.map((i) => opts[i]), LET = "ABCDEFG";
        if (kind === "route") {
          setForkView(g, s, shown); renderMap($("map"), g);
          if (window.innerWidth <= 900) {   // phones: a small map above the choices, so the roads are visible without scrolling
            const st = g.stops, P = (x) => proj(x.lon, x.lat), mini = el("div", "forkmini map");
            mini.innerHTML = svgMap({ label: "Your road choices", view: forkBox(P(st[s.from]), P(st[s.from + 1]), forkView.roads), hi: statesOf(st), forks: { from: P(st[s.from]), to: P(st[s.from + 1]), roads: forkView.roads }, routes: [] });
            card.appendChild(mini);
          }
        } else if (forkView) { forkView = null; }
        let demoPick = null;
        if (demo && !demo.off) { const pl = demo.plan[demo.k]; if (pl && pl[0] === s.id) { demoPick = pl[1]; demo.k += 1; } else { demo.off = true; demoBar(true); } }
        if (demo && DEMO_STOP.has(kind) && demo.auto) { demo.auto = false; demoBar(true); }
        const buttons = shown.map((o, pos) => {
          const tagTxt = o.unlock_flag ? "unlocked by an earlier choice" : o.condition ? { low_fuel: "low fuel", infected_symptoms: "you're infected", behind: "behind schedule", low_health: "low health" }[o.condition] : o.letter === "R" ? "rest" : (o.x && o.x.skip) ? "skip a checkpoint" : (o.x && o.x.bonus && /^You checked/.test(o.note || "")) ? "you checked your stats" : "";
          const safe = "";
          const b = el("button", "opt" + (o.disabled ? " off" : ""), `<span class="k">${LET[pos]}</span><span>${safe ? `<span class="safetag ${safe.toLowerCase()}">${safe}</span> ` : ""}${T(o.text)}${tagTxt ? `<span class="flagtag">${esc(tagTxt)}</span>` : ""}${tradeCost(g, o)}${o.disabled ? `<span class="why-off">${esc(o.disabled)}</span>` : ""}${dev ? `<span class="dev" style="display:block">${o.rating}${o.weather_rating ? "/" + o.weather_rating : ""} · injury ${o.injury_chance}%${o.minigame ? " · " + esc(o.minigame) : ""}</span>` : ""}</span>`);
          if (o.disabled) b.disabled = true; else b.onclick = () => done(o, b);
          if (kind === "route") { b.onmouseenter = b.onfocus = () => highlightFork(pos); b.onmouseleave = b.onblur = () => highlightFork(null); }
          if (demoPick && o.letter === demoPick) { b.classList.add("demo-pick"); b.querySelector("span:last-child").insertAdjacentHTML("beforeend", `<span class="flagtag demo">Demo pick</span>`); }
          list.appendChild(b); return b;
        });
        card.appendChild(list);
        card.appendChild(el("div", "controls", `<span class="hint">${shown.map((o, i) => LET[i]).join(" ")} or 1–${shown.length} to choose${demo ? " · no timer (demo)" : dev ? " · no timer (developer mode)" : relaxed ? " · Relaxed mode: no timer" : ` · ${timerFor(g)} seconds`} · P to pause</span>`));
        screen().innerHTML = ""; screen().appendChild(card);
        if (demo && demo.auto && demoPick) { const i = shown.findIndex((o) => o.letter === demoPick); setTimeout(() => { if (demo && demo.auto && buttons[i]) done(shown[i], buttons[i]); }, 700); }
        // never make the player scroll to see the choices: tighten the card step by step until the last one fits
        for (const c of ["tight", "tighter"]) { const o = list.lastElementChild; if (!o || o.getBoundingClientRect().bottom <= window.innerHeight - 4) break; card.classList.add(c); }
        let finished = false, t0 = K.now() + 400; const bar = timer.firstChild;   // the clock starts once the scene is on screen
        requestAnimationFrame(() => { t0 = K.now() + 300; });
        (function tick() {
          if (finished) return;
          if (timed && !paused) {
            const left = Math.min(1, 1 - (K.now() - t0) / (timerFor(g) * 1000));
            bar.style.width = Math.max(0, left * 100) + "%"; bar.style.background = left > 0.5 ? "var(--ice)" : left > 0.25 ? "var(--sand)" : "var(--red)";
            if (left <= 0) { const ok = shown.map((o, i) => i).filter((i) => !shown[i].disabled); const i = ok[Math.floor(Math.random() * ok.length)]; done(shown[i], buttons[i], true); return; }
          }
          requestAnimationFrame(tick);
        })();
        function done(o, b, timedOut) {
          if (finished || paused) return; finished = true; keyHandler = null; sfx("select");
          if (demo && demoPick && o.letter !== demoPick && !demo.off) { demo.off = true; demo.auto = false; demoBar(true); }
          document.querySelectorAll(".tipbox.toast").forEach((n) => n.remove());
          buttons.forEach((x) => (x.disabled = true)); b.classList.add("picked"); o._timedOut = !!timedOut;
          if (kind === "route") { forkView = null; highlightFork(null); }
          lastKind = kind; chooseAt = Math.max(0, K.now() - t0);
          if (trace) { trace.choices.push(o.letter); trace.opts.push(opts.filter((x) => !x.disabled).map((x) => ({ letter: x.letter, text: x.text }))); }
          setTimeout(() => resolve(o.letter), 200);
        }
        keyHandler = (e) => { let i = LET.slice(0, shown.length).indexOf(e.key.toUpperCase()); if (i < 0) i = "1234567".indexOf(e.key); if (i >= 0 && shown[i] && !shown[i].disabled) { done(shown[i], buttons[i]); return true; } };
      });
    },
    async outcome(g, s, o, r) { if (stale(g)) return never();
      if (r.hurt) runLog.push({ type: "injury", hour: r.hour_before, scene: s.title, option: o.text, weather: r.injury.weather, temp: r.injury.temp_f, outdoors: r.attrs.setting === "open" });
      if (r.infected) runLog.push({ type: "infection", hour: r.hour_before, scene: s.title, option: o.text });
      const bonus = (r.msgs || []).reduce((a, m) => { const mm = /^([+-]\d+(?:\.\d+)?) bonus points/.exec(m.text || ""); return a + (mm ? +mm[1] : 0); }, 0);
      moments.push({ hour: r.hour_before, scene: s.title, option: o.text, dh: g.health - r.before.health, bonus, idx: trace ? trace.choices.length : 0, infected: !!r.infected, kind: lastKind });
      const own = g.ledger.slice(r.before.li).filter((l) => !TIME_SRC.has(l.source));
      r._after = { food: r.before.food + own.reduce((a, l) => a + l.food, 0), water: r.before.water + own.reduce((a, l) => a + l.water, 0), fuel: r.before.fuel + own.reduce((a, l) => a + l.fuel, 0) };
      { const h0 = g.hour; g.hour = r.hour_before; const night = lastKind === "main" && s.time ? s.time === "Night" : g.isNight(); g.hour = h0;   // v19: the play style for the outlook
        const sup = (x) => (x.food || 0) + (x.water || 0) > 0, ex = (r.attrs || {}).exposure;
        styleLog.push({ kind: lastKind, rating: o.rating, crowd: ex === "high" || ex === "contact", night: night && ((r.attrs || {}).activity === "travel" || (r.attrs || {}).setting === "open"),
          offered: (s.options || []).some(sup), took: sup(o), help: bonus > 0 || !!(o.x && o.x.comp), bite: r.wound === "bite" }); }
      const n0 = pts ? pts.recent.length : 0;
      scoreChoice(g, s, o, r, bonus);
      const got = pts ? pts.recent.slice(n0) : [];
      runDetail.push({ k: lastKind, w: g.fmtHour(r.hour_before), s: s.title, c: o.text, r: o.rating, hp: Math.round(g.health - r.before.health), f: Math.round(g.food - r.before.food), wa: Math.round(g.water - r.before.water),
        hurt: !!r.hurt, inf: !!r.infected, ip: Math.round(r.injury.p * 100), p: got.map(([w, n]) => [Math.round(n), w]) });
      if (dev) computeOdds(g, s.title);
      if (o.minigame) storyWhy = { name: o.minigame, why: o.minigame_why || "" }; queue.push({ kind: "outcome", kind2: lastKind, o, r, s, healthAfter: g.health }); },
    async message(g, title, msgs) { if (stale(g)) return never();
      if (/^Arriving/.test(title)) { visited.push({ label: g.stops[g.place.a].label, I: g.local()[2], day: g.day() }); runDetail.push({ k: "stop", w: g.fmtHour(g.hour), s: g.stops[g.place.a].label, i: dangerWord(g.local()[2]) }); }
      if (msgs && msgs.length) queue.push({ kind: "msg", title, msgs: msgs.slice() }); },
    async minigame(g, name, tier, double) {
      if (stale(g)) return never();
      await flush(g); if (stale(g)) return never(); if (storyWhy && storyWhy.name !== name) storyWhy = null; hud(g);
      const fake = demo ? true : window.__ZE_SIM_MINIGAMES;   // the demo lets the engine decide mini games so the run always plays out the same   // automated tests only: true = engine decides; "lose" = lose, then win the retry
      if (fake === true) { if (trace) trace.games.push(null); return null; }
      let res = fake === "lose" ? { win: false } : await playMinigame(name, tier, double, g), retried = false;
      if (stale(g)) return never();
      if (!res.win && await offerRetry(name)) { retried = true; res = fake === "lose" ? { win: true } : await playMinigame(name, tier, double, g, true); if (stale(g)) return never(); }
      lastMini = { name, tier, double: !!double, win: !!res.win, retried, pts: Math.round(MINI_PTS[tier] * (res.win && retried ? 0.5 : 1) * (g.hard ? 1.5 : 1)) };
      runDetail.push({ k: "mini", w: g.fmtHour(g.hour), s: name, tier, win: !!res.win, retried, p: res.win ? [[Math.round(MINI_PTS[tier] * (retried ? 0.5 : 1)), "mini game won"]] : [] });
      if (pts) { pts.games += 1; if (res.win) { pts.wins += 1; addPts(Math.round(MINI_PTS[tier] * (retried ? 0.5 : 1)), `Won the ${name} mini game${retried ? " on your second try (half points)" : ""}`, "minigame"); sfx("win"); } }
      const out = { win: !!res.win, bonus: res.bonus || {} };
      if (trace) trace.games.push(out);
      return out;
    },
    async end(g) { if (stale(g)) return never(); await flush(g); if (stale(g)) return never(); hud(g); keyHandler = null;
      const uncover = await endingFx(g);
      if (stale(g)) { if (typeof uncover === "function") uncover(); return never(); }
      if (typeof uncover === "function") { const shown = endScreen(g); await sleep(80); await uncover(); return shown; }   // v18: the score screen fades in from black
      await endScreen(g); },
  };

  const KIND_X = 2;   // v11: kindness and mission bonuses count double
  const MINI_PTS = { EASY: 75, NORMAL: 120, HARD: 180 };
  async function endingFx(g) {   // v11: a different animation for each way the run can end; confetti only for reaching the safe zone
    const e = g.ending;
    if (e === "VICTORY") { await FX.safe(); confetti(150); return; }
    if (e === "TURNED") return g.infection && g.infection.kind === "bite" ? FX.turnedBite() : FX.turned();   // v18.2: a bite rots green; a scratch keeps its own effect
    if (e === "DENIED") return FX.shut("DENIED");
    if (e === "TOO_LATE") return FX.shut("SEALED");
    if (e === "STRANDED") return FX.empty();
    if (e === "DIED") {
      const recent = healthLog.slice(-6), last = healthLog[healthLog.length - 1] || {};
      const dry = recent.filter((x) => /ran out of (water|food and water)/.test(x.why || "")).length, hungry = recent.filter((x) => /ran out of food/.test(x.why || "")).length;
      if (g.water <= 0.5 && dry >= 2) return FX.thirst();
      if (g.food <= 0.5 && hungry >= 2) return FX.hunger();
      if (last.source === "cold") return FX.cold();
      return FX.flatline();
    }
  }
  // v14: say WHY a choice earned points, from what it actually did
  function goodWhy(g, o, r) {
    const a = r.attrs || o.attrs || {}, out = [], af = r._after || null, and = (x) => (x.length <= 1 ? x.join("") : x.slice(0, -1).join(", ") + " and " + x[x.length - 1]);
    const gains = [];
    if (af) { const f = af.food - r.before.food, w = af.water - r.before.water, u = af.fuel - r.before.fuel;
      if (f >= 0.5) gains.push(`about ${fmtD(toDays(g, "food", f))} of food`); if (w >= 0.5) gains.push(`about ${fmtD(toDays(g, "water", w))} of water`); if (u >= 0.5) gains.push(`${U(uV, u)} of fuel`); }
    if (gains.length) out.push(`it got you ${and(gains)}`);
    if (a.exposure === "low" && out.length < 2) out.push("you stayed clear of crowds, where the infection spreads fastest");
    if (((a.travel_hours_saved || 0) > 0 || (a.miles_bonus || 0) > 0) && out.length < 2) out.push("it saved you time on the road");
    if ((o.injury_chance || 0) <= 10 && out.length < 2) out.push("it had little chance of getting you hurt");
    if ((a.hours || 0) <= 0.5 && !gains.length && out.length < 2) out.push("it cost you almost no time");
    if (!out.length && a.setting === "shelter") out.push("you stayed under cover");
    return out.length ? ` because ${out.length === 2 ? `${out[0]}, and ${out[1]}` : out[0]}` : "";
  }
  // v14: when you'd hand over food or water, the choice says how many days of it you'd give up
  const TRADE_RE = /\b(trade|swap|barter|pay|give|share|offer|hand over|donat|feed|split|bribe|buy|sell)/i;
  function tradeCost(g, o) {
    const parts = [];
    if ((o.food || 0) < 0) parts.push(`about ${fmtD(toDays(g, "food", -o.food))} of food`);
    if ((o.water || 0) < 0) parts.push(`about ${fmtD(toDays(g, "water", -o.water))} of water`);
    if (!parts.length || !TRADE_RE.test(String(o.text || ""))) return "";
    return `<span class="cost">Trade ${parts.join(" and ")}</span>`;
  }
  function scoreChoice(g, s, o, r, bonus) {
    if (!pts || lastKind === "wound") return;
    const bad = o.rating === "WORST" || r.hurt || r.infected, n0 = pts.recent.length;
    let base = { BEST: 100, OKAY: 50, RISKY: 0, WORST: 0 }[o.rating] || 0;   // v11: bigger points all around
    if (o.rating === "RISKY" && !r.hurt && !r.infected) { base = 150; pts.risky += 1; }
    pts.cur = bad ? 0 : pts.cur + 1; pts.best = Math.max(pts.best, pts.cur);
    const what = `“${String(o.text).replace(/[.!]$/, "")}”`;
    const because = goodWhy(g, o, r);
    if (base) addPts(base, o.rating === "RISKY" ? `${what}: you took a risk and got away unhurt` : o.rating === "BEST" ? `${what}: one of the smartest choices for surviving the trip,${because || " because it kept you safe and moving"}` : `${what}: a sensible, safe choice${because}`, "choice", "good", true);
    else if (lastKind !== "wound") pts.recent.push([o.rating === "RISKY" || r.hurt || r.infected ? `${what}: no points, because you ${r.infected ? (r.wound === "bite" ? "were bitten" : "were scratched") : r.hurt ? "got hurt" : "took the risk"}` : `${what}: no points, because other choices were safer for the trip`, 0]);
    const streak = !bad && pts.cur >= 3 && base;
    if (streak) addPts(Math.round(base * 0.5), `Streak bonus: ${pts.cur} good choices in a row`, "streakPts", "good", true);
    if (!dev && !relaxed && !o._timedOut && chooseAt < 10000 && lastKind !== "fallback") addPts(25, "Quick answer: you chose in under 10 seconds", "speed", "good", true);
    if (bonus > 0) pts.recent.push([`${what}: bonus for helping someone or doing the right thing`, bonus * KIND_X]);   // v10: no points are ever taken away for a decision
    // one pop-up per choice; the breakdown is on the next update card. Big effects only for streaks (and mini game wins).
    const got = pts.recent.slice(n0).reduce((a, x) => a + x[1], 0);
    if (got) { popup(`${got > 0 ? "+" : ""}${fmt(got)} points${streak ? ` · streak ${pts.cur}!` : ""}`, got > 0 ? "good" : "bad"); sfx(streak ? "win" : got > 0 ? "good" : "bad"); }
    if (bad && pts.best >= 3 && pts.cur === 0) popup("Streak broken", "bad");
  }

  // ================================================================ mini games
  const GAMES = window.ZE_GAMES({ el, esc, K, sfx, gen: () => gen, setKey: (f) => (keyHandler = f), setKeyUp: (f) => (keyUpHandler = f) });
  const INFO = {
    "Lock the Door": ["Lock the door before it gives way.", "SPACE or the LOCK button.", "Press while the bolt is in the glowing zone: 2 locks before 2 misses."],
    "Escape the Horde": ["Reach the green EXIT.", "Arrow keys, WASD or the pad. The infected move slower than you.", "Don't get caught. Time limit: EASY 45 s, NORMAL 38 s, HARD 32 s."],
    "Dodge the Wrecks": ["Survive the road to the end.", "LEFT / RIGHT, A / D, or the buttons.", "Don't hit a wreck or an infected. Blue water bottles are a bonus."],
    "Barricade the Door": ["Nail 6 boards before the words reach the door.", "Type a falling word; it nails itself when spelled right.", "6 words. Words allowed to reach the door: HARD 0, NORMAL 1, EASY 2."],
    "Safe or Unsafe?": ["Keep only what's safe to eat or drink.", "S = safe, U = unsafe, or the buttons.", "4 of 5 right before each item passes."],
    "Count the Infected": ["Count only the red figures.", "Watch the crowd pass, then type the number and press Enter.", "2 rounds, each within 2 of the real count."],
    "Flashlight Search": ["Find 3 supplies in a dark room.", "Move the mouse (or arrow keys) to shine your light.", "Hold the light on each item. Keep it off the sleeping infected. EASY 30 s, NORMAL 24 s, HARD 18 s."],
    "Hold the Signal": ["Keep the radio signal clear.", "Hold LEFT/RIGHT (or A/D, or the buttons).", "Keep the red needle in the moving green band until the message fills up."],
    "Siphon the Fuel": ["Fill the fuel cans.", "Hold SPACE (or the button) to pump; let go to stop.", "Let go when the fuel is in the green band. Too much spills. EASY and NORMAL: 2 mistakes allowed; HARD: 1."],
    "Black Ice": ["Stay on the road.", "Hold LEFT/RIGHT (or A/D) to steer against the slide.", "Don't stay outside the lane lines for long. Last until the road clears."],
  };
  function stakes(name, tier, double) {
    const Cc = current.C, R = Cc.action_minigames.find((x) => x.name === name), p = current.p;
    if (R) return `<b>Win:</b> ${T(String(R.win_text).replace(/\+(\d+) (food|water)\b/g, (m, n, k) => `about ${fmtD(toDays(current, k, +n))} of ${k}`))}. <b>Lose:</b> ${tier === "EASY" ? "nothing (EASY)" : T(R.fail_text)}.${R.fx.fail.alert && tier !== "EASY" ? " NOISE makes your next choice riskier." : ""}`;
    const rw = B.minigames[name];
    if (tier === "HARD") return `<b>Win:</b> +${p.hard_win_health} health. <b>Lose:</b> −${p.hard_loss_damage[0]} to −${p.hard_loss_damage[1]} health.`;
    const g0 = current, amt = (v) => (rw === "fuel" ? `${v / 5} gal fuel` : rw === "health" ? `${v} health` : rw.split(" and ").map((k) => `${fmtD(toDays(g0, k, v)).replace(/^/, "")} of ${k}`).join(" and "));   // v14: food and water in days
    if (tier === "NORMAL") return `<b>Win:</b> +${amt(p.minigame_reward.NORMAL)}. <b>Lose:</b> −${p.normal_loss_damage[0]} to −${p.normal_loss_damage[1]} health.`;
    return `<b>Win:</b> +${amt(p.minigame_reward.EASY * (double ? 2 : 1))}${double ? " (double)" : ""}. <b>Lose:</b> nothing.`;
  }
  // Keep the whole game on screen: scroll it under the bar, then shrink the canvas until the controls fit too
  async function fitGame(card, area) {
    const root = document.documentElement;
    for (let i = 0; i < 30 && area.isConnected; i++) {
      await sleep(i < 5 ? 30 : 120);
      const hudH = document.querySelector(".hud").getBoundingClientRect().height;
      const top = card.getBoundingClientRect().top + window.scrollY - hudH - 8;
      if (Math.abs(window.scrollY - top) > 4) window.scrollTo(0, Math.max(0, top));
      const over = area.getBoundingClientRect().bottom - window.innerHeight + 8;
      const cur = parseFloat(getComputedStyle(root).getPropertyValue("--mg-reserve")) || 330;
      const c = area.querySelector("canvas");
      if (over > 2 && c && c.getBoundingClientRect().height > 170) root.style.setProperty("--mg-reserve", Math.round(cur + over) + "px");
      else if (over <= 2 && i > 6) break;
    }
  }
  function offerRetry(name) {
    return new Promise((resolve) => {
      const card = el("div", "card"); card.appendChild(el("h2", "", "Not this time"));
      card.appendChild(el("p", "text", `You can try ${esc(name)} once more. If you lose again, the loss counts.`));
      const row = el("div", "controls"), a = el("button", "btn", "Try again (last try)"), b = el("button", "btn ghost", "Take the loss");
      row.append(a, b, el("span", "hint", "Enter to try again")); card.appendChild(row);
      screen().innerHTML = ""; screen().appendChild(card); a.focus({ preventScroll: true });
      const done = (v) => { keyHandler = null; sfx("click"); resolve(v); };
      a.onclick = () => done(true); b.onclick = () => done(false); keyHandler = (e) => { if (e.key === "Enter") { done(true); return true; } };
    });
  }
  function broadcastFor(g) {
    try {
      const k = Math.min(g.stops.length - 1, g.place && g.place.b > g.place.a ? g.place.b : (g.place ? g.place.a : 0) + 1), n = g.newsParts(k), w = g.weather(g.stopPlace(k));
      const snow = w[1] >= 6 ? " Snow is common there this time of year, so expect slick roads." : "";
      return `<b>📻 Emergency broadcast</b> “…for travelers heading to ${esc(n.county)}, ${esc(n.state)}: the outbreak there is ${esc(n.word.toLowerCase())} and ${esc(n.trend)}. It averages about ${U(uT, w[0], 0)} there in January.${snow} Keep your tank and water up, and stay off the roads after dark if you can.”`;
    } catch (e) { return "<b>📻 Emergency broadcast</b> “…stay off the roads after dark if you can, and keep your tank and water up.”"; }
  }
  const SIMPLE = {   // v12: one plain sentence per game, shown big at the top of the instructions
    "Lock the Door": "Press SPACE when the white bolt is inside the green zone. Do it twice.",
    "Escape the Horde": "Use the arrow keys to walk to the green EXIT. Don't run into the red figures.",
    "Dodge the Wrecks": "Press LEFT or RIGHT to switch lanes. Miss the wrecks and the infected until the bar at the top fills.",
    "Barricade the Door": "Type each falling word before it reaches the door. Nail 6 words.",
    "Safe or Unsafe?": "For each item, press S if it's safe to eat or drink, or U if it isn't. Get 4 of 5 right.",
    "Count the Infected": "Watch the crowd walk by and count only the RED figures. Then type how many you saw.",
    "Flashlight Search": "Move your light over the 3 supplies to grab them. Don't keep the light on a sleeping figure.",
    "Hold the Signal": "Hold LEFT or RIGHT to keep the red needle inside the moving green band until the Message bar fills.",
    "Siphon the Fuel": "Hold SPACE to fill the can, and let go when the fuel is in the green band. Fill 3 cans.",
    "Black Ice": "Hold LEFT or RIGHT to steer against the slide. Stay between the yellow lines until the road is clear.",
    "Pick the Lock": "Turn with LEFT or RIGHT until the lock glows hot, then press SPACE. Do this for every pin.",
    "Hotwire the Vehicle": "Unscramble each wire's tag, then click that wire and the matching terminal. Never touch the frayed wire.",
    "Backpack Packing": "Click the most useful items that fit in your bag, then press Done. Everything you pack is added to your supplies.",
    "Radio Frequency Tuning": "Use the 4 step buttons to move your channel (red line) into the green band on the dial.",
    "Steady Hand": "Press SPACE when the white ring is in the dark green band (1 point) or right on the bright green line (2 points). 6 points at most.",
    "Panic Typing": "Type the words shown, in order, before time runs out.",
    "Heartbeat Stealth": "Press SPACE only when the marker is in the quiet zone.",
    "Quick-Draw Reaction": "Wait for STRIKE NOW!, then press SPACE as fast as you can. Not before.",
  };
  const SIMPLE5 = { "Backpack Packing": "Items appear one at a time. Press T to take it or L to leave it. Everything you take is added to your supplies.",
    "Panic Typing": "Memorize the words. They disappear after 4 seconds, then type them from memory.",
    "Heartbeat Stealth": "Press SPACE only when BOTH markers are in the quiet zone.", "Quick-Draw Reaction": "Fake signals flash first. Press SPACE only on STRIKE NOW!" };
  function playMinigame(name, tier, double, g, second) {
    return new Promise((resolve) => {
      const A = g.C.action_minigames.find((x) => x.name === name), tw = g.mode === 5 && A && g.C.twists ? g.C.twists[name] : null;
      const env = { mode: g.mode, pack: g.C.pack, batteries: g.flags.includes("BATTERIES") };
      const card = el("div", "card");
      card.appendChild(el("div", "mg-head", `<div><div class="tag">Mini game${A ? " · " + esc(A.category.toLowerCase()) : ""}${tw ? " · 5-day twist: " + esc(tw.name) : ""}</div><h2 style="font-size:clamp(26px,4vw,36px);margin-top:4px">${esc(name)}</h2></div><span class="pill ${tier}">${tier}${double ? " · DOUBLE" : ""}</span>`));
      const simple = (g.mode === 5 && SIMPLE5[name]) || SIMPLE[name]; if (simple) card.appendChild(el("p", "mg-simple", `<b>How to win:</b> ${esc(simple)}`));
      if (storyWhy && storyWhy.name === name) card.appendChild(el("p", "text", T(storyWhy.why)));
      if (second) card.appendChild(el("p", "because", "Second and last try."));
      const tpm = tip("minigame"); if (tpm) card.appendChild(tpm);
      if (g.lastRoll && dev) { const L = g.lastRoll, sh = L.shifted - L.roll; card.appendChild(el("p", "roll", `Dice roll: ${L.roll}${sh ? ` ${sh > 0 ? "+" : "−"} ${Math.abs(sh)} (${sh > 0 ? "your last two answers were good" : "your last two answers were risky"}) = ${L.shifted}` : ""} → <b>${L.tier}</b>. 1–39 hard · 40–80 normal · 81–100 easy.`)); g.lastRoll = null; }
      const grab = tw && name === "Backpack Packing", bpSlots = g.C.pack && g.C.pack.slots ? g.C.pack.slots[tier] : null;
      const rows = A ? [["Goal", T(A.goal)], ["How to play", T(grab ? `Items come one at a time. Press T to take or L to leave. Your backpack holds ${bpSlots} slots.` : A.how)], ...(tw && !grab ? [["5-day twist", T(tw.how)]] : []),
        ["This tier", grab ? `<b>${bpSlots} slots</b>, 5 seconds per item. Win = at least ${Math.round(g.C.pack.win_share * 100)}% of the best possible load.` : T((A.tiers.split("|").map((x) => x.trim()).find((x) => x.startsWith(tier)) || "").replace(tier, "").trim())], ["Stakes", stakes(name, tier, double)]]
        : [["Goal", esc(INFO[name][0])], ["Controls", esc(INFO[name][1])], ["To win", esc(INFO[name][2])], ["Stakes", stakes(name, tier, double)]];
      const tbl = el("table", "howto", rows.map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`).join("")); card.appendChild(tbl);
      const row = el("div", "controls"); const start = el("button", "btn", "Start"); row.append(start, el("span", "hint", "Enter to start · P to pause")); card.appendChild(row);
      screen().innerHTML = ""; screen().appendChild(card); start.focus({ preventScroll: true });
      let started = false;
      const go = async () => {
        if (started || paused) return; started = true; keyHandler = null; row.remove(); tbl.classList.add("compact");
        document.body.classList.add("mg-on"); window.scrollTo(0, 0);
        document.documentElement.style.setProperty("--mg-reserve", "300px");
        const area = el("div", "mg-area"); card.appendChild(area);
        const cd = el("div", "count"); area.appendChild(cd);
        for (const t of ["3", "2", "1"]) { cd.textContent = t; sfx("countdown"); const t0 = K.now(); while (K.now() - t0 < 550) await sleep(30); }
        cd.remove(); sfx("go");
        const playing = GAMES.play(area, name, tier, env);
        fitGame(card, area);
        const res = await playing; storyWhy = null;
        document.body.classList.remove("mg-on");
        keyHandler = null; keyUpHandler = null;
        const h = el("h2", "", res.win ? "Good job!" : "Not this time"); h.style.cssText = `margin-top:12px;color:${res.win ? "var(--safe)" : "var(--red)"}`; card.appendChild(h);
        if (res.note) card.appendChild(el("p", "hint", esc(res.note)));
        if (res.win && (name === "Radio Frequency Tuning" || name === "Hold the Signal")) {   // v12: a clear signal brings a short, useful broadcast (real data for your next stop; never the answer to a choice)
          card.appendChild(el("div", "broadcast", broadcastFor(g))); sfx("good");
          await waitContinue(card); resolve(res); return;
        }
        await sleep(1200); resolve(res);
      };
      start.onclick = go; keyHandler = (e) => { if (e.key === "Enter") { go(); return true; } };
    });
  }

  // ================================================================ survival odds (developer mode): replay your choices, then simulate the rest
  // A copy of the game replays every choice and mini game result so far (same seed, so it reaches exactly where you are),
  // then the random streams are re-seeded and a sensible player (the "balanced" policy) finishes the trip. 200 copies.
  async function simFrom(t, k, alt, seed2) {
    const g2 = new Z.Game(B, t.code, t.seed, null, t.mode); g2.hard = t.hard; applyPerk(g2, t.perk);
    let ci = 0, gi = 0, oc = 0, re = false;
    const reseed = () => { if (!re) { re = true; g2.rng = new Z.Streams(seed2); } };
    if (k === 0) reseed();
    await g2.run({
      choose: (g, s, o) => { if (ci < k) { const at = ci++; t.parts.filter((x) => x === at).forEach(() => g.partWays()); return alt && at === k - 1 ? alt : t.choices[at]; } reseed(); return Z.POLICIES.balanced(g, s, o.filter((x) => !x.disabled)); },
      outcome() { oc += 1; if (oc >= k) reseed(); },
      minigame() { return !re && gi < t.games.length ? t.games[gi++] : null; }, message() {}, end() {},
    });
    return g2.ending === "VICTORY";
  }
  async function oddsAt(t, k, alt, n, job) {
    let w = 0;
    for (let i = 0; i < n; i++) {
      if (job != null && job !== oddsJob) return null;
      w += (await simFrom(t, k, alt, 7919 * (i + 1) + k)) ? 1 : 0;
      if (i % 10 === 9) await sleep(0);
    }
    return w / n;
  }
  function setOdds(v, prev) {
    const vb = $("odds-v"), bar = $("odds-bar"), d = $("odds-d"); if (!vb) return;
    if (v == null) { vb.textContent = "…"; d.textContent = ""; return; }
    vb.textContent = Math.round(v * 100) + "%"; bar.style.width = Math.round(v * 100) + "%"; bar.style.background = v >= 0.6 ? "var(--safe)" : v >= 0.3 ? "var(--sand)" : "var(--red)";
    if (prev != null) { const dd = Math.round((v - prev) * 100); d.textContent = dd ? (dd > 0 ? "↑ " : "↓ ") + Math.abs(dd) : "±0"; d.className = "delta " + (dd > 0 ? "up" : dd < 0 ? "down" : ""); }
  }
  async function computeOdds(g, label) {
    if (!trace || !dev || g.ending) return;
    const job = ++oddsJob, k = trace.choices.length, t = JSON.parse(JSON.stringify(trace));
    $("odds-v").textContent = "…";
    const v = await oddsAt(t, k, null, 200, job);
    if (v == null || job !== oddsJob) return;
    const prev = oddsHist.length ? oddsHist[oddsHist.length - 1].v : null;
    oddsHist.push({ k, v, label: label || "Start", day: g.day() });
    setOdds(v, prev);
  }

  // ================================================================ attempts (shared db when available, else this browser)
  const LOCAL = "ze_attempts_v2";
  let dbP = null, userP = null;
  // v12: scores are saved on this device only (no shared database, so nobody is asked to sign in). They never reset.
  const getDB = () => (dbP ||= Promise.resolve(null));
  const getUser = () => (userP ||= Promise.resolve(null));
  function breakdown(g) {
    const won = g.ending === "VICTORY", arr = g.arrivalHour != null ? g.arrivalHour : g.hour;
    const parts = [["Survived", won ? 1000 : 0], ["Health", Math.round(g.health * 4)], ["Supplies left", Math.round((g.food + g.water) / 2)],
      ["Time to spare", won ? Math.round(Math.max(0, g.p.deadline_hours - arr) * 3) : 0], ["Distance", Math.round((g.miles / g.totalMi) * 300)],
      ["Kindness and missions", Math.round((g.bonus || 0) * KIND_X)], ["Smart choices", pts ? pts.choice : 0], ["Streaks", pts ? pts.streakPts : 0],
      ["Quick answers", pts ? pts.speed : 0], ["Mini games", pts ? pts.minigame : 0]];
    const sub = parts.reduce((a, x) => a + x[1], 0);
    return { parts, sub, total: Math.round(sub * (g.hard ? 1.5 : 1)) };
  }
  function scoreOf(g) { return breakdown(g).total; }
  function titleOf(g) {
    const won = g.ending === "VICTORY", arr = g.arrivalHour != null ? g.arrivalHour : g.hour, spare = won ? g.p.deadline_hours - arr : 0;
    if (won && g.health < 10) return ["Barely Breathing", "You made it with almost nothing left."];
    if ((g.bonus || 0) >= 150) return ["The Good Samaritan", "You went out of your way to help people."];
    if (won && spare >= 12) return ["Speed Demon", "You beat the deadline by half a day or more."];
    if (pts && pts.best >= 6) return ["Streak Master", `${pts.best} smart choices in a row.`];
    if (pts && pts.risky >= 3) return ["Daredevil", "Your risky calls kept paying off."];
    if (pts && pts.games >= 3 && pts.wins === pts.games) return ["Arcade Ace", "You won every mini game."];
    if (!(g.perksSeen || []).length) return ["Lone Wolf", "You never picked anyone up."];
    return won ? ["Survivor", "You got there."] : ["Fallen Traveler", "The road won this time."];
  }
  // ---- developer mode: look up any run by its number and see exactly what happened
  async function runLookup(raw) {
    const id = String(raw || "").toUpperCase().replace(/[^0-9A-Z]/g, "").replace(/^RUN/, "");
    if (!id) return;
    const card = openModal(`<h2 style="font-size:24px">Run #${esc(id)}</h2><p class="hint">Looking it up…</p>`);
    const A = await allAttempts(), r = A.list.find((x) => (x.run || "").toUpperCase() === id);
    if (!r) { card.innerHTML = `<h2 style="font-size:24px">Run #${esc(id)}</h2><p class="text">No run with that number was saved on this device.</p><div class="controls"><button class="btn" id="rl-close">Close</button></div>`; card.querySelector("#rl-close").onclick = closeModal; return; }
    const content = r.mode === 5 ? B.content5 : B.content, city = content.cities.find((c) => c.code === r.city) || {};
    const KN = { main: "Main scene", local: "Stop scene", route: "Fork", rescue: "Emergency", fallback: "Emergency", wound: "Treat the wound", gate: "Gate", callback: "Callback", companion: "Passenger", mission: "Side mission", mini: "Mini game" };
    const rows = (r.detail || []).map((d) => {
      if (d.k === "stop") return `<tr class="rl-stop"><td>${esc(d.w)}</td><td colspan="4"><b>Arrived: ${esc(d.s)}</b> · ${esc(d.i)} danger</td></tr>`;
      const pts = (d.p || []).map(([n, w]) => `<div><b class="${n > 0 ? "pos" : n < 0 ? "neg" : ""}">${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n)}</b> ${esc(w)}</div>`).join("") || `<span class="hint">no points</span>`;
      if (d.k === "mini") return `<tr><td>${esc(d.w)}</td><td>Mini game</td><td>${esc(d.s)} (${esc(d.tier)})</td><td>${d.win ? "Won" : "Lost"}${d.retried ? " (2nd try)" : ""}</td><td>${pts}</td></tr>`;
      const eff = [d.hp ? `${d.hp > 0 ? "+" : "−"}${Math.abs(d.hp)} health` : "", d.f ? `${d.f > 0 ? "+" : "−"}${Math.abs(d.f)} food` : "", d.wa ? `${d.wa > 0 ? "+" : "−"}${Math.abs(d.wa)} water` : ""].filter(Boolean).join(", ");
      return `<tr><td>${esc(d.w)}</td><td>${esc(KN[d.k] || d.k)}</td><td><b>${esc(d.s)}</b><br>${esc(d.c)} <span class="dev">${esc(d.r)} · injury risk ${d.ip}%</span></td><td>${d.hurt ? "Hurt. " : ""}${d.inf ? "Scratched. " : ""}${esc(eff || "no change")}</td><td>${pts}</td></tr>`;
    }).join("");
    card.innerHTML = `<div class="row" style="justify-content:space-between"><h2 style="font-size:24px">Run #${esc(id)}</h2><button class="btn ghost small" id="rl-close">Close</button></div>
      <p class="text"><b>${esc(A.name(r))}</b> · ${esc(city.start || r.city)} → ${esc(city.end || "")} · ${r.mode}-day${r.hard ? " · Hard" : ""} · ${new Date(r.t).toLocaleString()}</p>
      <p class="text">${esc(END_NAME[r.ending] || r.ending)}${r.cause ? ": " + esc(r.cause) : ""} · Score <b>${fmt(r.score)}</b> · health ${r.health} · ${r.miles} miles · ${r.days} days${r.pts ? ` · choice points ${r.pts.choice}, streaks ${r.pts.streak}, quick answers ${r.pts.speed}, mini games ${r.pts.minigame}, bonus ${r.bonus}` : ""}</p>
      ${r.detail ? `<div class="rl-wrap"><table class="rl"><thead><tr><th>When</th><th>Type</th><th>Scene and choice</th><th>What happened</th><th>Points and why</th></tr></thead><tbody>${rows}</tbody></table></div>` : `<p class="hint">This run was saved before run breakdowns existed (or it is one of the older runs whose details were trimmed).</p>`}`;
    card.querySelector("#rl-close").onclick = closeModal;
  }
  async function saveAttempt(g) {
    const rec = { t: Date.now(), mode: g.mode, city: g.code, ending: g.ending, cause: causeOf(g).short, score: scoreOf(g), health: Math.round(g.health), days: +(g.hour / 24).toFixed(2), miles: Math.round(g.miles), injuries: g.injuries, infected: g.infections > 0,
      bonus: g.bonus || 0, forks: g.forks || {}, vt: g.victoryType || null, hard: !!g.hard, title: titleOf(g)[0],
      name: group ? group.names[group.idx] : store.get("ze_nick", ""), group: group ? group.code + ":" + (group.t0 ||= Date.now()) : "",
      run: runId, detail: runDetail.slice(0, 120), pts: pts ? { choice: pts.choice, streak: pts.streakPts, speed: pts.speed, minigame: pts.minigame } : null };
    const slim = (arr) => arr.map((r, i) => (i < arr.length - 15 && r.detail ? Object.assign({}, r, { detail: undefined }) : r));
    if (demoNoSave) return rec;   // presenter jumps are never saved
    const mine = store.get(LOCAL, []); mine.push(rec); store.set(LOCAL, slim(mine.slice(-500)));
    await writeShared((runs) => slim(runs.concat([rec])));
    return rec;
  }
  async function writeShared(f) {
    const db = await getDB(), user = await getUser();
    if (db && user) { try { const id = await user.id(); if (id) { const ref = db.doc("attempts/" + id); const snap0 = await ref.get(); const runs = f(((snap0.exists && snap0.data().runs) || [])).slice(-60); await ref.set({ runs }); } } catch (e) { /* can't write: local copy kept */ } }
  }
  async function renameAttempt(rec, name) {
    rec.name = name; store.set("ze_nick", name);
    store.set(LOCAL, store.get(LOCAL, []).map((r) => (r.t === rec.t ? Object.assign(r, { name }) : r)));
    await writeShared((runs) => runs.map((r) => (r.t === rec.t ? Object.assign({}, r, { name }) : r)));
  }
  async function allAttempts() {
    const out = []; let shared = false;
    const db = await getDB(), user = await getUser();
    let myId = null; try { myId = user ? await user.id() : null; } catch (e) { myId = null; }
    if (db) {
      try {
        const res = await Promise.race([db.collection("attempts").get(), sleep(10000).then(() => null)]);
        if (res) { shared = true; res.docs.forEach((d) => ((d.data() || {}).runs || []).forEach((r) => out.push(Object.assign({ who: d.id, me: d.id === myId }, r)))); }
      } catch (e) { shared = false; }
    }
    if (!shared) store.get(LOCAL, []).forEach((r) => out.push(Object.assign({ who: "you", me: true }, r)));
    let names = {}; if (shared && user && user.profiles) { try { const ps = await user.profiles([...new Set(out.map((r) => r.who))]); Object.entries(ps || {}).forEach(([k, v]) => (names[k] = (v && v.name) || "")); } catch (e) { names = {}; } }
    return { list: out, shared, name: (r) => r.name || (r.me ? "You" : names[r.who] || "Another player") };
  }
  const END_NAME = { VICTORY: "Survived", DIED: "Died", TURNED: "Turned", TOO_LATE: "Too late", STRANDED: "Stranded", DENIED: "Turned away" };
  function attemptsTable(A, city, m, highlightT) {
    const rows = A.list.filter((r) => r.city === city && r.mode === m).sort((a, b) => b.score - a.score);
    if (!rows.length) return `<p class="hint">No attempts yet for this start city in ${m}-day mode.</p>`;
    return `<div class="scroll"><table><tr><th>#</th><th>Player</th><th>Result</th><th class="num">Score</th><th class="num">Health</th><th class="num">Days</th><th>When</th></tr>${rows.slice(0, 12).map((r, i) => `<tr class="${r.t === highlightT && r.me ? "me" : ""}"><td>${i + 1}</td><td>${esc(A.name(r))}</td><td>${esc(END_NAME[r.ending] || r.ending)}</td><td class="num">${fmt(r.score)}</td><td class="num">${r.health}</td><td class="num">${r.days.toFixed(1)}</td><td>${new Date(r.t).toLocaleDateString()}</td></tr>`).join("")}</table></div>`;
  }
  async function attSummary() { const mine = store.get(LOCAL, []); $("att-summary").textContent = mine.length ? `${mine.length} attempt${mine.length > 1 ? "s" : ""} on this device · best ${fmt(Math.max(...mine.map((r) => r.score)))} points. Compare with players from the same start city.` : "See how your runs compare with other players who started in the same city."; }
  async function openAttempts() {
    const m = $("modal"), card = $("modal-card"); m.classList.remove("hidden"); card.innerHTML = `<h2 style="font-size:28px">Past attempts</h2><p class="hint">Loading…</p>`;
    const A = await allAttempts(); const content = mode === 5 ? B.content5 : B.content;
    card.innerHTML = `<div class="row" style="justify-content:space-between"><h2 style="font-size:28px">Past attempts · ${mode}-day mode</h2><button class="btn ghost small" id="att-close">Close</button></div><p class="hint">${A.shared ? "Everyone who plays this page, ranked by score." : "Only this device's attempts are available here (shared scores need the hosted page while signed in)."} Score = 1,000 for surviving + 4 × health + half of food and water + 3 × hours to spare + up to 300 for distance + bonus points.</p>` +
      content.cities.map((c) => `<h3 style="font-size:17px;margin:16px 0 6px">${esc(c.start)} → ${esc(c.end)}</h3>${attemptsTable(A, c.code, mode)}`).join("");
    $("att-close").onclick = () => m.classList.add("hidden");
  }

  // ================================================================ end screen
  // Why the run ended, in plain words, from what actually happened (health log, infection, clock, fuel).
  function causeOf(g) {
    const p = g.p, sum = (f) => healthLog.filter(f).reduce((a, x) => a + x.amount, 0);
    const injuredF = (x) => /^injured: /.test(x.why) || /^injury|^cost/.test(x.source), hungerF = (x) => /ran out of/.test(x.why), gameF = (x) => /^minigame/.test(x.source) || /mini game/.test(x.why), roadF = (x) => x.source === "road accident", coldF = (x) => x.source === "cold";
    const inj = runLog.filter((r) => r.type === "injury"), cold = inj.filter((r) => r.outdoors && r.weather > 1.15);
    const coldTxt = cold.length ? ` ${cold.length} of them happened outdoors in freezing or snowy weather (${T(Math.round(Math.min(...cold.map((r) => r.temp))) + "°F")} at the coldest), which made getting hurt more likely.` : "";
    const lines = [];
    if (g.ending === "DIED") {
      const last = healthLog[healthLog.length - 1];
      const parts = [["injuries from your choices", sum(injuredF), inj.length], ["running out of food or water", sum(hungerF), 0], ["lost mini games", sum(gameF), 0], ["road accidents", sum(roadF), 0], ["exposure to the cold", sum(coldF), 0]].filter((x) => x[1] > 0.5).sort((a, b) => b[1] - a[1]);
      const hungry = sum(hungerF), hungryWhat = healthLog.filter(hungerF).map((x) => x.why.replace("you ran out of ", "")).pop();
      const main = parts[0] ? parts[0][0] : "your injuries";
      const short = parts[0] && parts[0][0] === "exposure to the cold" ? "Died of exposure to the cold" : hungry > 0.5 && parts[0] && parts[0][0] === "running out of food or water" ? `Went too long without ${hungryWhat}` : cold.length && main === "injuries from your choices" ? "Injuries, made worse by the cold" : main.replace(/^./, (m) => m.toUpperCase());
      lines.push(`Your health reached 0.${last ? ` The final blow: ${T(last.why.replace(/^injured: /, "injured while you chose “") + (/^injured: /.test(last.why) ? "”" : ""))}.` : ""}`);
      if (parts.length) lines.push(`Where your health went: ${parts.map((x) => `${x[0]} −${Math.round(x[1])}${x[2] ? ` (${x[2]} time${x[2] > 1 ? "s" : ""})` : ""}`).join(", ")}.`);
      if (hungry > 0.5) lines.push(`You ran out of ${esc(hungryWhat)}. Once food or water hits 0, you lose health every hour (about ${p.starving_damage_per_12h} per 12 h without food, ${p.dehydrated_damage_per_12h} per 12 h without water).`);
      if (inj.length && coldTxt) lines.push(`You were injured ${inj.length} time${inj.length > 1 ? "s" : ""}.` + coldTxt);
      if (sum(coldF) > 0.5) lines.push(`The cold cost you ${Math.round(sum(coldF))} health. Being outdoors or sleeping without heat at stops with freezing January weather hurts every hour; a coat, shelter or a running heater stops it.`);
      return { short, lines };
    }
    if (g.ending === "TURNED") {
      const bite = runLog.filter((r) => r.type === "infection").pop(), inf = g.infection;
      const fails = g.events.filter((e) => e.type === "treatment" && !e.ok).length;
      lines.push(bite ? `You were ${inf && inf.kind === "bite" ? "bitten" : "scratched"} at “${T(bite.scene)}” (${esc(g.fmtHour(bite.hour))}) when you chose “${T(bite.option)}”.` : `You were infected at ${esc(g.fmtHour(inf ? inf.at : g.hour))}.`);
      if (/gate/.test(g.endingDetail || "")) lines.push("You made it to the safe zone, but the screening found the infection and the treatment there failed (it works 90% of the time).");
      else lines.push(`The infection turns you about ${p.incubation_hours_player} hours after the ${inf && inf.kind === "bite" ? "bite" : "scratch"}. You went ${inf ? Math.round(g.hour - inf.at) : "–"} hours without treatment.${fails ? ` ${fails} treatment attempt${fails > 1 ? "s" : ""} failed.` : ""} Medicine, a medic or clinic option, or reaching the safe zone in time could have saved you.`);
      return { short: /gate/.test(g.endingDetail || "") ? "Infected; treatment at the gate failed" : "Infected and not treated in time", lines };
    }
    if (g.ending === "TOO_LATE") {
      const left = Math.max(0, g.totalMi - g.miles);
      const sealDay = g.mode === 5 ? 5 : 7;   // v15: at the gate itself, say how late you were, not "0 miles away"
      if (left >= 1) lines.push(`The safe zone sealed at midnight on Day ${sealDay}, and you were still ${T(fmt(left) + " miles")} away.`);
      else { const late = Math.max(0, g.hour - g.p.deadline_hours), lt = late >= 1 ? `${Math.round(late)} ${Math.round(late) === 1 ? "hour" : "hours"}` : "minutes";
        lines.push(`You reached the gate, but the safe zone had already sealed at midnight on Day ${sealDay}. You were ${lt} too late.`); }
      lines.push("Long rests, detours, waiting out fuel problems and slow night driving all add hours.");
      return { short: "Arrived after the gates sealed", lines };
    }
    if (g.ending === "STRANDED") {
      lines.push(`You ran out of fuel or lost your vehicle and couldn't find another way forward ${T(g.endingDetail || "")}.`);
      return { short: "Stranded without fuel or a ride", lines };
    }
    if (g.ending === "DENIED") { lines.push("You reached the safe zone, but the guards turned you away at the gate."); return { short: "Turned away at the gate", lines }; }
    lines.push(esc(Z.ENDINGS[g.ending]) + (g.endingDetail ? ` (${T(g.endingDetail)})` : ""));
    return { short: "Reached the safe zone", lines };
  }
  function causeBlock(g) {
    const c = causeOf(g), box = el("div", g.ending === "VICTORY" ? "sec" : "sec cause");
    if (g.ending !== "VICTORY") box.appendChild(el("div", "tag", `Why it ended: ${esc(c.short)}`));
    c.lines.forEach((l) => box.appendChild(el("p", "text", l)));
    return box;
  }
  const END_COL = { VICTORY: "var(--safe)", DIED: "var(--red)", TURNED: "var(--violet)", TOO_LATE: "var(--sand)", STRANDED: "var(--ice)", DENIED: "var(--muted)" };
  const END_TITLE = { VICTORY: "You survived", DIED: "You didn't make it", TURNED: "You turned", TOO_LATE: "Too late", STRANDED: "Stranded", DENIED: "Turned away" };
  // ================================================================ v19: long-term outlook (end screen)
  // Turns the player's choices into a play style, then asks the game's own SEIR outbreak: if you kept
  // playing like this, what are your odds of lasting until the outbreak burns out? The chance of dying
  // each day comes from the infected share where you are (the SEIR model), how you play, the cold, and
  // running short of supplies. The range comes from how sure we can be of a style seen in ~12 choices
  // (Beta distributions), seeded with the run number so a run always gets the same answer.
  const OUT_N = 400;
  function styleOf() {
    const ch = styleLog.filter((x) => x.kind !== "wound");
    const n = ch.length, offers = ch.filter((x) => x.offered), inf = g0infections();
    const cnt = {
      n, risky: ch.filter((x) => x.rating === "RISKY" || x.rating === "WORST").length, crowd: ch.filter((x) => x.crowd).length,
      night: ch.filter((x) => x.night).length, offers: offers.length, took: offers.filter((x) => x.took).length, help: ch.filter((x) => x.help).length,
      wounds: inf.n, quick: inf.quick, bites: inf.bites,
    };
    return cnt;
  }
  function g0infections() {   // wounds and how fast they were treated (in choices)
    const ev = current ? current.events : [], infs = ev.filter((e) => e.type === "infected");
    let quick = 0;
    infs.forEach((e) => { const t = ev.find((x) => x.type === "treatment" && x.ok && x.hour >= e.hour); if (t && t.hour - e.hour <= 14) quick++; });
    return { n: infs.length, quick, bites: styleLog.filter((x) => x.bite).length };
  }
  function betaSample(rng, a, b) {   // Beta(a, b) from two gamma draws (a, b >= 1)
    const gam = (k) => { const d = k - 1 / 3, c = 1 / Math.sqrt(9 * d); for (;;) { let x, v; do { const u1 = rng(), u2 = rng(); x = Math.sqrt(-2 * Math.log(u1 || 1e-9)) * Math.cos(6.283185 * u2); v = 1 + c * x; } while (v <= 0); v = v * v * v; const u = rng(); if (u < 1 - 0.0331 * x ** 4 || Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v; } };
    const x = gam(a), y = gam(b); return x / (x + y);
  }
  function longTraj(g, i) {   // the same SEIR curve the game uses for stop i, solved out to 150 days
    const t = g.traj[i], P = Object.assign({}, g.p, { seir_horizon_days: 150 }), s = g.stops[i];
    return new Z.Trajectory(g.counties[s.geoid].density, g.stations[s.station].tavg_f, g.strength, P, t.am, s.i0);
  }
  function burnOut(T, d0) {   // the day the outbreak fades: past its peak and under 0.2% infected (or 5% of the peak)
    let peak = 0, pd = d0; for (let d = 0; d <= 150; d++) { const I = T.at(d)[2]; if (I > peak) { peak = I; pd = d; } }
    for (let d = Math.max(pd, Math.ceil(d0) + 7); d <= 150; d++) { const I = T.at(d)[2]; if (I < 0.002 || I < peak * 0.05) return d; }
    return 150;
  }
  function dayHaz(st, I, dm, tempF) {   // one day's chance of dying: infection (more people around = more contact), injuries, supplies, cold
    const contact = 0.55 + 2.6 * st.crowd + 0.9 * st.night + 1.1 * st.risky + 0.25 * Math.min(st.help, 1);
    const treat = 0.45 + 0.45 * st.treat;   // quick treatment works 90% of the time; late treatment about half as often
    const pInf = Math.min(0.9, I * contact * 0.08 * dm * dm);
    const pInj = 0.0012 + 0.0055 * st.risky + 0.0022 * st.night;
    const pShort = (0.0004 + 0.018 * (1 - st.supply)) * (1 - 0.06 * Math.min(5, st.helpN));
    const cold = tempF < 32 ? 0.0006 * (32 - tempF) / 10 : 0;
    return Math.min(0.95, pInf * (1 - treat) + pInj + pShort + cold);
  }
  function liveOdds(st, T, d0, dEnd, tempF) {   // chance of lasting from day d0 to dEnd, playing with style st
    let surv = 1;
    for (let d = Math.ceil(d0); d < dEnd; d++) surv *= 1 - dayHaz(st, T.at(d)[2], T.dm, tempF);
    return surv;
  }
  function outlook(g) {
    const c = styleOf(), seed = Z.fnv1a ? Z.fnv1a("outlook:" + runId) : 12345, rng = Z.Mulberry32 ? (() => { const m = new Z.Mulberry32(seed); return () => m.random(); })() : Math.random;
    const pr = (k, n) => (k + 1) / (n + 2);   // the "best guess" style (Laplace)
    const point = { risky: pr(c.risky, c.n), crowd: pr(c.crowd, c.n), night: pr(c.night, c.n), supply: c.offers ? pr(c.took, c.offers) : 0.6, treat: c.wounds ? pr(c.quick, c.wounds) : 0.75, help: pr(c.help, c.n), helpN: c.help };
    const draw = () => ({ risky: betaSample(rng, c.risky + 1, c.n - c.risky + 1), crowd: betaSample(rng, c.crowd + 1, c.n - c.crowd + 1), night: betaSample(rng, c.night + 1, c.n - c.night + 1),
      supply: c.offers ? betaSample(rng, c.took + 1, c.offers - c.took + 1) : betaSample(rng, 3, 2), treat: c.wounds ? betaSample(rng, c.quick + 1, c.wounds - c.quick + 1) : betaSample(rng, 3, 1),
      help: point.help, helpN: c.help });
    const d0 = g.hour / 24, ended = g.ending === "VICTORY" ? g.stops.length - 1 : Math.min(g.stops.length - 1, g.place.a);
    const where = g.ending === "VICTORY" || g.ending === "DENIED" || g.ending === "TOO_LATE" ? g.stops.length - 1 : ended;
    const Ts = {}; const T = (i) => (Ts[i] = Ts[i] || longTraj(g, i));
    const dEnd = burnOut(T(where), d0), temp = (i) => g.stations[g.stops[i].station].tavg_f;
    const odds = (st, i) => liveOdds(st, T(i), d0, Math.max(dEnd, burnOut(T(i), d0)), temp(i));
    const draws = Array.from({ length: OUT_N }, draw), sims = draws.map((st) => odds(st, where)).sort((a, b) => a - b);
    const q = (p) => sims[Math.min(sims.length - 1, Math.floor(p * sims.length))];
    let mid = odds(point, where), lo = q(0.1), hi = q(0.9);
    // the single change that helps most
    const changes = [["staying out of crowds", { crowd: 0.02 }], ["picking fewer risky options", { risky: 0.08 }], ["not driving at night", { night: 0.03 }], ["taking water and food whenever it's offered", { supply: 0.95 }], ["treating wounds the first turn you can", { treat: 1 }]].filter(([w]) => c.wounds || !/wounds/.test(w))   // v24: no wound tip without wounds
      .map(([w, ch]) => [w, odds(Object.assign({}, point, ch), where)]).sort((a, b) => b[1] - a[1]);
    const best = changes[0][1] - mid >= 0.05 ? changes[0] : null;
    // the best place to sit it out, among the stops you passed
    const seen = g.ending === "VICTORY" ? g.stops.length : Math.max(1, ended + 1), places = [];
    for (let i = 0; i < seen; i++) { const s = g.stops[i]; if (places.some((p) => p.geoid === s.geoid)) continue; places.push({ i, geoid: s.geoid, label: s.label.replace(/ safe zone.*$/i, "").replace(/\s*\(.*\)$/, ""), density: g.counties[s.geoid].density, temp: temp(i), p: odds(point, i) }); }
    places.sort((a, b) => b.p - a.p);
    // compared with other play styles on this route (random styles, same place)
    const others = Array.from({ length: 300 }, () => odds({ risky: rng(), crowd: rng(), night: rng(), supply: rng(), treat: rng(), help: rng() * 0.4, helpN: Math.floor(rng() * 4) }, where));
    const better = Math.round(others.filter((x) => x < mid).length / others.length * 100);
    // calibration (dev view): predicted odds vs lives actually simulated one by one with the same daily risks
    const cal = [0, 0, 0, 0, 0].map(() => ({ n: 0, pred: 0, won: 0 }));
    for (let k = 0; k < 250; k++) {
      const st = { risky: rng(), crowd: rng(), night: rng(), supply: rng(), treat: rng(), help: rng() * 0.4, helpN: Math.floor(rng() * 4) }, p = odds(st, where), b = Math.min(4, Math.floor(p * 5));
      const Tw = T(where); let alive = true;
      for (let d = Math.ceil(d0); d < dEnd && alive; d++) if (rng() < dayHaz(st, Tw.at(d)[2], Tw.dm, temp(where))) alive = false;
      cal[b].n++; cal[b].pred += p; cal[b].won += alive ? 1 : 0;
    }
    const turned = g.ending === "TURNED";
    if (turned) { mid = 0; lo = 0; hi = 0; }
    return { c, point, mid, lo, hi, best, places, better, dEnd, where, label: g.stops[where].label, turned, made: g.ending === "VICTORY", cal, n: OUT_N, sims, changes };
  }
  const ARCH = {
    sam: ["🤝", "The Good Samaritan", "SAMARITAN", "#e8c27a"], gam: ["🎲", "The Gambler", "GAMBLER", "#e8c27a"], lit: ["🎒", "The Light Traveler", "TRAVELER", "#7cc4ff"],
    nite: ["🌙", "The Night Driver", "NIGHT", "#b9a6ff"], plan: ["🧭", "The Planner", "PLANNER", "#4fd1a1"], stdy: ["🛡️", "The Steady Hand", "STEADY", "#7cc4ff"],
  };
  function archOf(c) {
    const r = c.n ? c.risky / c.n : 0, cr = c.n ? c.crowd / c.n : 0, nt = c.n ? c.night / c.n : 0;
    if (c.help >= 3) return ARCH.sam;
    if (r >= 0.45) return ARCH.gam;
    if (c.offers >= 2 && c.took / c.offers < 0.5) return ARCH.lit;
    if (nt >= 0.35) return ARCH.nite;
    if (r <= 0.2 && cr <= 0.15) return ARCH.plan;
    return ARCH.stdy;
  }
  // ================================================================ v25: towns (every U.S. county)
  // The weather-free outbreak model behind "How Would Your Town Do?" and the end screen's best and avoid areas.
  // Real inputs: Census 2023 population and land area (density), CDC SVI 2022 (vulnerability, age 65+). No weather.
  // Fictional rule: the outbreak starts in rural Nebraska (the backstory) and reaches each county later the farther away it is.
  let TW = null, twLoading = null;
  const TW_ORIGIN = [41.4, -99.6], TW_MIN_POP = 20000;
  const TYPICAL = { risky: 0.3, crowd: 0.2, night: 0.2, supply: 0.6, treat: 0.75, help: 0.1, helpN: 1 };
  const GRADE = [["A", 0.85, "#4fd1a1"], ["B", 0.6, "#7cc4ff"], ["C", 0.3, "#e8c27a"], ["D", 0.1, "#ff8f7a"], ["F", 0, "#ff5b4f"]];
  function loadTowns() {
    if (TW) return Promise.resolve(TW);
    if (window.__ZE_TOWNS) return Promise.resolve(TW = prepTowns(window.__ZE_TOWNS));
    if (!twLoading) twLoading = new Promise((res, rej) => {
      const s = document.createElement("script"); s.src = "towns.js?v=25";
      s.onload = () => { try { res(TW = prepTowns(window.__ZE_TOWNS)); } catch (e) { rej(e); } };
      s.onerror = () => { twLoading = null; rej(new Error("towns.js did not load")); };
      document.head.appendChild(s);
    });
    return twLoading;
  }
  function milesBetween(a, b, c, d) { const r = Math.PI / 180; return 3959 * 2 * Math.asin(Math.sqrt(Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2)); }
  function prepTowns(D) {
    const P = Object.assign({}, B.params, { seir_horizon_days: 150, seir_dt_days: 0.25 });
    const C = D.counties.map((c) => ({ geoid: c[0], name: c[1], st: c[2], pop: c[3], land: c[4], lat: c[5], lon: c[6], svi: c[7], p65: c[8], noveh: c[9], dens: c[3] / Math.max(c[4], 0.1) }));
    const by = {}; C.forEach((c) => (by[c.geoid] = c));
    const t = { D, C, by, P, places: D.places, zips: D.zips, states: D.states };
    // every county's typical-player odds, ranked, give its readiness grade
    const all = C.map((c) => townOdds(TYPICAL, c, t)).sort((a, b) => a - b);
    C.forEach((c) => { const o = townOdds(TYPICAL, c, t); let lo = 0, hi = all.length; while (lo < hi) { const m = (lo + hi) >> 1; if (all[m] < o) lo = m + 1; else hi = m; } c.pct = lo / all.length; c.grade = GRADE.find((g) => c.pct >= g[1]); });
    return t;
  }
  function townTraj(c, t = TW) {
    if (c.T) return c.T;
    const i0 = Math.max(1e-9, 1e-3 * Math.exp(-milesBetween(TW_ORIGIN[0], TW_ORIGIN[1], c.lat, c.lon) / 350));
    c.T = new Z.Trajectory(c.dens, 50, 1, t.P, Z.ageMultiplier(c.p65, t.D.ageMean, t.P), i0);   // 50°F = no weather effect
    let peak = 0, pd = 0; for (let d = 0; d <= 150; d++) { const I = c.T.at(d)[2]; if (I > peak) { peak = I; pd = d; } }
    let end = 150; for (let d = Math.max(pd, 14); d <= 150; d++) { const I = c.T.at(d)[2]; if (I < 0.002 || I < peak * 0.05) { end = d; break; } }
    const o0 = t.P.outbreak_start_day;   // game Day 1 = outbreak day 7
    Object.assign(c, { peak, peakDay: Math.max(1, Math.round(pd - o0 + 1)), endDay: Math.max(1, Math.round(end - o0 + 1)), endT: end });
    return c.T;
  }
  function townOdds(st, c, t = TW) {   // the end screen's daily-risk model, with no cold, and supplies harder to find where the community is more vulnerable
    const T = townTraj(c, t), v = c.svi == null ? 0.5 : c.svi;
    let surv = 1;
    for (let d = t.P.outbreak_start_day; d < c.endT; d++) {
      const I = T.at(d)[2], contact = 0.55 + 2.6 * st.crowd + 0.9 * st.night + 1.1 * st.risky + 0.25 * Math.min(st.help, 1);
      const pInf = Math.min(0.9, I * contact * 0.08 * T.dm * T.dm), treat = 0.45 + 0.45 * st.treat;
      const pInj = 0.0012 + 0.0055 * st.risky + 0.0022 * st.night;
      const pShort = (0.0004 + 0.018 * (1 - st.supply)) * (1 - 0.06 * Math.min(5, st.helpN)) * (0.7 + 0.6 * v);
      surv *= 1 - Math.min(0.95, pInf * (1 - treat) + pInj + pShort);
    }
    return surv;
  }
  const townLabel = (c) => `${c.name}, ${c.st}`;
  function townWhy(c, good) {   // one short reason in plain words
    const d = Math.round(c.dens);
    if (good) return d < 60 ? `only ${fmt(d)} people per sq mi` : c.svi != null && c.svi < 0.3 ? "a low-vulnerability community" : `${fmt(d)} people per sq mi`;
    return d > 3000 ? `${fmt(d)} people per sq mi` : c.svi != null && c.svi > 0.75 ? "a highly vulnerable community" : `${fmt(d)} people per sq mi`;
  }
  function bestAndWorst(st) {   // 2 places to go and 2 to avoid for this play style (counties of 20,000+ people, different states)
    const list = TW.C.filter((c) => c.pop >= TW_MIN_POP).map((c) => ({ c, p: townOdds(st, c) })).sort((a, b) => b.p - a.p);
    const pick = (arr) => { const out = [], seen = new Set(); for (const x of arr) { if (seen.has(x.c.st)) continue; seen.add(x.c.st); out.push(x); if (out.length === 2) break; } return out; };
    return { best: pick(list), worst: pick(list.slice().reverse()) };
  }
  function saveStyle(point, c) {   // the last run's play style, for the lookup page's odds
    try { const A = archOf(c); store.set("ze_style", { st: point, arch: A[1], icon: A[0], at: Date.now() }); } catch (e) { /* storage off */ }
  }
  function areasBox(point, demo) {   // v25: replaces the outlook's bottom line: 2 best and 2 worst areas for this player
    const box = el("div", "o-areas", `<p class="hint">Finding the best places in the U.S. for your play style…</p>`);
    loadTowns().then(() => {
      const { best, worst } = bestAndWorst(point), pc = (x) => Math.round(x * 100);
      const row = (x, good) => `<li><b>${esc(townLabel(x.c))}</b><span>${good ? "about " : ""}${pc(x.p)}% · ${esc(townWhy(x.c, good))}</span></li>`;
      box.innerHTML = `<div class="o-ar-grid"><div class="o-ar good"><h4>${demo ? "Where you'd do best" : "Where you'd do best"}</h4><ul>${best.map((x) => row(x, true)).join("")}</ul></div>
        <div class="o-ar bad"><h4>Places to avoid</h4><ul>${worst.map((x) => row(x, false)).join("")}</ul></div></div>
        <p class="o-fine">Your odds of outlasting the outbreak if you waited it out there, playing the way you did. Out of every U.S. county with 20,000+ people.</p>`;
      const b = el("button", "btn small ghost o-ar-btn", "See how you'd fare in other areas ›"); b.type = "button";
      b.onclick = () => { sfx("select"); document.querySelectorAll(".demo-stats,.cliff").forEach((x) => x.remove()); current = null; goTowns(); };
      box.appendChild(b);
    }).catch(() => { box.innerHTML = `<p class="hint">The U.S. county data didn't load, so the best and worst areas can't be shown right now.</p>`; });
    return box;
  }

  // ---- the "How Would Your Town Do?" page
  const TW_GCOL = { A: "#4fd1a1", B: "#7cc4ff", C: "#e8c27a", D: "#ff8f7a", F: "#ff5b4f" };
  function albersFn(lon0, lat0, p1, p2) { const r = Math.PI / 180, n = (Math.sin(p1 * r) + Math.sin(p2 * r)) / 2, C = Math.cos(p1 * r) ** 2 + 2 * n * Math.sin(p1 * r), rho = (la) => Math.sqrt(C - 2 * n * Math.sin(la * r)) / n;
    return (lon, lat) => { const t = n * (lon - lon0) * r; return [rho(lat) * Math.sin(t), rho(lat0) - rho(lat) * Math.cos(t)]; }; }
  let TWP = null;
  function townProj() {   // lower 48 plus Alaska and Hawaii in boxes, in a 760 x 560 frame
    if (TWP) return TWP;
    const L = albersFn(-96, 37.5, 29.5, 45.5), A = albersFn(-154, 50, 55, 65), Hh = albersFn(-157, 3, 8, 18), W = 760, H = 560;
    const states = (window.__ZE_STATES || []).filter((s) => s.id !== "DC");
    const pts = states.flatMap((s) => s.p.flat(2)).map(([x, y]) => L(x, y));
    const X0 = Math.min(...pts.map((p) => p[0])), X1 = Math.max(...pts.map((p) => p[0])), Y0 = Math.min(...pts.map((p) => p[1])), Y1 = Math.max(...pts.map((p) => p[1]));
    const sc = Math.min((W - 30) / (X1 - X0), 400 / (Y1 - Y0)), ox = (W - (X1 - X0) * sc) / 2, oy = 12;
    const fit = (proj, polys, k, x0, y0) => { const q = polys.flat(2).map(([x, y]) => proj(x, y)), a0 = Math.min(...q.map((p) => p[0])), b1 = Math.max(...q.map((p) => p[1])), s = k * sc; return (lon, lat) => { const [u, v] = proj(lon, lat); return [x0 + (u - a0) * s, y0 + (b1 - v) * s]; }; };
    const ak = (TW && TW.D.akhi.AK) || [], hi = (TW && TW.D.akhi.HI) || [];
    const fAK = fit(A, ak, 0.3, 22, H - 128), fHI = fit(Hh, hi, 1, 196, H - 70), fL = (lon, lat) => { const [u, v] = L(lon, lat); return [ox + (u - X0) * sc, oy + (Y1 - v) * sc]; };
    const P = (lon, lat, st) => (st === "AK" ? fAK(lon < 0 ? lon : lon - 360, lat) : st === "HI" ? fHI(lon, lat) : fL(lon, lat));
    const path = (polys, f) => polys.map((poly) => poly.map((ring) => "M" + ring.map(([x, y]) => f(x, y).map((v) => v.toFixed(1)).join(",")).join("L") + "Z").join("")).join("");
    const outline = states.map((s) => `<path d="${path(s.p, fL)}"/>`).join("") + `<path d="${path(ak, fAK)}"/><path d="${path(hi, fHI)}"/>`;
    return (TWP = { P, outline, W, H });
  }
  let twSel = null, twMode = "All";
  function goTowns(sel) { return fadeSwap(async () => { showOnly("towns-screen"); await townsPage(sel); }); }
  async function townsPage(sel) {
    const root = $("towns-body"); root.innerHTML = `<p class="hint" style="text-align:center">Loading every U.S. county…</p>`;
    try { await loadTowns(); } catch (e) { root.innerHTML = `<p class="hint" style="text-align:center">The county data didn't load. Check your connection and try again.</p>`; return; }
    const pr = townProj();
    root.innerHTML = `<div class="tw-top">
        <div class="tw-col"><div class="card tw-map"><svg viewBox="0 0 ${pr.W} ${pr.H}" role="img" aria-label="Map of U.S. counties colored by readiness grade" id="tw-svg"><g class="tw-states">${pr.outline}</g><g id="tw-dots"></g><g id="tw-hi"></g></svg>
          <div class="tw-leg">${GRADE.map(([g, , c]) => `<span><i style="background:${c}"></i>${g}</span>`).join("")}<span class="hint">Readiness grade · one dot per county · tap a dot</span></div></div>
          <div id="tw-outL" class="tw-col"></div></div>
        <div class="tw-side"><div class="card tw-search"><label for="tw-q">Search a place</label>
          <div class="tw-modes" role="group" aria-label="Search by">${["All", "City", "County", "State", "ZIP"].map((m) => `<button type="button" data-m="${m}" aria-pressed="${m === twMode}">${m}</button>`).join("")}</div>
          <input id="tw-q" type="search" autocomplete="off" placeholder="City, county, state or ZIP">
          <div id="tw-res" class="tw-res" role="listbox" aria-label="Results"></div></div>
          <div id="tw-pick"></div>
          <div id="tw-outR" class="tw-col"></div></div></div>
      <p class="o-fine" id="tw-foot"></p>`;
    const dots = $("tw-dots"), q = $("tw-q"), res = $("tw-res");
    dots.innerHTML = TW.C.map((c, i) => { const [x, y] = pr.P(c.lon, c.lat, c.st); return `<circle data-i="${i}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="1.9" fill="${c.grade[2]}"/>`; }).join("");
    dots.onclick = (e) => { const i = e.target.getAttribute && e.target.getAttribute("data-i"); if (i != null) { sfx("click"); pickTown({ kind: "county", c: TW.C[+i] }); } };
    const PH = { All: "City, county, state or ZIP", City: "Type a city", County: "Type a county", State: "Type a state", ZIP: "Type a 5-digit ZIP" };
    root.querySelectorAll(".tw-modes button").forEach((b) => (b.onclick = () => { twMode = b.dataset.m; root.querySelectorAll(".tw-modes button").forEach((x) => x.setAttribute("aria-pressed", x === b)); q.placeholder = PH[twMode]; sfx("click"); search(); q.focus(); }));
    q.placeholder = PH[twMode];
    const norm = (s) => s.toLowerCase().replace(/[.']/g, "").replace(/\s+/g, " ").trim();
    let hits = [];
    function search() {
      let s = norm(q.value); hits = [];
      if (!s) { res.innerHTML = ""; return; }
      let stF = null; const m = s.match(/^(.*?),\s*([a-z]{2}|[a-z ]{3,})$/);
      if (m) { const st = m[2].trim(); const ab = Object.keys(TW.states).find((k) => k.toLowerCase() === st || norm(TW.states[k]) === st); if (ab) { stF = ab; s = m[1].trim(); } }
      const want = (k) => twMode === "All" || twMode === k;
      if (want("ZIP") && /^\d{1,5}$/.test(s)) TW.zips.filter((z) => z[0].startsWith(s)).slice(0, 8).forEach((z) => hits.push({ kind: "zip", label: z[0], sub: `ZIP · ${townLabel(TW.by[z[1]])}`, c: TW.by[z[1]], zip: z[0] }));
      if (want("State")) Object.keys(TW.states).filter((k) => norm(TW.states[k]).startsWith(s) || k.toLowerCase() === s).slice(0, 4).forEach((k) => hits.push({ kind: "state", label: TW.states[k], sub: "State · all its counties", st: k }));
      if (want("City") && s.length >= 2) TW.places.filter((p) => (!stF || p[1] === stF) && norm(p[0]).startsWith(s)).sort((a, b) => (norm(a[0]) === s ? 0 : 1) - (norm(b[0]) === s ? 0 : 1) || TW.by[b[2]].pop - TW.by[a[2]].pop).slice(0, 8).forEach((p) => hits.push({ kind: "city", label: `${p[0]}, ${p[1]}`, sub: `City · in ${TW.by[p[2]].name}`, c: TW.by[p[2]], city: p[0] }));
      if (want("County") && s.length >= 2) TW.C.filter((c) => (!stF || c.st === stF) && norm(c.name).startsWith(s)).sort((a, b) => b.pop - a.pop).slice(0, 6).forEach((c) => hits.push({ kind: "county", label: townLabel(c), sub: "County", c }));
      hits = hits.slice(0, 9);
      res.innerHTML = hits.length ? hits.map((h, i) => `<button type="button" role="option" data-h="${i}"><b>${esc(h.label)}</b><span>${esc(h.sub)}</span></button>`).join("") : `<p class="hint">No match. Try a city, county, state or 5-digit ZIP.</p>`;
      res.querySelectorAll("button").forEach((b) => (b.onclick = () => { sfx("click"); pickTown(hits[+b.dataset.h]); }));
    }
    q.oninput = search;
    q.onkeydown = (e) => { if (e.key === "Enter" && hits[0]) { e.preventDefault(); pickTown(hits[0]); } };
    if (sel) pickTown(sel); else if (twSel) pickTown(twSel); else { $("tw-outR").innerHTML = `<div class="card tw-empty"><p>Search for your town, or tap any dot on the map, to see how it would hold up in the Zombie Escape outbreak.</p>${ctaHTML()}</div>`; wireCta(); }
  }
  function pickTown(h) {
    if (!h) return; twSel = h;
    const pr = townProj(), hi = $("tw-hi"), dots = $("tw-dots"); if (!hi) return;
    dots.classList.toggle("dim", true);
    if (h.kind === "state") {
      const cs = TW.C.filter((c) => c.st === h.st);
      hi.innerHTML = cs.map((c) => { const [x, y] = pr.P(c.lon, c.lat, c.st); return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.2" fill="${c.grade[2]}" stroke="#ffd166" stroke-width="0.8"/>`; }).join("");
      return stateView(h.st, cs);
    }
    const c = h.c, [x, y] = pr.P(c.lon, c.lat, c.st);
    hi.innerHTML = `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="26" fill="url(#tw-glow)"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="8" fill="none" stroke="#ffd166" stroke-width="2"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.6" fill="#ffd166"/>`;
    if (!$("tw-glow")) $("tw-svg").insertAdjacentHTML("afterbegin", `<defs><radialGradient id="tw-glow"><stop offset="0" stop-color="#ffd166" stop-opacity=".9"/><stop offset=".45" stop-color="#ffd166" stop-opacity=".35"/><stop offset="1" stop-color="#ffd166" stop-opacity="0"/></radialGradient></defs>`);
    countyView(c, h);
  }
  function countyView(c, h) {
    townTraj(c);
    const pc = (x) => Math.round(x * 100), within = h.kind === "city" ? `Includes ${h.city}` : h.kind === "zip" ? `ZIP ${h.zip} is here` : "";
    const sv = c.svi == null ? null : c.svi, svWord = sv == null ? "No score" : sv < 0.25 ? "Low" : sv < 0.5 ? "Low to moderate" : sv < 0.75 ? "Moderate to high" : "High";
    const days = [[1, 7], [4, 10], [7, 13]].map(([d, t]) => { const I = c.T.at(t)[2], w = Z.dangerWord ? Z.dangerWord(I) : dangerWord(I); return { d, I, w }; });
    const DC = { Low: "#4fd1a1", Moderate: "#7cc4ff", High: "#e8c27a", Severe: "#ff5b4f" };
    const S = store.get("ze_style", null);
    const odds = S && S.st ? townOdds(S.st, c) : null;
    $("tw-pick").innerHTML = `<div class="card tw-grade"><div class="tw-g" style="border-color:${c.grade[2]};color:${c.grade[2]}">${c.grade[0]}</div>
      <div><span class="tw-k">ZOMBIE READINESS GRADE</span><b>${esc(c.name)}, ${esc(TW.states[c.st] || c.st)}</b><span class="hint">${within ? esc(within) + ". " : ""}Better prepared than ${pc(c.pct)}% of U.S. counties.</span></div></div>`;
    $("tw-outL").innerHTML = `<div class="card tw-box"><span class="tw-k">THE BASICS · CENSUS 2023</span>
          <div class="tw-r"><span>Population</span><b>${fmt(c.pop)}</b></div><div class="tw-r"><span>People per sq mi</span><b>${fmt(Math.round(c.dens))}</b></div><div class="tw-r"><span>Land area</span><b>${fmt(Math.round(c.land))} sq mi</b></div>
          <p class="hint">More people packed together means the outbreak spreads faster.</p></div>
<div class="card tw-box"><span class="tw-k">THE OUTBREAK HERE · OUR SEIR MODEL</span>
          ${days.map((x) => `<div class="tw-day"><b>Day ${x.d}</b><span class="tw-bar"><i style="width:${Math.max(2, Math.min(100, x.I / 0.65 * 100))}%;background:${DC[x.w]}"></i></span><span style="color:${DC[x.w]}">${x.w} · ${pc(x.I)}% infected</span></div>`).join("")}
          <p class="tw-note">Peaks around <b>Day ${c.peakDay}</b> at <b>${pc(c.peak)}%</b> infected, and burns out around <b>Day ${c.endDay}</b>.</p></div>`;
    $("tw-outR").innerHTML = `<div class="card tw-box"><span class="tw-k">VULNERABILITY · CDC SVI 2022</span>
          <div class="tw-r"><span>Vulnerability score (0 to 1)</span><b>${sv == null ? "—" : sv.toFixed(2)} · ${svWord}</b></div><div class="tw-r"><span>Aged 65 and up</span><b>${c.p65 == null ? "—" : c.p65 + "%"}</b></div><div class="tw-r"><span>Households with no car</span><b>${c.noveh == null ? "—" : c.noveh + "%"}</b></div>
          <p class="hint">How hard a disaster hits a community. Higher scores make supplies harder to find, and an older population helps the outbreak spread a little faster.</p></div>
<div class="card tw-box tw-odds">${odds != null ? `<span class="tw-k">YOUR ODDS HERE</span>
            <div class="tw-big">about ${pc(odds)}%</div>
            <p>If you waited out the outbreak here, playing like <b>${esc(S.arch || "you did")}</b> (your last run), about <b>${pc(odds)} out of 100</b> players like you would make it.</p>
            <p class="hint">${c.dens > 1000 ? "Crowded places are where most people get infected." : c.dens < 60 ? "Few neighbors means few chances to get bitten." : "A middle-of-the-road place: your choices matter most."}${sv != null && sv > 0.75 ? " Supplies would be hard to find here." : ""}</p>`
          : `<span class="tw-k">YOUR ODDS HERE</span><div class="tw-big">?</div><p>See how you'd fare in this area. Play one run and we'll use your play style to work out your odds here.</p>`}${ctaHTML()}</div>`;
    $("tw-foot").textContent = "Based on Zombie Escape's outbreak model using real Census and CDC data, not a real risk rating. Weather is not part of these ratings.";
    wireCta();
  }
  const ctaHTML = () => `<div class="tw-cta"><p>One decision changes everything. <b>Ready to play?</b></p><button type="button" class="btn tw-go">Start</button></div>`;   // shown to every player
  function wireCta() { document.querySelectorAll("#towns-body .tw-go").forEach((b) => (b.onclick = () => { sfx("select"); goStart(); })); }
  function stateView(st, cs) {
    const name = TW.states[st] || st, pop = cs.reduce((a, c) => a + c.pop, 0), sorted = cs.slice().sort((a, b) => b.pct - a.pct), gr = {};
    cs.forEach((c) => (gr[c.grade[0]] = (gr[c.grade[0]] || 0) + 1));
    $("tw-pick").innerHTML = `<div class="card tw-grade"><div class="tw-g" style="border-color:#ffd166;color:#ffd166;font-size:26px">${esc(st)}</div><div><span class="tw-k">STATE</span><b>${esc(name)}</b><span class="hint">${cs.length} counties · ${fmt(pop)} people</span></div></div>`;
    const li = (c) => `<li><button type="button" data-g="${c.geoid}"><b>${esc(c.name)}</b><span style="color:${c.grade[2]}">Grade ${c.grade[0]}</span></button></li>`;
    $("tw-outL").innerHTML = `<div class="card tw-box"><span class="tw-k">GRADES ACROSS THE STATE</span><div class="tw-gbar">${GRADE.map(([g, , col]) => (gr[g] ? `<i style="flex:${gr[g]};background:${col}" title="${g}: ${gr[g]}"></i>` : "")).join("")}</div>
        <div class="tw-leg">${GRADE.map(([g, , col]) => `<span><i style="background:${col}"></i>${g} ${gr[g] || 0}</span>`).join("")}</div></div>
<div class="card tw-box"><span class="tw-k">BEST PREPARED</span><ul class="tw-list">${sorted.slice(0, 5).map(li).join("")}</ul></div>`;
    $("tw-outR").innerHTML = `<div class="card tw-box"><span class="tw-k">LEAST PREPARED</span><ul class="tw-list">${sorted.slice(-5).reverse().map(li).join("")}</ul>${ctaHTML()}</div>`;
    $("tw-foot").textContent = "Tap a county for its full breakdown. Based on Zombie Escape's outbreak model, not a real risk rating.";
    wireCta();
    $("towns-body").querySelectorAll("[data-g]").forEach((b) => (b.onclick = () => { sfx("click"); pickTown({ kind: "county", c: TW.by[b.dataset.g] }); }));
  }
  function outlookPanel(g, opt = {}) {
    let O; try { O = outlook(g); } catch (e) { console.warn("outlook", e); return null; }
    const c = O.c, A = archOf(c), pc = (x) => Math.round(x * 100);
    const lvl = O.turned ? ["Outbreak survival · 0%", "#ff5b4f"] : O.mid >= 0.65 ? ["High odds", "#4fd1a1"] : O.mid >= 0.4 ? ["Medium odds", "#e8c27a"] : ["Low odds", "#ff8f7a"];
    const range = O.turned ? "" : ` · about ${pc(Math.min(O.lo, O.mid))}–${pc(Math.max(O.hi, O.mid))}%`;
    const word = (current && current.infection && current.infection.kind === "bite") ? "bite" : "scratch";
    const cureP = word === "bite" && current.p.bite_treatment_success != null ? current.p.bite_treatment_success : (current.p.treatment_success || 0.9);   // v24: bites cure less often
    const cureTxt = Math.abs(cureP - 0.75) < 0.01 ? "3 times in 4" : `${Math.round(cureP * 10)} times out of 10`;
    const bp = O.places[0], tip = O.best ? `<b class="go">${esc(O.best[0][0].toUpperCase() + O.best[0].slice(1))}</b> would raise you to about ${pc(O.best[1])}%.` : bp && bp.i !== O.where && bp.p - O.mid >= 0.03 ? `Settling near <b class="go">${esc(bp.label)}</b> would raise you to about ${pc(bp.p)}%.` : "Keep playing the way you did.";
    let line;
    if (opt.demo) line = `If you play the full game the same way. ${tip}`;
    else if (O.turned) line = `What would have saved you: <b class="go">treating the ${word} the first turn you could</b>. Treatment works ${cureTxt}.`;
    else if (!O.made) line = `If you had made it, playing the same way. ${tip}`;
    else if (O.mid >= 0.65) line = `You'd likely outlast the outbreak. ${tip}`;
    else if (c.risky / Math.max(1, c.n) >= 0.4) line = `You made it, but the dice carried you. ${tip}`;
    else line = `You made it, but the long haul is a coin flip. ${tip}`;
    const tags = [`Risky picks ${c.risky} of ${c.n}`, `Crowds ${c.crowd}`, `Night driving ${c.night}`];
    if (c.offers) tags.push(`Took supplies ${c.took} of ${c.offers}`);
    if (c.help) tags.push(`Helped ${c.help} ${c.help === 1 ? "person" : "people"}`);
    if (c.wounds) tags.push(c.quick === c.wounds ? "Wounds treated fast" : `Wounds treated late ${c.wounds - c.quick}`);
    const segs = O.turned ? 0 : Math.max(1, Math.round(O.mid * 5));
    const box = el("div", "outlook" + (O.turned ? " dead" : ""));
    box.innerHTML = `<div class="o-row"><div class="o-arch" style="border-color:${A[3]};background:${A[3]}22">${A[0]}<small style="color:${A[3]}">${A[2]}</small></div>
      <div class="o-who"><div class="o-k">YOUR SURVIVOR STYLE</div><div class="o-n">${A[1]}</div><span class="o-lvl" style="color:${lvl[1]}"><i style="background:${lvl[1]}"></i>${lvl[0]}${range}</span></div>
      <button type="button" class="o-why" aria-expanded="false">Why? ▾</button></div>
      <div class="o-slot"></div>
      <div class="o-more hidden">
        ${O.turned ? "" : `<div class="o-seg">${[0, 1, 2, 3, 4].map((k) => `<span style="${k < segs ? `background:${lvl[1]}` : ""}"></span>`).join("")}</div>
        <p class="o-cmp">Odds of lasting until this outbreak burns out (<b>about Day ${O.dEnd}</b>)${O.made ? "" : opt.demo ? " if you reach the safe zone" : " if you had reached the safe zone"}. Better than <b>${O.better}%</b> of other play styles on this route.</p>`}
        <div class="o-tags">${tags.map((t) => `<span>${esc(t)}</span>`).join("")}</div>
        
        ${O.turned ? `<div class="o-save">Once you turn, there's no long term. Players who treat a ${word} on the first turn they can are cured ${cureTxt}.</div>` : ""}
        <p class="o-fine">A prediction from the game's own outbreak model, not a real-life survival rating.</p>
      </div>`;
    if (O.turned) box.querySelector(".o-slot").replaceWith(el("p", "o-line", line));   // turned: what would have saved you
    else box.querySelector(".o-slot").replaceWith(areasBox(O.point, !!opt.demo));      // v25: 2 best and 2 worst areas for this player
    if (!stagedRun) saveStyle(O.point, c);
    const wb = box.querySelector(".o-why"), more = box.querySelector(".o-more");
    wb.onclick = () => { const open = more.classList.toggle("hidden") === false; wb.setAttribute("aria-expanded", open); wb.textContent = open ? "Why? ▴" : "Why? ▾"; sfx("click"); };
    const out = [box];
    if (dev) {   // how the prediction was made
      const f = (k, n) => (n ? `${Math.round(k / n * 100)}%` : "–");
      const calBars = O.cal.map((b) => `<div title="${b.n} styles">${b.n ? `<i style="height:${Math.max(3, b.pred / b.n * 100)}%;background:#7cc4ff"></i><i style="height:${Math.max(3, b.won / b.n * 100)}%;background:#4fd1a1"></i>` : ""}</div>`).join("");
      const dv = el("div", "outlook-dev");
      dv.innerHTML = `<h3>How this prediction works <span class="hint">(developer mode)</span></h3>
        <p class="hint">Your choices become a play style. Each day until the outbreak fades, the chance of dying comes from the SEIR curve where you are (infected share), your style, the cold and supplies. The range comes from ${O.n} versions of your style drawn from what ${c.n} choices can tell us, seeded with the run number.</p>
        <div class="od-cols"><div class="od-box"><h4>YOUR STYLE (FEATURES)</h4><table>
          <tr><td>Risky choices</td><td>${f(c.risky, c.n)}</td></tr><tr><td>Choices in crowds</td><td>${f(c.crowd, c.n)}</td></tr><tr><td>Night driving</td><td>${f(c.night, c.n)}</td></tr>
          <tr><td>Took supplies when offered</td><td>${f(c.took, c.offers)}</td></tr><tr><td>Wounds treated fast</td><td>${c.wounds ? `${c.quick} of ${c.wounds}` : "no wounds"}</td></tr><tr><td>Helped others</td><td>${c.help}</td></tr></table></div>
        <div class="od-box"><h4>THE PREDICTION</h4><table>
          <tr><td>Where</td><td>${esc(O.label)}</td></tr><tr><td>Outbreak fades</td><td>≈ Day ${O.dEnd}</td></tr><tr><td>Best guess</td><td>${pc(O.mid)}%</td></tr>
          <tr><td>Range (middle 80% of ${O.n})</td><td>${pc(O.lo)}–${pc(O.hi)}%</td></tr><tr><td>Best place on your route</td><td>${O.places[0] ? esc(O.places[0].label) : "–"}</td></tr>
          <tr><td>Biggest single change</td><td>${O.best ? `${esc(O.best[0])} (+${pc(O.best[1] - O.mid)})` : "none needed"}</td></tr></table></div>
        <div class="od-box"><h4>IS IT ACCURATE? (CALIBRATION)</h4><div class="od-cal">${calBars}</div>
          <div class="od-ax"><span>0–20%</span><span>20–40%</span><span>40–60%</span><span>60–80%</span><span>80–100%</span></div>
          <div class="od-leg"><i style="background:#7cc4ff"></i>predicted <i style="background:#4fd1a1"></i>survived (250 test lives)</div></div></div>`;
      out.push(dv);
    }
    return out;
  }
  async function endScreen(g) {
    demoBar(false);
    sfx(g.ending === "VICTORY" ? "win" : "lose");
    const s = g.summary(), rec = await saveAttempt(g), c = causeOf(g), lastDay = g.mode === 5 ? 5 : 7;
    // v14.5: a short, exciting reveal first; everything else sits behind "See how you did"
    document.body.classList.add("end-on");   // the end screen gets the whole width
    const card = el("div", "card end reveal" + (g.ending === "VICTORY" ? " won" : " lost"));
    card.appendChild(el("div", "tag", `${g.mode}-day mode · ${esc(g.city.start)} → ${esc(g.city.end)} · Run #${esc(runId)}`));
    const vt = g.ending === "VICTORY" && g.victoryType ? Z.VICTORY_TYPES[g.victoryType] : null;
    const bigWord = g.ending === "VICTORY" ? "YOU MADE IT" : (END_TITLE[g.ending] || c.short || "Run over").toUpperCase();
    const h = el("h2", "verdict big-verdict", esc(bigWord)); h.style.color = END_COL[g.ending]; card.appendChild(h);
    const why1 = vt ? `You survived ${esc(vt.replace(/^Survived /, "").replace(/^./, (m) => m.toLowerCase()))}. ${c.lines[0] || ""}` : (c.short && !c.short.toUpperCase().startsWith(bigWord) ? `${esc(c.short)}. ${c.lines[0] || ""}` : (c.lines[0] || ""));   // v15: lines are already HTML
    card.appendChild(el("p", "text why1", why1));
    // the score: one big number that counts up fast, with a compact line of where it came from
    const bd = breakdown(g), parts = bd.parts.filter(([, v]) => v);
    const scoreBox = el("div", "score-reveal", `<span class="lbl">Score</span><b id="tot">0</b><div class="chips">${parts.map(([k, v]) => `<span>${esc(k)} <i>+${fmt(v)}</i></span>`).join("")}${g.hard ? `<span>Hard mode <i>×1.5</i></span>` : ""}</div>`);
    card.appendChild(scoreBox);
    setTimeout(() => { const tb = $("tot"); if (!tb) return; const t0 = performance.now(); let lastTick = 0; (function up() { const f = Math.min(1, (performance.now() - t0) / 1300), e = 1 - Math.pow(1 - f, 3); tb.textContent = fmt(Math.round(rec.score * e)); if (performance.now() - lastTick > 70 && f < 1) { lastTick = performance.now(); sfx("tick"); } if (f < 1) requestAnimationFrame(up); else { sfx("win"); tb.parentElement.classList.add("done"); } })(); }, 700);
    const [ttl, tdesc] = titleOf(g);
    card.appendChild(el("div", "stamp-row", `<span class="title-badge stamp">🏅 ${esc(ttl)}</span><span class="hint">${esc(tdesc)}</span>`));
    const daysMade = Math.min(lastDay, g.hour / 24);
    card.appendChild(el("div", "three", `<div><span>Days survived</span><b>${daysMade.toFixed(1)} <small>of ${lastDay}</small></b></div><div><span>${UL("Miles traveled", "Km traveled")}</span><b>${U(uDn, g.miles)} <small>${Math.round(g.miles / g.totalMi * 100)}%</small></b></div><div><span>Helping others</span><b>+${fmt(g.bonus || 0)} <small>pts</small></b></div>`));
    if (!playerDemoOn && (!stagedRun || styleLog.length)) { const ol = outlookPanel(g); if (ol && stagedRun) ol[0].appendChild(el("p", "o-fine", "Jump-to screen: the outlook uses a sample play style.")); if (ol) ol.forEach((n) => card.appendChild(n)); }   // v19: long-term outlook
    const rankBox = el("div", "rank-banner", `<p class="hint">Checking your rank…</p>`); card.appendChild(rankBox);
    const newBadges = recordProgress(g);
    if (newBadges.length) card.appendChild(el("div", "new-badges", `<span class="hint">New badge${newBadges.length > 1 ? "s" : ""}:</span> ${newBadges.map((b) => `<span class="badge got">★ ${esc(BADGE_NAMES[b])}</span>`).join(" ")}`));
    // one moment: the choice that changed everything (or where it went wrong)
    const bad = moments.filter((m) => m.dh < -0.5).sort((a, b) => a.dh - b.dh).slice(0, 2);
    const good = moments.filter((m) => m.bonus > 0 || m.dh > 0.5).sort((a, b) => (b.bonus + b.dh) - (a.bonus + a.dh)).slice(0, 1);
    const key = g.ending === "VICTORY" ? (good[0] || null) : (bad[0] || null);
    if (key) card.appendChild(el("div", "key-moment " + (g.ending === "VICTORY" ? "good" : "bad"), `<div class="tag">${g.ending === "VICTORY" ? "The choice that changed everything" : "This is where it went wrong"}</div><p>${esc(g.fmtHour(key.hour).replace(/ \d\d:\d\d$/, ""))}: you chose “${T(key.option)}”${key.dh < -0.5 ? ` and lost ${Math.round(-key.dh)} health` : key.bonus > 0 ? ` and earned ${fmt(key.bonus)} bonus points` : ""}.</p>`));
    // a reason to play once more
    const beaten = (store.get("ze_beaten", { 7: [], 5: [] })[g.mode] || []).length, nRoutes = (g.mode === 5 ? B.content5 : B.content).cities.length;
    const hook = !g.hard ? "Try Hard mode: every score is worth ×1.5." : nRoutes - beaten > 0 ? `${nRoutes - beaten} route${nRoutes - beaten === 1 ? "" : "s"} left to beat in ${g.mode}-day mode.` : "Try the other mode and beat every route there too.";
    card.appendChild(el("p", "hook", `▶ ${esc(hook)}`));
    if (dev && oddsHist.length > 1) card.appendChild(oddsTrail(g));
    const again = el("div", "controls"); const pb = el("button", "btn", "Play again"), pd = el("button", "btn ghost", "Try a different route"), ps = el("button", "btn ghost", "See how you did ›");
    const code0 = g.code; pb.onclick = () => { current = null; startGame(code0); }; pd.onclick = () => { current = null; titleScreen(); window.scrollTo(0, 0); };
    if (group) {
      group.results.push({ name: group.names[group.idx], score: rec.score, ending: g.ending, title: ttl });
      if (group.idx < group.n - 1) { pb.textContent = `Next player (${group.idx + 2} of ${group.n})`; pb.onclick = () => { current = null; group.idx += 1; askPlayerName(group.code); }; }
      else { pb.textContent = "See the group results"; pb.onclick = () => groupResults(); }
      pd.textContent = "Quit the group game"; pd.onclick = () => { group = null; current = null; titleScreen(); window.scrollTo(0, 0); };
    }
    again.append(pb, pd, ps); card.appendChild(again);
    // ---- "See how you did": three tabs
    const det = el("details", "more"); det.innerHTML = "<summary>How you did</summary>";
    ps.onclick = () => { det.open = !det.open; ps.textContent = det.open ? "Hide the details" : "See how you did ›"; if (det.open) det.scrollIntoView({ behavior: "smooth" }); };
    const tabs = el("div", "end-tabs", `<button type="button" data-t="run" aria-pressed="true">Your run</button><button type="button" data-t="outbreak" aria-pressed="false">The outbreak</button><button type="button" data-t="compare" aria-pressed="false">Compare</button>`);
    det.appendChild(tabs);
    const P = { run: el("div", "end-pane"), outbreak: el("div", "end-pane hidden"), compare: el("div", "end-pane hidden") };
    Object.values(P).forEach((x) => det.appendChild(x));
    tabs.querySelectorAll("button").forEach((b) => (b.onclick = () => { tabs.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b)); Object.entries(P).forEach(([k, x]) => x.classList.toggle("hidden", k !== b.dataset.t)); sfx("click"); }));
    // Your run
    const bdBox = el("div", "breakdown"); parts.forEach(([k, v]) => bdBox.appendChild(el("div", "", `<span>${esc(k)}</span><b>+${fmt(v)}</b>`)));
    if (g.hard) bdBox.appendChild(el("div", "", `<span>Hard mode</span><b>×1.5</b>`));
    bdBox.appendChild(el("div", "total", `<span>Score</span><b>${fmt(rec.score)}</b>`));
    P.run.appendChild(el("div", "sec", `<h3 style="font-size:20px">Your score, line by line</h3>`)); P.run.lastChild.appendChild(bdBox);
    P.run.appendChild(causeBlock(g));
    P.run.appendChild(el("div", "big tiles", `<div class="tile"><span>Health</span><b>${Math.round(g.health)}</b></div><div class="tile"><span>Food</span><b>${fmtD(toDays(g, "food", g.food))}</b></div><div class="tile"><span>Water</span><b>${fmtD(toDays(g, "water", g.water))}</b></div><div class="tile"><span>Fuel</span><b>${U(uV, g.fuel)}</b></div><div class="tile"><span>${UL("Miles left", "Km left")}</span><b>${U(uDn, s.miles_left)}</b></div><div class="tile"><span>Best streak</span><b>${pts ? pts.best : 0}</b></div>`));
    if (bad.length || good.length) P.run.appendChild(el("div", "sec", `<h3 style="font-size:20px">Moments that decided your run</h3>${bad.map((m) => `<p class="moment bad">${esc(g.fmtHour(m.hour).replace(/ \d\d:\d\d$/, ""))} · you chose “${T(m.option)}” (−${Math.round(-m.dh)} health)</p>`).join("")}${good.map((m) => `<p class="moment good">${esc(g.fmtHour(m.hour).replace(/ \d\d:\d\d$/, ""))} · you chose “${T(m.option)}” (${m.bonus > 0 ? `+${fmt(m.bonus)} bonus points` : `+${Math.round(m.dh)} health`})</p>`).join("")}`));
    const whatIf = el("div", "sec", `<h3 style="font-size:20px">What if?</h3><p class="hint">Replaying your biggest moments with different choices (same luck)…</p>`);
    if (trace && trace.choices.length > 2) P.run.appendChild(whatIf);
    P.run.appendChild(el("div", "sec", `<h3 style="font-size:20px">Your trip, stat by stat</h3><div class="charts">${tripCharts(g)}</div>`));
    const hl = el("div", "sec", `<h3 style="font-size:20px">Every health loss, and why</h3>`);
    hl.appendChild(el("div", "scroll", healthLog.length ? `<table><tr><th>When</th><th class="num">Health</th><th>Reason</th></tr>${healthLog.map((x) => `<tr><td>${esc(g.fmtHour(x.hour))}</td><td class="num" style="color:var(--red)">−${x.amount.toFixed(0)}</td><td>${T(x.why.replace(/^injured: /, "Injured while: "))}</td></tr>`).join("")}</table>` : `<p class="hint">No health lost on this trip.</p>`)); P.run.appendChild(hl);
    // The outbreak
    const vpts = visited.concat([{ label: g.stops[g.place.a].label, I: g.local()[2], day: g.day(), end: true }]);
    if (vpts.length >= 2) {
      const W = 640, Hh = 120, ymax = Math.max(0.05, ...vpts.map((q) => q.I)) * 1.15, X = (i) => 30 + i * (W - 60) / (vpts.length - 1), Y = (v) => Hh - 22 - v / ymax * (Hh - 40);
      const last = vpts[vpts.length - 1], one = last.I > 0 ? Math.max(2, Math.round(1 / last.I)) : null;
      P.outbreak.appendChild(el("div", "sec", `<h3 style="font-size:20px">The outbreak while you traveled</h3><svg viewBox="0 0 ${W} ${Hh}" width="100%" role="img" aria-label="Infectious share at each stop you reached"><polyline points="${vpts.map((q, i) => `${X(i).toFixed(1)},${Y(q.I).toFixed(1)}`).join(" ")}" fill="none" stroke="#ff5b4f" stroke-width="3"/>${vpts.map((q, i) => `<circle cx="${X(i).toFixed(1)}" cy="${Y(q.I).toFixed(1)}" r="${i === vpts.length - 1 ? 6 : 4}" fill="#ff5b4f"/>`).join("")}<text x="${X(0)}" y="${Hh - 4}" fill="#93a1ad" font-size="12">${esc(vpts[0].label.split(",")[0])} ${pct(vpts[0].I, 0)}</text><text x="${X(vpts.length - 1)}" y="${Hh - 4}" fill="#93a1ad" font-size="12" text-anchor="end">${esc(last.label.split(",")[0])} ${pct(last.I, 0)}</text></svg><p class="text">${one ? `About 1 in ${one} people around you was infectious at the end of your trip.` : ""} Denser counties spread it faster, and it grew every day you were on the road.</p>`));
    }
    const t0 = g.p.outbreak_start_day, t1 = t0 + g.p.deadline_hours / 24, N = 70;
    const ser = g.traj.map((tr, i) => ({ name: `${i === g.stops.length - 1 ? "Safe zone" : "Stop " + (i + 1)}: ${g.counties[g.stops[i].geoid].name}`, color: LINE_STYLES[i % 8].c, dash: LINE_STYLES[i % 8].d, w: i === g.stops.length - 1 ? 3.5 : 2.2, pts: Array.from({ length: N + 1 }, (_, k) => { const tt = t0 + (t1 - t0) * k / N; return [tt, tr.at(tt)[2]]; }) }));
    const ymax2 = Math.max(0.1, Math.ceil(Math.max(...ser.flatMap((x) => x.pts.map((q) => q[1]))) * 10) / 10);
    P.outbreak.appendChild(el("div", "sec", `<h3 style="font-size:20px">The outbreak model on your route</h3><p class="hint">Share of each county that is infectious, Day 1 to the deadline (SEIR model).${g.mode === 5 ? " In 5-day mode it spreads 15% faster." : ""}</p>${lineChart(ser, { xmin: t0, xmax: t1, ymax: ymax2, h: 280, yfmt: (v) => Math.round(v * 100) + "%", xticks: Array.from({ length: lastDay }, (_, i) => [t0 + i + 0.33, "Day " + (i + 1)]), label: "Infectious share by stop" })}${legend(ser)}`));
    const r0 = (B.reference && B.reference.r0) || [];
    if (dev) P.outbreak.appendChild(el("div", "sec", `<h3 style="font-size:20px">How contagious? Your route vs real diseases</h3><div class="scroll"><table><tr><th>Where / what</th><th class="num">R0</th><th>Source</th></tr>${g.stops.map((st, i) => `<tr><td>${i === g.stops.length - 1 ? "Safe zone" : "Stop " + (i + 1)}: ${esc(g.counties[st.geoid].name)}</td><td class="num">${g.traj[i].r0(t0).toFixed(1)}</td><td class="hint">fictional zombie</td></tr>`).join("")}${r0.map((x) => `<tr><td>${esc(x.disease)}</td><td class="num">${esc(x.r0_central || x.r0_low + "–" + x.r0_high)}</td><td class="hint">${esc(x.source)}</td></tr>`).join("")}</table></div>`));
    // Compare
    const cmp = el("div", "sec cmp", `<h3 style="font-size:20px">Compared with other players on this route</h3><p class="hint">Loading…</p>`); P.compare.appendChild(cmp);
    const att = el("div", "sec", `<h3 style="font-size:20px">All attempts on this route</h3><p class="hint">Loading…</p>`); P.compare.appendChild(att);
    const mineBox = el("div", "sec", `<h3 style="font-size:20px">Your past attempts</h3><p class="hint">Loading…</p>`); P.compare.appendChild(mineBox);
    card.appendChild(det);
    screen().innerHTML = ""; screen().appendChild(card); window.scrollTo(0, 0);
    if (trace && trace.choices.length > 2) whatIfReplay(g, whatIf);
    allAttempts().then((A) => {
      // rank among every saved run on this device (all time), and a nickname for the top 10
      const pool = A.list.filter((r) => r.mode === g.mode);
      const ranked = pool.slice().sort((a, b) => b.score - a.score), place = ranked.findIndex((r) => r.t === rec.t && r.me) + 1 || ranked.filter((r) => r.score > rec.score).length + 1;
      const routeRuns = A.list.filter((r) => r.city === g.code && r.mode === g.mode).sort((a, b) => b.score - a.score), rp = routeRuns.findIndex((r) => r.t === rec.t && r.me) + 1 || routeRuns.filter((r) => r.score > rec.score).length + 1;
      const above = rp > 1 ? routeRuns[rp - 2] : null, gap = above ? Math.max(1, above.score - rec.score) : 0;
      rankBox.classList.toggle("gold", rp === 1);
      const saved = routeRuns.some((r) => r.t === rec.t && r.me), total = routeRuns.length + (saved ? 0 : 1);   // v24: a run that isn't saved (developer runs) still counts itself
      rankBox.innerHTML = rp === 1 ? `<b>${total > 1 ? "NEW #1 ON THIS ROUTE!" : "FIRST RUN ON THIS ROUTE: YOU'RE #1!"}</b>` : `<b>#${rp} of ${total} on this route</b><span>${fmt(gap)} points from #${rp - 1}</span>`;
      if (place <= 10 && !group && saved) {
        const ne = el("div", "name-entry", `<span class="hint">Top 10! Your name on Legends of the Road:</span><input type="text" maxlength="12" placeholder="Nickname" autocomplete="off"><button class="btn small">Save</button><span class="hint"></span>`);
        const inp = ne.querySelector("input"), msg = ne.querySelectorAll("span")[1]; inp.value = rec.name || store.get("ze_nick", "");
        const save = async () => { const v = cleanName(inp.value); if (!v) { msg.textContent = "Type a nickname first."; return; } if (!okName(v)) { msg.textContent = "Please pick a different nickname."; return; } await renameAttempt(rec, v); msg.textContent = "Saved."; sfx("good"); };
        ne.querySelector("button").onclick = save; inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); save(); } });
        rankBox.appendChild(ne);
      }
      const same = A.list.filter((r) => r.city === g.code && r.mode === g.mode), others = same.filter((r) => !(r.t === rec.t && r.me));
      if (others.length < 4) cmp.innerHTML = `<h3 style="font-size:20px">Compared with other players on this route</h3><p class="text">You're one of the first to try this route${others.length ? ` (${others.length} other run${others.length > 1 ? "s" : ""} so far)` : ""}. Your score: ${fmt(rec.score)}.</p>`;
      else {
        const avg = (f) => others.reduce((a, r) => a + f(r), 0) / others.length, beat = Math.round(others.filter((r) => r.score < rec.score).length / others.length * 100);
        const row = (label, you, av, fmtv) => { const mx = Math.max(you, av, 1e-9) * 1.25; return `<div class="cmprow"><span>${label}</span><div class="cmptrack"><div class="avg" style="left:${(av / mx * 100).toFixed(1)}%"></div><div class="you" style="left:${(you / mx * 100).toFixed(1)}%"></div></div><span class="hint">${fmtv(you)} vs ${fmtv(av)}</span></div>`; };
        const surv = others.filter((r) => r.ending === "VICTORY" && r.forks), backs = (r) => Object.values(r.forks || {}).filter((L) => L === "B").length;
        const tip = surv.length >= 2 ? `<p class="text">Survivors on this route took the back roads ${(surv.reduce((a, r) => a + backs(r), 0) / surv.length).toFixed(1)} times on average. You took them ${backs(rec)} time${backs(rec) === 1 ? "" : "s"}.</p>` : "";
        cmp.innerHTML = `<h3 style="font-size:20px">You beat ${beat}% of players on this route</h3><p class="hint">Red mark: you. Gray mark: the average of ${others.length} other run${others.length > 1 ? "s" : ""} from ${esc(g.city.start)} in ${g.mode}-day mode${A.shared ? "" : " on this device"}.</p>` +
          row("Score", rec.score, avg((r) => r.score), (v) => fmt(v)) + row("Days survived", Math.min(lastDay, rec.days), avg((r) => Math.min(lastDay, r.days)), (v) => (+v).toFixed(1)) + row("Times injured", rec.injuries || 0, avg((r) => r.injuries || 0), (v) => (+v).toFixed(1)) + tip;
      }
      att.innerHTML = `<h3 style="font-size:20px">All attempts on this route</h3><p class="hint">Score = 1,000 for surviving + 4 × health + half of food and water + 3 × hours to spare + up to 300 for distance + bonus points.</p>${attemptsTable(A, g.code, g.mode, rec.t)}`;
      const mine = A.list.filter((r) => r.me).sort((a, b) => b.t - a.t);
      const cname = (code) => ((g.mode === 5 ? B.content5 : B.content).cities.find((cc) => cc.code === code) || { start: code }).start;
      mineBox.innerHTML = `<h3 style="font-size:20px">Your past attempts</h3><p class="hint">Every run you've finished, newest first (both modes, all start cities).</p>` + (mine.length ? `<div class="scroll"><table><tr><th>When</th><th>Start city</th><th>Mode</th><th>Result</th><th class="num">Score</th><th class="num">Health</th><th class="num">Days</th></tr>${mine.slice(0, 15).map((r) => `<tr class="${r.t === rec.t ? "me" : ""}"><td>${new Date(r.t).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}${r.t === rec.t ? " (this run)" : ""}</td><td>${esc(cname(r.city))}</td><td>${r.mode}-day</td><td>${esc(END_NAME[r.ending] || r.ending)}${r.cause ? `<div class="hint">${esc(r.cause)}</div>` : ""}</td><td class="num">${fmt(r.score)}</td><td class="num">${r.health}</td><td class="num">${(+r.days).toFixed(1)}</td></tr>`).join("")}</table></div>` : `<p class="hint">This is your first finished run.</p>`);
    });
  }

  function recordProgress(g) {
    const badges = store.get("ze_badges", []), fresh = [];
    const key = g.ending === "VICTORY" ? g.victoryType || "ALONE" : g.ending;
    if (key && BADGE_NAMES[key] && !badges.includes(key)) { badges.push(key); fresh.push(key); }
    if (g.ending === "VICTORY" && g.missionState === "done" && !badges.includes("MISSION")) { badges.push("MISSION"); fresh.push("MISSION"); }
    store.set("ze_badges", badges);
    if (g.ending === "VICTORY") {
      store.set("ze_wins", store.get("ze_wins", 0) + 1);
      const b = store.get("ze_beaten", { 7: [], 5: [] }); (b[g.mode] ||= []); if (!b[g.mode].includes(g.code)) b[g.mode].push(g.code); store.set("ze_beaten", b);
    }
    return fresh;
  }
  function oddsTrail(g) {
    const W = 640, Hh = 150, n = oddsHist.length, X = (i) => 40 + i * (W - 60) / Math.max(1, n - 1), Y = (v) => 10 + (1 - v) * (Hh - 34);
    const line = oddsHist.map((o, i) => `${X(i).toFixed(1)},${Y(o.v).toFixed(1)}`).join(" ");
    const box = el("div", "sec", `<h3 style="font-size:20px">Your survival odds, choice by choice</h3><p class="hint">Developer mode: after each answer, 200 simulated finishes from that exact moment.</p><svg viewBox="0 0 ${W} ${Hh}" width="100%" role="img" aria-label="Survival odds over the trip">${[0, 0.5, 1].map((v) => `<line x1="40" x2="${W - 20}" y1="${Y(v)}" y2="${Y(v)}" stroke="#26323c"/><text x="34" y="${Y(v) + 4}" fill="#93a1ad" font-size="11" text-anchor="end">${v * 100}%</text>`).join("")}<polyline points="${line}" fill="none" stroke="#4fd1a1" stroke-width="3"/>${oddsHist.map((o, i) => `<circle cx="${X(i).toFixed(1)}" cy="${Y(o.v).toFixed(1)}" r="4" fill="#4fd1a1"><title>${esc(o.label)}: ${Math.round(o.v * 100)}%</title></circle>`).join("")}</svg>`);
    return box;
  }
  // "What if": the biggest moments of the run, replayed with each other choice (same seed and luck up to that moment)
  async function whatIfReplay(g, box) {
    const t = JSON.parse(JSON.stringify(trace)), N = 60;
    const cand = moments.filter((m) => m.idx > 0 && m.kind !== "wound" && t.opts[m.idx - 1] && t.opts[m.idx - 1].length > 1)
      .map((m) => ({ m, sev: (m.infected ? 40 : 0) - Math.min(0, m.dh) + (m.kind === "route" ? 5 : 0) })).sort((a, b) => b.sev - a.sev).slice(0, 3).map((x) => x.m);
    if (!cand.length) { box.remove(); return; }
    const rows = [];
    for (const m of cand) {
      if (current !== g && current !== null) return;
      const k = m.idx, mine = await oddsAt(t, k, null, N);
      let best = null;
      for (const o of t.opts[k - 1]) {
        if (o.letter === t.choices[k - 1]) continue;
        const v = await oddsAt(t, k, o.letter, N);
        if (!best || v > best.v) best = { v, text: o.text };
      }
      rows.push({ m, mine, best });
      box.innerHTML = `<h3 style="font-size:20px">What if?</h3><p class="hint">Your biggest moments, replayed with each other choice and the same luck up to that point (${N} simulated finishes each).</p>` + rows.map((r) =>
        `<p class="moment ${r.best && r.best.v > r.mine + 0.04 ? "bad" : "good"}"><b>${esc(g.fmtHour(r.m.hour).replace(/ \d\d:\d\d$/, ""))} · ${T(r.m.scene)}</b><br>You chose “${T(r.m.option)}”: <b>${Math.round(r.mine * 100)}%</b> chance to survive from there.` +
        (r.best ? ` Best alternative, “${T(r.best.text)}”: <b>${Math.round(r.best.v * 100)}%</b>.${r.best.v > r.mine + 0.04 ? "" : " Your choice held up."}` : "") + `</p>`).join("");
    }
  }
  function confetti(n = 120) {
    const cols = ["#ff5b4f", "#e8c27a", "#4fd1a1", "#7cc4ff", "#b49cff", "#ffd166"];
    for (let i = 0; i < n; i++) { const c = el("div", "confetti"); c.style.left = Math.random() * 100 + "vw"; c.style.background = cols[i % cols.length]; c.style.animationDuration = (2.5 + Math.random() * 2.5) + "s"; c.style.animationDelay = Math.random() * 1.2 + "s"; document.body.appendChild(c); setTimeout(() => c.remove(), 6500); }
  }
  function groupResults() {
    const res = group.results.slice().sort((a, b) => b.score - a.score);
    const card = el("div", "card end", `<div class="tag">Group game · ${res.length} players</div><h2 class="verdict" style="color:#ffd166">${esc(res[0].name)} wins!</h2>` +
      res.map((r, i) => `<div class="grp-row"><span class="rank">${i + 1}</span><span>${esc(r.name)}<div class="hint">${esc(END_NAME[r.ending] || r.ending)} · ${esc(r.title)}</div></span><span></span><span class="pts">${fmt(r.score)}</span></div>`).join(""));
    const row = el("div", "controls"), again = el("button", "btn", "Play again as a group"), menu = el("button", "btn ghost", "Main menu");
    const code = group.code, n = group.n, names = group.names.slice();
    again.onclick = () => { group = { n, idx: 0, code, results: [], names }; current = null; askPlayerName(code); };
    menu.onclick = () => { group = null; current = null; showHome(); };
    row.append(again, menu); card.appendChild(row);
    screen().innerHTML = ""; screen().appendChild(card); window.scrollTo(0, 0); if (group.results && group.results.some((r) => r.ending === "VICTORY")) confetti(); sfx("win");
  }

  // test hook (automated browser tests only)
  // test hook: replay the current trace without re-seeding and report the state right after the last choice
  async function replayState() {
    const t = JSON.parse(JSON.stringify(trace)), k = t.choices.length, g2 = new Z.Game(B, t.code, t.seed, null, t.mode); g2.hard = t.hard; applyPerk(g2, t.perk);
    let ci = 0, gi = 0, oc = 0, snapR = null;
    const pick = (g) => ({ health: +g.health.toFixed(3), food: +g.food.toFixed(3), water: +g.water.toFixed(3), fuel: +g.fuel.toFixed(3), hour: +g.hour.toFixed(3), n: g.history.length });
    await Promise.race([g2.run({ choose: (g, s, o) => { if (ci < k) { const at = ci++; t.parts.filter((x) => x === at).forEach(() => g.partWays()); return t.choices[at]; } return new Promise(() => {}); },
      outcome(g) { oc += 1; if (oc === k) snapR = pick(g); }, minigame() { return gi < t.games.length ? t.games[gi++] : null; }, message() {}, end() {} }), sleep(3000)]);
    return { real: pick(current), replay: snapR };
  }
  window.__ZE_TEST = { fx: FX, runLookup, startDemo, presenterJump, setPresenter, trace: () => trace, push: (it) => { queue.push(it); return flush(current); }, showScene: (sc, kind) => { UI.choose(current, sc, sc.options, kind || "main"); return true; }, replayState, playMinigame: (n, t, m) => { const g = new Z.Game(B, "SLC", 1, null, m || 7); current = g; $("title").classList.add("hidden"); $("game").classList.remove("hidden"); hud(g); return playMinigame(n, t, false, g); }, setPause, K };
  bindTitle(); showHome(false);
})();
