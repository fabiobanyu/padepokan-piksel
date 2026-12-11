/* =========================================================
   PADEPOKAN PIKSEL · kamera + MediaPipe Pose + loop utama
   Video kamera hanya dibaca (tidak ditampilkan). Yang tampil adalah
   ruang padepokan dan avatar pendekar yang meniru 33 titik tubuh pemain.
   Semua berkas (pustaka & model) dimuat dari folder lokal → offline.
   ========================================================= */
import { FilesetResolver, PoseLandmarker } from "../vendor/tasks-vision/vision_bundle.mjs";

const cfg = PDK.config;
const $ = (s) => document.querySelector(s);
const video = $("#cam"), canvas = $("#stage"), ctx = canvas.getContext("2d");
const moves = PDK.createMoves(cfg.detect);
const SCORE_KEY = "jurus33.scores.v1";
const fmtInt = (n) => n.toLocaleString("id-ID");

let W = 0, H = 0, DPR = 1;
let landmarker = null, camOk = false, lastVideoTime = -1, lm = null, feat = null, lastPresent = 0;
let keyQueue = [], debug = false, lastEntryId = null, overLock = 0;
let roundFrames = 0, detTimes = [], sensorDirty = true, infoT = 0, camInfo = "-";

/* ---------------- penghalus titik (One Euro per koordinat) ---------------- */
const sm = cfg.smoothing;
const filters = Array.from({ length: 33 }, (_, i) => {
  const arm = i >= 13 && i <= 22, mc = arm ? sm.arms.minCutoff : sm.minCutoff, b = arm ? sm.arms.beta : sm.beta;
  return [PDK.OneEuro(mc, b, sm.dCutoff), PDK.OneEuro(mc, b, sm.dCutoff)];
});
let lastSeen = 0, prevOut = null;
/* Penghalus berbobot keyakinan: titik yang dibaca dengan yakin langsung dipakai, titik yang
   ragu-ragu (keyakinan rendah) hanya boleh menggeser posisi sedikit. Ini meredam "gerak sendiri"
   saat tangan keluar bingkai atau kepalan diarahkan lurus ke kamera. */
function smoothLm(raw, t) {
  if (t - lastSeen > 500) { filters.forEach((f) => { f[0].reset(); f[1].reset(); }); prevOut = null; }
  lastSeen = t;
  const out = raw.map((p, i) => {
    const v = p.visibility == null ? 1 : p.visibility;
    // keyakinan ≥ 0,5 langsung dipakai penuh (tangan yang buram karena gerak cepat biasanya masih ≥ 0,5),
    // hanya titik yang sangat ragu (< 0,15, mis. di luar bingkai) yang ditahan
    const w = prevOut ? Math.max(0, Math.min(1, (v - 0.15) / 0.35)) : 1;
    const x = prevOut ? prevOut[i].x + (p.x - prevOut[i].x) * w : p.x;
    const y = prevOut ? prevOut[i].y + (p.y - prevOut[i].y) * w : p.y;
    return { x: filters[i][0].filter(x, t), y: filters[i][1].filter(y, t), z: p.z, visibility: v };
  });
  prevOut = out;
  return out;
}

/* ---------------- UI ---------------- */
let toastTimer = 0, demoTimer = 0;
function toast(msg) {
  const t = $("#toast");
  if (!msg) { t.classList.remove("show"); return; }
  t.textContent = msg; t.classList.add("show");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), 1800);
}

