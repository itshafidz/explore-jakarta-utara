import * as THREE from "./vendor/three.module.min.js";

// =========================================================================
// EXPLORE JAKARTA UTARA — Modular High-Detail Procedural 3D Asset Library
// 100% offline, zero external .glb dependencies, AMPPS ready.
// =========================================================================

// --- 1. PBR TEXTURES (Asphalt, Kanstin Hitam-Kuning, Facade, Gantry Sign) ---

export function makeRealisticAsphaltPBR() {
  const size = 512;
  // Color / Albedo Map: aspal hitam-abu charcoal gelap dengan marka bersih
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");

  ctx.fillStyle = "#222730";
  ctx.fillRect(0, 0, size, size);

  // Subtle tire-wear darkening tracks (2 lanes)
  const tracks = [98, 178, 334, 414];
  for (const tx of tracks) {
    const g = ctx.createLinearGradient(tx - 26, 0, tx + 26, 0);
    g.addColorStop(0, "rgba(10,12,16,0)");
    g.addColorStop(0.5, "rgba(10,12,16,0.38)");
    g.addColorStop(1, "rgba(10,12,16,0)");
    ctx.fillStyle = g;
    ctx.fillRect(tx - 26, 0, 52, size);
  }

  // Fine aggregate grain
  for (let i = 0; i < 12000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const v = 24 + Math.floor(Math.random() * 34);
    ctx.fillStyle = `rgba(${v},${v + 2},${v + 6},0.45)`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Marka pinggir putih tipis bersih (bukan neon tebal)
  ctx.fillStyle = "rgba(218, 224, 232, 0.72)";
  ctx.fillRect(14, 0, 6, size);
  ctx.fillRect(size - 20, 0, 6, size);

  // Garis putus-putus pembagi lajur (putih lembut)
  ctx.fillStyle = "rgba(220, 226, 235, 0.62)";
  for (let y = 20; y < size; y += 128) {
    ctx.fillRect(size * 0.26 - 3, y, 6, 54);
    ctx.fillRect(size * 0.74 - 3, y, 6, 54);
  }

  // Marka tengah kuning putus-putus khas Jakarta
  ctx.fillStyle = "rgba(234, 179, 8, 0.78)";
  for (let y = 16; y < size; y += 128) {
    ctx.fillRect(size * 0.5 - 5, y, 10, 64);
  }

  const map = new THREE.CanvasTexture(c);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  // Roughness Map: jejak ban lebih halus (pantulan lembut), bahu aspal lebih kasar
  const rc = document.createElement("canvas");
  rc.width = 256;
  rc.height = 256;
  const rctx = rc.getContext("2d");
  rctx.fillStyle = "#c4c4c4";
  rctx.fillRect(0, 0, 256, 256);
  rctx.fillStyle = "#484848";
  for (const tx of [48, 88, 168, 208]) {
    rctx.fillRect(tx - 16, 0, 32, 256);
  }
  for (let i = 0; i < 4000; i++) {
    const v = 100 + Math.floor(Math.random() * 110);
    rctx.fillStyle = `rgb(${v},${v},${v})`;
    rctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const roughnessMap = new THREE.CanvasTexture(rc);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;

  // Bump Map: tekstur butiran mikro aspal
  const bc = document.createElement("canvas");
  bc.width = 256;
  bc.height = 256;
  const bctx = bc.getContext("2d");
  bctx.fillStyle = "#808080";
  bctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 6000; i++) {
    const v = 80 + Math.floor(Math.random() * 96);
    bctx.fillStyle = `rgb(${v},${v},${v})`;
    bctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const bumpMap = new THREE.CanvasTexture(bc);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;

  return { map, roughnessMap, bumpMap };
}

export function makeJakartaKerbTexture() {
  // Kanstin hitam-kuning / hitam-putih khas jalan protokol DKI Jakarta
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 256;
  const ctx = c.getContext("2d");
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 === 0 ? "#cbd5e1" : "#1e293b";
    ctx.fillRect(0, i * 32, 64, 32);
  }
  // Subtle weathering
  for (let i = 0; i < 300; i++) {
    ctx.fillStyle = `rgba(0,0,0,${Math.random() * 0.14})`;
    ctx.fillRect(Math.random() * 64, Math.random() * 256, 3, 3);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function makeTollGantrySignTexture(line1 = "ANCOL / PLUIT", line2 = "TANJUNG PRIOK  ↑") {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 160;
  const ctx = c.getContext("2d");

  ctx.fillStyle = "#065f46"; // Hijau khas rambu Dishub/Tol Indonesia
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = "#f8fafc";
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, 492, 140);

  ctx.fillStyle = "#f8fafc";
  ctx.font = "bold 44px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(line1, 256, 58);

  ctx.fillStyle = "#fde047";
  ctx.font = "bold 34px system-ui, -apple-system, sans-serif";
  ctx.fillText(line2, 256, 114);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function makeLicensePlateTexture(text = "B 1842 UJU") {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 80;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#0f172a";
  ctx.fillRect(0, 0, 256, 80);
  ctx.strokeStyle = "#e2e8f0";
  ctx.lineWidth = 5;
  ctx.strokeRect(6, 6, 244, 68);
  ctx.fillStyle = "#f8fafc";
  ctx.font = "bold 38px monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 128, 36);
  ctx.font = "bold 14px monospace";
  ctx.fillStyle = "#cbd5e1";
  ctx.fillText("12 · 28", 128, 63);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// --- 2. SCULPTED REALISTIC WHEEL (Ban + Velg Alloy 5-Spoke + Kaliper Rem) ---

function makeDetailedWheel(radius = 0.39, width = 0.25, alloyColor = 0xdbeafe) {
  const group = new THREE.Group();

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x16191f,
    roughness: 0.88,
    metalness: 0.08,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: alloyColor,
    roughness: 0.22,
    metalness: 0.88,
  });
  const discMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.4,
    metalness: 0.78,
  });
  const caliperMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    roughness: 0.38,
    metalness: 0.4,
  });

  // Ban utama (CylinderGeometry diputar sumbu Z -> X)
  const tire = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, width, 20),
    tireMat
  );
  tire.rotation.z = Math.PI / 2;
  tire.castShadow = true;
  group.add(tire);

  // Inner dark wheel barrel
  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.68, radius * 0.68, width + 0.01, 16),
    new THREE.MeshStandardMaterial({ color: 0x1e242c, roughness: 0.5, metalness: 0.6 })
  );
  barrel.rotation.z = Math.PI / 2;
  group.add(barrel);

  // Brake disc inside
  const disc = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.46, radius * 0.46, width * 0.3, 14),
    discMat
  );
  disc.rotation.z = Math.PI / 2;
  group.add(disc);

  // Red brake caliper
  const caliper = new THREE.Mesh(new THREE.BoxGeometry(width * 0.42, radius * 0.24, radius * 0.16), caliperMat);
  caliper.position.set(0, radius * 0.34, radius * 0.2);
  group.add(caliper);

  // 5-Spoke machined alloy rim on both outer faces
  const spokeGeo = new THREE.BoxGeometry(0.032, radius * 0.6, 0.048);
  for (const side of [-1, 1]) {
    const faceX = side * (width * 0.5 + 0.008);
    // Hub cap
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.17, radius * 0.19, 0.04, 12), rimMat);
    hub.rotation.z = Math.PI / 2;
    hub.position.x = faceX;
    group.add(hub);

    // Outer lip ring
    const lip = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.66, 0.022, 6, 18), rimMat);
    lip.rotation.y = Math.PI / 2;
    lip.position.x = faceX - side * 0.005;
    group.add(lip);

    // 5 Spokes
    for (let s = 0; s < 5; s++) {
      const ang = (s / 5) * Math.PI * 2;
      const spoke = new THREE.Mesh(spokeGeo, rimMat);
      spoke.position.set(
        faceX - side * 0.006,
        Math.sin(ang) * radius * 0.34,
        Math.cos(ang) * radius * 0.34
      );
      spoke.rotation.x = -ang + Math.PI / 2;
      group.add(spoke);
    }
  }

  return group;
}

