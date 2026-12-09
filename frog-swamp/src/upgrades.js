// The tongue upgrades, bought with gems at the pause screen. Each one has a few
// levels: the tongue reaches further, comes back faster, grabs from further off,
// or hits harder.
export const MAX_LEVEL = 3;

export const UPGRADES = [
  { key: 'reach', label: 'Longer reach' },
  { key: 'return', label: 'Faster return' },
  { key: 'grab', label: 'Wider grab' },
  { key: 'bite', label: 'Stronger lash' }
];

// Each level costs a good deal more gems than the one before: the first is a
// comfort worth saving for, and the last is a real investment, so nothing is
// maxed out in a single level of the swamp.
export function upgradeCost(level) {
  return 8 + level * 8;
}

// The firefly lure, bought at the pause screen beside the tongue upgrades. Each
// level brightens it and widens the area it draws food from, and the third also
// slows the flies that usually bolt away.
export const LURE_LABEL = 'Firefly lure';
export const MAX_LURE = 3;

export function lureCost(level) {
  return 12 + level * 10;
}