let hudCache = "";
const ui = {
  state(s, data) {
    document.body.dataset.state = s;
    if (s === "countdown") roundFrames = 0;
    if (s === "over") showOver(data);
    if (s === "idle") { renderBoard($("#boardIdle")); $("#nameInput").blur(); }
    sensorDirty = true;
  },
  countdown(v) {
    const el = $("#count");
    if (String(v) === el.textContent) return;
    el.textContent = v;
    el.className = "count" + (v === "" ? "" : " pop") + (typeof v === "string" && v.length > 2 ? " word" : "");
  },
  hud(h) {
    const key = [h.score, h.hearts, h.combo, h.time, h.charge].join("|");
    if (key === hudCache) return;
    hudCache = key;
    $("#score").textContent = fmtInt(h.score);
    $("#combo").textContent = h.combo >= 2 ? "COMBO ×" + h.combo : "";
    $("#timer").textContent = h.time;
    $("#timer").classList.toggle("low", h.time <= 10 && document.body.dataset.state === "play");
    $("#hearts").innerHTML = Array.from({ length: cfg.game.hearts }, (_, i) => '<span class="' + (i < h.hearts ? "" : "lost") + '">♥</span>').join("");
    $("#chargeBar").style.width = Math.round(h.charge * 100) + "%";
    $(".charge").classList.toggle("full", h.charge >= 1);
  },
  // sorot kartu jurus yang sedang diperagakan / baru dilakukan pemain
  demo(m) {
    document.querySelectorAll(".move").forEach((el) => el.classList.toggle("on", el.dataset.move === m));
    clearTimeout(demoTimer);
    demoTimer = setTimeout(() => document.querySelectorAll(".move.on").forEach((el) => el.classList.remove("on")), 1100);
  }
};
const game = PDK.Game(ui);

/* ---------------- papan skor (localStorage) ---------------- */
const today = () => new Date().toISOString().slice(0, 10);
function loadScores() { try { return JSON.parse(localStorage.getItem(SCORE_KEY)) || []; } catch (e) { return []; } }
function saveScores(list) { localStorage.setItem(SCORE_KEY, JSON.stringify(list.slice(-500))); }
const todayScores = () => loadScores().filter((s) => s.day === today());
function todayTop() { return todayScores().sort((a, b) => b.score - a.score).slice(0, 5); }
function renderBoard(ol) {
  const top = todayTop();
  ol.innerHTML = "";
  if (!top.length) { ol.innerHTML = '<li class="empty">Belum ada. Jadilah yang pertama!</li>'; return; }
  top.forEach((s) => {
    const li = document.createElement("li");
    if (s.id === lastEntryId && document.body.dataset.state === "over") li.className = "me";
    const n = document.createElement("span"); n.textContent = s.name;
    const b = document.createElement("b"); b.textContent = fmtInt(s.score);
    li.append(n, b); ol.append(li);
  });
}
function cleanName(raw) {
  const name = raw.replace(/\s+/g, " ").trim().slice(0, 14);
  const lower = name.toLowerCase(), compact = lower.replace(/[^a-z]/g, "");
  const bad = cfg.blockedWords.some((w) => lower.split(/[^a-z0-9]+/).includes(w) || (w.length >= 5 && compact.includes(w)));
  return !name || bad ? "Pendekar" : name;
}