// --- 3. SCULPTED REALISTIC PEARL-WHITE SUV (Fortuner/Pajero/CR-V inspired) ---

export function buildRealisticSUV(addHeadlightConeFn) {
  const root = new THREE.Group();
  const wheels = [];
  const frontSteerGroups = [];
  const brakeMats = [];
  const headlightCones = [];

  // Materials
  const bodyPaint = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9, // Pearl White Metallic
    metalness: 0.34,
    roughness: 0.22,
  });
  const lowerCladding = new THREE.MeshStandardMaterial({
    color: 0x1e2530, // Matte dark SUV lower trim
    metalness: 0.15,
    roughness: 0.72,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.92,
    roughness: 0.18,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0b1526,
    metalness: 0.88,
    roughness: 0.08,
    transparent: true,
    opacity: 0.88,
  });
  const headlightMat = new THREE.MeshBasicMaterial({ color: 0xfefce8 });
  const drlMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });
  const brakeMat = new THREE.MeshStandardMaterial({
    color: 0xb91c1c,
    emissive: 0xef4444,
    emissiveIntensity: 0.85,
    roughness: 0.2,
  });
  brakeMats.push(brakeMat);

  // Side silhouette extruded across width (X) for authentic curved SUV body!
  // Coordinate in Shape: u = +Z (belakang->depan), v = +Y (bawah->atas)
  const sideShape = new THREE.Shape();
  sideShape.moveTo(-2.22, 0.42);   // rear lower bumper
  sideShape.lineTo(-2.32, 0.65);   // rear bumper step
  sideShape.lineTo(-2.24, 1.05);   // tailgate lower
  sideShape.lineTo(-2.05, 1.72);   // D-pillar slope
  sideShape.lineTo(-1.82, 1.79);   // rear roof spoiler edge
  sideShape.lineTo(0.32, 1.81);    // roof front
  sideShape.lineTo(0.98, 1.21);    // raked windshield base
  sideShape.lineTo(2.12, 1.08);    // sloped hood
  sideShape.lineTo(2.30, 0.92);    // nose bevel
  sideShape.lineTo(2.32, 0.56);    // front bumper
  sideShape.lineTo(2.16, 0.40);    // front chin
  sideShape.lineTo(-2.22, 0.42);

  const extrudeSettings = {
    depth: 1.78,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.08,
    bevelSegments: 3,
  };
  const bodyGeo = new THREE.ExtrudeGeometry(sideShape, extrudeSettings);
  // Orient shape: Shape X -> -Z (depan mobil di -Z), Shape Y -> +Y, Extrude Z -> +X
  bodyGeo.translate(0, 0, -0.89);
  bodyGeo.rotateY(Math.PI / 2);
  const bodyMesh = new THREE.Mesh(bodyGeo, bodyPaint);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  root.add(bodyMesh);

  // Dark lower SUV body cladding & side steps
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.24, 4.46), lowerCladding);
  skirt.position.set(0, 0.47, 0);
  root.add(skirt);

  const sideStepL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 2.0), chromeMat);
  sideStepL.position.set(-1.04, 0.36, 0.02);
  const sideStepR = sideStepL.clone();
  sideStepR.position.x = 1.04;
  root.add(sideStepL, sideStepR);

  // Sculpted wheel arch fender flares
  for (const wz of [-1.38, 1.38]) {
    for (const wx of [-0.99, 0.99]) {
      const arch = new THREE.Mesh(
        new THREE.TorusGeometry(0.46, 0.065, 8, 16, Math.PI),
        lowerCladding
      );
      arch.rotation.y = Math.PI / 2;
      arch.position.set(wx, 0.41, wz);
      root.add(arch);
    }
  }

  // Panoramic Greenhouse Windows (windshield, rear glass, side glass)
  const frontGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.66, 0.86), glassMat);
  frontGlass.position.set(0, 1.50, -0.66);
  frontGlass.rotation.x = -0.84;
  frontGlass.rotation.y = Math.PI;
  root.add(frontGlass);

  const rearGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.62, 0.56), glassMat);
  rearGlass.position.set(0, 1.50, 2.29);
  rearGlass.rotation.x = -0.24;
  root.add(rearGlass);

  // Side tinted window strip with glossy pillars
  const sideWinGeo = new THREE.PlaneGeometry(2.58, 0.49);
  for (const sx of [-1.015, 1.015]) {
    const sw = new THREE.Mesh(sideWinGeo, glassMat);
    sw.position.set(sx, 1.46, 0.46);
    sw.rotation.y = sx < 0 ? -Math.PI / 2 : Math.PI / 2;
    root.add(sw);
    // B-pillar & C-pillar accents
    for (const pz of [-0.05, 0.95]) {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.52, 0.11), lowerCladding);
      pil.position.set(sx, 1.46, pz);
      root.add(pil);
    }
  }

  // Rear Roof Spoiler + High-mount Brake Light
  const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.11, 0.34), bodyPaint);
  spoiler.position.set(0, 1.84, 1.98);
  root.add(spoiler);
  const chmsl = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.045, 0.04), brakeMat);
  chmsl.position.set(0, 1.82, 2.15);
  root.add(chmsl);

  // Roof Rails + Shark-Fin Antenna
  for (const rx of [-0.74, 0.74]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, 2.1), chromeMat);
    rail.position.set(rx, 1.92, 0.65);
    root.add(rail);
  }
  const fin = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.18, 4), bodyPaint);
  fin.position.set(0, 1.94, 1.48);
  fin.rotation.x = 0.25;
  root.add(fin);

  // Side Mirrors with LED indicator strip
  for (const sx of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 0.1), lowerCladding);
    arm.position.set(sx * 1.04, 1.24, -0.58);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.18), bodyPaint);
    cap.position.set(sx * 1.15, 1.26, -0.56);
    const sig = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.025, 0.03), drlMat);
    sig.position.set(sx * 1.15, 1.26, -0.65);
    root.add(arm, cap, sig);
  }

  // Front Grille + Chrome Horizontal Bars + LED Headlights + Skid Plate
  const grilleBg = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.36, 0.08), lowerCladding);
  grilleBg.position.set(0, 0.84, -2.35);
  root.add(grilleBg);
  for (const gy of [0.92, 0.84, 0.76]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.032, 0.095), chromeMat);
    bar.position.set(0, gy, -2.36);
    root.add(bar);
  }
  const frontSkid = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.14, 0.12), chromeMat);
  frontSkid.position.set(0, 0.44, -2.34);
  root.add(frontSkid);

  for (const lx of [-0.72, 0.72]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.13, 0.08), headlightMat);
    hl.position.set(lx, 0.91, -2.34);
    const drl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.035, 0.085), drlMat);
    drl.position.set(lx, 0.83, -2.35);
    const fog = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.06, 10), headlightMat);
    fog.rotation.x = Math.PI / 2;
    fog.position.set(lx * 1.05, 0.57, -2.35);
    root.add(hl, drl, fog);
  }

  // Rear: Full-width glowing LED Tail Light Bar + Chrome Trim + Diffuser + Dual Exhaust + License Plate
  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.09, 0.06), brakeMat);
  tailBar.position.set(0, 1.09, 2.34);
  root.add(tailBar);
  for (const tx of [-0.72, 0.72]) {
    const tailPod = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.08), brakeMat);
    tailPod.position.set(tx, 1.09, 2.33);
    root.add(tailPod);
  }
  const rearChrome = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.045, 0.05), chromeMat);
  rearChrome.position.set(0, 1.01, 2.35);
  root.add(rearChrome);

  const plateMat = new THREE.MeshBasicMaterial({ map: makeLicensePlateTexture("B 1842 UJU") });
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.16), plateMat);
  plate.position.set(0, 0.82, 2.355);
  root.add(plate);

  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.16, 0.12), lowerCladding);
  diffuser.position.set(0, 0.45, 2.34);
  root.add(diffuser);
  for (const ex of [-0.66, 0.66]) {
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.18, 12), chromeMat);
    exhaust.rotation.x = Math.PI / 2;
    exhaust.position.set(ex, 0.44, 2.38);
    root.add(exhaust);
  }

  // Rear windshield wiper
  const wiper = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.03, 0.03), lowerCladding);
  wiper.position.set(0.14, 1.24, 2.24);
  wiper.rotation.z = 0.22;
  root.add(wiper);

  // Right-Hand-Drive Interior Cockpit (visible in "Dalam SUV" camera)
  const dashMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.78 });
  const dash = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.34, 0.56), dashMat);
  dash.position.set(0, 1.13, -0.58);
  root.add(dash);

  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.32, 0.18),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
  );
  screen.position.set(0, 1.21, -0.29);
  root.add(screen);

  // Setir kanan (Indonesia RHD)
  const steeringWheel = new THREE.Group();
  steeringWheel.position.set(0.42, 1.22, -0.24);
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(0.155, 0.022, 8, 20),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6 })
  );
  const sSpokeH = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.03, 0.02), chromeMat);
  const sSpokeV = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.15, 0.02), chromeMat);
  sSpokeV.position.y = -0.075;
  steeringWheel.add(rim, sSpokeH, sSpokeV);
  root.add(steeringWheel);

  // 4 Detailed Wheels (front pair steerable)
  const wheelCoords = [
    { x: -0.97, y: 0.39, z: -1.38, front: true },
    { x: 0.97, y: 0.39, z: -1.38, front: true },
    { x: -0.97, y: 0.39, z: 1.38, front: false },
    { x: 0.97, y: 0.39, z: 1.38, front: false },
  ];
  for (const wc of wheelCoords) {
    const steerGroup = new THREE.Group();
    steerGroup.position.set(wc.x, wc.y, wc.z);
    const wheel = makeDetailedWheel(0.39, 0.25, 0xe2e8f0);
    steerGroup.add(wheel);
    root.add(steerGroup);
    wheels.push(wheel);
    if (wc.front) frontSteerGroups.push(steerGroup);
  }

  // Headlight volumetric cones (subtle & calibrated)
  if (addHeadlightConeFn) {
    addHeadlightConeFn(root, headlightCones, -0.7, 0.86, -2.35, 16, 4.4);
    addHeadlightConeFn(root, headlightCones, 0.7, 0.86, -2.35, 16, 4.4);
  }

  return { root, wheels, frontSteerGroups, brakeMats, steeringWheel, headlightCones };
}

