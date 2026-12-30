import * as THREE from "./vendor/three.module.min.js";
import { ROAD_CORRIDORS, LANDMARKS } from "./data.js";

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

// --- Generator Tekstur Prosedural (Canvas, tanpa file eksternal) ---
function makeAsphaltTexture() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext("2d");

  ctx.fillStyle = "#2b3038";
  ctx.fillRect(0, 0, c.width, c.height);

  // Noise butiran aspal realistis
  for (let i = 0; i < 6000; i++) {
    const x = Math.random() * c.width;
    const y = Math.random() * c.height;
    const v = 35 + Math.floor(Math.random() * 28);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Garis tepi putih
  ctx.fillStyle = "rgba(241,245,249,0.78)";
  ctx.fillRect(10, 0, 5, c.height);
  ctx.fillRect(c.width - 15, 0, 5, c.height);

  // Marka tengah putus-putus kuning/putih khas jalan Jakarta
  ctx.fillStyle = "#facc15";
  for (let y = 0; y < c.height; y += 64) {
    ctx.fillRect(c.width / 2 - 3, y + 8, 6, 36);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

function makeBuildingTextures() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");

  const ec = document.createElement("canvas");
  ec.width = 256;
  ec.height = 256;
  const ectx = ec.getContext("2d");

  ctx.fillStyle = "#d6d9df";
  ctx.fillRect(0, 0, 256, 256);
  ectx.fillStyle = "#000000";
  ectx.fillRect(0, 0, 256, 256);

  // Grid jendela apartemen/ruko Jakarta
  const cols = 6;
  const rows = 8;
  const padX = 10;
  const padY = 8;
  const w = (256 - padX * (cols + 1)) / cols;
  const h = (256 - padY * (rows + 1)) / rows;

  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const x = padX + col * (w + padX);
      const y = padY + r * (h + padY);
      ctx.fillStyle = "#334155";
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = "rgba(186,230,253,0.32)";
      ctx.fillRect(x + 2, y + 2, w - 4, h * 0.45);

      if (Math.random() < 0.52) {
        const warm = Math.random() < 0.72;
        ectx.fillStyle = warm ? "#fde68a" : "#bae6fd";
        ectx.fillRect(x + 1, y + 1, w - 2, h - 2);
      }
    }
  }

  const map = new THREE.CanvasTexture(c);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(0.055, 0.055);
  const emissiveMap = new THREE.CanvasTexture(ec);
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.repeat.set(0.055, 0.055);
  return { map, emissiveMap };
}

