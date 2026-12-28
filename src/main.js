import {
  HOVERBOARD_COST,
  SKINS,
  UPGRADES,
  generateMissions,
  getUpgradeCost,
  getUpgradeDuration,
  loadSave,
  persistSave,
} from './storage.js';
import { SoundEngine } from './audio.js';
import { MetroDashGame } from './game.js';

const save = loadSave();
const sound = new SoundEngine(save.muted);

const el = {
  canvas: document.getElementById('game-canvas'),
  hud: document.getElementById('hud'),
  hudScore: document.getElementById('hud-score'),
  hudDist: document.getElementById('hud-distance'),
  hudCoins: document.getElementById('hud-run-coins'),
  hudMult: document.getElementById('hud-multiplier'),
  hudBoards: document.getElementById('hud-board-count'),
  btnHoverboard: document.getElementById('btn-hoverboard'),
  powerupBars: document.getElementById('powerup-bars'),
  missionToast: document.getElementById('mission-toast'),
  milestoneBanner: document.getElementById('milestone-banner'),

  screenStart: document.getElementById('screen-start'),
  screenPause: document.getElementById('screen-pause'),
  screenGameover: document.getElementById('screen-gameover'),
  screenShop: document.getElementById('screen-shop'),
  screenMissions: document.getElementById('screen-missions'),

  startBest: document.getElementById('start-best-score'),
  startCoins: document.getElementById('start-total-coins'),
  startMult: document.getElementById('start-multiplier'),
  startRunnerAvatar: document.getElementById('start-runner-avatar'),
  startRunnerName: document.getElementById('start-runner-name'),

  pauseScore: document.getElementById('pause-score'),
  pauseCoins: document.getElementById('pause-coins'),

  goNewBest: document.getElementById('new-best-banner'),
  goReason: document.getElementById('gameover-reason'),
  goScore: document.getElementById('go-score'),
  goBest: document.getElementById('go-best'),
  goCoins: document.getElementById('go-coins'),
  goDist: document.getElementById('go-distance'),

  shopCoins: document.getElementById('shop-coins'),
  shopUpgrades: document.getElementById('shop-tab-upgrades'),
  shopSkins: document.getElementById('shop-tab-skins'),

  missionsMult: document.getElementById('missions-mult'),
  missionsList: document.getElementById('missions-list'),

  btnMuteStart: document.getElementById('btn-mute-start'),
  btnMuteHud: document.getElementById('btn-mute-hud'),
  btnFsStart: document.getElementById('btn-fullscreen-start'),
  btnFsHud: document.getElementById('btn-fullscreen-hud'),
};

let lastMenuSource = 'start';
let toastTimeout = null;
let milestoneTimeout = null;

function showMilestone(text) {
  el.milestoneBanner.textContent = text;
  el.milestoneBanner.classList.remove('hidden');
  clearTimeout(milestoneTimeout);
  milestoneTimeout = setTimeout(() => {
    el.milestoneBanner.classList.add('hidden');
  }, 2400);
}

function showOverlay(target) {
  [
    el.screenStart,
    el.screenPause,
    el.screenGameover,
    el.screenShop,
    el.screenMissions,
  ].forEach((s) => s.classList.remove('active'));
  if (target) target.classList.add('active');
}

function showToast(text) {
  el.missionToast.textContent = text;
  el.missionToast.classList.remove('hidden');
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => {
    el.missionToast.classList.add('hidden');
  }, 2600);
}

function syncMuteButtons() {
  const icon = save.muted ? '🔇' : '🔊';
  el.btnMuteHud.querySelector('.sound-icon').textContent = icon;
  el.btnMuteStart.textContent = save.muted ? '🔇 SOUND OFF' : '🔊 SOUND ON';
}

function syncAnimButtons() {
  const mode = save.animMode || 'smooth';
  document.querySelectorAll('.anim-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.anim === mode);
  });
}

function syncDiffButtons() {
  const diff = save.difficulty || 'easy';
  document.querySelectorAll('.diff-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.diff === diff);
  });
}

function refreshStartStats() {
  el.startBest.textContent = save.bestScore.toLocaleString();
  el.startCoins.textContent = save.totalCoins.toLocaleString();
  el.startMult.textContent = `x${save.baseMultiplier}`;
  const eqSkin = SKINS.find((s) => s.id === save.equippedSkin) || SKINS[0];
  if (el.startRunnerAvatar && eqSkin.avatar) {
    el.startRunnerAvatar.src = eqSkin.avatar;
    el.startRunnerAvatar.alt = eqSkin.name;
    el.startRunnerAvatar.style.borderColor = eqSkin.palette.accent;
  }
  if (el.startRunnerName) {
    el.startRunnerName.textContent = eqSkin.name;
  }
  syncMuteButtons();
  syncAnimButtons();
  syncDiffButtons();
}