/* ---------------- laporan data ronde ---------------- */
function renderReport(d) {
  const st = d.stat;
  $("#rPoints").textContent = camOk ? fmtInt(roundFrames * 33) : "—";
  $("#rPointsLbl").textContent = camOk ? "titik data dari " + fmtInt(roundFrames) + " frame" : "mode keyboard (tanpa kamera)";
  const att = st.att.kiri + st.att.kanan + st.att.tangkis, hit = st.hit.kiri + st.hit.kanan + st.hit.tangkis;
  $("#rAcc").textContent = att ? Math.round((hit / att) * 100) + "%" : "—";
  const avg = st.react.length ? st.react.reduce((a, b) => a + b, 0) / st.react.length : null;
  $("#rReact").textContent = avg == null ? "—" : avg.toLocaleString("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " dtk";

  const rows = [["kiri", "Pukul kiri"], ["kanan", "Pukul kanan"], ["tangkis", "Tangkis"], ["pamungkas", "Pamungkas"]];
  const max = Math.max(1, ...rows.map(([k]) => st.att[k]));
  $("#rBars").innerHTML = rows.map(([k, label]) =>
    `<div class="row"><span>${label}</span><div class="track"><i class="att" style="width:${(st.att[k] / max) * 100}%"></i>` +
    `<i class="hit" style="width:${(st.hit[k] / max) * 100}%"></i></div><b>${st.hit[k]}/${st.att[k]}</b></div>`).join("");

  // histogram skor hari ini + posisi pemain
  const all = todayScores().map((s) => s.score), mine = d.score;
  const bins = 8, maxS = Math.max(1, ...all), bi = (v) => Math.min(bins - 1, Math.floor((v / maxS) * bins));
  const counts = new Array(bins).fill(0);
  all.forEach((v) => counts[bi(v)]++);
  const cmax = Math.max(1, ...counts), bw = 240 / bins, base = 60;
  let svg = `<line x1="0" y1="${base}" x2="240" y2="${base}" class="axis"/>`;
  counts.forEach((c, i) => {
    const h = c ? Math.max(3, (c / cmax) * 44) : 0;
    svg += `<rect x="${i * bw + 2}" y="${base - h}" width="${bw - 4}" height="${h}" rx="2"${i === bi(mine) ? ' class="me"' : ""}/>`;
  });
  const mb = bi(mine), mh = Math.max(3, (counts[mb] / cmax) * 44);
  svg += `<text x="${mb * bw + bw / 2}" y="${base - mh - 4}" class="you">kamu</text>`;
  svg += `<text x="0" y="74" class="tick">0</text><text x="240" y="74" class="tick end">${fmtInt(maxS)}</text>`;
  $("#rHist").innerHTML = svg;
  const others = all.length - 1, lower = all.filter((v) => v < mine).length;
  $("#rRank").textContent = others <= 0
    ? "Ronde pertama hari ini. Kamu titik data pertama di grafik ini!"
    : "Skormu lebih tinggi dari " + Math.round((lower / others) * 100) + "% dari " + others + " ronde lain hari ini.";
}

function showOver(d) {
  const before = todayTop();
  const entry = { id: Date.now().toString(36), name: "Pendekar", score: d.score, kills: d.kills, combo: d.maxCombo, day: today(), t: new Date().toISOString() };
  lastEntryId = entry.id;
  const list = loadScores(); list.push(entry); saveScores(list);
  $("#overReason").textContent = d.reason === "nyawa" ? "Nyawa habis!" : d.reason === "hilang" ? "Pendekar meninggalkan arena" : "Waktu habis!";
  $("#overScore").textContent = fmtInt(d.score);
  $("#overStats").textContent = d.kills + " musuh dikalahkan · combo terbaik ×" + d.maxCombo;
  const best = before.length ? before[0].score : 0;
  $("#overBadge").textContent = d.score <= 0 ? "Coba lagi, pendekar!"
    : d.score > best ? "🏆 REKOR BARU HARI INI!"
    : before.length < 5 || d.score > before[before.length - 1].score ? "Masuk 5 besar hari ini!" : "";
  $("#nameInput").value = "";
  renderReport(d);
  renderBoard($("#boardOver"));
  overLock = performance.now() + 2500;      // cegah langsung main lagi karena tangan masih di atas
}
$("#nameForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const list = loadScores(), it = list.find((s) => s.id === lastEntryId);
  if (it) { it.name = cleanName($("#nameInput").value); saveScores(list); }
  $("#nameInput").blur();
  renderBoard($("#boardOver"));
  toast("Nama tersimpan ✓");
});

/* ---------------- tampilan data mentah (33 titik) ---------------- */
const LINKS = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [15, 17], [15, 19], [15, 21], [17, 19], [16, 18], [16, 20], [16, 22], [18, 20],
  [11, 23], [12, 24], [23, 24], [23, 25], [24, 26], [25, 27], [26, 28], [27, 29], [28, 30], [29, 31], [30, 32], [27, 31], [28, 32],
  [0, 1], [1, 2], [2, 3], [3, 7], [0, 4], [4, 5], [5, 6], [6, 8], [9, 10]];
