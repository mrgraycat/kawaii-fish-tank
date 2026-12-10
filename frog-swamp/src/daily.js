// The Daily Swamp: one swamp a day, the same for everyone who plays it that day,
// and a best score of its own that is forgotten when the day changes.
const BEST_KEY = 'frog-swamp-daily';

const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
};

// Today, told apart as a number: 20260812. It is the day's seed too, so every
// player's swamp is dealt from the same one.
export function today() {
  const d = new Date();
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
}

export const dailySeed = () => today();

// The best score of today's Daily Swamp, or 0 when the day has not been played
// yet: yesterday's is forgotten, not carried on.
export function dailyBest() {
  try {
    const saved = JSON.parse(localStorage.getItem(BEST_KEY) || '{}') || {};
    return saved.day === today() ? num(saved.best) : 0;
  } catch {
    return 0;
  }
}

// A daily run has ended: the day the run was dealt from is given with it, since
// a swamp started before midnight and finished after it belongs to the day it was
// dealt from. A run of today's day raises today's best; a run of any other day
// is kept under its own day, so it is never shown as today's.
export function saveDaily(score, day) {
  const d = num(day) || today();
  let best = num(score);
  try {
    const saved = JSON.parse(localStorage.getItem(BEST_KEY) || '{}') || {};
    if (saved.day === d) best = Math.max(num(saved.best), best);
    localStorage.setItem(BEST_KEY, JSON.stringify({ day: d, best }));
  } catch {
    // Storage is unavailable: the best lasts until the page is closed.
  }
  return d === today() ? best : 0;
}