// --- 4. SCULPTED AI TRAFFIC CARS (Sedan / MPV / Box Truck) ---

export function buildRealisticAICar(colorHex = 0x3b82f6, kind = "sedan") {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    metalness: 0.42,
    roughness: 0.28,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    metalness: 0.85,
    roughness: 0.1,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.78 });
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xff2b2b });

  if (kind === "truck") {
    const cabShape = new THREE.Shape();
    cabShape.moveTo(-0.5, 0.45);
    cabShape.lineTo(0.85, 0.45);
    cabShape.lineTo(0.85, 1.55);
    cabShape.lineTo(0.65, 2.2);
    cabShape.lineTo(-0.5, 2.2);
    cabShape.closePath();
    const cabGeo = new THREE.ExtrudeGeometry(cabShape, { depth: 1.9, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.05, bevelSegments: 2 });
    cabGeo.translate(0, 0, -0.95);
    cabGeo.rotateY(Math.PI / 2);
    const cab = new THREE.Mesh(cabGeo, bodyMat);
    cab.position.z = -1.65;
    g.add(cab);

    const cargo = new THREE.Mesh(new THREE.BoxGeometry(2.16, 2.25, 3.8), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.55 }));
    cargo.position.set(0, 1.9, 1.0);
    g.add(cargo);

    const ws = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 0.65), glassMat);
    ws.position.set(0, 1.85, -2.52);
    ws.rotation.y = Math.PI;
    g.add(ws);

    for (const lx of [-0.72, 0.72]) {
      const h = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.06), headMat);
      h.position.set(lx, 0.85, -2.56);
      const t = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.06), tailMat);
      t.position.set(lx, 0.82, 2.92);
      g.add(h, t);
    }
    for (const wz of [-1.7, 1.6]) {
      for (const wx of [-1.02, 1.02]) {
        const w = makeDetailedWheel(0.42, 0.24, 0x94a3b8);
        w.position.set(wx, 0.42, wz);
        g.add(w);
      }
    }
    return g;
  }

  // Sculpted Sedan or MPV profile
  const isMPV = kind === "mpv";
  const shape = new THREE.Shape();
  if (isMPV) {
    shape.moveTo(-2.1, 0.36);
    shape.lineTo(-2.14, 1.0);
    shape.lineTo(-1.92, 1.62);
    shape.lineTo(0.45, 1.64);
    shape.lineTo(1.08, 1.12);
    shape.lineTo(2.02, 0.96);
    shape.lineTo(2.14, 0.56);
    shape.lineTo(1.98, 0.35);
    shape.closePath();
  } else {
    shape.moveTo(-2.05, 0.34);
    shape.lineTo(-2.1, 0.92);
    shape.lineTo(-1.32, 1.04);
    shape.lineTo(-0.82, 1.44);
    shape.lineTo(0.36, 1.44);
    shape.lineTo(0.98, 1.0);
    shape.lineTo(2.02, 0.86);
    shape.lineTo(2.12, 0.52);
    shape.lineTo(1.96, 0.33);
    shape.closePath();
  }
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 1.64,
    bevelEnabled: true,
    bevelThickness: 0.1,
    bevelSize: 0.06,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -0.82);
  geo.rotateY(Math.PI / 2);
  const body = new THREE.Mesh(geo, bodyMat);
  body.castShadow = true;
  g.add(body);

  // Dark cabin glass band
  const winBand = new THREE.Mesh(
    new THREE.BoxGeometry(1.78, isMPV ? 0.44 : 0.36, isMPV ? 2.55 : 1.95),
    glassMat
  );
  winBand.position.set(0, isMPV ? 1.32 : 1.19, isMPV ? 0.32 : 0.18);
  g.add(winBand);

  // Grille, Headlights & Glowing Red Taillight Bar
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.22, 0.06), darkMat);
  grille.position.set(0, 0.66, -2.16);
  g.add(grille);

  for (const lx of [-0.62, 0.62]) {
    const h = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.11, 0.06), headMat);
    h.position.set(lx, 0.78, -2.15);
    g.add(h);
  }
  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.11, 0.06), tailMat);
  tailBar.position.set(0, 0.88, 2.15);
  g.add(tailBar);

  for (const wz of [-1.28, 1.28]) {
    for (const wx of [-0.88, 0.88]) {
      const w = makeDetailedWheel(0.33, 0.21, 0xcbd5e1);
      w.position.set(wx, 0.33, wz);
      g.add(w);
    }
  }
  return g;
}