function makeGroundTexture() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#4b5b52";
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3000; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const g = 72 + Math.floor(Math.random() * 34);
    ctx.fillStyle = `rgb(${g - 10},${g + 4},${g - 6})`;
    ctx.fillRect(x, y, 3, 3);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(90, 90);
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

  function addHeadlightCone(x, y, z) {
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(2.6, 14, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xfef9c3,
        transparent: true,
        opacity: 0.08,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    cone.rotation.x = Math.PI / 2;
    cone.position.set(x, y - 0.1, z - 7.1);
    root.add(cone);
    headCones.push(cone);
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

    // Tekstur prosedural bersama
    this.asphaltTex = makeAsphaltTexture();
    this.buildingTex = makeBuildingTextures();
    this.groundTex = makeGroundTexture();

    // Tanah utama
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(3200, 3200),
      new THREE.MeshStandardMaterial({ map: this.groundTex, roughness: 0.96, metalness: 0.02 })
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
    this.osmLoadedCenters = [];
    this.osmFetching = false;
    this.lastRouteKey = "";
    this.buildingMat = new THREE.MeshStandardMaterial({
      map: this.buildingTex.map,
      emissive: 0xffe8a3,
      emissiveMap: this.buildingTex.emissiveMap,
      emissiveIntensity: 0.05,
      roughness: 0.78,
      metalness: 0.1,
    });
    this.lampGlowMats = [];

    this._onResize = () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    };
    window.addEventListener("resize", this._onResize);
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
    this.aiCars = [];
    this.lampGlowMats = [];
    this.lastRouteKey = "";

    // 1. Gambar koridor jalan utama bawaan (langsung tampil di frame 1!)
    this._buildFallbackCorridors();
    // 2. Bangun blok kota prosedural (gedung & pohon) di sekitar agar kota terasa hidup
    this._buildAmbientCityBlocks();
    // 3. Coba stream data jalan & gedung asli dari OpenStreetMap Overpass API
    this._streamRealOSM(lng, lat);
  }

  _addRoadSegment(ax, az, bx, bz, width = 11.5, addLamps = true, yBias = 0) {
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 1.5) return;

    // Group induk memastikan aspal, marka, trotoar, & lampu jalan 100% sejajar!
    const segGroup = new THREE.Group();
    segGroup.position.set((ax + bx) / 2, 0, (az + bz) / 2);
    segGroup.rotation.y = Math.atan2(dx, dz); // +Z lokal mengarah persis dari A -> B

    const tex = this.asphaltTex.clone();
    tex.needsUpdate = true;
    tex.repeat.set(1, Math.max(1, len / 14));

    const roadMat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.88,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const road = new THREE.Mesh(new THREE.PlaneGeometry(width, len), roadMat);
    road.rotation.x = -Math.PI / 2;
    road.position.y = 0.08 + yBias;
    road.receiveShadow = true;
    segGroup.add(road);

    // Trotoar / bahu jalan sejajar tepat di bawah aspal
    const curbMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.92,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });
    const curb = new THREE.Mesh(new THREE.BoxGeometry(width + 2.6, 0.1, len + 0.4), curbMat);
    curb.position.y = 0.01 + yBias * 0.5;
    segGroup.add(curb);

    // Lampu jalan sejajar di tepi trotoar
    if (addLamps && len > 38) {
      const steps = Math.min(7, Math.floor(len / 46));
      const poleMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.6, roughness: 0.4 });
      const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
      this.lampGlowMats.push(bulbMat);

      for (let i = 1; i <= steps; i++) {
        const zLocal = -len / 2 + (len * i) / (steps + 1);
        const side = i % 2 === 0 ? 1 : -1;
        const xLocal = (width / 2 + 1.0) * side;

        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 6.2, 6), poleMat);
        pole.position.set(xLocal, 3.1, zLocal);
        segGroup.add(pole);

        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.28, 6, 6), bulbMat);
        bulb.position.set(xLocal - side * 0.65, 6.1, zLocal);
        segGroup.add(bulb);
      }
    }

    this.worldGroup.add(segGroup);

    // Tutup persimpangan melingkar di kedua ujung agar tikungan mulus tanpa celah segitiga
    const capMat = new THREE.MeshStandardMaterial({
      color: 0x2b3038,
      roughness: 0.9,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const capGeo = new THREE.CylinderGeometry(width / 2, width / 2, 0.04, 16);
    const capA = new THREE.Mesh(capGeo, capMat);
    capA.position.set(ax, 0.055 + yBias, az);
    const capB = capA.clone();
    capB.position.set(bx, 0.055 + yBias, bz);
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
      for (let i = 0; i < cor.coords.length - 1; i++) {
        const [ax, az] = this.projector.toXZ(cor.coords[i][0], cor.coords[i][1]);
        const [bx, bz] = this.projector.toXZ(cor.coords[i + 1][0], cor.coords[i + 1][1]);
        if (Math.hypot(ax, az) > 2400 && Math.hypot(bx, bz) > 2400) continue;
        // yBias mikro per koridor menghindari z-fighting di simpang
        this._addRoadSegment(ax, az, bx, bz, w, true, (corIdx % 6) * 0.004);

        const segLen = Math.hypot(bx - ax, bz - az);
        if (this.aiCars.length < 24 && segLen > 80) {
          const pick = roadChoices[Math.floor(Math.random() * roadChoices.length)];
          const mesh = buildAiCar3D(pick.kind, pick.color);
          this.trafficGroup.add(mesh);
          this.aiCars.push({
            mesh,
            ax,
            az,
            bx,
            bz,
            len: segLen,
            t: Math.random(),
            dir: Math.random() < 0.5 ? 1 : -1,
            speed: pick.kind === "motor" ? 18 : pick.kind === "truck" ? 10 : 14,
          });
        }
      }
    }
  }

  _buildAmbientCityBlocks() {
    // Pohon tropis di sekitar koridor awal supaya tidak terasa gersang
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x713f12, roughness: 0.9 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.85 });

    for (let i = 0; i < 65; i++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = 42 + Math.random() * 480;
      const tx = Math.cos(ang) * dist;
      const tz = Math.sin(ang) * dist;

      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 4.5, 6), trunkMat);
      trunk.position.set(tx, 2.25, tz);
      const canopy = new THREE.Mesh(new THREE.DodecahedronGeometry(2.8 + Math.random() * 1.4, 0), leafMat);
      canopy.position.set(tx, 5.4, tz);
      this.worldGroup.add(trunk, canopy);
    }

    // Gedung siluet & blok kota Jakarta Utara
    this.fallbackBuildingsGroup = new THREE.Group();
    const boxBuildingMat = new THREE.MeshStandardMaterial({
      map: this.buildingTex.map.clone(),
      emissive: 0xffe8a3,
      emissiveMap: this.buildingTex.emissiveMap.clone(),
      emissiveIntensity: 0.08,
      roughness: 0.78,
    });
    boxBuildingMat.map.repeat.set(1, 1);
    boxBuildingMat.map.needsUpdate = true;
    boxBuildingMat.emissiveMap.repeat.set(1, 1);
    boxBuildingMat.emissiveMap.needsUpdate = true;
    this.fallbackBuildingMat = boxBuildingMat;

    for (let i = 0; i < 90; i++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = 68 + Math.random() * 520;
      const bx = Math.cos(ang) * dist;
      const bz = Math.sin(ang) * dist;
      const w = 14 + Math.random() * 24;
      const d = 14 + Math.random() * 24;
      const h = 8 + Math.random() * (dist > 220 ? 48 : 22);
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), boxBuildingMat);
      b.position.set(bx, h / 2, bz);
      this.fallbackBuildingsGroup.add(b);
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

  _updateLighting(hour) {
    const h = ((hour % 24) + 24) % 24;
    let sky = 0x9bd2f5;
    let sunIntensity = 1.35;
    let sunColor = 0xfffbeb;
    let hemiIntensity = 0.85;
    let fogDensity = 0.0018;
    let isNight = false;
    let windowGlow = 0.04;

    if (h >= 19 || h < 5.3) {
      // Malam Jakarta
      sky = 0x0b1220;
      sunIntensity = 0.25;
      sunColor = 0x64748b;
      hemiIntensity = 0.35;
      fogDensity = 0.0028;
      isNight = true;
      windowGlow = 1.25;
    } else if (h >= 16.6 && h < 19) {
      // Golden Hour / Senja Jakarta Utara
      sky = 0xf59e56;
      sunIntensity = 1.05;
      sunColor = 0xfdba74;
      hemiIntensity = 0.62;
      fogDensity = 0.0022;
      isNight = h >= 17.8;
      windowGlow = 0.62;
    } else if (h >= 5.3 && h < 7.2) {
      // Pagi / Fajar
      sky = 0xfbd38d;
      sunIntensity = 0.9;
      sunColor = 0xfef3c7;
      hemiIntensity = 0.68;
      windowGlow = 0.35;
    }

    this.scene.background.setHex(sky);
    this.scene.fog.color.setHex(sky);
    this.scene.fog.density = fogDensity;
    this.sunLight.intensity = sunIntensity;
    this.sunLight.color.setHex(sunColor);
    this.hemiLight.intensity = hemiIntensity;
    this.buildingMat.emissiveIntensity = windowGlow;
    if (this.fallbackBuildingMat) this.fallbackBuildingMat.emissiveIntensity = windowGlow;

    const headPower = isNight ? 2.6 : 0;
    const coneAlpha = isNight ? 0.14 : 0;
    for (const l of this.playerVehicle.headLights) l.intensity = headPower;
    for (const c of this.playerVehicle.headCones) c.material.opacity = coneAlpha;
    for (const bm of this.lampGlowMats) {
      bm.color.setHex(isNight ? 0xfef08a : 0xcbd5e1);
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

    // Gambar koridor jalan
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

  renderFrame({ lng, lat, bearing, speed, maxSpeed, turnInput, isBraking, simHour, mission, routeCoords, dt, nowSec }) {
    const [px, pz] = this.projector.toXZ(lng, lat);

    // Jika pemain pergi sangat jauh (> 900m) dari pusat dunia 3D, rebake ringan di sekitar
    if (Math.hypot(px, pz) > 950) {
      this.rebuildAround(lng, lat);
    }

    const [x, z] = this.projector.toXZ(lng, lat);
    const pv = this.playerVehicle;
    pv.root.position.set(x, 0, z);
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

    // Gerakkan kendaraan AI 3D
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
      car.mesh.position.set(car.ax + dx * car.t + nx * lane, 0, car.az + dz * car.t + nz * lane);
      const heading = Math.atan2(dx * car.dir, dz * car.dir);
      car.mesh.rotation.y = heading + Math.PI;
    }

    // Pencahayaan siang/senja/malam + rute + beacon
    this._updateLighting(simHour);
    this._syncRouteAndBeacon(routeCoords, mission, nowSec);

    // Posisikan kamera (Luar Dekat / Luar Jauh / Dalam SUV Kokpit / Kap Mesin)
    const forwardX = Math.sin((bearing * Math.PI) / 180);
    const forwardZ = -Math.cos((bearing * Math.PI) / 180);
    const rightX = Math.cos((bearing * Math.PI) / 180);
    const rightZ = Math.sin((bearing * Math.PI) / 180);

    if (this.cameraMode === "cockpit") {
      // Kamera di dalam kabin kanan (stir kanan Indonesia!) melihat lewat kaca depan & setir
      const eyeOffsetRight = this.currentVehicleId === "mobil" ? 0.42 : 0;
      const eyeY =
        this.currentVehicleId === "truk"
          ? 2.25
          : this.currentVehicleId === "motor"
            ? 1.72
            : 1.42;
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
      this.camera.position.set(x + forwardX * 0.7, 1.38, z + forwardZ * 0.7);
      this.camera.lookAt(x + forwardX * 32, 1.0, z + forwardZ * 32);
      this.camera.fov = 66 + speedRatio * 8;
    } else {
      const dist = this.cameraMode === "chaseFar" ? 13.5 : 8.2;
      const height = this.cameraMode === "chaseFar" ? 6.2 : 3.9;
      const targetPos = new THREE.Vector3(
        x - forwardX * dist,
        height,
        z - forwardZ * dist
      );
      this.cameraPosSmooth.lerp(targetPos, Math.min(1, dt * 8.5));
      this.camera.position.copy(this.cameraPosSmooth);
      this.camera.lookAt(x + forwardX * 8, 1.4, z + forwardZ * 8);
      this.camera.fov = 60 + speedRatio * 10;
    }
    this.camera.updateProjectionMatrix();

    // Update minimap & render scene
    this._drawMinimap(lng, lat, bearing, routeCoords, mission);
    this.renderer.render(this.scene, this.camera);
  }
}
