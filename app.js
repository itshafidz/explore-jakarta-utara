import { CONFIG, VEHICLES, LANDMARKS } from "./data.js";
import { TrafficEngine, getTrafficLabel } from "./traffic.js";

// Fallback light-dismiss untuk browser yang belum mendukung <dialog closedby="any">
if (!("closedBy" in HTMLDialogElement.prototype)) {
  const outside = (e, dialog) => {
    const r = dialog.getBoundingClientRect();
    return (
      e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom
    );
  };
  for (const dialog of document.querySelectorAll('dialog[closedby="any"]')) {
    let pressedOutside = false;
    dialog.addEventListener("pointerdown", (e) => {
      pressedOutside = outside(e, dialog);
    });
    dialog.addEventListener("pointerup", (e) => {
      if (pressedOutside && outside(e, dialog)) dialog.close();
    });
  }
}

// Helper jarak meter antar dua koordinat WGS84 (haversine ringan)
function distanceMeters(lng1, lat1, lng2, lat2) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function getWibHourFloat() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date());
  const hh = Number(parts.find((p) => p.type === "hour")?.value || 17);
  const mm = Number(parts.find((p) => p.type === "minute")?.value || 30);
  return hh + mm / 60;
}

function formatHour(hFloat) {
  const norm = ((hFloat % 24) + 24) % 24;
  const hh = Math.floor(norm);
  const mm = Math.floor((norm - hh) * 60);
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

function loadProgress() {
  try {
    const raw = localStorage.getItem(CONFIG.storageKey);
    if (!raw) return { discovered: [], xp: 0, distanceKm: 0, vehicleId: "motor" };
    const parsed = JSON.parse(raw);
    return {
      discovered: Array.isArray(parsed.discovered) ? parsed.discovered : [],
      xp: Number(parsed.xp) || 0,
      distanceKm: Number(parsed.distanceKm) || 0,
      vehicleId: parsed.vehicleId || "motor",
    };
  } catch {
    return { discovered: [], xp: 0, distanceKm: 0, vehicleId: "motor" };
  }
}

function saveProgress() {
  try {
    localStorage.setItem(CONFIG.storageKey, JSON.stringify(state.progress));
  } catch {
    // abaikan jika storage penuh/diblokir
  }
}

// Audio synthesizer opsional (tanpa file audio eksternal)
class SoundFX {
  constructor() {
    this.enabled = false;
    this.ctx = null;
  }

  toggle() {
    this.enabled = !this.enabled;
    if (this.enabled && !this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.enabled && this.ctx?.state === "suspended") {
      this.ctx.resume();
    }
    return this.enabled;
  }

  horn() {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const playBeep = (start, dur, freq1, freq2) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(freq1, start);
      const osc2 = this.ctx.createOscillator();
      osc2.type = "triangle";
      osc2.frequency.setValueAtTime(freq2, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.055, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
      osc.connect(gain);
      osc2.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(start);
      osc2.start(start);
      osc.stop(start + dur + 0.02);
      osc2.stop(start + dur + 0.02);
    };
    playBeep(now, 0.11, 410, 515);
    playBeep(now + 0.14, 0.15, 410, 515);
  }

  chime() {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + i * 0.08);
      gain.gain.setValueAtTime(0.001, now + i * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.07, now + i * 0.08 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.34);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + i * 0.08);
      osc.stop(now + i * 0.08 + 0.36);
    });
  }
}

// State utama game
const state = {
  progress: loadProgress(),
  lng: CONFIG.startPosition[0],
  lat: CONFIG.startPosition[1],
  bearing: CONFIG.startBearing, // 0 = utara, 90 = timur
  speed: 0, // deg/sec
  cameraMode: "chase", // "chase" | "top"
  simHour: 17.5,
  syncLiveWib: false,
  theme: "day",
  keys: new Set(),
  mission: null, // { targetId, startTime, rewardXp }
  detailLandmark: null,
  lastTrafficPaint: 0,
  lastHudUpdate: 0,
  usedFallbackStyle: false,
  followPlayer: true,
};