// --- 5. ARCHITECTURAL BUILDINGS (Tower / Apartment / Ruko / Warehouse & Containers) ---

export function buildArchitecturalBuilding(styleIdx, facadeTex, bumpTex, beaconMats, emissiveTex = null) {
  const g = new THREE.Group();
  let mat = null;

  if (styleIdx === 3) {
    // Pelabuhan / Gudang Industri + Kontainer (khas Tanjung Priok & Jl. R.E. Martadinata!)
    const w = 24 + Math.random() * 14;
    const d = 16 + Math.random() * 10;
    const h = 9 + Math.random() * 5;
    mat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      roughness: 0.72,
      metalness: 0.35,
    });
    const hangar = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    hangar.position.y = h / 2;
    g.add(hangar);

    // Atap miring tipis
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(w + 1.2, 0.8, d + 1.2),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6, metalness: 0.45 })
    );
    roof.position.y = h + 0.3;
    g.add(roof);

    // Pintu roll-up gudang + lampu sorot hangat
    const doorMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5, metalness: 0.6 });
    const lightMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    for (const ox of [-w * 0.26, w * 0.26]) {
      const door = new THREE.Mesh(new THREE.BoxGeometry(5.2, 5.2, 0.2), doorMat);
      door.position.set(ox, 2.6, d / 2 + 0.1);
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.22, 0.28), lightMat);
      lamp.position.set(ox, 5.8, d / 2 + 0.22);
      g.add(door, lamp);
    }

    // Tumpukan kontainer warna-warni di halaman
    const contColors = [0xdc2626, 0x2563eb, 0xea580c, 0x059669];
    for (let c = 0; c < 2; c++) {
      const cMat = new THREE.MeshStandardMaterial({
        color: contColors[Math.floor(Math.random() * contColors.length)],
        roughness: 0.62,
        metalness: 0.38,
      });
      const cont = new THREE.Mesh(new THREE.BoxGeometry(8.5, 2.6, 2.6), cMat);
      cont.position.set((c - 0.5) * 9.5, 1.3, d / 2 + 3.2);
      g.add(cont);
    }
    return { group: g, mat };
  }

  // Style 0 = Apartemen, 1 = Glass Office Tower, 2 = Ruko/Cafe
  const w = styleIdx === 1 ? 18 + Math.random() * 14 : styleIdx === 2 ? 15 + Math.random() * 8 : 18 + Math.random() * 12;
  const d = styleIdx === 1 ? 16 + Math.random() * 12 : styleIdx === 2 ? 12 + Math.random() * 6 : 14 + Math.random() * 10;
  const h = styleIdx === 1 ? 44 + Math.random() * 48 : styleIdx === 2 ? 11 + Math.random() * 8 : 24 + Math.random() * 26;

  mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: facadeTex,
    emissive: new THREE.Color(styleIdx === 1 ? 0x3b82f6 : 0xfde68a),
    emissiveMap: emissiveTex || facadeTex,
    emissiveIntensity: styleIdx === 1 ? 0.35 : 0.65,
    bumpMap: bumpTex,
    bumpScale: 0.14,
    roughness: styleIdx === 1 ? 0.22 : 0.64,
    metalness: styleIdx === 1 ? 0.68 : 0.15,
  });

  // Podium dasar
  const podH = Math.min(h * 0.28, styleIdx === 2 ? 4.4 : 6.8);
  const podium = new THREE.Mesh(new THREE.BoxGeometry(w + 2.4, podH, d + 2.2), mat);
  podium.position.y = podH / 2;
  g.add(podium);

  // Main Tower
  const tower = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  tower.position.y = h / 2;
  g.add(tower);

  // Concrete ledge / cornice bands
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8 });
  const roofCap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.9, 1.1, d + 0.9), concreteMat);
  roofCap.position.y = h + 0.5;
  g.add(roofCap);

  if (styleIdx === 1) {
    // Stepped crown + rooftop mechanical penthouse + blinking red beacon
    const crown = new THREE.Mesh(new THREE.BoxGeometry(w * 0.64, 5.2, d * 0.64), mat);
    crown.position.y = h + 3.1;
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.22, 8.5, 6), concreteMat);
    ant.position.y = h + 9.2;
    const bMat = new THREE.MeshBasicMaterial({ color: 0xff2b2b });
    beaconMats.push(bMat);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 8), bMat);
    beacon.position.y = h + 13.6;
    g.add(crown, ant, beacon);
  } else if (styleIdx === 2) {
    // Glowing neon storefront sign / cafe awning khas ruko Jakarta
    const neonColors = [0x0ea5e9, 0xf97316, 0x22c55e, 0xf43f5e, 0xeab308];
    const nCol = neonColors[Math.floor(Math.random() * neonColors.length)];
    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(w + 2.8, 0.55, 2.2),
      new THREE.MeshStandardMaterial({ color: nCol, emissive: nCol, emissiveIntensity: 0.7, roughness: 0.35 })
    );
    awning.position.set(0, 3.85, d / 2 + 1.1);
    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.62, 1.15, 0.28),
      new THREE.MeshBasicMaterial({ color: nCol })
    );
    signBoard.position.set(0, 4.75, d / 2 + 1.25);
    g.add(awning, signBoard);
  } else {
    // AC / rooftop water tank unit for apartment
    const mech = new THREE.Mesh(new THREE.BoxGeometry(w * 0.36, 2.8, d * 0.36), concreteMat);
    mech.position.set(w * 0.14, h + 2.2, 0);
    g.add(mech);
  }

  return { group: g, mat };
}

