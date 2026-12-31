import {
  CONFIG,
  VEHICLES,
  LANDMARKS,
  MISSION_CUSTOMERS,
  FOOD_ORDERS,
  PACKAGE_ORDERS,
} from "./data.js";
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

// Helper matematika & format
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

function bearingDeg(lng1, lat1, lng2, lat2) {
  const toRad = (d) => (d * Math.PI) / 180;
  const y = Math.sin(toRad(lng2 - lng1)) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(toRad(lng2 - lng1));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

function formatRupiah(amount) {
  return `Rp ${Math.round(amount).toLocaleString("id-ID")}`;
}

function formatTimer(sec) {
  const s = Math.max(0, Math.floor(sec));
  const mm = Math.floor(s / 60);
  const ss = s % 60;
  return `${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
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
  const defaults = {
    discovered: [],
    xp: 0,
    distanceKm: 0,
    vehicleId: "mobil",
    earnings: 0,
    ordersDone: 0,
  };
  try {
    const raw = localStorage.getItem(CONFIG.storageKey);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return {
      discovered: Array.isArray(parsed.discovered) ? parsed.discovered : [],
      xp: Number(parsed.xp) || 0,
      distanceKm: Number(parsed.distanceKm) || 0,
      vehicleId: parsed.vehicleId || "mobil",
      earnings: Number(parsed.earnings) || 0,
      ordersDone: Number(parsed.ordersDone) || 0,
    };
  } catch {
    return defaults;
  }
}

function saveProgress() {
  try {
    localStorage.setItem(CONFIG.storageKey, JSON.stringify(state.progress));
  } catch {
    // abaikan jika storage penuh/diblokir
  }
}

// SVG detail realistis untuk kendaraan pemain
function buildVehicleSVG(vehicleId) {
  switch (vehicleId) {
    case "motor":
      return `
        <svg viewBox="0 0 48 68" aria-hidden="true">
          <defs>
            <linearGradient id="bikeBody" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stop-color="#15803d"/>
              <stop offset="50%" stop-color="#22c55e"/>
              <stop offset="100%" stop-color="#15803d"/>
            </linearGradient>
          </defs>
          <!-- Ban depan & belakang -->
          <rect x="21" y="5" width="6" height="12" rx="3" fill="#0f172a"/>
          <rect x="20.5" y="49" width="7" height="13" rx="3" fill="#0f172a"/>
          <!-- Bodi skuter -->
          <path d="M18 17 C18 11, 30 11, 30 17 L32 45 C32 52, 16 52, 16 45 Z" fill="url(#bikeBody)" stroke="#052e16" stroke-width="1"/>
          <!-- Stang & spion -->
          <rect x="11" y="18" width="26" height="3.5" rx="1.7" fill="#1e293b"/>
          <circle cx="11" cy="17" r="2.2" fill="#94a3b8"/>
          <circle cx="37" cy="17" r="2.2" fill="#94a3b8"/>
          <!-- Pengendara & helm -->
          <ellipse cx="24" cy="31" rx="7.5" ry="5.5" fill="#16a34a" stroke="#0f172a" stroke-width="0.9"/>
          <circle cx="24" cy="27" r="6" fill="#052e16" stroke="#4ade80" stroke-width="1.2"/>
          <path d="M19.5 24 Q24 20.5 28.5 24" fill="none" stroke="#94a3b8" stroke-width="1.5" stroke-linecap="round"/>
          <!-- Box belakang ojol -->
          <rect x="15.5" y="42" width="17" height="12" rx="3" fill="#0f172a" stroke="#22c55e" stroke-width="1.2"/>
          <rect x="18" y="44.5" width="12" height="2.5" rx="1" fill="#4ade80"/>
          <!-- Lampu depan & rem -->
          <ellipse cx="24" cy="12" rx="3.2" ry="1.8" fill="#fef08a"/>
          <rect class="brake-glow" x="19" y="54" width="10" height="3.5" rx="1.5" fill="#ef4444"/>
        </svg>`;
    case "bajaj":
      return `
        <svg viewBox="0 0 48 68" aria-hidden="true">
          <defs>
            <linearGradient id="bajajRoof" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stop-color="#0369a1"/>
              <stop offset="50%" stop-color="#38bdf8"/>
              <stop offset="100%" stop-color="#0369a1"/>
            </linearGradient>
          </defs>
          <!-- Roda -->
          <rect x="21" y="6" width="6" height="9" rx="2.5" fill="#0f172a"/>
          <rect x="8" y="44" width="5" height="11" rx="2" fill="#0f172a"/>
          <rect x="35" y="44" width="5" height="11" rx="2" fill="#0f172a"/>
          <!-- Bodi utama -->
          <path d="M16 14 Q24 8 32 14 L36 32 L36 53 Q36 57 31 57 L17 57 Q12 57 12 53 L12 32 Z" fill="#0284c7" stroke="#082f49" stroke-width="1.2"/>
          <!-- Kaca depan -->
          <path d="M15 20 Q24 16 33 20 L31.5 27 Q24 25 16.5 27 Z" fill="#0f172a"/>
          <path d="M17 21 Q24 18 31 21" fill="none" stroke="rgba(226,232,240,0.45)" stroke-width="1.4"/>
          <!-- Atap terpal -->
          <rect x="13" y="27" width="22" height="27" rx="5" fill="url(#bajajRoof)" stroke="#0c4a6e" stroke-width="1"/>
          <line x1="14" y1="36" x2="34" y2="36" stroke="#0c4a6e" stroke-width="1" opacity="0.5"/>
          <line x1="14" y1="45" x2="34" y2="45" stroke="#0c4a6e" stroke-width="1" opacity="0.5"/>
          <!-- Lampu -->
          <circle cx="24" cy="12" r="2.6" fill="#fef08a"/>
          <rect class="brake-glow" x="14" y="56" width="6" height="3.2" rx="1.2" fill="#ef4444"/>
          <rect class="brake-glow" x="28" y="56" width="6" height="3.2" rx="1.2" fill="#ef4444"/>
        </svg>`;
    case "truk":
      return `
        <svg viewBox="0 0 48 68" aria-hidden="true">
          <!-- Roda -->
          <rect x="8" y="9" width="4.5" height="9" rx="1.5" fill="#0f172a"/>
          <rect x="35.5" y="9" width="4.5" height="9" rx="1.5" fill="#0f172a"/>
          <rect x="8" y="42" width="4.5" height="9" rx="1.5" fill="#0f172a"/>
          <rect x="35.5" y="42" width="4.5" height="9" rx="1.5" fill="#0f172a"/>
          <rect x="8" y="52" width="4.5" height="9" rx="1.5" fill="#0f172a"/>
          <rect x="35.5" y="52" width="4.5" height="9" rx="1.5" fill="#0f172a"/>
          <!-- Kepala truk merah -->
          <rect x="11" y="4" width="26" height="16" rx="4" fill="#dc2626" stroke="#7f1d1d" stroke-width="1.2"/>
          <path d="M13 8.5 Q24 6.5 35 8.5 L33.5 13 Q24 11.8 14.5 13 Z" fill="#0f172a"/>
          <rect x="13" y="4.5" width="5" height="2" rx="1" fill="#fef08a"/>
          <rect x="30" y="4.5" width="5" height="2" rx="1" fill="#fef08a"/>
          <!-- Kontainer -->
          <rect x="10.5" y="21.5" width="27" height="43" rx="2.5" fill="#f1f5f9" stroke="#475569" stroke-width="1.2"/>
          <line x1="15" y1="22" x2="15" y2="64" stroke="#cbd5e1" stroke-width="1.2"/>
          <line x1="20" y1="22" x2="20" y2="64" stroke="#cbd5e1" stroke-width="1.2"/>
          <line x1="25" y1="22" x2="25" y2="64" stroke="#cbd5e1" stroke-width="1.2"/>
          <line x1="30" y1="22" x2="30" y2="64" stroke="#cbd5e1" stroke-width="1.2"/>
          <line x1="34" y1="22" x2="34" y2="64" stroke="#cbd5e1" stroke-width="1.2"/>
          <rect x="13" y="37" width="22" height="9" rx="1.5" fill="#0284c7" opacity="0.88"/>
          <text x="24" y="43.5" text-anchor="middle" font-size="6.2" font-weight="800" fill="#fff" font-family="sans-serif">PRIOK</text>
          <!-- Lampu rem -->
          <rect class="brake-glow" x="12" y="63.5" width="7" height="3.2" rx="1.2" fill="#ef4444"/>
          <rect class="brake-glow" x="29" y="63.5" width="7" height="3.2" rx="1.2" fill="#ef4444"/>
        </svg>`;
    case "mobil":
    default:
      return `
        <svg viewBox="0 0 48 68" aria-hidden="true">
          <defs>
            <linearGradient id="carPaint" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stop-color="#cbd5e1"/>
              <stop offset="22%" stop-color="#f8fafc"/>
              <stop offset="50%" stop-color="#ffffff"/>
              <stop offset="78%" stop-color="#e2e8f0"/>
              <stop offset="100%" stop-color="#94a3b8"/>
            </linearGradient>
            <linearGradient id="carGlass" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#0f172a"/>
              <stop offset="50%" stop-color="#1e293b"/>
              <stop offset="100%" stop-color="#0f172a"/>
            </linearGradient>
          </defs>
          <!-- Ban -->
          <rect x="7.5" y="13" width="4.5" height="10" rx="2" fill="#0f172a"/>
          <rect x="36" y="13" width="4.5" height="10" rx="2" fill="#0f172a"/>
          <rect x="7.5" y="45" width="4.5" height="10" rx="2" fill="#0f172a"/>
          <rect x="36" y="45" width="4.5" height="10" rx="2" fill="#0f172a"/>
          <!-- Spion -->
          <rect x="6" y="23" width="5" height="3.2" rx="1.4" fill="#cbd5e1" stroke="#475569" stroke-width="0.7"/>
          <rect x="37" y="23" width="5" height="3.2" rx="1.4" fill="#cbd5e1" stroke="#475569" stroke-width="0.7"/>
          <!-- Bodi utama -->
          <path d="M11 16 C11 6.5, 37 6.5, 37 16 L38 51 C38 61, 10 61, 10 51 Z" fill="url(#carPaint)" stroke="#475569" stroke-width="1.2"/>
          <!-- Garis kap mesin -->
          <path d="M16 11 L17 20 M32 11 L31 20" stroke="#94a3b8" stroke-width="0.8" opacity="0.7"/>
          <!-- Kaca depan -->
          <path d="M13 21 Q24 16.8 35 21 L33 30 Q24 27.6 15 30 Z" fill="url(#carGlass)"/>
          <path d="M15.5 21.8 Q24 18.8 32.5 21.8" fill="none" stroke="rgba(255,255,255,0.42)" stroke-width="1.4" stroke-linecap="round"/>
          <!-- Atap & panoramic sunroof -->
          <rect x="14.5" y="29" width="19" height="19" rx="3.5" fill="#f8fafc" stroke="#cbd5e1" stroke-width="0.8"/>
          <rect x="17" y="32" width="14" height="10" rx="2" fill="#0f172a" opacity="0.86"/>
          <line x1="16" y1="31" x2="16" y2="46" stroke="#64748b" stroke-width="1.1"/>
          <line x1="32" y1="31" x2="32" y2="46" stroke="#64748b" stroke-width="1.1"/>
          <!-- Kaca belakang -->
          <path d="M15.2 48 Q24 50.2 32.8 48 L34.2 54 Q24 56.2 13.8 54 Z" fill="url(#carGlass)"/>
          <!-- Lampu depan LED -->
          <path d="M12.5 9.5 Q16 7.5 19 9" fill="none" stroke="#fef08a" stroke-width="2.6" stroke-linecap="round"/>
          <path d="M29 9 Q32 7.5 35.5 9.5" fill="none" stroke="#fef08a" stroke-width="2.6" stroke-linecap="round"/>
          <!-- Lampu rem belakang -->
          <rect class="brake-glow" x="12" y="57" width="8.5" height="3.2" rx="1.4" fill="#ef4444"/>
          <rect class="brake-glow" x="27.5" y="57" width="8.5" height="3.2" rx="1.4" fill="#ef4444"/>
          <rect class="brake-glow" x="20" y="57.6" width="8" height="2" rx="1" fill="#f87171"/>
        </svg>`;
  }
}

// Buat sprite kendaraan AI di offscreen canvas untuk layer WebGL symbol
function createVehicleCanvas(kind, bodyColor, roofColor = "#f8fafc") {
  const c = document.createElement("canvas");
  c.width = 48;
  c.height = 68;
  const ctx = c.getContext("2d");

  // Bayangan
  ctx.fillStyle = "rgba(15,23,42,0.34)";
  ctx.beginPath();
  ctx.roundRect(12, 10, 26, 52, 8);
  ctx.fill();

  if (kind === "motor") {
    ctx.fillStyle = bodyColor;
    ctx.beginPath();
    ctx.roundRect(18, 16, 12, 34, 6);
    ctx.fill();
    ctx.fillStyle = "#0f172a";
    ctx.beginPath();
    ctx.arc(24, 29, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fef08a";
    ctx.fillRect(21.5, 16, 5, 3);
    ctx.fillStyle = "#ef4444";
    ctx.fillRect(21, 47.5, 6, 2.5);
  } else if (kind === "truck" || kind === "bus") {
    // Kepala / bodi panjang
    ctx.fillStyle = bodyColor;
    ctx.beginPath();
    ctx.roundRect(9, 6, 30, 56, 5);
    ctx.fill();
    ctx.strokeStyle = "rgba(15,23,42,0.65)";
    ctx.lineWidth = 2;
    ctx.stroke();

    if (kind === "truck") {
      ctx.fillStyle = "#f1f5f9";
      ctx.beginPath();
      ctx.roundRect(10.5, 22, 27, 38, 2);
      ctx.fill();
    }
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(12, 10, 24, 6.5);
    ctx.fillStyle = "#fef08a";
    ctx.fillRect(11, 6, 6, 3);
    ctx.fillRect(31, 6, 6, 3);
    ctx.fillStyle = "#ef4444";
    ctx.fillRect(11, 60, 7, 2.5);
    ctx.fillRect(30, 60, 7, 2.5);
  } else {
    // Mobil / Bajaj
    const w = kind === "bajaj" ? 24 : 28;
    const x = (48 - w) / 2;
    ctx.fillStyle = bodyColor;
    ctx.beginPath();
    ctx.roundRect(x, 10, w, 48, 8);
    ctx.fill();
    ctx.strokeStyle = "rgba(15,23,42,0.65)";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Kaca depan & belakang
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(x + 3.5, 19, w - 7, 7);
    ctx.fillRect(x + 4, 42, w - 8, 5);

    // Atap
    ctx.fillStyle = roofColor;
    ctx.beginPath();
    ctx.roundRect(x + 4, 26, w - 8, 16, 3);
    ctx.fill();

    // Lampu
    ctx.fillStyle = "#fef08a";
    ctx.fillRect(x + 3, 10, 6, 2.8);
    ctx.fillRect(x + w - 9, 10, 6, 2.8);
    ctx.fillStyle = "#ef4444";
    ctx.fillRect(x + 3, 55.5, 6, 2.5);
    ctx.fillRect(x + w - 9, 55.5, 6, 2.5);
  }
  return c;
}

function registerVehicleSprites() {
  const defs = [
    ["ai-car-white", "car", "#f8fafc", "#e2e8f0"],
    ["ai-car-blue", "car", "#38bdf8", "#0284c7"],
    ["ai-car-silver", "car", "#cbd5e1", "#94a3b8"],
    ["ai-motor", "motor", "#22c55e", "#15803d"],
    ["ai-bajaj", "bajaj", "#0ea5e9", "#0369a1"],
    ["ai-bus", "bus", "#facc15", "#eab308"],
    ["ai-truck", "truck", "#dc2626", "#f1f5f9"],
  ];
  for (const [id, kind, body, roof] of defs) {
    if (map.hasImage(id)) continue;
    const canvas = createVehicleCanvas(kind, body, roof);
    const ctx = canvas.getContext("2d");
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    map.addImage(id, imgData, { pixelRatio: 2 });
  }
}

// Audio synthesizer opsional (engine hum + klakson + chime)
class SoundFX {
  constructor() {
    this.enabled = false;
    this.ctx = null;
    this.engineOsc = null;
    this.engineSub = null;
    this.engineFilter = null;
    this.engineGain = null;
    this.ambienceGain = null;
    this.nextDistantHornAt = 0;
  }

  _initGraph() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();

    // Engine SUV (sawtooth terfilter + sub triangle untuk suara mesin halus berisi)
    this.engineOsc = this.ctx.createOscillator();
    this.engineSub = this.ctx.createOscillator();
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineGain = this.ctx.createGain();
    this.engineOsc.type = "sawtooth";
    this.engineSub.type = "triangle";
    this.engineOsc.frequency.value = 58;
    this.engineSub.frequency.value = 29;
    this.engineFilter.type = "lowpass";
    this.engineFilter.frequency.value = 220;
    this.engineGain.gain.value = 0.0001;
    this.engineOsc.connect(this.engineFilter);
    this.engineSub.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.ctx.destination);
    this.engineOsc.start();
    this.engineSub.start();

    // Ambience kota Jakarta (brown noise lembut disaring = deru aspal & lalu lintas jauh)
    const bufLen = this.ctx.sampleRate * 3;
    const buffer = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufLen; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.02 * white) / 1.02;
      lastOut = data[i];
      data[i] *= 2.4;
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const ambFilter = this.ctx.createBiquadFilter();
    ambFilter.type = "bandpass";
    ambFilter.frequency.value = 240;
    ambFilter.Q.value = 0.65;
    this.ambienceGain = this.ctx.createGain();
    this.ambienceGain.gain.value = 0.0001;
    noise.connect(ambFilter);
    ambFilter.connect(this.ambienceGain);
    this.ambienceGain.connect(this.ctx.destination);
    noise.start();
    this.nextDistantHornAt = performance.now() + 9000;
  }

  toggle() {
    this.enabled = !this.enabled;
    if (this.enabled && !this.ctx) {
      this._initGraph();
    }
    if (this.enabled && this.ctx?.state === "suspended") {
      this.ctx.resume();
    }
    if (this.ctx) {
      const now = this.ctx.currentTime;
      if (!this.enabled) {
        this.engineGain?.gain.setTargetAtTime(0.0001, now, 0.06);
        this.ambienceGain?.gain.setTargetAtTime(0.0001, now, 0.08);
      } else {
        this.ambienceGain?.gain.setTargetAtTime(0.032, now, 0.25);
      }
    }
    return this.enabled;
  }

  updateEngine(speedRatio, is3d = false) {
    if (!this.enabled || !this.ctx || !this.engineOsc || !this.engineGain) return;
    const now = this.ctx.currentTime;
    const r = Math.min(1.15, Math.max(0, speedRatio));
    // Pola pergantian gigi otomatis sederhana (1 -> 2 -> 3 -> 4)
    const gearCycle = (r * 3.2) % 1;
    const basePitch = 52 + gearCycle * 48 + r * 38;
    const vol = 0.011 + r * 0.024;
    this.engineOsc.frequency.setTargetAtTime(basePitch, now, 0.07);
    this.engineSub.frequency.setTargetAtTime(basePitch * 0.5, now, 0.07);
    this.engineFilter.frequency.setTargetAtTime(is3d ? 260 + r * 380 : 180 + r * 240, now, 0.08);
    this.engineGain.gain.setTargetAtTime(vol, now, 0.08);
    this.ambienceGain?.gain.setTargetAtTime(is3d ? 0.045 + r * 0.018 : 0.024, now, 0.2);

    // Klakson jauh suasana Jakarta sesekali
    if (is3d && performance.now() > this.nextDistantHornAt) {
      this.nextDistantHornAt = performance.now() + 11000 + Math.random() * 14000;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(360 + Math.random() * 90, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.009, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.24);
    }
  }

  bump() {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.14);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.18);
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

  pickup() {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    [440, 587.33].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + i * 0.09);
      gain.gain.setValueAtTime(0.001, now + i * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.065, now + i * 0.09 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.09 + 0.22);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + i * 0.09);
      osc.stop(now + i * 0.09 + 0.24);
    });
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
  bearing: CONFIG.startBearing,
  speed: 0,
  steerVisual: 0,
  cameraMode: "chase", // "chase" | "cockpit" | "top"
  mapStyleMode: "street", // "street" | "satellite"
  simHour: 17.5,
  syncLiveWib: false,
  theme: "day",
  keys: new Set(),
  pendingOrder: null,
  mission: null,
  detailLandmark: null,
  lastTrafficPaint: 0,
  lastHudUpdate: 0,
  usedFallbackStyle: false,
  followPlayer: true,
  roadMode: true,
  autoDrive: false,
  routeCoords: [],
  routeTargetKey: "",
  routeFetchSeq: 0,
  routeWaypointIdx: 0,
  lastBumpAt: 0,
  lastBumpToastAt: 0,
  roadLayerIds: [],
  buildingLayerIds: [],
  waterLayerIds: [],
  is3dMode: false,
  roadLevel: 0, // 0 = jalan bawah (arteri), 1 = tol layang (atas)
};

let drive3d = null;

const traffic = new TrafficEngine();
const sfx = new SoundFX();

const els = {
  loadingOverlay: document.getElementById("loadingOverlay"),
  atmosphereOverlay: document.getElementById("atmosphereOverlay"),
  toast: document.getElementById("toast"),
  avgTrafficDot: document.getElementById("avgTrafficDot"),
  avgTrafficText: document.getElementById("avgTrafficText"),
  earningsValue: document.getElementById("earningsValue"),
  ordersDoneValue: document.getElementById("ordersDoneValue"),
  missionBanner: document.getElementById("missionBanner"),
  missionPhaseBadge: document.getElementById("missionPhaseBadge"),
  missionArrow: document.getElementById("missionArrow"),
  missionText: document.getElementById("missionText"),
  missionSub: document.getElementById("missionSub"),
  missionMeta: document.getElementById("missionMeta"),
  missionTimer: document.getElementById("missionTimer"),
  btnAutoDrive: document.getElementById("btnAutoDrive"),
  btnCancelMission: document.getElementById("btnCancelMission"),
  incidentTicker: document.getElementById("incidentTicker"),
  incidentText: document.getElementById("incidentText"),
  btn3dDrive: document.getElementById("btn3dDrive"),
  drive3dIcon: document.getElementById("drive3dIcon"),
  drive3dLabel: document.getElementById("drive3dLabel"),
  btnGfxQuality: document.getElementById("btnGfxQuality"),
  gfxQualityLabel: document.getElementById("gfxQualityLabel"),
  drive3dStage: document.getElementById("drive3dStage"),
  drive3dStatus: document.getElementById("drive3dStatus"),
  minimapCanvas: document.getElementById("minimapCanvas"),
  btnRoadMode: document.getElementById("btnRoadMode"),
  roadModeIcon: document.getElementById("roadModeIcon"),
  roadModeLabel: document.getElementById("roadModeLabel"),
  btnMapStyle: document.getElementById("btnMapStyle"),
  mapStyleIcon: document.getElementById("mapStyleIcon"),
  mapStyleLabel: document.getElementById("mapStyleLabel"),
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
  speedArc: document.getElementById("speedArc"),
  speedValue: document.getElementById("speedValue"),
  gearIndicator: document.getElementById("gearIndicator"),
  roadName: document.getElementById("roadName"),
  roadLevelBadge: document.getElementById("roadLevelBadge"),
  btnLevelToggle: document.getElementById("btnLevelToggle"),
  roadTrafficDot: document.getElementById("roadTrafficDot"),
  roadTrafficText: document.getElementById("roadTrafficText"),
  xpValue: document.getElementById("xpValue"),
  distValue: document.getElementById("distValue"),
  clockDisplay: document.getElementById("clockDisplay"),
  timeSlider: document.getElementById("timeSlider"),
  btnSyncWib: document.getElementById("btnSyncWib"),
  orderOfferDialog: document.getElementById("orderOfferDialog"),
  orderTypeBadge: document.getElementById("orderTypeBadge"),
  orderFareAmount: document.getElementById("orderFareAmount"),
  orderXpBadge: document.getElementById("orderXpBadge"),
  orderBonusHint: document.getElementById("orderBonusHint"),
  orderPickupLabel: document.getElementById("orderPickupLabel"),
  orderPickupName: document.getElementById("orderPickupName"),
  orderDropoffLabel: document.getElementById("orderDropoffLabel"),
  orderDropoffName: document.getElementById("orderDropoffName"),
  orderPersonLabel: document.getElementById("orderPersonLabel"),
  orderPersonName: document.getElementById("orderPersonName"),
  orderTotalDist: document.getElementById("orderTotalDist"),
  orderNoteBox: document.getElementById("orderNoteBox"),
  btnSkipOrder: document.getElementById("btnSkipOrder"),
  btnAcceptOrder: document.getElementById("btnAcceptOrder"),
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
function showToast(msg, duration = 2700) {
  els.toast.textContent = msg;
  els.toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.remove("show"), duration);
}

// Style builders (3D Peta Nyata, Satelit Asli Hybrid, dan Fallback CARTO)
function buildSatelliteStyle() {
  return {
    version: 8,
    sources: {
      "esri-sat": {
        type: "raster",
        tiles: [CONFIG.satelliteTiles],
        tileSize: 256,
        attribution: "Imagery © Esri, Maxar, Earthstar Geographics",
      },
      "esri-roads": {
        type: "raster",
        tiles: [CONFIG.satelliteLabelsTiles],
        tileSize: 256,
      },
      "esri-places": {
        type: "raster",
        tiles: [CONFIG.satellitePlacesTiles],
        tileSize: 256,
      },
    },
    layers: [
      { id: "esri-sat-layer", type: "raster", source: "esri-sat" },
      {
        id: "esri-roads-layer",
        type: "raster",
        source: "esri-roads",
        paint: { "raster-opacity": 0.72 },
      },
      {
        id: "esri-places-layer",
        type: "raster",
        source: "esri-places",
        paint: { "raster-opacity": 0.85 },
      },
    ],
  };
}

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

function getActiveStyleTarget() {
  if (state.mapStyleMode === "satellite") return buildSatelliteStyle();
  const isNight = state.theme === "night";
  if (state.usedFallbackStyle) return buildRasterFallbackStyle(isNight);
  return isNight ? CONFIG.nightStyleUrl : CONFIG.dayStyleUrl;
}

// Inisialisasi MapLibre GL JS
const map = new maplibregl.Map({
  container: "map",
  style: getActiveStyleTarget(),
  center: [state.lng, state.lat],
  zoom: 15.5,
  pitch: 60,
  bearing: state.bearing,
  maxBounds: CONFIG.bounds,
  antialias: true,
  attributionControl: true,
});

map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "bottom-right");

// Player DOM marker (kendaraan SVG detail + lampu + badge penumpang + klakson ring)
const playerEl = document.createElement("div");
playerEl.className = "player-marker";
playerEl.innerHTML = `
  <div class="horn-ring"></div>
  <div class="player-headlight-cone"></div>
  <div class="player-vehicle-rig" id="playerVehicleRig">
    ${buildVehicleSVG(state.progress.vehicleId)}
    <div class="passenger-badge" id="passengerBadge" title="Penumpang / Pesanan di dalam kendaraan">✓</div>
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
  const m = state.mission;
  for (const lm of LANDMARKS) {
    const entry = landmarkMarkers.get(lm.id);
    if (!entry) continue;
    entry.el.classList.toggle("discovered", state.progress.discovered.includes(lm.id));
    entry.el.classList.toggle("pickup-target", Boolean(m && m.phase === "pickup" && m.pickupId === lm.id));
    entry.el.classList.toggle("dropoff-target", Boolean(m && m.phase === "dropoff" && m.dropoffId === lm.id));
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

// Perkuat tampilan atmosfer, langit & gedung 3D pada peta vektor
function enhanceRealism() {
  if (typeof map.setSky === "function") {
    const isNight = state.theme === "night";
    try {
      map.setSky({
        "sky-color": isNight ? "#0b1220" : "#bae6fd",
        "sky-horizon-blend": 0.48,
        "horizon-color": isNight ? "#1e293b" : "#f8fafc",
        "horizon-fog-blend": 0.65,
        "fog-color": isNight ? "#0f172a" : "#e2e8f0",
        "fog-ground-blend": 0.45,
      });
    } catch {
      // abaikan jika style tidak mendukung sky
    }
  }

  // Sedikit tingkatkan saturasi/kontras gedung 3D jika layer tersedia
  const layers = map.getStyle()?.layers || [];
  for (const l of layers) {
    if (l.type === "fill-extrusion") {
      try {
        map.setPaintProperty(l.id, "fill-extrusion-opacity", state.theme === "night" ? 0.9 : 0.92);
        map.setPaintProperty(
          l.id,
          "fill-extrusion-vertical-gradient",
          true
        );
      } catch {
        // skip
      }
    }
  }
}

// Indeks layer jalan, gedung, dan air nyata dari style vector OpenFreeMap
function indexVectorLayers() {
  state.roadLayerIds = [];
  state.buildingLayerIds = [];
  state.waterLayerIds = [];
  const layers = map.getStyle()?.layers || [];
  for (const l of layers) {
    const sl = l["source-layer"] || "";
    const id = l.id || "";
    if (
      (sl === "transportation" || /road|highway|street|bridge|tunnel|trunk|motorway|primary|secondary|tertiary/i.test(id)) &&
      (l.type === "line" || l.type === "fill") &&
      !/label|name|shield|railway|rail|transit|traffic-lines|mission-route/i.test(id)
    ) {
      state.roadLayerIds.push(id);
    } else if (
      (sl === "building" || /building/i.test(id)) &&
      (l.type === "fill-extrusion" || l.type === "fill")
    ) {
      state.buildingLayerIds.push(id);
    } else if (
      (sl === "water" || /\bwater\b|river|canal|ocean/i.test(id)) &&
      l.type === "fill"
    ) {
      state.waterLayerIds.push(id);
    }
  }
}

function probeRealSurface(lng, lat) {
  if (state.roadLayerIds.length === 0 && state.buildingLayerIds.length === 0) {
    return { available: false, onRoad: true, hitBuilding: false, hitWater: false };
  }
  const pt = map.project([lng, lat]);
  const r = 10; // radius kotak sensor kecil (~10px) agar 60 FPS ringan
  const bbox = [
    [pt.x - r, pt.y - r],
    [pt.x + r, pt.y + r],
  ];

  const onRoad =
    state.roadLayerIds.length > 0 &&
    map.queryRenderedFeatures(bbox, { layers: state.roadLayerIds }).length > 0;
  const hitBuilding =
    state.buildingLayerIds.length > 0 &&
    map.queryRenderedFeatures(bbox, { layers: state.buildingLayerIds }).length > 0;
  const hitWater =
    state.waterLayerIds.length > 0 &&
    map.queryRenderedFeatures(bbox, { layers: state.waterLayerIds }).length > 0;

  return { available: true, onRoad, hitBuilding, hitWater };
}

function isSurfaceBlocked(probe) {
  if (!probe.available) return false;
  // Di atas jembatan/jalan selalu boleh lewat walaupun di atas kanal/sungai!
  if (probe.onRoad) return false;
  return probe.hitBuilding || probe.hitWater;
}

function triggerBumpFeedback(reason) {
  const now = performance.now();
  if (now - state.lastBumpAt > 360) {
    state.lastBumpAt = now;
    sfx.bump();
    playerEl.classList.remove("bumped");
    void playerEl.offsetWidth;
    playerEl.classList.add("bumped");
  }
  if (now - state.lastBumpToastAt > 2400) {
    state.lastBumpToastAt = now;
    showToast(reason, 1400);
  }
}

// Coba melangkah maju, lalu geser mulus di sepanjang tepi jalan jika mentok gedung/kanal
function tryMoveWithRoadConstraint(curLng, curLat, headingDeg, stepDist) {
  const radOf = (deg) => (deg * Math.PI) / 180;
  const clampCoord = (lng, lat) => [
    Math.max(CONFIG.bounds[0][0] + 0.01, Math.min(CONFIG.bounds[1][0] - 0.01, lng)),
    Math.max(CONFIG.bounds[0][1] + 0.01, Math.min(CONFIG.bounds[1][1] - 0.01, lat)),
  ];

  const [directLng, directLat] = clampCoord(
    curLng + Math.sin(radOf(headingDeg)) * stepDist,
    curLat + Math.cos(radOf(headingDeg)) * stepDist
  );

  if (!state.roadMode) {
    return { lng: directLng, lat: directLat, blocked: false, slid: false, hitRoad: true };
  }

  const directProbe = probeRealSurface(directLng, directLat);
  if (!directProbe.available || !isSurfaceBlocked(directProbe)) {
    return {
      lng: directLng,
      lat: directLat,
      blocked: false,
      slid: false,
      hitRoad: directProbe.onRoad,
    };
  }

  // Jika posisi sekarang sendiri sudah terlanjur terjepit di gedung/air, izinkan keluar bebas
  const curProbe = probeRealSurface(curLng, curLat);
  if (isSurfaceBlocked(curProbe)) {
    return { lng: directLng, lat: directLat, blocked: false, slid: false, hitRoad: false };
  }

  // Uji sudut slide mengikuti tikungan jalan agar tidak langsung berhenti mendadak
  const slideAngles = [18, -18, 36, -36, 56, -56, 76, -76];
  for (const delta of slideAngles) {
    const testHeading = (headingDeg + delta + 360) % 360;
    const [slLng, slLat] = clampCoord(
      curLng + Math.sin(radOf(testHeading)) * stepDist * 0.72,
      curLat + Math.cos(radOf(testHeading)) * stepDist * 0.72
    );
    const p = probeRealSurface(slLng, slLat);
    if (!isSurfaceBlocked(p)) {
      return {
        lng: slLng,
        lat: slLat,
        blocked: false,
        slid: true,
        hitRoad: p.onRoad,
        slideBearing: testHeading,
      };
    }
  }

  return {
    lng: curLng,
    lat: curLat,
    blocked: true,
    slid: false,
    reason: directProbe.hitWater
      ? "🌊 Pinggir kanal/air — belok ke jalan atau jembatan!"
      : "🏢 Ada bangunan — ikuti jalur jalan!",
  };
}

// Ambil rute jalan nyata dari OSRM (gratis, tanpa API key) dengan fallback ke corridor Dijkstra
async function fetchRealRoadRoute(fromCoord, toCoord, targetKey) {
  const seq = ++state.routeFetchSeq;
  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${fromCoord[0].toFixed(5)},${fromCoord[1].toFixed(5)};${toCoord[0].toFixed(5)},${toCoord[1].toFixed(5)}?overview=full&geometries=geojson`;
    const res = await fetch(url);
    if (!res.ok) throw new Error("OSRM HTTP error");
    const data = await res.json();
    const coords = data?.routes?.[0]?.geometry?.coordinates;
    if (seq !== state.routeFetchSeq) return; // request sudah usang
    if (Array.isArray(coords) && coords.length >= 2) {
      state.routeCoords = coords;
      state.routeTargetKey = targetKey;
      state.routeWaypointIdx = 0;
      const routeSrc = map.getSource("mission-route");
      if (routeSrc) {
        routeSrc.setData({
          type: "FeatureCollection",
          features: [
            {
              type: "Feature",
              geometry: { type: "LineString", coordinates: coords },
            },
          ],
        });
      }
      return;
    }
  } catch {
    // fallback otomatis ke koridor lokal
  }
  if (seq === state.routeFetchSeq) {
    const fallback = traffic.buildRouteCoords(fromCoord, toCoord);
    state.routeCoords = fallback;
    state.routeTargetKey = targetKey;
    state.routeWaypointIdx = 0;
    const routeSrc = map.getSource("mission-route");
    if (routeSrc) {
      routeSrc.setData({
        type: "FeatureCollection",
        features: [
          {
            type: "Feature",
            geometry: { type: "LineString", coordinates: fallback },
          },
        ],
      });
    }
  }
}

// Pasang layer traffic, kendaraan AI bersprite, & rute navigasi misi
function setupCustomLayers() {
  indexVectorLayers();
  try {
    registerVehicleSprites();
  } catch {
    // fallback silently jika image sprite sudah ada
  }
  try {
    enhanceRealism();
  } catch {
    // fallback silently jika style tidak mendukung sky/extrusion
  }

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
      paint: { "raster-opacity": 0.72 },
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
        "line-width": ["interpolate", ["linear"], ["zoom"], 10, 6, 15, 11, 18, 18],
        "line-opacity": state.mapStyleMode === "satellite" ? 0.28 : 0.16,
        "line-blur": 3,
      },
    });

    map.addLayer({
      id: "traffic-elevated-casing",
      type: "line",
      source: "traffic-lines",
      filter: ["==", ["get", "elevation"], 1],
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": "#0f172a",
        "line-width": ["interpolate", ["linear"], ["zoom"], 10, 6.5, 15, 11.5, 18, 17],
        "line-opacity": 0.72,
      },
    });

    map.addLayer({
      id: "traffic-lines-core",
      type: "line",
      source: "traffic-lines",
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": ["get", "color"],
        "line-width": ["interpolate", ["linear"], ["zoom"], 10, 2.5, 15, 4.4, 18, 7],
        "line-opacity": state.mapStyleMode === "satellite" ? 0.88 : 0.72,
      },
    });
  }

  if (!map.getSource("ai-vehicles")) {
    map.addSource("ai-vehicles", {
      type: "geojson",
      data: traffic.getAiVehiclesGeoJSON(),
    });

    // Kendaraan AI memakai sprite berarah mengikuti lajur
    map.addLayer({
      id: "ai-vehicles-layer",
      type: "symbol",
      source: "ai-vehicles",
      minzoom: 12,
      layout: {
        "icon-image": ["get", "sprite"],
        "icon-size": ["interpolate", ["linear"], ["zoom"], 12, 0.34, 15, ["get", "size"], 17, 1.05],
        "icon-rotate": ["get", "bearing"],
        "icon-rotation-alignment": "map",
        "icon-pitch-alignment": "map",
        "icon-allow-overlap": true,
        "icon-ignore-placement": true,
      },
    });
  }

  if (!map.getSource("mission-route")) {
    map.addSource("mission-route", {
      type: "geojson",
      data: { type: "FeatureCollection", features: [] },
    });

    map.addLayer({
      id: "mission-route-casing",
      type: "line",
      source: "mission-route",
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": "#0f172a",
        "line-width": 9.5,
        "line-opacity": 0.65,
      },
    });

    map.addLayer({
      id: "mission-route-layer",
      type: "line",
      source: "mission-route",
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": state.mission?.phase === "dropoff" ? "#22c55e" : "#38bdf8",
        "line-width": 5.5,
        "line-dasharray": [2.2, 1.4],
        "line-opacity": 0.98,
      },
    });
  }
}

function ensureCustomLayers() {
  if (!map.getSource("traffic-lines") || !map.getSource("ai-vehicles") || !map.getSource("mission-route")) {
    try {
      setupCustomLayers();
      if (state.mission) state.mission.routeKey = "";
      updateMissionRouteAndCheck(true);
    } catch {
      // tunggu event style.load berikutnya
    }
  }
}

map.on("style.load", () => {
  setupCustomLayers();
  if (state.mission) state.mission.routeKey = "";
  updateMissionRouteAndCheck(true);
  els.loadingOverlay.classList.add("done");
});

map.on("styledata", ensureCustomLayers);

map.on("error", () => {
  if (state.mapStyleMode === "street" && !state.usedFallbackStyle) {
    state.usedFallbackStyle = true;
    map.setStyle(buildRasterFallbackStyle(state.theme === "night"), { diff: false });
    els.loadingOverlay.classList.add("done");
  }
});

setTimeout(() => {
  els.loadingOverlay.classList.add("done");
}, 4500);

map.on("dragstart", () => {
  state.followPlayer = false;
});

function reloadMapStyle() {
  map.setStyle(getActiveStyleTarget(), { diff: false });
  map.once("style.load", () => {
    setupCustomLayers();
    const lineSrc = map.getSource("traffic-lines");
    if (lineSrc) lineSrc.setData(traffic.getLinesGeoJSON());
    const aiSrc = map.getSource("ai-vehicles");
    if (aiSrc) aiSrc.setData(traffic.getAiVehiclesGeoJSON());
    if (state.mission) state.mission.routeKey = "";
    updateMissionRouteAndCheck(true);
  });
}

function updateAtmosphere(hour) {
  let period = "day";
  if (hour >= 18.6 || hour < 5.5) period = "night";
  else if (hour >= 16.5 && hour < 18.6) period = "golden";
  else if (hour >= 5.5 && hour < 7.2) period = "dawn";
  els.atmosphereOverlay.dataset.period = period;
}

function updateThemeFromHour(hour) {
  updateAtmosphere(hour);
  const isNight = hour >= 18.6 || hour < 5.5;
  const nextTheme = isNight ? "night" : "day";
  if (nextTheme === state.theme) return;
  state.theme = nextTheme;
  document.documentElement.dataset.theme = nextTheme;
  if (state.mapStyleMode === "street") {
    reloadMapStyle();
  }
}

// UI Render helpers
function syncVehicleUI() {
  const v = getCurrentVehicle();
  els.currentVehicleIcon.textContent = v.icon;
  els.currentVehicleName.textContent = v.shortName;
  const rig = document.getElementById("playerVehicleRig");
  if (rig) {
    rig.innerHTML = `${buildVehicleSVG(v.id)}<div class="passenger-badge" id="passengerBadge" title="Penumpang / Pesanan aktif">✓</div>`;
  }
  if (drive3d) drive3d.setVehicle(v.id);
}

function syncWalletUI() {
  els.earningsValue.textContent = formatRupiah(state.progress.earnings);
  els.ordersDoneValue.textContent = String(state.progress.ordersDone);
}

function renderGarageDialog() {
  els.vehicleGrid.innerHTML = VEHICLES.map((v) => {
    const selected = v.id === state.progress.vehicleId;
    const speedPct = Math.round((v.maxSpeed / 0.00034) * 100);
    const slipPct = Math.round((1 - v.trafficPenalty) * 100 + 18);
    const farePct = Math.round((v.fareMultiplier / 1.7) * 100);
    return `
      <button type="button" class="select-card ${selected ? "selected" : ""}" data-vehicle-id="${v.id}">
        <div class="select-card-head">
          <span class="select-card-icon">${v.icon}</span>
          <div>
            <div class="select-card-title">${v.name}</div>
            <div style="font-size:10.5px;color:var(--accent);font-weight:700;">${v.capacityLabel}</div>
          </div>
        </div>
        <p class="select-card-desc">${v.desc}</p>
        <div class="stat-bars">
          <div class="stat-row"><span>Kecepatan</span><div class="bar-track"><div class="bar-fill" style="width:${Math.min(100, speedPct)}%"></div></div></div>
          <div class="stat-row"><span>Anti Macet</span><div class="bar-track"><div class="bar-fill" style="width:${Math.min(100, slipPct)}%;background:#16a34a"></div></div></div>
          <div class="stat-row"><span>Tarif Argo</span><div class="bar-track"><div class="bar-fill" style="width:${Math.min(100, farePct)}%;background:#f59e0b"></div></div></div>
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
  const cam = getCameraSettings();
  map.flyTo({
    center: [lng, lat],
    zoom: cam.zoom,
    pitch: cam.pitch,
    bearing: state.cameraMode === "top" ? 0 : state.bearing,
    duration: 900,
  });
  if (label) showToast(`📍 Berpindah ke ${label}`);
}

// Generator Orderan (Jemput Penumpang / Antar Makanan / Kirim Paket)
function generateOrderOffer() {
  const types = ["ride", "food", "package"];
  const kind = types[Math.floor(Math.random() * types.length)];

  // Pilih titik jemput yang tidak terlalu jauh tapi juga menarik (> 450m)
  let pickupCandidates = LANDMARKS.filter((lm) => {
    const d = distanceMeters(state.lng, state.lat, lm.coords[0], lm.coords[1]);
    return d >= 450 && d <= 8500;
  });
  if (pickupCandidates.length === 0) pickupCandidates = LANDMARKS;
  const pickup = pickupCandidates[Math.floor(Math.random() * pickupCandidates.length)];

  // Pilih tujuan antar yang berbeda & cukup jauh (> 1.4 km)
  let dropCandidates = LANDMARKS.filter((lm) => {
    if (lm.id === pickup.id) return false;
    return distanceMeters(pickup.coords[0], pickup.coords[1], lm.coords[0], lm.coords[1]) >= 1400;
  });
  if (dropCandidates.length === 0) {
    dropCandidates = LANDMARKS.filter((lm) => lm.id !== pickup.id);
  }
  const dropoff = dropCandidates[Math.floor(Math.random() * dropCandidates.length)];

  const v = getCurrentVehicle();
  const dPickupKm = distanceMeters(state.lng, state.lat, pickup.coords[0], pickup.coords[1]) / 1000;
  const dDropKm = distanceMeters(pickup.coords[0], pickup.coords[1], dropoff.coords[0], dropoff.coords[1]) / 1000;
  const totalKm = dPickupKm + dDropKm;

  const baseFare = kind === "ride" ? 10000 : kind === "food" ? 9000 : 11000;
  const fare = Math.round(((baseFare + totalKm * 3600) * v.fareMultiplier) / 500) * 500;
  const bonusFare = Math.round((fare * 0.25) / 500) * 500;
  const rewardXp = Math.round(90 + totalKm * 32);
  const bonusSeconds = Math.round(45 + totalKm * 18);

  if (kind === "ride") {
    const cust = MISSION_CUSTOMERS[Math.floor(Math.random() * MISSION_CUSTOMERS.length)];
    return {
      kind,
      badge: "JEMPUT PENUMPANG",
      title: "Orderan Ride Masuk!",
      pickupLabel: "Titik Jemput",
      dropoffLabel: "Tujuan Antar",
      personLabel: "Penumpang",
      personName: cust.name,
      note: cust.note,
      pickup,
      dropoff,
      totalKm,
      fare,
      bonusFare,
      rewardXp,
      bonusSeconds,
    };
  }
  if (kind === "food") {
    const food = FOOD_ORDERS[Math.floor(Math.random() * FOOD_ORDERS.length)];
    const cust = MISSION_CUSTOMERS[Math.floor(Math.random() * MISSION_CUSTOMERS.length)];
    return {
      kind,
      badge: "ANTAR MAKANAN",
      title: `Pesanan: ${food.item}`,
      pickupLabel: `Ambil Pesanan (Area ${pickup.district})`,
      dropoffLabel: `Antar ke ${cust.name}`,
      personLabel: "Pemesan",
      personName: cust.name,
      note: `Menu: ${food.item} dari resto terdekat di ${pickup.name}. Jaga biar tetap hangat ya!`,
      pickup,
      dropoff,
      totalKm,
      fare,
      bonusFare,
      rewardXp,
      bonusSeconds,
    };
  }
  const pkg = PACKAGE_ORDERS[Math.floor(Math.random() * PACKAGE_ORDERS.length)];
  const recipient = MISSION_CUSTOMERS[Math.floor(Math.random() * MISSION_CUSTOMERS.length)];
  return {
    kind,
    badge: "KIRIM PAKET",
    title: `Kurir: ${pkg.item}`,
    pickupLabel: `Titik Ambil Paket (${pickup.district})`,
    dropoffLabel: `Penerima: ${recipient.name}`,
    personLabel: "Penerima",
    personName: recipient.name,
    note: `Muatan: ${pkg.item} dari ${pickup.name}. Antar dengan hati-hati ke lokasi tujuan.`,
    pickup,
    dropoff,
    totalKm,
    fare,
    bonusFare,
    rewardXp,
    bonusSeconds,
  };
}

function openOrderOfferDialog() {
  const offer = generateOrderOffer();
  state.pendingOrder = offer;

  els.orderTypeBadge.textContent = offer.badge;
  els.orderTypeBadge.className = `order-badge ${offer.kind}`;
  document.getElementById("orderOfferTitle").textContent = offer.title;
  els.orderFareAmount.textContent = formatRupiah(offer.fare);
  els.orderXpBadge.textContent = `+${offer.rewardXp} XP`;
  els.orderBonusHint.textContent = `Bonus cepat +${formatRupiah(offer.bonusFare)}`;
  els.orderPickupLabel.textContent = offer.pickupLabel;
  els.orderPickupName.textContent = offer.pickup.name;
  els.orderDropoffLabel.textContent = offer.dropoffLabel;
  els.orderDropoffName.textContent = offer.dropoff.name;
  els.orderPersonLabel.textContent = offer.personLabel;
  els.orderPersonName.textContent = offer.personName;
  els.orderTotalDist.textContent = `${offer.totalKm.toFixed(1)} km`;
  els.orderNoteBox.textContent = `"${offer.note}"`;

  if (!els.orderOfferDialog.open) {
    els.orderOfferDialog.showModal();
  }
}

function acceptOrderOffer() {
  const offer = state.pendingOrder;
  if (!offer) return;
  state.pendingOrder = null;
  state.mission = {
    kind: offer.kind,
    phase: "pickup",
    pickupId: offer.pickup.id,
    dropoffId: offer.dropoff.id,
    personName: offer.personName,
    fare: offer.fare,
    bonusFare: offer.bonusFare,
    rewardXp: offer.rewardXp,
    deadlineMs: performance.now() + offer.bonusSeconds * 1000,
    routeKey: "",
  };
  playerEl.classList.remove("has-passenger");
  els.orderOfferDialog.close();
  els.missionBanner.hidden = false;
  refreshLandmarkMarkerStates();
  updateMissionRouteAndCheck(true);
  sfx.pickup();
  showToast(
    `📲 Order diterima! Menuju ${offer.pickup.name} (${offer.kind === "ride" ? "jemput" : "ambil pesanan"})`
  );
}

function cancelMission() {
  state.mission = null;
  state.autoDrive = false;
  state.routeCoords = [];
  state.routeTargetKey = "";
  state.routeWaypointIdx = 0;
  els.btnAutoDrive.classList.remove("active");
  playerEl.classList.remove("has-passenger");
  els.missionBanner.hidden = true;
  const routeSrc = map.getSource("mission-route");
  if (routeSrc) routeSrc.setData({ type: "FeatureCollection", features: [] });
  refreshLandmarkMarkerStates();
}

function updateMissionRouteAndCheck(forceRoute = false) {
  const m = state.mission;
  if (!m) return;

  const isPickup = m.phase === "pickup";
  const targetId = isPickup ? m.pickupId : m.dropoffId;
  const target = LANDMARKS.find((l) => l.id === targetId);
  if (!target) return cancelMission();

  const distM = distanceMeters(state.lng, state.lat, target.coords[0], target.coords[1]);
  const targetBearing = bearingDeg(state.lng, state.lat, target.coords[0], target.coords[1]);
  const relAngle = (targetBearing - (state.cameraMode === "top" ? 0 : state.bearing) + 360) % 360;

  els.missionPhaseBadge.textContent = isPickup
    ? m.kind === "ride"
      ? "JEMPUT"
      : "AMBIL"
    : "ANTAR";
  els.missionPhaseBadge.className = `mission-phase ${isPickup ? "pickup" : "dropoff"}`;
  els.missionArrow.style.transform = `rotate(${Math.round(relAngle)}deg)`;
  els.missionText.textContent = target.name;
  els.missionSub.textContent = `${m.personName} • ${formatRupiah(m.fare)}`;
  els.missionMeta.textContent =
    distM >= 1000 ? `${(distM / 1000).toFixed(2)} km` : `${Math.round(distM)} m`;

  const remainingSec = (m.deadlineMs - performance.now()) / 1000;
  els.missionTimer.hidden = false;
  els.missionTimer.textContent = remainingSec > 0 ? formatTimer(remainingSec) : "00:00";

  // Ambil rute jalan nyata (OSRM) saat fase/tujuan berubah atau diminta paksa (mis. ganti gaya peta)
  const targetKey = `${m.phase}_${targetId}`;
  const routeSrc = map.getSource("mission-route");
  if (routeSrc) {
    if (map.getLayer("mission-route-layer")) {
      map.setPaintProperty(
        "mission-route-layer",
        "line-color",
        isPickup ? "#38bdf8" : "#22c55e"
      );
    }

    if (state.routeTargetKey === targetKey && state.routeCoords.length >= 2) {
      if (forceRoute) {
        routeSrc.setData({
          type: "FeatureCollection",
          features: [
            {
              type: "Feature",
              geometry: { type: "LineString", coordinates: state.routeCoords },
            },
          ],
        });
      }
    } else if (forceRoute || m.routeKey !== targetKey) {
      m.routeKey = targetKey;
      fetchRealRoadRoute([state.lng, state.lat], target.coords, targetKey);
    }
  }

  // Cek sampai di titik jemput / antar
  if (distM <= 280) {
    if (isPickup) {
      m.phase = "dropoff";
      m.routeKey = "";
      state.routeTargetKey = "";
      state.routeCoords = [];
      state.routeWaypointIdx = 0;
      playerEl.classList.add("has-passenger");
      refreshLandmarkMarkerStates();
      sfx.pickup();
      const msg =
        m.kind === "ride"
          ? `🙋 ${m.personName} sudah naik! Gas menuju tujuan antar.`
          : m.kind === "food"
            ? `🛍️ Pesanan diambil! Antar hangat ke ${LANDMARKS.find((l) => l.id === m.dropoffId)?.name}.`
            : `📦 Paket sudah dimuat! Menuju alamat penerima.`;
      showToast(msg, 3400);
      updateMissionRouteAndCheck(true);
    } else {
      const gotBonus = performance.now() <= m.deadlineMs;
      const totalEarned = m.fare + (gotBonus ? m.bonusFare : 0);
      state.progress.earnings += totalEarned;
      state.progress.xp += m.rewardXp;
      state.progress.ordersDone += 1;
      saveProgress();
      syncWalletUI();
      sfx.chime();
      showToast(
        gotBonus
          ? `🎉 Order selesai cepat! +${formatRupiah(totalEarned)} (termasuk bonus) & +${m.rewardXp} XP`
          : `✅ Order selesai di ${target.name}! +${formatRupiah(totalEarned)} & +${m.rewardXp} XP`,
        4000
      );
      cancelMission();
    }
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

function getCameraSettings() {
  if (state.cameraMode === "cockpit") {
    return { pitch: 68, zoom: 16.9, lookAhead: 0.00055, label: "Kokpit" };
  }
  if (state.cameraMode === "top") {
    return { pitch: 0, zoom: 13.8, lookAhead: 0, label: "Peta Atas" };
  }
  return { pitch: 58, zoom: 15.5, lookAhead: 0.00042, label: "3D Chase" };
}

function toggleCameraMode() {
  if (state.is3dMode && drive3d) {
    const label = drive3d.cycleCamera();
    els.cameraModeLabel.textContent = label;
    els.btnCamera.classList.add("active");
    showToast(`🎥 Kamera: ${label}`, 1200);
    return;
  }
  const order = ["chase", "cockpit", "top"];
  const idx = order.indexOf(state.cameraMode);
  state.cameraMode = order[(idx + 1) % order.length];
  state.followPlayer = true;
  const cam = getCameraSettings();
  els.cameraModeLabel.textContent = cam.label;
  els.btnCamera.classList.toggle("active", state.cameraMode !== "top");
  map.easeTo({
    pitch: cam.pitch,
    bearing: state.cameraMode === "top" ? 0 : state.bearing,
    zoom: cam.zoom,
    duration: 500,
  });
}

let loading3d = false;
async function toggle3dMode() {
  if (loading3d) return;
  const next = !state.is3dMode;

  if (next && !drive3d) {
    loading3d = true;
    showToast("⏳ Memuat engine Full 3D Jakarta Utara…", 4000);
    try {
      const mod = await import("./drive3d.js?v=6");
      drive3d = new mod.Drive3DEngine(
        els.drive3dStage,
        els.minimapCanvas,
        els.drive3dStatus
      );
      drive3d.setVehicle(getCurrentVehicle().id);
    } catch (err) {
      loading3d = false;
      console.error("Gagal memuat mode 3D:", err);
      showToast("⚠️ Gagal memuat engine 3D (cek koneksi internet). Tetap di Peta GPS.", 3500);
      return;
    }
    loading3d = false;
  }

  state.is3dMode = next;
  els.btn3dDrive.classList.toggle("active", state.is3dMode);
  els.drive3dIcon.textContent = state.is3dMode ? "🗺️" : "🎮";
  els.drive3dLabel.textContent = state.is3dMode ? "Peta GPS" : "3D Drive";
  els.drive3dStage.hidden = !state.is3dMode;
  if (els.btnGfxQuality) {
    els.btnGfxQuality.hidden = !state.is3dMode;
  }

  if (state.is3dMode && drive3d) {
    drive3d.setVehicle(getCurrentVehicle().id);
    drive3d.rebuildAround(state.lng, state.lat);
    els.cameraModeLabel.textContent = drive3d.getCameraLabel();
    els.btnCamera.classList.add("active");
    if (els.btnGfxQuality) {
      els.btnGfxQuality.classList.toggle("active", drive3d.ultraGfx);
      els.gfxQualityLabel.textContent = drive3d.ultraGfx ? "Ultra 3D" : "Standar";
    }
    showToast("🎮 Mode Full 3D aktif! Tekan C untuk kamera Luar/Dalam SUV, V kembali ke Peta GPS.", 3600);
  } else {
    state.followPlayer = true;
    const cam = getCameraSettings();
    els.cameraModeLabel.textContent = cam.label;
    map.jumpTo({
      center: [state.lng, state.lat],
      bearing: state.cameraMode === "top" ? 0 : state.bearing,
      pitch: cam.pitch,
      zoom: cam.zoom,
    });
    showToast("🗺️ Kembali ke Peta GPS Jakarta Utara.", 1600);
  }
}

function triggerHorn() {
  sfx.horn();
  playerEl.classList.remove("honking");
  void playerEl.offsetWidth;
  playerEl.classList.add("honking");
  showToast("📣 Tin-tin!", 700);
}

// Event listeners HUD
els.btn3dDrive.addEventListener("click", () => toggle3dMode());
if (els.btnGfxQuality) {
  els.btnGfxQuality.addEventListener("click", () => {
    if (!drive3d) return;
    const next = !drive3d.ultraGfx;
    drive3d.setUltraQuality(next);
    els.btnGfxQuality.classList.toggle("active", next);
    els.gfxQualityLabel.textContent = next ? "Ultra 3D" : "Standar";
    showToast(
      next
        ? "✨ Ultra 3D aktif: Bloom, Volumetric Light, Planar Reflections & Color Grading"
        : "⚡ Mode grafis Standar aktif (hemat performa)",
      2200
    );
  });
}

function toggleAutoDrive() {
  if (!state.mission || state.routeCoords.length < 2) {
    showToast("Terima orderan dulu untuk memakai mode Auto.");
    return;
  }
  state.autoDrive = !state.autoDrive;
  els.btnAutoDrive.classList.toggle("active", state.autoDrive);
  if (state.autoDrive) {
    state.followPlayer = true;
    showToast("🧭 Auto jalan aktif — ikuti rute jalan nyata! Tekan A/D/S untuk ambil alih.");
  } else {
    showToast("🎮 Kendali manual aktif.");
  }
}

els.btnAutoDrive.addEventListener("click", () => toggleAutoDrive());

els.btnRoadMode.addEventListener("click", () => {
  state.roadMode = !state.roadMode;
  els.btnRoadMode.classList.toggle("active", state.roadMode);
  els.roadModeIcon.textContent = state.roadMode ? "🛣️" : "✈️";
  els.roadModeLabel.textContent = state.roadMode ? "Jalan Asli" : "Bebas";
  showToast(
    state.roadMode
      ? "🛣️ Mode Jalan Asli aktif: kendaraan tertahan di jalan & hindari gedung/kanal!"
      : "✈️ Mode Bebas aktif: bisa melintas bebas di peta."
  );
});

els.btnMapStyle.addEventListener("click", () => {
  state.mapStyleMode = state.mapStyleMode === "street" ? "satellite" : "street";
  const isSat = state.mapStyleMode === "satellite";
  els.mapStyleIcon.textContent = isSat ? "🛰️" : "🗺️";
  els.mapStyleLabel.textContent = isSat ? "Satelit" : "3D Kota";
  els.btnMapStyle.classList.toggle("active", isSat);
  reloadMapStyle();
  showToast(isSat ? "🛰️ Mode tekstur Satelit Asli aktif!" : "🗺️ Mode peta 3D Kota aktif!");
});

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
    const targetId = state.mission.phase === "pickup" ? state.mission.pickupId : state.mission.dropoffId;
    const target = LANDMARKS.find((l) => l.id === targetId);
    if (target) {
      map.flyTo({ center: target.coords, zoom: 14.5, duration: 750 });
      state.followPlayer = false;
      showToast(`📍 Menampilkan lokasi: ${target.name}`);
    }
  } else {
    openOrderOfferDialog();
  }
});

els.btnSkipOrder.addEventListener("click", () => {
  openOrderOfferDialog();
});

els.btnAcceptOrder.addEventListener("click", () => {
  acceptOrderOffer();
});

els.btnCancelMission.addEventListener("click", () => {
  cancelMission();
  showToast("Orderan dibatalkan.");
});

els.btnCamera.addEventListener("click", () => toggleCameraMode());

els.btnSound.addEventListener("click", () => {
  const on = sfx.toggle();
  els.soundIcon.textContent = on ? "🔊" : "🔇";
  if (on) {
    triggerHorn();
    showToast("Audio mesin & klakson aktif!");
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
  state.progress = {
    discovered: [],
    xp: 0,
    distanceKm: 0,
    vehicleId: "mobil",
    earnings: 0,
    ordersDone: 0,
  };
  saveProgress();
  cancelMission();
  syncVehicleUI();
  syncWalletUI();
  refreshLandmarkMarkerStates();
  renderLandmarksDialog();
  showToast("Progres eksplorasi & saldo berhasil direset.");
});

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
  if (k === "h") triggerHorn();
  if (k === "m" && !state.mission && !els.orderOfferDialog.open) {
    openOrderOfferDialog();
  }
  if (k === "g") {
    toggleAutoDrive();
  }
  if (k === "v") {
    toggle3dMode();
  }
  if (k === "e") {
    toggleRoadLevel();
  }
});

function toggleRoadLevel() {
  const info = traffic.getTrafficAt(state.lng, state.lat, state.roadLevel);
  if (state.roadLevel === 0) {
    if (!info.hasUpperOption) {
      showToast("Tidak ada akses Tol Layang di sekitar posisi ini.", 1600);
      return;
    }
    const snap = traffic.getNearestPointOnLevel(state.lng, state.lat, 1);
    if (snap) {
      state.lng = snap.lng;
      state.lat = snap.lat;
      state.bearing = snap.bearing;
      playerMarker.setLngLat([state.lng, state.lat]);
      playerMarker.setRotation(state.bearing);
    }
    state.roadLevel = 1;
    showToast("🛣️ Naik ke Tol Layang Atas (8.5m)!", 1800);
  } else {
    const snap = traffic.getNearestPointOnLevel(state.lng, state.lat, 0);
    if (snap) {
      state.lng = snap.lng;
      state.lat = snap.lat;
      state.bearing = snap.bearing;
      playerMarker.setLngLat([state.lng, state.lat]);
      playerMarker.setRotation(state.bearing);
    }
    state.roadLevel = 0;
    showToast("⬇️ Turun ke Jalan Arteri Bawah.", 1600);
  }
}

els.btnLevelToggle.addEventListener("click", () => toggleRoadLevel());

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
  triggerHorn();
});

