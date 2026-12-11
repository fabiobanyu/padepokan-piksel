/* =========================================================
   PADEPOKAN PIKSEL · pengenal jurus (aturan geometri, tanpa training)

   Input  : 33 titik tubuh dari MediaPipe Pose (koordinat 0..1)
   Proses : ubah ke koordinat layar (dicerminkan), lalu cek aturan:
     - pukul kiri/kanan : lengan hampir lurus & menjauh dari bahu ke samping;
                          arahnya (sudut elevasi) ikut dikirim untuk dicocokkan
                          dengan arah datang musuh
     - tangkis          : kedua lengan diangkat menutupi wajah/dada, siku terangkat
                          (boleh menyilang, boleh tidak; tahan terhadap tangan yang saling menutupi)
     - pamungkas        : kedua pergelangan di atas kepala
   Output : jurus yang "baru saja" dilakukan (deteksi tepi naik + debounce)
   ========================================================= */
window.PDK = window.PDK || {};

PDK.createMoves = function (c) {
  // indeks titik MediaPipe Pose
  const IDX = { N: 0, LS: 11, RS: 12, LE: 13, RE: 14, LW: 15, RW: 16, LH: 23, RH: 24, LK: 25, RK: 26, LA: 27, RA: 28 };
  const NAMES = ["kiri", "kanan", "tangkis", "pamungkas"];
  const st = {};
  NAMES.forEach((n) => (st[n] = { on: 0, off: 99, armed: true }));
  let upSince = 0;

  function angle(a, b, d) {
    const x1 = a.X - b.X, y1 = a.Y - b.Y, x2 = d.X - b.X, y2 = d.Y - b.Y;
    const den = Math.hypot(x1, y1) * Math.hypot(x2, y2) || 1;
    return (Math.acos(Math.max(-1, Math.min(1, (x1 * x2 + y1 * y2) / den))) * 180) / Math.PI;
  }

  /* map = { ox, oy, dw, dh }: posisi bingkai kamera di layar (object-fit: cover).
     X dicerminkan: tangan kiri pemain tampil di sisi kiri layar, seperti cermin. */
  function features(lm, map) {
    const p = {};
    let seen = 0;
    // titik di luar bingkai kamera = tebakan model, bukan pengamatan → keyakinannya dianggap 0
    const toP = (i) => {
      const l = lm[i], out = l.x < -0.01 || l.x > 1.01 || l.y < -0.01 || l.y > 1.01;
      return { X: map.ox + (1 - l.x) * map.dw, Y: map.oy + l.y * map.dh, v: out ? 0 : l.visibility == null ? 1 : l.visibility };
    };
    for (const [k, i] of Object.entries(IDX)) p[k] = toP(i);
    /* Kepalan = rata-rata pergelangan + titik telapak (kelingking, telunjuk, jempol) yang terlihat,
       diberi bobot keyakinannya. Saat pergelangan buram karena gerak cepat, titik telapak sering
       masih terbaca → posisi tangan lebih stabil dan tidak mudah hilang. */
    [["LW", [15, 17, 19, 21]], ["RW", [16, 18, 20, 22]]].forEach(([k, ids]) => {
      let sx = 0, sy = 0, sv = 0, vmax = 0;
      ids.forEach((i) => {
        const q = toP(i);
        vmax = Math.max(vmax, q.v);
        if (q.v < c.minVisibility * 0.6) return;
        sx += q.X * q.v; sy += q.Y * q.v; sv += q.v;
      });
      if (sv > 0) p[k] = { X: sx / sv, Y: sy / sv, v: vmax };
    });
    for (const l of lm) if ((l.visibility == null ? 1 : l.visibility) >= c.minVisibility) seen++;
    if (p.LS.v < c.minVisibility || p.RS.v < c.minVisibility) return { ok: false, reason: "bahu", p, seen };
    const sw = Math.hypot(p.LS.X - p.RS.X, p.LS.Y - p.RS.Y);
    if (sw < 20) return { ok: false, reason: "miring", p, seen };
    /* JARAK pemain dari kamera, diukur dari lebar bahu dibanding lebar bingkai kamera (0..1).
       Makin jauh orangnya, makin kecil bahunya di gambar. Webcam laptop: ±0,26 di 1 m, ±0,13 di 2 m. */
    const dist = Math.hypot(lm[11].x - lm[12].x, (lm[11].y - lm[12].y) * (map.dh / map.dw));
    const range = dist > c.nearLimit ? "dekat" : dist < c.farLimit ? "jauh" : "pas";

    const visW = (w) => w.v >= c.minVisibility;
    const shY = (p.LS.Y + p.RS.Y) / 2;
    const leftX = Math.min(p.LS.X, p.RS.X), rightX = Math.max(p.LS.X, p.RS.X);
    const dbg = { sw: Math.round(sw), sikuKiri: "-", sikuKanan: "-" };
    const aim = { kiri: null, kanan: null }, best = { kiri: 0, kanan: 0 };
    let kiri = false, kanan = false;

    [["Kiri", p.LS, p.LE, p.LW], ["Kanan", p.RS, p.RE, p.RW]].forEach(([nm, S, E, Wr]) => {
      if (!visW(Wr)) return;
      const elbow = angle(S, E, Wr);
      const vx = Wr.X - S.X, vy = S.Y - Wr.Y;                 // vy positif = ke atas
      const len = Math.hypot(vx, vy) / sw;
      const elev = (Math.atan2(vy, Math.abs(vx)) * 180) / Math.PI;
      dbg["siku" + nm] = Math.round(elbow);
      dbg["arah" + nm] = Math.round(elev);
      const ok = elbow >= c.punchElbowDeg && len >= c.punchLen && Math.abs(vx) / sw >= c.punchMinOut &&
        elev <= c.punchMaxUp && elev >= -c.punchMaxDown;
      if (!ok) return;
      const side = vx < 0 ? "kiri" : "kanan";
      if (side === "kiri") kiri = true; else kanan = true;
      if (len > best[side]) { best[side] = len; aim[side] = elev; }
    });

    /* TANGKIS. Saat lengan dirapatkan/menyilang, kedua tangan saling menutupi: keyakinan titik
       pergelangan turun dan label kiri-kanan bisa tertukar. Karena itu:
       - ambang keyakinan untuk tangkis dibuat lebih longgar (visLo);
       - kedua pergelangan diperlakukan tanpa urutan (tertukar kiri-kanan tidak masalah);
       - pembeda dari sikap siaga adalah SIKU YANG TERANGKAT di depan badan (siku jarang tertutup),
         jadi lengan tidak wajib menyilang;
       - bila kedua pergelangan hilang tertutup, siku terangkat di depan badan saja sudah cukup. */
    const visLo = (q) => q.v >= c.minVisibility * 0.6;
    const inFront = (q, mm) => q.X > leftX - mm && q.X < rightX + mm;
    const elbowsUp = visLo(p.LE) && visLo(p.RE) && [p.LE, p.RE].every((e) =>
      e.Y < shY + c.blockElbowUp * sw && e.Y > shY - 0.3 * sw && inFront(e, c.blockElbowOut * sw));
    /* PAMUNGKAS vs TANGKIS dipisah tegas oleh tinggi pergelangan: di atas (hidung − upAboveNose)
       = wilayah pamungkas, di bawahnya = wilayah tangkis. Dulu pamungkas memakai ambang keyakinan
       ketat; saat pemain jauh, keyakinan pergelangan turun → pamungkas gagal dan kedua tangan yang
       rapat di atas kepala malah terbaca sebagai tangkis. Sekarang keduanya memakai ambang longgar. */
    const topY = p.N.Y - c.upAboveNose * sw;
    let tangkis = false, pamungkas = false;
    if (visLo(p.LW) && visLo(p.RW)) pamungkas = [p.LW, p.RW].every((w) => w.Y < topY);
    if (!pamungkas && visLo(p.LW) && visLo(p.RW)) {
      const gap = Math.hypot(p.LW.X - p.RW.X, p.LW.Y - p.RW.Y) / sw;
      const m = c.blockMargin * sw;
      const front = [p.LW, p.RW].every((w) => inFront(w, m));
      const height = [p.LW, p.RW].every((w) => w.Y < shY + 0.6 * sw && w.Y >= topY);
      const cross = (p.LW.X - p.RW.X) / sw;     // > 0 bila menyilang (di layar cermin)
      tangkis = front && height && gap < c.blockGap && (cross >= c.blockCross || elbowsUp);
      dbg.silang = cross.toFixed(2);
    } else if (elbowsUp && !pamungkas && !(visLo(p.LW) && visLo(p.RW))) {
      tangkis = true;
    }
    dbg.sikuNaik = elbowsUp ? "ya" : "tidak";
    if (pamungkas) tangkis = false;
    if (tangkis || pamungkas) { kiri = false; kanan = false; }

    dbg.jarak = dist.toFixed(3) + " (" + range + ")";
    return { ok: true, p, sw, seen, aim, dist, range, hands: [visW(p.LW), visW(p.RW)], flags: { kiri, kanan, tangkis, pamungkas }, dbg };
  }

  /* kembalikan jurus yang baru terpicu pada frame ini */
  function update(flags, now) {
    const fired = [];
    NAMES.forEach((n) => {
      const s = st[n];
      if (flags && flags[n]) {
        s.on++; s.off = 0;
        // tangkis cukup 1 frame: posisi tumpang tindih sering hanya terbaca sesaat
        if (s.armed && s.on >= (n === "tangkis" ? 1 : c.onFrames)) { fired.push(n); s.armed = false; }
      } else {
        s.off++; s.on = 0;
        if (s.off >= c.offFrames) s.armed = true;
      }
    });
    if (flags && flags.pamungkas) { if (!upSince) upSince = now; }
    else upSince = 0;
    return fired;
  }

  /* lama (detik) kedua tangan ditahan di atas: dipakai untuk gestur mulai */
  function upHeld(now) { return upSince ? (now - upSince) / 1000 : 0; }

  return { features, update, upHeld };
};

/* One Euro filter (Casiez dkk., 2012): penghalus sinyal adaptif.
   Saat titik diam → cutoff rendah → getaran hilang. Saat bergerak cepat → cutoff naik → tanpa jeda. */
PDK.OneEuro = function (minCutoff, beta, dCutoff) {
  let x = null, dx = 0, last = 0;
  const alpha = (cut, dt) => 1 / (1 + 1 / (2 * Math.PI * cut * dt));
  return {
    filter(v, t) {
      if (x === null) { x = v; last = t; return v; }
      const dt = Math.max(1e-3, (t - last) / 1000);
      last = t;
      dx += alpha(dCutoff, dt) * ((v - x) / dt - dx);
      x += alpha(minCutoff + beta * Math.abs(dx), dt) * (v - x);
      return x;
    },
    reset() { x = null; dx = 0; }
  };
};
