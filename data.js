// Konfigurasi utama Explore Jakarta Utara
// Semua fitur berjalan 100% gratis tanpa API key.
// Jika nanti ingin memakai data traffic live dari TomTom saat di-host sendiri,
// cukup isi properti `tomtomApiKey` di bawah (gratis daftar di developer.tomtom.com).
export const CONFIG = {
  center: [106.8615, -6.1285],
  startPosition: [106.8456, -6.1289], // Langsung di atas aspal Jl. RE Martadinata (depan Ancol)
  startBearing: 86,
  bounds: [
    [106.69, -6.22], // Southwest (Jakarta Utara + sedikit buffer)
    [107.01, -6.05], // Northeast
  ],
  tomtomApiKey: "", // Opsional: isi dengan API key TomTom Traffic Flow
  storageKey: "explore_jakut_progress_v2",
  dayStyleUrl: "https://tiles.openfreemap.org/styles/liberty",
  nightStyleUrl: "https://tiles.openfreemap.org/styles/dark",
  satelliteTiles:
    "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
  satelliteLabelsTiles:
    "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}",
  satellitePlacesTiles:
    "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
};

export const VEHICLES = [
  {
    id: "mobil",
    name: "Mobil Kota (SUV)",
    shortName: "Mobil",
    icon: "🚗",
    maxSpeed: 0.00033,
    accel: 0.00022,
    brake: 0.00038,
    turnRate: 102,
    trafficPenalty: 0.86,
    displayKmhFactor: 365000,
    fareMultiplier: 1.35,
    capacityLabel: "Penumpang / Paket",
    desc: "Nyaman & kencang di Tol Pelabuhan & PIK, cocok untuk jemput penumpang.",
    color: "#f59e0b",
    bodyColor: "#e2e8f0",
    accentColor: "#0284c7",
  },
  {
    id: "motor",
    name: "Motor Ojol",
    shortName: "Ojol",
    icon: "🛵",
    maxSpeed: 0.00029,
    accel: 0.00027,
    brake: 0.00042,
    turnRate: 142,
    trafficPenalty: 0.34, // Sangat lincah menyelip saat macet
    displayKmhFactor: 340000,
    fareMultiplier: 1.0,
    capacityLabel: "Penumpang / Makanan",
    desc: "Paling lincah menembus kemacetan Yos Sudarso & Boulevard.",
    color: "#16a34a",
    bodyColor: "#16a34a",
    accentColor: "#0f172a",
  },
  {
    id: "bajaj",
    name: "Bajaj Biru",
    shortName: "Bajaj",
    icon: "🛺",
    maxSpeed: 0.00019,
    accel: 0.00017,
    brake: 0.00032,
    turnRate: 158,
    trafficPenalty: 0.55,
    displayKmhFactor: 300000,
    fareMultiplier: 1.15,
    capacityLabel: "Penumpang Santai",
    desc: "Ikon klasik Jakarta Utara, putar balik super tajam & santai.",
    color: "#0284c7",
    bodyColor: "#0ea5e9",
    accentColor: "#1e293b",
  },
  {
    id: "truk",
    name: "Truk Kontainer Priok",
    shortName: "Kontainer",
    icon: "🚛",
    maxSpeed: 0.00022,
    accel: 0.0001,
    brake: 0.00022,
    turnRate: 76,
    trafficPenalty: 1.0,
    displayKmhFactor: 310000,
    fareMultiplier: 1.65,
    capacityLabel: "Kargo & Logistik",
    desc: "Raja jalur Tanjung Priok – Marunda, bayaran kargo paling tinggi.",
    color: "#dc2626",
    bodyColor: "#dc2626",
    accentColor: "#f8fafc",
  },
];

export const MISSION_CUSTOMERS = [
  { name: "Budi Santoso", note: "Mau ketemu klien, buru-buru ya Pak!" },
  { name: "Siti Rahma", note: "Titik jemput dekat pintu utama." },
  { name: "Kevin Wijaya", note: "Lagi nunggu di lobi sebelah parkir." },
  { name: "Nadia Putri", note: "Kalau bisa lewat jalur yang lancar ya." },
  { name: "Pak Hendra", note: "Bawa tas kerja, santai aja asal aman." },
  { name: "Rina Marlina", note: "Sudah siap di pinggir jalan!" },
  { name: "Dimas Pratama", note: "Habis nongkrong, mau langsung pulang." },
  { name: "Dewi Lestari", note: "Ditunggu depan halte ya." },
];

