# Explore Jakarta Utara (Web-Based Map & Traffic Game)

Game eksplorasi web-based statis (HTML + CSS + ES Module JS, **tanpa build step & tanpa backend**) yang bisa langsung di-upload ke webhost apa pun (`public_html` cPanel, Hostinger, Niagahoster, GitHub Pages, Netlify, atau Vercel).

## Fitur Utama
- **Peta Nyata 3D Jakarta Utara** menggunakan **MapLibre GL JS + OpenFreeMap** (gratis, tanpa API key) dengan fallback otomatis ke **CARTO Raster**.
- **Simulasi Lalu Lintas Jam Sibuk WIB** pada 12 koridor utama Jakarta Utara (Tol Pelabuhan / Wiyoto Wiyono, Jl. Yos Sudarso, Jl. RE Martadinata, Boulevard Kelapa Gading, Danau Sunter, Pluit Selatan, PIK, Cilincing–Marunda, Cakung–Cilincing, dll.) lengkap dengan kendaraan AI yang ikut melambat saat macet dan kejadian dinamis (antrean kontainer, genangan ringan, exit tol padat).
- **4 Pilihan Kendaraan** dengan karakter & ketahanan macet berbeda: Motor Ojol, Bajaj Biru, Mobil Kota, dan Truk Kontainer Priok.
- **12 Landmark Ikonik** untuk dijelajahi & dibuka (Ancol, Dufan, JIS, Pelabuhan Tanjung Priok, MOI Kelapa Gading, Danau Sunter, Sunda Kelapa, Waduk Pluit, Mangrove PIK, Cove at Batavia PIK, Jakarta Islamic Centre, Rumah Si Pitung Marunda).
- **Misi "Orderan Cepat"** antar landmark dengan rute putus-putus & reward XP.
- **Mode Siang / Malam Otomatis** mengikuti slider jam WIB atau sinkron `Live WIB`.
- **Kontrol Lengkap**: Keyboard (`WASD` / Panah, `Space` Rem, `H` Klakson, `C` Kamera 3D/Atas) & tombol sentuh untuk HP.

## Cara Upload ke Webhost
1. Upload seluruh isi folder `explore-jakarta-utara/` (`index.html`, `styles.css`, `app.js`, `data.js`, `traffic.js`) ke direktori webhost kamu (misal `public_html/jakarta-utara/`).
2. Buka alamat website kamu di browser. Selesai! Tidak perlu Node.js, PHP, atau database.

> **Catatan:** Karena menggunakan ES Modules (`type="module"`), jalankan melalui web server (bukan klik dua kali `file://index.html`).

## Opsional: Overlay Live Traffic TomTom
Di file [data.js](./data.js), isi properti `tomtomApiKey` dengan API key gratis dari [developer.tomtom.com](https://developer.tomtom.com/) jika ingin menampilkan layer arus lalu lintas real-time dari TomTom di atas simulasi.