const traffic = new TrafficEngine();
const sfx = new SoundFX();

const els = {
  loadingOverlay: document.getElementById("loadingOverlay"),
  toast: document.getElementById("toast"),
  avgTrafficDot: document.getElementById("avgTrafficDot"),
  avgTrafficText: document.getElementById("avgTrafficText"),
  missionBanner: document.getElementById("missionBanner"),
  missionText: document.getElementById("missionText"),
  missionMeta: document.getElementById("missionMeta"),
  btnCancelMission: document.getElementById("btnCancelMission"),
  incidentTicker: document.getElementById("incidentTicker"),
  incidentText: document.getElementById("incidentText"),
  btnGarage: document.getElementById("btnGarage"),
  currentVehicleIcon: document.getElementById("currentVehicleIcon"),
  currentVehicleName: document.getElementById("currentVehicleName"),
  btnLandmarks: document.getElementById("btnLandmarks"),
  landmarkCountBadge: document.getElementById("landmarkCountBadge"),
  btnMission: document.getElementById("btnMission"),
  btnCamera: document.getElementById("btnCamera"),
  cameraModeLabel: document.getElementById("cameraModeLabel"),
  btnSound: document.getElementById("btnSound"),
  soundIcon: document.getElementById("soundIcon"),
  speedValue: document.getElementById("speedValue"),
  roadName: document.getElementById("roadName"),
  roadTrafficDot: document.getElementById("roadTrafficDot"),
  roadTrafficText: document.getElementById("roadTrafficText"),
  xpValue: document.getElementById("xpValue"),
  distValue: document.getElementById("distValue"),
  clockDisplay: document.getElementById("clockDisplay"),
  timeSlider: document.getElementById("timeSlider"),
  btnSyncWib: document.getElementById("btnSyncWib"),
  garageDialog: document.getElementById("garageDialog"),
  vehicleGrid: document.getElementById("vehicleGrid"),
  landmarksDialog: document.getElementById("landmarksDialog"),
  landmarkList: document.getElementById("landmarkList"),
  btnResetProgress: document.getElementById("btnResetProgress"),
  landmarkDetailDialog: document.getElementById("landmarkDetailDialog"),
  detailTitle: document.getElementById("detailTitle"),
  detailIcon: document.getElementById("detailIcon"),
  detailCategory: document.getElementById("detailCategory"),
  detailDistrict: document.getElementById("detailDistrict"),
  detailDesc: document.getElementById("detailDesc"),
  detailFact: document.getElementById("detailFact"),
  btnDetailTeleport: document.getElementById("btnDetailTeleport"),
};

function getCurrentVehicle() {
  return VEHICLES.find((v) => v.id === state.progress.vehicleId) || VEHICLES[0];
}

let toastTimer = null;
function showToast(msg, duration = 2600) {
  els.toast.textContent = msg;
  els.toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.remove("show"), duration);
}

// Raster fallback style jika OpenFreeMap tidak dapat diakses
function buildRasterFallbackStyle(isNight) {
  const tileUrl = isNight
    ? "https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png"
    : "https://a.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}@2x.png";
  return {
    version: 8,
    sources: {
      carto: {
        type: "raster",
        tiles: [tileUrl],
        tileSize: 256,
        attribution: "© OpenStreetMap © CARTO",
      },
    },
    layers: [{ id: "carto-layer", type: "raster", source: "carto" }],
  };
}

// Inisialisasi MapLibre GL JS
const map = new maplibregl.Map({
  container: "map",
  style: CONFIG.dayStyleUrl,
  center: [state.lng, state.lat],
  zoom: 14.3,
  pitch: 54,
  bearing: state.bearing,
  maxBounds: CONFIG.bounds,
  antialias: true,
  attributionControl: true,
});

map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "bottom-right");

