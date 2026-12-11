/* =========================================================
   PADEPOKAN PIKSEL · konfigurasi
   Semua ambang deteksi jurus dan tingkat kesulitan ada di sini.
   Ubah, simpan, lalu muat ulang halaman (F5).
   ========================================================= */
window.PDK = window.PDK || {};

PDK.config = {
  game: {
    seconds: 60,          // lama satu ronde
    hearts: 3,            // nyawa
    ultimateCharge: 8,    // jumlah musuh dikalahkan untuk mengisi jurus pamungkas
    zone: 3.0,            // jangkauan serang = zone × lebar bahu
    contact: 0.7,         // musuh "mengenai" pemain bila jaraknya < contact × lebar bahu
    lateGrace: 0.2,       // detik: musuh tertahan di depan pemain sebelum melukai, menutup jeda kamera
                          // (kamera + deteksi selalu terlambat ±0,1 detik dari gerakan sebenarnya)
    aimTolerance: 35,     // pukulan kena bila arah lengan beda ≤ sekian derajat dari arah musuh
    overSeconds: 20,      // layar skor kembali ke layar awal setelah sekian detik
    lostSeconds: 6        // ronde berhenti bila pemain hilang dari kamera selama ini
  },

  difficulty: {
    spawnStart: 2.0,      // jeda munculnya musuh di awal ronde (detik)
    spawnEnd: 0.8,        // jeda di akhir ronde
    speedStart: 0.20,     // kecepatan musuh (lebar layar per detik) di awal
    speedEnd: 0.42,       // kecepatan di akhir
    arrowAfter: 8,        // panah mulai muncul setelah detik ke-
    arrowChance: 0.3,
    giantAfter: 25,       // raksasa (2× pukul) mulai muncul setelah detik ke-
    giantChance: 0.2,
    // Arah datang musuh (derajat; 0 = lurus mendatar, + = serong dari atas, − = dari bawah).
    // Sebelum detik angleAfter semua musuh datang lurus agar pemain bisa beradaptasi.
    angleAfter: 10,
    // hanya mendatar & serong dari atas (dari bawah terlalu sulit ditangkis/dipukul di depan kamera)
    punchAngles: [0, 0, 30, 50],
    arrowAngles: [0, 30, 55],
    giantAngles: [0, 20]
  },

  // Penghalusan titik tubuh (One Euro filter): kecil saat diam (tidak bergetar),
  // responsif saat bergerak cepat (pukulan tetap terasa instan).
  // Uji sintetis (getaran ±0,4% lebar frame): getaran turun ±70%, jeda pukulan +±15 ms.
  // Lengan & tangan (titik 13–22) bergerak paling cepat → penghalusnya lebih longgar (arms)
  // dan avatar mengejar posisi lengan lebih cepat (renderArms).
  smoothing: { minCutoff: 1.0, beta: 4, dCutoff: 1, render: 22,
               arms: { minCutoff: 2.0, beta: 14 }, renderArms: 60 },

  /* Model pose: dicoba berurutan, yang pertama ada di folder models/ dipakai.
     "full" lebih akurat (terutama lengan cepat & kaki), "lite" lebih ringan.
     Ambang keyakinan lebih rendah = pelacakan tidak mudah lepas. */
  model: {
    files: ["pose_landmarker_full.task", "pose_landmarker_lite.task"],
    detection: 0.4, presence: 0.4, tracking: 0.4
  },

  /* Ambang deteksi. Satuan jarak = lebar bahu pemain (sw),
     jadi tetap berlaku untuk pemain dekat/jauh dari kamera. */
  detect: {
    minVisibility: 0.6,   // keyakinan minimum titik tubuh dari MediaPipe (di bawah ini dianggap tebakan)
    punchLen: 1.1,        // pukulan: jarak bahu→pergelangan minimal punchLen×sw
    punchMinOut: 0.3,     // pukulan: pergelangan minimal sejauh ini ke samping (bukan lurus ke atas)
    punchMaxUp: 70,       // pukulan: arah lengan paling tinggi (derajat di atas mendatar)
    punchMaxDown: 40,     // pukulan: arah lengan paling rendah (derajat di bawah mendatar)
    punchElbowDeg: 125,   // pukulan: sudut siku minimal (lengan hampir lurus)
    blockCross: 0.15,     // tangkis: lengan harus menyilang minimal sejauh ini
    blockGap: 1.2,        // tangkis: jarak kedua pergelangan < blockGap×sw
    blockMargin: 0.3,     // tangkis: pergelangan berada di depan badan (± margin)
    // Batas jarak pemain = lebar bahu ÷ lebar bingkai kamera (lihat "jarak" di panel kamera / debug D).
    // Perkiraan webcam laptop: 0,26 ≈ 1 m · 0,17 ≈ 1,5 m · 0,13 ≈ 2 m · 0,10 ≈ 2,5 m · 0,09 ≈ 3 m.
    // Bila di lokasi pameran tracking mulai kacau pada jarak tertentu, catat angkanya lalu ubah batas ini.
    nearLimit: 0.24,      // lebih besar dari ini = terlalu dekat (tangan di atas kepala keluar bingkai)
    farLimit: 0.10,       // lebih kecil dari ini = terlalu jauh (tubuh terlalu kecil, titik tangan kacau)
    blockElbowUp: 0.6,   // tangkis: siku terangkat, paling rendah sekian lebar bahu di bawah garis bahu
    blockElbowOut: 0.45,  // tangkis: siku tetap di depan badan (pukulan membuat siku jauh ke samping)
    upAboveNose: 0.3,     // pamungkas: kedua pergelangan di atas hidung sejauh ini
    onFrames: 2,          // jurus harus terdeteksi sekian frame berturut-turut
    offFrames: 3,         // lalu harus lepas sekian frame sebelum bisa dipakai lagi
    startHoldSeconds: 0.8 // tahan kedua tangan di atas untuk mulai
  },

  // Nama di papan skor yang mengandung kata ini diganti "Pendekar".
  blockedWords: ["anjing", "bangsat", "kontol", "memek", "ngentot", "babi", "goblok",
                 "tolol", "jancok", "asu", "bego", "fuck", "shit", "bitch"]
};