// --- 6. TROPICAL PALM TREE & MULTI-CLUSTER LEAFY TREE ---

export function buildTropicalPalmTree() {
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4c35, roughness: 0.9 });
  const frondMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.78, side: THREE.DoubleSide });

  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.35, 3.2, 0.12),
    new THREE.Vector3(0.8, 6.4, -0.18),
    new THREE.Vector3(0.95, 8.8, -0.1),
  ]);
  const trunk = new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.22, 7, false), trunkMat);
  g.add(trunk);

  // 7 Arching palm fronds
  const top = new THREE.Vector3(0.95, 8.75, -0.1);
  for (let i = 0; i < 7; i++) {
    const yaw = (i / 7) * Math.PI * 2;
    const frond = new THREE.Mesh(new THREE.ConeGeometry(0.65, 3.8, 4), frondMat);
    frond.position.copy(top);
    frond.scale.set(1.0, 1.0, 0.18);
    frond.rotation.order = "YXZ";
    frond.rotation.y = yaw;
    frond.rotation.z = 1.15 + (i % 2) * 0.18;
    frond.translateY(1.65);
    g.add(frond);
  }
  return g;
}

// --- 7. OVERHEAD GREEN JAKARTA GANTRY SIGN ---

export function buildOverheadGantry(width = 16, line1 = "ANCOL / PLUIT", line2 = "TANJUNG PRIOK  ↑") {
  const g = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.75, roughness: 0.35 });
  const span = width + 3.2;

  for (const sx of [-span / 2, span / 2]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 7.8, 10), steelMat);
    col.position.set(sx, 3.9, 0);
    g.add(col);
  }
  const trussTop = new THREE.Mesh(new THREE.BoxGeometry(span + 0.4, 0.36, 0.45), steelMat);
  trussTop.position.y = 7.7;
  const trussBot = trussTop.clone();
  trussBot.position.y = 6.9;
  g.add(trussTop, trussBot);

  const signTex = makeTollGantrySignTexture(line1, line2);
  const signMat = new THREE.MeshStandardMaterial({
    map: signTex,
    emissive: 0x065f46,
    emissiveMap: signTex,
    emissiveIntensity: 0.42,
    roughness: 0.35,
  });
  const sign = new THREE.Mesh(new THREE.BoxGeometry(Math.min(span * 0.72, 11.5), 2.35, 0.18), signMat);
  sign.position.set(0, 7.3, 0.25);
  g.add(sign);
  return g;
}