// Player DOM marker
const playerEl = document.createElement("div");
playerEl.className = "player-marker";
playerEl.innerHTML = `
  <div class="player-headlight"></div>
  <div class="player-vehicle-shell">
    <div class="player-arrow"></div>
    <span id="playerMarkerEmoji">🛵</span>
  </div>
`;
const playerMarker = new maplibregl.Marker({
  element: playerEl,
  rotationAlignment: "map",
  pitchAlignment: "map",
})
  .setLngLat([state.lng, state.lat])
  .addTo(map);

// Landmark & Incident markers
const landmarkMarkers = new Map();
let incidentMarkers = [];

function createLandmarkMarkers() {
  for (const lm of LANDMARKS) {
    const el = document.createElement("div");
    el.className = "landmark-marker";
    el.innerHTML = `
      <div class="landmark-pin" aria-hidden="true">${lm.icon}</div>
      <div class="landmark-label">${lm.name}</div>
    `;
    el.addEventListener("click", (e) => {
      e.stopPropagation();
      openLandmarkDetail(lm);
    });
    const marker = new maplibregl.Marker({ element: el, anchor: "center" })
      .setLngLat(lm.coords)
      .addTo(map);
    landmarkMarkers.set(lm.id, { marker, el });
  }
  refreshLandmarkMarkerStates();
}

function refreshLandmarkMarkerStates() {
  for (const lm of LANDMARKS) {
    const entry = landmarkMarkers.get(lm.id);
    if (!entry) continue;
    entry.el.classList.toggle("discovered", state.progress.discovered.includes(lm.id));
    entry.el.classList.toggle("target", state.mission?.targetId === lm.id);
  }
  els.landmarkCountBadge.textContent = `${state.progress.discovered.length}/${LANDMARKS.length}`;
}

function syncIncidentMarkers() {
  for (const m of incidentMarkers) m.remove();
  incidentMarkers = [];
  const active = traffic.getActiveIncidentCoords();
  if (active.length > 0) {
    els.incidentTicker.hidden = false;
    els.incidentText.textContent = active.map((i) => i.label).join(" • ");
  } else {
    els.incidentTicker.hidden = true;
  }

  for (const inc of active) {
    const el = document.createElement("div");
    el.className = "incident-marker";
    el.textContent = "!";
    el.title = inc.label;
    el.addEventListener("click", (e) => {
      e.stopPropagation();
      showToast(`⚠️ Info Jalan: ${inc.label}`);
    });
    const m = new maplibregl.Marker({ element: el, anchor: "center" })
      .setLngLat(inc.coords)
      .addTo(map);
    incidentMarkers.push(m);
  }
}

// Pasang layer traffic, AI vehicles, & jalur misi setelah style dimuat
function setupCustomLayers() {
  // Opsional: TomTom Live Traffic Flow overlay jika API key diisi
  if (CONFIG.tomtomApiKey && !map.getSource("tomtom-traffic")) {
    map.addSource("tomtom-traffic", {
      type: "raster",
      tiles: [
        `https://api.tomtom.com/traffic/map/4/tile/flow/relative0/{z}/{x}/{y}.png?key=${CONFIG.tomtomApiKey}`,
      ],
      tileSize: 256,
    });
    map.addLayer({
      id: "tomtom-traffic-layer",
      type: "raster",
      source: "tomtom-traffic",
      paint: { "raster-opacity": 0.78 },
    });
  }

  if (!map.getSource("traffic-lines")) {
    map.addSource("traffic-lines", {
      type: "geojson",
      data: traffic.getLinesGeoJSON(),
    });

    map.addLayer({
      id: "traffic-lines-glow",
      type: "line",
      source: "traffic-lines",
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": ["get", "color"],
        "line-width": ["interpolate", ["linear"], ["zoom"], 10, 6, 15, 13, 18, 22],
        "line-opacity": 0.24,
        "line-blur": 3,
      },
    });

    map.addLayer({
      id: "traffic-lines-core",
      type: "line",
      source: "traffic-lines",
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": ["get", "color"],
        "line-width": ["interpolate", ["linear"], ["zoom"], 10, 2.5, 15, 5, 18, 8],
        "line-opacity": 0.86,
      },
    });
  }

  if (!map.getSource("ai-vehicles")) {
    map.addSource("ai-vehicles", {
      type: "geojson",
      data: traffic.getAiVehiclesGeoJSON(),
    });

    map.addLayer({
      id: "ai-vehicles-layer",
      type: "circle",
      source: "ai-vehicles",
      paint: {
        "circle-radius": ["get", "radius"],
        "circle-color": ["get", "color"],
        "circle-stroke-color": "#0f172a",
        "circle-stroke-width": 1.1,
        "circle-opacity": 0.92,
      },
    });
  }

  if (!map.getSource("mission-route")) {
    map.addSource("mission-route", {
      type: "geojson",
      data: { type: "FeatureCollection", features: [] },
    });

    map.addLayer({
      id: "mission-route-layer",
      type: "line",
      source: "mission-route",
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": "#0284c7",
        "line-width": 4.5,
        "line-dasharray": [2, 2],
        "line-opacity": 0.92,
      },
    });
  }
}

