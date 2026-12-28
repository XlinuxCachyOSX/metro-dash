import { LANE_WIDTH } from './renderer3d.js';

const TRAIN_PALETTES = [
  { front: '#eab308', side: '#ca8a04', top: '#fef08a', stripe: '#1e3a8a' },
  { front: '#ef4444', side: '#b91c1c', top: '#fecaca', stripe: '#f8fafc' },
  { front: '#06b6d4', side: '#0e7490', top: '#a5f3fc', stripe: '#0f172a' },
  { front: '#22c55e', side: '#15803d', top: '#bbf7d0', stripe: '#fef08a' },
];

const BUILDING_COLORS = [
  { front: '#334155', side: '#1e293b', roof: '#475569', trim: '#64748b' },
  { front: '#475569', side: '#334155', roof: '#64748b', trim: '#94a3b8' },
  { front: '#3f3f46', side: '#27272a', roof: '#52525b', trim: '#71717a' },
  { front: '#44403c', side: '#292524', roof: '#57534e', trim: '#78716c' },
  { front: '#1e3a5f', side: '#0f2540', roof: '#2c5282', trim: '#4a7ab0' },
  { front: '#4c2c2a', side: '#2e1817', roof: '#6b3e3b', trim: '#8c534f' },
];

const BILLBOARD_ACCENTS = ['#22d3ee', '#f472b6', '#facc15', '#4ade80', '#a855f7'];
const POWERUPS = ['magnet', 'jetpack', 'sneakers', 'multiplier'];

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function shuffledLanes() {
  const arr = [-1, 0, 1];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export class WorldGenerator {
  constructor() {
    this.reset();
  }

  reset() {
    this.obstacles = [];
    this.collectibles = [];
    this.buildings = [];
    this.nextChunkZ = 34;
    this.nextBuildingZ = -10;
    this.chunkCount = 0;
    this.ensureAhead(0);
  }

  ensureAhead(playerZ) {
    while (this.nextBuildingZ < playerZ + 170) {
      this.spawnBuildingPair(this.nextBuildingZ);
      this.nextBuildingZ += 12 + Math.random() * 6;
    }

    while (this.nextChunkZ < playerZ + 165) {
      this.spawnNextChunk();
    }

    // Prune passed entities far behind camera
    const cutoff = playerZ - 24;
    this.obstacles = this.obstacles.filter((o) => o.z1 > cutoff);
    this.collectibles = this.collectibles.filter((c) => !c.collected && c.z > cutoff);
    this.buildings = this.buildings.filter((b) => b.z1 > cutoff);
  }

  spawnBuildingPair(z) {
    const depth = 10 + Math.random() * 6;
    for (const side of [-1, 1]) {
      const c = pick(BUILDING_COLORS);
      const h = 9 + Math.random() * 20;
      const dist = 7.4 + Math.random() * 1.4;
      const w = 5.0 + Math.random() * 4.0;
      this.buildings.push({
        x0: side < 0 ? -(dist + w) : dist,
        x1: side < 0 ? -dist : dist + w,
        z0: z,
        z1: z + depth,
        h,
        floors: Math.max(2, Math.floor(h / 3.4)),
        frontColor: c.front,
        sideColor: c.side,
        roofColor: c.roof,
        trimColor: c.trim,
        hasBillboard: Math.random() < 0.3,
        hasAwning: Math.random() < 0.55,
        hasRoofTank: Math.random() < 0.4,
        hasTree: Math.random() < 0.45,
        accentColor: pick(BILLBOARD_ACCENTS),
      });
    }
  }

  spawnCoinLine(lane, zStart, count, spacing = 2.4, y = 0.75) {
    const x = lane * LANE_WIDTH;
    for (let i = 0; i < count; i++) {
      this.collectibles.push({
        kind: 'coin',
        x,
        y,
        z: zStart + i * spacing,
        collected: false,
      });
    }
  }

  spawnCoinArc(lane, zCenter, count = 5, peakY = 2.6) {
    const x = lane * LANE_WIDTH;
    const span = 7.5;
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const z = zCenter - span * 0.5 + t * span;
      const y = 0.8 + Math.sin(t * Math.PI) * (peakY - 0.8);
      this.collectibles.push({
        kind: 'coin',
        x,
        y,
        z,
        collected: false,
      });
    }
  }

  maybeSpawnPowerup(lane, z, y = 0.95, chance = 0.34) {
    if (Math.random() > chance) return false;
    const kind = Math.random() < 0.18 ? 'mystery' : pick(POWERUPS);
    this.collectibles.push({
      kind,
      x: lane * LANE_WIDTH,
      y,
      z,
      collected: false,
    });
    return true;
  }

  spawnJetpackCoins(fromZ, toZ) {
    let lane = 0;
    for (let z = fromZ; z < toZ; z += 2.3) {
      if (Math.random() < 0.14) {
        lane = Math.max(-1, Math.min(1, lane + (Math.random() < 0.5 ? -1 : 1)));
      }
      this.collectibles.push({
        kind: 'coin',
        x: lane * LANE_WIDTH,
        y: 9.7,
        z,
        collected: false,
      });
    }
  }

  spawnTrain(lane, z0, length = 16, moving = false) {
    const palette = pick(TRAIN_PALETTES);
    this.obstacles.push({
      kind: moving ? 'moving_train' : 'train',
      lane,
      halfW: 1.24,
      y0: 0,
      y1: 3.3,
      z0,
      z1: z0 + length,
      speed: moving ? 16 : 0,
      landable: true,
      palette,
    });
  }

  spawnFlatcar(lane, z0, length = 11) {
    this.obstacles.push({
      kind: 'flatcar',
      lane,
      halfW: 1.22,
      y0: 0,
      y1: 1.45,
      z0,
      z1: z0 + length,
      landable: true,
    });
  }

  spawnCrate(lane, z0, length = 3.2, height = 1.6) {
    this.obstacles.push({
      kind: 'crate',
      lane,
      halfW: 1.18,
      y0: 0,
      y1: height,
      z0,
      z1: z0 + length,
      landable: true,
    });
  }

  spawnNextChunk() {
    const z = this.nextChunkZ;
    this.chunkCount++;
    const lanes = shuffledLanes();

    // Early warmup chunks include jumpable crates & flatcars too
    const patternPool =
      this.chunkCount <= 2
        ? ['low_hurdles', 'parkour_crates', 'high_and_low']
        : [
            'low_hurdles',
            'high_and_low',
            'ramp_train_express',
            'parkour_crates',
            'flatcar_express',
            'train_canyon',
            'slalom_barriers',
            'coin_bonanza',
          ];

    const pattern = pick(patternPool);
    let len = 30;

    if (pattern === 'low_hurdles') {
      len = 28;
      this.obstacles.push({
        kind: 'low_barrier',
        lane: lanes[0],
        halfW: 1.22,
        y0: 0,
        y1: 1.32,
        z0: z + 6,
        z1: z + 6.9,
      });
      this.spawnCoinArc(lanes[0], z + 6.45, 5, 2.75);

      this.obstacles.push({
        kind: 'low_barrier',
        lane: lanes[1],
        halfW: 1.22,
        y0: 0,
        y1: 1.32,
        z0: z + 17,
        z1: z + 17.9,
      });
      this.spawnCoinLine(lanes[2], z + 4, 7, 2.6, 0.75);
      this.maybeSpawnPowerup(lanes[1], z + 7, 0.95, 0.25);
    } else if (pattern === 'high_and_low') {
      len = 30;
      this.obstacles.push({
        kind: 'high_barrier',
        lane: lanes[0],
        halfW: 1.28,
        y0: 1.48,
        y1: 3.1,
        z0: z + 8,
        z1: z + 8.8,
      });
      this.spawnCoinLine(lanes[0], z + 5, 4, 2.2, 0.65);

      this.obstacles.push({
        kind: 'low_barrier',
        lane: lanes[1],
        halfW: 1.22,
        y0: 0,
        y1: 1.32,
        z0: z + 14,
        z1: z + 14.9,
      });
      this.spawnCoinArc(lanes[1], z + 14.45, 5, 2.8);

      this.obstacles.push({
        kind: 'double_barrier',
        lane: lanes[2],
        halfW: 1.22,
        y0: 0,
        y1: 2.2,
        z0: z + 21,
        z1: z + 22,
        landable: true,
      });
      this.maybeSpawnPowerup(lanes[2], z + 10, 0.95, 0.35);
    } else if (pattern === 'parkour_crates') {
      len = 42;
      // Stepped crates in lane 0 leading up onto a train roof!
      this.spawnCrate(lanes[0], z + 5, 4.2, 1.55);
      this.spawnCrate(lanes[0], z + 11.5, 4.2, 2.75);
      this.spawnTrain(lanes[0], z + 18, 16, false);

      this.spawnCoinLine(lanes[0], z + 6, 2, 2.0, 2.25);
      this.spawnCoinLine(lanes[0], z + 12.5, 2, 2.0, 3.45);
      this.spawnCoinLine(lanes[0], z + 19.5, 5, 2.6, 4.05);

      // Jumpable crate + powerup in lane 1
      this.spawnCrate(lanes[1], z + 14, 3.6, 1.6);
      this.maybeSpawnPowerup(lanes[1], z + 15.8, 2.35, 0.55);

      // Open lane 2 with a low barrier
      this.spawnCoinLine(lanes[2], z + 5, 5, 2.5, 0.75);
      this.obstacles.push({
        kind: 'low_barrier',
        lane: lanes[2],
        halfW: 1.22,
        y0: 0,
        y1: 1.32,
        z0: z + 24,
        z1: z + 24.9,
      });
    } else if (pattern === 'flatcar_express') {
      len = 44;
      // Jumpable maintenance flatcar leading straight to a train roof!
      this.spawnFlatcar(lanes[0], z + 5, 11);
      this.spawnTrain(lanes[0], z + 18.5, 16, false);
      this.spawnCoinLine(lanes[0], z + 6.5, 4, 2.4, 2.15);
      this.spawnCoinLine(lanes[0], z + 20, 5, 2.6, 4.05);

      // Another flatcar on lane 2
      this.spawnFlatcar(lanes[2], z + 22, 11);
      this.spawnCoinLine(lanes[2], z + 23.5, 4, 2.4, 2.15);
      this.maybeSpawnPowerup(lanes[2], z + 27.5, 2.2, 0.5);

      // Moving train in middle lane
      if (this.chunkCount > 3) {
        this.spawnTrain(lanes[1], z + 20, 15, true);
      } else {
        this.spawnCoinLine(lanes[1], z + 6, 6, 2.5, 0.75);
      }
    } else if (pattern === 'ramp_train_express') {
      len = 46;
      const rampLane = lanes[0];
      const trainLane = lanes[1];
      const openLane = lanes[2];

      // Ramp leading onto two chained train cars
      this.obstacles.push({
        kind: 'ramp',
        lane: rampLane,
        halfW: 1.24,
        y0: 0,
        y1: 3.3,
        z0: z + 4,
        z1: z + 12.5,
      });
      this.spawnTrain(rampLane, z + 12.5, 16, false);
      this.spawnTrain(rampLane, z + 29.8, 13, false);

      // Coins up the ramp and along the roofs!
      for (let i = 0; i < 4; i++) {
        const t = (i + 0.5) / 4;
        this.collectibles.push({
          kind: 'coin',
          x: rampLane * LANE_WIDTH,
          y: 0.7 + t * 3.3,
          z: z + 4 + t * 8.5,
          collected: false,
        });
      }
      this.spawnCoinLine(rampLane, z + 14, 10, 2.6, 4.05);
      this.maybeSpawnPowerup(rampLane, z + 38, 4.2, 0.55);

      // Neighboring train (maybe moving!)
      const isMoving = this.chunkCount > 3 && Math.random() < 0.55;
      this.spawnTrain(trainLane, z + (isMoving ? 24 : 10), 17, isMoving);

      // Open lane with one barrier late in the chunk
      this.spawnCoinLine(openLane, z + 6, 5, 2.5, 0.75);
      this.obstacles.push({
        kind: Math.random() < 0.5 ? 'low_barrier' : 'high_barrier',
        lane: openLane,
        halfW: 1.22,
        y0: 0,
        y1: 1.32,
        z0: z + 25,
        z1: z + 25.9,
      });
      if (this.obstacles[this.obstacles.length - 1].kind === 'high_barrier') {
        this.obstacles[this.obstacles.length - 1].y0 = 1.48;
        this.obstacles[this.obstacles.length - 1].y1 = 3.1;
      }
    } else if (pattern === 'train_canyon') {
      len = 42;
      this.spawnTrain(lanes[0], z + 7, 17, false);
      this.spawnTrain(lanes[1], z + 20, 18, true);

      // Open lane gets coins and one clearable obstacle
      this.spawnCoinLine(lanes[2], z + 5, 6, 2.4, 0.75);
      this.obstacles.push({
        kind: 'high_barrier',
        lane: lanes[2],
        halfW: 1.28,
        y0: 1.48,
        y1: 3.1,
        z0: z + 24,
        z1: z + 24.8,
      });
      this.maybeSpawnPowerup(lanes[2], z + 32, 0.95, 0.42);
    } else if (pattern === 'slalom_barriers') {
      len = 34;
      this.obstacles.push({
        kind: 'double_barrier',
        lane: -1,
        halfW: 1.22,
        y0: 0,
        y1: 2.2,
        z0: z + 6,
        z1: z + 7,
        landable: true,
      });
      this.obstacles.push({
        kind: 'double_barrier',
        lane: 0,
        halfW: 1.22,
        y0: 0,
        y1: 2.2,
        z0: z + 15,
        z1: z + 16,
        landable: true,
      });
      this.obstacles.push({
        kind: 'double_barrier',
        lane: 1,
        halfW: 1.22,
        y0: 0,
        y1: 2.2,
        z0: z + 24,
        z1: z + 25,
        landable: true,
      });
      this.spawnCoinLine(1, z + 5, 3, 2.2, 0.75);
      this.spawnCoinLine(-1, z + 14, 3, 2.2, 0.75);
      this.spawnCoinLine(0, z + 23, 3, 2.2, 0.75);
      this.maybeSpawnPowerup(0, z + 10, 0.95, 0.35);
    } else {
      // coin_bonanza
      len = 28;
      this.spawnCoinLine(lanes[0], z + 4, 6, 2.4, 0.75);
      this.spawnCoinLine(lanes[1], z + 12, 5, 2.4, 0.75);
      this.maybeSpawnPowerup(lanes[2], z + 14, 1.0, 0.55);
      if (this.chunkCount > 2 && Math.random() < 0.45) {
        this.collectibles.push({
          kind: 'mystery',
          x: lanes[0] * LANE_WIDTH,
          y: 1.0,
          z: z + 21,
          collected: false,
        });
      }
    }

    this.nextChunkZ = z + len;
  }
}
