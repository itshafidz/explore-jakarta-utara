import * as THREE from "./vendor/three.module.min.js";
import { ROAD_CORRIDORS, LANDMARKS } from "./data.js";
import {
  PostFXPipeline,
  createVolumetricShaftMaterial,
  createPlanarReflectionMaterial,
} from "./postfx3d.js";

// Konversi koordinat WGS84 <-> meter lokal (Utara = -Z, Timur = +X)
function makeGeoProjector(originLng, originLat) {
  const latScale = 111320;
  const lngScale = 111320 * Math.cos((originLat * Math.PI) / 180);
  return {
    originLng,
    originLat,
    toXZ(lng, lat) {
      return [(lng - originLng) * lngScale, -(lat - originLat) * latScale];
    },
    toLngLat(x, z) {
      return [originLng + x / lngScale, originLat - z / latScale];
    },
  };
}

function distToSegment2D(px, pz, ax, az, bx, bz) {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 0.0001) return Math.hypot(px - ax, pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / lenSq));
  return Math.hypot(px - (ax + t * dx), pz - (az + t * dz));
}

// --- Generator Tekstur Prosedural (Canvas, tanpa file eksternal) ---
function makeAsphaltTexture() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext("2d");

  ctx.fillStyle = "#262b33";
  ctx.fillRect(0, 0, c.width, c.height);

  // Bekas lintasan ban halus di kedua lajur
  ctx.fillStyle = "rgba(18, 22, 28, 0.42)";
  ctx.fillRect(46, 0, 26, c.height);
  ctx.fillRect(88, 0, 26, c.height);
  ctx.fillRect(142, 0, 26, c.height);
  ctx.fillRect(184, 0, 26, c.height);

  // Noise butiran aspal realistis
  for (let i = 0; i < 8000; i++) {
    const x = Math.random() * c.width;
    const y = Math.random() * c.height;
    const v = 30 + Math.floor(Math.random() * 34);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Garis tepi putih bersih
  ctx.fillStyle = "rgba(241,245,249,0.88)";
  ctx.fillRect(12, 0, 6, c.height);
  ctx.fillRect(c.width - 18, 0, 6, c.height);

  // Marka tengah putus-putus kuning khas jalan arteri Jakarta
  ctx.fillStyle = "#facc15";
  for (let y = 0; y < c.height; y += 64) {
    ctx.fillRect(c.width / 2 - 4, y + 6, 8, 38);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

function makeAsphaltPBR() {
  const map = makeAsphaltTexture();

  // Roughness map: bekas ban lebih mengilap (gelap) dibanding bahu aspal kasar (terang)
  const rc = document.createElement("canvas");
  rc.width = 256;
  rc.height = 256;
  const rctx = rc.getContext("2d");
  rctx.fillStyle = "#c8c8c8";
  rctx.fillRect(0, 0, 256, 256);
  rctx.fillStyle = "#525252";
  rctx.fillRect(46, 0, 26, 256);
  rctx.fillRect(88, 0, 26, 256);
  rctx.fillRect(142, 0, 26, 256);
  rctx.fillRect(184, 0, 26, 256);
  for (let i = 0; i < 3200; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const g = 140 + Math.floor(Math.random() * 75);
    rctx.fillStyle = `rgb(${g},${g},${g})`;
    rctx.fillRect(x, y, 2, 2);
  }
  const roughnessMap = new THREE.CanvasTexture(rc);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;

  // Bump map: mikro-relief butiran agregat aspal
  const bc = document.createElement("canvas");
  bc.width = 256;
  bc.height = 256;
  const bctx = bc.getContext("2d");
  bctx.fillStyle = "#808080";
  bctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 5200; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const g = 90 + Math.floor(Math.random() * 80);
    bctx.fillStyle = `rgb(${g},${g},${g})`;
    bctx.fillRect(x, y, 2, 2);
  }
  const bumpMap = new THREE.CanvasTexture(bc);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;

  return { map, roughnessMap, bumpMap };
}

function makeLightPoolTexture(innerColor, midColor) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");
  const grad = ctx.createRadialGradient(128, 128, 8, 128, 128, 124);
  grad.addColorStop(0, innerColor);
  grad.addColorStop(0.42, midColor);
  grad.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}

function makeHeadlightBeamTexture() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");
  const grad = ctx.createLinearGradient(128, 250, 128, 8);
  grad.addColorStop(0, "rgba(255, 249, 210, 0.72)");
  grad.addColorStop(0.45, "rgba(254, 240, 138, 0.28)");
  grad.addColorStop(1, "rgba(254, 240, 138, 0)");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(96, 256);
  ctx.lineTo(160, 256);
  ctx.lineTo(248, 0);
  ctx.lineTo(8, 0);
  ctx.closePath();
  ctx.fill();
  return new THREE.CanvasTexture(c);
}

function makeFacadeTexture(style = "apartment", repeatX = 0.055, repeatY = 0.055) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");

  const ec = document.createElement("canvas");
  ec.width = 256;
  ec.height = 256;
  const ectx = ec.getContext("2d");

  ectx.fillStyle = "#000000";
  ectx.fillRect(0, 0, 256, 256);

  if (style === "glass") {
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(0, 0, 256, 256);
    const cols = 8;
    const rows = 10;
    const padX = 4;
    const padY = 4;
    const w = (256 - padX * (cols + 1)) / cols;
    const h = (256 - padY * (rows + 1)) / rows;
    for (let r = 0; r < rows; r++) {
      for (let col = 0; col < cols; col++) {
        const x = padX + col * (w + padX);
        const y = padY + r * (h + padY);
        const grad = ctx.createLinearGradient(x, y, x, y + h);
        grad.addColorStop(0, "#334155");
        grad.addColorStop(1, "#0f172a");
        ctx.fillStyle = grad;
        ctx.fillRect(x, y, w, h);
        if (Math.random() < 0.44) {
          ectx.fillStyle = Math.random() < 0.65 ? "#bae6fd" : "#fef08a";
          ectx.fillRect(x + 1, y + 1, w - 2, h - 2);
        }
      }
    }
  } else if (style === "ruko") {
    ctx.fillStyle = "#e2ddd3";
    ctx.fillRect(0, 0, 256, 256);
    // Garis lantai & kanopi toko bawah
    ctx.fillStyle = "#0f766e";
    ctx.fillRect(0, 184, 256, 16);
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(10, 204, 108, 48);
    ctx.fillRect(138, 204, 108, 48);
    ectx.fillStyle = "#fde68a";
    ectx.fillRect(14, 208, 100, 40);
    ectx.fillRect(142, 208, 100, 40);

    for (let r = 0; r < 2; r++) {
      const y = 26 + r * 72;
      for (let col = 0; col < 4; col++) {
        const x = 18 + col * 58;
        ctx.fillStyle = "#334155";
        ctx.fillRect(x, y, 42, 42);
        if (Math.random() < 0.58) {
          ectx.fillStyle = "#fcd34d";
          ectx.fillRect(x + 2, y + 2, 38, 38);
        }
      }
    }
  } else {
    // Apartemen / hotel modern
    ctx.fillStyle = "#cbd5e1";
    ctx.fillRect(0, 0, 256, 256);
    const cols = 6;
    const rows = 8;
    const padX = 10;
    const padY = 9;
    const w = (256 - padX * (cols + 1)) / cols;
    const h = (256 - padY * (rows + 1)) / rows;
    for (let r = 0; r < rows; r++) {
      // List balkon beton per lantai
      ctx.fillStyle = "#94a3b8";
      ctx.fillRect(0, padY + r * (h + padY) + h, 256, 3);
      for (let col = 0; col < cols; col++) {
        const x = padX + col * (w + padX);
        const y = padY + r * (h + padY);
        ctx.fillStyle = "#1e293b";
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = "rgba(186,230,253,0.22)";
        ctx.fillRect(x + 2, y + 2, w - 4, h * 0.42);
        if (Math.random() < 0.48) {
          ectx.fillStyle = Math.random() < 0.78 ? "#fde68a" : "#e0f2fe";
          ectx.fillRect(x + 1, y + 1, w - 2, h - 2);
        }
      }
    }
  }

  const map = new THREE.CanvasTexture(c);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatX, repeatY);
  const emissiveMap = new THREE.CanvasTexture(ec);
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.repeat.set(repeatX, repeatY);
  return { map, emissiveMap };
}

function makeBuildingTextures() {
  return makeFacadeTexture("apartment", 0.055, 0.055);
}

function makeGroundTexture() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#3f4f47";
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4000; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const g = 58 + Math.floor(Math.random() * 34);
    ctx.fillStyle = `rgb(${g - 8},${g + 4},${g - 4})`;
    ctx.fillRect(x, y, 3, 3);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(95, 95);
  return tex;
}

