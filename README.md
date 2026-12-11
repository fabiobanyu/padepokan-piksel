# 👊 PADEPOKAN PIKSEL: Silat di Depan Kamera

Game interaktif untuk pameran yang memadukan **silat** dan **sains data**.
Kamera laptop membaca tubuh pengunjung sebagai **33 titik koordinat**. Sudut dan jarak
antartitik itu dihitung menjadi jurus silat, lalu avatar pendekar di layar ikut bergerak.
Satu ronde berlangsung 60 detik. Di akhir ronde ada laporan data dan papan rekor harian.

Video kamera **tidak ditampilkan**. Yang tampil adalah ruang padepokan dan avatar pendekar
yang meniru gerakan pemain.

| Jurus | Gerakan | Dipakai untuk |
|---|---|---|
| Pukul kiri / kanan | lengan lurus **ke arah musuh** (lurus ke samping atau serong ke atas) | musuh 👹 / raksasa 👺 (2× pukul) dari sisi itu |
| Tangkis | angkat kedua lengan menutupi wajah, siku terangkat (boleh menyilang) | panah yang melesat |
| Pamungkas | kedua tangan ke atas kepala saat bar penuh | mengalahkan semua musuh di layar |

Ronde dimulai dengan mengangkat kedua tangan ke atas kepala, jadi pengunjung tidak perlu menyentuh laptop.
Musuh datang lurus dulu, lalu setelah detik ke-10 juga datang serong dari atas.
Garis putus-putus menunjukkan jalur datangnya, dan busur yang menyala menunjukkan arah pukulan.

## Pasang di perangkat baru (sekali saja)

Tidak perlu memasang Python, Node, atau mengunduh model: semuanya sudah ada di repo ini (±30 MB).

```powershell
git clone https://github.com/fabiobanyu/padepokan-piksel.git
```

Tanpa Git: buka halaman repo → **Code → Download ZIP**, lalu ekstrak.

Memperbarui ke versi terbaru: `git pull` di dalam folder `padepokan-piksel`.

## Menjalankan

**Windows:** klik dua kali **`jalankan.bat`**.

1. Browser (Brave, Chrome, atau Edge, mana yang terpasang) terbuka layar penuh.
   Saat diminta izin kamera, klik **Izinkan** (sekali per perangkat).
2. Berdiri **±1,5–2 m** dari laptop sampai penanda jarak di panel kamera berwarna **hijau**,
   lalu angkat kedua tangan untuk mulai.
3. Untuk berhenti, tutup browser (`Alt+F4`) lalu tutup jendela hitam server.

Bila port 8080 sedang dipakai program lain, server otomatis pindah ke 8081, 8082, dan seterusnya.

**macOS / Linux:** `sh jalankan.sh` (butuh Python 3, sudah ada di kebanyakan sistem), lalu buka di Chrome.

Kamera dan model butuh alamat `http://localhost`, jadi **jangan** membuka `index.html` dengan klik dua kali.
`jalankan.bat` menyalakan server kecil dari PowerShell bawaan Windows.

Semua pustaka (MediaPipe Tasks Vision 1.3.0) dan model pose sudah ada di folder `vendor/` dan `models/`,
jadi **bisa jalan tanpa internet**. Game memakai `pose_landmarker_full.task` (lebih akurat untuk lengan)
dan otomatis kembali ke `pose_landmarker_lite.task` bila berkas full tidak ada. Bila laptop pameran terasa
lambat, tukar urutannya di `model.files` pada `js/config.js` agar lite dipakai lebih dulu.

## Tombol (untuk operator)

| Tombol | Fungsi |
|---|---|
| `Enter` | mulai ronde (cadangan bila gestur sulit) |
| `←` `→` `↓` `↑` | pukul kiri, pukul kanan, tangkis, pamungkas (mode tanpa kamera / demo) |
| `D` | panel debug: sudut siku, arah lengan, status tiap jurus |
| `M` | suara hidup/mati |
| `F` | layar penuh |
| `Esc` | kembali ke layar awal |

## Cara kerja (tanpa training)

