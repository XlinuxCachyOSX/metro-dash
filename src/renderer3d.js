export const LANE_WIDTH = 3.2;
const DRAW_DISTANCE = 146;
const NEAR_Z = 0.85;

export const BIOMES = [
  {
    name: 'SUNLIT CENTRAL',
    skyTop: '#0b1942',
    skyMid: '#1d4ed8',
    skyLow: '#38bdf8',
    skyHorizon: '#dbeafe',
    fogColor: 'rgba(186, 230, 253, 0.55)',
    sunColor: 'rgba(255, 248, 205, 0.98)',
    sunGlow: 'rgba(253, 224, 71, 0.45)',
    skylineFar: '#1e3a8a',
    skylineNear: '#0f172a',
    ground: '#1e293b',
    sidewalk: '#475569',
    ballast: '#283244',
    lampGlow: 'rgba(254, 240, 138, 0.28)',
  },
  {
    name: 'GOLDEN RUSH',
    skyTop: '#2e1065',
    skyMid: '#9d174d',
    skyLow: '#f97316',
    skyHorizon: '#fde68a',
    fogColor: 'rgba(253, 224, 71, 0.42)',
    sunColor: 'rgba(255, 230, 160, 0.98)',
    sunGlow: 'rgba(251, 146, 60, 0.55)',
    skylineFar: '#4c1d95',
    skylineNear: '#1e1b4b',
    ground: '#1f1b2e',
    sidewalk: '#4c3f5c',
    ballast: '#31263e',
    lampGlow: 'rgba(253, 186, 116, 0.32)',
  },
  {
    name: 'NEON MIDNIGHT',
    skyTop: '#020617',
    skyMid: '#0f172a',
    skyLow: '#1e1b4b',
    skyHorizon: '#0891b2',
    fogColor: 'rgba(14, 116, 144, 0.38)',
    sunColor: 'rgba(224, 242, 254, 0.95)',
    sunGlow: 'rgba(34, 211, 238, 0.35)',
    skylineFar: '#0f172a',
    skylineNear: '#020617',
    ground: '#090f1d',
    sidewalk: '#1e293b',
    ballast: '#162032',
    lampGlow: 'rgba(56, 189, 248, 0.34)',
  },
  {
    name: 'CYBER DAWN',
    skyTop: '#064e3b',
    skyMid: '#0284c7',
    skyLow: '#67e8f9',
    skyHorizon: '#fef08a',
    fogColor: 'rgba(165, 243, 252, 0.45)',
    sunColor: 'rgba(254, 249, 195, 0.95)',
    sunGlow: 'rgba(52, 211, 153, 0.4)',
    skylineFar: '#0e7490',
    skylineNear: '#083344',
    ground: '#132635',
    sidewalk: '#33546b',
    ballast: '#1f3647',
    lampGlow: 'rgba(254, 240, 138, 0.28)',
  },
];

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export class Renderer3D {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.width = 0;
    this.height = 0;
    this.dpr = 1;

    this.cam = {
      x: 0,
      y: 4.8,
      z: -7.5,
      pitch: 0.16,
      bank: 0,
      focal: 560,
      shakeX: 0,
      shakeY: 0,
    };

    this.resize();
  }

  resize() {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = Math.max(320, rect.width);
    this.height = Math.max(240, rect.height);
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  project(wx, wy, wz) {
    const dx = wx - this.cam.x;
    const dy = wy - this.cam.y;
    const dz = wz - this.cam.z;

    const cosP = Math.cos(this.cam.pitch);
    const sinP = Math.sin(this.cam.pitch);

    const ry = dy * cosP + dz * sinP;
    const rz = -dy * sinP + dz * cosP;

    if (rz < NEAR_Z) return null;

    const scale = this.cam.focal / rz;
    const sx = this.width * 0.5 + dx * scale + this.cam.shakeX;
    const sy = this.height * 0.45 - ry * scale + this.cam.shakeY;
    return { x: sx, y: sy, z: rz, scale };
  }

  drawPoly(pts, fill, stroke = null, lineWidth = 1) {
    if (pts.some((p) => !p)) return;
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i].x, pts[i].y);
    }
    ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
    }
  }

  drawBox3D(x0, y0, z0, x1, y1, z1, colors) {
    const minZ = Math.max(z0, this.cam.z + 1.05);
    if (minZ >= z1 || z1 <= this.cam.z + 1.05 || minZ > this.cam.z + DRAW_DISTANCE) {
      return;
    }

    const p000 = this.project(x0, y0, minZ);
    const p100 = this.project(x1, y0, minZ);
    const p110 = this.project(x1, y1, minZ);
    const p010 = this.project(x0, y1, minZ);

    const p001 = this.project(x0, y0, z1);
    const p101 = this.project(x1, y0, z1);
    const p111 = this.project(x1, y1, z1);
    const p011 = this.project(x0, y1, z1);

    if (!p000 || !p100 || !p110 || !p010 || !p001 || !p101 || !p111 || !p011) return;

    if (this.cam.x < x0 && colors.left) {
      this.drawPoly([p000, p001, p011, p010], colors.left, colors.outline, 1);
    } else if (this.cam.x > x1 && colors.right) {
      this.drawPoly([p100, p101, p111, p110], colors.right, colors.outline, 1);
    }

    if (this.cam.y > y1 && colors.top) {
      this.drawPoly([p010, p110, p111, p011], colors.top, colors.outline, 1);
    }

    if (colors.front) {
      this.drawPoly([p000, p100, p110, p010], colors.front, colors.outline, 1);
    }
  }

  drawRamp3D(x0, y0, z0, x1, y1, z1, colors) {
    const zStart = Math.max(z0, this.cam.z + 1.05);
    if (zStart >= z1 || z1 <= this.cam.z + 1.05) return;

    const t = (zStart - z0) / (z1 - z0);
    const yStart = y0 + (y1 - y0) * t;

    const fl = this.project(x0, y0, zStart);
    const fr = this.project(x1, y0, zStart);
    const sl = this.project(x0, yStart, zStart);
    const sr = this.project(x1, yStart, zStart);
    const bl = this.project(x0, y1, z1);
    const br = this.project(x1, y1, z1);
    const bbl = this.project(x0, y0, z1);
    const bbr = this.project(x1, y0, z1);

    if (!fl || !fr || !sl || !sr || !bl || !br || !bbl || !bbr) return;

    if (this.cam.x < x0) {
      this.drawPoly([fl, bbl, bl, sl], colors.side);
    } else if (this.cam.x > x1) {
      this.drawPoly([fr, bbr, br, sr], colors.side);
    }

    this.drawPoly([sl, sr, br, bl], colors.slope, '#78350f', 1.2);

    for (let i = 1; i <= 4; i++) {
      const f = i / 5;
      const sz = zStart + (z1 - zStart) * f;
      const sy = yStart + (y1 - yStart) * f + 0.02;
      const l = this.project(x0 + 0.25, sy, sz);
      const r = this.project(x1 - 0.25, sy, sz);
      if (l && r) {
        this.ctx.strokeStyle = i % 2 === 0 ? '#1e293b' : '#fef08a';
        this.ctx.lineWidth = Math.max(1.5, 4 * l.scale * 0.015);
        this.ctx.beginPath();
        this.ctx.moveTo(l.x, l.y);
        this.ctx.lineTo(r.x, r.y);
        this.ctx.stroke();
      }
    }
  }

  // Volumetric 3D-shaded limb capsule
  drawShadedLimb(p1, p2, width, baseColor, shadeColor, highlightColor) {
    if (!p1 || !p2) return;
    const ctx = this.ctx;
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = (-dy / len) * (width * 0.5);
    const ny = (dx / len) * (width * 0.5);

    const grad = ctx.createLinearGradient(p1.x - nx, p1.y - ny, p1.x + nx, p1.y + ny);
    grad.addColorStop(0, highlightColor || baseColor);
    grad.addColorStop(0.45, baseColor);
    grad.addColorStop(1, shadeColor);

    ctx.strokeStyle = grad;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();
  }

  // Volumetric 3D-shaded sphere
  drawShadedSphere(x, y, r, lightCol, midCol, darkCol) {
    const ctx = this.ctx;
    const grad = ctx.createRadialGradient(x - r * 0.3, y - r * 0.32, r * 0.1, x, y, r);
    grad.addColorStop(0, lightCol);
    grad.addColorStop(0.55, midCol);
    grad.addColorStop(1, darkCol);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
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
      popups,
      skin,
      time,
      speed,
      distance,
      guardProximity,
      shake,
      animMode = 'smooth',
    } = state;

    const animScale = animMode === 'super' ? 1.45 : animMode === 'fast' ? 0.55 : 1.0;

    const biomeIdx = Math.floor(distance / 450) % BIOMES.length;
    const biome = BIOMES[biomeIdx];

    const speedZoom = clamp((speed - 24) / 24, 0, 1) * 0.65 * animScale;
    const landDip = (1 - (player.squashY || 1)) * 0.48 * animScale;
    const targetCamX = player.x * 0.56;
    const targetCamY = 4.9 + player.y * 0.68 - landDip;
    const targetCamZ = player.z - (player.jetpackTimer > 0 ? 9.6 : 7.5 + speedZoom);
    const targetPitch = player.jetpackTimer > 0 ? 0.24 : 0.16;

    this.cam.x += (targetCamX - this.cam.x) * 0.18;
    this.cam.y += (targetCamY - this.cam.y) * 0.18;
    this.cam.z = targetCamZ;
    this.cam.pitch += (targetPitch - this.cam.pitch) * 0.1;
    this.cam.bank = player.camBank || 0;
    this.cam.focal = Math.min(this.width, this.height) * (0.92 - speedZoom * 0.05);
    this.cam.shakeX = shake > 0 ? (Math.random() - 0.5) * shake * 24 : 0;
    this.cam.shakeY = shake > 0 ? (Math.random() - 0.5) * shake * 18 : 0;

    const ctx = this.ctx;
    ctx.save();
    if (Math.abs(this.cam.bank) > 0.001) {
      ctx.translate(this.width * 0.5, this.height * 0.5);
      ctx.rotate(this.cam.bank);
      ctx.translate(-this.width * 0.5, -this.height * 0.5);
    }

    this.drawSkyAndSkyline(time, biome);
    this.drawGroundAndTracks(biome);
    this.drawSideScenery(buildings, time, biome);
    this.drawStreetLamps(biome);
    this.drawOverheadGantries(time);

    const drawList = [];

    for (const obs of obstacles) {
      if (obs.z1 < this.cam.z + 0.9 || obs.z0 > this.cam.z + DRAW_DISTANCE) continue;
      drawList.push({
        sortZ: obs.z1,
        sortY: obs.y1,
        kind: 'obstacle',
        data: obs,
      });
    }

    for (const col of collectibles) {
      if (col.collected) continue;
      if (col.z < this.cam.z + 0.9 || col.z > this.cam.z + DRAW_DISTANCE) continue;
      drawList.push({
        sortZ: col.z,
        sortY: col.y,
        kind: 'collectible',
        data: col,
      });
    }

    drawList.push({
      sortZ: player.z,
      sortY: player.y + 2,
      kind: 'player',
      data: player,
    });

    if (guardProximity > 0.02) {
      const guardZ = player.z - 2.3 - (1 - guardProximity) * 4.5;
      if (guardZ > this.cam.z + 1.1) {
        drawList.push({
          sortZ: guardZ,
          sortY: 0.5,
          kind: 'guard',
          data: { z: guardZ, x: player.x * 0.85, time },
        });
      }
    }

    drawList.sort((a, b) => {
      if (Math.abs(b.sortZ - a.sortZ) > 0.25) return b.sortZ - a.sortZ;
      return a.sortY - b.sortY;
    });

    for (const item of drawList) {
      if (item.kind === 'obstacle') {
        this.drawObstacle(item.data, time);
      } else if (item.kind === 'collectible') {
        this.drawCollectible(item.data, time);
      } else if (item.kind === 'player') {
        this.drawPlayer(item.data, skin, time, animScale);
      } else if (item.kind === 'guard') {
        this.drawGuardAndDog(item.data);
      }
    }

    if (ghostTrail && ghostTrail.length > 0 && animMode === 'super') {
      this.drawGhostTrail(ghostTrail, skin);
    }
    if (rings && rings.length > 0) {
      this.drawRings(rings);
    }
    this.drawParticles(particles);
    if (popups && popups.length > 0) {
      this.drawPopups(popups);
    }
    if (animMode === 'super' || speed > 34 || player.jetpackTimer > 0 || player.hoverboardTimer > 0) {
      this.drawSpeedLines(time, speed, player.jetpackTimer > 0, player.hoverboardTimer > 0, animMode === 'super');
    }

    // Subtle atmospheric horizon fog band
    this.drawHorizonHaze(biome);
    ctx.restore();
  }

  drawSkyAndSkyline(time, biome) {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const horizonY = h * 0.44;

    const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY + 45);
    skyGrad.addColorStop(0, biome.skyTop);
    skyGrad.addColorStop(0.48, biome.skyMid);
    skyGrad.addColorStop(0.84, biome.skyLow);
    skyGrad.addColorStop(1, biome.skyHorizon);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, horizonY + 45);

    // Sun / Moon disc
    const sunX = w * 0.72;
    const sunY = horizonY * 0.48;
    const sunGlow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 145);
    sunGlow.addColorStop(0, biome.sunColor);
    sunGlow.addColorStop(0.3, biome.sunGlow);
    sunGlow.addColorStop(1, 'rgba(253, 224, 71, 0)');
    ctx.fillStyle = sunGlow;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 145, 0, Math.PI * 2);
    ctx.fill();

    // Far skyline layer with spires
    ctx.fillStyle = biome.skylineFar;
    const farBars = 30;
    const fbw = w / farBars;
    for (let i = 0; i < farBars; i++) {
      const seed = Math.sin(i * 19.31) * 43758.5453;
      const frac = seed - Math.floor(seed);
      const bh = 38 + frac * 95;
      const bx = i * fbw;
      const by = horizonY - bh + 20;
      ctx.fillRect(bx - 1, by, fbw + 2, bh);
      if (frac > 0.72) {
        ctx.fillRect(bx + fbw * 0.44, by - 16, 2, 16);
      }
    }

    // Nearer skyline layer with lit window dots
    const nearBars = 20;
    const nbw = w / nearBars;
    for (let i = 0; i < nearBars; i++) {
      const seed = Math.sin(i * 41.77) * 29183.11;
      const frac = seed - Math.floor(seed);
      const bh = 24 + frac * 62;
      const bx = i * nbw;
      const by = horizonY - bh + 22;
      ctx.fillStyle = biome.skylineNear;
      ctx.fillRect(bx - 1, by, nbw + 2, bh);

      // Tiny lit office windows
      ctx.fillStyle = 'rgba(254, 240, 138, 0.36)';
      for (let wy = by + 6; wy < horizonY + 8; wy += 9) {
        for (let wx = bx + 5; wx < bx + nbw - 6; wx += 8) {
          if (((wx * 7 + wy * 13) | 0) % 3 !== 0) {
            ctx.fillRect(wx, wy, 3, 4);
          }
        }
      }
    }

    // Drifting layered clouds
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    for (let i = 0; i < 5; i++) {
      const cx = ((i * 270 + time * (7 + i)) % (w + 240)) - 120;
      const cy = 42 + (i % 3) * 32;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 72, 17, 0, 0, Math.PI * 2);
      ctx.ellipse(cx - 28, cy + 5, 42, 12, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 30, cy + 4, 46, 13, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawHorizonHaze(biome) {
    const ctx = this.ctx;
    const h = this.height;
    const horizonY = h * 0.44;
    const haze = ctx.createLinearGradient(0, horizonY - 24, 0, horizonY + 34);
    haze.addColorStop(0, 'rgba(255, 255, 255, 0)');
    haze.addColorStop(0.5, biome.fogColor);
    haze.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = haze;
    ctx.fillRect(0, horizonY - 24, this.width, 58);
  }

  drawGroundAndTracks(biome) {
    const ctx = this.ctx;
    const zNear = this.cam.z + 1.0;
    const zFar = this.cam.z + DRAW_DISTANCE;

    // Ground plane
    const gl0 = this.project(-52, 0, zNear);
    const gr0 = this.project(52, 0, zNear);
    const gl1 = this.project(-52, 0, zFar);
    const gr1 = this.project(52, 0, zFar);
    if (gl0 && gr0 && gl1 && gr1) {
      this.drawPoly([gl0, gr0, gr1, gl1], biome.ground);
    }

    // Concrete city sidewalks flanking the tracks
    for (const [sx0, sx1] of [
      [-18, -5.85],
      [5.85, 18],
    ]) {
      const s0 = this.project(sx0, 0.28, zNear);
      const s1 = this.project(sx1, 0.28, zNear);
      const s2 = this.project(sx1, 0.28, zFar);
      const s3 = this.project(sx0, 0.28, zFar);
      if (s0 && s1 && s2 && s3) {
        this.drawPoly([s0, s1, s2, s3], biome.sidewalk);
      }
    }

    // Gravel railbed
    const bl0 = this.project(-5.4, 0.01, zNear);
    const br0 = this.project(5.4, 0.01, zNear);
    const bl1 = this.project(-5.4, 0.01, zFar);
    const br1 = this.project(5.4, 0.01, zFar);
    if (bl0 && br0 && bl1 && br1) {
      this.drawPoly([bl0, br0, br1, bl1], biome.ballast);
    }

    // Curbs & yellow safety lines
    this.drawBox3D(-5.85, 0, zNear, -5.35, 0.44, zFar, {
      top: '#94a3b8',
      right: '#64748b',
      front: '#475569',
    });
    this.drawBox3D(5.35, 0, zNear, 5.85, 0.44, zFar, {
      top: '#94a3b8',
      left: '#64748b',
      front: '#475569',
    });

    for (const sx of [-5.45, 5.45]) {
      const s0 = this.project(sx, 0.45, zNear);
      const s1 = this.project(sx, 0.45, zFar);
      if (s0 && s1) {
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(s0.x, s0.y);
        ctx.lineTo(s1.x, s1.y);
        ctx.stroke();
      }
    }

    // Wooden sleepers
    const spacing = 2.2;
    const firstSleeper = Math.ceil(zNear / spacing) * spacing;
    for (let z = firstSleeper; z < zFar; z += spacing) {
      for (let lane = -1; lane <= 1; lane++) {
        const cx = lane * LANE_WIDTH;
        const p0 = this.project(cx - 1.1, 0.03, z);
        const p1 = this.project(cx + 1.1, 0.03, z);
        const p2 = this.project(cx + 1.1, 0.03, z + 0.45);
        const p3 = this.project(cx - 1.1, 0.03, z + 0.45);
        if (p0 && p1 && p2 && p3) {
          this.drawPoly([p0, p1, p2, p3], '#6b3410');
        }
      }
    }

    // 6 steel rails
    for (let lane = -1; lane <= 1; lane++) {
      const cx = lane * LANE_WIDTH;
      for (const offset of [-0.82, 0.82]) {
        const rx = cx + offset;
        const r0 = this.project(rx, 0.08, zNear);
        const r1 = this.project(rx, 0.08, zFar);
        if (r0 && r1) {
          ctx.strokeStyle = '#e2e8f0';
          ctx.lineWidth = Math.max(1.5, 0.14 * r0.scale * 0.14);
          ctx.beginPath();
          ctx.moveTo(r0.x, r0.y);
          ctx.lineTo(r1.x, r1.y);
          ctx.stroke();
        }
      }
    }
  }

  drawSideScenery(buildings, time, biome) {
    const visible = buildings
      .filter((b) => b.z1 > this.cam.z + 1 && b.z0 < this.cam.z + DRAW_DISTANCE)
      .sort((a, b) => b.z1 - a.z1);

    for (const b of visible) {
      // Main building mass
      this.drawBox3D(b.x0, 0, b.z0, b.x1, b.h, b.z1, {
        top: b.roofColor,
        left: b.sideColor,
        right: b.sideColor,
        front: b.frontColor,
        outline: 'rgba(15, 23, 42, 0.42)',
      });

      // Rooftop parapet trim
      this.drawBox3D(b.x0 - 0.12, b.h - 0.5, b.z0 - 0.1, b.x1 + 0.12, b.h + 0.25, b.z1 + 0.1, {
        top: b.trimColor,
        left: b.trimColor,
        right: b.trimColor,
        front: b.trimColor,
      });

      // Rooftop Water Tower or HVAC unit
      if (b.hasRoofTank && b.z0 > this.cam.z + 4) {
        const rx = (b.x0 + b.x1) * 0.5;
        const rz = b.z0 + (b.z1 - b.z0) * 0.45;
        this.drawBox3D(rx - 0.65, b.h + 0.25, rz - 0.65, rx + 0.65, b.h + 1.3, rz + 0.65, {
          front: '#475569',
          left: '#334155',
          right: '#334155',
          top: '#64748b',
        });
        this.drawBox3D(rx - 0.9, b.h + 1.3, rz - 0.9, rx + 0.9, b.h + 3.1, rz + 0.9, {
          front: '#92400e',
          left: '#78350f',
          right: '#78350f',
          top: '#451a03',
          outline: '#451a03',
        });
      }

      // Detailed perspective window grid on front face
      if (b.z0 > this.cam.z + 3.5) {
        const width = b.x1 - b.x0;
        const cols = Math.max(2, Math.floor(width / 1.8));
        const colW = (width - 1.0) / cols;
        const fz = b.z0 - 0.03;

        for (let fl = 1; fl < b.floors; fl++) {
          const wy0 = 1.2 + fl * 3.1;
          const wy1 = wy0 + 1.75;
          if (wy1 > b.h - 0.9) break;

          for (let c = 0; c < cols; c++) {
            const wx0 = b.x0 + 0.6 + c * colW;
            const wx1 = wx0 + colW * 0.68;
            const lit = ((fl * 5 + c * 3 + Math.floor(b.z0)) % 4) !== 0;
            const glassCol = lit ? 'rgba(253, 224, 71, 0.56)' : 'rgba(15, 23, 42, 0.72)';

            const p0 = this.project(wx0, wy0, fz);
            const p1 = this.project(wx1, wy0, fz);
            const p2 = this.project(wx1, wy1, fz);
            const p3 = this.project(wx0, wy1, fz);
            this.drawPoly([p0, p1, p2, p3], glassCol, '#1e293b', 0.8);
          }
        }
      }

      // Track-facing side wall windows + ground-floor storefront awning
      const isLeft = b.x0 < 0;
      const innerX = isLeft ? b.x1 + 0.03 : b.x0 - 0.03;
      const bz0 = Math.max(b.z0 + 1.0, this.cam.z + 1.3);
      const bz1 = Math.min(b.z1 - 1.0, bz0 + 6.5);

      if (bz1 > bz0 + 1.2) {
        // Ground-floor warm shopfront
        const sp0 = this.project(innerX, 0.5, bz0);
        const sp1 = this.project(innerX, 0.5, bz1);
        const sp2 = this.project(innerX, 2.7, bz1);
        const sp3 = this.project(innerX, 2.7, bz0);
        this.drawPoly([sp0, sp1, sp2, sp3], 'rgba(254, 240, 138, 0.42)', '#0f172a', 1);

        if (b.hasAwning) {
          const outX = isLeft ? innerX + 0.65 : innerX - 0.65;
          const a0 = this.project(innerX, 2.95, bz0 - 0.1);
          const a1 = this.project(innerX, 2.95, bz1 + 0.1);
          const a2 = this.project(outX, 2.45, bz1 + 0.1);
          const a3 = this.project(outX, 2.45, bz0 - 0.1);
          this.drawPoly([a0, a1, a2, a3], b.accentColor, '#0f172a', 1);
        }

        // Upper side windows
        for (let fl = 1; fl < Math.min(b.floors, 5); fl++) {
          const wy0 = 1.4 + fl * 3.1;
          const wy1 = wy0 + 1.65;
          if (wy1 > b.h - 0.9) break;
          const wp0 = this.project(innerX, wy0, bz0 + 0.4);
          const wp1 = this.project(innerX, wy0, bz1 - 0.4);
          const wp2 = this.project(innerX, wy1, bz1 - 0.4);
          const wp3 = this.project(innerX, wy1, bz0 + 0.4);
          this.drawPoly([wp0, wp1, wp2, wp3], 'rgba(56, 189, 248, 0.35)', '#0f172a', 0.8);
        }
      }

      // Lush 3D sidewalk tree in front of some buildings
      if (b.hasTree && b.z0 > this.cam.z + 2.5) {
        const tx = isLeft ? -6.45 : 6.45;
        const tz = b.z0 - 1.2;
        if (tz > this.cam.z + 1.4) {
          this.drawBox3D(tx - 0.18, 0.28, tz - 0.18, tx + 0.18, 2.2, tz + 0.18, {
            front: '#78350f',
            left: '#451a03',
            right: '#451a03',
          });
          const canopyP = this.project(tx + Math.sin(time * 2.2 + tz) * 0.06, 3.0, tz);
          if (canopyP) {
            const cr = clamp(1.25 * canopyP.scale, 5, 72);
            this.drawShadedSphere(canopyP.x, canopyP.y, cr, '#4ade80', '#16a34a', '#14532d');
          }
        }
      }
    }
  }

  drawStreetLamps(biome) {
    const spacing = 24;
    const first = Math.ceil((this.cam.z + 2) / spacing) * spacing;
    const ctx = this.ctx;

    for (let z = first; z < this.cam.z + DRAW_DISTANCE; z += spacing) {
      for (const side of [-1, 1]) {
        const px = side * 6.0;
        const armX = side * 4.8;
        const baseP = this.project(px, 0.28, z);
        const topP = this.project(px, 5.2, z);
        const bulbP = this.project(armX, 5.05, z);

        if (baseP && topP && bulbP) {
          ctx.strokeStyle = '#334155';
          ctx.lineWidth = Math.max(2, clamp(0.14 * topP.scale, 2, 8));
          ctx.beginPath();
          ctx.moveTo(baseP.x, baseP.y);
          ctx.lineTo(topP.x, topP.y);
          ctx.lineTo(bulbP.x, bulbP.y);
          ctx.stroke();

          // Warm light cone on ground
          const gP = this.project(armX, 0.1, z);
          if (gP) {
            const gr = clamp(1.8 * gP.scale, 6, 85);
            const cone = ctx.createRadialGradient(gP.x, gP.y, 2, gP.x, gP.y, gr);
            cone.addColorStop(0, biome.lampGlow);
            cone.addColorStop(1, 'rgba(255, 255, 255, 0)');
            ctx.fillStyle = cone;
            ctx.beginPath();
            ctx.ellipse(gP.x, gP.y, gr, gr * 0.45, 0, 0, Math.PI * 2);
            ctx.fill();
          }

          // Bulb
          ctx.fillStyle = '#fef9c3';
          ctx.beginPath();
          ctx.arc(bulbP.x, bulbP.y, clamp(0.16 * bulbP.scale, 2, 7), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  drawOverheadGantries(time) {
    const spacing = 48;
    const first = Math.ceil((this.cam.z + 2) / spacing) * spacing;
    for (let z = first; z < this.cam.z + DRAW_DISTANCE; z += spacing) {
      this.drawBox3D(-5.7, 0, z, -5.2, 6.8, z + 0.6, {
        front: '#475569',
        right: '#334155',
        top: '#64748b',
      });
      this.drawBox3D(5.2, 0, z, 5.7, 6.8, z + 0.6, {
        front: '#475569',
        left: '#334155',
        top: '#64748b',
      });
      this.drawBox3D(-5.7, 6.1, z, 5.7, 6.95, z + 0.6, {
        front: '#1e293b',
        top: '#475569',
      });

      const n0 = this.project(-2.2, 6.3, z - 0.03);
      const n1 = this.project(2.2, 6.3, z - 0.03);
      const n2 = this.project(2.2, 6.72, z - 0.03);
      const n3 = this.project(-2.2, 6.72, z - 0.03);
      this.drawPoly([n0, n1, n2, n3], '#0284c7', '#38bdf8', 1);

      for (let lane = -1; lane <= 1; lane++) {
        const sp = this.project(lane * LANE_WIDTH, 6.52, z - 0.05);
        if (sp) {
          this.ctx.fillStyle = (Math.floor(time * 2) + lane) % 2 === 0 ? '#22d3ee' : '#4ade80';
          this.ctx.beginPath();
          this.ctx.arc(sp.x, sp.y, clamp(0.18 * sp.scale, 1.5, 8), 0, Math.PI * 2);
          this.ctx.fill();
        }
      }
    }
  }

  drawObstacle(obs, time) {
    const cx = obs.lane * LANE_WIDTH;
    const halfW = obs.halfW || 1.25;
    const x0 = cx - halfW;
    const x1 = cx + halfW;

    if (obs.kind === 'train' || obs.kind === 'moving_train') {
      const palette = obs.palette;
      const isMoving = obs.kind === 'moving_train';

      if (isMoving && obs.z0 > this.cam.z + 2) {
        const beamNearZ = Math.max(this.cam.z + 1.1, obs.z0 - 11);
        const b0 = this.project(x0 + 0.2, 0.1, obs.z0);
        const b1 = this.project(x1 - 0.2, 0.1, obs.z0);
        const b2 = this.project(x1 + 0.35, 0.06, beamNearZ);
        const b3 = this.project(x0 - 0.35, 0.06, beamNearZ);
        this.drawPoly([b0, b1, b2, b3], 'rgba(254, 240, 138, 0.24)');
      }

      this.drawBox3D(x0, obs.y0, obs.z0, x1, obs.y1, obs.z1, {
        front: palette.front,
        top: palette.top,
        left: palette.side,
        right: palette.side,
        outline: '#0f172a',
      });

      const ac1z0 = obs.z0 + 2.2;
      const ac1z1 = Math.min(obs.z1 - 1.5, ac1z0 + 2.8);
      if (ac1z1 > ac1z0 + 0.5 && this.cam.y > obs.y1) {
        this.drawBox3D(cx - 0.65, obs.y1, ac1z0, cx + 0.65, obs.y1 + 0.28, ac1z1, {
          front: '#cbd5e1',
          top: '#f8fafc',
          left: '#94a3b8',
          right: '#94a3b8',
        });
      }

      const sideX = this.cam.x < x0 ? x0 - 0.02 : this.cam.x > x1 ? x1 + 0.02 : null;
      if (sideX !== null) {
        const zStart = Math.max(obs.z0 + 1.2, this.cam.z + 1.2);
        for (let wz = zStart; wz < obs.z1 - 2.2; wz += 3.6) {
          const wz1 = Math.min(wz + 2.1, obs.z1 - 1.0);
          if (wz1 <= wz + 0.4) continue;
          const p0 = this.project(sideX, 1.55, wz);
          const p1 = this.project(sideX, 1.55, wz1);
          const p2 = this.project(sideX, 2.55, wz1);
          const p3 = this.project(sideX, 2.55, wz);
          this.drawPoly([p0, p1, p2, p3], '#0f172a', palette.stripe, 1);
        }
      }

      const fz = Math.max(obs.z0, this.cam.z + 1.05);
      if (fz === obs.z0 && obs.z0 > this.cam.z + 1.1) {
        const u0 = this.project(x0 + 0.05, 0.05, fz - 0.02);
        const u1 = this.project(x1 - 0.05, 0.05, fz - 0.02);
        const u2 = this.project(x1 - 0.05, 0.45, fz - 0.02);
        const u3 = this.project(x0 + 0.05, 0.45, fz - 0.02);
        this.drawPoly([u0, u1, u2, u3], '#0f172a');

        const w0 = this.project(x0 + 0.24, 1.68, fz - 0.02);
        const w1 = this.project(x1 - 0.24, 1.68, fz - 0.02);
        const w2 = this.project(x1 - 0.24, 2.78, fz - 0.02);
        const w3 = this.project(x0 + 0.24, 2.78, fz - 0.02);
        this.drawPoly([w0, w1, w2, w3], '#0f172a', '#38bdf8', 1.2);

        const s0 = this.project(x0 + 0.04, 1.08, fz - 0.02);
        const s1 = this.project(x1 - 0.04, 1.08, fz - 0.02);
        const s2 = this.project(x1 - 0.04, 1.38, fz - 0.02);
        const s3 = this.project(x0 + 0.04, 1.38, fz - 0.02);
        this.drawPoly([s0, s1, s2, s3], palette.stripe);

        const lightColor = isMoving
          ? Math.sin(time * 18) > 0
            ? '#fef08a'
            : '#ffffff'
          : '#fde68a';
        for (const lx of [x0 + 0.42, x1 - 0.42]) {
          const lp = this.project(lx, 0.72, fz - 0.03);
          if (lp) {
            const r = clamp(0.22 * lp.scale, 2, 13);
            if (isMoving) {
              this.ctx.fillStyle = 'rgba(254, 240, 138, 0.36)';
              this.ctx.beginPath();
              this.ctx.arc(lp.x, lp.y, r * 2.3, 0, Math.PI * 2);
              this.ctx.fill();
            }
            this.ctx.fillStyle = lightColor;
            this.ctx.beginPath();
            this.ctx.arc(lp.x, lp.y, r, 0, Math.PI * 2);
            this.ctx.fill();
          }
        }

        if (isMoving) {
          const bp = this.project(cx, obs.y1 + 0.18, fz);
          if (bp) {
            const br = clamp(0.2 * bp.scale, 2, 10);
            this.ctx.fillStyle = Math.sin(time * 14) > 0 ? '#ef4444' : '#f97316';
            this.ctx.beginPath();
            this.ctx.arc(bp.x, bp.y, br, 0, Math.PI * 2);
            this.ctx.fill();
          }
        }
      }
      return;
    }

    if (obs.kind === 'ramp') {
      this.drawRamp3D(x0, 0, obs.z0, x1, obs.y1, obs.z1, {
        slope: '#f59e0b',
        side: '#b45309',
      });
      return;
    }

    if (obs.kind === 'low_barrier') {
      this.drawBox3D(x0 + 0.1, 0, obs.z0, x0 + 0.35, 1.25, obs.z1, {
        front: '#334155',
        top: '#475569',
      });
      this.drawBox3D(x1 - 0.35, 0, obs.z0, x1 - 0.1, 1.25, obs.z1, {
        front: '#334155',
        top: '#475569',
      });
      this.drawBox3D(x0, 0.52, obs.z0, x1, 1.32, obs.z1, {
        front: '#ef4444',
        top: '#fca5a5',
        left: '#b91c1c',
        right: '#b91c1c',
        outline: '#450a0a',
      });
      const fz = Math.max(obs.z0, this.cam.z + 1.05);
      if (fz === obs.z0) {
        const p0 = this.project(x0 + 0.25, 0.72, fz - 0.02);
        const p1 = this.project(x1 - 0.25, 0.72, fz - 0.02);
        const p2 = this.project(x1 - 0.25, 1.12, fz - 0.02);
        const p3 = this.project(x0 + 0.25, 1.12, fz - 0.02);
        this.drawPoly([p0, p1, p2, p3], '#f8fafc');
      }
      return;
    }

    if (obs.kind === 'high_barrier') {
      this.drawBox3D(x0, 0, obs.z0, x0 + 0.25, 3.1, obs.z1, {
        front: '#475569',
        right: '#334155',
        top: '#64748b',
      });
      this.drawBox3D(x1 - 0.25, 0, obs.z0, x1, 3.1, obs.z1, {
        front: '#475569',
        left: '#334155',
        top: '#64748b',
      });
      this.drawBox3D(x0, 1.5, obs.z0, x1, 2.95, obs.z1, {
        front: '#0284c7',
        top: '#38bdf8',
        left: '#0369a1',
        right: '#0369a1',
        outline: '#082f49',
      });
      const fz = Math.max(obs.z0, this.cam.z + 1.05);
      if (fz === obs.z0) {
        const a0 = this.project(cx - 0.45, 2.45, fz - 0.03);
        const a1 = this.project(cx + 0.45, 2.45, fz - 0.03);
        const a2 = this.project(cx, 1.75, fz - 0.03);
        this.drawPoly([a0, a1, a2], '#fde047');
      }
      return;
    }

    if (obs.kind === 'crate') {
      this.drawBox3D(x0, 0, obs.z0, x1, obs.y1, obs.z1, {
        front: '#d97706',
        top: '#fbbf24',
        left: '#b45309',
        right: '#b45309',
        outline: '#451a03',
      });
      // Cross-brace plank on front face
      const fz = Math.max(obs.z0, this.cam.z + 1.05);
      if (fz === obs.z0) {
        const p0 = this.project(x0 + 0.18, 0.18, fz - 0.02);
        const p1 = this.project(x1 - 0.18, 0.18, fz - 0.02);
        const p2 = this.project(x1 - 0.18, obs.y1 - 0.18, fz - 0.02);
        const p3 = this.project(x0 + 0.18, obs.y1 - 0.18, fz - 0.02);
        if (p0 && p1 && p2 && p3) {
          this.drawPoly([p0, p1, p2, p3], '#92400e', '#451a03', 1);
          this.ctx.strokeStyle = '#fbbf24';
          this.ctx.lineWidth = 2;
          this.ctx.beginPath();
          this.ctx.moveTo(p0.x, p0.y);
          this.ctx.lineTo(p2.x, p2.y);
          this.ctx.moveTo(p1.x, p1.y);
          this.ctx.lineTo(p3.x, p3.y);
          this.ctx.stroke();
        }
      }
      return;
    }

    if (obs.kind === 'flatcar') {
      // Dark rail bogie undercarriage
      this.drawBox3D(x0 + 0.12, 0, obs.z0 + 0.2, x1 - 0.12, 0.55, obs.z1 - 0.2, {
        front: '#0f172a',
        left: '#020617',
        right: '#020617',
      });
      // Yellow/steel maintenance deck
      this.drawBox3D(x0, 0.55, obs.z0, x1, obs.y1, obs.z1, {
        front: '#eab308',
        top: '#94a3b8',
        left: '#ca8a04',
        right: '#ca8a04',
        outline: '#1e293b',
      });
      // Front hazard bumper stripe
      const fz = Math.max(obs.z0, this.cam.z + 1.05);
      if (fz === obs.z0) {
        const s0 = this.project(x0 + 0.08, 0.72, fz - 0.02);
        const s1 = this.project(x1 - 0.08, 0.72, fz - 0.02);
        const s2 = this.project(x1 - 0.08, 1.12, fz - 0.02);
        const s3 = this.project(x0 + 0.08, 1.12, fz - 0.02);
        this.drawPoly([s0, s1, s2, s3], '#1e293b');
      }
      return;
    }

    if (obs.kind === 'double_barrier') {
      this.drawBox3D(x0, 0, obs.z0, x1, obs.y1, obs.z1, {
        front: '#f97316',
        top: '#fdba74',
        left: '#c2410c',
        right: '#c2410c',
        outline: '#431407',
      });
      const fz = Math.max(obs.z0, this.cam.z + 1.05);
      if (fz === obs.z0) {
        const p0 = this.project(x0 + 0.25, 0.95, fz - 0.02);
        const p1 = this.project(x1 - 0.25, 0.95, fz - 0.02);
        const p2 = this.project(x1 - 0.25, 1.45, fz - 0.02);
        const p3 = this.project(x0 + 0.25, 1.45, fz - 0.02);
        this.drawPoly([p0, p1, p2, p3], '#fef08a');
      }
    }
  }

  drawCollectible(col, time) {
    const bob = Math.sin(time * 4.5 + col.z * 0.4) * 0.14;
    const p = this.project(col.x, col.y + bob, col.z);
    if (!p) return;

    const ctx = this.ctx;
    if (col.kind === 'coin') {
      const r = clamp(0.42 * p.scale, 2.5, 28);
      const spin = Math.abs(Math.cos(time * 4.5 + col.z * 0.35));
      const rx = Math.max(r * 0.28, r * spin);

      ctx.fillStyle = '#d97706';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, rx, r, 0, 0, Math.PI * 2);
      ctx.fill();

      const coinGrad = ctx.createRadialGradient(p.x - rx * 0.25, p.y - r * 0.25, r * 0.08, p.x, p.y, r);
      coinGrad.addColorStop(0, '#fef9c3');
      coinGrad.addColorStop(0.6, '#facc15');
      coinGrad.addColorStop(1, '#ca8a04');
      ctx.fillStyle = coinGrad;
      ctx.beginPath();
      ctx.ellipse(p.x - rx * 0.08, p.y - r * 0.05, rx * 0.78, r * 0.78, 0, 0, Math.PI * 2);
      ctx.fill();

      if (r > 7) {
        ctx.strokeStyle = '#92400e';
        ctx.lineWidth = Math.max(1, r * 0.1);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - r * 0.38);
        ctx.lineTo(p.x, p.y + r * 0.38);
        ctx.stroke();
      }
      return;
    }

    if (col.kind === 'mystery') {
      const r = clamp(0.68 * p.scale, 6, 38);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.sin(time * 3) * 0.15);
      ctx.shadowColor = '#f472b6';
      ctx.shadowBlur = 16;
      ctx.fillStyle = '#9333ea';
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = Math.max(2, r * 0.14);
      ctx.beginPath();
      ctx.roundRect(-r * 0.85, -r * 0.85, r * 1.7, r * 1.7, r * 0.25);
      ctx.fill();
      ctx.stroke();
      if (r > 10) {
        ctx.fillStyle = '#fef08a';
        ctx.font = `900 ${Math.round(r * 1.1)}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('?', 0, 1);
      }
      ctx.restore();
      return;
    }

    // Power-up halo + orbiting sparkle
    const r = clamp(0.65 * p.scale, 5, 36);
    const pulseR = r * (1.28 + Math.sin(time * 7 + col.z) * 0.12);
    const colors = {
      magnet: '#ef4444',
      jetpack: '#38bdf8',
      sneakers: '#4ade80',
      multiplier: '#a855f7',
    };
    const labels = {
      magnet: '🧲',
      jetpack: '🚀',
      sneakers: '👟',
      multiplier: '2x',
    };

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, pulseR, 0, Math.PI * 2);
    ctx.stroke();

    const orbAngle = time * 5 + col.z;
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(p.x + Math.cos(orbAngle) * pulseR, p.y + Math.sin(orbAngle) * pulseR * 0.6, Math.max(2, r * 0.16), 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.fillStyle = colors[col.kind] || '#22d3ee';
    ctx.shadowColor = colors[col.kind] || '#22d3ee';
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(1.5, r * 0.12);
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.stroke();

    if (r > 10) {
      ctx.fillStyle = '#ffffff';
      ctx.font = `900 ${Math.round(r * 0.95)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(labels[col.kind] || '★', p.x, p.y + 1);
    }
  }

  drawPlayer(player, skin, time, animScale = 1.0) {
    const ctx = this.ctx;
    const pal = skin.palette;

    // Ground/Roof shadow
    const shadowPos = this.project(player.x, player.groundY + 0.04, player.z);
    if (shadowPos) {
      const airScale = clamp(1 - (player.y - player.groundY) * 0.08, 0.35, 1);
      const sr = clamp(0.8 * shadowPos.scale * airScale, 4, 52);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
      ctx.beginPath();
      ctx.ellipse(shadowPos.x, shadowPos.y, sr, sr * 0.36, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    const base = this.project(player.x, player.y, player.z);
    if (!base) return;
    const s = base.scale;

    if (player.invulnTimer > 0 && Math.floor(time * 18) % 2 === 0) {
      ctx.globalAlpha = 0.5;
    }

    // Super mode glowing aura
    if (animScale > 1.2) {
      const auraP = this.project(player.x, player.y + 1.0, player.z);
      if (auraP) {
        const ar = clamp(1.3 * s * (1 + Math.sin(time * 10) * 0.1), 16, 96);
        const auraGrad = ctx.createRadialGradient(auraP.x, auraP.y, ar * 0.1, auraP.x, auraP.y, ar);
        auraGrad.addColorStop(0, 'rgba(34, 211, 238, 0.34)');
        auraGrad.addColorStop(0.6, 'rgba(244, 114, 182, 0.16)');
        auraGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = auraGrad;
        ctx.beginPath();
        ctx.arc(auraP.x, auraP.y, ar, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (player.magnetTimer > 0) {
      const auraCenter = this.project(player.x, player.y + 0.95, player.z);
      if (auraCenter) {
        const pulse = 1 + Math.sin(time * 9) * 0.14;
        const ar = clamp(1.18 * s * pulse, 12, 88);
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.58)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(auraCenter.x, auraCenter.y, ar, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    const isRolling = player.rollTimer > 0;
    const isAir = player.y > player.groundY + 0.15;
    const isJetpack = player.jetpackTimer > 0;
    const hasBoard = player.hoverboardTimer > 0;
    const hasSneakers = player.sneakersTimer > 0;

    const dashDur = player.laneSwitchDur || 0.22;
    const dashProgress = player.laneSwitchTimer > 0 ? Math.sin((player.laneSwitchTimer / dashDur) * Math.PI) : 0;
    const dashDir = player.laneSwitchDir || 0;
    const dashHop = !isAir && !isRolling ? dashProgress * 0.26 * animScale : 0;
    const lean = clamp((player.targetX - player.x) * 0.1 + dashDir * dashProgress * 0.34 * animScale + (player.jumpFlip ? Math.sin(player.jumpFlip) * 0.45 : 0), -0.65, 0.65);
    const sqY = player.squashY || 1;
    const sqX = 1 / Math.sqrt(sqY);
    const boardBob = hasBoard ? Math.sin(time * 9) * 0.08 : 0;

    if (hasBoard) {
      const bCenter = this.project(player.x, player.y + 0.12 + dashHop + boardBob, player.z);
      if (bCenter) {
        const bw = clamp(1.05 * s, 10, 74);
        const bh = clamp(0.26 * s, 3, 18);
        ctx.save();
        ctx.translate(bCenter.x, bCenter.y);
        ctx.rotate(lean);
        ctx.shadowColor = '#22d3ee';
        ctx.shadowBlur = 14;
        ctx.fillStyle = '#06b6d4';
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = Math.max(1.5, bh * 0.22);
        ctx.beginPath();
        ctx.roundRect(-bw, -bh * 0.5, bw * 2, bh, bh * 0.5);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    if (isRolling) {
      const pRoll = this.project(player.x, player.y + 0.48, player.z);
      if (pRoll) {
        const rr = clamp(0.56 * s, 7, 42);
        ctx.save();
        ctx.translate(pRoll.x, pRoll.y);
        ctx.rotate(player.rollSpin || time * 22);
        this.drawShadedSphere(0, 0, rr, pal.accent, pal.hoodie, pal.hoodieShade);
        // Curled knees & spinning motion arc
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
        ctx.lineWidth = Math.max(2.5, rr * 0.12);
        ctx.beginPath();
        ctx.arc(0, 0, rr * 0.78, 0.1, 2.5);
        ctx.stroke();
        ctx.fillStyle = pal.pants;
        ctx.beginPath();
        ctx.arc(-rr * 0.25, rr * 0.35, rr * 0.36, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = pal.shoes;
        ctx.beginPath();
        ctx.arc(rr * 0.5, -rr * 0.36, rr * 0.26, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.globalAlpha = 1;
      return;
    }

    const phase = player.runPhase || time * 18;
    const swing = isAir ? clamp(player.vy * 0.055, -0.65, 0.9) : Math.sin(phase);
    const bob = isAir || hasBoard ? 0 : Math.abs(Math.cos(phase)) * 0.16;
    const shoulderTwist = isAir ? 0 : Math.sin(phase) * 0.06;

    const hipY = player.y + (0.86 + bob) * sqY + dashHop + boardBob;
    const torsoTopY = hipY + 0.74 * sqY;
    const headY = torsoTopY + 0.38 * sqY;

    // Lateral motion-streak lines during lane dash
    if (dashProgress > 0.08) {
      const pMid = this.project(player.x, hipY + 0.25, player.z);
      if (pMid) {
        ctx.save();
        ctx.strokeStyle = hasBoard
          ? `rgba(34, 211, 238, ${dashProgress * 0.85})`
          : `rgba(255, 255, 255, ${dashProgress * 0.7})`;
        ctx.lineWidth = Math.max(2, clamp(0.06 * s, 2, 5));
        ctx.lineCap = 'round';
        for (const dyOff of [-0.35, 0, 0.35]) {
          const sy = pMid.y + dyOff * clamp(0.6 * s, 10, 40);
          const len = clamp(0.95 * s * dashProgress, 12, 68) * -dashDir;
          ctx.beginPath();
          ctx.moveTo(pMid.x, sy);
          ctx.lineTo(pMid.x + len, sy + 2);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    const drawLeg = (lx, idx) => {
      const legPhase = idx === 0 ? phase : phase + Math.PI;
      const airLift =
        player.vy > 2
          ? idx === 0
            ? 0.52
            : 0.15
          : player.vy < -2
          ? 0.08
          : idx === 0
          ? 0.36
          : 0.2;
      const stride = isAir ? (idx === 0 ? 0.55 : -0.35) : Math.sin(legPhase);
      const lift = isAir ? airLift : Math.max(0, Math.cos(legPhase)) * 0.34;

      const kneeX = player.x + lx * sqX + lean * 0.12;
      const kneeY = hipY - 0.36 * sqY + lift * 0.58;
      const kneeZ = player.z + stride * 0.24;

      const footX = player.x + lx * sqX + lean * 0.22 + dashDir * dashProgress * 0.28;
      const footY = player.y + dashHop + boardBob + (isJetpack ? 0.18 : 0.12 + lift);
      const footZ = player.z + stride * 0.12 - (isAir ? 0.15 : 0);

      const pHip = this.project(player.x + lx * 0.75, hipY, player.z);
      const pKnee = this.project(kneeX, kneeY, kneeZ);
      const pFoot = this.project(footX, footY, footZ);

      if (pHip && pKnee && pFoot) {
        const legW = clamp(0.26 * s, 3.5, 20);
        this.drawShadedLimb(pHip, pKnee, legW, pal.pants, '#0f172a', '#64748b');
        this.drawShadedLimb(pKnee, pFoot, legW * 0.86, pal.pants, '#0f172a', '#64748b');

        // Sculpted 3D sneaker (upper + heel tab + midsole)
        const sw = clamp((hasSneakers ? 0.31 : 0.22) * s, 3, 19);
        const sh = clamp((hasSneakers ? 0.19 : 0.14) * s, 2, 13);
        ctx.fillStyle = hasSneakers ? '#4ade80' : pal.shoes;
        ctx.beginPath();
        ctx.roundRect(pFoot.x - sw, pFoot.y - sh * 0.45, sw * 2, sh * 1.4, sh * 0.5);
        ctx.fill();
        ctx.fillStyle = hasSneakers ? '#fde047' : '#e2e8f0';
        ctx.fillRect(pFoot.x - sw * 0.92, pFoot.y + sh * 0.55, sw * 1.84, sh * 0.4);
        ctx.fillStyle = pal.accent;
        ctx.fillRect(pFoot.x - sw * 0.45, pFoot.y - sh * 0.2, sw * 0.9, sh * 0.32);
      }
    };

    const drawArm = (side) => {
      const armSwing = side * -swing * 0.42;
      const airArm = isAir ? clamp(0.45 + player.vy * 0.03, 0.15, 0.85) : 0;
      const shoulder = this.project(player.x + side * (0.44 * sqX + shoulderTwist), torsoTopY - 0.1, player.z);
      const elbow = this.project(
        player.x + side * 0.58 + dashDir * dashProgress * 0.14,
        hipY + 0.36 + (isAir ? airArm * 0.55 : armSwing * 0.45),
        player.z + armSwing * 0.08
      );
      const hand = this.project(
        player.x + side * 0.54 + dashDir * dashProgress * 0.2,
        hipY + 0.14 + (isAir ? airArm : armSwing),
        player.z + armSwing * 0.18
      );
      if (shoulder && elbow && hand) {
        const armW = clamp(0.2 * s, 2.5, 15);
        this.drawShadedLimb(shoulder, elbow, armW, pal.hoodie, pal.hoodieShade, pal.accent);
        this.drawShadedLimb(elbow, hand, armW * 0.85, pal.hoodie, pal.hoodieShade, pal.accent);

        const hr = clamp(0.115 * s, 2, 9);
        const handCol = skin.id === 'gold' ? pal.accent : pal.skin;
        this.drawShadedSphere(hand.x, hand.y, hr, '#ffffff', handCol, '#9a6b4c');
      }
    };

    // Draw far legs first, then torso, then near limbs
    const leftForward = Math.sin(phase) >= 0;
    if (leftForward) {
      drawLeg(0.22, 1);
      drawLeg(-0.22, 0);
    } else {
      drawLeg(-0.22, 0);
      drawLeg(0.22, 1);
    }

    if (isJetpack) {
      const jp = this.project(player.x, torsoTopY - 0.2, player.z - 0.22);
      if (jp) {
        const jw = clamp(0.6 * s, 6, 42);
        const jh = clamp(0.7 * s, 8, 50);
        const jGrad = ctx.createLinearGradient(jp.x - jw * 0.5, jp.y, jp.x + jw * 0.5, jp.y);
        jGrad.addColorStop(0, '#f8fafc');
        jGrad.addColorStop(0.5, '#cbd5e1');
        jGrad.addColorStop(1, '#64748b');
        ctx.fillStyle = jGrad;
        ctx.beginPath();
        ctx.roundRect(jp.x - jw * 0.5, jp.y - jh * 0.5, jw, jh, jw * 0.2);
        ctx.fill();
        for (const offset of [-0.26, 0.26]) {
          const flameH = clamp((0.65 + Math.random() * 0.55) * s, 8, 56);
          ctx.fillStyle = Math.random() > 0.4 ? '#fb923c' : '#fde047';
          ctx.beginPath();
          ctx.moveTo(jp.x + jw * offset - jw * 0.18, jp.y + jh * 0.5);
          ctx.lineTo(jp.x + jw * offset + jw * 0.18, jp.y + jh * 0.5);
          ctx.lineTo(jp.x + jw * offset, jp.y + jh * 0.5 + flameH);
          ctx.closePath();
          ctx.fill();
        }
      }
    }

    // 3D-shaded Torso + Backpack
    const pTorso = this.project(player.x, (hipY + torsoTopY) * 0.5, player.z);
    if (pTorso) {
      const tw = clamp(0.78 * s * sqX, 7, 62);
      const th = clamp(0.88 * s * sqY, 8, 68);
      ctx.save();
      ctx.translate(pTorso.x, pTorso.y);
      ctx.rotate(lean);

      if (skin.id === 'dino') {
        const tailWag = Math.sin(time * 12) * tw * 0.14;
        ctx.fillStyle = pal.hoodie;
        ctx.beginPath();
        ctx.moveTo(-tw * 0.16, th * 0.35);
        ctx.lineTo(tw * 0.16, th * 0.35);
        ctx.lineTo(tailWag, th * 0.92);
        ctx.closePath();
        ctx.fill();
      }

      // Shaded jacket volume
      const bodyGrad = ctx.createLinearGradient(-tw * 0.5, -th * 0.5, tw * 0.5, th * 0.5);
      bodyGrad.addColorStop(0, pal.hoodie);
      bodyGrad.addColorStop(0.55, pal.hoodie);
      bodyGrad.addColorStop(1, pal.hoodieShade);
      ctx.fillStyle = bodyGrad;
      ctx.strokeStyle = pal.hoodieShade;
      ctx.lineWidth = Math.max(1.5, tw * 0.08);
      ctx.beginPath();
      ctx.roundRect(-tw * 0.5, -th * 0.5, tw, th, tw * 0.28);
      ctx.fill();
      ctx.stroke();

      // Collar / hoodie resting on shoulders
      ctx.fillStyle = pal.hoodieShade;
      ctx.beginPath();
      ctx.ellipse(0, -th * 0.44, tw * 0.36, th * 0.12, 0, 0, Math.PI * 2);
      ctx.fill();

      if (skin.id === 'ninja') {
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = Math.max(2, tw * 0.16);
        ctx.beginPath();
        ctx.moveTo(-tw * 0.45, -th * 0.62);
        ctx.lineTo(tw * 0.42, th * 0.42);
        ctx.stroke();
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(-tw * 0.52, -th * 0.68, tw * 0.16, th * 0.14);
      } else if (skin.id === 'gold') {
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(0, -th * 0.05, tw * 0.22, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = pal.accent;
        ctx.beginPath();
        ctx.arc(0, -th * 0.05, tw * 0.13, 0, Math.PI * 2);
        ctx.fill();
      } else if (!isJetpack) {
        // 3D Backpack with straps & zipper
        const packGrad = ctx.createLinearGradient(-tw * 0.34, 0, tw * 0.34, 0);
        packGrad.addColorStop(0, pal.hoodieShade);
        packGrad.addColorStop(1, '#0f172a');
        ctx.fillStyle = packGrad;
        ctx.beginPath();
        ctx.roundRect(-tw * 0.34, -th * 0.3, tw * 0.68, th * 0.68, tw * 0.18);
        ctx.fill();
        ctx.fillStyle = pal.accent;
        ctx.fillRect(-tw * 0.24, -th * 0.06, tw * 0.48, th * 0.11);
      }

      if (skin.id === 'dino') {
        ctx.fillStyle = pal.accent;
        for (const sy of [-0.35, -0.05, 0.25]) {
          ctx.beginPath();
          ctx.moveTo(-tw * 0.1, th * sy);
          ctx.lineTo(tw * 0.1, th * sy);
          ctx.lineTo(0, th * (sy - 0.16));
          ctx.closePath();
          ctx.fill();
        }
      }

      ctx.restore();
    }

    drawArm(-1);
    drawArm(1);

    // 3D-Shaded Head + Ears + Hair + Cap/Gear
    const pHead = this.project(player.x, headY, player.z);
    if (pHead) {
      const hr = clamp(0.34 * s, 4, 26);

      if (skin.id === 'ninja' || skin.id === 'nova') {
        const wave1 = Math.sin(time * 18) * hr * 0.52 - dashDir * dashProgress * hr * 0.9;
        const wave2 = Math.cos(time * 14) * hr * 0.45 - dashDir * dashProgress * hr * 1.1;
        ctx.strokeStyle = skin.id === 'ninja' ? '#ef4444' : pal.accent;
        ctx.lineWidth = Math.max(2.5, hr * 0.38);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(pHead.x, pHead.y + hr * 0.65);
        ctx.bezierCurveTo(
          pHead.x + wave1,
          pHead.y + hr * 1.25,
          pHead.x + wave2,
          pHead.y + hr * 1.85,
          pHead.x - wave1 * 0.6,
          pHead.y + hr * 2.45
        );
        ctx.stroke();
      }

      // Ears
      ctx.fillStyle = pal.skin;
      ctx.beginPath();
      ctx.arc(pHead.x - hr * 0.96, pHead.y + hr * 0.06, hr * 0.24, 0, Math.PI * 2);
      ctx.arc(pHead.x + hr * 0.96, pHead.y + hr * 0.06, hr * 0.24, 0, Math.PI * 2);
      ctx.fill();

      // 3D shaded head sphere
      this.drawShadedSphere(pHead.x, pHead.y, hr, '#fff5eb', pal.skin, '#b07b58');

      // Back hair silhouette
      if (skin.id !== 'gold') {
        ctx.fillStyle = skin.id === 'nova' ? '#4c1d95' : '#292524';
        ctx.beginPath();
        ctx.arc(pHead.x, pHead.y + hr * 0.15, hr * 0.96, 0.15 * Math.PI, 0.85 * Math.PI);
        ctx.fill();
      }

      if (skin.id === 'nova') {
        ctx.strokeStyle = pal.cap;
        ctx.lineWidth = Math.max(2, hr * 0.25);
        ctx.beginPath();
        ctx.arc(pHead.x, pHead.y - hr * 0.1, hr * 1.08, Math.PI, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = pal.accent;
        ctx.beginPath();
        ctx.arc(pHead.x - hr * 1.05, pHead.y, hr * 0.38, 0, Math.PI * 2);
        ctx.arc(pHead.x + hr * 1.05, pHead.y, hr * 0.38, 0, Math.PI * 2);
        ctx.fill();
      } else if (skin.id === 'gold') {
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = Math.max(1.5, hr * 0.14);
        ctx.beginPath();
        ctx.moveTo(pHead.x, pHead.y - hr);
        ctx.lineTo(pHead.x, pHead.y - hr * 1.65);
        ctx.stroke();
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(pHead.x, pHead.y - hr * 1.7, hr * 0.22, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const capGrad = ctx.createLinearGradient(pHead.x - hr, pHead.y - hr, pHead.x + hr, pHead.y);
        capGrad.addColorStop(0, pal.cap);
        capGrad.addColorStop(1, pal.hoodieShade);
        ctx.fillStyle = capGrad;
        ctx.beginPath();
        ctx.arc(pHead.x, pHead.y - hr * 0.18, hr * 1.08, Math.PI, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(pHead.x - hr * 0.9, pHead.y - hr * 0.25, hr * 1.9, hr * 0.28);
      }
    }

    ctx.globalAlpha = 1;
  }

  drawGuardAndDog({ x, z, time }) {
    const ctx = this.ctx;
    const p = this.project(x, 0.95, z);
    if (!p) return;
    const s = p.scale;

    const gw = clamp(0.9 * s, 8, 64);
    const gh = clamp(1.14 * s, 10, 80);
    const phase = time * 16;
    const bob = Math.abs(Math.sin(phase)) * clamp(0.14 * s, 1, 10);

    // Volumetric flashlight cone
    const beamGrad = ctx.createLinearGradient(p.x + gw * 0.4, p.y, p.x + gw * 1.9, p.y);
    beamGrad.addColorStop(0, 'rgba(254, 240, 138, 0.35)');
    beamGrad.addColorStop(1, 'rgba(254, 240, 138, 0)');
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(p.x + gw * 0.45, p.y - bob);
    ctx.lineTo(p.x + gw * 1.7, p.y - gh * 0.95 - bob);
    ctx.lineTo(p.x + gw * 2.0, p.y + gh * 0.35 - bob);
    ctx.closePath();
    ctx.fill();

    // 3D shaded legs
    [-0.24, 0.24].forEach((lx, idx) => {
      const stride = Math.sin(phase + (idx === 0 ? 0 : Math.PI));
      const pHip = { x: p.x + lx * gw, y: p.y + gh * 0.38 - bob };
      const pFoot = { x: p.x + lx * gw * 1.1, y: p.y + gh * 0.94 + stride * gh * 0.14 };
      this.drawShadedLimb(pHip, pFoot, clamp(0.24 * s, 3, 18), '#1e293b', '#020617', '#475569');
    });

    // Guard 3D-shaded arms pumping
    [-1, 1].forEach((side) => {
      const aSwing = side * Math.sin(phase) * gh * 0.22;
      this.drawShadedLimb(
        { x: p.x + side * gw * 0.48, y: p.y - gh * 0.35 - bob },
        { x: p.x + side * gw * 0.62, y: p.y + gh * 0.08 - bob + aSwing },
        clamp(0.18 * s, 2.5, 14),
        '#1e3a8a',
        '#0f172a',
        '#3b82f6'
      );
    });

    // Guard 3D-shaded uniform & high-vis vest
    const uGrad = ctx.createLinearGradient(p.x - gw * 0.5, p.y, p.x + gw * 0.5, p.y);
    uGrad.addColorStop(0, '#2563eb');
    uGrad.addColorStop(0.5, '#1e3a8a');
    uGrad.addColorStop(1, '#0f172a');
    ctx.fillStyle = uGrad;
    ctx.beginPath();
    ctx.roundRect(p.x - gw * 0.5, p.y - gh * 0.5 - bob, gw, gh, gw * 0.22);
    ctx.fill();

    // High-vis vest + duty belt
    ctx.fillStyle = '#facc15';
    ctx.fillRect(p.x - gw * 0.46, p.y - gh * 0.22 - bob, gw * 0.92, gh * 0.28);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(p.x - gw * 0.48, p.y + gh * 0.25 - bob, gw * 0.96, gh * 0.14);

    // Head + police cap with badge
    const hr = clamp(0.34 * s, 3, 24);
    this.drawShadedSphere(p.x, p.y - gh * 0.6 - bob, hr, '#fff1e6', '#f4c7a1', '#a16c49');
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(p.x - hr * 1.05, p.y - gh * 0.6 - hr * 0.95 - bob, hr * 2.1, hr * 0.58);
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(p.x, p.y - gh * 0.6 - hr * 0.65 - bob, hr * 0.2, 0, Math.PI * 2);
    ctx.fill();

    // 3D-shaded 4-legged German Shepherd / Guard Dog
    const dogP = this.project(x + 1.08, 0.48, z + 0.35);
    if (dogP) {
      const ds = dogP.scale;
      const dw = clamp(0.6 * ds, 5, 38);
      const dh = clamp(0.42 * ds, 4, 28);
      const dbob = Math.abs(Math.cos(phase * 1.15)) * clamp(0.14 * ds, 1, 9);
      const dogPitch = Math.cos(phase * 1.15) * 0.14;
      const dx = dogP.x;
      const dy = dogP.y - dbob;

      for (const [idx, lx] of [-0.32, -0.14, 0.14, 0.32].entries()) {
        const gallopPhase = idx < 2 ? phase * 1.15 : phase * 1.15 + 1.1;
        const kick = Math.sin(gallopPhase + idx * 0.25) * dh * 0.35;
        this.drawShadedLimb(
          { x: dx + dw * lx, y: dy + dh * 0.32 },
          { x: dx + dw * lx + Math.cos(gallopPhase) * dw * 0.08, y: dy + dh * 0.96 + kick },
          Math.max(2, dw * 0.15),
          '#b45309',
          '#451a03',
          '#d97706'
        );
      }

      ctx.save();
      ctx.translate(dx, dy);
      ctx.rotate(dogPitch);

      // Wagging tail
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = Math.max(2, dw * 0.12);
      ctx.beginPath();
      ctx.moveTo(-dw * 0.45, 0);
      ctx.lineTo(-dw * 0.78, -dh * 0.48 + Math.sin(time * 26) * dh * 0.28);
      ctx.stroke();

      // Shaded body + dark saddle coat
      const dGrad = ctx.createLinearGradient(0, -dh * 0.45, 0, dh * 0.45);
      dGrad.addColorStop(0, '#451a03');
      dGrad.addColorStop(0.5, '#92400e');
      dGrad.addColorStop(1, '#d97706');
      ctx.fillStyle = dGrad;
      ctx.beginPath();
      ctx.roundRect(-dw * 0.5, -dh * 0.45, dw, dh, dw * 0.3);
      ctx.fill();

      // Pointed ears
      ctx.fillStyle = '#290f02';
      ctx.beginPath();
      ctx.moveTo(-dw * 0.38, -dh * 0.38);
      ctx.lineTo(-dw * 0.16, -dh * 0.38);
      ctx.lineTo(-dw * 0.28, -dh * 0.94);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(dw * 0.16, -dh * 0.38);
      ctx.lineTo(dw * 0.38, -dh * 0.38);
      ctx.lineTo(dw * 0.28, -dh * 0.94);
      ctx.closePath();
      ctx.fill();

      // Red collar & gold tag
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(-dw * 0.36, -dh * 0.08, dw * 0.72, dh * 0.18);
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(0, dh * 0.15, Math.max(1.5, dw * 0.09), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  drawGhostTrail(trail, skin) {
    const ctx = this.ctx;
    for (const g of trail) {
      const p = this.project(g.x, g.y + 0.95, g.z);
      if (!p) continue;
      const alpha = clamp((g.life / g.maxLife) * 0.38, 0, 0.4);
      const w = clamp(0.66 * p.scale, 6, 48);
      const h = clamp(1.4 * p.scale, 12, 95);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = skin.palette.accent;
      ctx.beginPath();
      ctx.roundRect(p.x - w * 0.5, p.y - h * 0.5, w, h, w * 0.4);
      ctx.fill();
      ctx.restore();
    }
  }

  drawRings(rings) {
    const ctx = this.ctx;
    for (const rg of rings) {
      const p = this.project(rg.x, rg.y, rg.z);
      if (!p) continue;
      const rx = clamp(rg.r * p.scale, 4, 140);
      const ry = rx * 0.38;
      ctx.save();
      ctx.globalAlpha = clamp(rg.life / rg.maxLife, 0, 1);
      ctx.strokeStyle = rg.color;
      ctx.lineWidth = Math.max(2, clamp(0.1 * p.scale, 2, 7));
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  drawParticles(particles) {
    const ctx = this.ctx;
    for (const pt of particles) {
      const p = this.project(pt.x, pt.y, pt.z);
      if (!p) continue;
      const r = clamp(pt.size * p.scale, 1.5, 14);
      ctx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawPopups(popups) {
    const ctx = this.ctx;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const pop of popups) {
      const p = this.project(pop.x, pop.y, pop.z);
      if (!p) continue;
      const alpha = clamp(pop.life / pop.maxLife, 0, 1);
      const fontSize = Math.round(clamp(pop.size * p.scale * 0.04, 14, 28));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `900 ${fontSize}px 'Trebuchet MS', system-ui, sans-serif`;
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.75)';
      ctx.lineWidth = 4;
      ctx.strokeText(pop.text, p.x, p.y);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, p.x, p.y);
      ctx.restore();
    }
  }

  drawSpeedLines(time, speed, isJetpack, hasBoard, isSuper = false) {
    const ctx = this.ctx;
    const count = isSuper ? 20 : isJetpack ? 16 : 10;
    const alpha = isSuper ? 0.32 : isJetpack ? 0.3 : clamp((speed - 32) / 36, 0.08, 0.24);
    ctx.strokeStyle = isJetpack
      ? `rgba(56, 189, 248, ${alpha})`
      : hasBoard
      ? `rgba(34, 211, 238, ${alpha})`
      : isSuper
      ? `rgba(250, 204, 21, ${alpha})`
      : `rgba(255, 255, 255, ${alpha})`;
    ctx.lineWidth = 2;

    const cx = this.width * 0.5;
    const cy = this.height * 0.45;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + time * 0.6;
      const inner = Math.min(this.width, this.height) * 0.35;
      const outer = Math.max(this.width, this.height) * 0.72;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
      ctx.lineTo(cx + Math.cos(angle) * outer, cy + Math.sin(angle) * outer);
      ctx.stroke();
    }
  }
}
