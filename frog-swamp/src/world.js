// The swamp's ground: a grid of terrain cells, built fresh for each run. Deep
// water is slow and holds leeches and gators; shallow water is slow too; mud and
// moss are dry land, where snakes and mangrove trunks sit.

export const TILE = 120;
export const COLS = 72;
export const ROWS = 72;
export const WORLD_W = COLS * TILE;
export const WORLD_H = ROWS * TILE;

// Walking speed multiplier on each kind of ground.
export const SPEED = { mud: 0.85, moss: 1, shallow: 0.6, deep: 0.4 };

export const isWater = (t) => t === 'shallow' || t === 'deep';
export const isLand = (t) => t === 'mud' || t === 'moss';

// The frog grows a little with every level the run reaches, and stops at FROG_MAX
// so it never fills the view. The bullfrog is always about half again as big as
// it is, up to a cap of its own, so it is always the bigger frog in the swamp.
export const FROG_GROWTH = 0.04;
export const FROG_MAX = 1.5;
export const BOSS_BIGGER = 1.45;
export const BOSS_MAX = 2.6;
export const frogScale = (level) => Math.min(1 + FROG_GROWTH * (level - 1), FROG_MAX);
export const bossScale = (level) => Math.min(frogScale(level) * BOSS_BIGGER, BOSS_MAX);

// Everything standing on the ground — trees, creatures, the frog — shares one
// band of draw depths, sorted by its y: something further up the map is drawn
// first, so the frog passes behind a tree it is above and in front of one below.
// The band sits under the night shade, so night darkens all of it alike.
export const worldDepth = (y) => 8 + Math.min(1, Math.max(0, y / WORLD_H)) * 10;

// Smooth value noise, so neighbouring cells share a biome.
function hash(seed, x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7 + seed * 53.3) * 43758.5453;
  return s - Math.floor(s);
}

function noise(seed, x, y) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const u = (x - xi) ** 2 * (3 - 2 * (x - xi));
  const v = (y - yi) ** 2 * (3 - 2 * (y - yi));
  const a = hash(seed, xi, yi);
  const b = hash(seed, xi + 1, yi);
  const c = hash(seed, xi, yi + 1);
  const d = hash(seed, xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

// terrain[row][col] is 'deep', 'shallow', 'mud' or 'moss'. Every other swamp
// is a cypress maze instead of an open bog. A Daily Swamp is dealt its layout
// from the day's seed instead, so everyone playing it that day gets the same one.
let run = 0;

export function buildTerrain(seeded = false) {
  const alternate = run++ % 2 === 0;
  return (seeded ? Math.random() < 0.5 : alternate) ? openBog() : cypressMaze();
}

function openBog() {
  const seed = Math.random() * 1000;
  const terrain = [];
  for (let r = 0; r < ROWS; r++) {
    const row = [];
    for (let c = 0; c < COLS; c++) {
      const wet = noise(seed, c * 0.22, r * 0.22) * 0.7 + noise(seed + 5, c * 0.55, r * 0.55) * 0.3;
      const soft = noise(seed + 9, c * 0.3, r * 0.3);
      const dry = soft > 0.5 ? 'moss' : 'mud';
      let type = wet < 0.38 ? 'deep' : wet < 0.48 ? 'shallow' : dry;
      // A clearing around the spawn point is always dry land.
      if (Math.hypot(c - COLS / 2, r - ROWS / 2) < 3.5) type = dry;
      row.push(type);
    }
    terrain.push(row);
  }
  return terrain;
}

// Where the maze's channels run: narrow lines of water winding across the
// swamp, with dry islands between them. They are spread across the whole map,
// and there are more of them now it is larger.
function channels() {
  const v = [0.08, 0.24, 0.4, 0.56, 0.72, 0.88];
  const h = [0.12, 0.3, 0.48, 0.66, 0.84];
  const lines = [];
  v.forEach((f, i) => {
    lines.push({ vertical: true, at: COLS * f, amp: 2.3, freq: 0.5, phase: 0.4 + i * 1.3 });
  });
  h.forEach((f, i) => {
    lines.push({ vertical: false, at: ROWS * f, amp: 2.2, freq: 0.47, phase: 1.3 + i * 1.7 });
  });
  return lines;
}

function cypressMaze() {
  const seed = Math.random() * 1000;
  const lines = channels();
  const terrain = [];
  for (let r = 0; r < ROWS; r++) {
    const row = [];
    for (let c = 0; c < COLS; c++) {
      const soft = noise(seed + 9, c * 0.3, r * 0.3);
      let type = soft > 0.5 ? 'moss' : 'mud';
      for (const ch of lines) {
        const along = ch.vertical ? r : c;
        const across = ch.vertical ? c : r;
        const line = ch.at + ch.amp * Math.sin(along * ch.freq + ch.phase);
        const d = Math.abs(across - line);
        if (d < 1.1) {
          type = 'deep';
          break;
        }
        if (d < 2) type = 'shallow';
      }
      row.push(type);
    }
    terrain.push(row);
  }
  return terrain;
}

export function terrainAt(terrain, x, y) {
  const c = Phaser.Math.Clamp(Math.floor(x / TILE), 0, COLS - 1);
  const r = Phaser.Math.Clamp(Math.floor(y / TILE), 0, ROWS - 1);
  return terrain[r][c];
}

// A random point on one of the given ground types, outside the avoid circle.
export function randomPoint(terrain, types, avoid = null) {
  for (let i = 0; i < 300; i++) {
    const x = Phaser.Math.Between(40, WORLD_W - 40);
    const y = Phaser.Math.Between(40, WORLD_H - 40);
    if (!types.includes(terrainAt(terrain, x, y))) continue;
    if (avoid && Phaser.Math.Distance.Between(x, y, avoid.x, avoid.y) < avoid.r) continue;
    return { x, y };
  }
  return null;
}
