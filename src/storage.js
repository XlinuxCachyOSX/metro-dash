const STORAGE_KEY = 'metro_dash_save_v1';

export const SKINS = [
  {
    id: 'street',
    name: 'Dash (Street Kid)',
    desc: 'Classic hoodie, red cap & fresh kicks.',
    price: 0,
    icon: '🧢',
    avatar: 'assets/characters/street.jpg',
    palette: {
      hoodie: '#ef4444',
      hoodieShade: '#b91c1c',
      pants: '#2563eb',
      cap: '#fbbf24',
      skin: '#f4c7a1',
      shoes: '#ffffff',
      accent: '#22d3ee',
    },
  },
  {
    id: 'cyber',
    name: 'Volt (Cyber Runner)',
    desc: 'Neon visor and electric cyan jacket.',
    price: 250,
    icon: '⚡',
    avatar: 'assets/characters/cyber.jpg',
    palette: {
      hoodie: '#06b6d4',
      hoodieShade: '#0e7490',
      pants: '#1e293b',
      cap: '#a855f7',
      skin: '#e2e8f0',
      shoes: '#22d3ee',
      accent: '#f472b6',
    },
  },
  {
    id: 'ninja',
    name: 'Kage (Shadow Ninja)',
    desc: 'Stealth midnight suit with crimson scarf.',
    price: 600,
    icon: '🥷',
    avatar: 'assets/characters/ninja.jpg',
    palette: {
      hoodie: '#1f2937',
      hoodieShade: '#111827',
      pants: '#0f172a',
      cap: '#dc2626',
      skin: '#f3cfb3',
      shoes: '#ef4444',
      accent: '#fbbf24',
    },
  },
  {
    id: 'gold',
    name: 'Midas (Golden Bot)',
    desc: 'Solid chrome-gold plating for legends.',
    price: 1200,
    icon: '🤖',
    avatar: 'assets/characters/gold.jpg',
    palette: {
      hoodie: '#f59e0b',
      hoodieShade: '#b45309',
      pants: '#334155',
      cap: '#fef08a',
      skin: '#fde047',
      shoes: '#fbbf24',
      accent: '#38bdf8',
    },
  },
  {
    id: 'dino',
    name: 'Rex (Dino Hoodie)',
    desc: 'Spiky emerald dino onesie with a bouncing tail.',
    price: 450,
    icon: '🦖',
    avatar: 'assets/characters/dino.jpg',
    palette: {
      hoodie: '#16a34a',
      hoodieShade: '#14532d',
      pants: '#15803d',
      cap: '#22c55e',
      skin: '#f4c7a1',
      shoes: '#facc15',
      accent: '#facc15',
    },
  },
  {
    id: 'nova',
    name: 'Nova (Star Pop)',
    desc: 'Neon magenta jacket & glowing DJ headphones.',
    price: 850,
    icon: '🎧',
    avatar: 'assets/characters/nova.jpg',
    palette: {
      hoodie: '#ec4899',
      hoodieShade: '#9d174d',
      pants: '#312e81',
      cap: '#38bdf8',
      skin: '#f3cfb3',
      shoes: '#f472b6',
      accent: '#fde047',
    },
  },
];

export const UPGRADES = [
  {
    id: 'magnet',
    name: 'Coin Magnet',
    desc: 'Pulls nearby coins across all 3 lanes.',
    icon: '🧲',
    maxLevel: 5,
    baseCost: 120,
    baseDuration: 8,
    perLevel: 2.5,
  },
  {
    id: 'jetpack',
    name: 'Sky Jetpack',
    desc: 'Fly high over trains through coin skies.',
    icon: '🚀',
    maxLevel: 5,
    baseCost: 160,
    baseDuration: 7,
    perLevel: 2.0,
  },
  {
    id: 'sneakers',
    name: 'Super Sneakers',
    desc: 'Leap clean onto train roofs with ease.',
    icon: '👟',
    maxLevel: 5,
    baseCost: 110,
    baseDuration: 9,
    perLevel: 2.5,
  },
  {
    id: 'multiplier',
    name: '2x Score Boost',
    desc: 'Doubles your score multiplier temporarily.',
    icon: '✖️',
    maxLevel: 5,
    baseCost: 140,
    baseDuration: 9,
    perLevel: 2.5,
  },
];

export const HOVERBOARD_COST = 75;

const MISSION_TEMPLATES = [
  { type: 'coins', label: 'Collect {target} coins', targets: [40, 80, 150, 250] },
  { type: 'distance', label: 'Run {target}m in total', targets: [400, 900, 1600, 2500] },
  { type: 'jumps', label: 'Jump {target} times', targets: [15, 30, 50, 80] },
  { type: 'rolls', label: 'Roll under barriers {target} times', targets: [10, 22, 40, 65] },
  { type: 'powerups', label: 'Grab {target} power-ups', targets: [3, 6, 10, 15] },
  { type: 'boards', label: 'Ride {target} Hoverboards', targets: [1, 2, 4, 6] },
];

export function generateMissions(tier = 0) {
  const clampedTier = Math.min(tier, 3);
  const picked = [];
  const pool = [...MISSION_TEMPLATES];
  for (let i = 0; i < 3; i++) {
    const idx = (tier * 3 + i) % pool.length;
    const tpl = pool.splice(idx, 1)[0];
    const target = tpl.targets[clampedTier];
    picked.push({
      id: `${tpl.type}_${tier}_${i}`,
      type: tpl.type,
      label: tpl.label.replace('{target}', String(target)),
      target,
      progress: 0,
      done: false,
    });
  }
  return picked;
}

function defaultSave() {
  return {
    bestScore: 0,
    totalCoins: 100,
    hoverboards: 3,
    baseMultiplier: 1,
    missionTier: 0,
    missions: generateMissions(0),
    unlockedSkins: ['street'],
    equippedSkin: 'street',
    upgrades: {
      magnet: 0,
      jetpack: 0,
      sneakers: 0,
      multiplier: 0,
    },
    muted: false,
    animMode: 'smooth',
    difficulty: 'easy',
  };
}

export function loadSave() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultSave();
    const parsed = JSON.parse(raw);
    const def = defaultSave();
    return {
      ...def,
      ...parsed,
      upgrades: { ...def.upgrades, ...(parsed.upgrades || {}) },
      unlockedSkins: Array.isArray(parsed.unlockedSkins) ? parsed.unlockedSkins : def.unlockedSkins,
      missions: Array.isArray(parsed.missions) && parsed.missions.length === 3 ? parsed.missions : def.missions,
    };
  } catch {
    return defaultSave();
  }
}

export function persistSave(save) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
  } catch {
    // Ignore storage quota / private mode failures
  }
}

export function getUpgradeDuration(id, level) {
  const upg = UPGRADES.find((u) => u.id === id);
  if (!upg) return 8;
  return upg.baseDuration + level * upg.perLevel;
}

export function getUpgradeCost(id, level) {
  const upg = UPGRADES.find((u) => u.id === id);
  if (!upg) return 999;
  return Math.round(upg.baseCost * Math.pow(1.65, level));
}