// --- Pembuat Model 3D Kendaraan (Default: SUV + Interior Kokpit!) ---
function buildPlayer3DVehicle(vehicleId) {
  const root = new THREE.Group();
  const wheels = [];
  const frontSteerGroups = [];
  let steeringWheel = null;
  const brakeMats = [];
  const headLights = [];
  const headCones = [];

  const bodyMat = new THREE.MeshStandardMaterial({
    color:
      vehicleId === "motor"
        ? 0x16a34a
        : vehicleId === "bajaj"
          ? 0x0284c7
          : vehicleId === "truk"
            ? 0xdc2626
            : 0xf1f5f9, // SUV Pearl White
    metalness: 0.45,
    roughness: 0.28,
  });
  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.72,
    metalness: 0.2,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    transparent: true,
    opacity: 0.56,
    metalness: 0.85,
    roughness: 0.12,
  });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x0b0f19, roughness: 0.9 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.85, roughness: 0.25 });
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xfef9c3,
    emissive: 0xfef08a,
    emissiveIntensity: 1.8,
  });
  const brakeMat = new THREE.MeshStandardMaterial({
    color: 0x7f1d1d,
    emissive: 0xef4444,
    emissiveIntensity: 0.35,
  });
  brakeMats.push(brakeMat);

  function addWheel(x, y, z, radius, width, isFront) {
    const steerGroup = new THREE.Group();
    steerGroup.position.set(x, y, z);
    const wheelMesh = new THREE.Group();
    const tire = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, width, 16),
      tireMat
    );
    tire.rotation.z = Math.PI / 2;
    wheelMesh.add(tire);
    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.58, radius * 0.58, width + 0.03, 8),
      rimMat
    );
    rim.rotation.z = Math.PI / 2;
    wheelMesh.add(rim);
    steerGroup.add(wheelMesh);
    root.add(steerGroup);
    wheels.push(wheelMesh);
    if (isFront) frontSteerGroups.push(steerGroup);
  }

  const beamTex = makeHeadlightBeamTexture();
  function addHeadlightCone(x, y, z) {
    // 1. Sorotan permukaan aspal halus
    const beam = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 18),
      new THREE.MeshBasicMaterial({
        map: beamTex,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    beam.rotation.x = -Math.PI / 2;
    beam.position.set(x * 0.72, 0.16, z - 8.8);
    root.add(beam);
    headCones.push(beam);

    // 2. Volumetric light shaft GLSL (Fresnel fade halus, tanpa tepi kerucut keras!)
    const shaftMat = createVolumetricShaftMaterial(0xfff4c2, 0.0);
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 2.1, 14, 18, 1, true),
      shaftMat
    );
    shaft.rotation.x = Math.PI / 2 + 0.04;
    shaft.position.set(x * 0.9, Math.max(0.55, y - 0.1), z - 7.1);
    root.add(shaft);
    headCones.push(shaft);
  }

  if (vehicleId === "motor") {
    // Motor Ojol 3D
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.55, 1.9), bodyMat);
    body.position.set(0, 0.62, 0);
    body.castShadow = true;
    root.add(body);
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.45, 0.48), darkTrimMat);
    box.position.set(0, 1.05, 0.85);
    root.add(box);
    const handlebar = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.06, 0.08), darkTrimMat);
    handlebar.position.set(0, 1.08, -0.68);
    root.add(handlebar);
    steeringWheel = handlebar;
    const rider = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.62, 0.34), bodyMat);
    rider.position.set(0, 1.12, 0.15);
    root.add(rider);
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 12), darkTrimMat);
    helmet.position.set(0, 1.62, 0.12);
    root.add(helmet);
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.08), headMat);
    hl.position.set(0, 0.9, -0.96);
    root.add(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.1, 0.08), brakeMat);
    tl.position.set(0, 0.72, 0.96);
    root.add(tl);
    addWheel(0, 0.32, -0.78, 0.32, 0.14, true);
    addWheel(0, 0.32, 0.76, 0.32, 0.16, false);
    addHeadlightCone(0, 0.8, -0.95);
  } else if (vehicleId === "bajaj") {
    // Bajaj Biru 3D
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.75, 2.55), bodyMat);
    base.position.set(0, 0.65, 0.1);
    base.castShadow = true;
    root.add(base);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.88, 1.95), bodyMat);
    roof.position.set(0, 1.45, 0.25);
    root.add(roof);
    const ws = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.56, 0.08), glassMat);
    ws.position.set(0, 1.38, -0.74);
    root.add(ws);
    const dash = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.16, 0.28), darkTrimMat);
    dash.position.set(0, 1.0, -0.58);
    root.add(dash);
    const wheelRing = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.025, 8, 18), darkTrimMat);
    wheelRing.position.set(0, 1.12, -0.45);
    root.add(wheelRing);
    steeringWheel = wheelRing;
    const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.1, 12), headMat);
    hl.rotation.x = Math.PI / 2;
    hl.position.set(0, 0.78, -1.2);
    root.add(hl);
    addWheel(0, 0.26, -0.98, 0.26, 0.16, true);
    addWheel(-0.72, 0.26, 0.82, 0.26, 0.18, false);
    addWheel(0.72, 0.26, 0.82, 0.26, 0.18, false);
    addHeadlightCone(0, 0.72, -1.2);
  } else if (vehicleId === "truk") {
    // Truk Kontainer Priok 3D
    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.45, 2.35, 2.65), bodyMat);
    cab.position.set(0, 1.65, -3.15);
    cab.castShadow = true;
    root.add(cab);
    const ws = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.9, 0.08), glassMat);
    ws.position.set(0, 2.1, -4.48);
    root.add(ws);
    const contMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.6, metalness: 0.25 });
    const container = new THREE.Mesh(new THREE.BoxGeometry(2.5, 2.85, 7.2), contMat);
    container.position.set(0, 2.05, 1.95);
    container.castShadow = true;
    root.add(container);
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(2.54, 0.6, 2.8),
      new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.4 })
    );
    stripe.position.set(0, 2.1, 1.95);
    root.add(stripe);
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.35, 9.2), darkTrimMat);
    chassis.position.set(0, 0.62, 0.6);
    root.add(chassis);
    const sw = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.03, 8, 20), darkTrimMat);
    sw.position.set(-0.55, 1.95, -4.1);
    root.add(sw);
    steeringWheel = sw;
    addWheel(-1.18, 0.52, -3.3, 0.52, 0.32, true);
    addWheel(1.18, 0.52, -3.3, 0.52, 0.32, true);
    addWheel(-1.18, 0.52, 2.6, 0.52, 0.34, false);
    addWheel(1.18, 0.52, 2.6, 0.52, 0.34, false);
    addWheel(-1.18, 0.52, 4.1, 0.52, 0.34, false);
    addWheel(1.18, 0.52, 4.1, 0.52, 0.34, false);
    const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.2, 0.1), headMat);
    hlL.position.set(-0.82, 1.0, -4.5);
    const hlR = hlL.clone();
    hlR.position.x = 0.82;
    root.add(hlL, hlR);
    addHeadlightCone(-0.82, 0.9, -4.5);
    addHeadlightCone(0.82, 0.9, -4.5);
  } else {
    // DEFAULT: Modern SUV 3D lengkap dengan Interior Dashboard & Stir Berputar!
    // Lower chassis & bumper
    const lowerBody = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.78, 4.65), bodyMat);
    lowerBody.position.set(0, 0.74, 0);
    lowerBody.castShadow = true;
    lowerBody.receiveShadow = true;
    root.add(lowerBody);

    // Skirt hitam bawah SUV
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.2, 4.72), darkTrimMat);
    skirt.position.set(0, 0.42, 0);
    root.add(skirt);

    // Hood sedikit miring ke depan
    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.16, 1.5), bodyMat);
    hood.position.set(0, 1.15, -1.48);
    hood.rotation.x = 0.08;
    root.add(hood);

    // Roof + roof rails khas SUV
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.14, 2.48), bodyMat);
    roof.position.set(0, 1.78, 0.35);
    roof.castShadow = true;
    root.add(roof);

    const railL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 2.25), darkTrimMat);
    railL.position.set(-0.76, 1.88, 0.35);
    const railR = railL.clone();
    railR.position.x = 0.76;
    root.add(railL, railR);

    // Pilar A, B, C supaya kokpit dalam terasa nyata!
    const pillarGeo = new THREE.BoxGeometry(0.11, 0.72, 0.12);
    const aL = new THREE.Mesh(pillarGeo, darkTrimMat);
    aL.position.set(-0.88, 1.44, -0.78);
    aL.rotation.x = 0.38;
    const aR = aL.clone();
    aR.position.x = 0.88;
    const bL = new THREE.Mesh(pillarGeo, darkTrimMat);
    bL.position.set(-0.89, 1.45, 0.28);
    const bR = bL.clone();
    bR.position.x = 0.89;
    const cL = new THREE.Mesh(pillarGeo, darkTrimMat);
    cL.position.set(-0.88, 1.45, 1.52);
    cL.rotation.x = -0.26;
    const cR = cL.clone();
    cR.position.x = 0.88;
    root.add(aL, aR, bL, bR, cL, cR);

    // Kaca depan & belakang & samping transparan
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.68, 0.05), glassMat);
    windshield.position.set(0, 1.44, -0.82);
    windshield.rotation.x = 0.38;
    root.add(windshield);

    const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.62, 0.05), glassMat);
    rearGlass.position.set(0, 1.44, 1.62);
    rearGlass.rotation.x = -0.28;
    root.add(rearGlass);

    // Spion kiri & kanan
    const mirrorL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.13, 0.16), bodyMat);
    mirrorL.position.set(-1.12, 1.18, -0.68);
    const mirrorR = mirrorL.clone();
    mirrorR.position.x = 1.12;
    root.add(mirrorL, mirrorR);

    // Interior Kabin (terlihat jelas di mode kamera Kokpit!)
    const dash = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.34, 0.56), darkTrimMat);
    dash.position.set(0, 1.08, -0.78);
    root.add(dash);

    const screen = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.12, 0.03),
      new THREE.MeshBasicMaterial({ color: 0x0369a1 })
    );
    screen.position.set(0, 1.15, -0.52);
    root.add(screen);

    // Setir di sisi KANAN (stir kanan khas Indonesia!)
    const swGroup = new THREE.Group();
    swGroup.position.set(0.42, 1.16, -0.46);
    swGroup.rotation.x = -0.36;
    const swRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.18, 0.028, 10, 24),
      new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.6 })
    );
    const swSpoke = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.035, 0.03), rimMat);
    swGroup.add(swRing, swSpoke);
    root.add(swGroup);
    steeringWheel = swGroup;

    // Jok depan kiri/kanan
    const seatMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
    const seatL = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.58, 0.16), seatMat);
    seatL.position.set(-0.42, 1.08, 0.2);
    const seatR = seatL.clone();
    seatR.position.x = 0.42;
    root.add(seatL, seatR);

    // Grille depan & LED headlights
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.28, 0.08), darkTrimMat);
    grille.position.set(0, 0.72, -2.33);
    root.add(grille);

    const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.15, 0.08), headMat);
    hlL.position.set(-0.74, 0.82, -2.33);
    const hlR = hlL.clone();
    hlR.position.x = 0.74;
    root.add(hlL, hlR);

    // Lampu rem belakang menyala
    const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.14, 0.08), brakeMat);
    tailBar.position.set(0, 0.94, 2.33);
    root.add(tailBar);

    // 4 Roda SUV
    addWheel(-1.02, 0.42, -1.42, 0.42, 0.28, true);
    addWheel(1.02, 0.42, -1.42, 0.42, 0.28, true);
    addWheel(-1.02, 0.42, 1.42, 0.42, 0.28, false);
    addWheel(1.02, 0.42, 1.42, 0.42, 0.28, false);

    // Sorotan lampu depan ke aspal
    addHeadlightCone(-0.72, 0.72, -2.35);
    addHeadlightCone(0.72, 0.72, -2.35);
  }

  // Lampu depan SpotLight lembut di depan kendaraan (hanya aktif saat sore/malam)
  const beamLight = new THREE.SpotLight(0xfff7cc, 0, 52, Math.PI / 5, 0.55, 1.2);
  beamLight.position.set(0, 1.2, -1.8);
  beamLight.target.position.set(0, 0, -18);
  root.add(beamLight, beamLight.target);
  headLights.push(beamLight);

  return {
    root,
    wheels,
    frontSteerGroups,
    steeringWheel,
    brakeMats,
    headLights,
    headCones,
  };
}