function ensureCustomLayers() {
  if (!map.isStyleLoaded()) return;
  if (!map.getSource("traffic-lines") || !map.getSource("ai-vehicles") || !map.getSource("mission-route")) {
    setupCustomLayers();
    updateMissionRouteAndCheck();
  }
}

map.on("style.load", () => {
  setupCustomLayers();
  updateMissionRouteAndCheck();
  els.loadingOverlay.classList.add("done");
});

map.on("styledata", ensureCustomLayers);

map.on("error", () => {
  if (!state.usedFallbackStyle) {
    state.usedFallbackStyle = true;
    map.setStyle(buildRasterFallbackStyle(state.theme === "night"));
    els.loadingOverlay.classList.add("done");
  }
});

// Timeout pengaman supaya overlay tidak pernah stuck
setTimeout(() => {
  els.loadingOverlay.classList.add("done");
}, 4500);

// Jika user menggeser peta manual, hentikan auto-follow sementara sampai gas ditekan lagi
map.on("dragstart", () => {
  state.followPlayer = false;
});

function updateThemeFromHour(hour) {
  const isNight = hour >= 18.6 || hour < 5.6;
  const nextTheme = isNight ? "night" : "day";
  if (nextTheme === state.theme) return;
  state.theme = nextTheme;
  document.documentElement.dataset.theme = nextTheme;

  const targetStyle = state.usedFallbackStyle
    ? buildRasterFallbackStyle(isNight)
    : isNight
      ? CONFIG.nightStyleUrl
      : CONFIG.dayStyleUrl;
  map.setStyle(targetStyle);
  map.once("idle", () => {
    ensureCustomLayers();
    const lineSrc = map.getSource("traffic-lines");
    if (lineSrc) lineSrc.setData(traffic.getLinesGeoJSON());
    const aiSrc = map.getSource("ai-vehicles");
    if (aiSrc) aiSrc.setData(traffic.getAiVehiclesGeoJSON());
    updateMissionRouteAndCheck();
  });
}

// UI Render helpers
function syncVehicleUI() {
  const v = getCurrentVehicle();
  els.currentVehicleIcon.textContent = v.icon;
  els.currentVehicleName.textContent = v.shortName;
  const emojiEl = document.getElementById("playerMarkerEmoji");
  if (emojiEl) emojiEl.textContent = v.icon;
}