function updateHud(snap) {
  el.hudScore.textContent = String(snap.score).padStart(6, '0');
  el.hudDist.textContent = `${snap.distance}m`;
  el.hudCoins.textContent = snap.coins;
  el.hudMult.textContent = `x${snap.multiplier}`;
  el.hudBoards.textContent = snap.hoverboards;
  el.btnHoverboard.disabled = snap.boardActive || snap.hoverboards <= 0;

  el.powerupBars.innerHTML = snap.powers
    .map(
      (p) => `
      <div class="powerup-chip">
        <span>${p.label}</span>
        <div class="powerup-track">
          <div class="powerup-fill" style="width:${Math.max(4, p.pct * 100)}%;background:${p.color}"></div>
        </div>
      </div>`
    )
    .join('');
}

function handleMissionProgress(type, amount) {
  let changed = false;
  for (const m of save.missions) {
    if (m.done || m.type !== type) continue;
    m.progress = Math.min(m.target, m.progress + amount);
    changed = true;
    if (m.progress >= m.target) {
      m.done = true;
      showToast(`🎯 Mission Done: ${m.label}!`);
      sound.playPowerup();
    }
  }

  if (changed && save.missions.every((m) => m.done)) {
    save.baseMultiplier += 1;
    save.missionTier += 1;
    save.missions = generateMissions(save.missionTier);
    showToast(`🔥 Multiplier Upgraded to x${save.baseMultiplier}!`);
  }

  if (changed) {
    persistSave(save);
  }
}

const game = new MetroDashGame(el.canvas, sound, save, {
  onHudUpdate: updateHud,
  onMilestone: showMilestone,
  onSaveDirty: () => persistSave(save),
  onMissionEvent: handleMissionProgress,
  onPause: (snap) => {
    el.pauseScore.textContent = snap.score.toLocaleString();
    el.pauseCoins.textContent = snap.coins;
    showOverlay(el.screenPause);
  },
  onResume: () => {
    showOverlay(null);
  },
  onGameOver: (res) => {
    el.hud.classList.add('hidden');
    el.goScore.textContent = res.score.toLocaleString();
    el.goBest.textContent = res.bestScore.toLocaleString();
    el.goCoins.textContent = `+${res.coins}`;
    el.goDist.textContent = `${res.distance}m`;
    el.goReason.textContent = res.reason;
    el.goNewBest.classList.toggle('hidden', !res.isNewBest);
    refreshStartStats();
    showOverlay(el.screenGameover);
  },
});

function startRun() {
  showOverlay(null);
  el.hud.classList.remove('hidden');
  game.startNewRun();
}

function renderShop() {
  el.shopCoins.textContent = save.totalCoins.toLocaleString();

  // Upgrades + Hoverboard refill
  const upgradeItems = [
    {
      id: 'hoverboard_pack',
      html: `
      <div class="shop-item">
        <div class="shop-item-info">
          <div class="shop-icon">🛹</div>
          <div>
            <div class="shop-title">Hoverboard (Owned: ${save.hoverboards})</div>
            <div class="shop-desc">28s crash-shield board. Double-tap or press Space!</div>
          </div>
        </div>
        <button class="buy-btn" data-action="buy-board" ${save.totalCoins < HOVERBOARD_COST ? 'disabled' : ''}>
          🪙 ${HOVERBOARD_COST}
        </button>
      </div>`,
    },
    ...UPGRADES.map((u) => {
      const lvl = save.upgrades[u.id] || 0;
      const maxed = lvl >= u.maxLevel;
      const cost = getUpgradeCost(u.id, lvl);
      const dur = getUpgradeDuration(u.id, lvl).toFixed(1);
      const pips = Array.from({ length: u.maxLevel }, (_, i) =>
        `<span class="pip ${i < lvl ? 'filled' : ''}"></span>`
      ).join('');
      return {
        id: u.id,
        html: `
        <div class="shop-item">
          <div class="shop-item-info">
            <div class="shop-icon">${u.icon}</div>
            <div>
              <div class="shop-title">${u.name} (Lv.${lvl}/${u.maxLevel})</div>
              <div class="shop-desc">${u.desc} Duration: ${dur}s</div>
              <div class="level-pips">${pips}</div>
            </div>
          </div>
          <button class="buy-btn" data-action="buy-upgrade" data-id="${u.id}" ${
          maxed || save.totalCoins < cost ? 'disabled' : ''
        }>
            ${maxed ? 'MAXED' : `🪙 ${cost}`}
          </button>
        </div>`,
      };
    }),
  ];
  el.shopUpgrades.innerHTML = upgradeItems.map((x) => x.html).join('');

  // Skins
  el.shopSkins.innerHTML = SKINS.map((sk) => {
    const owned = save.unlockedSkins.includes(sk.id);
    const equipped = save.equippedSkin === sk.id;
    let btn = '';
    if (equipped) {
      btn = `<button class="buy-btn equipped" disabled>EQUIPPED</button>`;
    } else if (owned) {
      btn = `<button class="buy-btn" data-action="equip-skin" data-id="${sk.id}">EQUIP</button>`;
    } else {
      btn = `<button class="buy-btn" data-action="buy-skin" data-id="${sk.id}" ${
        save.totalCoins < sk.price ? 'disabled' : ''
      }>🪙 ${sk.price}</button>`;
    }
    return `
      <div class="shop-item">
        <div class="shop-item-info">
          <img class="shop-avatar" src="${sk.avatar}" alt="${sk.name}" style="border:2px solid ${sk.palette.accent}" />
          <div>
            <div class="shop-title">${sk.name}</div>
            <div class="shop-desc">${sk.desc}</div>
          </div>
        </div>
        ${btn}
      </div>`;
  }).join('');
}