/* Panel kamera: video asli (dicerminkan) + 33 titik di atasnya, supaya pengunjung tahu
   seberapa luas cakupan kamera dan bagian tubuh mana yang terbaca. */
function fitSensor(cv) {
  if (!video.videoWidth) return;
  const h = Math.round((cv.width * video.videoHeight) / video.videoWidth);
  if (cv.height !== h) cv.height = h;
}
function banner(c, w, h, text, color) {
  c.font = "700 15px Consolas, monospace"; c.textAlign = "center"; c.textBaseline = "middle";
  const tw = c.measureText(text).width + 20;
  c.fillStyle = "rgba(0,0,0,.7)"; c.fillRect((w - tw) / 2, h - 30, tw, 24);
  c.fillStyle = color; c.fillText(text, w / 2, h - 18);
}
function drawSensor(cv, data) {
  const c = cv.getContext("2d");
  fitSensor(cv);
  const w = cv.width, h = cv.height;
  c.clearRect(0, 0, w, h);
  if (!camOk) {
    c.font = "600 15px Consolas, monospace"; c.textAlign = "center"; c.textBaseline = "middle";
    c.fillStyle = "rgba(255,246,230,.5)"; c.fillText("kamera tidak aktif", w / 2, h / 2); return;
  }
  if (video.readyState >= 2) {
    c.save(); c.setTransform(-1, 0, 0, 1, w, 0);
    c.drawImage(video, 0, 0, w, h);
    c.restore();
    c.fillStyle = "rgba(0,0,0,.25)"; c.fillRect(0, 0, w, h);
  }
  if (!data) { banner(c, w, h, "tidak ada orang terbaca", "#ffe9b0"); return; }
  const X = (p) => (1 - p.x) * w, Y = (p) => p.y * h;
  const vis = (p) => (p.visibility == null ? 1 : p.visibility) >= cfg.detect.minVisibility && p.x >= -0.01 && p.x <= 1.01 && p.y >= -0.01 && p.y <= 1.01;
  c.strokeStyle = "rgba(159,255,201,.55)"; c.lineWidth = 2;
  LINKS.forEach(([a, b]) => {
    if (!vis(data[a]) || !vis(data[b])) return;
    c.beginPath(); c.moveTo(X(data[a]), Y(data[a])); c.lineTo(X(data[b]), Y(data[b])); c.stroke();
  });
  data.forEach((p, i) => {
    if (!vis(p)) return;                     // titik tebakan (ragu / di luar bingkai) tidak digambar
    const key = i === 15 || i === 16;
    c.fillStyle = key ? "#ffcf5a" : "#9fffc9";
    c.strokeStyle = "rgba(0,0,0,.6)"; c.lineWidth = 1;
    c.beginPath(); c.arc(X(p), Y(p), key ? 5 : 3.2, 0, Math.PI * 2); c.fill(); c.stroke();
  });
  drawRange(c, w, h);
  if (feat && feat.ok && feat.range !== "pas") {
    c.strokeStyle = "rgba(255,77,94,.85)"; c.lineWidth = 4; c.strokeRect(2, 2, w - 4, h - 4);
    banner(c, w, h, RANGE_MSG[feat.range], "#ff8a95");
  } else if (feat && feat.ok && !(feat.hands[0] && feat.hands[1])) {
    c.strokeStyle = "rgba(255,207,90,.85)"; c.lineWidth = 4; c.strokeRect(2, 2, w - 4, h - 4);
    banner(c, w, h, "tangan di luar kamera", "#ffe9b0");
  }
}
const RANGE_MSG = { dekat: "terlalu dekat · mundur selangkah", jauh: "terlalu jauh · maju selangkah" };
/* meter jarak di sisi kanan panel: atas = dekat, bawah = jauh, pita hijau = jarak pas */
function drawRange(c, w, h) {
  if (!feat || !feat.ok) return;
  const d = cfg.detect, lo = 0.05, hi = 0.32;
  const yOf = (v) => 10 + (1 - (Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo)) * (h - 50);
  const x = w - 16;
  c.fillStyle = "rgba(0,0,0,.55)"; c.fillRect(x - 6, 6, 12, h - 42);
  c.fillStyle = "rgba(255,77,94,.7)"; c.fillRect(x - 4, yOf(hi), 8, yOf(d.nearLimit) - yOf(hi));
  c.fillRect(x - 4, yOf(d.farLimit), 8, yOf(lo) - yOf(d.farLimit));
  c.fillStyle = "rgba(127,255,178,.8)"; c.fillRect(x - 4, yOf(d.nearLimit), 8, yOf(d.farLimit) - yOf(d.nearLimit));
  const y = yOf(feat.dist);
  c.fillStyle = "#fff"; c.strokeStyle = "#000"; c.lineWidth = 2;
  c.beginPath(); c.moveTo(x - 9, y); c.lineTo(x - 17, y - 6); c.lineTo(x - 17, y + 6); c.closePath(); c.fill(); c.stroke();
  c.font = "700 11px Consolas, monospace"; c.textAlign = "right"; c.textBaseline = "middle";
  c.fillStyle = "#fff"; c.fillText("dekat", x - 10, 12); c.fillText("jauh", x - 10, h - 42);
}
function detFps() { const n = detTimes.length; return n > 1 ? Math.round(((n - 1) * 1000) / (detTimes[n - 1] - detTimes[0])) : 0; }
function updateSensors(now) {
  const st = document.body.dataset.state;
  if (sensorDirty) {
    if (st === "idle") drawSensor($("#sensorIdle"), lm);
    else if (st === "play" || st === "countdown") drawSensor($("#sensorPlay"), lm);
    sensorDirty = false;
  }
  if (now - infoT < 250) return;
  infoT = now;
  const seen = feat ? feat.seen : 0;
  if (st === "idle") {
    $("#sensorInfo").textContent = !camOk ? "kamera tidak aktif · mode keyboard"
      : !lm ? "0/33 titik · " + detFps() + " fps"
      : seen + "/33 titik · " + detFps() + " fps" +
        (feat && feat.ok ? " · jarak " + feat.dist.toFixed(2) + " (" + feat.range + ") · tangan " +
          (feat.hands[0] ? "✓" : "✗") + "/" + (feat.hands[1] ? "✓" : "✗") : " · bahu belum terlihat");
  } else if (st === "play") {
    $("#sensorPlayInfo").textContent = !camOk ? "mode keyboard"
      : seen + "/33 titik · " + detFps() + " fps" + (feat && feat.ok ? " · jarak " + feat.range : "");
  }
}