// Main game loop (60 FPS)
createLandmarkMarkers();
syncVehicleUI();
syncWalletUI();
syncIncidentMarkers();
updateAtmosphere(state.simHour);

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
    updateThemeFromHour(live);
  }

  traffic.update(state.simHour, dt);

  // Input & fisika berkendara realistis
  const v = getCurrentVehicle();
  const accelInput = state.keys.has("w") || state.keys.has("arrowup");
  const brakeInput = state.keys.has("s") || state.keys.has("arrowdown");
  const leftInput = state.keys.has("a") || state.keys.has("arrowleft");
  const rightInput = state.keys.has("d") || state.keys.has("arrowright");
  const handbrake = state.keys.has(" ");

  // Ambil alih otomatis ke manual jika user menekan setir/rem
  if (state.autoDrive && (leftInput || rightInput || brakeInput || handbrake)) {
    state.autoDrive = false;
    els.btnAutoDrive.classList.remove("active");
    showToast("🎮 Kendali manual diambil alih.", 1200);
  }

  let autoAccel = false;
  let autoTurnInput = 0;
  if (state.autoDrive && state.mission && state.routeCoords.length >= 2) {
    // Majukan waypoint yang sudah dilewati (< 45m)
    while (
      state.routeWaypointIdx < state.routeCoords.length - 1 &&
      distanceMeters(
        state.lng,
        state.lat,
        state.routeCoords[state.routeWaypointIdx][0],
        state.routeCoords[state.routeWaypointIdx][1]
      ) < 48
    ) {
      state.routeWaypointIdx++;
    }
    const wp = state.routeCoords[Math.min(state.routeWaypointIdx, state.routeCoords.length - 1)];
    const desired = bearingDeg(state.lng, state.lat, wp[0], wp[1]);
    let diff = ((desired - state.bearing + 540) % 360) - 180;
    autoTurnInput = Math.max(-1, Math.min(1, diff / 28));
    autoAccel = true;
    // Haluskan arah mengikuti jalan OSRM langsung saat menikung tajam
    state.bearing = (state.bearing + diff * Math.min(1, dt * 6.5) + 360) % 360;
  }

  const localTraffic = traffic.getTrafficAt(state.lng, state.lat, state.roadLevel);
  if (state.roadLevel === 1 && !localTraffic.hasUpperOption) {
    state.roadLevel = 0;
  }
  const slowdown = Math.min(0.76, localTraffic.congestion * v.trafficPenalty * 0.85);
  const effectiveMaxSpeed = v.maxSpeed * (1 - slowdown);

  const isBraking = handbrake || (brakeInput && state.speed > 0.00001) || state.speed < -0.00001;
  playerEl.classList.toggle("braking", isBraking);

  if (accelInput || autoAccel) {
    state.followPlayer = true;
    state.speed += v.accel * dt * (autoAccel && !accelInput ? 0.88 : 1);
  } else if (brakeInput) {
    state.followPlayer = true;
    state.speed -= v.brake * dt;
  } else if (handbrake) {
    state.speed *= Math.max(0, 1 - dt * 6.5);
  } else {
    state.speed *= Math.max(0, 1 - dt * 1.9);
  }

  if (state.speed > effectiveMaxSpeed) {
    state.speed += (effectiveMaxSpeed - state.speed) * Math.min(1, dt * 4.5);
  }
  state.speed = Math.max(-v.maxSpeed * 0.28, state.speed);

  const speedRatio = Math.abs(state.speed) / v.maxSpeed;
  sfx.updateEngine(speedRatio, state.is3dMode);

  // Efek body roll / kemudi visual
  const turnInput = state.autoDrive ? autoTurnInput : (rightInput ? 1 : 0) - (leftInput ? 1 : 0);
  state.steerVisual += (turnInput * (speedRatio > 0.06 ? 8 : 0) - state.steerVisual) * Math.min(1, dt * 10);
  const rig = document.getElementById("playerVehicleRig");
  if (rig) {
    rig.style.transform = `rotate(${state.steerVisual.toFixed(1)}deg)`;
  }

  let moved = false;
  if (Math.abs(state.speed) > 0.000004) {
    if (!state.autoDrive) {
      const speedTurnScale = Math.min(1, 0.35 + speedRatio * 0.85) * (1 - speedRatio * 0.24);
      const reverseSign = state.speed >= 0 ? 1 : -1;
      state.bearing =
        (state.bearing + turnInput * v.turnRate * speedTurnScale * dt * reverseSign + 360) % 360;
    }

    const prevLng = state.lng;
    const prevLat = state.lat;
    const travelHeading = state.speed >= 0 ? state.bearing : (state.bearing + 180) % 360;
    const stepDist = Math.abs(state.speed) * dt;

    if (state.autoDrive) {
      // Mode Auto sudah menempel presisi di koordinat jalan nyata OSRM
      const rad = (travelHeading * Math.PI) / 180;
      state.lng = Math.max(CONFIG.bounds[0][0] + 0.01, Math.min(CONFIG.bounds[1][0] - 0.01, state.lng + Math.sin(rad) * stepDist));
      state.lat = Math.max(CONFIG.bounds[0][1] + 0.01, Math.min(CONFIG.bounds[1][1] - 0.01, state.lat + Math.cos(rad) * stepDist));
      moved = true;
    } else {
      const res = tryMoveWithRoadConstraint(state.lng, state.lat, travelHeading, stepDist);
      if (res.blocked) {
        state.speed *= 0.15;
        triggerBumpFeedback(res.reason);
      } else {
        state.lng = res.lng;
        state.lat = res.lat;
        if (res.slid && state.speed >= 0) {
          state.speed *= 0.82;
          // Bantu arah mobil sedikit menyesuaikan kurva tepi jalan
          let sDiff = ((res.slideBearing - state.bearing + 540) % 360) - 180;
          state.bearing = (state.bearing + sDiff * 0.16 + 360) % 360;
        }
        moved = true;
      }
    }

    if (moved) {
      const movedM = distanceMeters(prevLng, prevLat, state.lng, state.lat);
      state.progress.distanceKm += movedM / 1000;
    }
  }

  if (moved) {
    playerMarker.setLngLat([state.lng, state.lat]);
    playerMarker.setRotation(state.bearing);

    if (state.followPlayer) {
      const cam = getCameraSettings();
      const rad = (state.bearing * Math.PI) / 180;
      const offsetLng = state.lng + Math.sin(rad) * cam.lookAhead * (state.speed >= 0 ? 1 : -0.4);
      const offsetLat = state.lat + Math.cos(rad) * cam.lookAhead * (state.speed >= 0 ? 1 : -0.4);
      map.jumpTo({
        center: [offsetLng, offsetLat],
        bearing: state.cameraMode === "top" ? 0 : state.bearing,
        pitch: cam.pitch,
      });
    }
  }

  // Render dunia Full 3D Three.js saat mode 3D Drive aktif
  if (state.is3dMode && drive3d) {
    drive3d.renderFrame({
      lng: state.lng,
      lat: state.lat,
      bearing: state.bearing,
      speed: state.speed,
      maxSpeed: v.maxSpeed,
      turnInput,
      isBraking,
      simHour: state.simHour,
      mission: state.mission,
      routeCoords: state.routeCoords,
      playerElevationHeight: localTraffic.elevationHeight || 0,
      dt,
      nowSec: now / 1000,
    });
  }

  if (now - state.lastTrafficPaint > 120) {
    state.lastTrafficPaint = now;
    const lineSrc = map.getSource("traffic-lines");
    if (lineSrc) lineSrc.setData(traffic.getLinesGeoJSON());
    const aiSrc = map.getSource("ai-vehicles");
    if (aiSrc) aiSrc.setData(traffic.getAiVehiclesGeoJSON());
    updateMissionRouteAndCheck();
  }

  if (now - lastIncidentCountCheck > 3000) {
    lastIncidentCountCheck = now;
    syncIncidentMarkers();
  }

  if (now - state.lastHudUpdate > 100) {
    state.lastHudUpdate = now;
    checkLandmarkDiscovery();

    const kmh = Math.round(Math.abs(state.speed) * v.displayKmhFactor);
    els.speedValue.textContent = String(kmh);
    const arcLen = Math.min(160, Math.round((kmh / 120) * 160));
    els.speedArc.style.strokeDasharray = `${arcLen} 220`;
    els.speedArc.style.stroke = kmh > 85 ? "#ef4444" : kmh > 55 ? "#f59e0b" : "var(--accent)";

    els.gearIndicator.textContent =
      Math.abs(state.speed) <= 0.000006 ? "P" : state.speed < 0 ? "R" : "D";

    els.roadName.textContent = localTraffic.roadName;
    const rLabel = getTrafficLabel(localTraffic.congestion);
    els.roadTrafficDot.style.background = rLabel.color;
    els.roadTrafficText.textContent = rLabel.text;
    els.roadLevelBadge.textContent = localTraffic.isElevated ? "ATAS (TOL)" : "BAWAH";
    els.roadLevelBadge.className = `level-badge ${localTraffic.isElevated ? "upper" : "ground"}`;
    const canSwitch = localTraffic.hasUpperOption && localTraffic.hasLowerOption;
    els.btnLevelToggle.hidden = !canSwitch;
    if (canSwitch) {
      els.btnLevelToggle.textContent =
        state.roadLevel === 1 ? "⬇️ Turun Bawah" : "⬆️ Naik Tol";
    }

    const avgLabel = getTrafficLabel(traffic.averageCongestion || 0.25);
    els.avgTrafficDot.style.background = avgLabel.color;
    els.avgTrafficText.textContent = `Rata-rata Jakut: ${avgLabel.short}`;

    els.xpValue.textContent = String(state.progress.xp);
    els.distValue.textContent = `${state.progress.distanceKm.toFixed(1)} km`;
  }

  requestAnimationFrame(tick);
}

requestAnimationFrame(tick);
