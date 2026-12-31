import { ROAD_CORRIDORS, INCIDENT_TEMPLATES } from "./data.js";

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function distToSegmentSq(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  if (dx === 0 && dy === 0) return (px - x1) ** 2 + (py - y1) ** 2;
  const t = clamp(((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy), 0, 1);
  const cx = x1 + t * dx;
  const cy = y1 + t * dy;
  return (px - cx) ** 2 + (py - cy) ** 2;
}

// Hitung tingkat kemacetan (0.08 lancar -> 0.98 macet total) berdasarkan profil jalan & jam WIB
function getBaseCongestion(profile, hour) {
  const h = ((hour % 24) + 24) % 24;
  // Fungsi puncak Gaussian sederhana
  const peak = (center, width, height) =>
    height * Math.exp(-((h - center) ** 2) / (2 * width * width));

  switch (profile) {
    case "toll":
      return (
        0.16 +
        peak(8.0, 1.5, 0.56) +
        peak(13.0, 1.6, 0.25) +
        peak(18.0, 1.9, 0.68) +
        peak(21.0, 1.2, 0.16)
      );
    case "arterial":
      return (
        0.18 +
        peak(8.2, 1.7, 0.58) +
        peak(12.5, 1.5, 0.32) +
        peak(17.8, 2.0, 0.72) +
        peak(20.8, 1.3, 0.22)
      );
    case "port":
      return (
        0.22 +
        peak(9.5, 2.2, 0.42) +
        peak(14.0, 2.8, 0.54) +
        peak(17.5, 1.8, 0.48) +
        peak(22.0, 2.0, 0.2)
      );
    case "boulevard":
      return (
        0.14 +
        peak(8.5, 1.3, 0.34) +
        peak(12.8, 1.5, 0.46) +
        peak(18.5, 1.8, 0.62) +
        peak(21.2, 1.5, 0.36)
      );
    case "leisure":
      return (
        0.1 +
        peak(10.5, 1.8, 0.22) +
        peak(16.8, 1.9, 0.54) +
        peak(20.0, 1.8, 0.48)
      );
    default:
      return 0.25;
  }
}

export function getTrafficLabel(level) {
  if (level >= 0.74) return { text: "Macet Total", short: "Macet", color: "#dc2626" };
  if (level >= 0.52) return { text: "Padat Merayap", short: "Padat", color: "#f97316" };
  if (level >= 0.34) return { text: "Ramai Lancar", short: "Ramai", color: "#eab308" };
  return { text: "Lancar Jaya", short: "Lancar", color: "#16a34a" };
}

export class TrafficEngine {
  constructor() {
    this.segments = [];
    this.aiVehicles = [];
    this.activeIncidents = [];
    this.phase = 0;
    this.lastIncidentSwitch = -999;

    this._initSegments();
    this._initAiVehicles();
    this.update(17.5, 0); // default state awal (sore ramai)
  }

  _initSegments() {
    this.segments = [];
    for (const road of ROAD_CORRIDORS) {
      for (let i = 0; i < road.coords.length - 1; i++) {
        const a = road.coords[i];
        const b = road.coords[i + 1];
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        this.segments.push({
          id: `${road.id}_${i}`,
          roadId: road.id,
          roadName: road.name,
          profile: road.profile,
          segIndex: i,
          baseWeight: road.baseWeight,
          elevation: road.elevation || 0,
          elevationHeight: road.elevationHeight || 0,
          a,
          b,
          len,
          noiseOffset: (i * 1.7 + road.name.length * 0.43) % 6.28,
          congestion: 0.25,
          incidentBonus: 0,
        });
      }
    }
  }

  _initAiVehicles() {
    const types = [
      { kind: "car", sprite: "ai-car-white", color: "#f8fafc", speedMul: 1.0, size: 0.72 },
      { kind: "car", sprite: "ai-car-blue", color: "#38bdf8", speedMul: 1.08, size: 0.72 },
      { kind: "car", sprite: "ai-car-silver", color: "#cbd5e1", speedMul: 0.96, size: 0.72 },
      { kind: "motor", sprite: "ai-motor", color: "#22c55e", speedMul: 1.24, size: 0.56 },
      { kind: "bajaj", sprite: "ai-bajaj", color: "#0ea5e9", speedMul: 0.78, size: 0.62 },
      { kind: "bus", sprite: "ai-bus", color: "#facc15", speedMul: 0.82, size: 0.88 },
      { kind: "truck", sprite: "ai-truck", color: "#ef4444", speedMul: 0.68, size: 0.92 },
    ];

    this.roadSegRanges = new Map();
    for (let i = 0; i < this.segments.length; i++) {
      const rid = this.segments[i].roadId;
      if (!this.roadSegRanges.has(rid)) {
        this.roadSegRanges.set(rid, { start: i, end: i, profile: this.segments[i].profile });
      } else {
        this.roadSegRanges.get(rid).end = i;
      }
    }

    this.aiVehicles = [];
    for (const [rid, range] of this.roadSegRanges.entries()) {
      const segCount = range.end - range.start + 1;
      const count = 10; // 10 kendaraan per koridor utama (~120 total se-Jakut)
      for (let k = 0; k < count; k++) {
        const isPort = range.profile === "port";
        const typePick =
          isPort && Math.random() < 0.42
            ? types[6]
            : types[Math.floor(Math.random() * types.length)];
        const segIdx = range.start + Math.floor((k / count) * segCount);
        this.aiVehicles.push({
          roadId: rid,
          segIdx,
          t: Math.random(),
          dir: k % 2 === 0 ? 1 : -1,
          kind: typePick.kind,
          sprite: typePick.sprite,
          color: typePick.color,
          size: typePick.size,
          speedMul: typePick.speedMul * (0.86 + Math.random() * 0.28),
        });
      }
    }
  }

  update(hourOfDay, dt) {
    this.phase += dt;

    // Ganti kejadian lalu lintas tiap ~22 detik
    if (this.phase - this.lastIncidentSwitch > 22) {
      this.lastIncidentSwitch = this.phase;
      const shuffled = [...INCIDENT_TEMPLATES].sort(() => Math.random() - 0.5);
      // Malam hari (23:00–05:00) kejadian lebih sedikit
      const count = hourOfDay >= 23 || hourOfDay < 5 ? 1 : 2;
      this.activeIncidents = shuffled.slice(0, count);
    }

    let total = 0;
    for (const seg of this.segments) {
      let c = getBaseCongestion(seg.profile, hourOfDay) * seg.baseWeight;
      c += Math.sin(this.phase * 0.22 + seg.noiseOffset) * 0.06;

      let incBonus = 0;
      for (const inc of this.activeIncidents) {
        if (inc.roadId === seg.roadId && Math.abs(inc.segIndex - seg.segIndex) <= 1) {
          incBonus = Math.max(
            incBonus,
            inc.segIndex === seg.segIndex ? inc.severity : inc.severity * 0.55
          );
        }
      }
      seg.incidentBonus = incBonus;
      seg.congestion = clamp(c + incBonus, 0.08, 0.98);
      total += seg.congestion;
    }

    this.averageCongestion = total / Math.max(1, this.segments.length);

    // Gerakkan kendaraan AI menyusuri segmen-segmen jalan nyata secara berurutan
    for (const v of this.aiVehicles) {
      const seg = this.segments[v.segIdx];
      const range = this.roadSegRanges.get(v.roadId);
      const flowFactor = 1.15 - seg.congestion * 0.92;
      const baseDegPerSec = 0.00145 * v.speedMul * Math.max(0.14, flowFactor);
      const step = (baseDegPerSec * dt) / Math.max(0.00025, seg.len);
      v.t += v.dir * step;

      if (v.t > 1) {
        if (range && v.segIdx < range.end) {
          v.segIdx++;
          v.t = 0;
        } else {
          v.t = 1;
          v.dir = -1;
        }
      } else if (v.t < 0) {
        if (range && v.segIdx > range.start) {
          v.segIdx--;
          v.t = 1;
        } else {
          v.t = 0;
          v.dir = 1;
        }
      }
    }
  }

  getTrafficAt(lng, lat, preferredElevation = 0) {
    let bestGroundDistSq = Infinity;
    let bestGroundSeg = null;
    let bestUpperDistSq = Infinity;
    let bestUpperSeg = null;

    for (const seg of this.segments) {
      const dSq = distToSegmentSq(lng, lat, seg.a[0], seg.a[1], seg.b[0], seg.b[1]);
      if (seg.elevation > 0) {
        if (dSq < bestUpperDistSq) {
          bestUpperDistSq = dSq;
          bestUpperSeg = seg;
        }
      } else {
        if (dSq < bestGroundDistSq) {
          bestGroundDistSq = dSq;
          bestGroundSeg = seg;
        }
      }
    }

    const upperDist = Math.sqrt(bestUpperDistSq);
    const groundDist = Math.sqrt(bestGroundDistSq);
    const hasUpperOption = Boolean(bestUpperSeg && upperDist <= 0.0022); // ~240m dari Tol Layang
    const hasLowerOption = Boolean(bestGroundSeg && groundDist <= 0.0042);

    let chosen = null;
    if (preferredElevation === 1 && hasUpperOption) {
      chosen = { seg: bestUpperSeg, dist: upperDist };
    } else if (hasLowerOption) {
      chosen = { seg: bestGroundSeg, dist: groundDist };
    } else if (hasUpperOption) {
      chosen = { seg: bestUpperSeg, dist: upperDist };
    }

    if (!chosen) {
      return {
        congestion: 0.14,
        roadName: "Jalan Lokal / Area Bebas",
        dist: Math.min(upperDist, groundDist),
        elevation: 0,
        elevationHeight: 0,
        isElevated: false,
        hasUpperOption,
        hasLowerOption,
      };
    }

    return {
      congestion: chosen.seg.congestion,
      roadName: chosen.seg.roadName,
      dist: chosen.dist,
      elevation: chosen.seg.elevation || 0,
      elevationHeight: chosen.seg.elevationHeight || 0,
      isElevated: (chosen.seg.elevation || 0) > 0,
      hasUpperOption,
      hasLowerOption,
    };
  }

  getNearestPointOnLevel(lng, lat, targetElevation = 0) {
    let bestDistSq = Infinity;
    let bestPt = null;
    let bestSeg = null;
    for (const seg of this.segments) {
      if ((seg.elevation || 0) !== targetElevation) continue;
      const dx = seg.b[0] - seg.a[0];
      const dy = seg.b[1] - seg.a[1];
      const lenSq = dx * dx + dy * dy;
      const t = lenSq === 0 ? 0 : clamp(((lng - seg.a[0]) * dx + (lat - seg.a[1]) * dy) / lenSq, 0, 1);
      const cx = seg.a[0] + t * dx;
      const cy = seg.a[1] + t * dy;
      const dSq = (lng - cx) ** 2 + (lat - cy) ** 2;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestPt = [cx, cy];
        bestSeg = seg;
      }
    }
    if (!bestPt || !bestSeg) return null;
    const bearing =
      ((Math.atan2(bestSeg.b[0] - bestSeg.a[0], bestSeg.b[1] - bestSeg.a[1]) * 180) / Math.PI + 360) % 360;
    return { lng: bestPt[0], lat: bestPt[1], bearing, roadName: bestSeg.roadName };
  }

  getLinesGeoJSON() {
    return {
      type: "FeatureCollection",
      features: this.segments.map((seg) => ({
        type: "Feature",
        properties: {
          id: seg.id,
          roadName: seg.roadName,
          elevation: seg.elevation || 0,
          congestion: Number(seg.congestion.toFixed(2)),
          color: getTrafficLabel(seg.congestion).color,
        },
        geometry: {
          type: "LineString",
          coordinates: [seg.a, seg.b],
        },
      })),
    };
  }

  getAiVehiclesGeoJSON() {
    return {
      type: "FeatureCollection",
      features: this.aiVehicles.map((v) => {
        const seg = this.segments[v.segIdx];
        const dx = seg.b[0] - seg.a[0];
        const dy = seg.b[1] - seg.a[1];
        const segLen = Math.max(0.00001, seg.len);
        // Geser sedikit ke lajur kiri (arus lalu lintas Indonesia)
        const nx = -dy / segLen;
        const ny = dx / segLen;
        const laneOffset = 0.000075 * v.dir;
        const lng = seg.a[0] + dx * v.t + nx * laneOffset;
        const lat = seg.a[1] + dy * v.t + ny * laneOffset;
        const dirX = dx * v.dir;
        const dirY = dy * v.dir;
        const bearing = ((Math.atan2(dirX, dirY) * 180) / Math.PI + 360) % 360;
        return {
          type: "Feature",
          properties: {
            kind: v.kind,
            sprite: v.sprite,
            color: v.color,
            size: v.size,
            elevation: seg.elevation || 0,
            bearing: Math.round(bearing),
            radius: v.kind === "bus" || v.kind === "truck" ? 5.2 : v.kind === "motor" ? 2.8 : 3.7,
          },
          geometry: {
            type: "Point",
            coordinates: [lng, lat],
          },
        };
      }),
    };
  }

  getActiveIncidentCoords() {
    const out = [];
    for (const inc of this.activeIncidents) {
      const seg = this.segments.find(
        (s) => s.roadId === inc.roadId && s.segIndex === inc.segIndex
      );
      if (seg) {
        out.push({
          ...inc,
          coords: [(seg.a[0] + seg.b[0]) / 2, (seg.a[1] + seg.b[1]) / 2],
        });
      }
    }
    return out;
  }

  // Bangun rute navigasi mengikuti jaringan koridor jalan utama Jakarta Utara (Dijkstra)
  buildRouteCoords(fromCoord, toCoord) {
    const keyOf = (c) => `${c[0].toFixed(4)},${c[1].toFixed(4)}`;
    const nodes = new Map();
    const adj = new Map();

    const addNode = (c) => {
      const k = keyOf(c);
      if (!nodes.has(k)) {
        nodes.set(k, c);
        adj.set(k, []);
      }
      return k;
    };

    const addEdge = (k1, k2, w) => {
      adj.get(k1).push({ to: k2, w });
      adj.get(k2).push({ to: k1, w });
    };

    for (const seg of this.segments) {
      const ka = addNode(seg.a);
      const kb = addNode(seg.b);
      const weight = seg.len * (1 + seg.congestion * 0.45);
      addEdge(ka, kb, weight);
    }

    // Hubungkan simpang yang berdekatan antar koridor berbeda (< ~650m)
    const entries = [...nodes.entries()];
    for (let i = 0; i < entries.length; i++) {
      for (let j = i + 1; j < entries.length; j++) {
        const [k1, c1] = entries[i];
        const [k2, c2] = entries[j];
        const d = Math.hypot(c2[0] - c1[0], c2[1] - c1[1]);
        if (d > 0 && d < 0.0065) {
          addEdge(k1, k2, d * 1.15);
        }
      }
    }

    const nearestKey = (coord) => {
      let bestK = null;
      let bestD = Infinity;
      for (const [k, c] of nodes.entries()) {
        const d = Math.hypot(c[0] - coord[0], c[1] - coord[1]);
        if (d < bestD) {
          bestD = d;
          bestK = k;
        }
      }
      return { key: bestK, dist: bestD };
    };

    const start = nearestKey(fromCoord);
    const goal = nearestKey(toCoord);
    const directDist = Math.hypot(toCoord[0] - fromCoord[0], toCoord[1] - fromCoord[1]);

    // Jika sudah sangat dekat, tarik garis langsung
    if (!start.key || !goal.key || directDist < 0.006 || start.key === goal.key) {
      return [fromCoord, toCoord];
    }

    // Dijkstra ringan (node sedikit ~60, < 0.2ms)
    const distMap = new Map();
    const prevMap = new Map();
    const unvisited = new Set(nodes.keys());
    distMap.set(start.key, 0);

    while (unvisited.size > 0) {
      let cur = null;
      let best = Infinity;
      for (const k of unvisited) {
        const val = distMap.has(k) ? distMap.get(k) : Infinity;
        if (val < best) {
          best = val;
          cur = k;
        }
      }
      if (!cur || cur === goal.key || best === Infinity) break;
      unvisited.delete(cur);

      for (const edge of adj.get(cur) || []) {
        if (!unvisited.has(edge.to)) continue;
        const alt = best + edge.w;
        const prev = distMap.has(edge.to) ? distMap.get(edge.to) : Infinity;
        if (alt < prev) {
          distMap.set(edge.to, alt);
          prevMap.set(edge.to, cur);
        }
      }
    }

    const path = [];
    let step = goal.key;
    if (!prevMap.has(step)) {
      return [fromCoord, toCoord];
    }
    while (step) {
      path.unshift(nodes.get(step));
      step = prevMap.get(step);
    }
    return [fromCoord, ...path, toCoord];
  }
}