/* ---------------- kamera & model ---------------- */
function setLoading(msg) { $("#loadingText").textContent = msg; }

async function initCamera() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error("Browser tidak mendukung kamera");
  const stream = await navigator.mediaDevices.getUserMedia({
    // 960×540 cukup (model memperkecil gambar ke 256 px) dan membuka peluang kamera berjalan 60 fps
    video: { width: { ideal: 960 }, height: { ideal: 540 }, frameRate: { ideal: 60 }, facingMode: "user" }, audio: false
  });
  const tr = stream.getVideoTracks()[0], st = tr && tr.getSettings ? tr.getSettings() : {};
  camInfo = (st.width || "?") + "×" + (st.height || "?") + " @" + Math.round(st.frameRate || 0) + " fps";
  video.srcObject = stream;
  await video.play();
}

let modelName = "-";
async function initModel() {
  const vision = await FilesetResolver.forVisionTasks(new URL("../vendor/tasks-vision/wasm", import.meta.url).href);
  const mc = cfg.model;
  let file = null;
  for (const f of mc.files) {
    const url = new URL("../models/" + f, import.meta.url).href;
    try { if ((await fetch(url, { method: "HEAD", cache: "no-store" })).ok) { file = url; modelName = f; break; } } catch (e) { /* coba berikutnya */ }
  }
  if (!file) throw new Error("Tidak ada berkas model di folder models/");
  setLoading("Memuat model pose " + modelName.replace("pose_landmarker_", "").replace(".task", "") + " (33 titik tubuh)…");
  const opts = (delegate) => ({
    baseOptions: { modelAssetPath: file, delegate },
    runningMode: "VIDEO", numPoses: 1,
    minPoseDetectionConfidence: mc.detection, minPosePresenceConfidence: mc.presence, minTrackingConfidence: mc.tracking
  });
  try { return await PoseLandmarker.createFromOptions(vision, opts("GPU")); }
  catch (e) { console.warn("GPU gagal, pakai CPU", e); return await PoseLandmarker.createFromOptions(vision, opts("CPU")); }
}

