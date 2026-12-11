/* =========================================================
   PADEPOKAN PIKSEL · logika game, avatar pendekar, suara
   Status: idle → countdown → play → over → idle
   ========================================================= */
window.PDK = window.PDK || {};

(function () {
  const cfg = PDK.config;
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const DEG = Math.PI / 180;
  const HIT_WORDS = ["BUK!", "DESS!", "PLAK!", "DUG!", "HIAAT!", "BAK!"];
  const EMOJI = '"Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
  const FONT = 'Bahnschrift,"Segoe UI",system-ui,sans-serif';
  const COL = { body: "#1e1713", rim: "rgba(255,207,90,.92)", skin: "#d8a072", sash: "#c8372d", udeng: "#a3241c", hair: "#140d0a" };

  /* ---------------- suara sintetis (tanpa berkas audio) ---------------- */
  PDK.Sound = (function () {
    let ac = null, on = true;
    function ctx() {
      if (!ac) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return null; ac = new C(); }
      if (ac.state === "suspended") ac.resume();
      return ac;
    }
    function osc(f, t0, dur, type, g, f2) {
      const c = on && ctx(); if (!c) return;
      const o = c.createOscillator(), gn = c.createGain(), t = c.currentTime + t0;
      o.type = type; o.frequency.setValueAtTime(f, t);
      if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
      gn.gain.setValueAtTime(0.0001, t);
      gn.gain.exponentialRampToValueAtTime(g, t + 0.01);
      gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(gn).connect(c.destination);
      o.start(t); o.stop(t + dur + 0.05);
    }
    function noise(t0, dur, g, freq) {
      const c = on && ctx(); if (!c) return;
      const n = Math.floor(c.sampleRate * dur), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
      const s = c.createBufferSource(); s.buffer = b;
      const f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = freq;
      const gn = c.createGain(); gn.gain.value = g;
      s.connect(f).connect(gn).connect(c.destination);
      s.start(c.currentTime + t0);
    }
    return {
      hit() { noise(0, 0.12, 0.6, 900); osc(150, 0, 0.2, "sine", 0.5, 45); },
      block() { osc(1500, 0, 0.3, "square", 0.06, 900); osc(2300, 0, 0.25, "triangle", 0.05); },
      hurt() { osc(220, 0, 0.4, "sawtooth", 0.15, 70); noise(0, 0.25, 0.3, 500); },
      whoosh() { noise(0, 0.14, 0.15, 3500); },
      gong() { [98, 196, 294, 392].forEach((f, i) => osc(f, 0, 3 - i * 0.5, "sine", 0.3 / (i + 1))); },
      beep(hi) { osc(hi ? 880 : 520, 0, hi ? 0.4 : 0.15, "sine", 0.2); },
      ultimate() { osc(70, 0, 1.4, "sawtooth", 0.25, 35); noise(0, 0.9, 0.55, 2200); osc(300, 0.05, 1, "sine", 0.2, 1800); },
      unlock() { ctx(); },
      set(v) { on = !!v; },
      get on() { return on; }
    };
  })();
  const Sound = PDK.Sound;

  /* ---------------- pose pendekar ----------------
     Titik tubuh relatif terhadap titik tengah bahu, satuan = lebar bahu.
     x ke kanan layar, y ke bawah. Dipakai avatar (kamera & keyboard) dan ilustrasi kartu. */
  const KEYS = ["LS", "RS", "LE", "RE", "LW", "RW", "N", "LH", "RH", "LK", "RK", "LA", "RA"];
  const HOLD_MS = 600;       // sendi yang sesaat tak terlihat ditahan di posisi terakhirnya selama ini
  const JUMP = 1.5;          // lompatan sendi (lebar bahu) per pembacaan yang dianggap salah baca
                             // (pukulan cepat ±0,6 lebar bahu per frame, jadi tidak ikut tertahan)
  const BASE = { LS: [-0.5, 0], RS: [0.5, 0], N: [0, -0.85], LH: [-0.34, 1.5], RH: [0.34, 1.5],
                 LE: [-0.62, 0.5], LW: [-0.22, -0.3], RE: [0.62, 0.5], RW: [0.22, -0.3] };   // sikap siaga
  function armTo(sx, deg, len) {
    const s = Math.sign(sx), dx = s * Math.cos(deg * DEG), dy = -Math.sin(deg * DEG);
    return [[sx + dx * len * 0.5, dy * len * 0.5], [sx + dx * len, dy * len]];
  }
  PDK.posePreset = function (move, aim) {
    const p = {};
    for (const k in BASE) p[k] = BASE[k].slice();
    if (move === "kiri") [p.LE, p.LW] = armTo(-0.5, aim || 0, 1.9);
    else if (move === "kanan") [p.RE, p.RW] = armTo(0.5, aim || 0, 1.9);
    else if (move === "tangkis") Object.assign(p, { LE: [-0.55, -0.05], LW: [0.25, -0.72], RE: [0.55, -0.05], RW: [-0.25, -0.72] });
    else if (move === "pamungkas") Object.assign(p, { LE: [-0.72, -0.7], LW: [-0.8, -1.55], RE: [0.72, -0.7], RW: [0.8, -1.55] });
    // kuda-kuda bawaan (dipakai bila kaki tidak terlihat kamera)
    p.LA = [-0.95, 3.15]; p.RA = [0.95, 3.15];
    p.LK = PDK.knee(p.LH, p.LA, 1.0, -1); p.RK = PDK.knee(p.RH, p.RA, 1.0, 1);
    return p;
  };
  /* lutut dari pinggul & kaki (inverse kinematics 2 ruas), ditekuk ke arah luar */
  PDK.knee = function (hip, foot, L, out) {
    const dx = foot[0] - hip[0], dy = foot[1] - hip[1], d = Math.hypot(dx, dy) || 1;
    const h = d >= 2 * L ? 0 : Math.sqrt(L * L - (d * d) / 4);
    let px = -dy / d, py = dx / d;
    if (px * out < 0) { px = -px; py = -py; }
    return [(hip[0] + foot[0]) / 2 + px * h, (hip[1] + foot[1]) / 2 + py * h];
  };
  function cap(a, b, max) {
    const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy);
    return d <= max ? b : [a[0] + (dx / d) * max, a[1] + (dy / d) * max];
  }
  /* pose dari kamera → koordinat relatif bahu (dibatasi agar tidak "patah" saat titik meleset).
     memo menyimpan posisi terakhir tiap sendi: bila sendi sesaat tak terlihat (blur saat memukul,
     tertutup lengan lain), avatar memakai posisi terakhir itu, bukan langsung kembali ke sikap siaga. */
  function poseFromFeat(feat, memo, now) {
    const p = feat.p, sw = feat.sw, mx = (p.LS.X + p.RS.X) / 2, my = (p.LS.Y + p.RS.Y) / 2;
    const out = PDK.posePreset(null);
    const get = (k) => {
      const m = memo[k];
      if (p[k] && p[k].v >= cfg.detect.minVisibility) {
        const r = [(p[k].X - mx) / sw, (p[k].Y - my) / sw];
        // tolak lompatan: sendi yang mendadak pindah jauh (> JUMP lebar bahu) dalam waktu singkat
        // dianggap salah baca, kecuali posisi barunya bertahan beberapa pembacaan berturut-turut
        if (m && now - m.t < 150 && Math.hypot(r[0] - m.r[0], r[1] - m.r[1]) > JUMP) {
          if (!m.pend || Math.hypot(r[0] - m.pend[0], r[1] - m.pend[1]) > 0.35) { m.pend = r; m.pendT = now; }
          if (now - m.pendT < 50) return m.r;    // posisi baru harus konsisten ±50 ms dulu
        }
        memo[k] = { r, t: now };
        return r;
      }
      return m && now - m.t < HOLD_MS ? m.r : null;
    };
    out.LS = [(p.LS.X - mx) / sw, (p.LS.Y - my) / sw]; out.RS = [(p.RS.X - mx) / sw, (p.RS.Y - my) / sw];
    const n = get("N");
    if (n) out.N = [clamp(n[0], -0.45, 0.45), clamp(n[1], -1.25, -0.45)];
    const lh = get("LH"), rh = get("RH");
    const hips = !!(lh && rh);
    if (hips) {
      out.LH = [clamp(lh[0], -0.8, 0.1), clamp(lh[1], 1.0, 2.0)];
      out.RH = [clamp(rh[0], -0.1, 0.8), clamp(rh[1], 1.0, 2.0)];
    }
    ["L", "R"].forEach((s) => {
      const e = get(s + "E"), w = get(s + "W");
      if (e) out[s + "E"] = cap(out[s + "S"], e, 1.15);
      if (w) out[s + "W"] = cap(out[s + "E"], w, 1.15);
      out[s + "K"] = PDK.knee(out[s + "H"], out[s + "A"], 1.0, s === "L" ? -1 : 1);   // kaki tetap kuda-kuda
    });
    return out;
  }

  /* ---------------- game ---------------- */
  PDK.Game = function (ui) {
    const newStat = () => ({ att: { kiri: 0, kanan: 0, tangkis: 0, pamungkas: 0 }, hit: { kiri: 0, kanan: 0, tangkis: 0, pamungkas: 0 }, react: [] });
    const G = {
      state: "idle", t: 0, score: 0, hearts: cfg.game.hearts, combo: 0, maxCombo: 0, kills: 0,
      charge: 0, enemies: [], parts: [], texts: [], rings: [],
      shake: 0, flash: 0, hurt: 0, nextSpawn: 0, count: 0, overT: 0, lostT: 0,
      arm: { kiri: 0, kanan: 0, tangkis: 0 }, kb: { move: null, aim: 0, t: 0 }, demo: { i: 0, t: 1 },
      memo: {},
      stat: newStat()
    };
    const player = { x: 0, y: 0, sw: 80, real: false };
    const pose = PDK.posePreset(null);
    let W = 1, H = 1;

    const zone = () => player.sw * cfg.game.zone;
    const contact = () => player.sw * cfg.game.contact;

    /* ---------- pemain & avatar ---------- */
    function showPose(m, aim, t) { G.kb.move = m; G.kb.aim = aim || 0; G.kb.t = t || (m === "pamungkas" ? 0.7 : 0.4); }

    function setPlayer(feat, dt) {
      // saat bermain avatar berdiri di tengah gelanggang dengan ukuran tetap;
      // di layar awal/skor ia sedikit lebih kecil di sela teks dan panel
      const arena = G.state === "play" || G.state === "countdown";
      const full = Math.max(30, Math.min(H * 0.13, W * 0.085));
      const ts = arena ? full : full * 0.75;
      let ty = arena ? H * 0.5 : H * 0.44;
      let tx = arena ? W / 2 : W * 0.58, target;
      if (feat && feat.ok) {
        player.real = true;
        const mid = (feat.p.LS.X + feat.p.RS.X) / 2;
        if (arena) tx += clamp((mid - W / 2) * 0.35, -W * 0.12, W * 0.12);
        target = poseFromFeat(feat, G.memo, performance.now());
      } else {
        player.real = false;
        target = PDK.posePreset(G.kb.t > 0 ? G.kb.move : null, G.kb.aim);
      }
      const m = player.x ? Math.min(1, dt * 5) : 1;
      player.x += (tx - player.x) * m;
      player.y += (ty - player.y) * m;
      player.sw += (ts - player.sw) * m;
      // interpolasi per frame: kamera ±30 fps, layar 60 fps → gerak tetap mulus
      const k = 1 - Math.exp(-(player.real ? cfg.smoothing.render : 24) * dt);
      const kArm = player.real ? 1 - Math.exp(-cfg.smoothing.renderArms * dt) : k;
      KEYS.forEach((key) => {
        const kk = /^[LR][EW]$/.test(key) ? kArm : k;
        pose[key][0] += (target[key][0] - pose[key][0]) * kk;
        pose[key][1] += (target[key][1] - pose[key][1]) * kk;
      });
    }

    const DEMO = [["kiri", 0], ["kanan", 0], ["kiri", 40], ["tangkis", 0], ["kanan", 30], ["pamungkas", 0]];
    function demoStep(dt) {
      if (G.state !== "idle" || player.real) return;
      G.demo.t -= dt;
      if (G.demo.t > 0) return;
      const [m, a] = DEMO[G.demo.i++ % DEMO.length];
      showPose(m, a, 0.9);
      if (m in G.arm) G.arm[m] = 1;
      ui.demo(m);
      G.demo.t = 1.8;
    }

    /* ---------- efek ---------- */
    function burst(x, y, color, n, power) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, v = (0.3 + Math.random()) * power;
        G.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - power * 0.2, life: 1, color, size: 2 + Math.random() * 4 });
      }
    }
    function popText(text, x, y, color, size) {
      G.texts.push({ text, x, y, color, size: size || 48, life: 1, rot: (Math.random() - 0.5) * 0.3 });
    }

    /* ---------- musuh ----------
       Tiap musuh punya sisi (−1 kiri, +1 kanan), sudut datang (derajat, + = dari atas)
       dan jarak d ke pemain di sepanjang jalurnya. */
    function startDist(side, ang) {
      const c = Math.cos(ang * DEG), s = Math.sin(ang * DEG), m = player.sw * 1.2;
      let d = ((side < 0 ? player.x : W - player.x) + m) / Math.max(c, 0.05);
      if (s > 0.01) d = Math.min(d, (player.y + m) / s);
      if (s < -0.01) d = Math.min(d, (H - player.y + m) / -s);
      return d;
    }
    function place(e) {
      e.x = player.x + e.side * e.d * Math.cos(e.ang * DEG);
      e.y = player.y - e.d * Math.sin(e.ang * DEG);
    }

    function reset() {
      Object.assign(G, { t: 0, score: 0, hearts: cfg.game.hearts, combo: 0, maxCombo: 0, kills: 0, charge: 0,
        enemies: [], nextSpawn: 1.2, lostT: 0, stat: newStat() });
    }

    function start() {
      if (G.state === "countdown" || G.state === "play") return;
      Sound.unlock();
      reset();
      G.state = "countdown"; G.count = 3;
      ui.state("countdown");
      Sound.beep(false);
    }

    function spawn() {
      const d = cfg.difficulty, prog = G.t / cfg.game.seconds, r = Math.random();
      let type = "bandit";
      if (G.t > d.arrowAfter && r < d.arrowChance) type = "arrow";
      else if (G.t > d.giantAfter && r < d.arrowChance + d.giantChance) type = "giant";
      const list = type === "arrow" ? d.arrowAngles : type === "giant" ? d.giantAngles : d.punchAngles;
      const ang = G.t < d.angleAfter ? 0 : list[Math.floor(Math.random() * list.length)];
      let side = Math.random() < 0.5 ? -1 : 1;
      const crowded = (s) => G.enemies.some((e) => e.side === s && Math.abs(e.ang - ang) < 20 && e.d > e.d0 * 0.7);
      if (crowded(side)) side = -side;
      if (crowded(side)) return;
      const d0 = startDist(side, ang);
      const mult = type === "arrow" ? 1.7 : type === "giant" ? 0.7 : 1;
      // jalur serong lebih pendek → kecepatan disesuaikan agar waktu tibanya setara jalur lurus
      const e = {
        side, ang, type, d: d0, d0,
        hp: type === "giant" ? 2 : 1,
        need: type === "arrow" ? "tangkis" : "pukul",
        speed: lerp(d.speedStart, d.speedEnd, prog) * W * mult * (d0 / startDist(side, 0)),
        wob: Math.random() * 6, dead: false, zoneAt: null, reacted: false
      };
      place(e);
      G.enemies.push(e);
    }

    function react(e) {
      if (!e.reacted && e.zoneAt != null) { G.stat.react.push(G.t - e.zoneAt); e.reacted = true; }
    }

    function kill(e, how, noCharge) {
      e.dead = true;
      G.kills++; G.combo++; G.maxCombo = Math.max(G.maxCombo, G.combo);
      const mult = 1 + Math.floor(G.combo / 5) * 0.5;
      const pts = Math.round((e.type === "giant" ? 250 : e.type === "arrow" ? 150 : 100) * mult);
      G.score += pts;
      const before = G.charge;
      if (!noCharge) G.charge = Math.min(cfg.game.ultimateCharge, G.charge + 1);
      const col = how === "tangkis" ? "#7cd4ff" : "#ffcf5a";
      burst(e.x, e.y, col, 34, 9);
      burst(e.x, e.y, "#ffffff", 10, 5);
      G.rings.push({ x: e.x, y: e.y, r: 10, life: 1, color: col });
      popText(how === "tangkis" ? "TANGKIS!" : HIT_WORDS[Math.floor(Math.random() * HIT_WORDS.length)], e.x, e.y - player.sw * 0.6, col, 54);
      popText("+" + pts, e.x, e.y + player.sw * 0.5, "#ffffff", 26);
      if (G.combo > 1 && G.combo % 5 === 0) popText("COMBO ×" + G.combo, player.x, player.y - player.sw * 2.2, "#ff7ab6", 44);
      if (before < cfg.game.ultimateCharge && G.charge === cfg.game.ultimateCharge) popText("PAMUNGKAS SIAP! ANGKAT KEDUA TANGAN", player.x, player.y + player.sw * 2.2, "#ffd27a", 30);
      G.shake = Math.max(G.shake, 10);
      how === "tangkis" ? Sound.block() : Sound.hit();
    }

    function hurtPlayer(e) {
      e.dead = true;
      G.hearts--; G.combo = 0;
      G.hurt = 1; G.shake = 22;
      burst(player.x, player.y, "#ff4d5e", 30, 8);
      popText("ADUH!", player.x, player.y - player.sw * 1.6, "#ff4d5e", 56);
      Sound.hurt();
      if (G.hearts <= 0) end("nyawa");
    }

    function ultimate() {
      const n = G.enemies.filter((e) => !e.dead).length;
      G.charge = 0;
      G.enemies.forEach((e) => { if (!e.dead) kill(e, "pukul", true); });
      G.flash = 1; G.shake = 30;
      G.rings.push({ x: player.x, y: player.y, r: 20, life: 1.4, color: "#ffd27a", big: true });
      burst(player.x, player.y, "#ffd27a", 90, 16);
      popText("JURUS PAMUNGKAS!", player.x, player.y - player.sw * 2, "#ffd27a", 64);
      if (!n) popText("(tidak ada musuh 😅)", player.x, player.y - player.sw * 1.3, "#ffffff", 24);
      Sound.ultimate();
    }

    /* m = nama jurus; aim = arah lengan (derajat) dari kamera, null bila dari keyboard */
    function onMove(m, aim) {
      ui.demo(m);
      const playing = G.state === "play";
      if (playing) G.stat.att[m]++;
      if (m === "kiri" || m === "kanan") {
        const side = m === "kiri" ? -1 : 1;
        G.arm[m] = 1;
        Sound.whoosh();
        const cands = playing
          ? G.enemies.filter((e) => !e.dead && e.side === side && e.need === "pukul" && e.d <= zone()).sort((a, b) => a.d - b.d)
          : [];
        const target = aim == null ? cands[0] : cands.find((e) => Math.abs(e.ang - aim) <= cfg.game.aimTolerance);
        showPose(m, target ? target.ang : aim == null ? 0 : aim);
        if (!playing) return;
        const hx = player.x + side * player.sw * 2;
        if (!target) {
          if (cands.length) popText(cands[0].ang > aim ? "pukul lebih ke atas!" : "pukul lebih ke bawah!", hx, player.y - player.sw * 0.6, "#ffe9b0", 26);
          else popText("meleset", hx, player.y, "rgba(255,255,255,.6)", 22);
          return;
        }
        react(target);
        G.stat.hit[m]++;
        target.hp--;
        if (target.hp <= 0) kill(target, "pukul");
        else {
          target.d += player.sw * 1.2;   // terpental, butuh satu pukulan lagi
          place(target);
          burst(target.x, target.y, "#ffcf5a", 14, 6);
          popText("LAGI!", target.x, target.y - player.sw * 0.8, "#ffcf5a", 36);
          Sound.hit(); G.shake = 8;
        }
      } else if (m === "tangkis") {
        showPose(m);
        G.arm.tangkis = 1;
        if (!playing) return;
        const arrows = G.enemies.filter((e) => !e.dead && e.need === "tangkis" && e.d <= zone());
        if (arrows.length) { G.stat.hit.tangkis++; arrows.forEach((e) => { react(e); kill(e, "tangkis"); }); }
        else popText("tangkis", player.x, player.y - player.sw * 1.4, "rgba(124,212,255,.6)", 22);
      } else if (m === "pamungkas") {
        showPose(m);
        if (!playing) return;
        if (G.charge >= cfg.game.ultimateCharge) { G.stat.hit.pamungkas++; ultimate(); }
        else popText("pamungkas belum penuh", player.x, player.y - player.sw * 2.2, "rgba(255,210,122,.7)", 22);
      }
    }

    function end(reason) {
      if (G.state !== "play") return;
      G.state = "over"; G.overT = 0;
      G.enemies.forEach((e) => { if (!e.dead) burst(e.x, e.y, "#888", 10, 4); });
      G.enemies = [];
      Sound.gong();
      ui.state("over", { score: G.score, kills: G.kills, maxCombo: G.maxCombo, reason, stat: G.stat });
    }

    /* ---------- langkah per frame ---------- */
    function step(dt, feat, fired, present) {
      setPlayer(feat, dt);
      fired.forEach((f) => onMove(f.m, f.aim));
      G.kb.t = Math.max(0, G.kb.t - dt);
      for (const k in G.arm) G.arm[k] = Math.max(0, G.arm[k] - dt * 3);
      demoStep(dt);

      if (G.state === "countdown") {
        const before = Math.ceil(G.count);
        G.count -= dt;
        const after = Math.ceil(G.count);
        if (after !== before && after > 0) Sound.beep(false);
        ui.countdown(after > 0 ? after : "MULAI!");
        if (G.count <= 0) { G.state = "play"; Sound.beep(true); ui.state("play"); setTimeout(() => ui.countdown(""), 600); }
      } else if (G.state === "play") {
        G.t += dt;
        G.nextSpawn -= dt;
        if (G.nextSpawn <= 0) {
          spawn();
          G.nextSpawn = lerp(cfg.difficulty.spawnStart, cfg.difficulty.spawnEnd, G.t / cfg.game.seconds) * (0.8 + Math.random() * 0.4);
        }
        for (const e of G.enemies) {
          if (e.dead) continue;
          e.d -= e.speed * dt;
          place(e);
          if (e.zoneAt == null && e.d <= zone()) e.zoneAt = G.t;
          if (e.d <= contact()) {
            // tertahan sebentar di depan pemain: jurus yang terbaca sedikit terlambat masih sempat mengenai
            e.d = contact(); place(e);
            e.late = (e.late || 0) + dt;
            if (e.late >= cfg.game.lateGrace) hurtPlayer(e);
          }
        }
        G.enemies = G.enemies.filter((e) => !e.dead);
        G.lostT = present ? 0 : G.lostT + dt;
        if (G.lostT > cfg.game.lostSeconds) end("hilang");
        if (G.t >= cfg.game.seconds) end("waktu");
      } else if (G.state === "over") {
        G.overT += dt;
        if (G.overT > cfg.game.overSeconds) { G.state = "idle"; ui.state("idle"); }
      }

      // efek
      G.shake *= Math.pow(0.02, dt);
      G.flash = Math.max(0, G.flash - dt * 2);
      G.hurt = Math.max(0, G.hurt - dt * 1.8);
      for (const p of G.parts) { p.x += p.vx; p.y += p.vy; p.vy += 0.25; p.vx *= 0.96; p.life -= dt * 1.4; }
      G.parts = G.parts.filter((p) => p.life > 0);
      for (const t of G.texts) { t.life -= dt * 1.1; t.y -= dt * 40; }
      G.texts = G.texts.filter((t) => t.life > 0);
      for (const r of G.rings) { r.r += dt * (r.big ? 1400 : 500); r.life -= dt * 2; }
      G.rings = G.rings.filter((r) => r.life > 0);

      ui.hud({
        score: G.score, hearts: G.hearts, combo: G.combo,
        time: Math.max(0, Math.ceil(cfg.game.seconds - G.t)),
        charge: G.charge / cfg.game.ultimateCharge
      });
    }

    /* ---------- render: avatar pendekar ---------- */
    function path(ctx, pts) { ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); }
    function limb(ctx, pts, w, glow, glowCol) {
      path(ctx, pts);
      ctx.shadowColor = glow > 0 ? glowCol : "rgba(255,170,60,.65)"; ctx.shadowBlur = 14 + glow * 16;
      ctx.strokeStyle = glow > 0 ? glowCol : COL.rim; ctx.lineWidth = w + 5 + glow * 4; ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = COL.body; ctx.lineWidth = w; ctx.stroke();
    }
    function rimFill(ctx, fill) {
      ctx.shadowColor = "rgba(255,170,60,.65)"; ctx.shadowBlur = 14;
      ctx.strokeStyle = COL.rim; ctx.lineWidth = 5; ctx.stroke();
      ctx.shadowBlur = 0; ctx.fillStyle = fill; ctx.fill();
    }
    const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

    function drawAvatar(ctx, now) {
      const S = player.sw, ax = player.x;
      const ay = player.y + (player.real ? 0 : Math.sin(now / 420) * S * 0.025);
      const P = (k) => [ax + pose[k][0] * S, ay + pose[k][1] * S];
      const LS = P("LS"), RS = P("RS"), LE = P("LE"), RE = P("RE"), LW = P("LW"), RW = P("RW"), N = P("N"), LH = P("LH"), RH = P("RH");
      const LK = P("LK"), RK = P("RK"), LA = P("LA"), RA = P("RA");
      const floorY = player.y + 3.15 * S;
      ctx.save();
      ctx.lineCap = "round"; ctx.lineJoin = "round";

      // bayangan di lantai
      ctx.fillStyle = "rgba(0,0,0,.45)";
      ctx.beginPath(); ctx.ellipse(ax, floorY + S * 0.06, S * 1.45, S * 0.2, 0, 0, Math.PI * 2); ctx.fill();

      // kaki: kuda-kuda (lutut mengikuti pinggul)
      limb(ctx, [LH, LK, LA, [LA[0] - S * 0.3, LA[1]]], S * 0.3, 0);
      limb(ctx, [RH, RK, RA, [RA[0] + S * 0.3, RA[1]]], S * 0.3, 0);

      // badan (baju hitam silat)
      const w = S * 0.1;
      path(ctx, [[LS[0] - w, LS[1]], [RS[0] + w, RS[1]], [RH[0] + w * 0.6, RH[1]], [LH[0] - w * 0.6, LH[1]]]);
      ctx.closePath(); rimFill(ctx, COL.body);
      const mid = mix(LS, RS, 0.5);
      ctx.fillStyle = COL.skin;
      path(ctx, [[mid[0] - S * 0.13, mid[1] - S * 0.02], [mid[0] + S * 0.13, mid[1] - S * 0.02], [mid[0], mid[1] + S * 0.32]]);
      ctx.closePath(); ctx.fill();

      // sabuk merah + simpul
      const sl = mix(LS, LH, 0.82), sr = mix(RS, RH, 0.82), th = S * 0.11;
      path(ctx, [[sl[0] - w * 0.7, sl[1] - th], [sr[0] + w * 0.7, sr[1] - th], [sr[0] + w * 0.7, sr[1] + th], [sl[0] - w * 0.7, sl[1] + th]]);
      ctx.closePath(); ctx.fillStyle = COL.sash; ctx.fill();
      ctx.strokeStyle = "rgba(255,207,90,.6)"; ctx.lineWidth = 1.5; ctx.stroke();
      const sway = Math.sin(now / 260) * S * 0.08;
      ctx.strokeStyle = COL.sash; ctx.lineWidth = S * 0.09;
      [0.18, 0.32].forEach((o, i) => {
        ctx.beginPath(); ctx.moveTo(sr[0] - S * 0.05, sr[1]);
        ctx.quadraticCurveTo(sr[0] + S * o, sr[1] + S * 0.35, sr[0] + S * (o + 0.05) + sway * (i + 1), sr[1] + S * (0.7 + i * 0.12));
        ctx.stroke();
      });

      // leher & kepala berikat kepala (udeng)
      const hc = [N[0], N[1] - S * 0.05], hr = S * 0.34;
      ctx.strokeStyle = COL.skin; ctx.lineWidth = S * 0.2;
      path(ctx, [mid, hc]); ctx.stroke();
      ctx.beginPath(); ctx.arc(hc[0], hc[1], hr, 0, Math.PI * 2);
      rimFill(ctx, COL.skin);
      ctx.save();
      ctx.beginPath(); ctx.arc(hc[0], hc[1], hr, 0, Math.PI * 2); ctx.clip();
      ctx.fillStyle = COL.hair; ctx.fillRect(hc[0] - hr, hc[1] - hr, hr * 2, hr * 0.55);
      ctx.fillStyle = COL.udeng; ctx.fillRect(hc[0] - hr, hc[1] - hr * 0.62, hr * 2, hr * 0.42);
      ctx.fillStyle = "rgba(255,207,90,.75)"; ctx.fillRect(hc[0] - hr, hc[1] - hr * 0.3, hr * 2, hr * 0.07);
      ctx.restore();
      const knot = [hc[0] + hr * 0.9, hc[1] - hr * 0.42], fl = Math.sin(now / 200) * S * 0.07;
      ctx.strokeStyle = COL.udeng; ctx.lineWidth = S * 0.08;
      [0, 1].forEach((i) => {
        ctx.beginPath(); ctx.moveTo(knot[0], knot[1]);
        ctx.quadraticCurveTo(knot[0] + S * (0.3 + i * 0.1), knot[1] - S * 0.05 + fl, knot[0] + S * (0.5 + i * 0.12), knot[1] + S * (0.1 + i * 0.12) + fl * (1 + i));
        ctx.stroke();
      });
      ctx.fillStyle = COL.hair;
      [-1, 1].forEach((s) => { ctx.beginPath(); ctx.ellipse(hc[0] + s * hr * 0.36, hc[1] + hr * 0.12, hr * 0.08, hr * 0.12, 0, 0, Math.PI * 2); ctx.fill(); });

      // lengan + kepalan
      [["kiri", LS, LE, LW], ["kanan", RS, RE, RW]].forEach(([side, Sh, E, Wr]) => {
        const punch = G.arm[side], block = G.arm.tangkis;
        const glow = Math.max(punch, block), gcol = punch >= block ? "rgba(255,244,214,.95)" : "rgba(124,212,255,.95)";
        if (punch > 0.05) { // garis kecepatan
          const dx = Wr[0] - Sh[0], dy = Wr[1] - Sh[1], d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
          ctx.strokeStyle = "rgba(255,240,200," + punch * 0.55 + ")"; ctx.lineWidth = S * 0.06;
          [-0.22, 0, 0.22].forEach((o) => {
            const bx = Wr[0] - ux * S * 0.4 - uy * S * o, by = Wr[1] - uy * S * 0.4 + ux * S * o;
            ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx - ux * S * (0.6 + Math.abs(o)), by - uy * S * (0.6 + Math.abs(o))); ctx.stroke();
          });
        }
        limb(ctx, [Sh, E, Wr], S * 0.24, glow, gcol);
        ctx.beginPath(); ctx.arc(Wr[0], Wr[1], S * (0.16 + punch * 0.05), 0, Math.PI * 2);
        ctx.shadowColor = glow > 0 ? gcol : "rgba(255,170,60,.65)"; ctx.shadowBlur = 12 + glow * 20;
        ctx.strokeStyle = glow > 0 ? gcol : COL.rim; ctx.lineWidth = 4; ctx.stroke();
        ctx.shadowBlur = 0; ctx.fillStyle = glow > 0.5 ? "#ffe8c8" : COL.skin; ctx.fill();
      });
      ctx.restore();
    }

    /* ---------- render: musuh & zona ---------- */
    function drawZone(ctx, now) {
      const z = zone(), cx = player.x, cy = player.y;
      ctx.save();
      ctx.lineWidth = 2; ctx.setLineDash([5, 12]); ctx.lineDashOffset = -now / 50;
      ctx.strokeStyle = "rgba(255,255,255,.13)";
      ctx.beginPath(); ctx.arc(cx, cy, z, 0, Math.PI * 2); ctx.stroke();
      for (const e of G.enemies) {
        const a = Math.atan2(e.y - cy, e.x - cx), blue = e.need === "tangkis";
        if (e.d > z) { // jalur datang musuh
          ctx.setLineDash([2, 9]); ctx.lineWidth = 2;
          ctx.strokeStyle = blue ? "rgba(124,212,255,.25)" : "rgba(255,207,90,.25)";
          ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * z, cy + Math.sin(a) * z); ctx.lineTo(e.x, e.y); ctx.stroke();
        } else { // busur menyala: arah yang harus dipukul/ditangkis
          ctx.setLineDash([]); ctx.lineWidth = 6;
          ctx.strokeStyle = blue ? "rgba(124,212,255,.9)" : "rgba(255,207,90,.9)";
          ctx.beginPath(); ctx.arc(cx, cy, z, a - 0.2, a + 0.2); ctx.stroke();
        }
      }
      ctx.restore();
    }

    function drawEnemy(ctx, e, now) {
      const sw = player.sw, inZone = e.d <= zone();
      const vx = player.x - e.x, vy = player.y - e.y, vd = Math.hypot(vx, vy) || 1, ux = vx / vd, uy = vy / vd;
      ctx.save();
      if (e.type === "arrow") {
        const L = sw * 1.2;
        ctx.strokeStyle = "#ffe9b0"; ctx.lineWidth = Math.max(3, sw * 0.05); ctx.lineCap = "round";
        ctx.shadowColor = "#ffb347"; ctx.shadowBlur = 14;
        ctx.beginPath(); ctx.moveTo(e.x - ux * L, e.y - uy * L); ctx.lineTo(e.x, e.y); ctx.stroke();
        ctx.fillStyle = "#ffe9b0";
        const tip = [e.x + ux * sw * 0.25, e.y + uy * sw * 0.25], px = -uy * sw * 0.15, py = ux * sw * 0.15, bx = e.x - ux * sw * 0.05, by = e.y - uy * sw * 0.05;
        ctx.beginPath(); ctx.moveTo(tip[0], tip[1]); ctx.lineTo(bx + px, by + py); ctx.lineTo(bx - px, by - py); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = "rgba(255,233,176,.25)"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(e.x - ux * L * 2.2, e.y - uy * L * 2.2); ctx.lineTo(e.x - ux * L, e.y - uy * L); ctx.stroke();
      } else {
        const R = sw * (e.type === "giant" ? 0.8 : 0.52);
        const hop = e.ang === 0 ? Math.abs(Math.sin(now / 140 + e.wob)) * sw * 0.12 : 0;
        ctx.translate(e.x, e.y - hop);
        ctx.fillStyle = e.type === "giant" ? "rgba(120,20,60,.88)" : "rgba(120,24,24,.88)";
        ctx.strokeStyle = inZone ? "#fff" : "rgba(255,120,120,.8)";
        ctx.lineWidth = inZone ? 4 : 2;
        ctx.shadowColor = e.type === "giant" ? "#ff4fa0" : "#ff4d4d"; ctx.shadowBlur = 20;
        ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.font = Math.round(R * 1.35) + "px " + EMOJI;
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.save(); if (e.side > 0) ctx.scale(-1, 1);
        ctx.fillText(e.type === "giant" ? "👺" : "👹", 0, R * 0.06);
        ctx.restore();
        if (e.type === "giant") {
          for (let i = 0; i < 2; i++) { ctx.fillStyle = i < e.hp ? "#ff7ab6" : "rgba(255,255,255,.2)"; ctx.beginPath(); ctx.arc((i - 0.5) * R * 0.5, R + 12, 6, 0, Math.PI * 2); ctx.fill(); }
        }
        ctx.translate(-e.x, -(e.y - hop));
      }
      // lencana jurus yang dibutuhkan
      const by = e.y - sw * (e.type === "giant" ? 1.25 : e.type === "arrow" ? 0.6 : 1.0);
      const pulse = inZone ? 1 + Math.sin(now / 70) * 0.12 : 1;
      const bw = sw * 0.62 * pulse;
      ctx.shadowBlur = 0;
      ctx.fillStyle = inZone ? (e.need === "tangkis" ? "rgba(124,212,255,.95)" : "rgba(255,207,90,.95)") : "rgba(10,10,20,.7)";
      ctx.beginPath(); ctx.arc(e.x, by, bw / 2, 0, Math.PI * 2); ctx.fill();
      ctx.font = Math.round(bw * 0.55) + "px " + EMOJI;
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(e.need === "tangkis" ? "🛡️" : "👊", e.x, by + 1);
      ctx.restore();
    }

    function render(ctx, w, h, now) {
      W = w; H = h;
      ctx.save();
      if (G.shake > 0.5) ctx.translate((Math.random() - 0.5) * G.shake, (Math.random() - 0.5) * G.shake);
      if (G.state === "play") drawZone(ctx, now);
      drawAvatar(ctx, now);
      G.enemies.forEach((e) => drawEnemy(ctx, e, now));

      ctx.globalCompositeOperation = "lighter";
      for (const p of G.parts) {
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalCompositeOperation = "source-over";
      for (const r of G.rings) {
        ctx.globalAlpha = clamp(r.life, 0, 1);
        ctx.strokeStyle = r.color; ctx.lineWidth = r.big ? 10 : 4;
        ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2); ctx.stroke();
      }
      for (const t of G.texts) {
        const s = t.size * (1 + (1 - t.life) * 0.25) * (t.life > 0.85 ? 1 + (t.life - 0.85) * 3 : 1);
        ctx.globalAlpha = clamp(t.life * 1.6, 0, 1);
        ctx.save();
        ctx.translate(t.x, t.y); ctx.rotate(t.rot);
        ctx.font = "800 " + Math.round(s) + "px " + FONT;
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.lineWidth = Math.max(3, s * 0.12); ctx.strokeStyle = "rgba(0,0,0,.75)";
        ctx.strokeText(t.text, 0, 0);
        ctx.fillStyle = t.color; ctx.fillText(t.text, 0, 0);
        ctx.restore();
      }
      ctx.restore();
      ctx.globalAlpha = 1;

      if (G.hurt > 0) {
        const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.75);
        g.addColorStop(0, "rgba(255,0,40,0)"); g.addColorStop(1, "rgba(255,0,40," + 0.55 * G.hurt + ")");
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      }
      if (G.flash > 0) { ctx.fillStyle = "rgba(255,240,200," + 0.7 * G.flash + ")"; ctx.fillRect(0, 0, w, h); }
    }

    return {
      step, render, start, onMove,
      size(w, h) { W = w; H = h; },
      get state() { return G.state; },
      get overT() { return G.overT; },
      toIdle() { G.state = "idle"; G.enemies = []; ui.countdown(""); ui.state("idle"); }
    };
  };
})();
