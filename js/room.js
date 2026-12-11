/* =========================================================
   PADEPOKAN PIKSEL · latar ruang padepokan
   Ruangan digambar sekali ke kanvas cadangan (ringan), lalu tiap frame
   hanya ditambah cahaya lampion yang berkedip dan debu yang melayang.
   ========================================================= */
window.PDK = window.PDK || {};

PDK.Room = (function () {
  let cache = null, key = "";
  const LANTERNS = [[0.075, 0.36], [0.925, 0.36]];
  const dust = Array.from({ length: 40 }, () => ({
    x: Math.random(), y: Math.random(), r: Math.random() * 1.6 + 0.4, s: Math.random() * 0.02 + 0.006, p: Math.random() * 6
  }));

  function banner(c, cx, top, w, h) {
    const x = cx - w / 2, teeth = 4;
    c.save();
    c.fillStyle = "#3b2112"; c.fillRect(x - w * 0.15, top - h * 0.015, w * 1.3, h * 0.03);
    c.beginPath(); c.moveTo(x, top); c.lineTo(x + w, top); c.lineTo(x + w, top + h);
    for (let i = 0; i < teeth; i++) { c.lineTo(x + w - (i + 0.5) * (w / teeth), top + h + w * 0.18); c.lineTo(x + w - (i + 1) * (w / teeth), top + h); }
    c.closePath();
    const g = c.createLinearGradient(x, 0, x + w, 0);
    g.addColorStop(0, "#420e0a"); g.addColorStop(0.5, "#741b13"); g.addColorStop(1, "#420e0a");
    c.fillStyle = g; c.fill();
    c.clip();
    // motif kawung sederhana
    c.strokeStyle = "rgba(255,207,90,.22)"; c.lineWidth = 1.2;
    const st = w / 2.2;
    for (let yy = top + st * 0.8; yy < top + h; yy += st) {
      for (let xx = x + st * 0.55; xx < x + w; xx += st) {
        for (let k = 0; k < 4; k++) {
          const a = (k * Math.PI) / 2;
          c.beginPath(); c.ellipse(xx + Math.cos(a) * st * 0.22, yy + Math.sin(a) * st * 0.22, st * 0.2, st * 0.11, a, 0, Math.PI * 2); c.stroke();
        }
      }
    }
    c.restore();
    c.strokeStyle = "rgba(255,207,90,.32)"; c.lineWidth = 1.5;
    c.strokeRect(x + 4, top + 6, w - 8, h - 12);
  }

  function build(W, H, DPR) {
    const cv = document.createElement("canvas");
    cv.width = Math.max(1, Math.round(W * DPR)); cv.height = Math.max(1, Math.round(H * DPR));
    const c = cv.getContext("2d");
    c.setTransform(DPR, 0, 0, DPR, 0, 0);
    const y0 = H * 0.66;

    // dinding kayu
    let g = c.createLinearGradient(0, 0, 0, y0);
    g.addColorStop(0, "#120806"); g.addColorStop(1, "#2a140b");
    c.fillStyle = g; c.fillRect(0, 0, W, y0);
    for (let i = 0; i <= 12; i++) {
      const x = (i * W) / 12;
      c.fillStyle = "rgba(0,0,0,.25)"; c.fillRect(x, 0, 3, y0);
      c.fillStyle = "rgba(255,190,120,.04)"; c.fillRect(x + 3, 0, 1, y0);
    }

    // jendela bulat dengan bulan
    const wx = W / 2, wy = H * 0.3, wr = H * 0.17;
    c.save();
    c.beginPath(); c.arc(wx, wy, wr, 0, Math.PI * 2); c.clip();
    g = c.createRadialGradient(wx, wy - wr * 0.3, 0, wx, wy, wr);
    g.addColorStop(0, "#2a3a5c"); g.addColorStop(1, "#0b1222");
    c.fillStyle = g; c.fillRect(wx - wr, wy - wr, wr * 2, wr * 2);
    c.fillStyle = "rgba(255,255,255,.7)";
    [[-0.5, -0.4], [-0.2, -0.65], [0.15, -0.1], [-0.6, 0.05], [0.6, 0.1]].forEach(([a, b]) => c.fillRect(wx + a * wr, wy + b * wr, 1.5, 1.5));
    c.shadowColor = "#f6ead0"; c.shadowBlur = 30; c.fillStyle = "#f3e6c4";
    c.beginPath(); c.arc(wx + wr * 0.38, wy - wr * 0.32, wr * 0.2, 0, Math.PI * 2); c.fill();
    c.shadowBlur = 0;
    c.fillStyle = "#070b14";
    c.beginPath(); c.moveTo(wx - wr, wy + wr * 0.45);
    c.quadraticCurveTo(wx - wr * 0.5, wy + wr * 0.1, wx - wr * 0.1, wy + wr * 0.4);
    c.quadraticCurveTo(wx + wr * 0.4, wy + wr * 0.15, wx + wr, wy + wr * 0.35);
    c.lineTo(wx + wr, wy + wr); c.lineTo(wx - wr, wy + wr); c.closePath(); c.fill();
    c.strokeStyle = "#2a160b"; c.lineWidth = wr * 0.05;
    [-0.34, 0.34].forEach((o) => {
      c.beginPath(); c.moveTo(wx + o * wr, wy - wr); c.lineTo(wx + o * wr, wy + wr); c.stroke();
      c.beginPath(); c.moveTo(wx - wr, wy + o * wr); c.lineTo(wx + wr, wy + o * wr); c.stroke();
    });
    c.restore();
    c.lineWidth = wr * 0.12; c.strokeStyle = "#3b2112";
    c.beginPath(); c.arc(wx, wy, wr, 0, Math.PI * 2); c.stroke();
    c.lineWidth = 2; c.strokeStyle = "rgba(255,207,90,.3)";
    c.beginPath(); c.arc(wx, wy, wr * 0.94, 0, Math.PI * 2); c.stroke();

    // balok atap
    g = c.createLinearGradient(0, H * 0.07, 0, H * 0.13);
    g.addColorStop(0, "#3a1f10"); g.addColorStop(1, "#1c0e07");
    c.fillStyle = g; c.fillRect(0, H * 0.07, W, H * 0.06);
    c.fillStyle = "rgba(255,207,90,.14)"; c.fillRect(0, H * 0.13, W, 2);

    // kain panji kiri & kanan
    [W * 0.2, W * 0.8].forEach((bx) => banner(c, bx, H * 0.15, Math.max(40, W * 0.065), H * 0.34));

    // lampion (badan; cahayanya digambar per frame)
    LANTERNS.forEach(([lx, ly]) => {
      const x = lx * W, y = ly * H, rx = Math.max(14, W * 0.022), ry = H * 0.045;
      c.strokeStyle = "#2a160b"; c.lineWidth = 2;
      c.beginPath(); c.moveTo(x, H * 0.13); c.lineTo(x, y - ry); c.stroke();
      g = c.createRadialGradient(x, y, 0, x, y, ry * 1.1);
      g.addColorStop(0, "#ffd890"); g.addColorStop(0.6, "#e0682a"); g.addColorStop(1, "#7a2410");
      c.fillStyle = g; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); c.fill();
      c.strokeStyle = "rgba(60,20,8,.6)"; c.lineWidth = 1;
      [-0.5, 0, 0.5].forEach((o) => { c.beginPath(); c.ellipse(x, y, rx * Math.abs(o) + 0.5, ry, 0, 0, Math.PI * 2); c.stroke(); });
      c.fillStyle = "#2a160b";
      c.fillRect(x - rx * 0.6, y - ry - 4, rx * 1.2, 6); c.fillRect(x - rx * 0.6, y + ry - 2, rx * 1.2, 6);
    });

    // pagar kayu & lantai papan berperspektif
    c.fillStyle = "#1a0d07"; c.fillRect(0, y0 - H * 0.06, W, H * 0.012);
    g = c.createLinearGradient(0, y0, 0, H);
    g.addColorStop(0, "#2e180c"); g.addColorStop(1, "#0e0704");
    c.fillStyle = g; c.fillRect(0, y0, W, H - y0);
    const vpY = H * 0.2;
    c.strokeStyle = "rgba(0,0,0,.35)"; c.lineWidth = 1.5;
    for (let i = -10; i <= 10; i++) {
      const xb = W / 2 + (i * W) / 9, t = (y0 - vpY) / (H - vpY);
      c.beginPath(); c.moveTo(W / 2 + (xb - W / 2) * t, y0); c.lineTo(xb, H); c.stroke();
    }
    c.strokeStyle = "rgba(255,190,120,.05)";
    for (let k = 1; k < 9; k++) {
      const y = y0 + (H - y0) * Math.pow(k / 9, 1.6);
      c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke();
    }
    c.fillStyle = "#0d0604"; c.fillRect(0, y0 - 2, W, 6);

    // gelanggang (tikar arena) tempat pendekar berdiri
    c.save();
    c.translate(W / 2, H * 0.905);
    c.fillStyle = "rgba(150,30,20,.32)"; c.strokeStyle = "rgba(255,207,90,.35)"; c.lineWidth = 2;
    c.beginPath(); c.ellipse(0, 0, W * 0.26, H * 0.065, 0, 0, Math.PI * 2); c.fill(); c.stroke();
    c.strokeStyle = "rgba(255,207,90,.15)";
    c.beginPath(); c.ellipse(0, 0, W * 0.2, H * 0.045, 0, 0, Math.PI * 2); c.stroke();
    c.restore();

    // cahaya hangat di tengah ruangan
    g = c.createRadialGradient(W / 2, H * 0.55, 0, W / 2, H * 0.55, Math.max(W, H) * 0.6);
    g.addColorStop(0, "rgba(255,160,70,.12)"); g.addColorStop(1, "rgba(255,160,70,0)");
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    return cv;
  }

  function draw(ctx, W, H, now, DPR) {
    const k = W + "x" + H + "x" + DPR;
    if (k !== key) { cache = build(W, H, DPR); key = k; }
    ctx.drawImage(cache, 0, 0, W, H);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    LANTERNS.forEach(([lx, ly], i) => {
      const f = 0.85 + 0.15 * Math.sin(now / 170 + i * 2) * Math.sin(now / 53 + i);
      const x = lx * W, y = ly * H, r = H * 0.32 * f;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, "rgba(255,170,70," + (0.32 * f).toFixed(3) + ")"); g.addColorStop(1, "rgba(255,120,40,0)");
      ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    });
    ctx.fillStyle = "rgb(255,210,150)";
    const t = now / 1000;
    dust.forEach((d) => {
      const y = (((d.y - t * d.s) % 1) + 1) % 1, x = d.x + Math.sin(t * 0.5 + d.p) * 0.01;
      ctx.globalAlpha = 0.12 + 0.12 * Math.sin(t * 1.4 + d.p);
      ctx.beginPath(); ctx.arc(x * W, y * H * 0.85, d.r, 0, Math.PI * 2); ctx.fill();
    });
    ctx.restore();
  }

  return { draw };
})();
