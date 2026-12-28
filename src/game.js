import { BIOMES, LANE_WIDTH, Renderer3D } from './renderer3d.js';
import { WorldGenerator } from './world.js';
import { SKINS, getUpgradeDuration } from './storage.js';

const ANIM_PRESETS = {
  fast: {
    laneLerp: 28,
    dashDur: 0.13,
    jumpSquash: 1.12,
    landSquash: 0.88,
    squashRecover: 24,
    bankMax: 0.015,
    dustChance: 0.08,
    burstMult: 0.6,
  },
  smooth: {
    laneLerp: 16,
    dashDur: 0.22,
    jumpSquash: 1.24,
    landSquash: 0.74,
    squashRecover: 14,
    bankMax: 0.04,
    dustChance: 0.25,
    burstMult: 1.0,
  },
  super: {
    laneLerp: 14,
    dashDur: 0.28,
    jumpSquash: 1.38,
    landSquash: 0.62,
    squashRecover: 11,
    bankMax: 0.072,
    dustChance: 0.55,
    burstMult: 1.7,
  },
};

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export class MetroDashGame {
  constructor(canvas, sound, save, callbacks) {
    this.renderer = new Renderer3D(canvas);
    this.world = new WorldGenerator();
    this.sound = sound;
    this.save = save;
    this.cb = callbacks;

    this.mode = 'menu'; // 'menu' | 'playing' | 'paused' | 'gameover'
    this.time = 0;
    this.rafId = null;
    this.lastFrame = 0;

    this.particles = [];
    this.popups = [];
    this.resetRunState();
    this.bindResize();
  }

  bindResize() {
    window.addEventListener('resize', () => this.renderer.resize());
  }

  resetRunState() {
    this.world.reset();
    this.particles = [];
    this.popups = [];
    this.rings = [];
    this.ghostTrail = [];
    this.speed = this.isExtreme() ? 28 : 22;
    this.score = 0;
    this.runCoins = 0;
    this.distance = 0;
    this.shake = 0;
    this.guardProximity = 1.0;
    this.lastBiomeIdx = 0;
    this.passedBest = this.save.bestScore <= 0;

    this.player = {
      lane: 0,
      prevLane: 0,
      x: 0,
      targetX: 0,
      y: 0,
      vy: 0,
      z: 0,
      groundY: 0,
      rollTimer: 0,
      invulnTimer: 0,
      magnetTimer: 0,
      jetpackTimer: 0,
      sneakersTimer: 0,
      multiplierTimer: 0,
      hoverboardTimer: 0,
      jumpBuffered: 0,
      rollBuffered: 0,
      coyoteTimer: 0,
      laneSwitchTimer: 0,
      laneSwitchDir: 0,
      squashY: 1,
      rollSpin: 0,
      runPhase: 0,
      camBank: 0,
    };
  }

  startLoop() {
    this.lastFrame = performance.now();
    const tick = (now) => {
      const rawDt = (now - this.lastFrame) / 1000;
      this.lastFrame = now;
      const dt = Math.min(rawDt, 0.05);
      this.update(dt);
      this.draw();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  startNewRun() {
    this.resetRunState();
    this.mode = 'playing';
    this.sound.startGroove();
    this.cb.onHudUpdate(this.getHudSnapshot());
  }

  pause() {
    if (this.mode !== 'playing') return;
    this.mode = 'paused';
    this.sound.stopGroove();
    this.cb.onPause(this.getHudSnapshot());
  }

  resume() {
    if (this.mode !== 'paused') return;
    this.mode = 'playing';
    this.lastFrame = performance.now();
    this.sound.startGroove();
    this.cb.onResume();
  }

  toMenu() {
    this.mode = 'menu';
    this.sound.stopGroove();
    this.resetRunState();
  }

  isExtreme() {
    return this.save.difficulty === 'extreme';
  }

  getAnimPreset() {
    return ANIM_PRESETS[this.save.animMode] || ANIM_PRESETS.smooth;
  }

  switchLane(dir) {
    if (this.mode !== 'playing') return;
    const next = clamp(this.player.lane + dir, -1, 1);
    if (next === this.player.lane) return;

    // Check if swerving last-second away from a close obstacle in the old lane!
    const oldLane = this.player.lane;
    const nearMiss = this.world.obstacles.some(
      (o) =>
        o.lane === oldLane &&
        !o.nearMissAwarded &&
        o.z0 > this.player.z &&
        o.z0 < this.player.z + 4.8 &&
        this.player.y < o.y1
    );

    if (nearMiss && this.player.jetpackTimer <= 0) {
      for (const o of this.world.obstacles) {
        if (o.lane === oldLane && o.z0 > this.player.z && o.z0 < this.player.z + 4.8) {
          o.nearMissAwarded = true;
        }
      }
      const bonus = 50 * this.getActiveMultiplier();
      this.score += bonus;
      this.sound.playNearMiss();
      this.spawnPopup(`CLOSE CALL +${bonus}`, this.player.x, this.player.y + 2.2, this.player.z + 2, '#38bdf8');
    } else {
      this.sound.playLaneSwitch();
    }

    const anim = this.getAnimPreset();
    this.player.prevLane = oldLane;
    this.player.lane = next;
    this.player.targetX = next * LANE_WIDTH;
    this.player.laneSwitchTimer = anim.dashDur;
    this.player.laneSwitchDur = anim.dashDur;
    this.player.laneSwitchDir = dir;
    if (this.save.animMode === 'super') {
      this.spawnRing(this.player.x, this.player.y + 0.6, this.player.z, '#22d3ee', 1.6);
      this.spawnBurst(this.player.x, this.player.y + 0.5, this.player.z, '#38bdf8', 8);
    } else if (this.player.y <= this.player.groundY + 0.2) {
      this.spawnBurst(this.player.x, this.player.y + 0.1, this.player.z, '#cbd5e1', 5);
    }
  }

  jump() {
    if (this.mode !== 'playing') return;
    if (this.player.jetpackTimer > 0) return;

    const onGround = this.player.y <= this.player.groundY + 0.16;
    if (onGround || this.player.coyoteTimer > 0) {
      this.executeJump();
    } else {
      this.player.jumpBuffered = 0.18;
      this.player.rollBuffered = 0;
    }
  }

  executeJump() {
    const superJump = this.player.sneakersTimer > 0;
    this.player.vy = superJump ? 18.8 : 14.5;
    this.player.rollTimer = 0;
    this.player.jumpBuffered = 0;
    this.player.coyoteTimer = 0;
    this.player.squashY = this.getAnimPreset().jumpSquash;
    this.sound.playJump(superJump);
    this.spawnBurst(this.player.x, this.player.y + 0.1, this.player.z, '#e2e8f0', 6);
    if (this.save.animMode === 'super') {
      this.spawnRing(this.player.x, this.player.y + 0.1, this.player.z, '#facc15', 1.9);
      this.player.jumpFlip = 0.01;
    }
    this.cb.onMissionEvent('jumps', 1);
  }

  roll() {
    if (this.mode !== 'playing') return;
    if (this.player.jetpackTimer > 0) return;

    if (this.player.y > this.player.groundY + 0.15) {
      this.player.vy = Math.min(this.player.vy, -26);
      this.player.rollBuffered = 0.35;
    } else {
      this.executeRoll();
    }
  }

  executeRoll() {
    this.player.rollTimer = 0.68;
    this.player.rollBuffered = 0;
    this.player.rollSpin = 0;
    this.player.squashY = 0.78;
    this.sound.playRoll();
    this.cb.onMissionEvent('rolls', 1);
  }

  activateHoverboard() {
    if (this.mode !== 'playing') return;
    if (this.player.hoverboardTimer > 0 || this.save.hoverboards <= 0) return;

    this.save.hoverboards -= 1;
    this.player.hoverboardTimer = 28;
    this.sound.playBoardOn();
    this.spawnBurst(this.player.x, this.player.y + 0.4, this.player.z, '#22d3ee', 16);
    this.spawnPopup('HOVERBOARD!', this.player.x, this.player.y + 2.3, this.player.z + 1.5, '#22d3ee');
    this.cb.onMissionEvent('boards', 1);
    this.cb.onSaveDirty();
    this.cb.onHudUpdate(this.getHudSnapshot());
  }

  spawnRing(x, y, z, color = '#22d3ee', maxR = 1.8) {
    this.rings.push({
      x,
      y,
      z,
      color,
      r: 0.25,
      maxR,
      life: 0.36,
      maxLife: 0.36,
    });
  }

  spawnPopup(text, x, y, z, color = '#fde047') {
    this.popups.push({
      text,
      x,
      y,
      z,
      color,
      size: 15,
      life: 0.9,
      maxLife: 0.9,
    });
  }

  spawnBurst(x, y, z, color, count = 10) {
    const total = Math.max(2, Math.round(count * this.getAnimPreset().burstMult));
    for (let i = 0; i < total; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 0.6,
        y: y + Math.random() * 0.5,
        z: z + (Math.random() - 0.5) * 0.6,
        vx: (Math.random() - 0.5) * 6,
        vy: 1.5 + Math.random() * 5,
        vz: (Math.random() - 0.5) * 4,
        size: 0.12 + Math.random() * 0.12,
        color,
        life: 0.45 + Math.random() * 0.25,
        maxLife: 0.7,
      });
    }
  }

  computeGroundY(x, z, currY) {
    let ground = 0;
    for (const obs of this.world.obstacles) {
      const laneX = obs.lane * LANE_WIDTH;
      if (Math.abs(x - laneX) > obs.halfW + 0.36) continue;
      if (z + 0.28 < obs.z0 || z - 0.28 > obs.z1) continue;

      if (obs.kind === 'ramp') {
        const t = clamp((z - obs.z0) / (obs.z1 - obs.z0), 0, 1);
        const rampY = t * obs.y1;
        if (currY >= rampY - 0.75) {
          ground = Math.max(ground, rampY);
        }
      } else if (obs.landable || obs.kind === 'train' || obs.kind === 'moving_train') {
        if (currY >= obs.y1 - 0.62) {
          ground = Math.max(ground, obs.y1);
        }
      }
    }
    return ground;
  }

  update(dt) {
    this.time += dt;

    if (this.mode === 'menu') {
      this.player.z += 12 * dt;
      this.world.ensureAhead(this.player.z);
      return;
    }

    if (this.mode !== 'playing') return;

    const p = this.player;
    this.shake = Math.max(0, this.shake - dt * 2.5);

    const extreme = this.isExtreme();
    const maxSpeed = extreme ? 56 : 44;
    const baseSpeed = extreme ? 28 : 22;
    const ramp = extreme ? 0.015 : 0.0095;
    this.speed = Math.min(maxSpeed, baseSpeed + this.distance * ramp);
    const activeSpeed = p.jetpackTimer > 0 ? this.speed * 1.45 : this.speed;

    const prevZ = p.z;
    const dz = activeSpeed * dt;
    p.z += dz;
    this.distance += dz;

    // Biome milestone check every 450m
    const biomeIdx = Math.floor(this.distance / 450) % BIOMES.length;
    if (biomeIdx !== this.lastBiomeIdx) {
      this.lastBiomeIdx = biomeIdx;
      this.cb.onMilestone(`${Math.floor(this.distance)}m — ${BIOMES[biomeIdx].name}!`);
    }

    for (const obs of this.world.obstacles) {
      if (obs.kind === 'moving_train' && obs.z0 < p.z + 115) {
        const trainSpd = extreme ? obs.speed * 1.35 : obs.speed;
        obs.z0 -= trainSpd * dt;
        obs.z1 -= trainSpd * dt;
      }
    }

    this.world.ensureAhead(p.z);

    const anim = this.getAnimPreset();
    // Snappier lateral smoothing, speed-linked run cycle, camera banking & squash recovery
    p.x += (p.targetX - p.x) * Math.min(1, dt * anim.laneLerp);
    p.squashY += (1 - p.squashY) * Math.min(1, dt * anim.squashRecover);
    p.runPhase += activeSpeed * 0.72 * dt;
    const targetBank = clamp((p.targetX - p.x) * (anim.bankMax / 3.2), -anim.bankMax, anim.bankMax);
    p.camBank += (targetBank - p.camBank) * Math.min(1, dt * 12);
    if (p.rollTimer > 0) p.rollSpin += dt * 18;
    if (p.jumpFlip > 0) {
      p.jumpFlip += dt * 10.5;
      if (p.jumpFlip >= Math.PI * 2) p.jumpFlip = 0;
    }

    // Super mode: neon afterimage ghost trail & extra sparks
    if (this.save.animMode === 'super') {
      this.ghostTrail.push({ x: p.x, y: p.y, z: p.z, life: 0.26, maxLife: 0.26 });
      if (this.ghostTrail.length > 12) this.ghostTrail.shift();
      if (Math.random() < 0.7) {
        const sparkColors = ['#22d3ee', '#f472b6', '#fde047', '#4ade80'];
        this.particles.push({
          x: p.x + (Math.random() - 0.5) * 0.7,
          y: p.y + 0.2 + Math.random() * 1.1,
          z: p.z - 0.3,
          vx: (Math.random() - 0.5) * 2.5,
          vy: 0.8 + Math.random() * 2.2,
          vz: -3.5,
          size: 0.12,
          color: sparkColors[(Math.random() * sparkColors.length) | 0],
          life: 0.32,
          maxLife: 0.32,
        });
      }
    } else if (this.ghostTrail.length > 0) {
      this.ghostTrail.length = 0;
    }

    // Subtle running footstep dust puffs on ground
    if (p.y <= p.groundY + 0.1 && p.rollTimer <= 0 && p.jetpackTimer <= 0 && Math.random() < anim.dustChance) {
      this.particles.push({
        x: p.x + (Math.random() - 0.5) * 0.35,
        y: p.y + 0.06,
        z: p.z - 0.25,
        vx: (Math.random() - 0.5) * 0.8,
        vy: 0.4 + Math.random() * 0.7,
        vz: -2.2,
        size: 0.08,
        color: 'rgba(203, 213, 225, 0.75)',
        life: 0.22,
        maxLife: 0.22,
      });
    }

    // Timers
    if (p.rollTimer > 0) p.rollTimer = Math.max(0, p.rollTimer - dt);
    if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    if (p.magnetTimer > 0) p.magnetTimer = Math.max(0, p.magnetTimer - dt);
    if (p.sneakersTimer > 0) p.sneakersTimer = Math.max(0, p.sneakersTimer - dt);
    if (p.multiplierTimer > 0) p.multiplierTimer = Math.max(0, p.multiplierTimer - dt);
    if (p.hoverboardTimer > 0) p.hoverboardTimer = Math.max(0, p.hoverboardTimer - dt);
    if (p.jumpBuffered > 0) p.jumpBuffered = Math.max(0, p.jumpBuffered - dt);
    if (p.rollBuffered > 0) p.rollBuffered = Math.max(0, p.rollBuffered - dt);
    if (p.coyoteTimer > 0) p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
    if (p.laneSwitchTimer > 0) p.laneSwitchTimer = Math.max(0, p.laneSwitchTimer - dt);

    // Trail particles when Hoverboard is active
    if (p.hoverboardTimer > 0 && Math.random() < 0.55) {
      this.particles.push({
        x: p.x + (Math.random() - 0.5) * 0.4,
        y: p.y + 0.14,
        z: p.z - 0.4,
        vx: (Math.random() - 0.5) * 1.2,
        vy: 0.4 + Math.random() * 0.8,
        vz: -3,
        size: 0.11,
        color: '#22d3ee',
        life: 0.25,
        maxLife: 0.25,
      });
    }

    this.guardProximity = Math.max(0, this.guardProximity - dt * 0.14);

    if (p.jetpackTimer > 0) {
      p.jetpackTimer = Math.max(0, p.jetpackTimer - dt);
      p.y += (9.5 - p.y) * Math.min(1, dt * 7);
      p.vy = 0;
      p.groundY = this.computeGroundY(p.x, p.z, p.y);
      if (Math.random() < 0.7) {
        this.particles.push({
          x: p.x + (Math.random() - 0.5) * 0.3,
          y: p.y + 0.7,
          z: p.z - 0.35,
          vx: (Math.random() - 0.5) * 1.4,
          vy: -2.5 - Math.random() * 2,
          vz: -4,
          size: 0.14,
          color: Math.random() > 0.4 ? '#fb923c' : '#fde047',
          life: 0.25,
          maxLife: 0.25,
        });
      }
      if (p.jetpackTimer === 0) {
        p.invulnTimer = 1.2;
      }
    } else {
      const wasInAir = p.y > p.groundY + 0.25;
      const gravity = 40;
      p.vy -= gravity * dt;
      p.y += p.vy * dt;
      p.groundY = this.computeGroundY(p.x, p.z, p.y);
      if (p.y <= p.groundY) {
        if (wasInAir) {
          p.squashY = anim.landSquash;
          this.spawnBurst(p.x, p.groundY + 0.08, p.z, '#cbd5e1', 5);
          if (this.save.animMode === 'super') {
            this.spawnRing(p.x, p.groundY + 0.08, p.z, '#38bdf8', 2.4);
            this.shake = Math.max(this.shake, 0.18);
          }
        }
        p.y = p.groundY;
        p.vy = 0;
        p.jumpFlip = 0;
        p.coyoteTimer = extreme ? 0.25 : 0.5;
        if (p.jumpBuffered > 0) {
          this.executeJump();
        } else if (p.rollBuffered > 0) {
          this.executeRoll();
        }
      }
    }

    // Subtle rolling dust trail
    if (p.rollTimer > 0 && p.y <= p.groundY + 0.2 && Math.random() < 0.45) {
      this.particles.push({
        x: p.x + (Math.random() - 0.5) * 0.4,
        y: p.y + 0.12,
        z: p.z - 0.2,
        vx: (Math.random() - 0.5) * 1.5,
        vy: 0.8 + Math.random() * 1.2,
        vz: -2,
        size: 0.11,
        color: '#e2e8f0',
        life: 0.22,
        maxLife: 0.22,
      });
    }

    const mult = this.getActiveMultiplier();
    this.score += dz * 1.4 * mult;
    if (!this.passedBest && this.score > this.save.bestScore) {
      this.passedBest = true;
      this.cb.onMilestone('🏆 NEW HIGH SCORE!');
      this.sound.playPowerup();
    }
    this.cb.onMissionEvent('distance', dz);

    // Collectibles & Magnet attraction
    for (const col of this.world.collectibles) {
      if (col.collected) continue;

      if (p.magnetTimer > 0 && col.kind === 'coin') {
        const dx = p.x - col.x;
        const dy = p.y + 0.9 - col.y;
        const distZ = col.z - p.z;
        if (distZ > -2 && distZ < 24) {
          col.x += dx * Math.min(1, dt * 13);
          col.y += dy * Math.min(1, dt * 13);
          col.z += (p.z - col.z) * Math.min(1, dt * 9);
        }
      }

      const isCoin = col.kind === 'coin';
      let hitX, hitZ, hitY;
      if (isCoin && extreme) {
        hitX = Math.abs(col.x - p.x) < 0.01;
        hitZ = prevZ - 0.01 <= col.z && p.z + 0.01 >= col.z;
        hitY = Math.abs(col.y - (p.y + (p.rollTimer > 0 ? 0.45 : 0.75))) < 0.01;
      } else {
        hitX = Math.abs(col.x - p.x) < 1.1;
        hitZ = Math.abs(col.z - p.z) < 1.25;
        hitY = col.y >= p.y - 0.5 && col.y <= p.y + 2.25;
      }

      if (hitX && hitZ && hitY) {
        col.collected = true;
        if (col.kind === 'coin') {
          this.runCoins += 1;
          this.score += 10 * mult;
          this.sound.playCoin();
          this.spawnBurst(col.x, col.y, col.z, '#fde047', 6);
          if (this.save.animMode === 'super') {
            this.spawnRing(col.x, col.y, col.z, '#fde047', 1.3);
          }
          this.cb.onMissionEvent('coins', 1);
        } else if (col.kind === 'mystery') {
          this.applyMysteryBox();
        } else {
          this.applyPowerup(col.kind);
        }
      }
    }

    if (p.jetpackTimer <= 0 && p.invulnTimer <= 0) {
      this.checkObstacleCollisions();
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.z += pt.vz * dt;
      pt.vy -= 12 * dt;
      pt.life -= dt;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const rg = this.rings[i];
      rg.life -= dt;
      const t = 1 - rg.life / rg.maxLife;
      rg.r = 0.25 + (rg.maxR - 0.25) * t;
      if (rg.life <= 0) this.rings.splice(i, 1);
    }

    for (let i = this.ghostTrail.length - 1; i >= 0; i--) {
      this.ghostTrail[i].life -= dt;
      if (this.ghostTrail[i].life <= 0) this.ghostTrail.splice(i, 1);
    }

    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.y += 2.2 * dt;
      pop.z += activeSpeed * 0.85 * dt;
      pop.life -= dt;
      if (pop.life <= 0) this.popups.splice(i, 1);
    }

    this.cb.onHudUpdate(this.getHudSnapshot());
  }

  applyMysteryBox() {
    this.sound.playMystery();
    this.spawnBurst(this.player.x, this.player.y + 1.2, this.player.z, '#f472b6', 18);
    const roll = Math.random();
    if (roll < 0.45) {
      const coins = 45;
      this.runCoins += coins;
      this.cb.onMissionEvent('coins', coins);
      this.spawnPopup(`MYSTERY +${coins} 🪙`, this.player.x, this.player.y + 2.3, this.player.z + 1.5, '#fde047');
    } else if (roll < 0.78) {
      this.save.hoverboards += 1;
      this.cb.onSaveDirty();
      this.spawnPopup('MYSTERY +1 BOARD 🛹', this.player.x, this.player.y + 2.3, this.player.z + 1.5, '#22d3ee');
    } else {
      const dur = getUpgradeDuration('multiplier', this.save.upgrades.multiplier || 0);
      this.player.multiplierTimer = dur;
      this.spawnPopup('MYSTERY 2x BOOST!', this.player.x, this.player.y + 2.3, this.player.z + 1.5, '#c084fc');
    }
  }

  applyPowerup(kind) {
    const level = this.save.upgrades[kind] || 0;
    const duration = getUpgradeDuration(kind, level);
    this.sound.playPowerup();
    this.cb.onMissionEvent('powerups', 1);

    if (kind === 'magnet') {
      this.player.magnetTimer = duration;
      this.spawnBurst(this.player.x, this.player.y + 1, this.player.z, '#ef4444', 12);
      this.spawnPopup('COIN MAGNET!', this.player.x, this.player.y + 2.2, this.player.z + 1.5, '#fca5a5');
    } else if (kind === 'jetpack') {
      this.player.jetpackTimer = duration;
      this.world.spawnJetpackCoins(this.player.z + 18, this.player.z + duration * this.speed * 1.45);
      this.spawnBurst(this.player.x, this.player.y + 1, this.player.z, '#38bdf8', 16);
      this.spawnPopup('SKY JETPACK!', this.player.x, this.player.y + 2.4, this.player.z + 2, '#7dd3fc');
    } else if (kind === 'sneakers') {
      this.player.sneakersTimer = duration;
      this.spawnBurst(this.player.x, this.player.y + 0.4, this.player.z, '#4ade80', 12);
      this.spawnPopup('SUPER SNEAKERS!', this.player.x, this.player.y + 2.2, this.player.z + 1.5, '#86efac');
    } else if (kind === 'multiplier') {
      this.player.multiplierTimer = duration;
      this.spawnBurst(this.player.x, this.player.y + 1, this.player.z, '#a855f7', 12);
      this.spawnPopup('2x SCORE!', this.player.x, this.player.y + 2.2, this.player.z + 1.5, '#d8b4fe');
    }
  }

  checkObstacleCollisions() {
    const p = this.player;
    const pBottom = p.y;
    const pTop = p.y + (p.rollTimer > 0 ? 0.85 : 1.75);

    for (const obs of this.world.obstacles) {
      if (p.z + 0.34 < obs.z0 || p.z - 0.34 > obs.z1) continue;
      const laneX = obs.lane * LANE_WIDTH;
      const dx = Math.abs(p.x - laneX);
      if (dx >= obs.halfW + 0.34) continue;

      if (obs.kind === 'ramp') {
        const t = clamp((p.z - obs.z0) / (obs.z1 - obs.z0), 0, 1);
        const rampY = t * obs.y1;
        if (pBottom >= rampY - 0.75) continue;
      }

      if ((obs.landable || obs.kind === 'train' || obs.kind === 'moving_train') && pBottom >= obs.y1 - 0.62) {
        continue;
      }

      if (pBottom >= obs.y1 - 0.14 || pTop <= obs.y0 + 0.12) {
        continue;
      }

      const isLaneSwitching = Math.abs(p.targetX - p.x) > 0.32;
      if (!this.isExtreme() && isLaneSwitching && dx > obs.halfW - 0.16) {
        p.lane = p.prevLane;
        p.targetX = p.prevLane * LANE_WIDTH;
        p.x = p.targetX;

        if (this.guardProximity > 0.52) {
          this.triggerCrash('Tripped twice — caught by the guard!');
          return;
        }
        this.guardProximity = 0.95;
        p.invulnTimer = 0.65;
        this.shake = 0.45;
        this.sound.playStumble();
        this.spawnBurst(p.x, p.y + 0.8, p.z, '#f97316', 10);
        this.spawnPopup('WATCH OUT!', p.x, p.y + 2.2, p.z + 1.5, '#fb923c');
        return;
      }

      if (p.hoverboardTimer > 0) {
        p.hoverboardTimer = 0;
        p.invulnTimer = 1.6;
        this.shake = 0.7;
        this.sound.playBoardBreak();
        this.spawnBurst(p.x, p.y + 0.9, p.z, '#22d3ee', 24);
        this.spawnPopup('SHIELD SAVED!', p.x, p.y + 2.3, p.z + 2, '#22d3ee');
        this.world.obstacles = this.world.obstacles.filter(
          (o) => o.z1 < p.z - 2 || o.z0 > p.z + 24
        );
        return;
      }

      const reason =
        obs.kind === 'moving_train'
          ? 'Clipped an oncoming express train!'
          : obs.kind === 'train'
          ? 'Slammed into a parked subway car!'
          : obs.kind === 'high_barrier'
          ? 'Forgot to roll under the overhead barrier!'
          : 'Crashed into a track barricade!';
      this.triggerCrash(reason);
      return;
    }
  }

  triggerCrash(reason) {
    this.mode = 'gameover';
    this.shake = 1.0;
    this.sound.playCrash();
    this.spawnBurst(this.player.x, this.player.y + 0.9, this.player.z, '#ef4444', 22);

    const finalScore = Math.floor(this.score);
    const isNewBest = finalScore > this.save.bestScore;
    if (isNewBest) {
      this.save.bestScore = finalScore;
    }
    this.save.totalCoins += this.runCoins;
    this.cb.onSaveDirty();
    this.cb.onGameOver({
      score: finalScore,
      bestScore: this.save.bestScore,
      coins: this.runCoins,
      distance: Math.floor(this.distance),
      isNewBest,
      reason,
    });
  }

  getActiveMultiplier() {
    const diffMult = this.isExtreme() ? 2 : 1;
    return this.save.baseMultiplier * diffMult * (this.player.multiplierTimer > 0 ? 2 : 1);
  }

  getHudSnapshot() {
    const p = this.player;
    const powers = [];
    if (p.hoverboardTimer > 0) {
      powers.push({ id: 'board', label: '🛹', pct: p.hoverboardTimer / 28, color: '#22d3ee' });
    }
    if (p.magnetTimer > 0) {
      const max = getUpgradeDuration('magnet', this.save.upgrades.magnet || 0);
      powers.push({ id: 'magnet', label: '🧲', pct: p.magnetTimer / max, color: '#ef4444' });
    }
    if (p.jetpackTimer > 0) {
      const max = getUpgradeDuration('jetpack', this.save.upgrades.jetpack || 0);
      powers.push({ id: 'jetpack', label: '🚀', pct: p.jetpackTimer / max, color: '#38bdf8' });
    }
    if (p.sneakersTimer > 0) {
      const max = getUpgradeDuration('sneakers', this.save.upgrades.sneakers || 0);
      powers.push({ id: 'sneakers', label: '👟', pct: p.sneakersTimer / max, color: '#4ade80' });
    }
    if (p.multiplierTimer > 0) {
      const max = getUpgradeDuration('multiplier', this.save.upgrades.multiplier || 0);
      powers.push({ id: 'mult', label: '2x', pct: p.multiplierTimer / max, color: '#a855f7' });
    }

    return {
      score: Math.floor(this.score),
      coins: this.runCoins,
      distance: Math.floor(this.distance),
      multiplier: this.getActiveMultiplier(),
      hoverboards: this.save.hoverboards,
      boardActive: p.hoverboardTimer > 0,
      powers,
    };
  }

  draw() {
    const skin = SKINS.find((s) => s.id === this.save.equippedSkin) || SKINS[0];
    this.renderer.render({
      player: this.player,
      obstacles: this.world.obstacles,
      collectibles: this.world.collectibles,
      buildings: this.world.buildings,
      particles: this.particles,
      rings: this.rings,
      ghostTrail: this.ghostTrail,
      popups: this.popups,
      skin,
      time: this.time,
      speed: this.speed,
      distance: this.distance,
      guardProximity: this.guardProximity,
      shake: this.shake,
      animMode: this.save.animMode || 'smooth',
    });
  }
}