export const FOOD_ORDERS = [
  { item: "Seafood Asam Manis", shop: "Bandar Djakarta" },
  { item: "Bakmi Ayam Spesial", shop: "Kedai Kelapa Gading" },
  { item: "Es Kopi Susu Aren x3", shop: "Kafe Cove PIK" },
  { item: "Nasi Goreng Kambing", shop: "Warung Sunter" },
  { item: "Martabak Coklat Keju", shop: "Martabak Pluit" },
  { item: "Sate Ayam + Lontong", shop: "Sate Priok Jaya" },
];

export const PACKAGE_ORDERS = [
  { item: "Dokumen Pengiriman", sender: "Kantor Logistik Priok" },
  { item: "Paket Sparepart Express", sender: "Bengkel Sunter" },
  { item: "Buket Bunga Segar", sender: "Florist Boulevard" },
  { item: "Kotak Kue Ulang Tahun", sender: "Bakery PIK" },
  { item: "Oleh-oleh Khas Betawi", sender: "Galeri Marunda" },
  { item: "Parcel Elektronik", sender: "Mall of Indonesia" },
];

export const LANDMARKS = [
  {
    id: "ancol",
    name: "Taman Impian Jaya Ancol",
    district: "Pademangan",
    category: "Wisata",
    icon: "🏖️",
    coords: [106.8456, -6.1256],
    radius: 0.0038,
    xp: 120,
    fact: "Kawasan wisata pesisir terbesar di Jakarta yang telah dibuka sejak tahun 1966.",
    description:
      "Terbentang di tepi Teluk Jakarta dengan pantai, wahana keluarga, dan jalur sepeda tepi laut.",
  },
  {
    id: "dufan",
    name: "Dunia Fantasi (Dufan)",
    district: "Pademangan",
    category: "Wisata",
    icon: "🎡",
    coords: [106.8335, -6.1253],
    radius: 0.0034,
    xp: 100,
    fact: "Bianglala setinggi 33 meter menjadi salah satu siluet paling ikonik di pesisir utara.",
    description:
      "Taman hiburan tematik dengan wahana ekstrem dan nuansa nostalgia Jakarta.",
  },
  {
    id: "jis",
    name: "Jakarta International Stadium",
    district: "Tanjung Priok",
    category: "Olahraga",
    icon: "🏟️",
    coords: [106.8608, -6.1256],
    radius: 0.0042,
    xp: 150,
    fact: "Stadion berkapasitas 82.000 penonton dengan atap buka-tutup (retractable roof).",
    description:
      "Ikon baru Jakarta Utara di tepi Waduk Cincin dan dekat akses Tol Pelabuhan.",
  },
  {
    id: "priok",
    name: "Pelabuhan Tanjung Priok",
    district: "Tanjung Priok",
    category: "Maritim",
    icon: "🚢",
    coords: [106.8857, -6.1069],
    radius: 0.005,
    xp: 160,
    fact: "Menangani lebih dari separuh arus bongkar muat peti kemas internasional Indonesia.",
    description:
      "Pusat logistik maritim tersibuk di Nusantara. Waspadai antrean truk kontainer!",
  },
  {
    id: "kelapagading",
    name: "Boulevard Kelapa Gading (MOI)",
    district: "Kelapa Gading",
    category: "Kuliner & Mall",
    icon: "🛍️",
    coords: [106.8926, -6.1516],
    radius: 0.004,
    xp: 130,
    fact: "Jalan Boulevard Raya dikenal sebagai salah satu surga kuliner malam terlengkap di Jakarta.",
    description:
      "Kawasan perbelanjaan & hunian modern yang selalu ramai saat makan siang dan sore hari.",
  },
  {
    id: "danau_sunter",
    name: "Danau Sunter",
    district: "Tanjung Priok",
    category: "Ruang Terbuka",
    icon: "🌅",
    coords: [106.8594, -6.1436],
    radius: 0.0038,
    xp: 110,
    fact: "Sering jadi lokasi olahraga air, lari pagi, dan tempat nongkrong senja warga Sunter.",
    description:
      "Oase perairan di tengah kawasan industri dan perumahan Sunter yang padat.",
  },
  {
    id: "sunda_kelapa",
    name: "Pelabuhan Sunda Kelapa",
    district: "Penjaringan",
    category: "Sejarah",
    icon: "⛵",
    coords: [106.8091, -6.1254],
    radius: 0.0038,
    xp: 140,
    fact: "Cikal bakal kota Jakarta sejak abad ke-12, masih ramai oleh kapal kayu Pinisi.",
    description:
      "Dermaga bersejarah berdekatan dengan Museum Bahari dan Menara Syahbandar.",
  },
  {
    id: "waduk_pluit",
    name: "Taman Waduk Pluit",
    district: "Penjaringan",
    category: "Ruang Terbuka",
    icon: "🌿",
    coords: [106.7988, -6.1136],
    radius: 0.0038,
    xp: 110,
    fact: "Berfungsi ganda sebagai pengendali banjir pesisir utara sekaligus ruang publik hijau.",
    description:
      "Taman tepi air dengan pemandangan apartemen pesisir Pluit dan angin laut.",
  },
  {
    id: "mangrove_pik",
    name: "Taman Wisata Alam Mangrove PIK",
    district: "Penjaringan",
    category: "Alam",
    icon: "🌳",
    coords: [106.7376, -6.1059],
    radius: 0.0044,
    xp: 140,
    fact: "Kawasan konservasi bakau seluas ~99 hektare yang melindungi pantai utara Jakarta.",
    description:
      "Hutan bakau teduh dengan jembatan kayu di tengah rimbunnya pesisir Angke Kapuk.",
  },
  {
    id: "cove_pik",
    name: "Cove at Batavia PIK",
    district: "Penjaringan",
    category: "Kuliner & Wisata",
    icon: "🍹",
    coords: [106.7429, -6.0919],
    radius: 0.0042,
    xp: 150,
    fact: "Kawasan boardwalk tepi laut di pulau reklamasi Pantai Maju yang hits saat sunset.",
    description:
      "Deretan kafe, restoran laut, dan jalur pejalan kaki modern dengan semilir angin Teluk Jakarta.",
  },
  {
    id: "islamic_centre",
    name: "Jakarta Islamic Centre",
    district: "Koja",
    category: "Religi & Budaya",
    icon: "🕌",
    coords: [106.9175, -6.1243],
    radius: 0.004,
    xp: 130,
    fact: "Berdiri megah di atas lahan seluas lebih dari 10 hektare di kawasan Koja.",
    description:
      "Pusat kegiatan keislaman, pendidikan, dan salah satu landmark arsitektur di timur Jakut.",
  },
  {
    id: "marunda",
    name: "Rumah Si Pitung & Pantai Marunda",
    district: "Cilincing",
    category: "Sejarah",
    icon: "🏛️",
    coords: [106.9585, -6.0942],
    radius: 0.0045,
    xp: 170,
    fact: "Rumah panggung kayu khas Betawi pesisir yang diyakini berkaitan dengan legenda Si Pitung.",
    description:
      "Ujung timur Jakarta Utara dengan nuansa perkampungan nelayan tradisional dan angin laut.",
  },
];

