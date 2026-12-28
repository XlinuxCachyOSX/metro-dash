import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';

export const LANE_WIDTH = 3.2;
const DRAW_DISTANCE = 148;

export const BIOMES = [
  {
    name: 'SUNLIT CENTRAL',
    skyHex: 0x38bdf8,
    fogHex: 0x93c5fd,
    sunHex: 0xfffbeb,
    ambientHex: 0x93c5fd,
    groundHex: 0x1e293b,
    sidewalkHex: 0x475569,
    ballastHex: 0x283244,
  },
  {
    name: 'GOLDEN RUSH',
    skyHex: 0xf97316,
    fogHex: 0xfdba74,
    sunHex: 0xfef08a,
    ambientHex: 0xfb7185,
    groundHex: 0x1f1b2e,
    sidewalkHex: 0x4c3f5c,
    ballastHex: 0x31263e,
  },
  {
    name: 'NEON MIDNIGHT',
    skyHex: 0x090d1e,
    fogHex: 0x0f172a,
    sunHex: 0x38bdf8,
    ambientHex: 0x334155,
    groundHex: 0x090f1d,
    sidewalkHex: 0x1e293b,
    ballastHex: 0x162032,
  },
  {
    name: 'CYBER DAWN',
    skyHex: 0x0284c7,
    fogHex: 0x67e8f9,
    sunHex: 0xfef9c3,
    ambientHex: 0x5eead4,
    groundHex: 0x132635,
    sidewalkHex: 0x33546b,
    ballastHex: 0x1f3647,
  },
];

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function makeBuildingTexture(baseHex, litHex = '#fde047') {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 128, 256);

  for (let y = 12; y < 244; y += 22) {
    for (let x = 10; x < 118; x += 22) {
      const lit = ((x * 7 + y * 13) % 5) !== 0;
      ctx.fillStyle = lit ? litHex : '#0f172a';
      ctx.fillRect(x, y, 14, 14);
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.strokeRect(x, y, 14, 14);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeStripeTexture(c1, c2) {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = c1;
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = c2;
  for (let i = -64; i < 128; i += 24) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 12, 0);
    ctx.lineTo(i - 20, 64);
    ctx.lineTo(i - 32, 64);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class Renderer3D {
  constructor(canvas) {
    this.canvas = canvas;
    this.webgl = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.webgl.shadowMap.enabled = true;
    this.webgl.shadowMap.type = THREE.PCFSoftShadowMap;
    this.webgl.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(BIOMES[0].skyHex);
    this.scene.fog = new THREE.FogExp2(BIOMES[0].fogHex, 0.0085);

    this.camera = new THREE.PerspectiveCamera(58, 16 / 9, 0.3, 220);

    // Lighting
    this.hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.95);
    this.scene.add(this.hemiLight);

    this.dirLight = new THREE.DirectionalLight(0xfffbeb, 1.55);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.set(1024, 1024);
    this.dirLight.shadow.camera.near = 2;
    this.dirLight.shadow.camera.far = 120;
    const d = 24;
    this.dirLight.shadow.camera.left = -d;
    this.dirLight.shadow.camera.right = d;
    this.dirLight.shadow.camera.top = d;
    this.dirLight.shadow.camera.bottom = -d;
    this.scene.add(this.dirLight);
    this.scene.add(this.dirLight.target);

    // Shared textures & geometries
    this.hazardTex = makeStripeTexture('#ef4444', '#f8fafc');
    this.rampTex = makeStripeTexture('#f59e0b', '#1e293b');
    this.buildingTexPool = [
      makeBuildingTexture('#334155', '#fde047'),
      makeBuildingTexture('#3f3f46', '#bae6fd'),
      makeBuildingTexture('#1e3a5f', '#fef08a'),
      makeBuildingTexture('#44403c', '#fdba74'),
    ];

    this.trackGroup = new THREE.Group();
    this.scene.add(this.trackGroup);
    this.initStaticTrack();

    this.dynamicGroup = new THREE.Group();
    this.scene.add(this.dynamicGroup);

    this.obstacleMeshes = new Map();
    this.collectibleMeshes = new Map();
    this.buildingMeshes = new Map();
    this.particleMeshes = [];
    this.ringMeshes = [];
    this.ghostMeshes = [];
    this.popupSprites = [];

    this.currentSkinId = null;
    this.playerRig = null;
    this.guardRig = this.buildGuardRig();
    this.guardRig.group.visible = false;
    this.scene.add(this.guardRig.group);

    this.dogRig = this.buildDogRig();
    this.dogRig.group.visible = false;
    this.scene.add(this.dogRig.group);

    this.resize();
  }

  resize() {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    const w = Math.max(320, rect.width);
    const h = Math.max(240, rect.height);
    this.webgl.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  initStaticTrack() {
    const len = 320;
    const groundGeo = new THREE.PlaneGeometry(140, len);
    const groundMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.95 });
    this.groundMesh = new THREE.Mesh(groundGeo, groundMat);
    this.groundMesh.rotation.x = -Math.PI / 2;
    this.groundMesh.receiveShadow = true;
    this.trackGroup.add(this.groundMesh);

    const ballastGeo = new THREE.BoxGeometry(11.2, 0.14, len);
    const ballastMat = new THREE.MeshStandardMaterial({ color: 0x283244, roughness: 0.95 });
    this.ballastMesh = new THREE.Mesh(ballastGeo, ballastMat);
    this.ballastMesh.position.y = 0.02;
    this.ballastMesh.receiveShadow = true;
    this.trackGroup.add(this.ballastMesh);

    // Sidewalks
    const swGeo = new THREE.BoxGeometry(14, 0.35, len);
    this.swMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.85 });
    for (const sx of [-12.8, 12.8]) {
      const sw = new THREE.Mesh(swGeo, this.swMat);
      sw.position.set(sx, 0.17, 0);
      sw.receiveShadow = true;
      this.trackGroup.add(sw);
    }

    // Yellow safety curbs
    const curbGeo = new THREE.BoxGeometry(0.18, 0.38, len);
    const curbMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5 });
    for (const cx of [-5.75, 5.75]) {
      const curb = new THREE.Mesh(curbGeo, curbMat);
      curb.position.set(cx, 0.2, 0);
      this.trackGroup.add(curb);
    }

    // 6 Steel rails
    const railGeo = new THREE.BoxGeometry(0.12, 0.14, len);
    const railMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.25 });
    for (let lane = -1; lane <= 1; lane++) {
      const cx = lane * LANE_WIDTH;
      for (const off of [-0.82, 0.82]) {
        const rail = new THREE.Mesh(railGeo, railMat);
        rail.position.set(cx + off, 0.12, 0);
        this.trackGroup.add(rail);
      }
    }

    // Repeating sleepers, streetlamps & gantries (recycled with player Z)
    this.sleeperGroup = new THREE.Group();
    const slGeo = new THREE.BoxGeometry(2.1, 0.08, 0.38);
    const slMat = new THREE.MeshStandardMaterial({ color: 0x6b3410, roughness: 0.9 });
    for (let z = -10; z < 150; z += 2.4) {
      for (let lane = -1; lane <= 1; lane++) {
        const sl = new THREE.Mesh(slGeo, slMat);
        sl.position.set(lane * LANE_WIDTH, 0.07, z);
        sl.receiveShadow = true;
        this.sleeperGroup.add(sl);
      }
    }
    this.trackGroup.add(this.sleeperGroup);

    this.gantryGroup = new THREE.Group();
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.4 });
    const neonMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 1.5,
    });
    for (let z = 0; z < 160; z += 44) {
      const g = new THREE.Group();
      g.position.z = z;
      for (const sx of [-5.5, 5.5]) {
        const p = new THREE.Mesh(new THREE.BoxGeometry(0.45, 7, 0.55), poleMat);
        p.position.set(sx, 3.5, 0);
        p.castShadow = true;
        g.add(p);
      }
      const beam = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.65, 0.55), poleMat);
      beam.position.set(0, 6.7, 0);
      g.add(beam);

      const sign = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.42, 0.62), neonMat);
      sign.position.set(0, 6.7, 0);
      g.add(sign);

      this.gantryGroup.add(g);
    }
    this.trackGroup.add(this.gantryGroup);
  }

  buildPlayerRig(skin) {
    const pal = skin.palette;
    const root = new THREE.Group();

    const hoodieMat = new THREE.MeshStandardMaterial({ color: pal.hoodie, roughness: 0.55 });
    const shadeMat = new THREE.MeshStandardMaterial({ color: pal.hoodieShade, roughness: 0.6 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: pal.pants, roughness: 0.7 });
    const capMat = new THREE.MeshStandardMaterial({ color: pal.cap, roughness: 0.45 });
    const skinMat = new THREE.MeshStandardMaterial({ color: pal.skin, roughness: 0.6 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: pal.shoes, roughness: 0.35 });
    const accentMat = new THREE.MeshStandardMaterial({
      color: pal.accent,
      emissive: pal.accent,
      emissiveIntensity: skin.id === 'cyber' || skin.id === 'gold' || skin.id === 'nova' ? 0.65 : 0.1,
      roughness: 0.3,
    });

    if (skin.id === 'gold') {
      hoodieMat.metalness = 0.82;
      hoodieMat.roughness = 0.22;
      capMat.metalness = 0.82;
      capMat.roughness = 0.22;
    }

    const bodyPivot = new THREE.Group();
    root.add(bodyPivot);

    // Torso
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.46, 6, 12), hoodieMat);
    torso.position.y = 1.22;
    torso.castShadow = true;
    bodyPivot.add(torso);

    // Backpack / Skin Back Gear
    if (skin.id === 'ninja') {
      const sheath = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.15, 8), shadeMat);
      sheath.position.set(0, 1.28, -0.32);
      sheath.rotation.z = 0.55;
      bodyPivot.add(sheath);
      const hilt = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 0.08), accentMat);
      hilt.position.set(0.28, 1.74, -0.32);
      hilt.rotation.z = 0.55;
      bodyPivot.add(hilt);
    } else if (skin.id === 'gold') {
      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.1, 14), accentMat);
      core.rotation.x = Math.PI / 2;
      core.position.set(0, 1.26, -0.31);
      bodyPivot.add(core);
    } else {
      const pack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.24), shadeMat);
      pack.position.set(0, 1.24, -0.32);
      pack.castShadow = true;
      bodyPivot.add(pack);
      const zip = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.08, 0.26), accentMat);
      zip.position.set(0, 1.32, -0.32);
      bodyPivot.add(zip);
    }

    // Dino tail & spikes
    let dinoTail = null;
    if (skin.id === 'dino') {
      dinoTail = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.65, 8), hoodieMat);
      dinoTail.rotation.x = -Math.PI * 0.62;
      dinoTail.position.set(0, 0.92, -0.45);
      bodyPivot.add(dinoTail);
      for (const sy of [1.1, 1.35, 1.6]) {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.18, 6), accentMat);
        spike.rotation.x = -Math.PI * 0.45;
        spike.position.set(0, sy, -0.46);
        bodyPivot.add(spike);
      }
    }

    // Scarf for Ninja / Nova
    let scarf = null;
    if (skin.id === 'ninja' || skin.id === 'nova') {
      scarf = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.72), accentMat);
      scarf.position.set(0, 1.56, -0.45);
      bodyPivot.add(scarf);
    }

    // Head + Cap/Helmet/Headphones
    const headGroup = new THREE.Group();
    headGroup.position.y = 1.88;
    bodyPivot.add(headGroup);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.27, 16, 14), skinMat);
    head.castShadow = true;
    headGroup.add(head);

    if (skin.id === 'nova') {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.04, 8, 18, Math.PI), capMat);
      headGroup.add(band);
      for (const sx of [-0.29, 0.29]) {
        const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 12), accentMat);
        cup.rotation.z = Math.PI / 2;
        cup.position.x = sx;
        headGroup.add(cup);
      }
    } else if (skin.id === 'gold') {
      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.28, 6), shadeMat);
      ant.position.y = 0.36;
      headGroup.add(ant);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), accentMat);
      bulb.position.y = 0.5;
      headGroup.add(bulb);
    } else {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.285, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), capMat);
      cap.position.y = 0.04;
      headGroup.add(cap);
      const brim = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.05, 0.24), capMat);
      brim.position.set(0, 0.04, -0.24);
      headGroup.add(brim);
    }

    // Articulated Arms
    const makeArm = (side) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.42, 1.5, 0);
      const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.28, 4, 8), hoodieMat);
      upper.position.y = -0.18;
      upper.castShadow = true;
      shoulder.add(upper);

      const elbow = new THREE.Group();
      elbow.position.y = -0.36;
      const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.24, 4, 8), shadeMat);
      fore.position.y = -0.14;
      elbow.add(fore);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), skin.id === 'gold' ? accentMat : skinMat);
      hand.position.y = -0.3;
      elbow.add(hand);

      shoulder.add(elbow);
      bodyPivot.add(shoulder);
      return { shoulder, elbow };
    };
    const leftArm = makeArm(-1);
    const rightArm = makeArm(1);

    // Articulated Legs + Sneakers
    const makeLeg = (side) => {
      const hip = new THREE.Group();
      hip.position.set(side * 0.17, 0.85, 0);
      const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.28, 4, 8), pantsMat);
      thigh.position.y = -0.2;
      thigh.castShadow = true;
      hip.add(thigh);

      const knee = new THREE.Group();
      knee.position.y = -0.42;
      const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.26, 4, 8), pantsMat);
      shin.position.y = -0.18;
      shin.castShadow = true;
      knee.add(shin);

      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.38), shoeMat);
      shoe.position.set(0, -0.38, 0.06);
      shoe.castShadow = true;
      knee.add(shoe);

      hip.add(knee);
      bodyPivot.add(hip);
      return { hip, knee, shoe };
    };
    const leftLeg = makeLeg(-1);
    const rightLeg = makeLeg(1);

    // Hoverboard mesh
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(0.75, 0.1, 1.85),
      new THREE.MeshStandardMaterial({
        color: 0x06b6d4,
        emissive: 0x0891b2,
        emissiveIntensity: 0.9,
        roughness: 0.25,
      })
    );
    board.position.y = 0.08;
    board.visible = false;
    root.add(board);

    // Jetpack mesh + flames
    const jetpack = new THREE.Group();
    jetpack.position.set(0, 1.25, -0.34);
    jetpack.visible = false;
    const jpMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.6, roughness: 0.3 });
    const flameMat = new THREE.MeshBasicMaterial({ color: 0xfb923c });
    for (const sx of [-0.14, 0.14]) {
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.56, 10), jpMat);
      tank.position.x = sx;
      jetpack.add(tank);
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.55, 8), flameMat);
      flame.rotation.x = Math.PI;
      flame.position.set(sx, -0.52, 0);
      jetpack.add(flame);
    }
    bodyPivot.add(jetpack);

    // Magnet aura ring
    const magnetRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.15, 0.04, 8, 28),
      new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.65 })
    );
    magnetRing.rotation.x = Math.PI / 2;
    magnetRing.position.y = 1.0;
    magnetRing.visible = false;
    root.add(magnetRing);

    return {
      group: root,
      bodyPivot,
      headGroup,
      leftArm,
      rightArm,
      leftLeg,
      rightLeg,
      board,
      jetpack,
      magnetRing,
      scarf,
      dinoTail,
      shoeMat,
      defaultShoeColor: new THREE.Color(pal.shoes),
    };
  }

  buildGuardRig() {
    const g = new THREE.Group();
    const navy = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.6 });
    const vest = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7 });
    const skin = new THREE.MeshStandardMaterial({ color: 0xf4c7a1, roughness: 0.6 });

    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.36, 0.5, 6, 10), navy);
    torso.position.y = 1.25;
    torso.castShadow = true;
    g.add(torso);

    const vestMesh = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.42, 0.56), vest);
    vestMesh.position.y = 1.26;
    g.add(vestMesh);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), skin);
    head.position.y = 1.94;
    g.add(head);

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.16, 12), dark);
    cap.position.y = 2.12;
    g.add(cap);

    const leftLeg = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.45, 4, 8), dark);
    leftLeg.position.set(-0.18, 0.48, 0);
    g.add(leftLeg);

    const rightLeg = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.45, 4, 8), dark);
    rightLeg.position.set(0.18, 0.48, 0);
    g.add(rightLeg);

    const beam = new THREE.Mesh(
      new THREE.ConeGeometry(0.8, 3.2, 12, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.16, side: THREE.DoubleSide })
    );
    beam.rotation.x = -Math.PI / 2;
    beam.position.set(-0.45, 1.1, 1.7);
    g.add(beam);

    return { group: g, leftLeg, rightLeg };
  }

  buildDogRig() {
    const g = new THREE.Group();
    const brown = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.7 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.7 });
    const collar = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 });

    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.52, 6, 10), brown);
    body.rotation.x = Math.PI / 2;
    body.position.y = 0.48;
    body.castShadow = true;
    g.add(body);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.26, 0.34), dark);
    head.position.set(0, 0.64, 0.38);
    g.add(head);

    const colMesh = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.04, 6, 12), collar);
    colMesh.position.set(0, 0.52, 0.24);
    g.add(colMesh);

    const legs = [];
    for (const [lx, lz] of [
      [-0.14, 0.22],
      [0.14, 0.22],
      [-0.14, -0.22],
      [0.14, -0.22],
    ]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.38, 6), brown);
      leg.position.set(lx, 0.2, lz);
      g.add(leg);
      legs.push(leg);
    }

    return { group: g, legs };
  }

  createObstacleMesh(obs) {
    const g = new THREE.Group();
    const w = (obs.halfW || 1.24) * 2;
    const len = obs.z1 - obs.z0;
    const h = obs.y1 - (obs.y0 || 0);

    if (obs.kind === 'train' || obs.kind === 'moving_train') {
      const pal = obs.palette;
      const bodyMat = new THREE.MeshStandardMaterial({ color: pal.front, roughness: 0.35, metalness: 0.2 });
      const topMat = new THREE.MeshStandardMaterial({ color: pal.top, roughness: 0.45 });
      const stripeMat = new THREE.MeshStandardMaterial({ color: pal.stripe, roughness: 0.4 });
      const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.15, metalness: 0.6 });

      const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, len), bodyMat);
      body.position.y = h * 0.5;
      body.castShadow = true;
      body.receiveShadow = true;
      g.add(body);

      const roof = new THREE.Mesh(new THREE.BoxGeometry(w * 0.94, 0.16, len * 0.98), topMat);
      roof.position.y = h + 0.05;
      roof.receiveShadow = true;
      g.add(roof);

      const ac = new THREE.Mesh(
        new THREE.BoxGeometry(1.2, 0.25, Math.min(2.6, len * 0.25)),
        new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.5 })
      );
      ac.position.set(0, h + 0.22, -len * 0.2);
      g.add(ac);

      const stripe = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, 0.28, len + 0.02), stripeMat);
      stripe.position.y = 1.25;
      g.add(stripe);

      const windshield = new THREE.Mesh(new THREE.BoxGeometry(w * 0.78, 1.0, 0.08), glassMat);
      windshield.position.set(0, 2.25, -len * 0.5 - 0.02);
      g.add(windshield);

      const headMat = new THREE.MeshBasicMaterial({ color: obs.kind === 'moving_train' ? 0xffffff : 0xfef08a });
      for (const lx of [-w * 0.3, w * 0.3]) {
        const hl = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), headMat);
        hl.position.set(lx, 0.72, -len * 0.5 - 0.03);
        g.add(hl);
      }

      if (obs.kind === 'moving_train') {
        const beacon = new THREE.Mesh(
          new THREE.SphereGeometry(0.18, 8, 8),
          new THREE.MeshBasicMaterial({ color: 0xef4444 })
        );
        beacon.position.set(0, h + 0.25, -len * 0.5 + 0.2);
        g.add(beacon);
      }
    } else if (obs.kind === 'ramp') {
      // Sloped wedge geometry
      const shape = new THREE.Shape();
      shape.moveTo(0, 0);
      shape.lineTo(len, 0);
      shape.lineTo(len, obs.y1);
      shape.closePath();

      const extrudeGeo = new THREE.ExtrudeGeometry(shape, { depth: w, bevelEnabled: false });
      extrudeGeo.rotateY(-Math.PI / 2);
      extrudeGeo.translate(w * 0.5, 0, -len * 0.5);
      const mesh = new THREE.Mesh(
        extrudeGeo,
        new THREE.MeshStandardMaterial({ map: this.rampTex, roughness: 0.55 })
      );
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      g.add(mesh);
    } else if (obs.kind === 'crate') {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, len),
        new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.7 })
      );
      mesh.position.y = h * 0.5;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      g.add(mesh);
      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.04, 0.14, len + 0.04),
        new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.5 })
      );
      trim.position.y = h - 0.06;
      g.add(trim);
    } else if (obs.kind === 'flatcar') {
      const deck = new THREE.Mesh(
        new THREE.BoxGeometry(w, 0.75, len),
        new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.5 })
      );
      deck.position.y = 1.07;
      deck.castShadow = true;
      deck.receiveShadow = true;
      g.add(deck);
      const bogie = new THREE.Mesh(
        new THREE.BoxGeometry(w * 0.85, 0.6, len * 0.9),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7 })
      );
      bogie.position.y = 0.35;
      g.add(bogie);
    } else if (obs.kind === 'low_barrier') {
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(w, 0.78, len),
        new THREE.MeshStandardMaterial({ map: this.hazardTex, roughness: 0.5 })
      );
      board.position.y = 0.92;
      board.castShadow = true;
      g.add(board);
      const legMat = new THREE.MeshStandardMaterial({ color: 0x334155 });
      for (const lx of [-w * 0.42, w * 0.42]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.25, len), legMat);
        leg.position.set(lx, 0.62, 0);
        g.add(leg);
      }
    } else if (obs.kind === 'high_barrier') {
      const sign = new THREE.Mesh(
        new THREE.BoxGeometry(w, 1.45, len),
        new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.4 })
      );
      sign.position.y = 2.25;
      sign.castShadow = true;
      g.add(sign);
      const legMat = new THREE.MeshStandardMaterial({ color: 0x475569 });
      for (const lx of [-w * 0.45, w * 0.45]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.0, len), legMat);
        leg.position.set(lx, 1.5, 0);
        g.add(leg);
      }
    } else if (obs.kind === 'double_barrier') {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(w, obs.y1, len),
        new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.5 })
      );
      mesh.position.y = obs.y1 * 0.5;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      g.add(mesh);
    }

    this.dynamicGroup.add(g);
    return g;
  }

  createCollectibleMesh(col) {
    if (col.kind === 'coin') {
      const mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.42, 0.1, 14),
        new THREE.MeshStandardMaterial({
          color: 0xfacc15,
          emissive: 0xca8a04,
          emissiveIntensity: 0.4,
          metalness: 0.8,
          roughness: 0.2,
        })
      );
      mesh.rotation.x = Math.PI / 2;
      this.dynamicGroup.add(mesh);
      return mesh;
    }

    if (col.kind === 'mystery') {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 0.95, 0.95),
        new THREE.MeshStandardMaterial({
          color: 0x9333ea,
          emissive: 0xd946ef,
          emissiveIntensity: 0.65,
          roughness: 0.25,
        })
      );
      this.dynamicGroup.add(mesh);
      return mesh;
    }

    const colorMap = {
      magnet: 0xef4444,
      jetpack: 0x38bdf8,
      sneakers: 0x4ade80,
      multiplier: 0xa855f7,
    };
    const mesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.55, 0),
      new THREE.MeshStandardMaterial({
        color: colorMap[col.kind] || 0x22d3ee,
        emissive: colorMap[col.kind] || 0x22d3ee,
        emissiveIntensity: 0.8,
        roughness: 0.2,
      })
    );
    this.dynamicGroup.add(mesh);
    return mesh;
  }

  createBuildingMesh(b) {
    const g = new THREE.Group();
    const w = b.x1 - b.x0;
    const d = b.z1 - b.z0;
    const tex = this.buildingTexPool[Math.floor(Math.abs(b.z0)) % this.buildingTexPool.length];
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, b.h, d), mat);
    mesh.position.y = b.h * 0.5;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);

    if (b.hasRoofTank) {
      const tank = new THREE.Mesh(
        new THREE.CylinderGeometry(0.85, 0.85, 1.8, 10),
        new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.8 })
      );
      tank.position.y = b.h + 1.1;
      g.add(tank);
    }

    if (b.hasTree) {
      const isLeft = b.x0 < 0;
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16, 0.2, 2.0, 6),
        new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 })
      );
      const tx = isLeft ? w * 0.5 + 1.1 : -(w * 0.5 + 1.1);
      trunk.position.set(tx, 1.1, -d * 0.5 - 0.8);
      g.add(trunk);

      const canopy = new THREE.Mesh(
        new THREE.SphereGeometry(1.15, 10, 8),
        new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.8 })
      );
      canopy.position.set(tx, 2.8, -d * 0.5 - 0.8);
      canopy.castShadow = true;
      g.add(canopy);
    }

    this.dynamicGroup.add(g);
    return g;
  }

  render(state) {
    const {
      player,
      obstacles,
      collectibles,
      buildings,
      particles,
      rings,
      ghostTrail,
      skin,
      time,
      speed,
      distance,
      guardProximity,
      shake,
      animMode = 'smooth',
    } = state;

    const animScale = animMode === 'super' ? 1.45 : animMode === 'fast' ? 0.55 : 1.0;

    // Biome lighting & fog
    const biome = BIOMES[Math.floor(distance / 450) % BIOMES.length];
    this.scene.background.setHex(biome.skyHex);
    this.scene.fog.color.setHex(biome.fogHex);
    this.dirLight.color.setHex(biome.sunHex);
    this.hemiLight.color.setHex(biome.ambientHex);
    this.groundMesh.material.color.setHex(biome.groundHex);
    this.swMat.color.setHex(biome.sidewalkHex);
    this.ballastMesh.material.color.setHex(biome.ballastHex);

    // Keep track & lights centered on player Z
    this.groundMesh.position.z = player.z + 50;
    this.ballastMesh.position.z = player.z + 50;
    this.trackGroup.children.forEach((ch) => {
      if (ch.isMesh && ch !== this.groundMesh && ch !== this.ballastMesh) {
        ch.position.z = player.z + 50;
      }
    });
    this.sleeperGroup.position.z = Math.floor(player.z / 2.4) * 2.4;
    this.gantryGroup.position.z = Math.floor(player.z / 44) * 44;

    this.dirLight.position.set(-14, 24, player.z + 10);
    this.dirLight.target.position.set(0, 0, player.z + 16);

    // Camera follow, banking & shake
    const speedZoom = clamp((speed - 24) / 24, 0, 1) * 1.1 * animScale;
    const landDip = (1 - (player.squashY || 1)) * 0.45 * animScale;
    const camX = -player.x * 0.56 + (shake > 0 ? (Math.random() - 0.5) * shake * 0.5 : 0);
    const camY = 4.9 + player.y * 0.68 - landDip + (shake > 0 ? (Math.random() - 0.5) * shake * 0.4 : 0);
    const camZ = player.z - (player.jetpackTimer > 0 ? 10.2 : 7.8 + speedZoom);

    this.camera.position.set(camX, camY, camZ);
    this.camera.lookAt(-player.x * 0.3, player.y + 1.65, player.z + 14);
    this.camera.rotation.z += (player.camBank || 0);
    this.camera.fov = 58 + speedZoom * 5;
    this.camera.updateProjectionMatrix();

    // Sync skin rig
    if (this.currentSkinId !== skin.id) {
      if (this.playerRig) this.scene.remove(this.playerRig.group);
      this.playerRig = this.buildPlayerRig(skin);
      this.scene.add(this.playerRig.group);
      this.currentSkinId = skin.id;
    }

    // Animate Player Rig
    this.animatePlayerRig(player, time, animScale);

    // Animate Guard & Dog
    if (guardProximity > 0.02) {
      const gz = player.z - 2.3 - (1 - guardProximity) * 4.5;
      this.guardRig.group.visible = true;
      this.guardRig.group.position.set(-player.x * 0.85, 0, gz);
      const gp = Math.sin(time * 16) * 0.65;
      this.guardRig.leftLeg.rotation.x = gp;
      this.guardRig.rightLeg.rotation.x = -gp;

      this.dogRig.group.visible = true;
      this.dogRig.group.position.set(-player.x * 0.85 - 1.05, Math.abs(Math.cos(time * 18)) * 0.14, gz + 0.35);
      this.dogRig.legs.forEach((leg, i) => {
        leg.rotation.x = Math.sin(time * 20 + (i < 2 ? 0 : 1.1)) * 0.7;
      });
    } else {
      this.guardRig.group.visible = false;
      this.dogRig.group.visible = false;
    }

    // Sync Obstacles
    const activeObs = new Set();
    for (const obs of obstacles) {
      if (obs.z1 < player.z - 16 || obs.z0 > player.z + DRAW_DISTANCE) continue;
      activeObs.add(obs);
      let mesh = this.obstacleMeshes.get(obs);
      if (!mesh) {
        mesh = this.createObstacleMesh(obs);
        this.obstacleMeshes.set(obs, mesh);
      }
      mesh.position.set(-(obs.lane * LANE_WIDTH), 0, (obs.z0 + obs.z1) * 0.5);
    }
    for (const [obs, mesh] of this.obstacleMeshes.entries()) {
      if (!activeObs.has(obs)) {
        this.dynamicGroup.remove(mesh);
        this.obstacleMeshes.delete(obs);
      }
    }

    // Sync Collectibles
    const activeCols = new Set();
    for (const col of collectibles) {
      if (col.collected || col.z < player.z - 12 || col.z > player.z + DRAW_DISTANCE) continue;
      activeCols.add(col);
      let mesh = this.collectibleMeshes.get(col);
      if (!mesh) {
        mesh = this.createCollectibleMesh(col);
        this.collectibleMeshes.set(col, mesh);
      }
      const bob = Math.sin(time * 4.5 + col.z * 0.4) * 0.14;
      mesh.position.set(-col.x, col.y + bob, col.z);
      if (col.kind === 'coin') {
        mesh.rotation.z = time * 4 + col.z * 0.3;
      } else {
        mesh.rotation.y = time * 3.5;
      }
    }
    for (const [col, mesh] of this.collectibleMeshes.entries()) {
      if (!activeCols.has(col)) {
        this.dynamicGroup.remove(mesh);
        this.collectibleMeshes.delete(col);
      }
    }

    // Sync Buildings
    const activeBlds = new Set();
    for (const b of buildings) {
      if (b.z1 < player.z - 20 || b.z0 > player.z + DRAW_DISTANCE) continue;
      activeBlds.add(b);
      let mesh = this.buildingMeshes.get(b);
      if (!mesh) {
        mesh = this.createBuildingMesh(b);
        this.buildingMeshes.set(b, mesh);
      }
      mesh.position.set(-(b.x0 + b.x1) * 0.5, 0, (b.z0 + b.z1) * 0.5);
    }
    for (const [b, mesh] of this.buildingMeshes.entries()) {
      if (!activeBlds.has(b)) {
        this.dynamicGroup.remove(mesh);
        this.buildingMeshes.delete(b);
      }
    }

    // Sync Particles & Rings & Ghost Trail
    this.syncPool(this.particleMeshes, particles, () => {
      const m = new THREE.Mesh(
        new THREE.SphereGeometry(0.12, 6, 6),
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true })
      );
      this.dynamicGroup.add(m);
      return m;
    }, (m, pt) => {
      m.position.set(-pt.x, pt.y, pt.z);
      m.material.color.set(pt.color);
      m.material.opacity = clamp(pt.life / pt.maxLife, 0, 1);
      const sc = pt.size / 0.12;
      m.scale.setScalar(sc);
    });

    this.syncPool(this.ringMeshes, rings || [], () => {
      const m = new THREE.Mesh(
        new THREE.RingGeometry(0.82, 1.0, 24),
        new THREE.MeshBasicMaterial({ color: 0x22d3ee, side: THREE.DoubleSide, transparent: true })
      );
      m.rotation.x = -Math.PI / 2;
      this.dynamicGroup.add(m);
      return m;
    }, (m, rg) => {
      m.position.set(-rg.x, rg.y, rg.z);
      m.scale.setScalar(rg.r);
      m.material.color.set(rg.color);
      m.material.opacity = clamp(rg.life / rg.maxLife, 0, 1);
    });

    this.syncPool(this.ghostMeshes, animMode === 'super' ? (ghostTrail || []) : [], () => {
      const m = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.32, 0.9, 4, 8),
        new THREE.MeshBasicMaterial({ color: skin.palette.accent, transparent: true })
      );
      this.dynamicGroup.add(m);
      return m;
    }, (m, g) => {
      m.position.set(-g.x, g.y + 0.95, g.z);
      m.material.color.set(skin.palette.accent);
      m.material.opacity = clamp((g.life / g.maxLife) * 0.35, 0, 0.4);
    });

    this.webgl.render(this.scene, this.camera);
  }

  syncPool(pool, items, createFn, updateFn) {
    while (pool.length < items.length) {
      pool.push(createFn());
    }
    for (let i = 0; i < pool.length; i++) {
      if (i < items.length) {
        pool[i].visible = true;
        updateFn(pool[i], items[i]);
      } else {
        pool[i].visible = false;
      }
    }
  }

  animatePlayerRig(player, time, animScale) {
    const rig = this.playerRig;
    const isRolling = player.rollTimer > 0;
    const isAir = player.y > player.groundY + 0.15;
    const isJetpack = player.jetpackTimer > 0;
    const hasBoard = player.hoverboardTimer > 0;
    const hasSneakers = player.sneakersTimer > 0;

    const dashDur = player.laneSwitchDur || 0.22;
    const dashProgress = player.laneSwitchTimer > 0 ? Math.sin((player.laneSwitchTimer / dashDur) * Math.PI) : 0;
    const dashDir = player.laneSwitchDir || 0;
    const dashHop = !isAir && !isRolling ? dashProgress * 0.28 * animScale : 0;
    const boardBob = hasBoard ? Math.sin(time * 9) * 0.08 : 0;

    rig.group.position.set(-player.x, player.y + dashHop + boardBob, player.z);
    rig.group.visible = !(player.invulnTimer > 0 && Math.floor(time * 18) % 2 === 0);

    const sqY = player.squashY || 1;
    const sqX = 1 / Math.sqrt(sqY);
    rig.bodyPivot.scale.set(sqX, sqY, sqX);

    const lean = clamp((player.targetX - player.x) * 0.1 + dashDir * dashProgress * 0.34 * animScale, -0.55, 0.55);
    rig.bodyPivot.rotation.z = lean;
    rig.bodyPivot.rotation.x = isRolling ? player.rollSpin : isJetpack ? 0.28 : 0.08;
    rig.bodyPivot.position.y = isRolling ? -0.45 : 0;

    rig.board.visible = hasBoard;
    rig.board.rotation.z = lean * 0.8;
    rig.jetpack.visible = isJetpack;
    rig.magnetRing.visible = player.magnetTimer > 0;
    rig.magnetRing.rotation.z = time * 4;
    rig.shoeMat.color.set(hasSneakers ? 0x4ade80 : rig.defaultShoeColor);

    if (rig.scarf) {
      rig.scarf.rotation.y = Math.sin(time * 16) * 0.35 + dashDir * dashProgress * 0.5;
    }
    if (rig.dinoTail) {
      rig.dinoTail.rotation.y = Math.sin(time * 12) * 0.4;
    }

    const phase = player.runPhase || time * 18;
    if (isRolling) {
      rig.leftLeg.hip.rotation.x = -1.2;
      rig.leftLeg.knee.rotation.x = 1.6;
      rig.rightLeg.hip.rotation.x = -1.2;
      rig.rightLeg.knee.rotation.x = 1.6;
    } else if (isAir && !isJetpack) {
      const lift = clamp(player.vy * 0.05, -0.6, 0.9);
      rig.leftLeg.hip.rotation.x = -0.65 - lift * 0.4;
      rig.leftLeg.knee.rotation.x = 0.85;
      rig.rightLeg.hip.rotation.x = 0.35;
      rig.rightLeg.knee.rotation.x = 0.45;
      rig.leftArm.shoulder.rotation.x = -0.9 - lift * 0.4;
      rig.rightArm.shoulder.rotation.x = -0.9 - lift * 0.4;
    } else if (hasBoard || isJetpack) {
      rig.leftLeg.hip.rotation.x = -0.25;
      rig.leftLeg.knee.rotation.x = 0.35;
      rig.rightLeg.hip.rotation.x = 0.25;
      rig.rightLeg.knee.rotation.x = 0.25;
      rig.leftArm.shoulder.rotation.z = -0.45;
      rig.rightArm.shoulder.rotation.z = 0.45;
      rig.leftArm.shoulder.rotation.x = 0;
      rig.rightArm.shoulder.rotation.x = 0;
    } else {
      const s = Math.sin(phase);
      const c = Math.cos(phase);
      rig.leftLeg.hip.rotation.x = s * 0.95;
      rig.leftLeg.knee.rotation.x = Math.max(0, -c) * 1.15;
      rig.rightLeg.hip.rotation.x = -s * 0.95;
      rig.rightLeg.knee.rotation.x = Math.max(0, c) * 1.15;

      rig.leftArm.shoulder.rotation.z = -0.15;
      rig.rightArm.shoulder.rotation.z = 0.15;
      rig.leftArm.shoulder.rotation.x = -s * 0.85;
      rig.leftArm.elbow.rotation.x = -0.75;
      rig.rightArm.shoulder.rotation.x = s * 0.85;
      rig.rightArm.elbow.rotation.x = -0.75;
    }
  }
}