async function boot() {
  try {
    setLoading("Meminta izin kamera… (klik Izinkan bila diminta)");
    await initCamera();
    camOk = true;
  } catch (e) {
    console.warn(e);
    setLoading("Kamera tidak tersedia (" + (e.name || e.message) + "). Mode keyboard aktif.");
  }
  if (camOk) {
    try {
      setLoading("Memuat model pose (33 titik tubuh)…");
      landmarker = await initModel();
    } catch (e) {
      console.error(e);
      camOk = false;
      setLoading("Model gagal dimuat. Pastikan dibuka lewat jalankan.bat (bukan klik dua kali index.html).");
      await new Promise((r) => setTimeout(r, 2500));
    }
  } else {
    await new Promise((r) => setTimeout(r, 1800));
  }
  sensorDirty = true;
  ui.state("idle");
}

/* ---------------- loop ---------------- */
function resize() {
  DPR = Math.min(2, window.devicePixelRatio || 1);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
  canvas.style.width = W + "px"; canvas.style.height = H + "px";
  game.size(W, H);
}
function coverMap() {
  const vw = video.videoWidth || 1280, vh = video.videoHeight || 720;
  const s = Math.max(W / vw, H / vh), dw = vw * s, dh = vh * s;
  return { ox: (W - dw) / 2, oy: (H - dh) / 2, dw, dh };
}

/* ---------------- deteksi per frame kamera ----------------
   - requestVideoFrameCallback: deteksi berjalan begitu frame kamera tiba, tidak menunggu giliran
     gambar layar (hemat hingga ±16 ms).
   - Jurus dinilai dari titik MENTAH (tanpa penghalus) → tanpa jeda penghalus; getaran kecil titik
     mentah (±0,04 lebar bahu) jauh di bawah ambang aturan jurus. Avatar tetap memakai titik halus. */
const useRVFC = "requestVideoFrameCallback" in HTMLVideoElement.prototype;
let rvfcOn = false, pendingFired = [];
function onVideoFrame() {
  if (video.currentTime !== lastVideoTime) detectFrame(performance.now());
  video.requestVideoFrameCallback(onVideoFrame);
}
function detectFrame(now) {
  lastVideoTime = video.currentTime;
  const res = landmarker.detectForVideo(video, now);
  const raw = res.landmarks && res.landmarks[0];
  const map = coverMap();
  const fast = raw ? moves.features(raw, map) : null;
  lm = raw ? smoothLm(raw, now) : null;
  feat = lm ? moves.features(lm, map) : null;
  if (feat && fast && fast.ok) { feat.flags = fast.flags; feat.aim = fast.aim; feat.dbg = fast.dbg; }
  if (fast && fast.ok) lastPresent = now;
  moves.update(fast && fast.ok ? fast.flags : null, now)
    .forEach((m) => pendingFired.push({ m, aim: fast && fast.aim && fast.aim[m] != null ? fast.aim[m] : null }));
  if (game.state === "play") roundFrames++;
  detTimes.push(now); if (detTimes.length > 30) detTimes.shift();
  sensorDirty = true;
}