function renderGarageDialog() {
  els.vehicleGrid.innerHTML = VEHICLES.map((v) => {
    const selected = v.id === state.progress.vehicleId;
    const speedPct = Math.round((v.maxSpeed / 0.00032) * 100);
    const slipPct = Math.round((1 - v.trafficPenalty) * 100 + 18);
    const turnPct = Math.round((v.turnRate / 160) * 100);
    return `
      <button type="button" class="select-card ${selected ? "selected" : ""}" data-vehicle-id="${v.id}">
        <div class="select-card-head">
          <span class="select-card-icon">${v.icon}</span>
          <span class="select-card-title">${v.name}</span>
        </div>
        <p class="select-card-desc">${v.desc}</p>
        <div class="stat-bars">
          <div class="stat-row"><span>Kecepatan</span><div class="bar-track"><div class="bar-fill" style="width:${Math.min(100, speedPct)}%"></div></div></div>
          <div class="stat-row"><span>Anti Macet</span><div class="bar-track"><div class="bar-fill" style="width:${Math.min(100, slipPct)}%;background:#16a34a"></div></div></div>
          <div class="stat-row"><span>Kelincahan</span><div class="bar-track"><div class="bar-fill" style="width:${Math.min(100, turnPct)}%;background:#f59e0b"></div></div></div>
        </div>
      </button>
    `;
  }).join("");

  for (const btn of els.vehicleGrid.querySelectorAll("[data-vehicle-id]")) {
    btn.addEventListener("click", () => {
      state.progress.vehicleId = btn.dataset.vehicleId;
      saveProgress();
      syncVehicleUI();
      renderGarageDialog();
      showToast(`Kendaraan diganti ke ${getCurrentVehicle().name} ${getCurrentVehicle().icon}`);
    });
  }
}

function renderLandmarksDialog() {
  els.landmarkList.innerHTML = LANDMARKS.map((lm) => {
    const found = state.progress.discovered.includes(lm.id);
    return `
      <div class="landmark-item">
        <div class="landmark-item-left">
          <span class="landmark-item-icon">${lm.icon}</span>
          <div>
            <div class="landmark-item-title">${lm.name}</div>
            <div class="landmark-item-meta">${lm.district} • ${lm.category} • +${lm.xp} XP</div>
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:6px;">
          ${found ? `<span class="status-pill">✓ Terbuka</span>` : ""}
          <button type="button" class="btn-primary" data-teleport-id="${lm.id}">Ke Sini</button>
        </div>
      </div>
    `;
  }).join("");

  for (const btn of els.landmarkList.querySelectorAll("[data-teleport-id]")) {
    btn.addEventListener("click", () => {
      const lm = LANDMARKS.find((item) => item.id === btn.dataset.teleportId);
      if (lm) {
        teleportTo(lm.coords[0], lm.coords[1], lm.name);
        els.landmarksDialog.close();
      }
    });
  }
}

function openLandmarkDetail(lm) {
  state.detailLandmark = lm;
  els.detailTitle.textContent = lm.name;
  els.detailIcon.textContent = lm.icon;
  els.detailCategory.textContent = `${lm.category} • +${lm.xp} XP`;
  els.detailDistrict.textContent = `Kecamatan ${lm.district}, Jakarta Utara`;
  els.detailDesc.textContent = lm.description;
  els.detailFact.innerHTML = `<strong>Fakta Singkat:</strong> ${lm.fact}`;
  els.landmarkDetailDialog.showModal();
}

function teleportTo(lng, lat, label = "") {
  state.lng = lng;
  state.lat = lat;
  state.speed = 0;
  state.followPlayer = true;
  playerMarker.setLngLat([lng, lat]);
  map.flyTo({
    center: [lng, lat],
    zoom: 15,
    pitch: state.cameraMode === "chase" ? 56 : 0,
    bearing: state.cameraMode === "chase" ? state.bearing : 0,
    duration: 950,
  });
  if (label) showToast(`📍 Berpindah ke ${label}`);
}

function startRandomMission() {
  const candidates = LANDMARKS.filter(
    (lm) => distanceMeters(state.lng, state.lat, lm.coords[0], lm.coords[1]) > 750
  );
  const pick =
    candidates[Math.floor(Math.random() * candidates.length)] || LANDMARKS[0];
  const distKm = distanceMeters(state.lng, state.lat, pick.coords[0], pick.coords[1]) / 1000;
  state.mission = {
    targetId: pick.id,
    startTime: performance.now(),
    rewardXp: Math.round(90 + distKm * 35),
  };
  els.missionBanner.hidden = false;
  els.missionText.textContent = `Antar ke ${pick.name}`;
  refreshLandmarkMarkerStates();
  showToast(`🎯 Orderan masuk! Menuju ${pick.name} (+${state.mission.rewardXp} XP)`);
}