// Model 3D AI Traffic ringan
function buildAiCar3D(kind, colorHex) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.4, metalness: 0.35 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.8 });

  if (kind === "bus" || kind === "truck") {
    const h = kind === "bus" ? 2.6 : 2.8;
    const len = kind === "bus" ? 8.2 : 8.5;
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.35, h, len), mat);
    body.position.y = h / 2 + 0.45;
    g.add(body);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.75, len + 0.04), dark);
    glass.position.y = h * 0.72 + 0.35;
    g.add(glass);
  } else if (kind === "motor") {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.7, 1.8), mat);
    body.position.y = 0.65;
    g.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), dark);
    head.position.set(0, 1.35, 0.1);
    g.add(head);
  } else {
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.75, 4.2), mat);
    body.position.y = 0.68;
    g.add(body);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.58, 2.1), dark);
    cab.position.set(0, 1.32, 0.15);
    g.add(cab);
  }
  const hl = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 0.14, 0.08),
    new THREE.MeshBasicMaterial({ color: 0xfef08a })
  );
  hl.position.set(0, 0.78, -2.12);
  if (kind === "bus" || kind === "truck") hl.position.z = -4.2;
  if (kind === "motor") {
    hl.scale.x = 0.3;
    hl.position.z = -0.95;
  }
  g.add(hl);
  return g;
}

export class Drive3DEngine {
  constructor(container, minimapCanvas, statusEl) {
    this.container = container;
    this.minimapCanvas = minimapCanvas;
    this.minimapCtx = minimapCanvas?.getContext("2d") || null;
    this.statusEl = statusEl;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x9bd2f5);
    this.scene.fog = new THREE.FogExp2(0x9bd2f5, 0.0022);

    this.camera = new THREE.PerspectiveCamera(
      62,
      window.innerWidth / window.innerHeight,
      0.2,
      1400
    );

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.container.insertBefore(this.renderer.domElement, this.container.firstChild);

