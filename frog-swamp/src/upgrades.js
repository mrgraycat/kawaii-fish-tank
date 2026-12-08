// The tongue upgrades, bought with gems at the pause screen. Each one has a few
// levels: the tongue reaches further, comes back faster or grabs from further off.
export const MAX_LEVEL = 3;

export const UPGRADES = [
  { key: 'reach', label: 'Longer reach' },
  { key: 'return', label: 'Faster return' },
  { key: 'grab', label: 'Wider grab' }
];

// Each level costs more gems than the one before.
export function upgradeCost(level) {
  return 2 + level * 2;
}

// The firefly lure, bought at the pause screen beside the tongue upgrades. Each
// level brightens it and widens the area it draws food from, and the third also
// slows the flies that usually bolt away.
export const LURE_LABEL = 'Firefly lure';
export const MAX_LURE = 3;

export function lureCost(level) {
  return 4 + level * 4;
}