1. **MediaPipe Pose** (model siap pakai dari Google) membaca 33 titik tubuh dari setiap frame kamera di browser.
2. **Penghalusan (hanya untuk avatar):** tiap koordinat dilewatkan ke *One Euro filter*, penyaring adaptif
   yang kuat saat tubuh diam dan longgar saat bergerak cepat; titik lengan memakai setelan yang lebih longgar.
   Titik dengan keyakinan sangat rendah (mis. di luar bingkai) ditahan agar avatar tidak "bergerak sendiri".
   Pada simulasi pukulan cepat 100 ms (kamera 30 fps), avatar menyusul dalam ±133 ms.
3. **Jurus dinilai dari titik mentah** (tanpa penghalus) supaya tidak ada jeda tambahan.
   Musuh tertahan 0,2 detik di depan pemain sebelum melukai, untuk menutup jeda kamera.
4. Titik dicerminkan dan semua jarak diukur dalam satuan **lebar bahu (sw)**. Jarak pemain dari kamera
   diukur dari lebar bahu ÷ lebar gambar: di luar batas `nearLimit`/`farLimit` muncul peringatan maju/mundur.
5. Jurus dikenali dengan aturan geometri di [`js/moves.js`](js/moves.js):
   - **Pukul:** sudut siku ≥ 125°, jarak bahu→pergelangan ≥ 1,1 sw, dan lengan mengarah ke samping
     (dari 40° ke bawah sampai 70° ke atas). Sudut lengan dicocokkan dengan arah datang musuh (toleransi ±35°).
   - **Tangkis:** kedua tangan di depan badan, di bawah hidung, dan lengan menyilang **atau** siku terangkat.
     Kedua tangan diperlakukan tanpa urutan, sehingga tangan yang saling menutupi/tertukar tetap terbaca.
   - **Pamungkas:** kedua pergelangan di atas hidung (wilayahnya terpisah tegas dari tangkis).
6. Pukulan harus terbaca 2 frame berturut-turut (tangkis cukup 1) dan dilepas dulu sebelum bisa dipakai lagi.

### Laporan data di akhir ronde

- jumlah titik data yang dibaca (frame × 33),
- akurasi jurus (jurus yang kena ÷ jurus yang dicoba),
- rata-rata waktu reaksi (sejak musuh masuk jangkauan sampai dipukul/ditangkis),
- grafik batang tiap jurus (dicoba vs kena),
- histogram skor semua ronde hari ini dan posisi persentil pemain.

Semua ambang ada di [`js/config.js`](js/config.js). Tekan **D** saat uji coba di lokasi untuk melihat
nilai aslinya, lalu sesuaikan ambangnya kalau ada jurus yang terlalu sulit atau terlalu mudah terpicu.

## Tips di lokasi pameran

- Beri tanda lantai (lakban) di titik saat penanda jarak di panel kamera hijau (±1,5–2 m dari laptop).
  Angka `jarak` di panel kamera membantu menyetel `nearLimit`/`farLimit` di `js/config.js` untuk lokasi itu.
- Cahaya dari depan pemain lebih baik daripada dari belakang (jendela di belakang membuat siluet gelap).
- Latar belakang polos membantu. Orang lain yang lewat di belakang bisa ikut terbaca.
- Papan rekor tersimpan di browser laptop (localStorage) dan direset per hari.

## Struktur

```
padepokan-piksel/
├── index.html            # layar awal, HUD, layar skor + laporan data
├── css/style.css
├── js/config.js          # ambang deteksi, penghalusan, kesulitan, arah musuh
├── js/moves.js           # pengenal jurus (geometri) + One Euro filter
├── js/game.js            # musuh, skor, efek, suara, avatar pendekar
├── js/room.js            # latar ruang padepokan
├── js/cards.js           # ilustrasi jurus beranimasi (SVG)
├── js/main.js            # kamera + MediaPipe + loop + laporan data
├── vendor/tasks-vision/  # MediaPipe Tasks Vision 1.3.0 (Apache-2.0)
├── models/               # pose_landmarker_full.task + pose_landmarker_lite.task (Google, Apache-2.0)
├── server.ps1            # server lokal kecil (Windows)
├── jalankan.bat          # klik dua kali untuk main (Windows)
└── jalankan.sh           # macOS / Linux
```

## Rencana

- **Cadangan: Eja dengan Isyarat (SIBI)** memakai MediaPipe Hand Landmarker. Versi sederhana ±10 huruf
  berbasis aturan. Versi 26 huruf memakai klasifikasi kNN/MLP dari data landmark yang direkam sendiri.