function renderMissions() {
  el.missionsMult.textContent = `x${save.baseMultiplier}`;
  el.missionsList.innerHTML = save.missions
    .map((m) => {
      const pct = Math.min(100, (m.progress / m.target) * 100);
      const cur = Math.floor(m.progress);
      return `
      <div class="mission-item">
        <div style="flex:1">
          <div class="shop-title">${m.label}</div>
          <div class="mission-progress-wrap">
            <div class="mission-progress-fill" style="width:${pct}%"></div>
          </div>
        </div>
        <div class="mission-badge ${m.done ? 'done' : ''}">
          ${m.done ? '✓ DONE' : `${cur} / ${m.target}`}
        </div>
      </div>`;
    })
    .join('');
}

// Button bindings
document.getElementById('btn-play').addEventListener('click', startRun);
document.getElementById('btn-play-again').addEventListener('click', startRun);
document.getElementById('btn-pause').addEventListener('click', () => game.pause());
document.getElementById('btn-resume').addEventListener('click', () => game.resume());
document.getElementById('btn-restart-pause').addEventListener('click', startRun);
document.getElementById('btn-home-pause').addEventListener('click', () => {
  el.hud.classList.add('hidden');
  game.toMenu();
  refreshStartStats();
  showOverlay(el.screenStart);
});
document.getElementById('btn-go-home').addEventListener('click', () => {
  game.toMenu();
  refreshStartStats();
  showOverlay(el.screenStart);
});
el.btnHoverboard.addEventListener('click', () => game.activateHoverboard());

function toggleMute() {
  save.muted = !save.muted;
  sound.setMuted(save.muted);
  if (!save.muted && game.mode === 'playing') {
    sound.startGroove();
  }
  persistSave(save);
  syncMuteButtons();
}

el.btnMuteStart.addEventListener('click', toggleMute);
el.btnMuteHud.addEventListener('click', toggleMute);

function syncFullscreenButtons() {
  const isFs = Boolean(document.fullscreenElement);
  el.btnFsStart.textContent = isFs ? '✕ EXIT FULLSCREEN' : '⛶ FULLSCREEN';
  el.btnFsHud.title = isFs ? 'Exit Fullscreen (F)' : 'Toggle Fullscreen (F)';
}

function toggleFullscreen() {
  const shell = document.getElementById('game-shell') || document.documentElement;
  if (!document.fullscreenElement) {
    const req = shell.requestFullscreen || shell.webkitRequestFullscreen;
    if (req) Promise.resolve(req.call(shell)).catch(() => {});
  } else {
    const exit = document.exitFullscreen || document.webkitExitFullscreen;
    if (exit) Promise.resolve(exit.call(document)).catch(() => {});
  }
}

el.btnFsStart.addEventListener('click', toggleFullscreen);
el.btnFsHud.addEventListener('click', toggleFullscreen);
document.addEventListener('fullscreenchange', () => {
  syncFullscreenButtons();
  game.renderer.resize();
});

// Shop navigation
document.getElementById('btn-open-shop').addEventListener('click', () => {
  lastMenuSource = 'start';
  renderShop();
  showOverlay(el.screenShop);
});
document.getElementById('btn-go-shop').addEventListener('click', () => {
  lastMenuSource = 'gameover';
  renderShop();
  showOverlay(el.screenShop);
});
document.getElementById('btn-close-shop').addEventListener('click', () => {
  refreshStartStats();
  showOverlay(lastMenuSource === 'gameover' ? el.screenGameover : el.screenStart);
});

