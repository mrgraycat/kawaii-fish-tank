// The bonus gems a reward saves for the next run. A run's own gems are spent and
// lost with it, so a reward at the end of one run hands what it gathered forward:
// the whole number is kept on the device, and the next run starts with it and
// clears it, so a bonus is only ever given once.
const KEY = 'frog-swamp-bonus-gems';

// The whole number of bonus gems waiting for the next run, 0 when none are.
export function bonusGems() {
  try {
    const n = Math.floor(Number(localStorage.getItem(KEY)));
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

// A reward at the end of a run adds what the run gathered to what is saved, and
// comes back with the whole of what the next run will start with.
export function addBonusGems(n) {
  const add = Math.max(0, Math.floor(Number(n) || 0));
  const total = bonusGems() + add;
  try {
    localStorage.setItem(KEY, String(total));
  } catch {
    // Storage is unavailable: the bonus is forgotten with the page.
  }
  return total;
}

// A run starting takes the bonus and clears it, so it is given exactly once: a
// life lost and a run restarted both start with nothing left to claim.
export function takeBonusGems() {
  const total = bonusGems();
  if (total > 0) {
    try {
      localStorage.setItem(KEY, '0');
    } catch {
      // Storage is unavailable: there was nothing saved to clear.
    }
  }
  return total;
}