function cancelMission() {
  state.mission = null;
  els.missionBanner.hidden = true;
  const routeSrc = map.getSource("mission-route");
  if (routeSrc) routeSrc.setData({ type: "FeatureCollection", features: [] });
  refreshLandmarkMarkerStates();
}

function updateMissionRouteAndCheck() {
  if (!state.mission) return;
  const target = LANDMARKS.find((l) => l.id === state.mission.targetId);
  if (!target) return cancelMission();

  const distM = distanceMeters(state.lng, state.lat, target.coords[0], target.coords[1]);
  els.missionMeta.textContent =
    distM >= 1000 ? `${(distM / 1000).toFixed(2)} km` : `${Math.round(distM)} m`;

  const routeSrc = map.getSource("mission-route");
  if (routeSrc) {
    routeSrc.setData({
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          geometry: {
            type: "LineString",
            coordinates: [
              [state.lng, state.lat],
              target.coords,
            ],
          },
        },
      ],
    });
  }

  if (distM <= 260) {
    const reward = state.mission.rewardXp;
    state.progress.xp += reward;
    saveProgress();
    sfx.chime();
    showToast(`✅ Orderan selesai di ${target.name}! +${reward} XP`, 3400);
    cancelMission();
  }
}

function checkLandmarkDiscovery() {
  for (const lm of LANDMARKS) {
    if (state.progress.discovered.includes(lm.id)) continue;
    const d = Math.hypot(state.lng - lm.coords[0], state.lat - lm.coords[1]);
    if (d <= lm.radius) {
      state.progress.discovered.push(lm.id);
      state.progress.xp += lm.xp;
      saveProgress();
      refreshLandmarkMarkerStates();
      sfx.chime();
      showToast(`✨ Landmark ditemukan: ${lm.name} (+${lm.xp} XP)`, 3600);
    }
  }
}

// Event listeners HUD
els.btnGarage.addEventListener("click", () => {
  renderGarageDialog();
  els.garageDialog.showModal();
});

els.btnLandmarks.addEventListener("click", () => {
  renderLandmarksDialog();
  els.landmarksDialog.showModal();
});

els.btnMission.addEventListener("click", () => {
  if (state.mission) {
    const target = LANDMARKS.find((l) => l.id === state.mission.targetId);
    if (target) {
      map.flyTo({ center: target.coords, zoom: 14, duration: 700 });
      state.followPlayer = false;
    }
  } else {
    startRandomMission();
  }
});

els.btnCancelMission.addEventListener("click", () => {
  cancelMission();
  showToast("Orderan dibatalkan.");
});

els.btnCamera.addEventListener("click", () => toggleCameraMode());

function toggleCameraMode() {
  state.cameraMode = state.cameraMode === "chase" ? "top" : "chase";
  state.followPlayer = true;
  els.cameraModeLabel.textContent =
    state.cameraMode === "chase" ? "3D Chase" : "Peta Atas";
  els.btnCamera.classList.toggle("active", state.cameraMode === "chase");
  map.easeTo({
    pitch: state.cameraMode === "chase" ? 56 : 0,
    bearing: state.cameraMode === "chase" ? state.bearing : 0,
    zoom: state.cameraMode === "chase" ? 15.1 : 13.4,
    duration: 550,
  });
}

els.btnSound.addEventListener("click", () => {
  const on = sfx.toggle();
  els.soundIcon.textContent = on ? "🔊" : "🔇";
  if (on) {
    sfx.horn();
    showToast("Audio aktif! Tekan H untuk klakson.");
  }
});

els.timeSlider.addEventListener("input", () => {
  state.syncLiveWib = false;
  els.btnSyncWib.classList.remove("active");
  state.simHour = Number(els.timeSlider.value);
  els.clockDisplay.textContent = formatHour(state.simHour);
  updateThemeFromHour(state.simHour);
});