// Koridor jalan utama Jakarta Utara (koordinat WGS84 nyata)
// profile menentukan pola jam macet:
//  - "toll": Tol Pelabuhan / Wiyoto Wiyono (macet pagi & pulang kerja)
//  - "port": Akses Pelabuhan Priok / Marunda (ramai truk siang–sore)
//  - "boulevard": Kelapa Gading & Sunter (ramai makan siang & sore–malam)
//  - "leisure": PIK & Ancol (ramai sore & malam)
//  - "arterial": Jl. Yos Sudarso / RE Martadinata / Gunung Sahari (padat jam sibuk)
export const ROAD_CORRIDORS = [
  {
    id: "tol_pelabuhan",
    name: "Tol Pelabuhan – Wiyoto Wiyono",
    profile: "toll",
    baseWeight: 1.0,
    coords: [
      [106.783, -6.118],
      [106.803, -6.127],
      [106.826, -6.132],
      [106.849, -6.134],
      [106.866, -6.131],
      [106.882, -6.127],
      [106.89, -6.137],
      [106.886, -6.156],
      [106.878, -6.178],
    ],
  },
  {
    id: "yos_sudarso",
    name: "Jl. Yos Sudarso",
    profile: "arterial",
    baseWeight: 1.08,
    coords: [
      [106.885, -6.109],
      [106.886, -6.121],
      [106.888, -6.134],
      [106.891, -6.148],
      [106.888, -6.161],
      [106.883, -6.175],
    ],
  },
  {
    id: "re_martadinata",
    name: "Jl. RE Martadinata",
    profile: "arterial",
    baseWeight: 0.96,
    coords: [
      [106.814, -6.128],
      [106.832, -6.129],
      [106.848, -6.129],
      [106.865, -6.126],
      [106.879, -6.119],
      [106.887, -6.111],
    ],
  },
  {
    id: "gunung_sahari_lodan",
    name: "Jl. Lodan Raya – Gunung Sahari",
    profile: "arterial",
    baseWeight: 0.92,
    coords: [
      [106.812, -6.132],
      [106.826, -6.131],
      [106.837, -6.13],
      [106.838, -6.145],
      [106.839, -6.162],
    ],
  },
  {
    id: "danau_sunter",
    name: "Jl. Danau Sunter Utara & Selatan",
    profile: "boulevard",
    baseWeight: 0.84,
    coords: [
      [106.847, -6.137],
      [106.859, -6.138],
      [106.873, -6.142],
      [106.886, -6.146],
      [106.88, -6.153],
      [106.866, -6.151],
      [106.854, -6.146],
      [106.847, -6.137],
    ],
  },
  {
    id: "boulevard_kelapa_gading",
    name: "Jl. Boulevard Raya Kelapa Gading",
    profile: "boulevard",
    baseWeight: 1.02,
    coords: [
      [106.887, -6.152],
      [106.898, -6.154],
      [106.909, -6.156],
      [106.912, -6.166],
      [106.906, -6.174],
      [106.896, -6.168],
      [106.887, -6.16],
    ],
  },
  {
    id: "boulevard_timur_barat",
    name: "Jl. Boulevard Barat – Artha Gading",
    profile: "boulevard",
    baseWeight: 0.9,
    coords: [
      [106.887, -6.152],
      [106.891, -6.141],
      [106.901, -6.143],
      [106.909, -6.15],
      [106.917, -6.154],
    ],
  },
  {
    id: "pluit_selatan",
    name: "Jl. Pluit Selatan – Penjaringan",
    profile: "arterial",
    baseWeight: 0.88,
    coords: [
      [106.774, -6.122],
      [106.787, -6.123],
      [106.798, -6.125],
      [106.809, -6.128],
      [106.819, -6.132],
    ],
  },
  {
    id: "pik_boulevard",
    name: "Jl. Pantai Indah Kapuk & Pantai Maju",
    profile: "leisure",
    baseWeight: 0.78,
    coords: [
      [106.774, -6.122],
      [106.762, -6.118],
      [106.75, -6.113],
      [106.74, -6.108],
      [106.737, -6.099],
      [106.743, -6.092],
      [106.756, -6.091],
    ],
  },
  {
    id: "cilincing_marunda",
    name: "Jl. Jampea – Cilincing – Akses Marunda",
    profile: "port",
    baseWeight: 0.98,
    coords: [
      [106.887, -6.111],
      [106.901, -6.11],
      [106.916, -6.112],
      [106.929, -6.108],
      [106.942, -6.104],
      [106.956, -6.097],
    ],
  },
  {
    id: "koja_raya",
    name: "Jl. Kramat Jaya – Islamic Centre",
    profile: "port",
    baseWeight: 0.86,
    coords: [
      [106.901, -6.11],
      [106.909, -6.118],
      [106.917, -6.125],
      [106.921, -6.137],
      [106.923, -6.15],
    ],
  },
  {
    id: "cakung_cilincing",
    name: "Jl. Akses Cakung – Cilincing (Cacing)",
    profile: "port",
    baseWeight: 1.05,
    coords: [
      [106.929, -6.108],
      [106.93, -6.123],
      [106.932, -6.139],
      [106.935, -6.155],
      [106.938, -6.171],
    ],
  },
];

// Kejadian lalu lintas dinamis khas Jakarta Utara
export const INCIDENT_TEMPLATES = [
  {
    label: "Antrean Kontainer Priok",
    roadId: "cilincing_marunda",
    segIndex: 0,
    severity: 0.32,
  },
  {
    label: "Padat Exit Tol Sunter",
    roadId: "yos_sudarso",
    segIndex: 2,
    severity: 0.3,
  },
  {
    label: "Ramai Pengunjung Boulevard",
    roadId: "boulevard_kelapa_gading",
    segIndex: 1,
    severity: 0.25,
  },
  {
    label: "Genangan Air Ringan",
    roadId: "re_martadinata",
    segIndex: 3,
    severity: 0.28,
  },
  {
    label: "Antrean Truk Cacing",
    roadId: "cakung_cilincing",
    segIndex: 1,
    severity: 0.33,
  },
  {
    label: "Sunset Macet Jembatan PIK",
    roadId: "pik_boulevard",
    segIndex: 4,
    severity: 0.24,
  },
];
