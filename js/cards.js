/* =========================================================
   PADEPOKAN PIKSEL · ilustrasi jurus beranimasi (SVG + SMIL)
   Pose diambil dari PDK.posePreset yang sama dengan avatar di layar,
   jadi gambar kartu persis sama dengan gerakan yang dikenali game.
   ========================================================= */
window.PDK = window.PDK || {};

(function () {
  const O = { x: 70, y: 36, s: 20 };        // titik tengah bahu & skala (viewBox 140×104)
  const P = (r) => [O.x + r[0] * O.s, O.y + r[1] * O.s];
  const f = (v) => v.toFixed(1);
  const pt = (p) => f(p[0]) + " " + f(p[1]);
  const DUR = 2.6;
  const KT = [0, 0.36, 0.44, 0.68, 0.8, 1];  // siaga → jurus → tahan → siaga

  function body() {
    const g = PDK.posePreset(null);
    const LS = P(g.LS), RS = P(g.RS), LH = P(g.LH), RH = P(g.RH), N = P(g.N);
    const floor = O.y + 3.15 * O.s, fL = [O.x - 0.95 * O.s, floor], fR = [O.x + 0.95 * O.s, floor];
    const kL = PDK.knee(LH, fL, O.s, -1), kR = PDK.knee(RH, fR, O.s, 1);
    const legs = `M${pt(LH)}L${pt(kL)}L${pt(fL)}L${pt([fL[0] - 6, floor])}M${pt(RH)}L${pt(kR)}L${pt(fR)}L${pt([fR[0] + 6, floor])}`;
    const w = 2;
    const torso = `M${pt([LS[0] - w, LS[1]])}L${pt([RS[0] + w, RS[1]])}L${pt([RH[0] + 1.2, RH[1]])}L${pt([LH[0] - 1.2, LH[1]])}Z`;
    const mid = [(LS[0] + RS[0]) / 2, LS[1]];
    const sY = LS[1] + (LH[1] - LS[1]) * 0.82;
    const hc = [N[0], N[1] - 1], hr = 6.8;
    return `
      <ellipse cx="${O.x}" cy="${f(floor + 1.5)}" rx="30" ry="3.5" class="shadow"/>
      <path class="rim" d="${legs}"/><path class="limb leg" d="${legs}"/>
      <path class="torso" d="${torso}"/>
      <path class="skin" d="M${pt([mid[0] - 2.6, mid[1]])}L${pt([mid[0] + 2.6, mid[1]])}L${pt([mid[0], mid[1] + 6.4])}Z"/>
      <rect class="sash" x="${f(LH[0] - 2.5)}" y="${f(sY - 2.2)}" width="${f(RH[0] - LH[0] + 5)}" height="4.4"/>
      <path class="sash-tail" d="M${pt([RH[0] + 1, sY])}q4 7 3 14M${pt([RH[0] + 1, sY])}q6 6 6 11"/>
      <line class="neck" x1="${f(mid[0])}" y1="${f(mid[1])}" x2="${f(hc[0])}" y2="${f(hc[1])}"/>
      <circle class="head" cx="${f(hc[0])}" cy="${f(hc[1])}" r="${hr}"/>
      <path class="hair" d="M${pt([hc[0] - hr * 0.98, hc[1] - hr * 0.3])}A${hr} ${hr} 0 0 1 ${pt([hc[0] + hr * 0.98, hc[1] - hr * 0.3])}Z"/>
      <rect class="udeng" x="${f(hc[0] - hr)}" y="${f(hc[1] - hr * 0.62)}" width="${f(hr * 2)}" height="${f(hr * 0.42)}"/>
      <path class="udeng-tail" d="M${pt([hc[0] + hr * 0.9, hc[1] - hr * 0.42])}q6 -2 10 3M${pt([hc[0] + hr * 0.9, hc[1] - hr * 0.42])}q7 0 9 6"/>
      <circle class="eye" cx="${f(hc[0] - 2.4)}" cy="${f(hc[1] + 0.8)}" r="0.9"/><circle class="eye" cx="${f(hc[0] + 2.4)}" cy="${f(hc[1] + 0.8)}" r="0.9"/>`;
  }

  const anim = (attr, vals, kt) =>
    `<animate attributeName="${attr}" values="${vals.join(";")}" keyTimes="${(kt || KT).join(";")}" dur="${DUR}s" repeatCount="indefinite"/>`;

  function arm(side, poses) {
    const ds = poses.map((p) => `M${pt(P(p[side + "S"]))}L${pt(P(p[side + "E"]))}L${pt(P(p[side + "W"]))}`);
    const ws = poses.map((p) => P(p[side + "W"]));
    const still = ds.every((d) => d === ds[0]);
    const a = (attr, vals) => (still ? "" : anim(attr, vals));
    return `<path class="rim" d="${ds[0]}">${a("d", ds)}</path><path class="limb" d="${ds[0]}">${a("d", ds)}</path>` +
      `<circle class="fist" r="3.4" cx="${f(ws[0][0])}" cy="${f(ws[0][1])}">${a("cx", ws.map((w) => f(w[0])))}${a("cy", ws.map((w) => f(w[1])))}</circle>`;
  }

  const seq = (m, aim) => { const g = PDK.posePreset(null), x = PDK.posePreset(m, aim); return [g, g, x, x, g, g]; };
  const ring = (x, y, color, r) =>
    `<circle cx="${f(x)}" cy="${f(y)}" r="0" fill="none" stroke="${color}" stroke-width="2.5">` +
    anim("r", [0, 0, 0, r, r], [0, 0.43, 0.44, 0.66, 1]) + anim("opacity", [0, 0, 1, 0, 0], [0, 0.43, 0.44, 0.66, 1]) + `</circle>`;

  // musuh 👹 yang datang menuju titik kena, lalu hilang saat dipukul
  function foe(x, y, dx, dy) {
    return `<g>` +
      `<animateTransform attributeName="transform" type="translate" values="${f(dx)} ${f(dy)};0 0;0 0" keyTimes="0;0.42;1" dur="${DUR}s" repeatCount="indefinite"/>` +
      anim("opacity", [1, 1, 0, 0], [0, 0.44, 0.5, 1]) +
      `<circle cx="${f(x)}" cy="${f(y)}" r="7.5" class="foe"/><text x="${f(x)}" y="${f(y + 0.5)}" class="emoji">👹</text></g>`;
  }

  function figure(m, aim) {
    const poses = seq(m, aim);
    const pz = PDK.posePreset(m, aim);
    let extra = "";
    if (m === "kiri" || m === "kanan") {
      const side = m === "kiri" ? "L" : "R", s = m === "kiri" ? -1 : 1;
      const a = ((aim || 0) * Math.PI) / 180, ux = s * Math.cos(a), uy = -Math.sin(a);
      const fist = P(pz[side + "W"]), fx = fist[0] + ux * 8, fy = fist[1] + uy * 8;
      extra = foe(fx, fy, ux * 46, uy * 46) + ring(fist[0], fist[1], "#ffcf5a", 13) +
        `<line x1="${f(fx + ux * 12)}" y1="${f(fy + uy * 12)}" x2="${f(fx + ux * 30)}" y2="${f(fy + uy * 30)}" class="lane"/>`;
    } else if (m === "tangkis") {
      const tip = [81, 21];
      extra = `<g><animateTransform attributeName="transform" type="translate" values="55 0;0 0;0 0" keyTimes="0;0.42;1" dur="${DUR}s" repeatCount="indefinite"/>` +
        anim("opacity", [1, 1, 0, 0], [0, 0.44, 0.48, 1]) +
        `<line x1="${tip[0]}" y1="${tip[1]}" x2="${tip[0] + 24}" y2="${tip[1]}" class="arrow"/><path d="M${tip[0] - 3} ${tip[1]}l5 -3v6z" class="arrow-head"/></g>` +
        ring(76, 21, "#7cd4ff", 14);
    } else if (m === "pamungkas") {
      extra = `<rect x="8" y="22" width="6" height="60" rx="3" class="bar-bg"/>` +
        `<rect x="8" y="82" width="6" height="0" rx="3" class="bar-fill">${anim("y", [82, 22, 22, 82, 82], [0, 0.36, 0.5, 0.52, 1])}${anim("height", [0, 60, 60, 0, 0], [0, 0.36, 0.5, 0.52, 1])}</rect>` +
        ring(70, 40, "#ffd27a", 58);
    }
    return `<svg viewBox="0 0 140 104" aria-hidden="true">${extra}${body()}${arm("L", poses)}${arm("R", poses)}</svg>`;
  }

  PDK.staticFigure = function (m) {
    const p = PDK.posePreset(m);
    const poses = [p, p, p, p, p, p];
    return `<svg viewBox="22 -4 96 110" aria-hidden="true">${body()}${arm("L", poses)}${arm("R", poses)}</svg>`;
  };

  const CARDS = [
    ["kiri", 0, "Pukul kiri", "Luruskan lengan ke arah 👹 yang datang dari kiri."],
    ["kanan", 35, "Pukul kanan", "Musuh datang serong dari atas? Arahkan pukulan ke sana."],
    ["tangkis", 0, "Tangkis", "Angkat kedua lengan menutupi wajah saat panah datang (boleh menyilang)."],
    ["pamungkas", 0, "Pamungkas", "Bar penuh? Angkat kedua tangan tinggi-tinggi, semua musuh kalah."]
  ];

  PDK.buildCards = function (el) {
    el.innerHTML = CARDS.map(([m, aim, title, text]) =>
      `<div class="move" data-move="${m}">${figure(m, aim)}<div><b>${title}</b><span>${text}</span></div></div>`).join("");
  };
})();