els.btnSyncWib.addEventListener("click", () => {
  state.syncLiveWib = !state.syncLiveWib;
  els.btnSyncWib.classList.toggle("active", state.syncLiveWib);
  if (state.syncLiveWib) {
    state.simHour = getWibHourFloat();
    els.timeSlider.value = String(state.simHour);
    els.clockDisplay.textContent = formatHour(state.simHour);
    updateThemeFromHour(state.simHour);
    showToast(`🕒 Disinkronkan ke jam Jakarta (WIB): ${formatHour(state.simHour)}`);
  }
});

els.btnDetailTeleport.addEventListener("click", () => {
  if (state.detailLandmark) {
    teleportTo(
      state.detailLandmark.coords[0],
      state.detailLandmark.coords[1],
      state.detailLandmark.name
    );
    els.landmarkDetailDialog.close();
  }
});

els.btnResetProgress.addEventListener("click", () => {
  state.progress = { discovered: [], xp: 0, distanceKm: 0, vehicleId: "motor" };
  saveProgress();
  cancelMission();
  syncVehicleUI();
  refreshLandmarkMarkerStates();
  renderLandmarksDialog();
  showToast("Progres eksplorasi berhasil direset.");
});

// Close buttons untuk semua dialog
for (const btn of document.querySelectorAll("[data-close-dialog]")) {
  btn.addEventListener("click", () => {
    const dlg = document.getElementById(btn.dataset.closeDialog);
    if (dlg) dlg.close();
  });
}

// Keyboard controls
window.addEventListener("keydown", (e) => {
  if (e.target.matches("input, textarea")) return;
  const k = e.key.toLowerCase();
  if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) {
    e.preventDefault();
  }
  state.keys.add(k);
  if (k === "c") toggleCameraMode();
  if (k === "h") {
    sfx.horn();
    showToast("📣 Tin-tin!", 700);
  }
});

window.addEventListener("keyup", (e) => {
  state.keys.delete(e.key.toLowerCase());
});

// Touch controls
function bindTouchControl(elId, keyName) {
  const el = document.getElementById(elId);
  if (!el) return;
  const press = (e) => {
    e.preventDefault();
    state.keys.add(keyName);
    el.classList.add("pressed");
  };
  const release = (e) => {
    e.preventDefault();
    state.keys.delete(keyName);
    el.classList.remove("pressed");
  };
  el.addEventListener("pointerdown", press);
  el.addEventListener("pointerup", release);
  el.addEventListener("pointercancel", release);
  el.addEventListener("pointerleave", release);
}

bindTouchControl("touchUp", "w");
bindTouchControl("touchDown", "s");
bindTouchControl("touchLeft", "a");
bindTouchControl("touchRight", "d");
document.getElementById("touchHorn")?.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  sfx.horn();
  showToast("📣 Tin-tin!", 700);
});

// Main game loop (60 FPS)
createLandmarkMarkers();
syncVehicleUI();
syncIncidentMarkers();
let lastIncidentCountCheck = 0;
let lastFrame = performance.now();

