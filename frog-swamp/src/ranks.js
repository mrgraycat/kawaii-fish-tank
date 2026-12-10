// The ranks a run can reach, from a tadpole to the swamp's king. A run's rank
// comes from its score, the bullfrog level it reached and what it ate.
export const RANKS = [
  { name: 'Tadpole', at: 0, icon: 'circle-dot' },
  { name: 'Boghopper', at: 500, icon: 'leaf' },
  { name: 'Reedstalker', at: 1400, icon: 'bug' },
  { name: 'Mudlurker', at: 3000, icon: 'droplets' },
  { name: 'Swamp Lord', at: 5500, icon: 'flame' },
  { name: 'Swamp Boss', at: 9000, icon: 'crown' }
];

const clampIndex = (i) => Math.max(0, Math.min(RANKS.length - 1, Number(i) || 0));

// The rank a run earns: its score, one step for each bullfrog level it reached
// past the first, and a little for every creature it ate.
export function rankFor(score, bossLevel, eaten) {
  const points =
    (Number(score) || 0) +
    Math.max(0, (Number(bossLevel) || 1) - 1) * 600 +
    (Number(eaten) || 0) * 15;
  let index = 0;
  for (let i = 0; i < RANKS.length; i++) if (points >= RANKS[i].at) index = i;
  return index;
}

export function rankName(index) {
  return RANKS[clampIndex(index)].name;
}

// The badge's symbol texture, falling back to a star when a symbol is missing.
export function rankIcon(scene, index) {
  const key = `icon-${RANKS[clampIndex(index)].icon}`;
  return scene.textures.exists(key) ? key : 'icon-star';
}