    // Pencahayaan Dinamis
    this.hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x334155, 0.85);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfffbeb, 1.35);
    this.sunLight.position.set(120, 180, 90);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 20;
    this.sunLight.shadow.camera.far = 520;
    const d = 140;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.scene.add(this.sunLight);

    // Tekstur PBR prosedural bersama (Albedo + Roughness + Bump)
    this.asphaltPBR = makeAsphaltPBR();
    this.asphaltTex = this.asphaltPBR.map;
    this.buildingTex = makeBuildingTextures();
    this.groundTex = makeGroundTexture();

    // Post-processing: Emissive Bloom + ACES Filmic + Color Grading
    this.ultraGfx = true;
    this.postfx = new PostFXPipeline(
      this.renderer,
      window.innerWidth,
      window.innerHeight
    );

    // Planar Reflection (RenderTarget 256x256 ringan + mirrored camera)
    this.reflRT = new THREE.WebGLRenderTarget(256, 256, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
    });
    this.reflCam = this.camera.clone();
    this.reflMat = createPlanarReflectionMaterial(this.reflRT.texture);
    this.reflGroup = new THREE.Group();
    this.scene.add(this.reflGroup);

    // PMREM environment map generator untuk pantulan bodi mobil & gedung kaca
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = null;

    // Tanah utama PBR
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(3200, 3200),
      new THREE.MeshStandardMaterial({
        map: this.groundTex,
        roughness: 0.94,
        metalness: 0.04,
      })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);
    this.ground = ground;

    // Grup konten dinamis
    this.worldGroup = new THREE.Group();
    this.scene.add(this.worldGroup);
    this.routeGroup = new THREE.Group();
    this.scene.add(this.routeGroup);
    this.trafficGroup = new THREE.Group();
    this.scene.add(this.trafficGroup);

    // Beacon tujuan orderan 3D
    this.beaconGroup = new THREE.Group();
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.beaconBeam = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 120, 16, 1, true), beamMat);
    this.beaconBeam.position.y = 60;
    this.beaconRing = new THREE.Mesh(
      new THREE.TorusGeometry(6.5, 0.45, 10, 32),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    this.beaconRing.rotation.x = Math.PI / 2;
    this.beaconRing.position.y = 1.1;
    this.beaconGroup.add(this.beaconBeam, this.beaconRing);
    this.beaconGroup.visible = false;
    this.scene.add(this.beaconGroup);

    // Kendaraan pemain
    this.currentVehicleId = "mobil";
    this.playerVehicle = buildPlayer3DVehicle("mobil");
    this.scene.add(this.playerVehicle.root);

    // State internal
    this.projector = makeGeoProjector(106.8456, -6.1289);
    this.cameraMode = "chase"; // "chase" | "chaseFar" | "cockpit" | "hood"
    this.cameraPosSmooth = new THREE.Vector3(0, 6, 14);
    this.wheelSpin = 0;
    this.steerAngle = 0;
    this.aiCars = [];
    this.roadSegs = [];
    this.osmLoadedCenters = [];
    this.osmFetching = false;
    this.lastRouteKey = "";

    // 3 set material PBR gedung Jakarta (Apartemen, Menara Kaca, & Ruko)
    const aptTex = makeFacadeTexture("apartment", 0.055, 0.055);
    const glassTex = makeFacadeTexture("glass", 0.045, 0.045);
    const rukoTex = makeFacadeTexture("ruko", 0.08, 0.08);
    this.buildingMat = new THREE.MeshStandardMaterial({
      map: aptTex.map,
      bumpMap: aptTex.map,
      bumpScale: 0.14,
      emissive: 0xffe8a3,
      emissiveMap: aptTex.emissiveMap,
      emissiveIntensity: 0.05,
      roughness: 0.68,
      metalness: 0.16,
    });
    this.facadeMats = [
      this.buildingMat,
      new THREE.MeshStandardMaterial({
        map: glassTex.map,
        bumpMap: glassTex.map,
        bumpScale: 0.08,
        emissive: 0xdbeafe,
        emissiveMap: glassTex.emissiveMap,
        emissiveIntensity: 0.08,
        roughness: 0.18,
        metalness: 0.78,
      }),
      new THREE.MeshStandardMaterial({
        map: rukoTex.map,
        bumpMap: rukoTex.map,
        bumpScale: 0.12,
        emissive: 0xfde68a,
        emissiveMap: rukoTex.emissiveMap,
        emissiveIntensity: 0.1,
        roughness: 0.74,
        metalness: 0.12,
      }),
    ];
    this.roofMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.92 });
    this.lampPoolTex = makeLightPoolTexture("rgba(255, 232, 163, 0.52)", "rgba(251, 191, 36, 0.18)");
    this.lampShaftMat = createVolumetricShaftMaterial(0xffde8a, 0.0);
    this.lampGlowMats = [];
    this.lampPoolMats = [];
    this.beaconMats = [];

    // Sky Dome gradien (malam bintang / senja hangat / siang biru cerah)
    this.skyCanvas = document.createElement("canvas");
    this.skyCanvas.width = 4;
    this.skyCanvas.height = 256;
    this.skyTex = new THREE.CanvasTexture(this.skyCanvas);
    this.skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(1250, 20, 16),
      new THREE.MeshBasicMaterial({ map: this.skyTex, side: THREE.BackSide, fog: false })
    );
    this.scene.add(this.skyDome);
    this.lastSkyState = "";

    // Bintang tipis untuk suasana malam Jakarta Utara
    const starCount = 420;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.44;
      const r = 1120;
      starPos[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
      starPos[i * 3 + 1] = Math.cos(phi) * r + 40;
      starPos[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
    this.starMat = new THREE.PointsMaterial({ color: 0xe2e8f0, size: 2.2, transparent: true, opacity: 0, fog: false });
    this.stars = new THREE.Points(starGeo, this.starMat);
    this.scene.add(this.stars);

    this._onResize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
      this.postfx.setSize(w, h);
    };
    window.addEventListener("resize", this._onResize);
  }

  setUltraQuality(enabled) {
    this.ultraGfx = Boolean(enabled);
    this.postfx.enabled = this.ultraGfx;
    this.reflGroup.visible = this.ultraGfx;
  }

  _updateSkyGradient(topColor, midColor, bottomColor, key) {
    if (this.lastSkyState === key) return;
    this.lastSkyState = key;
    const ctx = this.skyCanvas.getContext("2d");
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0.0, topColor);
    grad.addColorStop(0.45, midColor);
    grad.addColorStop(0.54, bottomColor);
    grad.addColorStop(1.0, bottomColor);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 4, 256);
    this.skyTex.needsUpdate = true;

    // Bake environment map untuk pantulan PBR pada bodi SUV & menara kaca
    try {
      const envScene = new THREE.Scene();
      const envSphere = new THREE.Mesh(
        new THREE.SphereGeometry(20, 12, 8),
        new THREE.MeshBasicMaterial({ map: this.skyTex, side: THREE.BackSide })
      );
      envScene.add(envSphere);
      if (this.envRT) this.envRT.dispose();
      this.envRT = this.pmrem.fromScene(envScene, 0.04);
      this.scene.environment = this.envRT.texture;
    } catch {
      // aman jika GPU driver membatasi PMREM
    }
  }

  _isClearOfRoads(x, z, margin = 10) {
    for (let i = 0; i < this.roadSegs.length; i++) {
      const s = this.roadSegs[i];
      const d = distToSegment2D(x, z, s.ax, s.az, s.bx, s.bz);
      if (d < s.halfW + margin) return false;
    }
    return true;
  }

  setVehicle(vehicleId) {
    if (this.currentVehicleId === vehicleId) return;
    this.currentVehicleId = vehicleId;
    const prevPos = this.playerVehicle.root.position.clone();
    const prevRot = this.playerVehicle.root.rotation.clone();
    this.scene.remove(this.playerVehicle.root);
    this.playerVehicle = buildPlayer3DVehicle(vehicleId);
    this.playerVehicle.root.position.copy(prevPos);
    this.playerVehicle.root.rotation.copy(prevRot);
    this.scene.add(this.playerVehicle.root);
  }

  cycleCamera() {
    const order = ["chase", "chaseFar", "cockpit", "hood"];
    const idx = order.indexOf(this.cameraMode);
    this.cameraMode = order[(idx + 1) % order.length];
    return this.getCameraLabel();
  }

  getCameraLabel() {
    switch (this.cameraMode) {
      case "chaseFar":
        return "Jauh 3D";
      case "cockpit":
        return "Dalam SUV";
      case "hood":
        return "Kap Mesin";
      default:
        return "Luar 3D";
    }
  }

  // Bangun ulang dunia 3D sekitar koordinat pemain (langsung dari koridor bawaan + fetch OSM)
  rebuildAround(lng, lat) {
    this.projector = makeGeoProjector(lng, lat);
    while (this.worldGroup.children.length > 0) {
      this.worldGroup.remove(this.worldGroup.children[0]);
    }
    while (this.trafficGroup.children.length > 0) {
      this.trafficGroup.remove(this.trafficGroup.children[0]);
    }
    while (this.reflGroup.children.length > 0) {
      this.reflGroup.remove(this.reflGroup.children[0]);
    }
    this.aiCars = [];
    this.roadSegs = [];
    this.lampGlowMats = [];
    this.lampPoolMats = [];
    this.beaconMats = [];
    this.lastRouteKey = "";

    // 1. Gambar koridor jalan utama bawaan (langsung tampil di frame 1!)
    this._buildFallbackCorridors();
    // 2. Bangun blok kota realistis + Procedural Instancing pohon/reflektor di KIRI-KANAN jalan
    this._buildAmbientCityBlocks();
    // 3. Coba stream data jalan & gedung asli dari OpenStreetMap Overpass API
    this._streamRealOSM(lng, lat);
  }

  _addRoadSegment(ax, az, bx, bz, width = 11.5, addLamps = true, yBias = 0, baseY = 0) {
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 1.5) return;

    const isElevated = baseY > 0.5;
    this.roadSegs.push({ ax, az, bx, bz, halfW: width / 2, elevated: isElevated, baseY });

    // Group induk memastikan aspal, marka, trotoar, & lampu jalan 100% sejajar!
    const segGroup = new THREE.Group();
    segGroup.position.set((ax + bx) / 2, 0, (az + bz) / 2);
    segGroup.rotation.y = Math.atan2(dx, dz); // +Z lokal mengarah persis dari A -> B

    const repY = Math.max(1, len / 14);
    const tex = this.asphaltPBR.map.clone();
    tex.needsUpdate = true;
    tex.repeat.set(1, repY);
    const rTex = this.asphaltPBR.roughnessMap.clone();
    rTex.needsUpdate = true;
    rTex.repeat.set(1, repY);
    const bTex = this.asphaltPBR.bumpMap.clone();
    bTex.needsUpdate = true;
    bTex.repeat.set(1, repY);

    const roadMat = new THREE.MeshStandardMaterial({
      map: tex,
      roughnessMap: rTex,
      bumpMap: bTex,
      bumpScale: 0.06,
      roughness: 0.72,
      metalness: 0.14,
    });
    const road = new THREE.Mesh(new THREE.PlaneGeometry(width, len), roadMat);
    road.rotation.x = -Math.PI / 2;
    road.position.y = baseY + 0.11 + yBias;
    road.receiveShadow = true;
    segGroup.add(road);

    // Lapisan Planar Reflection (pantulan cermin tipis pada aspal lembap)
    if (!isElevated && len > 8) {
      const reflPlane = new THREE.Mesh(new THREE.PlaneGeometry(width * 0.94, len), this.reflMat);
      reflPlane.rotation.x = -Math.PI / 2;
      reflPlane.position.set(0, baseY + 0.135 + yBias, 0);
      const rg = new THREE.Group();
      rg.position.set((ax + bx) / 2, 0, (az + bz) / 2);
      rg.rotation.y = Math.atan2(dx, dz);
      rg.add(reflPlane);
      this.reflGroup.add(rg);
    }

    if (isElevated) {
      // Dek beton tebal Jalan Layang (Tol Wiyoto Wiyono / Tol Pelabuhan)
      const deckMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.88 });
      const deck = new THREE.Mesh(new THREE.BoxGeometry(width + 1.8, 1.15, len + 0.6), deckMat);
      deck.position.y = baseY - 0.48 + yBias;
      segGroup.add(deck);

      // Pagar pembatas beton (Jersey barrier) kiri & kanan di atas tol layang
      const barrierMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.82 });
      const barrierGeo = new THREE.BoxGeometry(0.55, 1.05, len + 0.3);
      const bL = new THREE.Mesh(barrierGeo, barrierMat);
      bL.position.set(-(width / 2 + 0.55), baseY + 0.55 + yBias, 0);
      const bR = bL.clone();
      bR.position.x = width / 2 + 0.55;
      segGroup.add(bL, bR);

      // Tiang beton T-pier penyangga sampai ke tanah (y = 0)
      const pierMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.92 });
      const pierCount = Math.max(1, Math.floor(len / 46));
      for (let p = 0; p < pierCount; p++) {
        const zLocal = pierCount === 1 ? 0 : -len * 0.42 + (len * 0.84 * p) / (pierCount - 1);
        const col = new THREE.Mesh(new THREE.BoxGeometry(2.2, baseY - 0.8, 2.2), pierMat);
        col.position.set(0, (baseY - 0.8) / 2, zLocal);
        const capBeam = new THREE.Mesh(new THREE.BoxGeometry(width + 0.4, 0.9, 2.6), pierMat);
        capBeam.position.set(0, baseY - 1.1, zLocal);
        segGroup.add(col, capBeam);
      }
    } else {
      // Base trotoar rendah jalan bawah (top di y = 0.02, tidak pernah menutupi aspal!)
      const curbBaseMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.94 });
      const curbBase = new THREE.Mesh(new THREE.BoxGeometry(width + 4.4, 0.08, len + 0.6), curbBaseMat);
      curbBase.position.y = -0.02 + yBias * 0.5;
      segGroup.add(curbBase);

      // Kerb beton raised kiri & kanan
      const kerbMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.85 });
      const kerbGeo = new THREE.BoxGeometry(0.45, 0.18, len);
      const kerbL = new THREE.Mesh(kerbGeo, kerbMat);
      kerbL.position.set(-(width / 2 + 0.24), 0.12 + yBias, 0);
      const kerbR = kerbL.clone();
      kerbR.position.x = width / 2 + 0.24;
      segGroup.add(kerbL, kerbR);
    }

    // Lampu jalan lengan lengkung + kolam cahaya + volumetric light shaft saat malam
    if (addLamps && len > 40) {
      const steps = Math.min(8, Math.floor(len / 44));
      const poleMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.65, roughness: 0.35 });
      const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
      const poolMat = new THREE.MeshBasicMaterial({
        map: this.lampPoolTex,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      this.lampGlowMats.push(bulbMat);
      this.lampPoolMats.push(poolMat);

      for (let i = 1; i <= steps; i++) {
        const zLocal = -len / 2 + (len * i) / (steps + 1);
        const side = i % 2 === 0 ? 1 : -1;
        const xLocal = (width / 2 + (isElevated ? 0.55 : 1.2)) * side;

        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.15, 6.6, 8), poleMat);
        pole.position.set(xLocal, baseY + 3.3, zLocal);
        segGroup.add(pole);

        const arm = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.1, 0.12), poleMat);
        arm.position.set(xLocal - side * 0.72, baseY + 6.5, zLocal);
        segGroup.add(arm);

        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), bulbMat);
        bulb.position.set(xLocal - side * 1.45, baseY + 6.35, zLocal);
        segGroup.add(bulb);

        // Volumetric light shaft menggantung hangat dari tiap lampu jalan
        const shaft = new THREE.Mesh(
          new THREE.CylinderGeometry(0.22, 3.8, 6.2, 14, 1, true),
          this.lampShaftMat
        );
        shaft.position.set(xLocal - side * 1.45, baseY + 3.25, zLocal);
        segGroup.add(shaft);

        const pool = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), poolMat);
        pool.rotation.x = -Math.PI / 2;
        pool.position.set(xLocal - side * 2.2, baseY + 0.13 + yBias, zLocal);
        segGroup.add(pool);
      }
    }

    this.worldGroup.add(segGroup);

    // Tutup persimpangan melingkar di kedua ujung agar tikungan mulus
    const capMat = new THREE.MeshStandardMaterial({ color: 0x262b33, roughness: 0.85 });
    const capGeo = new THREE.CylinderGeometry(width / 2, width / 2, isElevated ? 1.15 : 0.04, 16);
    const capY = isElevated ? baseY - 0.44 + yBias : 0.08 + yBias;
    const capA = new THREE.Mesh(capGeo, capMat);
    capA.position.set(ax, capY, az);
    const capB = capA.clone();
    capB.position.set(bx, capY, bz);
    this.worldGroup.add(capA, capB);
  }

  _buildFallbackCorridors() {
    const roadChoices = [
      { kind: "car", color: 0xf8fafc },
      { kind: "car", color: 0x38bdf8 },
      { kind: "car", color: 0x94a3b8 },
      { kind: "motor", color: 0x22c55e },
      { kind: "bus", color: 0xfacc15 },
      { kind: "truck", color: 0xdc2626 },
    ];

    let corIdx = 0;
    for (const cor of ROAD_CORRIDORS) {
      corIdx++;
      const w = cor.profile === "toll" ? 16 : cor.profile === "arterial" ? 13.5 : 11;
      const baseY = cor.elevationHeight || 0;
      for (let i = 0; i < cor.coords.length - 1; i++) {
        const [ax, az] = this.projector.toXZ(cor.coords[i][0], cor.coords[i][1]);
        const [bx, bz] = this.projector.toXZ(cor.coords[i + 1][0], cor.coords[i + 1][1]);
        if (Math.hypot(ax, az) > 1250 && Math.hypot(bx, bz) > 1250) continue;
        this._addRoadSegment(ax, az, bx, bz, w, true, (corIdx % 6) * 0.008, baseY);

        const segLen = Math.hypot(bx - ax, bz - az);
        if (this.aiCars.length < 32 && segLen > 70) {
          const pick = roadChoices[Math.floor(Math.random() * roadChoices.length)];
          const mesh = buildAiCar3D(pick.kind, pick.color);
          this.trafficGroup.add(mesh);
          this.aiCars.push({
            mesh,
            ax,
            az,
            bx,
            bz,
            baseY,
            len: segLen,
            t: Math.random(),
            dir: Math.random() < 0.5 ? 1 : -1,
            speed: pick.kind === "motor" ? 18 : pick.kind === "truck" ? 10 : 14,
          });
        }
      }
    }
  }

  _addStylizedTree(x, z, trunkMat, leafMatA, leafMatB) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.36, 4.2, 7), trunkMat);
    trunk.position.y = 2.1;
    g.add(trunk);
    const crown1 = new THREE.Mesh(new THREE.SphereGeometry(2.2, 8, 7), leafMatA);
    crown1.position.set(0, 4.8, 0);
    crown1.scale.y = 0.85;
    const crown2 = new THREE.Mesh(new THREE.SphereGeometry(1.5, 7, 6), leafMatB);
    crown2.position.set(1.1, 4.3, 0.7);
    const crown3 = new THREE.Mesh(new THREE.SphereGeometry(1.4, 7, 6), leafMatA);
    crown3.position.set(-1.0, 4.5, -0.6);
    g.add(crown1, crown2, crown3);
    this.worldGroup.add(g);
  }

  _addDetailedBuilding(x, z, yaw, styleIdx) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = yaw;

    const baseMat = this.facadeMats[styleIdx % this.facadeMats.length];
    const mat = baseMat.clone();
    if (mat.map) {
      mat.map = mat.map.clone();
      mat.map.needsUpdate = true;
      mat.map.repeat.set(1, 1);
    }
    if (mat.emissiveMap) {
      mat.emissiveMap = mat.emissiveMap.clone();
      mat.emissiveMap.needsUpdate = true;
      mat.emissiveMap.repeat.set(1, 1);
    }

    const bodyGroup = new THREE.Group();
    if (styleIdx === 1) {
      // Menara kaca bertingkat dengan lampu beacon merah di puncak
      const w = 22 + Math.random() * 14;
      const d = 18 + Math.random() * 12;
      const h = 34 + Math.random() * 34;
      const podium = new THREE.Mesh(new THREE.BoxGeometry(w + 6, 7.5, d + 6), [mat, mat, this.roofMat, this.roofMat, mat, mat]);
      podium.position.y = 3.75;
      const tower = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [mat, mat, this.roofMat, this.roofMat, mat, mat]);
      tower.position.y = h / 2;
      const crown = new THREE.Mesh(new THREE.BoxGeometry(w * 0.72, 6, d * 0.72), [mat, mat, this.roofMat, this.roofMat, mat, mat]);
      crown.position.y = h + 3;
      bodyGroup.add(podium, tower, crown);

      const beaconMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.65, 8, 8), beaconMat);
      beacon.position.y = h + 7.2;
      bodyGroup.add(beacon);
      this.beaconMats.push(beaconMat);
    } else if (styleIdx === 2) {
      // Deretan ruko khas Jakarta Utara (rendah & memanjang)
      const w = 22 + Math.random() * 10;
      const d = 11 + Math.random() * 4;
      const h = 8.5 + Math.random() * 3.5;
      const shop = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [mat, mat, this.roofMat, this.roofMat, mat, mat]);
      shop.position.y = h / 2;
      bodyGroup.add(shop);
    } else {
      // Apartemen / hotel modern bertingkat
      const w = 18 + Math.random() * 14;
      const d = 14 + Math.random() * 10;
      const h = 18 + Math.random() * 20;
      const apt = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [mat, mat, this.roofMat, this.roofMat, mat, mat]);
      apt.position.y = h / 2;
      bodyGroup.add(apt);
    }

    g.add(bodyGroup);
    return { group: g, mat };
  }

  _buildAmbientCityBlocks() {
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.92 });
    const leafMatA = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.85 });
    const leafMatB = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.82 });

    this.fallbackBuildingsGroup = new THREE.Group();
    this.fallbackBuildingMats = [];

    const treePositions = [];
    const reflectorMatrices = [];
    const dummy = new THREE.Object3D();

    // Kumpulkan posisi pohon (instanced) & reflektor mata kucing (instanced) serta bangun gedung di kiri-kanan jalan
    let bldPlaced = 0;
    for (const s of this.roadSegs) {
      const dx = s.bx - s.ax;
      const dz = s.bz - s.az;
      const len = Math.hypot(dx, dz);
      if (len < 22 || Math.hypot(s.ax, s.az) > 1050) continue;
      const nx = -dz / len;
      const nz = dx / len;
      const yaw = Math.atan2(dx, dz);
      const baseY = s.baseY || 0;

      // Mata kucing reflektor bercahaya di sepanjang tepi lajur jalan & Tol Layang
      const reflCount = Math.min(10, Math.floor(len / 22));
      for (let r = 1; r <= reflCount && reflectorMatrices.length < 380; r++) {
        const rt = r / (reflCount + 1);
        for (const side of [-1, 1]) {
          dummy.position.set(
            s.ax + dx * rt + nx * (s.halfW - 0.55) * side,
            baseY + 0.16,
            s.az + dz * rt + nz * (s.halfW - 0.55) * side
          );
          dummy.rotation.set(0, yaw, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          reflectorMatrices.push(dummy.matrix.clone());
        }
      }

      if (len < 30) continue;
      const slots = Math.min(8, Math.floor(len / 48));
      for (let i = 1; i <= slots; i++) {
        const t = i / (slots + 1);
        for (const side of [-1, 1]) {
          // Pohon rindang di pinggir trotoar jalan bawah (dijamin bebas jalan!)
          if (!s.elevated && treePositions.length < 180 && Math.random() < 0.78) {
            const tx = s.ax + dx * t + nx * (s.halfW + 5.2) * side;
            const tz = s.az + dz * t + nz * (s.halfW + 5.2) * side;
            if (this._isClearOfRoads(tx, tz, 4.2)) {
              treePositions.push({ x: tx, z: tz, s: 0.8 + Math.random() * 0.5 });
            }
          }

          // Gedung di belakang jalur hijau/trotoar (clearance ketat >= 18m dari tepi jalan)
          if (bldPlaced < 120 && Math.random() < 0.82) {
            const styleIdx = Math.random() < 0.3 ? 1 : Math.random() < 0.58 ? 2 : 0;
            const setback = styleIdx === 1 ? 30 + Math.random() * 14 : 23 + Math.random() * 10;
            const bx = s.ax + dx * t + nx * (s.halfW + setback) * side;
            const bz = s.az + dz * t + nz * (s.halfW + setback) * side;
            if (this._isClearOfRoads(bx, bz, 16)) {
              const built = this._addDetailedBuilding(bx, bz, yaw + Math.PI / 2, styleIdx);
              this.fallbackBuildingsGroup.add(built.group);
              this.fallbackBuildingMats.push(built.mat);
              bldPlaced++;
            }
          }
        }
      }
    }

    // Procedural Instancing: Pohon Tropis (180+ pohon hanya dalam 3 draw calls!)
    if (treePositions.length > 0) {
      const tCount = treePositions.length;
      const trunkInst = new THREE.InstancedMesh(
        new THREE.CylinderGeometry(0.22, 0.36, 4.2, 7),
        trunkMat,
        tCount
      );
      const crownAInst = new THREE.InstancedMesh(
        new THREE.SphereGeometry(2.2, 8, 7),
        leafMatA,
        tCount
      );
      const crownBInst = new THREE.InstancedMesh(
        new THREE.SphereGeometry(1.5, 7, 6),
        leafMatB,
        tCount
      );
      for (let i = 0; i < tCount; i++) {
        const tp = treePositions[i];
        dummy.position.set(tp.x, 2.1 * tp.s, tp.z);
        dummy.rotation.set(0, i * 1.1, 0);
        dummy.scale.set(tp.s, tp.s, tp.s);
        dummy.updateMatrix();
        trunkInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(tp.x, 4.8 * tp.s, tp.z);
        dummy.scale.set(tp.s, tp.s * 0.85, tp.s);
        dummy.updateMatrix();
        crownAInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(tp.x + 1.0 * tp.s, 4.3 * tp.s, tp.z + 0.65 * tp.s);
        dummy.scale.set(tp.s, tp.s, tp.s);
        dummy.updateMatrix();
        crownBInst.setMatrixAt(i, dummy.matrix);
      }
      trunkInst.instanceMatrix.needsUpdate = true;
      crownAInst.instanceMatrix.needsUpdate = true;
      crownBInst.instanceMatrix.needsUpdate = true;
      this.worldGroup.add(trunkInst, crownAInst, crownBInst);
    }

    // Procedural Instancing: Reflektor Mata Kucing (ratusan stud bercahaya dalam 1 draw call!)
    if (reflectorMatrices.length > 0) {
      const reflMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
      this.lampGlowMats.push(reflMat);
      const reflInst = new THREE.InstancedMesh(
        new THREE.BoxGeometry(0.18, 0.08, 0.34),
        reflMat,
        reflectorMatrices.length
      );
      for (let i = 0; i < reflectorMatrices.length; i++) {
        reflInst.setMatrixAt(i, reflectorMatrices[i]);
      }
      reflInst.instanceMatrix.needsUpdate = true;
      this.worldGroup.add(reflInst);
    }

    // Skyline gedung tinggi di sekeliling horizon (dijamin bebas jalan!)
    for (let i = 0; i < 48; i++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = 260 + Math.random() * 440;
      const bx = Math.cos(ang) * dist;
      const bz = Math.sin(ang) * dist;
      if (!this._isClearOfRoads(bx, bz, 26)) continue;
      const built = this._addDetailedBuilding(bx, bz, Math.random() * Math.PI, Math.random() < 0.55 ? 1 : 0);
      this.fallbackBuildingsGroup.add(built.group);
      this.fallbackBuildingMats.push(built.mat);
    }

    this.worldGroup.add(this.fallbackBuildingsGroup);
  }

  async _streamRealOSM(lng, lat) {
    if (this.osmFetching) return;
    this.osmFetching = true;
    if (this.statusEl) {
      this.statusEl.hidden = false;
      this.statusEl.textContent = "Memuat jalan & gedung 3D asli Jakarta Utara…";
    }

    const query = `[out:json][timeout:14];(way["highway"~"^(motorway|trunk|primary|secondary|tertiary|residential)$"](around:480,${lat.toFixed(5)},${lng.toFixed(5)});way["building"](around:360,${lat.toFixed(5)},${lng.toFixed(5)}););out geom;`;

    try {
      const res = await fetch("https://overpass-api.de/api/interpreter", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
        body: `data=${encodeURIComponent(query)}`,
      });
      if (!res.ok) throw new Error("Overpass HTTP error");
      const data = await res.json();
      const elements = data?.elements || [];

      const roofMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.92 });
      let roadCount = 0;
      let bldCount = 0;

      for (const el of elements) {
        const geom = el.geometry;
        if (!Array.isArray(geom) || geom.length < 2) continue;

        if (el.tags?.highway && roadCount < 140) {
          roadCount++;
          const hw = el.tags.highway;
          const w =
            hw === "motorway" || hw === "trunk"
              ? 15
              : hw === "primary"
                ? 12.5
                : hw === "secondary"
                  ? 10.5
                  : hw === "tertiary"
                    ? 8.5
                    : 6.5;
          const yBias = hw === "motorway" || hw === "trunk" ? 0.03 : hw === "primary" ? 0.02 : 0.01;
          for (let i = 0; i < geom.length - 1; i++) {
            const [ax, az] = this.projector.toXZ(geom[i].lon, geom[i].lat);
            const [bx, bz] = this.projector.toXZ(geom[i + 1].lon, geom[i + 1].lat);
            this._addRoadSegment(ax, az, bx, bz, w, w >= 10, yBias);
          }
        } else if (el.tags?.building && bldCount < 220) {
          bldCount++;
          const shape = new THREE.Shape();
          for (let i = 0; i < geom.length; i++) {
            const [px, pz] = this.projector.toXZ(geom[i].lon, geom[i].lat);
            if (i === 0) shape.moveTo(px, -pz);
            else shape.lineTo(px, -pz);
          }
          const levels = Number(el.tags["building:levels"]) || (2 + Math.floor(Math.random() * 5));
          const height = Math.max(5, Math.min(72, levels * 3.8));
          const extrude = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false });
          extrude.rotateX(-Math.PI / 2);
          const mesh = new THREE.Mesh(extrude, [roofMat, this.buildingMat]);
          this.worldGroup.add(mesh);
        }
      }

      // Hanya sembunyikan gedung fallback jika data gedung OSM asli benar-benar banyak!
      if (bldCount >= 25 && this.fallbackBuildingsGroup) {
        this.worldGroup.remove(this.fallbackBuildingsGroup);
        this.fallbackBuildingsGroup = null;
      }

      if (this.statusEl) {
        this.statusEl.textContent = `Jalan & gedung asli dimuat (${roadCount} ruas, ${bldCount} gedung)`;
        setTimeout(() => {
          if (this.statusEl) this.statusEl.hidden = true;
        }, 2800);
      }
    } catch {
      if (this.statusEl) {
        this.statusEl.textContent = "Mode 3D Cepat (koridor Jakut bawaan aktif)";
        setTimeout(() => {
          if (this.statusEl) this.statusEl.hidden = true;
        }, 2400);
      }
    } finally {
      this.osmFetching = false;
    }
  }

  _syncRouteAndBeacon(routeCoords, mission, timeSec) {
    const key = `${mission ? `${mission.phase}_${mission.pickupId}_${mission.dropoffId}` : "none"}_${routeCoords.length}`;
    if (key !== this.lastRouteKey) {
      this.lastRouteKey = key;
      while (this.routeGroup.children.length > 0) {
        this.routeGroup.remove(this.routeGroup.children[0]);
      }

      if (mission && routeCoords.length >= 2) {
        const color = mission.phase === "dropoff" ? 0x22c55e : 0x38bdf8;
        const pts = routeCoords.map(([lng, lat]) => {
          const [x, z] = this.projector.toXZ(lng, lat);
          return new THREE.Vector3(x, 0.35, z);
        });
        const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
        const lineMat = new THREE.LineBasicMaterial({ color, linewidth: 3 });
        this.routeGroup.add(new THREE.Line(lineGeo, lineMat));

        // Pita bercahaya sejajar di atas aspal memakai parent Group yaw (tidak menyilang!)
        const ribbonMat = new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.72,
          side: THREE.DoubleSide,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        });
        for (let i = 0; i < pts.length - 1; i++) {
          const a = pts[i];
          const b = pts[i + 1];
          const len = a.distanceTo(b);
          if (len < 1) continue;
          const rg = new THREE.Group();
          rg.position.set((a.x + b.x) / 2, 0.28, (a.z + b.z) / 2);
          rg.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
          const seg = new THREE.Mesh(new THREE.PlaneGeometry(1.5, len), ribbonMat);
          seg.rotation.x = -Math.PI / 2;
          rg.add(seg);
          this.routeGroup.add(rg);
        }
      }
    }

    if (mission) {
      const targetId = mission.phase === "pickup" ? mission.pickupId : mission.dropoffId;
      const target = LANDMARKS.find((l) => l.id === targetId);
      if (target) {
        const [tx, tz] = this.projector.toXZ(target.coords[0], target.coords[1]);
        this.beaconGroup.position.set(tx, 0, tz);
        const col = mission.phase === "dropoff" ? 0x22c55e : 0x38bdf8;
        this.beaconBeam.material.color.setHex(col);
        this.beaconRing.material.color.setHex(col);
        this.beaconRing.scale.setScalar(1 + Math.sin(timeSec * 4) * 0.14);
        this.beaconGroup.visible = true;
      }
    } else {
      this.beaconGroup.visible = false;
    }
  }

  _updateLighting(hour, nowSec = 0) {
    const h = ((hour % 24) + 24) % 24;
    let fogHex = 0xcfe8fb;
    let sunIntensity = 1.35;
    let sunColor = 0xfffbeb;
    let hemiIntensity = 0.92;
    let fogDensity = 0.0014;
    let isNight = false;
    let windowGlow = 0.04;
    let poolAlpha = 0;

    let period = "day";
    if (h >= 19 || h < 5.3) {
      period = "night";
      // Malam Jakarta yang atmosferik & tetap jelas terbaca
      this._updateSkyGradient("#020617", "#0f172a", "#1e293b", "night");
      fogHex = 0x162033;
      sunIntensity = 0.42;
      sunColor = 0x94a3b8;
      hemiIntensity = 0.56;
      fogDensity = 0.0019;
      isNight = true;
      windowGlow = 1.45;
      poolAlpha = 0.65;
      this.starMat.opacity = 0.82;
    } else if (h >= 16.6 && h < 19) {
      period = "golden";
      // Golden Hour / Senja Jakarta Utara
      this._updateSkyGradient("#1e3a8a", "#c2410c", "#fdba74", "golden");
      fogHex = 0xd98a5f;
      sunIntensity = 1.1;
      sunColor = 0xfdba74;
      hemiIntensity = 0.7;
      fogDensity = 0.0016;
      isNight = h >= 17.8;
      windowGlow = 0.78;
      poolAlpha = isNight ? 0.42 : 0.14;
      this.starMat.opacity = h >= 18.2 ? 0.3 : 0;
    } else if (h >= 5.3 && h < 7.2) {
      period = "dawn";
      // Pagi / Fajar
      this._updateSkyGradient("#38bdf8", "#93c5fd", "#fde68a", "dawn");
      fogHex = 0xe8d5b7;
      sunIntensity = 0.95;
      sunColor = 0xfef3c7;
      hemiIntensity = 0.76;
      windowGlow = 0.32;
      poolAlpha = 0.1;
      this.starMat.opacity = 0;
    } else {
      period = "day";
      // Siang Cerah
      this._updateSkyGradient("#0284c7", "#7dd3fc", "#e0f2fe", "day");
      fogHex = 0xdbeafe;
      this.starMat.opacity = 0;
    }

    this.postfx.setGradingPreset(period);
    this.reflMat.uniforms.uOpacity.value = isNight ? 0.32 : period === "golden" ? 0.2 : 0.11;
    this.reflMat.uniforms.uTime.value = nowSec;
    this.lampShaftMat.uniforms.uIntensity.value = isNight ? 0.22 : period === "golden" ? 0.06 : 0;
    this.lampShaftMat.uniforms.uTime.value = nowSec;

    this.scene.background.setHex(fogHex);
    this.scene.fog.color.setHex(fogHex);
    this.scene.fog.density = fogDensity;
    this.sunLight.intensity = sunIntensity;
    this.sunLight.color.setHex(sunColor);
    this.hemiLight.intensity = hemiIntensity;
    this.buildingMat.emissiveIntensity = windowGlow;
    if (this.facadeMats) {
      for (const fm of this.facadeMats) fm.emissiveIntensity = windowGlow;
    }
    if (this.fallbackBuildingMats) {
      for (const fm of this.fallbackBuildingMats) fm.emissiveIntensity = windowGlow;
    }

    const headPower = isNight ? 2.4 : 0;
    const beamAlpha = isNight ? 0.56 : 0;
    for (const l of this.playerVehicle.headLights) l.intensity = headPower;
    for (const c of this.playerVehicle.headCones) {
      if (c.material.uniforms?.uIntensity) {
        c.material.uniforms.uIntensity.value = isNight ? 0.28 : 0;
        c.material.uniforms.uTime.value = nowSec;
      } else {
        c.material.opacity = beamAlpha;
      }
    }
    for (const bm of this.lampGlowMats) {
      bm.color.setHex(isNight ? 0xfef08a : 0xcbd5e1);
    }
    for (const pm of this.lampPoolMats) {
      pm.opacity = poolAlpha;
    }
    const blinkOn = Math.sin(nowSec * 3.5) > 0.25;
    for (const bm of this.beaconMats) {
      bm.color.setHex(isNight && blinkOn ? 0xff4d4d : 0x7f1d1d);
    }
  }

  _drawMinimap(lng, lat, bearing, routeCoords, mission) {
    const ctx = this.minimapCtx;
    if (!ctx) return;
    const w = this.minimapCanvas.width;
    const h = this.minimapCanvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const scale = 0.12; // px per meter

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "rgba(15, 23, 42, 0.92)";
    ctx.fillRect(0, 0, w, h);

    const [px, pz] = this.projector.toXZ(lng, lat);

    ctx.save();
    ctx.translate(cx, cy);

    // Gambar ruas jalan bawah dulu, lalu ruas Tol Layang (atas) dengan highlight amber agar jelas beda level!
    if (this.roadSegs.length > 0) {
      for (const pass of ["ground", "elevated"]) {
        ctx.strokeStyle = pass === "elevated" ? "rgba(251, 191, 36, 0.92)" : "rgba(203, 213, 225, 0.65)";
        ctx.lineWidth = pass === "elevated" ? 3.0 : 1.5;
        for (let i = 0; i < this.roadSegs.length; i++) {
          const s = this.roadSegs[i];
          if ((pass === "elevated") !== Boolean(s.elevated)) continue;
          const mx1 = (s.ax - px) * scale;
          const my1 = (s.az - pz) * scale;
          const mx2 = (s.bx - px) * scale;
          const my2 = (s.bz - pz) * scale;
          if (Math.abs(mx1) > w && Math.abs(mx2) > w) continue;
          if (Math.abs(my1) > h && Math.abs(my2) > h) continue;
          ctx.beginPath();
          ctx.moveTo(mx1, my1);
          ctx.lineTo(mx2, my2);
          ctx.stroke();
        }
      }
    } else {
      ctx.strokeStyle = "rgba(148, 163, 184, 0.55)";
      ctx.lineWidth = 2;
      for (const cor of ROAD_CORRIDORS) {
        ctx.beginPath();
        for (let i = 0; i < cor.coords.length; i++) {
          const [rx, rz] = this.projector.toXZ(cor.coords[i][0], cor.coords[i][1]);
          const mx = (rx - px) * scale;
          const my = (rz - pz) * scale;
          if (i === 0) ctx.moveTo(mx, my);
          else ctx.lineTo(mx, my);
        }
        ctx.stroke();
      }
    }

    // Gambar rute orderan aktif
    if (mission && routeCoords.length >= 2) {
      ctx.strokeStyle = mission.phase === "dropoff" ? "#22c55e" : "#38bdf8";
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let i = 0; i < routeCoords.length; i++) {
        const [rx, rz] = this.projector.toXZ(routeCoords[i][0], routeCoords[i][1]);
        const mx = (rx - px) * scale;
        const my = (rz - pz) * scale;
        if (i === 0) ctx.moveTo(mx, my);
        else ctx.lineTo(mx, my);
      }
      ctx.stroke();

      const targetId = mission.phase === "pickup" ? mission.pickupId : mission.dropoffId;
      const target = LANDMARKS.find((l) => l.id === targetId);
      if (target) {
        const [tx, tz] = this.projector.toXZ(target.coords[0], target.coords[1]);
        ctx.fillStyle = mission.phase === "dropoff" ? "#22c55e" : "#38bdf8";
        ctx.beginPath();
        ctx.arc((tx - px) * scale, (tz - pz) * scale, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Segitiga mobil pemain
    ctx.rotate((bearing * Math.PI) / 180);
    ctx.fillStyle = "#f8fafc";
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(5, 6);
    ctx.lineTo(0, 3);
    ctx.lineTo(-5, 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  renderFrame({
    lng,
    lat,
    bearing,
    speed,
    maxSpeed,
    turnInput,
    isBraking,
    simHour,
    mission,
    routeCoords,
    playerElevationHeight = 0,
    dt,
    nowSec,
  }) {
    const [px, pz] = this.projector.toXZ(lng, lat);

    // Jika pemain pergi sangat jauh (> 900m) dari pusat dunia 3D, rebake ringan di sekitar
    if (Math.hypot(px, pz) > 950) {
      this.rebuildAround(lng, lat);
    }

    // Transisi ketinggian halus (0m jalan bawah <-> 8.5m Tol Layang atas)
    this.playerY = this.playerY || 0;
    this.playerY += (playerElevationHeight - this.playerY) * Math.min(1, dt * 6);
    const py = this.playerY;

    const [x, z] = this.projector.toXZ(lng, lat);
    const pv = this.playerVehicle;
    pv.root.position.set(x, py, z);
    // Bearing 0 = utara (-Z), 90 = timur (+X)
    const yaw = -(bearing * Math.PI) / 180;
    pv.root.rotation.y = yaw;

    // Animasi bodi roll, roda berputar, ban depan belok, & setir dalam kabin
    const speedRatio = Math.abs(speed) / Math.max(0.0001, maxSpeed);
    const targetRoll = turnInput * -0.055 * Math.min(1, speedRatio * 1.4);
    pv.root.rotation.z += (targetRoll - pv.root.rotation.z) * Math.min(1, dt * 8);

    this.wheelSpin += speedRatio * (speed >= 0 ? -1 : 1) * dt * 16;
    for (const w of pv.wheels) w.rotation.x = this.wheelSpin;

    this.steerAngle += (turnInput * -0.45 - this.steerAngle) * Math.min(1, dt * 10);
    for (const sg of pv.frontSteerGroups) sg.rotation.y = this.steerAngle;

    if (pv.steeringWheel) {
      pv.steeringWheel.rotation.z = this.steerAngle * 2.2;
    }

    for (const bm of pv.brakeMats) {
      bm.emissiveIntensity = isBraking ? 2.6 : 0.35;
    }

    // Gerakkan kendaraan AI 3D di elevasi jalurnya masing-masing (0m bawah / 8.5m atas)
    for (const car of this.aiCars) {
      car.t += (car.dir * car.speed * dt) / Math.max(10, car.len);
      if (car.t > 1) {
        car.t = 1;
        car.dir = -1;
      } else if (car.t < 0) {
        car.t = 0;
        car.dir = 1;
      }
      const dx = car.bx - car.ax;
      const dz = car.bz - car.az;
      const nx = -dz / car.len;
      const nz = dx / car.len;
      const lane = 2.9 * car.dir;
      car.mesh.position.set(
        car.ax + dx * car.t + nx * lane,
        car.baseY || 0,
        car.az + dz * car.t + nz * lane
      );
      const heading = Math.atan2(dx * car.dir, dz * car.dir);
      car.mesh.rotation.y = heading + Math.PI;
    }

    // Pencahayaan siang/senja/malam + sky dome + rute + beacon
    this.skyDome.position.set(x, 0, z);
    this.stars.position.set(x, 0, z);
    this._updateLighting(simHour, nowSec);
    this._syncRouteAndBeacon(routeCoords, mission, nowSec);

    // Posisikan kamera mengikuti elevasi kendaraan (py)
    const forwardX = Math.sin((bearing * Math.PI) / 180);
    const forwardZ = -Math.cos((bearing * Math.PI) / 180);
    const rightX = Math.cos((bearing * Math.PI) / 180);
    const rightZ = Math.sin((bearing * Math.PI) / 180);

    if (this.cameraMode === "cockpit") {
      const eyeOffsetRight = this.currentVehicleId === "mobil" ? 0.42 : 0;
      const eyeY =
        py +
        (this.currentVehicleId === "truk"
          ? 2.25
          : this.currentVehicleId === "motor"
            ? 1.72
            : 1.42);
      const eyeBack = this.currentVehicleId === "truk" ? -3.45 : -0.05;
      this.camera.position.set(
        x + rightX * eyeOffsetRight - forwardX * eyeBack,
        eyeY,
        z + rightZ * eyeOffsetRight - forwardZ * eyeBack
      );
      this.camera.lookAt(
        x + rightX * eyeOffsetRight + forwardX * 26,
        eyeY - 0.16,
        z + rightZ * eyeOffsetRight + forwardZ * 26
      );
      this.camera.fov = 68;
    } else if (this.cameraMode === "hood") {
      this.camera.position.set(x + forwardX * 0.7, py + 1.38, z + forwardZ * 0.7);
      this.camera.lookAt(x + forwardX * 32, py + 1.0, z + forwardZ * 32);
      this.camera.fov = 66 + speedRatio * 8;
    } else {
      const dist = this.cameraMode === "chaseFar" ? 13.5 : 8.2;
      const height = py + (this.cameraMode === "chaseFar" ? 6.2 : 3.9);
      const targetPos = new THREE.Vector3(
        x - forwardX * dist,
        height,
        z - forwardZ * dist
      );
      this.cameraPosSmooth.lerp(targetPos, Math.min(1, dt * 8.5));
      this.camera.position.copy(this.cameraPosSmooth);
      this.camera.lookAt(x + forwardX * 8, py + 1.4, z + forwardZ * 8);
      this.camera.fov = 60 + speedRatio * 10;
    }
    this.camera.updateProjectionMatrix();

    this._drawMinimap(lng, lat, bearing, routeCoords, mission);

    // Pass 1: Planar Reflection mirror kamera terhadap permukaan aspal jalan (y = 0.14)
    if (this.ultraGfx && this.reflGroup && this.reflRT && this.reflCam) {
      const mirrorY = 0.14;
      this.reflCam.fov = this.camera.fov;
      this.reflCam.aspect = this.camera.aspect;
      this.reflCam.near = this.camera.near;
      this.reflCam.far = this.camera.far;
      this.reflCam.position.set(
        this.camera.position.x,
        2 * mirrorY - this.camera.position.y,
        this.camera.position.z
      );

      this.camera.updateMatrixWorld();
      const lookDir = this._tmpReflDir || (this._tmpReflDir = new THREE.Vector3());
      const target = this._tmpReflTarget || (this._tmpReflTarget = new THREE.Vector3());
      this.camera.getWorldDirection(lookDir);
      target.copy(this.camera.position).addScaledVector(lookDir, 40);
      target.y = 2 * mirrorY - target.y;

      this.reflCam.up.set(0, 1, 0);
      this.reflCam.lookAt(target);
      this.reflCam.updateProjectionMatrix();

      this.reflGroup.visible = false;
      this.renderer.setRenderTarget(this.reflRT);
      this.renderer.render(this.scene, this.reflCam);
      this.renderer.setRenderTarget(null);
      this.reflGroup.visible = true;
    }

    // Pass 2: Render utama melalui PostFX (Emissive Bloom + ACES + Color Grading)
    if (this.postfx) {
      this.postfx.render(this.scene, this.camera);
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }
}