function tick(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;

  if (state.syncLiveWib) {
    const live = getWibHourFloat();
    state.simHour = live;
    els.timeSlider.value = String(live);
    els.clockDisplay.textContent = formatHour(live);
  }

  // Update traffic engine
  traffic.update(state.simHour, dt);

  // Input & driving physics
  const v = getCurrentVehicle();
  const accelInput =
    state.keys.has("w") || state.keys.has("arrowup");
  const brakeInput =
    state.keys.has("s") || state.keys.has("arrowdown");
  const leftInput =
    state.keys.has("a") || state.keys.has("arrowleft");
  const rightInput =
    state.keys.has("d") || state.keys.has("arrowright");
  const handbrake = state.keys.has(" ");

  const localTraffic = traffic.getTrafficAt(state.lng, state.lat);
  const slowdown = Math.min(0.76, localTraffic.congestion * v.trafficPenalty * 0.85);
  const effectiveMaxSpeed = v.maxSpeed * (1 - slowdown);

  if (accelInput) {
    state.followPlayer = true;
    state.speed += v.accel * dt;
  } else if (brakeInput) {
    state.followPlayer = true;
    state.speed -= v.brake * dt;
  } else if (handbrake) {
    state.speed *= Math.max(0, 1 - dt * 6);
  } else {
    // Gesekan alami
    state.speed *= Math.max(0, 1 - dt * 2.1);
  }

  // Clamp kecepatan (maks mundur 30% max speed)
  if (state.speed > effectiveMaxSpeed) {
    state.speed += (effectiveMaxSpeed - state.speed) * Math.min(1, dt * 4.5);
  }
  state.speed = Math.max(-v.maxSpeed * 0.28, state.speed);

  let moved = false;
  if (Math.abs(state.speed) > 0.000004) {
    const turnDir = (rightInput ? 1 : 0) - (leftInput ? 1 : 0);
    const reverseSign = state.speed >= 0 ? 1 : -1;
    state.bearing = (state.bearing + turnDir * v.turnRate * dt * reverseSign + 360) % 360;

    const rad = (state.bearing * Math.PI) / 180;
    const prevLng = state.lng;
    const prevLat = state.lat;
    const nextLng = state.lng + Math.sin(rad) * state.speed * dt;
    const nextLat = state.lat + Math.cos(rad) * state.speed * dt;

    // Jaga agar tetap dalam batas peta Jakarta Utara
    state.lng = Math.max(CONFIG.bounds[0][0] + 0.01, Math.min(CONFIG.bounds[1][0] - 0.01, nextLng));
    state.lat = Math.max(CONFIG.bounds[0][1] + 0.01, Math.min(CONFIG.bounds[1][1] - 0.01, nextLat));

    const movedM = distanceMeters(prevLng, prevLat, state.lng, state.lat);
    state.progress.distanceKm += movedM / 1000;
    moved = true;
  }

  // Update marker & kamera hanya saat bergerak
  if (moved) {
    playerMarker.setLngLat([state.lng, state.lat]);
    playerMarker.setRotation(state.bearing);

    if (state.followPlayer) {
      if (state.cameraMode === "chase") {
        map.jumpTo({
          center: [state.lng, state.lat],
          bearing: state.bearing,
          pitch: 56,
        });
      } else {
        map.jumpTo({
          center: [state.lng, state.lat],
          bearing: 0,
          pitch: 0,
        });
      }
    }
  }

  // Repaint layer traffic & kendaraan AI (~6.5 fps agar ringan & tetap halus)
  if (now - state.lastTrafficPaint > 150) {
    state.lastTrafficPaint = now;
    const lineSrc = map.getSource("traffic-lines");
    if (lineSrc) lineSrc.setData(traffic.getLinesGeoJSON());
    const aiSrc = map.getSource("ai-vehicles");
    if (aiSrc) aiSrc.setData(traffic.getAiVehiclesGeoJSON());
    updateMissionRouteAndCheck();
  }

  // Sinkronisasi marker kejadian lalu lintas tiap 3 detik
  if (now - lastIncidentCountCheck > 3000) {
    lastIncidentCountCheck = now;
    syncIncidentMarkers();
  }

  // Update HUD text (~8 fps)
  if (now - state.lastHudUpdate > 120) {
    state.lastHudUpdate = now;
    checkLandmarkDiscovery();

    const kmh = Math.round(Math.abs(state.speed) * v.displayKmhFactor);
    els.speedValue.textContent = String(kmh);
    els.roadName.textContent = localTraffic.roadName;
    const rLabel = getTrafficLabel(localTraffic.congestion);
    els.roadTrafficDot.style.background = rLabel.color;
    els.roadTrafficText.textContent = rLabel.text;

    const avgLabel = getTrafficLabel(traffic.averageCongestion || 0.25);
    els.avgTrafficDot.style.background = avgLabel.color;
    els.avgTrafficText.textContent = `Rata-rata Jakut: ${avgLabel.short}`;

    els.xpValue.textContent = String(state.progress.xp);
    els.distValue.textContent = `${state.progress.distanceKm.toFixed(1)} km`;
  }

  requestAnimationFrame(tick);
}

requestAnimationFrame(tick);