let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  let fired = [];

  if (camOk && landmarker && video.readyState >= 2) {
    if (useRVFC) { if (!rvfcOn) { rvfcOn = true; video.requestVideoFrameCallback(onVideoFrame); } }
    else if (video.currentTime !== lastVideoTime) detectFrame(now);
  }
  fired = pendingFired.splice(0).concat(keyQueue.splice(0).map((m) => ({ m, aim: null })));
  const present = !camOk || now - lastPresent < 600;

  // gestur mulai: tahan kedua tangan di atas
  const st = game.state;
  if ((st === "idle" || (st === "over" && now > overLock)) && camOk) {
    // permainan hanya bisa dimulai dari jarak yang pas, supaya pemain langsung berdiri di tempat yang benar
    const inRange = feat && feat.ok && feat.range === "pas";
    const held = inRange ? moves.upHeld(now) / cfg.detect.startHoldSeconds : 0;
    $("#startRing").style.setProperty("--p", Math.min(1, held).toFixed(3));
    if (held >= 1) game.start();
  }

  // pesan posisi
  if (camOk && (st === "play" || st === "idle" || st === "countdown")) {
    if (!feat) { if (st === "play") toast("Berdiri di depan kamera"); }
    else if (!feat.ok && feat.reason === "bahu") toast("Mundur sedikit, kedua bahu harus terlihat");
    else if (feat.ok && feat.range === "dekat") toast("Terlalu dekat: mundur selangkah");
    else if (feat.ok && feat.range === "jauh") toast("Terlalu jauh: maju selangkah");
  }

  game.step(dt, feat, fired, present);
  PDK.Room.draw(ctx, W, H, now, DPR);
  game.render(ctx, W, H, now);
  updateSensors(now);

  if (debug) {
    const f = feat && feat.ok ? feat : null;
    $("#debug").textContent = "fps layar≈" + Math.round(1 / Math.max(dt, 0.001)) + " · deteksi≈" + detFps() + "\nkamera: " + (camOk ? camInfo : "mati") + " · model: " + modelName + (useRVFC ? " · rVFC" : "") + "\n" +
      (f ? Object.entries(f.dbg).map(([k, v]) => k + ": " + v).join("\n") + "\n" +
        Object.entries(f.flags).map(([k, v]) => (v ? "■ " : "□ ") + k).join("\n") : "tidak ada pose");
  }
  requestAnimationFrame(loop);
}

/* ---------------- keyboard ---------------- */
document.addEventListener("keydown", (e) => {
  PDK.Sound.unlock();
  if (e.target.tagName === "INPUT") return;
  const k = e.key;
  if (k === "ArrowLeft") keyQueue.push("kiri");
  else if (k === "ArrowRight") keyQueue.push("kanan");
  else if (k === "ArrowDown") keyQueue.push("tangkis");
  else if (k === "ArrowUp") keyQueue.push("pamungkas");
  else if (k === "Enter" || k === " ") {
    if (game.state === "idle" || game.state === "over") { e.preventDefault(); game.start(); }
  } else if (k === "Escape") game.toIdle();
  else if (k === "d" || k === "D") { debug = !debug; $("#debug").hidden = !debug; }
  else if (k === "m" || k === "M") { PDK.Sound.set(!PDK.Sound.on); toast(PDK.Sound.on ? "Suara aktif" : "Suara mati"); }
  else if (k === "f" || k === "F") {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen().catch(() => {});
  }
});
document.addEventListener("pointerdown", () => PDK.Sound.unlock());
$("#btnMenu").addEventListener("click", (e) => { game.toIdle(); e.currentTarget.blur(); });

PDK.buildCards($("#moves"));
$("#startRing").innerHTML = PDK.staticFigure("pamungkas");
window.addEventListener("resize", resize);
resize();
ui.hud({ score: 0, hearts: cfg.game.hearts, combo: 0, time: cfg.game.seconds, charge: 0 });
renderBoard($("#boardIdle"));
requestAnimationFrame(loop);
boot();

window.PDK.debugState = () => ({ camOk, model: !!landmarker, state: game.state, feat });