document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    const tab = btn.dataset.tab;
    el.shopUpgrades.classList.toggle('hidden', tab !== 'upgrades');
    el.shopSkins.classList.toggle('hidden', tab !== 'skins');
  });
});

el.screenShop.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-action]');
  if (!btn) return;
  const action = btn.dataset.action;
  const id = btn.dataset.id;

  if (action === 'buy-board' && save.totalCoins >= HOVERBOARD_COST) {
    save.totalCoins -= HOVERBOARD_COST;
    save.hoverboards += 1;
    sound.playCoin();
  } else if (action === 'buy-upgrade') {
    const lvl = save.upgrades[id] || 0;
    const upg = UPGRADES.find((u) => u.id === id);
    const cost = getUpgradeCost(id, lvl);
    if (upg && lvl < upg.maxLevel && save.totalCoins >= cost) {
      save.totalCoins -= cost;
      save.upgrades[id] = lvl + 1;
      sound.playPowerup();
    }
  } else if (action === 'buy-skin') {
    const sk = SKINS.find((s) => s.id === id);
    if (sk && !save.unlockedSkins.includes(id) && save.totalCoins >= sk.price) {
      save.totalCoins -= sk.price;
      save.unlockedSkins.push(id);
      save.equippedSkin = id;
      sound.playPowerup();
    }
  } else if (action === 'equip-skin') {
    if (save.unlockedSkins.includes(id)) {
      save.equippedSkin = id;
      sound.playLaneSwitch();
    }
  }

  persistSave(save);
  renderShop();
  refreshStartStats();
});

// Missions navigation
document.getElementById('btn-open-missions').addEventListener('click', () => {
  renderMissions();
  showOverlay(el.screenMissions);
});
document.getElementById('btn-close-missions').addEventListener('click', () => {
  showOverlay(el.screenStart);
});

// Keyboard Controls
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;

  if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
    e.preventDefault();
    game.switchLane(-1);
  } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
    e.preventDefault();
    game.switchLane(1);
  } else if (e.code === 'ArrowUp' || e.code === 'KeyW') {
    e.preventDefault();
    game.jump();
  } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
    e.preventDefault();
    game.roll();
  } else if (e.code === 'Space') {
    e.preventDefault();
    if (game.mode === 'playing') {
      game.activateHoverboard();
    } else if (
      game.mode === 'menu' &&
      el.screenStart.classList.contains('active')
    ) {
      startRun();
    } else if (
      game.mode === 'gameover' &&
      el.screenGameover.classList.contains('active')
    ) {
      startRun();
    }
  } else if (e.code === 'KeyP' || e.code === 'Escape') {
    if (game.mode === 'playing') game.pause();
    else if (game.mode === 'paused') game.resume();
  } else if (e.code === 'KeyM') {
    toggleMute();
  } else if (e.code === 'KeyF') {
    toggleFullscreen();
  }
});

// Touch / Pointer Swipe & Double-Tap Controls
let touchStartX = 0;
let touchStartY = 0;
let pointerDown = false;
let lastTapTime = 0;

el.canvas.addEventListener('pointerdown', (e) => {
  pointerDown = true;
  touchStartX = e.clientX;
  touchStartY = e.clientY;
});

el.canvas.addEventListener('pointermove', (e) => {
  if (!pointerDown || game.mode !== 'playing') return;
  const dx = e.clientX - touchStartX;
  const dy = e.clientY - touchStartY;
  const thresh = 28;

  if (Math.abs(dx) > thresh || Math.abs(dy) > thresh) {
    pointerDown = false;
    if (Math.abs(dx) > Math.abs(dy)) {
      game.switchLane(dx > 0 ? 1 : -1);
    } else if (dy < 0) {
      game.jump();
    } else {
      game.roll();
    }
  }
});

el.canvas.addEventListener('pointerup', () => {
  if (pointerDown && game.mode === 'playing') {
    const now = performance.now();
    if (now - lastTapTime < 280) {
      game.activateHoverboard();
      lastTapTime = 0;
    } else {
      lastTapTime = now;
    }
  }
  pointerDown = false;
});

document.querySelectorAll('.anim-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    save.animMode = btn.dataset.anim;
    persistSave(save);
    syncAnimButtons();
    sound.playLaneSwitch();
  });
});

document.querySelectorAll('.diff-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    save.difficulty = btn.dataset.diff;
    persistSave(save);
    syncDiffButtons();
    sound.playLaneSwitch();
  });
});

// Initialize
refreshStartStats();
game.startLoop();
