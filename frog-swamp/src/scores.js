// The best score reached on this device, kept in local storage so it survives
// closing the app. A browser that refuses storage just forgets it.
const KEY = 'frog-swamp-best';
const RECORDS_KEY = 'frog-swamp-records';
const COLOUR_KEY = 'frog-swamp-colour';

// The colours the player's frog can be, by name, as the swatches on the title show.
export const FROG_COLOURS = ['green', 'blue', 'brown'];

// The frog colour picked on the title screen, kept on the device.
export function loadColour() {
  const saved = read(COLOUR_KEY);
  return FROG_COLOURS.includes(saved) ? saved : 'green';
}

export function saveColour(colour) {
  write(COLOUR_KEY, colour);
}

// The texture key of the chosen frog's still pose, for any screen that draws it.
export function frogTexture() {
  const colour = loadColour();
  return colour === 'green' ? 'frog' : `${colour}-frog`;
}


const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
};

function read(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage is unavailable: the run goes on without a saved record.
  }
}

// The records of the best runs so far: the best score, the longest run, the
// most gems gathered and the most creatures eaten in one run.
export function loadRecords() {
  let saved = {};
  try {
    saved = JSON.parse(read(RECORDS_KEY) || '{}') || {};
  } catch {
    saved = {};
  }
  return {
    best: num(saved.best),
    longest: num(saved.longest),
    gems: num(saved.gems),
    eaten: num(saved.eaten),
    // The best rank reached so far, as an index into the ranks.
    rank: Math.max(0, num(saved.rank))
  };
}

export function loadBest() {
  const records = loadRecords();
  return records.best > 0 ? records.best : num(read(KEY));
}

export function saveBest(score) {
  write(KEY, String(num(score)));
}

// Called when a run ends: any record it beat is kept, and the whole set is
// returned so the caller can show it.
export function recordRun({ score, time, gems, eaten, rank }) {
  const records = loadRecords();
  records.best = Math.max(records.best, num(score));
  records.longest = Math.max(records.longest, num(time));
  records.gems = Math.max(records.gems, num(gems));
  records.eaten = Math.max(records.eaten, num(eaten));
  records.rank = Math.max(records.rank, Number(rank) || 0);
  write(RECORDS_KEY, JSON.stringify(records));
  write(KEY, String(records.best));
  return records;
}
